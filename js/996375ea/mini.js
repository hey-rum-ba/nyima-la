// Drawing for weak graphics. The world keeps its shapes, colours, light and haze, but the work is moved to where it is cheap: the look of the
// ground and the light on it are painted once into two maps when the hour changes, haze and cloud shade are worked out at the corners of the
// shapes instead of at every dot, and each kind of thing gets a short piece of drawing code of its own in place of the general one.
import * as THREE from '../../vendor/three-276d0543.js';
import { G, LITE, COMMON, SURFACE, DISSOLVE, fs, pass } from './common.js';
import { HGT } from './sky.js';
import { MAP } from './maps.js';
const FOREST = !!MAP.forest, U = v => ({ value: v });
Object.assign(G, { tLitS: U(null), tLitA: U(null), tFarS: U(null), tFarA: U(null), uLit: U(new THREE.Vector4(1, 1, 1, 1)) });

// ---------- the painted ground: what sunlight gives (S) and what the sky gives (A, with the distance to the road in its last channel)
export class Land {
  constructor(r, q) {
    const S = q.land || 2048, rt = s => new THREE.WebGLRenderTarget(s, s, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: q.aniso }); this.r = r;
    this.t = [rt(S), rt(S / 2), rt(1024), rt(1024)]; [G.tLitS, G.tLitA, G.tFarS, G.tFarA].forEach((u, i) => u.value = this.t[i].texture);
    const mk = near => fs(`precision highp float;varying vec2 vUv;uniform float uPart;uniform vec4 uLit;${COMMON}${HGT}${SURFACE}
void main(){vec2 xz=(vUv-.5)*${near ? '6144.' : '24576.'};vec4 mk=texture(${near ? 'tMask' : 'tFMask'},vUv);vec2 n2=texture(${near ? 'tNrm' : 'tFNrm'},vUv).xy*2.-1.;vec3 N=normalize(vec3(n2.x,sqrt(max(.03,1.-dot(n2,n2))),n2.y)),p=vec3(xz.x,${near ? 'hNear(xz,0)' : 'hFar(xz)'},xz.y);float rd=${near ? 'mk.b*32.' : '99.'};
 Surf s=terrainSurf(p,N,${near ? FOREST ? '110.' : '300.' : '2200.'},mk.r,mk.g,rd,${near});
 if(uPart<.5)gl_FragColor=vec4(sqrt(clamp((s.alb+.04)*max(dot(s.n,uSunDir),0.)*terrainSun(xz,0.),0.,1.)),1.);else gl_FragColor=vec4(sqrt(clamp((s.alb*1.95+.04)*.3183*ambient(s.n)*s.ao/uLit.x,0.,1.)),${near ? 'mk.b' : '1.'});}`, { ...G, uPart: { value: 0 } });
    this.m = [mk(true), mk(false)];
  }
  // painted in squares so that no single step holds the graphics up for long
  bake() {
    const r = this.r, up = G.uSH.value, t = up[0].clone().add(up[1]).sub(up[6]).sub(up[8]); G.uLit.value.set(Math.max(.02, Math.max(t.x, t.y, t.z) * .3183 * 1.95 * .95), 0, 0, 0);
    this.t.forEach((rt, i) => { const m = this.m[i >> 1], n = i ? 2 : 4, w = rt.width; m.uniforms.uPart.value = i & 1; for (let k = 0; k < n * n; k++) { rt.scissorTest = true; rt.scissor.set(w / n * (k % n), w / n * (k / n | 0), w / n, w / n); rt.viewport.set(0, 0, w, w); rt.texture.generateMipmaps = k === n * n - 1; pass(r, m, rt); r.getContext().flush(); } rt.scissorTest = false; }); r.setRenderTarget(null);
  }
}

