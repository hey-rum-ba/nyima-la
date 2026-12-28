// Sky, volumetric clouds, sunlight, terrain shadows and the reflection map.
import * as THREE from '../vendor/three.min.js?276d0543';
import { MAP } from './maps.js?0735294c';
import { G, COMMON, SURFACE, pass, fs, rng, NEAR, FAR } from './common.js?0735294c';

export const HGT = /* glsl */`
uniform highp usampler2D tNear,tFar;
float bil(highp usampler2D t,vec2 u,int l){vec2 f=fract(u);ivec2 i=ivec2(floor(u)),m=textureSize(t,l)-1;
 float a=float(texelFetch(t,clamp(i,ivec2(0),m),l).r),b=float(texelFetch(t,clamp(i+ivec2(1,0),ivec2(0),m),l).r),c=float(texelFetch(t,clamp(i+ivec2(0,1),ivec2(0),m),l).r),d=float(texelFetch(t,clamp(i+1,ivec2(0),m),l).r);
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float hNear(vec2 p,int l){return bil(tNear,(p+3072.)/(1.5*float(1<<l))-.5,l)*(1440./65535.)-40.;}
float hFar(vec2 p){return bil(tFar,(p+12288.)/12.-.5,0)*(2700./65535.)-40.;}
float hAt(vec2 p,int l){return max(abs(p.x),abs(p.y))<3064.?hNear(p,l):hFar(p);}
`;

export const MARCH = /* glsl */`
float marchTerrain(vec3 ro,vec3 rd,float t0,float grow,int n){float t=t0,pt=0.,pd=1.;
 for(int i=0;i<n;i++){vec3 p=ro+rd*t;if(p.y>1500.&&rd.y>0.||t>11500.)return -1.;float d=p.y-hAt(p.xz,clamp(int(log2(t*.012+1.)),0,4))${MAP.forest ? ';d-=t>60.&&p.y-d>3.?13.*(1.-glade(p.xz)):0.' : ''};if(d<0.)return mix(pt,t,pd/(pd-d+1e-4));pt=t;pd=d;t+=max(t*grow,d*.35);}return -1.;}
vec3 shadeFar(vec3 p,vec3 N){vec3 c=${MAP.forest ? 'canopy' : 'geology'}(p);float sn=smoothstep(-40.,60.,p.y-uSnow-N.z*95.-(1.-N.y)*230.)*(1.-smoothstep(.42,.62,1.-N.y));c=mix(c,vec3(.86,.89,.93),sn);
 float s=terrainSun(p.xz,0.)*cloudSun(p)*max(dot(N,uSunDir),0.);return c*(uSunCol*s+ambient(N)*.8)*.3183;}
vec3 nrmFar(vec2 xz){vec2 n=(inNear(xz)?textureLod(tNrm,xz/6144.+.5,3.):textureLod(tFNrm,xz/24576.+.5,0.)).xy*2.-1.;return normalize(vec3(n.x,sqrt(max(.02,1.-dot(n,n))),n.y));}
`;

