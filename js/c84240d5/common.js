// Shared GPU state: every material in the game is lit by the code in this file.
import * as THREE from '../../vendor/three-276d0543.js';
import { MAP } from './maps.js';
import { FOREST_SURFACE } from './woods.js';

const U = v => ({ value: v });
export const G = { slick: 1,
  uTime: U(0), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: U(new THREE.Color(1, 1, 1)),
  uSH: U(Array.from({ length: 9 }, () => new THREE.Vector3())),
  uPano: U(null), uAir: U(new THREE.Vector4(1, 1, 0, 0)), // haze density, mist, night, wetness
  uCam: U(new THREE.Vector3()), uSnow: U(470), uCloudSh: U(0.45),
  tMask: U(null), tFMask: U(null), tNrm: U(null), tFNrm: U(null), tSun: U(null), tFSun: U(null),
  tNoise: U(null), tAlb: U(null), tNor: U(null), tNear: U(null), tFar: U(null),
  uHeadP: U([new THREE.Vector3(), new THREE.Vector3()]), uHeadD: U(new THREE.Vector3(0, 0, -1)), uHeadI: U(0), uBrake: U(0), uBeam: U(Array.from({ length: 4 }, () => new THREE.Vector4())), uBeamD: U(Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -1, 0))),
  uTailP: U(new THREE.Vector3()), uWind: U(1), uEyeW: U(new THREE.Vector2(1e9, 1e9)),
  tEnv: U(null), uEnvOn: U(0), uVeh: U(Array.from({ length: 6 }, () => new THREE.Vector4(1e6, 1e6, 1, 0))), uVehS: U(Array.from({ length: 6 }, () => new THREE.Vector2())), tHist: U(null), uHist: U(new THREE.Matrix4()), uHistOn: U(0), uRain: U(0), uCarM: U(new THREE.Matrix4()), uFlash: U(new THREE.Vector4()), uFrostG: U(0), uWoods: U(new THREE.Vector4(1, 0, 0, 0)),
};

export const NEAR = { size: 6144, half: 3072, lo: -40, range: 1440 };
export const FAR = { size: 24576, half: 12288, lo: -40, range: 2700 };

// Reflections for the road: walk the mirrored ray through last frame's picture and its depths.
export const SSR = steps => /* glsl */`
float wetK=1.;uniform vec4 uVeh[6];uniform vec2 uVehS[6];float vehAO(vec2 p){float a=1.;for(int i=0;i<6;i++){vec2 d=p-uVeh[i].xy;if(dot(d,d)<64.){vec2 q=abs(vec2(dot(d,uVeh[i].zw),dot(d,vec2(-uVeh[i].w,uVeh[i].z))));a*=mix(.16,1.,smoothstep(0.,1.05,length(max(q-uVehS[i]*vec2(.92,.70),0.))));}}return a;}
uniform highp sampler2D tHist;uniform mat4 uHist;uniform float uHistOn,uRain;
vec4 ssr(vec3 p,vec3 R,float rough,float dist,vec2 px){
 if(uHistOn<.5||dist>150.)return vec4(0.);float st=.09+dist*.016,t=st*(rough>.12?.55+.9*fract(52.9829*fract(dot(px,vec2(.06711,.005837)))):.9),pt=0.,hit=0.;int ns=rough>.1?${Math.ceil(steps * .6)}:${steps};if(rough>.1)st*=1.5;
 vec4 A=uHist*vec4(p,1.),B=uHist*vec4(R,0.),c;vec2 u;float e;
 for(int i=0;i<ns;i++){c=A+B*t;if(c.w<.1)break;u=c.xy/c.w*.5+.5;if(abs(u.x-.5)>.5||abs(u.y-.5)>.5)break;e=c.w-textureLod(tHist,u,0.).a;
  if(e>.012+c.w*.0025){if(e<st*1.9+.35){hit=1.;break;}if(e<6.)break;}
  pt=t;t+=st;st*=1.21;}
 if(hit<.5)return vec4(0.);
 for(int k=0;k<5;k++){float m=(pt+t)*.5;c=A+B*m;u=c.xy/c.w*.5+.5;if(c.w-textureLod(tHist,u,0.).a>0.)t=m;else pt=m;}
 vec3 s=min(textureLod(tHist,u,0.).rgb,vec3(40.));float o=rough>.06?rough*rough*.18*min(1.,t/(c.w+1.)*2.2):0.;
 s=s*.25+(min(textureLod(tHist,u+vec2(0.,o),0.).rgb,vec3(40.))+min(textureLod(tHist,u-vec2(0.,o),0.).rgb,vec3(40.)))*.225+(min(textureLod(tHist,u+vec2(0.,o*2.6),0.).rgb,vec3(40.))+min(textureLod(tHist,u-vec2(0.,o*2.6),0.).rgb,vec3(40.)))*.15;
 vec2 q=min(u,1.-u);return vec4(s,smoothstep(0.,.05,q.x)*smoothstep(0.,.09,q.y)*(1.-smoothstep(110.,150.,dist)));}
// rings from falling drops, as a slope
vec2 drops(vec2 p,float T){vec2 g=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(k==0?3.1:4.7)+float(k)*7.3,i=floor(q);vec2 h=fract(sin(vec2(dot(i,vec2(127.1,311.7)),dot(i,vec2(269.5,183.3))))*43758.5);float ph=fract(T*1.5+h.x*9.);vec2 d=fract(q)-.3-.4*h;float l=length(d),w=l-ph*.42;g+=d/max(l,.01)*sin(w*60.)*smoothstep(.07,0.,abs(w))*(1.-ph)*step(fract(h.y*17.+floor(T*1.5+h.x*9.)*.37),.75);}return g;}
`;