// ---------- at the corners: shade of mountains and clouds, light from the sky, haze
const CORNER = `{vec3 wn=normalize((vec4(vNormal,0.)*viewMatrix).xyz);
#ifdef M_LAND
 {vec2 q=abs(vWPos.xz);vec2 n2=(max(q.x,q.y)<3060.?textureLod(tNrm,vWPos.xz/6144.+.5,0.).xy:textureLod(tFNrm,vWPos.xz/24576.+.5,0.).xy)*2.-1.;wn=normalize(vec3(n2.x,sqrt(max(.03,1.-dot(n2,n2))),n2.y));}
 vMC=cloudSun(vWPos);
#else
 vMC=terrainSun(vWPos.xz,TALL)*cloudSun(vWPos);vMA=ambient(wn);
#endif
 vMN=wn;vec3 T=airT(vWPos),v=normalize(vWPos-uCam);
#ifdef LEAF
 vMF=pow(clamp(dot(v,uSunDir),0.,1.),5.);
#endif
 v.y=max(v.y*.6,0.)+.045;v=normalize(v);float a=dot(T,vec3(.3333));vMT=T;vMS=panoL(v,5.2)*mix(vec3(1.-a),1.-T,.62);}`;
const OUTS = 'varying vec3 vMN,vMA,vMT,vMS;varying float vMC,vMF;\n';

