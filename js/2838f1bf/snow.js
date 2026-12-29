// Snow close up: the tracks that tyres press into it, the banks a plough leaves along the road, and how light gets in and out of it.
import * as THREE from '../../vendor/three-276d0543.js';
import { G, LITE, patch } from './common.js';
import { HGT } from './sky.js';
import { MAP } from './maps.js';

const U = v => ({ value: v }), none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
Object.assign(G, { tTread: U(none), uTread: U(new THREE.Vector4(1, 1e6, 1e6, 0)) }); // size of the square of ground that remembers tracks, its middle, and whether it is in use

// what snow adds to a material: tracks, and the light that wanders through it
export const TRACKS = /* glsl */`uniform sampler2D tTread;uniform vec4 uTread;
// how deep the ground is pressed here (r) and how much was pushed up beside the tyre (g); b fades out toward the edge of what is remembered
vec3 treadAt(vec2 p){vec2 q=abs(p-uTread.yz);float f=uTread.w*(1.-smoothstep(uTread.x*.40,uTread.x*.48,max(q.x,q.y)));return f>0.?vec3(textureLod(tTread,p/uTread.x,0.).rg*f,f):vec3(0.);}
float lift(vec3 t){return t.g*.42*(1.-t.r)-t.r;}
// slope of the tracks (xy), how deep (z), and how much sun reaches the bottom (w), for snow that is so many metres deep
vec4 tracks(vec2 p,float deep){vec3 a=treadAt(p);if(a.z<=0.)return vec4(0.,0.,0.,1.);const float e=.055;float h=lift(a),l=length(uSunDir.xz)+1e-3;vec2 g=vec2(lift(treadAt(p+vec2(e,0.)))-h,lift(treadAt(p+vec2(0.,e)))-h)*deep/e;
 float s=(max(lift(treadAt(p+uSunDir.xz/l*.09)),lift(treadAt(p+uSunDir.xz/l*.18))-.25)-h)*deep/(.12*max(uSunDir.y,.05)/l);return vec4(g,a.r,1.-smoothstep(.55,1.5,s)*.85);}
`;
// ---------- the tracks: a square of ground around the car, kept as a picture that wraps round, so nothing has to be moved when the car does
const M = 128;
export class Tread {
  constructor(q) {
    const [S, L] = q.tread || (q.mini ? [0, 0] : q.lite ? [2048, 88] : [3072, 112]); this.on = false; this.seen = new Map(); if (!S) return; this.S = S; this.L = L; this.c = [1e9, 1e9];
    this.rt = new THREE.WebGLRenderTarget(S, S, { format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: false });
    const g = this.g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < M; i++) ix.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 1, 4 * i + 3, 4 * i + 2); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 12), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(M * 12), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: 104, /* the larger of the two */ blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'attribute vec3 aT;varying vec3 vT;void main(){vT=aT;gl_Position=vec4(position.xy,0.,1.);}',
      // blocks of rubber leave a pattern at the bottom of the track; what they push aside lies along its edges
      fragmentShader: 'varying vec3 vT;void main(){float a=abs(vT.x),w=.118;float b=step(.42,fract(vT.y*7.+a*2.6*sign(vT.x)))*.24;float p=(1.-smoothstep(w-.02,w+.025,a))*(1.-b),r=smoothstep(w,w+.045,a)*(1.-smoothstep(w+.05,w+.16,a));gl_FragColor=vec4(p*vT.z,r*vT.z,0.,1.);}' });
    this.scene = new THREE.Scene(); const me = new THREE.Mesh(g, m); me.frustumCulled = false; this.scene.add(me); this.cam = new THREE.Camera(); this.n = 0;
  }
  wipe() { this.c = [1e9, 1e9]; this.seen.clear(); }
  // one stretch of track from where a wheel was to where it is
  line(key, x, z, deep, half = .29) {
    const l = this.seen.get(key); if (!l) { this.seen.set(key, [x, z, 0]); return; } const dx = x - l[0], dz = z - l[1], d = Math.hypot(dx, dz); if (d < .10) return; if (d > 4) { l[0] = x; l[1] = z; return; } if (this.n > M - 5) return;
    const L = this.L, nx = -dz / d * half, nz = dx / d * half, ox = Math.floor((x + l[0]) / 2 / L) * L, oz = Math.floor((z + l[1]) / 2 / L) * L, e = .03 / d, P = this.g.attributes.position.array, T = this.g.attributes.aT.array, X0 = (l[0] - dx * e - ox) / L * 2 - 1, Z0 = (l[1] - dz * e - oz) / L * 2 - 1, X1 = (x + dx * e - ox) / L * 2 - 1, Z1 = (z + dz * e - oz) / L * 2 - 1, a = nx / L * 2, b = nz / L * 2, near = v => v < -.96 ? 2 : v > .96 ? -2 : 0, sx = near((X0 + X1) / 2), sz = near((Z0 + Z1) / 2);
    for (const [u, v] of sx && sz ? [[0, 0], [sx, 0], [0, sz], [sx, sz]] : sx ? [[0, 0], [sx, 0]] : sz ? [[0, 0], [0, sz]] : [[0, 0]]) { const k = this.n++ * 12; P.set([X0 - a + u, Z0 - b + v, 0, X0 + a + u, Z0 + b + v, 0, X1 - a + u, Z1 - b + v, 0, X1 + a + u, Z1 + b + v, 0], k); T.set([-half, l[2], deep, half, l[2], deep, -half, l[2] + d, deep, half, l[2] + d, deep], k); }
    l[0] = x; l[1] = z; l[2] = (l[2] + d) % 1000;
  }
  // car: yours, cars: whoever is near, in either of the two forms they come in
  update(r, on, car, cars) {
    if (!this.rt) return; if (!on) { if (this.on) { this.on = false; G.uTread.value.w = 0; this.wipe(); } return; }
    const { L, S, rt, c } = this, st = 4, x = Math.round(car.p.x / st) * st, z = Math.round(car.p.z / st) * st, au = r.autoClear, old = r.getRenderTarget(); this.on = true; G.tTread.value = rt.texture; G.uTread.value.set(L, x, z, 1);
    // ground that comes into the square starts untouched
    if (x !== c[0] || z !== c[1]) {
      const cc = r.getClearColor(this.cc ||= new THREE.Color()), ca = r.getClearAlpha(), wipe = (a, b, w, h) => { const u = ((a / L) % 1 + 1) % 1 * S, v = ((b / L) % 1 + 1) % 1 * S, W = w / L * S, H = h / L * S; for (const i of [0, -S]) for (const j of [0, -S]) { const x0 = Math.max(0, u + i), y0 = Math.max(0, v + j), x1 = Math.min(S, u + i + W), y1 = Math.min(S, v + j + H); if (x1 > x0 && y1 > y0) { rt.scissor.set(Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0), Math.ceil(y1 - y0)); r.setRenderTarget(rt); r.clear(true, false, false); } } };
      r.setClearColor(0, 0); rt.scissorTest = true; const dx = x - c[0], dz = z - c[1]; if (Math.abs(dx) >= L || Math.abs(dz) >= L) wipe(x - L / 2, z - L / 2, L, L); else { if (dx) wipe(dx > 0 ? c[0] + L / 2 : x - L / 2, z - L / 2, Math.abs(dx), L); if (dz) wipe(x - L / 2, dz > 0 ? c[1] + L / 2 : z - L / 2, L, Math.abs(dz)); } rt.scissorTest = false; rt.scissor.set(0, 0, S, S); r.setClearColor(cc, ca); this.c = [x, z];
    }
    this.n = 0; car.wh?.forEach((w, i) => { if (w.on) this.line('m' + i, w.cp.x, w.cp.z, 1); else this.seen.delete('m' + i); });
    for (const v of cars) { const p = v.c?.p || v.p; if (Math.abs(p.x - x) > L * .48 || Math.abs(p.z - z) > L * .48) { if (v.trk) { v.trk = 0; for (let i = 0; i < 4; i++) this.seen.delete(v.tid + i); } continue; } v.tid ||= 't' + (Tread.ids = (Tread.ids || 0) + 1) + '_'; v.trk = 1;
      if (v.c?.wh) v.c.wh.forEach((w, i) => { if (w.on && w.cp) this.line(v.tid + i, w.cp.x, w.cp.z, 1); }); else if (v.k) { const w = v.k.hw * .82, rx = Math.cos(v.yaw) * w, rz = -Math.sin(v.yaw) * w; if (v.k.hw < .5) this.line(v.tid + 0, p.x, p.z, .9, .2); else { this.line(v.tid + 0, p.x - rx, p.z - rz, 1); this.line(v.tid + 1, p.x + rx, p.z + rz, 1); } } }
    if (this.n) { const g = this.g; g.attributes.position.needsUpdate = g.attributes.aT.needsUpdate = true; g.setDrawRange(0, this.n * 6); r.autoClear = false; r.setRenderTarget(rt); r.render(this.scene, this.cam); r.autoClear = au; } r.setRenderTarget(old);
  }
}