export const COMMON = /* glsl */`
#define saturate_(x) clamp(x,0.,1.)
uniform float uTime,uSnow,uCloudSh,uHeadI,uBrake,uWind,uEnvOn;
uniform vec3 uSunDir,uSunCol,uCam,uHeadD,uTailP; uniform vec3 uSH[9]; uniform vec3 uHeadP[2]; uniform vec4 uBeam[4],uBeamD[4]; // other cars' lamps: place and strength, direction and distance to the tail lamps, plus 100 when braking
uniform vec4 uAir,uFlash;uniform mat4 uCarM;
// direction to a lamp times its strength, and the strength: a dipped beam, treated as a little higher than it is so it pools on the road
vec4 lampOn(vec3 L,vec3 D){float d2=dot(L,L)+1e-3,q=inversesqrt(d2),c=-dot(L,D)*q;float k=(smoothstep(.80,.985,c)*(.35+.65*smoothstep(-.02,.045,L.y*q))+smoothstep(.55,.95,c)*.10)*smoothstep(12000.,3000.,d2)/(1.+d2*.0021);return vec4((L+vec3(0.,1.1,0.))*q*k,k);}
vec4 tailOn(vec3 L,vec3 D){float d2=dot(L,L)+1e-3,q=inversesqrt(d2);float k=max(0.,dot(L,D)*q*.6+.4)/(.6+d2)*smoothstep(140.,40.,d2);return vec4(L*q*k,k);}
uniform sampler2D uPano,tMask,tFMask,tNrm,tFNrm,tSun,tFSun,tNoise,tEnv;
uniform highp sampler2DArray tAlb,tNor;
vec2 dirUV(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,.5-asin(clamp(d.y,-1.,1.))*.31830989);}
vec3 panoL(vec3 d,float lod){return textureLod(uPano,dirUV(d),lod).rgb;}
vec3 envL(vec3 d,float rough){float l=rough*6.5;vec3 a=panoL(d,l+1.);if(uEnvOn>.5){vec4 e=textureLod(tEnv,dirUV(d),l*.72);a=mix(a,e.rgb,uEnvOn);}return a;}
vec3 ambient(vec3 n){ // irradiance from the sky, spherical harmonics
  return max(uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*(n.x*n.y)+uSH[5]*(n.y*n.z)+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*(n.x*n.z)+uSH[8]*(n.x*n.x-n.y*n.y),vec3(0.));}
vec3 airT(vec3 p){vec3 v=p-uCam;float d=length(v);float y0=max(uCam.y,0.),y1=max(p.y,0.);const float H=1500.;float dy=y1-y0;
  float k=abs(dy)>2.?H*(exp(-y0/H)-exp(-y1/H))/dy:exp(-y0/H);
  float mist=0.;if(uAir.y>0.){const float h2=70.;float m=abs(dy)>1.?h2*(exp(-y0/h2)-exp(-y1/h2))/dy:exp(-y0/h2);mist=m*uAir.y;}
  return exp(-d*.001*(vec3(.0105,.0185,.036)*uAir.x*k+vec3(.014)*uAir.x*k+vec3(mist)));}
vec3 air(vec3 c,vec3 p){vec3 T=airT(p);vec3 v=normalize(p-uCam);v.y=max(v.y*.6,0.)+.045;v=normalize(v);
  vec3 s=panoL(v,5.2);float a=dot(T,vec3(.3333));return c*T+s*mix(vec3(1.-a),1.-T,.62);}
bool inNear(vec2 xz){return max(abs(xz.x),abs(xz.y))<3060.;}
float terrainSun(vec2 xz,float dy){
  float d;if(inNear(xz)){d=texture(tSun,xz/6144.+.5).r;}else{if(max(abs(xz.x),abs(xz.y))>12200.)return 1.;d=texture(tFSun,xz/24576.+.5).r*1.;}
  d-=dy;return 1.-smoothstep(-1.,1.,d/2.6);}
float cloudSun(vec3 p){vec2 q=p.xz-uSunDir.xz/max(uSunDir.y,.18)*(p.y-2200.)*.35;float n=texture(tNoise,q/5200.+uTime*.0011).r*.65+texture(tNoise,q/1900.-uTime*.0016).g*.35;return 1.-uCloudSh*smoothstep(.52,.70,n);}
`;