// ---------- at every dot
const HEAD = `${COMMON}uniform sampler2D tLitS,tLitA,tFarS,tFarA;uniform vec4 uLit;varying vec3 vWPos;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2DShadow directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];varying vec4 vDirectionalShadowCoord[NUM_DIR_LIGHT_SHADOWS];
#endif
uniform vec3 diffuse,emissive;uniform float opacity,roughness,metalness;
#ifdef USE_MAP
uniform sampler2D map;varying vec2 vMapUv;
#endif
#ifdef USE_ALPHATEST
uniform float alphaTest;
#endif
#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
varying vec4 vColor;
#endif
// one look into each shadow map
float shade1(){float s=1.;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
 vec3 c=vDirectionalShadowCoord[0].xyz,d=vDirectionalShadowCoord[1].xyz;vec2 e=abs(c.xy-.5)*2.;float m=max(e.x,e.y),k=1.-smoothstep(.86,.98,m);
 if(k<1.){vec2 f=abs(d.xy-.5)*2.;float q=max(f.x,f.y);if(q<.98&&d.z<1.)s=mix(texture(directionalShadowMap[1],vec3(d.xy,d.z-.0004-SH_OFF/899.)),1.,smoothstep(.85,.98,q));}
 if(k>0.)s=mix(s,texture(directionalShadowMap[0],vec3(c.xy,c.z-.0003-SH_OFF/259.)),k);
#endif
 return s;}
float lampsOn(){return uHeadI+uBeam[0].w+uBeam[1].w+uFlash.w;}
// everybody's lamps, as plain light
vec3 lampLight(vec3 N){vec3 e=vec3(0.);vec4 A=vec4(0.),O=vec4(0.),R=vec4(0.);
 for(int i=0;i<2;i++)A+=lampOn(uHeadP[i]-vWPos,uHeadD)*uHeadI;
 for(int i=0;i<2;i++){vec4 a=lampOn(uBeam[i].xyz-vWPos,uBeamD[i].xyz)*uBeam[i].w;O+=a;float bk=step(50.,uBeamD[i].w);R+=tailOn(uBeam[i].xyz-uBeamD[i].xyz*(uBeamD[i].w-100.*bk)-vWPos,uBeamD[i].xyz)*(.25+bk)*uBeam[i].w*.025;}
 R+=tailOn(uTailP-vWPos,uHeadD)*(.25+uBrake)*uHeadI*.05;
 e+=vec3(1.,.93,.80)*(A.w*max(0.,dot(N,normalize(A.xyz+1e-5)))+O.w*max(0.,dot(N,normalize(O.xyz+1e-5))))+vec3(1.,.03,.02)*R.w*max(0.,dot(N,normalize(R.xyz+1e-5)));
 vec3 F=uFlash.xyz-vWPos;float f2=dot(F,F),f=uFlash.w/(1.+f2*.035)*step(f2,6400.);return e+vec3(1.,.44,.14)*f*max(0.,dot(N,F*inversesqrt(f2+1e-4)));}
float under(vec3 p){vec3 q=(uCarM*vec4(p,1.)).xyz;float d=length(max(abs(q.xz)-vec2(.62,1.75),0.))+max(abs(q.y)-.25,0.)*1.4;return mix(.16,1.,smoothstep(0.,1.05,d));}
`;
const SOFT = `precision mediump float;varying vec3 vMN,vMA,vMT,vMS;varying float vMC,vMF;\n`;
const LAND = `
// the painted ground at this spot, sharpened close by with one or two looks into the detailed pictures
void land(highp vec3 p,vec3 N,float dist,bool road,out vec3 S,out vec3 A){highp vec2 u=p.xz/6144.+.5;vec4 a;
 if(max(abs(p.x),abs(p.z))<3060.){a=texture(tLitA,u);
#ifdef M_LAND
  if(a.a*32.<4.9)discard;
#endif
  S=texture(tLitS,u).rgb;${FOREST ? 'float k=smoothstep(uWoodF*.45,uWoodF*.85,dist);if(k>0.){highp vec2 v=p.xz/24576.+.5;S=mix(S,texture(tFarS,v).rgb,k);a.rgb=mix(a.rgb,texture(tFarA,v).rgb,k);}' : ''}}else{highp vec2 v=p.xz/24576.+.5;a=texture(tFarA,v);S=texture(tFarS,v).rgb;}
 S=S*S*uSunCol*.3183;A=a.rgb*a.rgb*uLit.x;if(dist>240.)return;
 float sl=1.-N.y,wr=road?0.:smoothstep(${FOREST ? '.27,.37' : '.20,.29'},sl),q=1.;vec3 c=vec3(1.),t=vec3(0.);float nr=1.-smoothstep(24.,60.,dist);
 if(wr<.98){${FOREST ? `vec4 m=texture(tNoise,p.xz/11.3);float w0=clamp((a.g/max(a.r,.01)-.86)/.20,.02,.98),w1=smoothstep(.36,.64,w0+.10+(m.r-.5)*.75+(m.g-.5)*.45),l=w1>.5?3.:2.;vec3 lm=mix(vec3(.100,.071,.049),vec3(.140,.165,.052),w1)/mix(vec3(.100,.071,.049),vec3(.140,.165,.052),w0);lm=mix(clamp(mix(vec3(1.),lm,.62),.55,1.7),vec3(1.),smoothstep(120.,240.,dist));A*=lm;S*=lm;` : 'float l=sl>.10?1.:2.;'}highp vec3 w=vec3(p.xz/2.6,l);vec3 d=texture(tAlb,w).rgb;c=${FOREST ? 'l>2.5?d*vec3(4.69,4.08,13.7):d*vec3(7.46,11.6,17.2);c=mix(vec3(dot(c,vec3(.3333))),c,.55)' : 'vec3(dot(d,vec3(.3333))/(l<1.5?.31:.40))'};if(nr>0.){vec2 b=texture(tNor,w).xy*2.-1.;t=vec3(b.x,0.,-b.y)*.8;}}
 if(wr>.02){vec3 an=abs(N);highp vec2 u2=(an.x>an.z?p.zy:p.xy)*vec2(1.,-1.);float d=dot(texture(tAlb,vec3(u2/${FOREST ? '6.5' : '8.5'},0.)).rgb,vec3(1.272)),e=1.;if(nr>0.)e=mix(1.,.3+.7*dot(texture(tAlb,vec3(u2/2.1+.63,0.)).rgb,vec3(1.272)),nr);c=mix(c,vec3(d*e),wr);t*=1.-wr;}
 A*=c;S*=c*(1.+clamp(dot(t,uSunDir)*nr/max(dot(N,uSunDir),.25),-.75,1.));}
`;
// what a short piece of code for each kind has to fill in: colour c, sky share ao, normal N
const BODY = {
  prop: ['varying float vLY;', `c.rgb*=vColor.rgb;float n=texture(tNoise,vWPos.xz*.27+vWPos.y*vec2(.19,.27)).r;c.rgb*=.82+.32*n;c.rgb=mix(c.rgb,c.rgb*vec3(.62,.50,.38),smoothstep(1.3,.0,vLY+n*.7)*.45*step(-3.,vLY));${FOREST ? 'c.rgb=mix(c.rgb,vec3(.062,.082,.022)*(.6+.7*n),smoothstep(.45,.9,N.y)*smoothstep(.35,.7,n)*(1.-smoothstep(2.5,3.2,vLY)*.7)*.72);' : ''}if(uSnow<200.)c.rgb=mix(c.rgb,vec3(.84,.87,.91),smoothstep(-40.,60.,vWPos.y-uSnow+20.)*smoothstep(.38,.72,N.y+(n-.5)*.35));`],
  bank: ['varying vec4 vB;', `vec4 n1=texture(tNoise,vWPos.xz/2.6),n2=texture(tNoise,vWPos.xz/.71);if(vB.y>5.5&&vB.x+(n1.r-.5)*.20+(n2.g-.5)*.10<.085)discard;float face=(1.-smoothstep(4.7,5.5,vB.y+(n1.r-.5)*.6))*smoothstep(.02,.12,vB.x),grit=smoothstep(.50,.86,n1.g*.5+n2.r*.5+face*.16)*face;c.rgb=mix(vec3(.85,.88,.92),vec3(.47,.43,.38),grit*.62)*mix(1.,.80+.34*n2.g,face);ao=mix(.72,1.,smoothstep(0.,.30,vB.x));`],
  rock: ['', `{highp vec2 u=vWPos.xz/6144.+.5;vec3 g=texture(tLitA,u,1.).rgb;g=g*g*uLit.x;g=max(g/(vMU*.6207)-.02,vec3(.02));vec3 an=abs(N);highp vec2 w=an.y>.62?vWPos.xz:an.x>an.z?vWPos.zy*vec2(1.,-1.):vWPos.xy*vec2(1.,-1.);float l=dot(texture(tAlb,vec3(w/2.6,0.)).rgb,vec3(1.272)),n=texture(tNoise,vWPos.xz/2.3+vWPos.y*.17).g;
 ${FOREST ? 'c.rgb=mix(vec3(.19,.185,.175)*l,mix(vec3(.052,.076,.018),vec3(.110,.125,.032),n)*(.45+.55*l),smoothstep(.10,.75,N.y+(n-.5)*1.5)*.86);' : 'c.rgb=mix(mix(g,vec3(.31,.262,.22),.45)*l,vec3(.40,.32,.235),smoothstep(.55,.95,N.y+(n-.5)*.4)*.42);'}
 float sn=smoothstep(-30.,40.,vWPos.y-uSnow+20.)*smoothstep(.3,.8,N.y);c.rgb*=mix(1.,.61,uAir.w*(1.-sn));c.rgb=mix(c.rgb,vec3(.86,.89,.93),sn);ao=vColor.r;c.rgb*=.42+.58*ao;}`],
  leaf: ['', `c*=texture2D(map,vMapUv);if(c.a<alphaTest)discard;c.rgb*=vColor.rgb*vec3(.72,.68,.545);ao=clamp(vColor.r*1.1,.25,1.);if(uSnow<200.)c.rgb=mix(c.rgb,vec3(.80,.84,.90),smoothstep(.05,.75,N.y+(texture(tNoise,vWPos.xz*.9+vWPos.y*.7).r-.5)*1.1)*.62);`],
  plant: ['varying float vH,vC,vSn,vSp;', `c*=texture2D(map,vMapUv,-.8);{highp vec2 tx=fwidth(vMapUv)*vec2(2048.,1024.);c.a*=1.+.26*max(0.,log2(max(tx.x,tx.y))-1.);}if(c.a<alphaTest)discard;c.rgb*=${FOREST ? 'mix(vec3(.66,.78,.62),vec3(.84,.84,.62),vC)' : 'mix(vec3(.80,.86,.66),vec3(1.08,.92,.74),vSp<.5||vSp>1.5?vC:vC*.6)'};ao=.50+.50*smoothstep(0.,.55,vH);c.rgb*=mix(.62,1.,smoothstep(0.,.35,vH))*(1.-.16*uAir.w);c.rgb=mix(c.rgb,vec3(.86,.89,.93),vSn*smoothstep(.15,.9,vH)*.85);`],
  tree: ['varying float vH,vF;', `{highp vec2 u=vMapUv;highp vec2 dx=dFdx(u),dy=dFdy(u);vec4 t;if(u.x>1.5)t=textureGrad(map,vec2(.752,.504)+fract(u-2.)*vec2(.246,.492),dx*vec2(.246,.492),dy*vec2(.246,.492));else{t=textureGrad(map,u,dx*.55,dy*.55);t.a*=1.+.30*max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))*1.5e6));}
 if(vF<.999){float pn=clamp((texture(tNoise,u*vec2(2.3,1.15)).r-.22)*1.75,0.,1.);t.a*=smoothstep(pn-.10,pn+.10,vF*1.22-.11);}if(t.a<alphaTest)discard;if(u.x<1.5)t.rgb*=u.y<.5?vec3(1.55,1.80,1.30):u.x>.5?vec3(.72,.92,.62):vec3(1.);
 c.rgb=t.rgb*vColor.rgb;ao=clamp(max(vColor.r,vColor.g)*.95+.10,.30,1.);if(u.x>1.5)c.rgb=mix(c.rgb,vec3(.060,.080,.022)*(.6+t.g*2.),smoothstep(5.,0.,vH)*.5);if(uSnow<200.)c.rgb=mix(c.rgb,vec3(.80,.84,.90),smoothstep(-40.,60.,vWPos.y-uSnow+20.)*(u.x>1.5?.1:smoothstep(.35,.85,N.y))*.5);c.rgb*=1.-.22*uAir.w;}`],
  imp: ['varying vec3 vI;varying highp vec2 vR,vW;varying float vF;' + DISSOLVE.replace('float grain(vec2 p)', 'highp float grain(highp vec2 p)'), `{highp vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);highp vec2 iu=vMapUv;if(grain(gl_FragCoord.xy)<vW.y)iu.x+=vW.x;vec4 t=textureGrad(map,iu,dx*.6,dy*.6);t.a*=1.+.28*max(0.,.5*log2(max(dot(dx,dx)*M_IW,dot(dy,dy)*M_IH)));
 if(vF<.999){float pn=clamp((texture(tNoise,vMapUv*vec2(3.1,3.7)+vI.z).r-.22)*1.75,0.,1.);t.a*=smoothstep(pn-.10,pn+.10,vF*1.22-.11);}if(t.a<alphaTest)discard;vec3 q=t.rgb/max(t.a,.02);q*=q;c.rgb=q*(.80+.42*vI.z);
 vec3 fw=vec3(-vR.y,0.,vR.x);if(dot(fw,uCam-vWPos)<0.)fw=-fw;N=normalize(vec3(vR.x,0.,vR.y)*vI.x*.95+fw*sqrt(max(0.,1.-vI.x*vI.x))*.60+vec3(0.,.72,0.));ao=clamp(.30+.62*smoothstep(0.,.75,vI.y)+max(q.g,q.r)*1.4,.2,1.)*mix(.72,1.,smoothstep(.05,.5,vI.y));
 if(uSnow<200.)c.rgb=mix(c.rgb,vec3(.80,.84,.90),smoothstep(-40.,60.,vWPos.y-uSnow+20.)*.42);c.rgb*=1.-.22*uAir.w;}`],
  flag: ['varying vec3 vC;', 'c.rgb=vC*.82+.02;'],
};
const LEAFY = new Set(['leaf', 'plant', 'tree', 'imp', 'flag']);
const LIGHT = leaf => `float sh=vMC>.003?shade1()*vMC:0.;vec3 L=uSunCol*sh;vec3 o=(c.rgb+.04)*.3183*L*max(dot(N,uSunDir),0.)+(c.rgb*1.95+.04)*.3183*vMA*ao;${leaf ? 'o+=L*c.rgb*vec3(1.05,1.,.55)*((clamp(.4-dot(N,uSunDir)*.6,0.,1.))*.30+vMF*.55)*.3183;' : ''}
 if(lampsOn()>1e-4)o+=c.rgb*.3183*lampLight(N);gl_FragColor=vec4(o*vMT+vMS,1.);`;