function noiseTile() { // four independent smooth channels, each spread evenly over 0..1
  const N = 256, out = new Uint8Array(N * N * 4), R = rng(11);
  for (let c = 0; c < 4; c++) {
    const a = new Float32Array(N * N); let amp = 1;
    for (let o = 0, f = 8; o < 4; o++, f *= 2, amp *= .5) {
      const g = new Float32Array(f * f * 2); for (let i = 0; i < f * f; i++) { const t = R() * 6.283; g[2 * i] = Math.cos(t); g[2 * i + 1] = Math.sin(t); }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const X = x * f / N, Y = y * f / N, ix = X | 0, iy = Y | 0, u = X - ix, v = Y - iy, q = (i, j) => { const k = ((iy + j) % f) * f + (ix + i) % f; return g[2 * k] * (u - i) + g[2 * k + 1] * (v - j); };
        const su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10), a0 = q(0, 0), a1 = q(1, 0), b0 = q(0, 1), b1 = q(1, 1);
        a[y * N + x] += amp * (a0 + (a1 - a0) * su + ((b0 + (b1 - b0) * su) - (a0 + (a1 - a0) * su)) * sv);
      }
    }
    const idx = new Uint32Array(N * N).map((_, i) => i).sort((p, q) => a[p] - a[q]); idx.forEach((k, r) => out[k * 4 + c] = r / (N * N) * 255.99);
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function noise3D() { // perlin-worley base + worley detail
  const N = 48, d = new Uint8Array(N * N * N * 2), R = rng(5);
  const layer = f => { const p = new Float32Array(f * f * f * 3).map(() => R()); return (x, y, z) => { const X = x * f, Y = y * f, Z = z * f, ix = X | 0, iy = Y | 0, iz = Z | 0; let m = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = (ix + i + f) % f, cy = (iy + j + f) % f, cz = (iz + k + f) % f, q = (cz * f * f + cy * f + cx) * 3, dx = ix + i + p[q] - X, dy = iy + j + p[q + 1] - Y, dz = iz + k + p[q + 2] - Z, e = dx * dx + dy * dy + dz * dz; if (e < m) m = e; } return 1 - Math.min(1, Math.sqrt(m)); }; };
  const a = layer(4), b = layer(8), c = layer(16);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, w = z / N, A = a(u, v, w), B = b(u, v, w), C = c(u, v, w), i = (z * N * N + y * N + x) * 2; d[i] = 255 * Math.min(1, A * .62 + B * .28 + C * .14); d[i + 1] = 255 * Math.min(1, B * .55 + C * .5); }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const PANO = /* glsl */`
precision highp float;precision highp sampler3D;varying vec2 vUv;uniform vec3 uS,uE,uGround,uTint;uniform float uMie,uCov,uNight,uOver;uniform sampler3D tC;uniform sampler2D tNoise;
const float R0=6371.,R1=6451.;const vec3 bR=vec3(5.802,13.558,33.1)*1e-3;const vec3 bO=vec3(.65,1.881,.085)*1e-3;
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.5),max(0.,1.-abs(h-25.)/15.));}
vec3 ext(vec3 od){return bR*od.x+vec3(4.4e-3*uMie)*od.y+bO*od.z;}
vec3 sunT(vec3 p){vec2 g=sph(p,uS,R0-1.);if(g.x>0.&&g.x<1e8)return vec3(0.);float L=sph(p,uS,R1).y;vec3 od=vec3(0.);for(int i=0;i<10;i++){float t=pow((float(i)+.5)/10.,1.6)*L;od+=dens(max(0.,length(p+uS*t)-R0))*L*.1*1.6*pow((float(i)+.5)/10.,.6);}return exp(-ext(od));}
vec3 sky(vec3 d,vec3 o,float mx){float L=min(sph(o,d,R1).y,mx);float mu=dot(d,uS);float pr=.0596831*(1.+mu*mu);const float g=.78;float pm=.1193662*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
 vec3 od=vec3(0.),r=vec3(0.);float pt=0.;for(int i=0;i<28;i++){float t=pow((float(i)+1.)/28.,2.)*L,dt=t-pt;vec3 p=o+d*(pt+dt*.5);vec3 q=dens(max(0.,length(p)-R0));od+=q*dt;vec3 T=exp(-ext(od));vec3 s=sunT(p);r+=dt*T*(s*(bR*q.x*pr+4.0e-3*uMie*q.y*pm)+(s*.055+.008*max(uS.y+.08,0.))*(bR*q.x+4.0e-3*uMie*q.y));pt=t;}return r*uE;}
float hg(float g,float m){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
float cl(vec3 p,bool fine){float y=(p.y-2.1)/1.9;if(y<0.||y>1.)return 0.;vec2 w=texture(tNoise,p.xz/61.+.13).rg;float c=uCov+(w.r-.5)*.34;float n=texture(tC,p*vec3(.085,.12,.085)).r;float s=smoothstep(0.,.10,y)*smoothstep(1.,.35,y);
 float d=n*(.35+.65*s)-(1.-c)*.92+.10*s;if(d<=0.)return 0.;if(fine)d-=(1.-texture(tC,p*.52).g)*.17*(1.-d);return max(d,0.)*s*3.4;}
vec4 clouds(vec3 d,vec3 base,vec3 sc){if(d.y<.012)return vec4(0.);float t0=1.9/d.y,t1=3.8/d.y;t1=min(t1,t0+16.);if(t0>95.)return vec4(0.);float n=64.,dt=(t1-t0)/n;float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
 float mu=dot(d,uS);float ph=mix(hg(.62,mu),hg(-.28,mu),.42)+hg(.93,mu)*.05;vec3 c=vec3(0.);float T=1.,dist=0.,wt=0.;
 for(float i=0.;i<n;i++){float t=t0+(i+j)*dt;vec3 p=vec3(0.,.2,0.)+d*t;float q=cl(p,true);if(q>.003){float od=0.;float st=.10;vec3 lp=p;for(int k=0;k<6;k++){lp+=uS*st;od+=cl(lp,k<3)*st;st*=1.55;}
   float a=exp(-od*7.5)+.28*exp(-od*1.9)+.05;float pw=1.-.75*exp(-q*3.5);vec3 S=sc*a*pw*(ph*4.1+.10)+base*(.42+.58*smoothstep(2.1,3.9,p.y));float e=exp(-q*dt*8.5);c+=T*(1.-e)*S;dist+=T*(1.-e)*t;wt+=T*(1.-e);T*=e;if(T<.01)break;}}
 float A=1.-T;if(wt>0.)dist/=wt;return vec4(c,A);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){float th=(vUv.y)*3.14159265;float ph=(vUv.x-.5)*6.2831853;float sy=cos(th);vec3 d=vec3(cos(ph)*sin(th),sy,sin(ph)*sin(th));
 if(d.y<-.012){float f=smoothstep(0.,-.35,d.y);gl_FragColor=vec4(uGround*mix(1.,.8,f),1.);return;}
 vec3 e=d;e.y=max(e.y,.0015);e=normalize(e);vec3 o=vec3(0.,R0+4.4,0.);vec3 c=sky(e,o,1e9);
 vec3 sc=uE*uTint*sunT(vec3(0.,R0+7.4,0.));vec3 amb=sky(normalize(vec3(.3,.9,.2)),o,1e9)*1.25+sky(normalize(vec3(-uS.x,.25,-uS.z)),o,1e9)*.35;
 // high thin cirrus
 if(d.y>.03){vec2 q=d.xz/d.y*8.;vec2 r=mat2(.82,.57,-.57,.82)*q;float n=texture(tNoise,r*vec2(.012,.045)+.2).r*.55+texture(tNoise,r*vec2(.05,.16)).g*.30+texture(tNoise,r*vec2(.17,.44)).b*.15;float m=texture(tNoise,q*.006+.7).a;float a=smoothstep(.48,.86,n*.62+m*.42)*smoothstep(.03,.16,d.y)*.55*(1.-uOver);float mu=dot(d,uS);c=mix(c,sc*(.055+.10*pow(max(mu,0.),6.))+amb*.55,a*.75);}
 if(uOver>.5){amb=vec3(dot(amb,vec3(.3,.5,.2)))*vec3(.95,.99,1.06)*1.5;float n=texture(tNoise,d.xz/(d.y+.16)*.10).r*.6+texture(tNoise,d.xz/(d.y+.16)*.31+.4).g*.4;c=amb*mix(.62,1.12,smoothstep(.15,.85,n))*mix(1.12,.86,smoothstep(.0,.6,d.y));}
 vec4 k=uOver>.5?vec4(0.):clouds(d,amb,sc);float fade=exp(-max(0.,1.9/max(d.y,.01))/46.);k*=fade*fade*.0+fade;c=c*(1.-k.a)+k.rgb;
 if(uNight>0.){vec3 a=abs(d);vec2 g=a.x>a.y&&a.x>a.z?d.yz/a.x:a.y>a.z?d.xz/a.y:d.xy/a.z;g=g*190.+(a.x>a.y&&a.x>a.z?0.:a.y>a.z?400.:900.);vec2 id=floor(g),f=fract(g)-.5;float r=h21(id);vec2 of=vec2(h21(id+7.),h21(id+3.))-.5;float s=smoothstep(.10,.0,length(f-of*.7))*step(.955,r)*pow(h21(id+11.),5.)*2.6;float bw=dot(d,normalize(vec3(.35,.28,-.75)));float mw=exp(-bw*bw*16.)*(.35+.65*texture(tNoise,d.xz*.9+d.y).r)*(.4+.6*texture(tNoise,d.xy*2.3).g);
  c+=(s*mix(vec3(.75,.85,1.),vec3(1.,.86,.7),h21(id+5.))+mw*vec3(.030,.034,.048)+vec3(.0025,.0035,.0065))*uNight*(1.-k.a)*smoothstep(-.01,.18,d.y);}
 gl_FragColor=vec4(max(c,0.),1.);}`;