// --- terrain surface: turns a place on the mountain into rock, scree, sand, grass or snow
export const SURFACE = MAP.forest ? FOREST_SURFACE : /* glsl */`
#ifndef WMIN
#define WMIN .01
#endif
struct Surf{vec3 alb;vec3 n;float rough;float ao;float h;float sn;};
vec3 geology(vec3 p){
  vec4 a=texture(tNoise,p.xz/3100.),b=texture(tNoise,p.xz/640.+.37);
  float s=p.y*.0085+p.x*.0011+p.z*.0007+a.r*1.5+b.g*.16;
  float w=texture(tNoise,vec2(s*.31,.5)).b,f=texture(tNoise,vec2(s*2.1,.21)).g,g=texture(tNoise,vec2(s*7.7,.83)).a;
  vec3 c=mix(vec3(.395,.275,.180),vec3(.285,.212,.198),smoothstep(.42,.58,w));
  c=mix(c,vec3(.375,.185,.115),smoothstep(.62,.74,a.g)*.75);
  c=mix(c,vec3(.245,.232,.220),smoothstep(.55,.70,a.b));
  c=mix(c,vec3(.250,.262,.205),smoothstep(.74,.82,w)*.55);
  c=mix(c,vec3(.52,.44,.34),smoothstep(.80,.90,f)*.5);
  return c*(.74+.34*f+.20*g);}
vec4 tA(float l,vec2 u,vec2 dx,vec2 dy){return textureGrad(tAlb,vec3(u,l),dx,dy);}
vec3 tN(float l,vec2 u,vec2 dx,vec2 dy){return textureGrad(tNor,vec3(u,l),dx,dy).rgb*vec3(2.,2.,1.)-vec3(1.,1.,0.);}
Surf terrainSurf(vec3 p,vec3 N,float dist,float flow,float sky,float rd,bool nearZone){
  Surf o;vec4 nA=texture(tNoise,p.xz/173.),nB=texture(tNoise,p.xz/41.+.61),nC=texture(tNoise,p.xz/11.3);
  vec3 geo=geology(p);float sl=1.-N.y,j=(nA.r-.5)*.16+(nB.g-.5)*.10;
  float wR=smoothstep(.17,.33,sl+j),wS=smoothstep(.045,.15,sl+j*.8)*(1.-wR);
  float low=1.-smoothstep(60.,230.,p.y+nA.b*80.-40.);
  float wG=smoothstep(.34,.72,flow+(nA.g-.5)*.5+(nB.r-.5)*.25)*low*(1.-smoothstep(.10,.24,sl))*smoothstep(2.2,6.,p.y);
  vec2 dx=dFdx(p.xz),dy=dFdy(p.xz);vec3 px=dFdx(p),py=dFdy(p);
  float nearF=1.-smoothstep(55.,210.,dist);
  vec3 alb=vec3(0.),nn=vec3(0.);float hsum=0.,W=0.;
  if(wR>WMIN){ // biplanar rock, strata stay level
    vec3 an=abs(N);bool xf=an.x>an.z;float bl=smoothstep(.35,.65,an.y/(max(an.x,an.z)+an.y+1e-4)*1.15);
    const float S1=1./8.5,S2=1./47.;
    vec2 u=xf?vec2(p.z,-p.y):vec2(p.x,-p.y),ux=xf?vec2(px.z,-px.y):vec2(px.x,-px.y),uy=xf?vec2(py.z,-py.y):vec2(py.x,-py.y);
    u.y+=(texture(tNoise,p.xz/1400.).a-.5)*30.;
    vec3 a2=tA(0.,u*S2,ux*S2,uy*S2).rgb,n2=tN(0.,u*S2,ux*S2,uy*S2);float l=dot(a2,vec3(.3333))/.262;float h=n2.z;vec2 t=n2.xy*.9;
    if(nearF>.01&&dist>16.){vec3 a1=tA(0.,u*S1+.31,ux*S1,uy*S1).rgb,n1=tN(0.,u*S1+.31,ux*S1,uy*S1);l=mix(l,l*.35+.65*dot(a1,vec3(.3333))/.262,nearF);t=mix(t,t*.45+n1.xy*1.05,nearF);h=mix(h,n1.z,nearF);}
    if(bl>.01){vec3 a3=tA(1.,p.xz*S1,dx*S1,dy*S1).rgb;l=mix(l,dot(a3,vec3(.3333))/.31,bl);}
    vec3 d=xf?vec3(0.,t.y,t.x):vec3(t.x,t.y,0.);
    float nd=1.-smoothstep(16.,64.,dist);if(nd>.01){const float S3=1./2.1;bool tp=an.y>.62;vec2 q=tp?p.xz:xf?vec2(p.z,-p.y):vec2(p.x,-p.y),qx=tp?dx:xf?vec2(px.z,-px.y):vec2(px.x,-px.y),qy=tp?dy:xf?vec2(py.z,-py.y):vec2(py.x,-py.y);
     float r4=dot(tA(0.,q*S3+.63,qx*S3,qy*S3).rgb,vec3(.3333))/.262;vec3 n4=tN(0.,q*S3+.63,qx*S3,qy*S3);l*=mix(1.,.30+.70*r4,nd);vec3 dd=tp?vec3(n4.x,0.,-n4.y):xf?vec3(0.,n4.y,n4.x):vec3(n4.x,n4.y,0.);d+=dd*.95*nd;h=mix(h,h*.5+n4.z*.5,nd);}
    float w=wR*(.35+h);alb+=geo*mix(1.,l,.92)*w;nn+=d*w;hsum+=h*w;W+=w;}
  if(wS>WMIN){const float S=1./4.2,S2=1./29.;vec3 a2=tA(1.,p.xz*S2,dx*S2,dy*S2).rgb,n2=tN(1.,p.xz*S2,dx*S2,dy*S2);float l=dot(a2,vec3(.3333))/.31,h=n2.z;vec2 t=n2.xy*.55;
    if(nearF>.01){vec3 a1=tA(1.,p.xz*S+.17,dx*S,dy*S).rgb,n1=tN(1.,p.xz*S+.17,dx*S,dy*S);l=mix(l,l*.3+.7*dot(a1,vec3(.3333))/.31,nearF);t=mix(t,t*.35+n1.xy*.85,nearF);h=mix(h,n1.z,nearF);}
    float w=wS*(.35+h);alb+=mix(geo,vec3(.34,.30,.26),.38)*1.06*l*w;nn+=vec3(t.x,0.,-t.y)*w;hsum+=h*w;W+=w;}
  float wD=max(0.,1.-wR-wS)*(1.-wG);
  if(wD>WMIN){const float S=1./2.6;vec3 a1=tA(2.,p.xz*S,dx*S,dy*S).rgb,n1=tN(2.,p.xz*S,dx*S,dy*S);float peb=smoothstep(.52,.74,nC.g+(nB.b-.5)*.5)*nearF;
    float l=mix(1.,dot(a1,vec3(.3333))/.40,nearF);vec2 t=n1.xy*.8*nearF;float h=.35+.25*n1.z;
    if(peb>.01){const float S3=1./1.9;vec3 a3=tA(1.,p.xz*S3,dx*S3,dy*S3).rgb,n3=tN(1.,p.xz*S3,dx*S3,dy*S3);l=mix(l,dot(a3,vec3(.3333))/.31*.86,peb*.8);t=mix(t,n3.xy*.8,peb*.8);}
    float w=wD*(.35+h);vec3 c=mix(vec3(.44,.345,.245),geo*1.12,.42)*(.86+.28*nB.r);alb+=c*l*w;nn+=vec3(t.x,0.,-t.y)*w;hsum+=h*w;W+=w;}
  if(wG>WMIN){const float S=1./2.2;vec3 a1=tA(3.,p.xz*S,dx*S,dy*S).rgb,n1=tN(3.,p.xz*S,dx*S,dy*S);float w=wG*.95;float l=mix(1.,dot(a1,vec3(.3333))/.26,nearF);
    vec3 c=mix(vec3(.225,.205,.070),vec3(.335,.245,.095),smoothstep(.35,.7,nB.a+nA.b*.5-.2));alb+=c*l*(.8+.4*nC.r)*w;nn+=vec3(n1.x,0.,-n1.y)*.8*nearF*w;hsum+=.5*w;W+=w;}
  alb/=W;nn/=W;hsum/=W;o.rough=.94;
  // snow settles on gentle, high, north-facing ground
  float sn=p.y+nA.r*150.-75.+nB.g*46.-23.-N.z*95.-(sl)*230.+sky*30.-uSnow;
  float wd=smoothstep(300.,3000.,dist);float wW=smoothstep(-28.-60.*wd,34.+90.*wd,sn+(.5-hsum)*70.*(1.-.85*wd))*(1.-smoothstep(.27,.47,sl+(hsum-.5)*.22*(1.-.8*wd)+(nA.b-.5)*.10));
  if(wW>.01){const float S=1./5.;vec3 n1=nearF>.01?tN(5.,p.xz*S,dx*S,dy*S):vec3(0.);alb=mix(alb,vec3(.86,.89,.93),wW);nn=mix(nn,vec3(n1.x,0.,-n1.y)*.5*nearF,wW);o.rough=mix(o.rough,.62,wW);}
  // wet margins along rivers and the salt-white lake shore
  float shore=p.y+(nB.g-.5)*.5;float wet=max(1.-smoothstep(.10,.75,shore),smoothstep(.965,1.,flow+(nC.r-.5)*.02));
  float salt=smoothstep(.7,1.2,shore)*(1.-smoothstep(1.5,3.1,shore))*(1.-smoothstep(.05,.12,sl));alb=mix(alb,vec3(.62,.59,.54),salt*.5);
  alb*=mix(1.,.42,wet*(1.-wW));o.rough=mix(o.rough,.34,wet*(1.-wW));
  alb*=mix(vec3(1.),vec3(.70,.67,.64),uAir.w*(1.-wW)*.9);o.rough=mix(o.rough,.74,uAir.w*(1.-wW)*step(.8,o.rough));o.sn=wW;o.alb=alb;o.n=normalize(N+nn);o.ao=sky*mix(1.,.55+.6*hsum,.75*nearF);o.h=hsum;return o;}
`;