const GROUND = `void main(){vec3 N=normalize(vMN),S,A;highp float dist=length(vWPos-uCam);land(vWPos,N,dist,false,S,A);float sh=vMC>.003?shade1()*vMC:0.;if(dist<16.)A*=under(vWPos);vec3 o=S*sh+A;
 if(lampsOn()>1e-4)o+=A/(ambient(vec3(0.,1.,0.))*.62+1e-3)*.3183*lampLight(N);gl_FragColor=vec4(o*vMT+vMS,1.);}`;

const ROAD = `varying highp vec4 vR;uniform vec4 uVeh[6];uniform vec2 uVehS[6];
float vehAO(highp vec2 p){float a=1.;for(int i=0;i<4;i++){highp vec2 d=p-uVeh[i].xy;if(dot(d,d)<64.){vec2 q=abs(vec2(dot(d,uVeh[i].zw),dot(d,vec2(-uVeh[i].w,uVeh[i].z))));a*=mix(.16,1.,smoothstep(0.,1.05,length(max(q-uVehS[i]*vec2(.92,.70),0.))));}}return a;}
void main(){highp vec2 xz=vWPos.xz;float t=vR.x,at=abs(t);highp float s=vR.y,dist=length(vWPos-uCam);vec3 N=normalize(vMN);float nearF=1.-smoothstep(26.,110.,dist);
 vec4 a=texture(tNoise,xz/7.3),b=texture(tNoise,xz/61.+.4);float v=dot(texture(tAlb,vec3(xz/1.35,4.)).rgb,vec3(3.175));
 float edge=4.13+(a.r-.5)*.10+(b.g-.5)*.07,asph=max(1.-smoothstep(edge-.03,edge+.05,at),vR.z*step(at,4.8));float sh=vMC>.003?shade1()*vMC:0.;float un=dist<16.?under(vWPos):1.;vec3 S=vec3(0.),A=vec3(0.),o=vec3(0.);
 if(asph<1.){land(vWPos,N,dist,true,S,A);o=(S*sh+A*un)*.94;}
 vec3 lit=lampsOn()>1e-4?lampLight(N):vec3(0.);if(asph<1.&&lampsOn()>1e-4)o+=A/(ambient(vec3(0.,1.,0.))*.62+1e-3)*.3183*lit;
 if(asph>0.){float tr=exp(-pow((abs(at-1.95)-.78)/.36,2.));vec3 al=vec3(${FOREST ? '.062,.062,.063' : '.082,.081,.081'})*mix(1.,v,.30*nearF)*(.92+.16*b.b)*(1.-.17*tr)*(.97+.06*a.a);
  float ck=(1.-smoothstep(0.,.010+dist*.0012,abs(a.b-.5)))*smoothstep(.66,.80,b.a)*(1.-smoothstep(6.,17.,dist));al*=1.-.55*ck;
  highp float aa=fwidth(vR.x)*.75+.003,ab=fwidth(vR.y)*.75+.003;float wear=.80+.12*a.g;highp float ds=fract(s/9.);float dash=smoothstep(0.,ab/9.,ds)*(1.-smoothstep(.40-ab/9.,.40,ds)),cW=(1.-smoothstep(.065-aa,.065+aa,at))*dash*(1.-step(.5,vR.w)),cY=(1.-smoothstep(.055-aa,.055+aa,abs(at-.14)))*step(.5,vR.w),el=1.-smoothstep(.065-aa,.065+aa,abs(at-3.82));
  al=mix(al,vec3(.72,.71,.68),max(cW,el)*wear);al=mix(al,vec3(.62,.36,.035),cY*wear);
  float dust=smoothstep(.62,1.02,b.r*.42+a.b*.18+smoothstep(2.9,4.1,at)*.46-tr*.10)*(1.-vR.z*.6)*(1.-.75*uAir.w);${FOREST ? 'al=mix(al,vec3(.115,.074,.044)*(.7+.3*v),dust*.80);al=mix(al,vec3(.070,.088,.024)*(.6+.4*v),smoothstep(3.25,4.1,at+(a.r-.5)*1.1)*smoothstep(.30,.62,b.b*.6+a.a*.4)*.55);' : 'al=mix(al,vec3(.33,.265,.195)*(.9+.12*v),dust*.5);'}
  float ro=.72,wet=uAir.w,film=0.,pud=0.;
  if(wet>.02){float lo=b.r*.46+a.g*.30+.035+tr*.085+smoothstep(2.6,3.9,at)*.11-smoothstep(.9,.0,at)*.05,lvl=mix(.95,.625-.05*uRainM,wet);pud=smoothstep(lvl-.012,lvl+.055,lo);film=wet*(.55+.45*smoothstep(.30,.62,lo));al*=mix(1.,mix(.50,.86,max(max(cW,el),cY)),film);ro=mix(ro,mix(.44,.25,smoothstep(.35,.62,lo)),film);al=mix(al,al*.62+vec3(.010,.009,.007),pud);ro=mix(ro,.04,pud);}
  float sn=smoothstep(uSnow-60.,uSnow+130.,vWPos.y+(b.g-.5)*120.),sk=0.;if(sn>.004){float tw=t+(a.b-.5)*.35,aw=abs(tw),u=(abs(aw-1.95)-.78)/.30,rut=exp(-u*u),dp=.60+(a.r-.5)*.40+(b.b-.5)*.34+smoothstep(2.9,4.15,at)*.55+smoothstep(.55,.0,aw)*.10-rut*.50+(sn-1.)*1.15;sn=smoothstep(.16,.34,dp);vec3 sc=mix(vec3(.80,.86,.94),vec3(.60,.64,.70),rut*.64)*(.93+.14*a.a);sc=mix(sc,vec3(.42,.40,.37),(1.-smoothstep(.34,.60,dp))*.55);al=mix(al,sc,sn);ro=mix(ro,.62,sn);film*=1.-sn;pud*=1.-sn;sk=sn*(1.-.4*rut);}
  float ao=vehAO(xz)*un*(1.-.4*ck*(1.-sk));vec3 E=uSunCol*sh*(max(dot(N,uSunDir),0.)+sk*max(0.,.22-dot(N,uSunDir)*.3))+vMA*ao+lit,q=(al*E+.02*vMA*ao)*.3183;
  if(film>.01){vec3 V=normalize(uCam-vWPos),M=N;if(pud>0.){vec2 rp=(texture(tNoise,xz/1.7+uTime*vec2(.05,.03)).rg-.5)*.011*uWind;M=normalize(N+vec3(rp.x,0.,rp.y)*pud);}float nv=max(dot(M,V),.02),F=(.02+.98*pow(1.-nv,5.))*mix(.55,.90,pud)*(1.+wet*(.2+.4*pud));highp vec3 R=reflect(-V,M);R.y=max(R.y,.02);float cr=1.;if(dist<60.){highp vec3 co=(uCarM*vec4(vWPos,1.)).xyz,cd=mat3(uCarM)*R,iv=1./(cd+sign(cd)*1e-4+1e-5),h0=(vec3(-.84,.06,-2.05)-co)*iv,h1=(vec3(.84,1.5,2.05)-co)*iv,lo=min(h0,h1),hi=max(h0,h1);highp float n0=max(max(lo.x,lo.y),max(lo.z,0.)),n1=min(hi.x,min(hi.y,hi.z));float hb=n0*max(cd.y,0.);cr=1.-.88*smoothstep(0.,mix(.3+hb*1.6,.25,pud),n1-n0)*exp(-hb*mix(.85,.12,pud));}q=mix(q,panoL(R,ro*6.5+.6)*ao*cr,min(F,.9));q+=cr*uSunCol*sh*pow(max(dot(normalize(R),uSunDir),0.),mix(700.,24.,sqrt(ro)))*mix(.10,2.,pud)*film;
   if(lampsOn()>1e-4)for(int i=0;i<2;i++){highp vec3 D=uBeam[i].xyz-vWPos;highp float d2=dot(D,D)+.01;q+=vec3(1.,.93,.80)*uBeam[i].w*film*(.05+.25*pud)*pow(max(dot(normalize(R),D*inversesqrt(d2)),0.),mix(160.,30.,ro))*smoothstep(9000.,2000.,d2);}}
  if(uHeadI>.001){float px=max(.045,dist*.0011),sm=abs(fract(s/9.-.70)-.5);vec2 sd=vec2(min(at,abs(at-3.98)),(.5-sm)*9.);float st=(1.-smoothstep(px*.7,px*1.1,abs(sd.x)))*(1.-smoothstep(px*.8,px*1.25,abs(sd.y)))*(1.-smoothstep(150.,230.,dist));q+=mix(vec3(1.,.93,.80),vec3(1.,.10,.04),step(2.,t))*st*smoothstep(.90,.985,dot(normalize(vWPos-uHeadP[0]),uHeadD))*uHeadI*1.6;}
  o=mix(o,q,asph);}
 gl_FragColor=vec4(o*vMT+vMS,1.);}`;