export class Sky {
  constructor(r, q) {
    this.r = r; G.tNoise.value = noiseTile(); const w = q.pano;
    const rt = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...o });
    this.pano = rt(w, w / 2, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping });
    this.pano.texture.generateMipmaps = false; G.uPano.value = this.pano.texture;
    this.mat = fs(PANO, { uS: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3() }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uGround: { value: new THREE.Vector3() }, uMie: { value: 1 }, uCov: { value: .5 }, uNight: { value: 0 }, uOver: { value: 0 }, tC: { value: noise3D() }, tNoise: G.tNoise });
    this.small = new THREE.WebGLRenderTarget(64, 32, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.copy = fs('varying vec2 vUv;uniform sampler2D t;void main(){vec3 c=vec3(0.);for(int j=0;j<4;j++)for(int i=0;i<4;i++)c+=textureLod(t,vUv+(vec2(i,j)-1.5)/vec2(256.,128.),0.).rgb;gl_FragColor=vec4(c/16.,1.);}', { t: { value: this.pano.texture } });
    // heightfield shadows
    const S = q.sunMap; this.sunN = rt(S, S, { type: THREE.HalfFloatType, format: THREE.RedFormat }); this.sunF = rt(q.sunMap, q.sunMap, { format: THREE.RedFormat }); G.tSun.value = this.sunN.texture; G.tFSun.value = this.sunF.texture;
    const sh = (size, far) => fs(`precision highp float;varying vec2 vUv;uniform vec3 uS;${HGT}
void main(){vec2 p=(vUv-.5)*${size}.;float h0=${far ? 'hFar(p)' : 'hNear(p,0)'};vec2 d=normalize(uS.xz);float s=uS.y/length(uS.xz);float m=-20.;float t=${far ? '14.' : '3.2'};
 for(int i=0;i<${far ? 100 : 96};i++){vec2 q=p+d*t;if(max(abs(q.x),abs(q.y))>12270.)break;float l=log2(t*.012+1.);m=max(m,hAt(q,clamp(int(l),0,4))-t*s-h0-t*.0015);t*=${far ? '1.07' : '1.082'};if(t*s>2600.)break;}
 gl_FragColor=vec4(clamp(m,-20.,400.),0.,0.,1.);}`, { uS: this.mat.uniforms.uS, tNear: G.tNear, tFar: G.tFar });
    this.shN = sh(6144, false); this.shF = sh(24576, true);
    // mountains seen in paint, glass and water
    this.env = rt(q.envs || 256, (q.envs || 256) / 2, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping }); this.env.texture.generateMipmaps = true;
    this.envMat = fs(`precision highp float;precision highp sampler2DArray;varying vec2 vUv;uniform vec3 uEye;uniform vec3 uRoad;${COMMON}${HGT}${SURFACE}${MARCH}
void main(){float th=vUv.y*3.14159265,ph=(vUv.x-.5)*6.2831853;vec3 d=vec3(cos(ph)*sin(th),cos(th),sin(ph)*sin(th));vec3 c=panoL(d,2.);float t=d.y<-.35?-2.:marchTerrain(uEye,d,2.5,.075,64);
 if(t>0.){vec3 p=uEye+d*t;c=air(shadeFar(p,nrmFar(p.xz)),p);}else if(t<-1.5){float g=(uSunCol.g*max(uSunDir.y,0.)*terrainSun(uEye.xz,0.)+ambient(vec3(0.,1.,0.)).g)*.3183;c=uRoad*g;}
 gl_FragColor=vec4(min(c,vec3(60.)),1.);}`, { ...G, uEye: { value: new THREE.Vector3() }, uRoad: { value: new THREE.Vector3(.17, .155, .14) } });
    G.tEnv.value = this.env.texture; this.envT = 0;
    // dome drawn behind everything
    const dome = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { ...G, uDisk: { value: new THREE.Color() }, uMoon: { value: 0 } },
      vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
      fragmentShader: `precision highp sampler2DArray;varying vec3 vD;uniform vec3 uDisk;uniform float uMoon;${COMMON}
void main(){vec3 d=normalize(vD);vec2 u=dirUV(d);vec2 dx=dFdx(u),dy=dFdy(u);if(abs(dx.x)>.4)dx.x=0.;if(abs(dy.x)>.4)dy.x=0.;vec3 c=textureGrad(uPano,u,dx,dy).rgb;
 float mu=dot(d,uSunDir);float r=mix(.99996,.99989,uMoon);float k=smoothstep(r-.00001,r+.00001,mu);float occ=1.-smoothstep(.25,.8,dot(textureLod(uPano,u,0.).rgb,vec3(.33))/max(dot(uDisk,vec3(.012)),1e-3)*0.);
 if(uMoon>.5){vec3 t=normalize(cross(uSunDir,vec3(0.,1.,0.))),b=cross(t,uSunDir);vec2 q=vec2(dot(d,t),dot(d,b))*70.;c+=uDisk*k*(.55+.45*texture(tNoise,q*.33+.2).r);}else c+=uDisk*k*occ+uDisk*.0009*pow(max(mu,0.),900.);
 gl_FragColor=vec4(c,1.);}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), dome); this.dome.frustumCulled = false; this.dome.renderOrder = 50;
  }
  // tp: {az, el (deg), cov, mie, haze, mist, night, over, e}
  *set(tp) {
    const r = this.r, u = this.mat.uniforms, az = tp.az * Math.PI / 180, el = tp.el * Math.PI / 180; this.tp = tp;
    const s = u.uS.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); const E = tp.night ? [.055, .068, .10] : [20, 19.2, 18.2]; u.uE.value.fromArray(E); u.uMie.value = tp.mie; u.uCov.value = tp.cov; u.uNight.value = tp.night; u.uOver.value = tp.over || 0; const ti = tp.tint || [1, 1, 1]; u.uTint.value.fromArray(ti);
    G.uSunDir.value.copy(s); G.uAir.value.set(tp.haze, tp.mist || 0, tp.night || 0, 0); G.uCloudSh.value = tp.over ? .1 : tp.csh ?? .5; G.uSnow.value = tp.snow ?? MAP.snow;
    // direct sun after the atmosphere, integrated on the CPU
    let od = [0, 0, 0]; const R0 = 6371, o = R0 + 4.4, b = o * s.y, L = -b + Math.sqrt(b * b - o * o + 6451 * 6451); for (let i = 0; i < 200; i++) { const t = (i + .5) / 200 * L, h = Math.sqrt(o * o + t * t + 2 * o * t * s.y) - R0; od[0] += Math.exp(-h / 8) * L / 200; od[1] += Math.exp(-h / 1.5) * L / 200; od[2] += Math.max(0, 1 - Math.abs(h - 25) / 15) * L / 200; }
    const bR = [5.802e-3, 13.558e-3, 33.1e-3], bO = [.65e-3, 1.881e-3, .085e-3], T = [0, 1, 2].map(i => Math.exp(-(bR[i] * od[0] + 4.4e-3 * tp.mie * od[1] + bO[i] * od[2]))), k = tp.over ? .10 : 1;
    G.uSunCol.value.setRGB(E[0] * T[0] * k * ti[0], E[1] * T[1] * k * ti[1], E[2] * T[2] * k * ti[2]); const D = this.dome.material.uniforms; D.uMoon.value = tp.night ? 1 : 0; D.uDisk.value.setRGB(...T.map((t, i) => (tp.night ? 9 : 1500) * t * k * k));
    const tile = function* (m, rt, nx, ny, y0 = 0, y1 = 1, mips = false) { const w = rt.width, h = rt.height; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { rt.scissorTest = true; const a = Math.floor(h * (y0 + (y1 - y0) * j / ny)), b2 = Math.floor(h * (y0 + (y1 - y0) * (j + 1) / ny)); rt.scissor.set(Math.floor(w * i / nx), a, Math.ceil(w / nx) + 1, b2 - a); rt.viewport.set(0, 0, w, h); const last = mips && i === nx - 1 && j === ny - 1; if (mips) rt.texture.generateMipmaps = last; pass(r, m, rt); if (mips) rt.texture.generateMipmaps = false; yield; } rt.scissorTest = false; };
    // rows run from zenith (v=0) to nadir (v=1)
    yield* tile(this.mat, this.pano, 6, 4, 0, .51, true);
    this.sh(tp, false); yield* tile(this.mat, this.pano, 1, 1, .5, 1, true); this.sh(tp, true);
    r.setRenderTarget(null); yield;
    yield* tile(this.shN, this.sunN, 4, 4); yield* tile(this.shF, this.sunF, 2, 2); r.setRenderTarget(null);
  }
  sh(tp, full) {
    const r = this.r, W = 64, H = 32, px = new Float32Array(W * H * 4); pass(r, this.copy, this.small); r.readRenderTargetPixels(this.small, 0, 0, W, H, px);
    const s = Array.from({ length: 9 }, () => [0, 0, 0]), c = [.282095, .488603, .488603, .488603, 1.092548, 1.092548, .315392, 1.092548, .546274], A = [Math.PI, 2.0944, 2.0944, 2.0944, .785398, .785398, .785398, .785398, .785398]; let up = [0, 0, 0];
    for (let j = 0; j < (full ? H : H / 2); j++) for (let i = 0; i < W; i++) { const th = (j + .5) / H * Math.PI, ph = ((i + .5) / W - .5) * 2 * Math.PI, y = Math.cos(th), sn = Math.sin(th), x = Math.cos(ph) * sn, z = Math.sin(ph) * sn, dw = Math.PI / H * 2 * Math.PI / W * sn, b = [1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], k = (j * W + i) * 4; for (let q = 0; q < 3; q++) { const v = Math.min(px[k + q], 40) * dw; if (y > 0) up[q] += v * y; for (let n = 0; n < 9; n++) s[n][q] += v * b[n] * c[n] * c[n] * A[n]; } }
    s.forEach((v, n) => G.uSH.value[n].fromArray(v)); this.up = up;
    if (!full) { const al = tp.over ? [.5, .5, .52] : [.27, .225, .175], S = G.uSunCol.value, sy = Math.max(G.uSunDir.value.y, 0); this.mat.uniforms.uGround.value.set(al[0] * (up[0] + S.r * sy * .7) / Math.PI, al[1] * (up[1] + S.g * sy * .7) / Math.PI, al[2] * (up[2] + S.b * sy * .7) / Math.PI); }
  }
  updateEnv(eye, dt) { this.envT -= dt; if (this.envT > 0) return; this.envT = .12; this.envMat.uniforms.uEye.value.copy(eye); const c = G.uCam.value.clone(); G.uCam.value.copy(eye); const on = G.uEnvOn.value; G.tEnv.value = null; G.uEnvOn.value = 0; pass(this.r, this.envMat, this.env); G.tEnv.value = this.env.texture; G.uCam.value.copy(c); G.uEnvOn.value = this.envOff ? 0 : 1; }
}