// Snow that settles on cars: thick on what faces up, thrown against the lower sides and the back, never quite even. p is the place on the car with the
// ground at 0, n which way it faces, k how long it has been going on.
export const FROST = 'uniform float uFrostG;float frost(vec3 p,vec3 n,float k){float s=smoothstep(.45,.75,n.y);vec2 q=mix(vec2(p.z+p.x*.8,p.y),p.xz,s);float z=texture(tNoise,q*.62).r*.45+texture(tNoise,q*2.1+.3).g*.35+texture(tNoise,q*6.5).b*.20,up=smoothstep(.40,.90,n.y+(z-.5)*.35)*smoothstep(.45,.85,p.y)*(1.-.50*smoothstep(-.75,-1.15,p.z)*step(p.y,1.45)),lo=max(smoothstep(1.05,.30,p.y),smoothstep(1.5,2.1,p.z)*smoothstep(1.9,.8,p.y)*.8)*.62;return smoothstep(.34,.66,max(up*1.14,lo)*k+(z-.5)*.80)*smoothstep(.02,.25,k);}';
const C = THREE.ShaderChunk;
C.fog_pars_vertex = 'varying vec3 vWPos;';
C.fog_vertex = '';
C.fog_pars_fragment = COMMON + 'varying vec3 vWPos;';
C.fog_fragment = '#ifndef NO_AIR\n gl_FragColor.rgb=air(gl_FragColor.rgb,vWPos);\n#endif';
C.worldpos_vertex = `
 vec4 worldPosition=vec4(transformed,1.);
 #ifdef USE_INSTANCING
  worldPosition=instanceMatrix*worldPosition;
 #endif
 worldPosition=modelMatrix*worldPosition;vWPos=worldPosition.xyz;`;