// everything else keeps its own colouring code and gets short lighting: matt light, a mirror of the sky that grows toward the edges, a glint
const OTHER = (o, id) => {
  const part = n => (o.f || []).find(a => a[0].includes(`<${n}>`))?.[1], col = '#include <color_fragment>', own = part('color_fragment'), tint = '\n#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)\ndiffuseColor.rgb*=vColor.rgb;\n#endif\n';
  return `${OUTS}${o.fpars || ''}\nvoid main(){vec4 diffuseColor=vec4(diffuse,opacity);vec3 totalEmissiveRadiance=emissive;float amb_ao=1.;vec3 N=normalize(vMN);
#ifdef DOUBLE_SIDED
 if(!gl_FrontFacing)N=-N;
#endif
 ${part('map_fragment') ?? '\n#ifdef USE_MAP\ndiffuseColor*=texture2D(map,vMapUv);\n#endif\n'}
 ${own === undefined ? tint : own.replace(col, tint)}
 ${part('roughnessmap_fragment') ?? 'float roughnessFactor=roughness;'}
 ${part('metalnessmap_fragment') ?? 'float metalnessFactor=metalness;'}
 ${part('emissivemap_fragment') ?? ''}
 float sh=vMC>.003?shade1()*vMC:0.;vec3 V=normalize(uCam-vWPos),c=diffuseColor.rgb*(1.-metalnessFactor),lit=lampsOn()>1e-4?lampLight(N):vec3(0.),E=uSunCol*sh*max(dot(N,uSunDir),0.)+vMA*amb_ao+lit;float ro=clamp(roughnessFactor,.04,1.),nv=max(dot(N,V),0.),g=1.-ro;
 vec3 f0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor),F=(f0+(max(vec3(g),f0)-f0)*pow(1.-nv,5.))*mix(1.,.45,ro*ro),R=reflect(-V,N);
 #ifdef USE_CLEARCOAT
 float cc=1.-smoothstep(.3,.9,ro);ro=mix(ro,.05,cc);F=max(F,vec3((.04+.96*pow(1.-nv,5.))*cc));
 #endif
 vec3 q=c*E*.3183*(1.-F)+panoL(R,ro*6.5+.6)*F*mix(1.,amb_ao,.8)*mix(1.,.35+.65*sh,.35)+uSunCol*sh*F*pow(max(dot(R,uSunDir),0.),mix(1400.,8.,sqrt(ro)))*mix(24.,.5,sqrt(ro));q+=totalEmissiveRadiance;
 gl_FragColor=vec4(q*vMT+vMS,diffuseColor.a);}`;
};