// ---------- the banks: snow the plough has pushed to both sides, a real shape that gives way under a wheel
const T = [4.02, 4.22, 4.42, 4.62, 4.82, 5.02, 5.25, 5.5, 5.8, 6.2, 6.7, 7.3], LONG = 48; // metres from the middle of the road; length of one piece
export class Banks {
  constructor(w, scene, q) {
    this.w = w; const c = w.c, W = 1024, R = Math.ceil(c.n / W), d = new Float32Array(W * R * 2 * 4); for (let i = 0; i < c.n; i++) { d.set([c.x[i], c.y[i], c.z[i], c.br[i]], i * 4); d.set([c.tx[i], c.tz[i], c.b[i], 0], (W * R + i) * 4); }
    const t = new THREE.DataTexture(d, W, R * 2, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.lv = q.mini ? [[1.5, 40], [4, 170], [12, 600]] : q.lite ? [[.6, 48], [2, 190], [8, 900]] : [[.4, 60], [1.5, 230], [6, 1400]]; this.k = Math.floor(c.len / LONG); this.len = c.len / this.k; this.at = null;
    const uni = this.uni = { tLine: U(t), uLine: U(new THREE.Vector4(c.n, c.st, R, c.len)) }, m = this.mat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const vp = `attribute float iB;uniform highp sampler2D tLine;uniform vec4 uLine;uniform highp sampler2D tNz;varying vec4 vB;
void line(float s,out vec4 a,out vec4 b){float f=mod(s/uLine.y,uLine.x),g=floor(f);int i=int(g),j=(i+1)%int(uLine.x+.5),R=int(uLine.z+.5);f-=g;ivec2 p=ivec2(i%1024,i/1024),q=ivec2(j%1024,j/1024);a=mix(texelFetch(tLine,p,0),texelFetch(tLine,q,0),f);b=mix(texelFetch(tLine,p+ivec2(0,R),0),texelFetch(tLine,q+ivec2(0,R),0),f);}
// a point of the bank, so far along the road and so far from its middle; out comes how high it stands above the ground, too
vec3 bank(float s,float t,float sd,out float h){vec4 a,b;line(s,a,b);vec2 p=a.xz+vec2(-b.y,b.x)*t*sd;float tt=min(t,5.9),y=a.y+b.z*tt*sd+.035*(1.-pow(min(1.,t/4.2),2.));
 vec4 n1=textureLod(tNz,vec2(s/41.,sd*.29+.21),0.),n2=textureLod(tNz,p/3.7,0.),n3=textureLod(tNz,p/1.13,0.);float tc=4.98+(n1.r-.5)*.8,k=smoothstep(uSnowB-60.,uSnowB+130.,a.y+(n1.b-.5)*60.)*(1.-a.w);
 float in1=smoothstep(4.02+(n1.a-.5)*.25,tc,t),o1=1.-smoothstep(tc,tc+2.1,t);h=((.24+.66*smoothstep(.25,.8,n1.g))*in1*in1+(n2.g-.5)*.22*in1+(n3.r-.5)*.09*in1)*o1*k;
 if(uTreadB.w>0.&&h>.02){vec2 q=abs(p-uTreadB.yz);if(max(q.x,q.y)<uTreadB.x*.46){float d=0.;for(int i=0;i<5;i++)d=max(d,textureLod(tTreadB,(p+vec2(i==1?.14:i==2?-.14:0.,i==3?.14:i==4?-.14:0.))/uTreadB.x,0.).r);h*=1.-.80*d;}}
 y=mix(y,hNear(p,0),smoothstep(5.0,5.9,t));return vec3(p.x,y+h-.035-.07*smoothstep(5.4,6.4,t)-step(7.,t)*.25-.05*(1.-k),p.y);}
`, own = 'uniform highp usampler2D tNear;', hgt = HGT.replace('uniform highp usampler2D tNear,tFar;', own).replace(/float hFar[^\n]*\n/, '').replace(/float hAt[^\n]*\n/, '');
    const uB = 'uniform float uSnowB;uniform vec4 uTreadB;uniform sampler2D tTreadB;', body = `float hh,h1;vec3 B0=bank(iB+position.z,position.x,position.y,hh);float s1=iB+position.z;
 vec3 B1=bank(s1+.35,position.x,position.y,h1),B2=bank(s1,position.x+.16,position.y,h1);vec3 bn=normalize(cross(B2-B0,B1-B0));if(bn.y<0.)bn=-bn;vB=vec4(hh,position.x,s1,position.y);`;
    const uu = { ...uni, tNz: G.tNoise, tNear: G.tNear, uSnowB: G.uSnow, uTreadB: G.uTread, tTreadB: G.tTread }, vpars = uB + vp.replace('void line(', hgt + 'void line(');
    patch(m, { key: 'bank', defines: ['SNOWY 1', ...(q.lite || q.mini ? [] : ['SNOW_GLINT 1'])], uniforms: uu, vpars, v: [['#include <beginnormal_vertex>', body + 'vec3 objectNormal=bn;'], ['#include <begin_vertex>', 'vec3 transformed=B0;']],
      fpars: 'float snK=1.,snT=0.,snS=1.;varying vec4 vB;' + TRACKS + 'vec3 snN;', f: [['#include <map_fragment>', `
 vec2 xz=vWPos.xz;float bd=length(vWPos-uCam),nf=1.-smoothstep(16.,60.,bd);vec4 n1=texture(tNoise,xz/2.6),n2=texture(tNoise,xz/.71);vec3 N=normalize((vec4(normalize(vNormal),0.)*viewMatrix).xyz);
 vec3 b1=textureGrad(tNor,vec3(xz/.95,1.),dFdx(xz)/.95,dFdy(xz)/.95).rgb*vec3(2.,2.,1.)-vec3(1.,1.,0.),b2=textureGrad(tNor,vec3(xz/2.3,5.),dFdx(xz)/2.3,dFdy(xz)/2.3).rgb*vec3(2.,2.,1.)-vec3(1.,1.,0.);
 if(vB.y>5.5&&vB.x+(n1.r-.5)*.26+(n2.g-.5)*.18<.10)discard; // the far edge ends in crumbs, not in a line
 // the side toward the road is broken lumps with grit in them; behind the crest it lies as it fell
 float face=(1.-smoothstep(4.7,5.5,vB.y+(n1.r-.5)*.6))*smoothstep(.02,.12,vB.x);float mkb=texture(tMask,xz/6144.+.5).g;vec4 tk=bd<50.?tracks(xz,.09):vec4(0.,0.,0.,1.);snS=tk.w;snN=normalize(N+vec3(-tk.x,0.,-tk.y)+vec3(b1.x,0.,-b1.y)*face*.75*nf+vec3(b2.x,0.,-b2.y)*.45*nf);
 float grit=smoothstep(.56,.92,n1.g*.5+n2.r*.5+face*.12)*face;diffuseColor.rgb=mix(vec3(.85,.88,.92),vec3(.47,.43,.38),grit*.62)*(1.-.16*tk.z);amb_ao=mix(.72,1.,smoothstep(.0,.30,vB.x))*(1.-.40*tk.z)*mix(1.,.55+.45*b1.z,face*nf);amb_ao*=mix(mix(.8,1.,mkb),mkb*.90,smoothstep(5.,6.2,vB.y));snT=smoothstep(.10,.5,vB.x)*(1.-smoothstep(5.0,6.0,vB.y))*(1.-grit);snK=1.-grit*.8;`],
        ['#include <roughnessmap_fragment>', 'float roughnessFactor=.72;'], ['#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(snN,0.)).xyz);']] });
    const dm = new THREE.MeshDepthMaterial(); dm.onBeforeCompile = s => { Object.assign(s.uniforms, uu); s.vertexShader = s.vertexShader.replace('void main() {', vpars + '\nvoid main() {').replace('#include <begin_vertex>', body + 'vec3 transformed=B0;'); }; dm.customProgramCacheKey = () => 'bankdepth';
    this.g = new THREE.Group(); this.g.name = 'banks'; this.me = this.lv.map(([st], l) => {
      const rows = Math.ceil(this.len / st) + 1, p = [], ix = [], X = l === 2 ? T.filter((_, i) => i % 2 === 1) : l === 1 && !q.mini ? T : T, n = X.length; for (const sd of [1, -1]) { const o = p.length / 3; for (let r = 0; r < rows; r++) for (const t of X) p.push(t, sd, Math.min(r * st, this.len)); for (let r = 0; r < rows - 1; r++) for (let i = 0; i < n - 1; i++) { const a = o + r * n + i, b = a + 1, e = a + n, f = e + 1; sd > 0 ? ix.push(a, b, e, b, f, e) : ix.push(a, e, b, b, e, f); } }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length).fill(.577), 3)); g.setIndex(ix); const at = new THREE.InstancedBufferAttribute(new Float32Array(this.k), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iB', at); g.instanceCount = 0;
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = l === 0 && !q.mini; o.customDepthMaterial = dm; this.g.add(o); return { o, g, at }; });
    this.mid = Array.from({ length: this.k }, (_, i) => { const o = w.at((i + .5) * this.len, {}); return [o.x, o.y, o.z]; }); this.g.visible = false; scene.add(this.g); this.fr = new THREE.Frustum(); this.fr2 = new THREE.Frustum(); this.sp = new THREE.Sphere(); this.pm = new THREE.Matrix4();
  }
  // which pieces are in view, and how finely each has to be drawn
  update(cam, rear) {
    const on = this.g.visible = G.uSnow.value < 200; if (!on) return; const e = cam.position, n = [0, 0, 0]; this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm); if (rear) this.fr2.setFromProjectionMatrix(this.pm.multiplyMatrices(rear.projectionMatrix, rear.matrixWorldInverse));
    for (let i = 0; i < this.k; i++) { const [x, y, z] = this.mid[i], d = Math.hypot(x - e.x, z - e.z) - LONG / 2; if (d > this.lv[2][1]) continue; const l = d < this.lv[0][1] ? 0 : d < this.lv[1][1] ? 1 : 2; if (l) { this.sp.center.set(x, y, z); this.sp.radius = LONG * .62 + 8; if (!this.fr.intersectsSphere(this.sp) && !(rear && this.fr2.intersectsSphere(this.sp))) continue; } this.me[l].at.array[n[l]++] = i * this.len; }
    this.me.forEach((m, l) => { m.g.instanceCount = n[l]; m.o.visible = n[l] > 0; m.at.needsUpdate = true; });
  }
}