C.lights_fragment_begin = /* glsl */`
vec3 geometryPosition=-vViewPosition;vec3 geometryNormal=normal;vec3 geometryViewDir=normalize(vViewPosition);vec3 geometryClearcoatNormal=vec3(0.);
#ifdef USE_CLEARCOAT
 geometryClearcoatNormal=clearcoatNormal;
#endif
float dotNVms=saturate(dot(geometryNormal,geometryViewDir));
#ifdef SOFT
#ifndef SOFT_D
#define SOFT_D 0. // stands in for the faint sheen that the full shading would add
#define SOFT_I 0.
#define SOFT_K 1.
#endif
// leaves and needles are matt: plain diffuse light, no highlights and no mirror of the sky, at a fraction of the cost
#undef RE_Direct
#define RE_Direct(L,a,N,c,d,m,R) R.directDiffuse+=L.color*saturate(dot(N,L.direction))*(diffuseColor.rgb+SOFT_D)*RECIPROCAL_PI
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse(I,a,N,c,d,m,R) R.indirectDiffuse+=I*(diffuseColor.rgb*SOFT_K+SOFT_I)*RECIPROCAL_PI
#undef RE_IndirectSpecular
#else
material.dfg=texture2D(dfgLUT,vec2(material.roughness,dotNVms)).rg;
{float EssMs=material.dfg.x+material.dfg.y;material.multiScatteringCompensation=1.+material.specularColorBlended*(1./EssMs-1.);}
#endif
IncidentLight directLight;directLight.visible=true;
float sunVis=terrainSun(vWPos.xz,TALL)*cloudSun(vWPos);
#ifdef SNOWY
sunVis*=mix(1.,snS,snK);
#endif
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
if(sunVis>.003){vec3 c0=vDirectionalShadowCoord[0].xyz,c1=vDirectionalShadowCoord[1].xyz;vec2 e=abs(c0.xy-.5)*2.;float in0=1.-smoothstep(.86,.98,max(e.x,e.y));float s0=1.,s1=1.;
 if(in0>0.)s0=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
 if(in0<1.){vec2 f=abs(c1.xy-.5)*2.;s1=mix(1.,getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,1.,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]),1.-smoothstep(.85,.98,max(f.x,f.y)));}
 sunVis*=mix(s1,s0,in0);}
#endif
directLight.direction=normalize((viewMatrix*vec4(uSunDir,0.)).xyz);directLight.color=uSunCol*sunVis;
RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
#ifdef LEAF
{float b=saturate(-dot(geometryNormal,directLight.direction)*.6+.4);float f=pow(saturate(dot(-geometryViewDir,directLight.direction)),5.);reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.05,1.,.55)*(b*.30+f*.55)*.3183;}
#endif
// Snow: light wanders through it before it comes out again, so shade starts softly and a little blue, thin edges glow against the sun, and
// single crystals flash.
#ifdef SNOWY
if(snK>.02){float nl=dot(geometryNormal,directLight.direction),gz=saturate(dot(-geometryViewDir,directLight.direction));vec3 sc=uSunCol*sunVis*snK;
 reflectedLight.directDiffuse+=sc*diffuseColor.rgb*.3183*(vec3(.52,.76,1.)*max(0.,pow(saturate((nl+.5)/1.5),1.3)-saturate(nl))*.75+vec3(.72,.87,1.)*gz*gz*gz*(.10+snT*1.6));
 #ifdef SNOW_GLINT
 {float gd=length(vViewPosition);if(gd<38.&&sunVis>.02){float z=exp2(floor(log2(max(gd,3.)/3.)));vec2 q=vWPos.xz*(34./z);ivec2 i=ivec2(floor(q));uint k=uint(i.x*73856093)^uint(i.y*19349663);k=(k^(k>>13))*1274126177u;k^=k>>16;vec3 r=vec3(uvec3(k,k>>8,k>>16)&255u)/255.;
  vec3 gn=normalize(vec3(r.x-.5,.62,r.y-.5)),H=normalize(uSunDir+normalize(uCam-vWPos));float f=pow(saturate(dot(gn,H)),1500.)*step(.35,r.z)*(1.-smoothstep(.12,.42,length(fract(q)-.5)))*(1.-smoothstep(20.,38.,gd));reflectedLight.directSpecular+=uSunCol*sunVis*snK*f*5.;}}
 #endif
}
#endif
// Your lamps are summed into one light, everyone else's into a second, and all the red and fiery ones into a third, so a pixel is
// shaded four times at most however many cars are about. Shading every lamp on its own took graphics drivers half a minute to compile.
if(uHeadI+uBeam[0].w+uBeam[1].w+uFlash.w>1e-4){vec4 A=vec4(0.),O=vec4(0.),R=vec4(0.);vec3 rc;float top=0.;
 for(int i=0;i<2;i++)A+=lampOn(uHeadP[i]-vWPos,uHeadD)*uHeadI;
 for(int i=0;i<4;i++){vec4 a=lampOn(uBeam[i].xyz-vWPos,uBeamD[i].xyz)*uBeam[i].w;O+=vec4(a.xyz*a.w,a.w);top=max(top,a.w);float bk=step(50.,uBeamD[i].w);R+=tailOn(uBeam[i].xyz-uBeamD[i].xyz*(uBeamD[i].w-100.*bk)-vWPos,uBeamD[i].xyz)*(.25+bk)*uBeam[i].w*.025;}
 R+=tailOn(uTailP-vWPos,uHeadD)*(.25+uBrake)*uHeadI*.05;rc=vec3(1.,.03,.02)*R.w;
 vec3 F=uFlash.xyz-vWPos;float f2=dot(F,F),f=uFlash.w/(1.+f2*.035)*step(f2,6400.);rc+=vec3(1.,.44,.14)*f;R.xyz+=F*inversesqrt(f2+1e-4)*f;
 if(A.w>1e-4){directLight.color=vec3(1.,.93,.80)*A.w;directLight.direction=normalize((viewMatrix*vec4(A.xyz,0.)).xyz);vec3 s0=reflectedLight.directSpecular;RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);vec3 s1=(reflectedLight.directSpecular-s0)*.6;reflectedLight.directSpecular=s0+s1/(1.+max(s1.r,s1.b)*1.2);}
 if(O.w>1e-4){directLight.color=vec3(1.,.93,.80)*O.w;directLight.direction=normalize((viewMatrix*vec4(O.xyz,0.)).xyz);vec3 s0=reflectedLight.directSpecular;RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  vec3 s1=(reflectedLight.directSpecular-s0)*.45*smoothstep(.55,.9,top/O.w);reflectedLight.directSpecular=s0+s1/(1.+max(s1.r,s1.b)*1.6);} // glare on wet ground: only from the lamp that dominates, and kept in check
 if(rc.r>1e-4){directLight.color=rc;directLight.direction=normalize((viewMatrix*vec4(R.xyz,0.)).xyz);RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);}}
#ifndef IS_CAR
{vec3 cq=(uCarM*vec4(vWPos,1.)).xyz;float cd=length(max(abs(cq.xz)-vec2(.62,1.75),0.))+max(abs(cq.y)-.25,0.)*1.4;if(cd<1.2){float k=smoothstep(0.,1.05,cd);amb_ao*=mix(.16,1.,k);}}
#endif
vec3 wNormal=normalize((vec4(geometryNormal,0.)*viewMatrix).xyz);
vec3 iblIrradiance=ambient(wNormal)*amb_ao;vec3 irradiance=iblIrradiance;
vec3 radiance=vec3(0.),clearcoatRadiance=vec3(0.);`;
C.lights_fragment_maps = /* glsl */`
#ifdef VERGE
{float vg=1.-VERGE;vec3 dc=max(diffuseColor.rgb,vec3(.02));reflectedLight.directSpecular*=VERGE;reflectedLight.directDiffuse*=1.+vg*SOFT_D/dc;irradiance*=1.+vg*(SOFT_K-1.+SOFT_I/dc);}
#endif
#ifndef SOFT
{vec3 R=reflect(-geometryViewDir,geometryNormal);R=normalize((vec4(R,0.)*viewMatrix).xyz);float so=saturate(pow(dotNVms+amb_ao,exp2(-16.*material.roughness-1.))-1.+amb_ao);
 vec3 eL=envL(R,material.roughness)*mix(1.,.35+.65*sunVis,.35);
 #ifdef USE_SSR
 eL*=wetK;if(material.roughness<.27||(material.roughness<.46&&dotNVms<.46)){vec3 r2=R;r2.y=max(r2.y,.015);vec4 sr=ssr(vWPos,normalize(r2),material.roughness,length(vWPos-uCam),gl_FragCoord.xy);eL=mix(eL,sr.rgb*wetK,sr.a*(1.-smoothstep(.32,.46,material.roughness))*mix(1.,1.-smoothstep(.32,.46,dotNVms),smoothstep(.24,.27,material.roughness)));}
 #endif
 radiance+=eL*so;
 #ifdef USE_CLEARCOAT
 R=reflect(-geometryViewDir,geometryClearcoatNormal);R=normalize((vec4(R,0.)*viewMatrix).xyz);clearcoatRadiance+=envL(R,material.clearcoatRoughness)*mix(1.,amb_ao,.7);
 #endif
}
#endif
#ifdef VERGE
radiance*=VERGE;iblIrradiance*=VERGE;
#endif`;