// ---------- put together: the corners keep the full version's movement and shapes
export function mini(id, o, s, v) {
  const leaf = LEAFY.has(id), def = (o.defines || []).filter(d => /^(TALL|IS_CAR|OWN_EASE)/.test(d)).map(d => `#define ${d}\n`).join('') + (def => /TALL/.test(def) ? '' : '#define TALL 0.\n')((o.defines || []).join()) + (id === 'terrain' ? '#define M_LAND 1\n' : '') + (leaf ? '#define LEAF 1\n' : '') + `#define SH_OFF ${id === 'imp' ? '3.' : id === 'tree' ? '2.' : '0.'} // a tree is lit as if it stood a little in front of its own shadow\n`;
  const B = BODY[id], rock = id === 'rock';
  s.uniforms.uWoodF = { get value() { return G.uWoods.value.x; } }; s.uniforms.uRainM = G.uRain;
  let f; if (id === 'terrain' || id === 'road') f = 'uniform float uWoodF,uRainM;' + SOFT + LAND + (id === 'road' ? ROAD : GROUND);
  else if (B) f = SOFT + (rock ? 'varying vec3 vMU;' : '') + B[0] + `\nvoid main(){vec4 c=vec4(diffuse,1.);vec3 N=normalize(vMN);float ao=1.;\n${B[1]}\n${LIGHT(leaf)}}`; else f = OTHER(o, id);
  if (id === 'imp') f = f.replace('M_IW', o.size[0]).replace('M_IH', o.size[1]);
  s.fragmentShader = def + HEAD + f;
  const at = v.indexOf('void main() {'); v = def + v.slice(0, at) + COMMON + OUTS + (rock ? 'varying vec3 vMU;' : '') + v.slice(at); s.vertexShader = v.replace('#include <fog_vertex>', CORNER + (rock ? 'vMU=ambient(vec3(0.,1.,0.));' : ''));
}