// Phones: matt things get plain diffuse light, and ground layers that barely show are left out. The time saved goes into sharpness.
export const LITE = { on: false, soft: new Set(['terrain', 'rock', 'prop', 'gompa', 'leaf', 'plant', 'flag', 'yak']) };
// what the full shading adds on rough ground: sky light twice over (it reaches the surface as light and as reflection) and a faint sheen
const SHEEN = `#define SOFT_K 1.95\n#define SOFT_D .04\n#define SOFT_I .04\n`;
let key = 0;
// Give a standard material the game's light, haze and shadows, plus optional shader edits.
// Placed objects carry iF: x is the distance at which they have shrunk to nothing (0 for never), y the size they shrink to by then,
// z the distance inside which a far version hides within its detailed one (negative for buildings and walls, which fit closely). Nothing is ever switched on in view.
const EASE = `
#if defined(USE_INSTANCING) && !defined(OWN_EASE)
{float fd=length(instanceMatrix[3].xz-uEyeW),fk=1.;if(iF.x>0.)fk=mix(1.,iF.y,smoothstep(iF.x*.74,iF.x,fd));if(iF.z>0.)fk*=mix(.86,1.,smoothstep(iF.z*.68,iF.z,fd));else if(iF.z<0.)fk*=mix(.985,1.,smoothstep(iF.z*-.8,-iF.z,fd));transformed*=fk;}
#endif
`;
// a fixed fine pattern used to dissolve one picture of a thing into another
export const DISSOLVE = 'float grain(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';
export function patch(m, o = {}) {
  const id = o.key || 'p' + key++;
  m.onBeforeCompile = s => {
    for (const k in G) s.uniforms[k] = G[k];
    if (o.uniforms) Object.assign(s.uniforms, o.uniforms);
    let v = s.vertexShader, f = s.fragmentShader;
    const def = (o.defines || []).map(d => '#define ' + d + '\n').join('') + (LITE.on ? '#define WMIN .13\n' + (LITE.soft.has(id) && !(o.defines || []).includes('SOFT 1') ? `#define SOFT 1\n` : '') + SHEEN : '');
    v = def + v; f = def + (/(TALL) /.test(def) ? '' : '#define TALL 0.\n') + f;
    f = f.replace('void main() {', (o.fpars || '') + '\nvoid main() {\nfloat amb_ao=1.;');
    v = v.replace('void main() {', '#if defined(USE_INSTANCING) && !defined(OWN_EASE)\nattribute vec3 iF;uniform vec2 uEyeW;\n#endif\n' + (o.vpars || '') + '\nvoid main() {');
    for (const [a, b] of o.v || []) { if (!v.includes(a)) console.warn('missing chunk', a); v = v.replace(a, b); }
    v = v.replace('#include <project_vertex>', EASE + '#include <project_vertex>');
    if (LITE.mini) return LITE.mini(id, o, s, v.slice(def.length));
    for (const [a, b] of o.f || []) { if (!f.includes(a)) console.warn('missing chunk', a); f = f.replace(a, b); }
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => id;
  return m;
}

export const QUAD = new THREE.BufferGeometry();
QUAD.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
QUAD.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const qs = new THREE.Scene(), qm = new THREE.Mesh(QUAD); qm.frustumCulled = false; qs.add(qm); const qc = new THREE.Camera();
export function pass(r, mat, rt, clear = false) { qm.material = mat; r.setRenderTarget(rt); const ac = r.autoClear; r.autoClear = clear; r.render(qs, qc); r.autoClear = ac; }
export const fs = (frag, uniforms, extra) => new THREE.ShaderMaterial({
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
