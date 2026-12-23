// What the ground of the forest road looks like: litter, moss, stones, and tree tops from far away.
import { MAP } from './maps.js';
const f = v => (+v).toFixed(1), spots = (MAP.glades || []).map(([x, z, r]) => `g=max(g,1.-smoothstep(${f(r * .78)},${f(r)},length(q-vec2(${f(x)},${f(z)}))));`).join('');
export const GLADE = `float glade(vec2 q){float n=texture(tNoise,q/520.).r*.65+texture(tNoise,q/170.+.31).g*.35;float g=1.-smoothstep(.20,.32,n);${spots}return g;}`;
export const FOREST_SURFACE = /* glsl */`
#ifndef WMIN
#define WMIN .01
#endif
struct Surf{vec3 alb;vec3 n;float rough;float ao;float h;};uniform vec4 uWoods;
vec3 geology(vec3 p){vec4 a=texture(tNoise,p.xz/2100.),b=texture(tNoise,p.xz/410.+.37);float s=p.y*.013+p.x*.0016+a.r*1.2+b.g*.2;float w=texture(tNoise,vec2(s*.31,.5)).b,k=texture(tNoise,vec2(s*2.1,.21)).g;
  vec3 c=mix(vec3(.215,.208,.196),vec3(.150,.150,.150),smoothstep(.35,.65,w));c=mix(c,vec3(.235,.190,.145),smoothstep(.66,.85,a.g)*.6);c=mix(c,vec3(.31,.30,.285),smoothstep(.82,.92,k)*.5);return c*(.78+.34*k);}
vec4 tA(float l,vec2 u,vec2 dx,vec2 dy){return textureGrad(tAlb,vec3(u,l),dx,dy);}
vec3 tN(float l,vec2 u,vec2 dx,vec2 dy){return textureGrad(tNor,vec3(u,l),dx,dy).rgb*vec3(2.,2.,1.)-vec3(1.,1.,0.);}
${GLADE}
float line(vec3 p){return smoothstep(780.,1080.,p.y+(texture(tNoise,p.xz/900.).g-.5)*340.);} // trees give up above here
vec3 crowns(vec3 p){float a=texture(tNoise,p.xz/61.).r,b=texture(tNoise,p.xz/310.+.2).g;return mix(vec3(.022,.044,.018),vec3(.050,.080,.028),a*.6+b*.4);}
vec3 canopy(vec3 p){float t=line(p);return mix(crowns(p),mix(vec3(.13,.125,.055),geology(p),.45),max(t,glade(p.xz)*.7));}
Surf terrainSurf(vec3 p,vec3 N,float dist,float flow,float sky,float rd,bool nearZone){
  Surf o;vec4 nA=texture(tNoise,p.xz/173.),nB=texture(tNoise,p.xz/41.+.61),nC=texture(tNoise,p.xz/11.3),nD=texture(tNoise,p.xz/2.9);
  float sl=1.-N.y,j=(nA.r-.5)*.10+(nB.g-.5)*.08;float open=glade(p.xz),hi=line(p);open=max(open,hi);
  float verge=1.-smoothstep(6.4,11.5,rd+(nB.r-.5)*4.);
  float wR=smoothstep(.25,.42,sl+j),wS=(max(smoothstep(.90,.99,flow+(nC.g-.5)*.05),smoothstep(.80,.93,nB.b*.7+nC.a*.3+verge*.10)*.8)+hi*smoothstep(.10,.25,sl+j))*(1.-wR);wS=min(wS,1.-wR);
  float mo=open*.95+verge*.50+smoothstep(.45,.85,flow)*.45+smoothstep(.56,.82,nB.a)*.75-.12;float wG=smoothstep(.30,.70,mo+(nC.r-.5)*.50+(nD.g-.5)*.35)*(1.-wR)*(1.-wS);float wL=max(0.,1.-wR-wS-wG);
  vec2 dx=dFdx(p.xz),dy=dFdy(p.xz);vec3 px=dFdx(p),py=dFdy(p);float nearF=1.-smoothstep(45.,170.,dist);
  vec3 alb=vec3(0.),nn=vec3(0.);float hsum=0.,W=0.;vec3 moss=mix(vec3(.050,.075,.018),vec3(.105,.120,.030),nB.r);
  if(wR>WMIN){vec3 geo=geology(p),an=abs(N);bool xf=an.x>an.z;const float S1=1./6.5,S2=1./31.;vec2 u=xf?vec2(p.z,-p.y):vec2(p.x,-p.y),ux=xf?vec2(px.z,-px.y):vec2(px.x,-px.y),uy=xf?vec2(py.z,-py.y):vec2(py.x,-py.y);
    vec3 a2=tA(0.,u*S2,ux*S2,uy*S2).rgb,n2=tN(0.,u*S2,ux*S2,uy*S2);float l=dot(a2,vec3(.3333))/.262,h=n2.z;vec2 t=n2.xy*.9;
    if(nearF>.01){vec3 a1=tA(0.,u*S1+.31,ux*S1,uy*S1).rgb,n1=tN(0.,u*S1+.31,ux*S1,uy*S1);l=mix(l,l*.35+.65*dot(a1,vec3(.3333))/.262,nearF);t=mix(t,t*.45+n1.xy*1.05,nearF);h=mix(h,n1.z,nearF);}
    vec3 d=xf?vec3(0.,t.y,t.x):vec3(t.x,t.y,0.);float mk=smoothstep(.42,.70,nC.g*.5+nB.r*.3+nD.r*.2+(h-.5)*.25)*(1.-hi);
    vec3 dirt=vec3(.120,.082,.052)*(.75+.5*nC.r);float so=smoothstep(.46,.66,nB.g*.6+nC.b*.4)*.75*(1.-smoothstep(.40,.60,sl));vec3 c=mix(geo*mix(1.,l,.92),dirt*(.6+.4*l),so);c=mix(c,moss*(.45+.55*l),mk*.72);
    float w=wR*(.35+h);alb+=c*w;nn+=d*w;hsum+=h*w;W+=w;}
  if(wS>WMIN){const float S=1./3.4;vec3 a1=tA(1.,p.xz*S+.17,dx*S,dy*S).rgb,n1=tN(1.,p.xz*S+.17,dx*S,dy*S);float l=mix(1.,dot(a1,vec3(.3333))/.31,max(nearF,.3)),h=n1.z;float mk=smoothstep(.38,.66,nC.r*.6+nD.g*.4)*smoothstep(.35,.6,h)*(1.-hi)*(1.-smoothstep(.97,1.,flow));
    float w=wS*(.35+h);alb+=mix(vec3(.180,.172,.160)*l,moss*(.5+.6*l),mk*.8)*w;nn+=vec3(n1.x,0.,-n1.y)*.85*nearF*w;hsum+=h*w;W+=w;}
  if(wL>WMIN){const float S=1./2.3,S2=1./9.7;vec3 a1=tA(2.,p.xz*S,dx*S,dy*S).rgb,n1=tN(2.,p.xz*S,dx*S,dy*S),a2=tA(2.,p.zx*S2+.4,dx.yx*S2,dy.yx*S2).rgb;vec3 c=mix(vec3(.100,.071,.049),a1*vec3(.88,.98,1.02)*(.55+.45*a2/vec3(.134,.086,.058)),nearF)*(.78+.32*nB.r);
    float w=wL*(.35+n1.z*.8);alb+=c*w;nn+=vec3(n1.x,0.,-n1.y)*.95*nearF*w;hsum+=n1.z*w;W+=w;}
  if(wG>WMIN){const float S=1./2.7,S2=1./11.9;vec3 a1=tA(3.,p.xz*S,dx*S,dy*S).rgb,n1=tN(3.,p.xz*S,dx*S,dy*S),a2=tA(3.,p.zx*S2+.7,dx.yx*S2,dy.yx*S2).rgb;vec3 c=mix(vec3(.150,.172,.058),a1*(.5+.5*a2/vec3(.213,.245,.073))*.80,nearF);
    c*=mix(vec3(.62,.76,.58),vec3(.76,.80,.56),open*(.5+.5*nA.b))*(.76+.34*nB.b);float w=wG*(.45+n1.z*.6);alb+=c*w;nn+=vec3(n1.x,0.,-n1.y)*.75*nearF*w;hsum+=n1.z*w;W+=w;}
  alb/=W;nn/=W;hsum/=W;o.rough=.95;
  // under the trees it is darker; further off the ground gives way to the tops of the trees
  float cv=1.-open;alb*=mix(1.,.50,cv*smoothstep(130.,300.,dist)*smoothstep(7.,15.,rd));float far=max(uWoods.x,900.);float tp=cv*(nearZone?smoothstep(far*.55,far*.95,dist)*.95+.35*smoothstep(260.,700.,dist)*(1.-smoothstep(far*.55,far*.95,dist)):1.)*(1.-smoothstep(.42,.55,sl));
  if(tp>.01){vec3 b1=texture(tNoise,p.xz/37.).rgb;float k=smoothstep(.25,.8,b1.g);alb=mix(alb,crowns(p)*(.70+.6*k),tp);nn=mix(nn,vec3((b1.r-.5),0.,(b1.b-.5))*1.3,tp);}
  float sn=p.y+nA.r*150.-75.+nB.g*46.-23.-N.z*95.-sl*230.+sky*30.-uSnow;float wd=smoothstep(300.,3000.,dist);float wW=smoothstep(-28.-60.*wd,34.+90.*wd,sn+(.5-hsum)*70.*(1.-.85*wd))*(1.-smoothstep(mix(.27,.15,wd),mix(.47,.265,wd),sl+(hsum-.5)*.22*(1.-.8*wd)+(nA.b-.5)*.10+wd*((texture(tNoise,p.xz/1500.+p.y/2600.).g-.5)*.16+(texture(tNoise,vec2(p.x+p.z*.4,p.y*2.2)/420.).r-.5)*.12)))*(1.-.55*tp);
  if(wW>.01){const float S=1./5.;vec3 n1=nearF>.01?tN(5.,p.xz*S,dx*S,dy*S):vec3(0.);alb=mix(alb,vec3(.86,.89,.93),wW);nn=mix(nn,vec3(n1.x,0.,-n1.y)*.5*nearF,wW);o.rough=mix(o.rough,.62,wW);}
  float shore=p.y+(nB.g-.5)*.5;float wet=max(1.-smoothstep(.10,.75,shore),smoothstep(.965,1.,flow+(nC.r-.5)*.02));
  alb*=mix(1.,.45,wet*(1.-wW));o.rough=mix(o.rough,.34,wet*(1.-wW));
  alb*=mix(vec3(1.),vec3(.66,.66,.64),uAir.w*(1.-wW)*.9);o.rough=mix(o.rough,.70,uAir.w*(1.-wW)*step(.8,o.rough));o.alb=alb;o.n=normalize(N+nn);o.ao=sky*mix(1.,.55+.6*hsum,.75*nearF)*mix(1.,.66,cv*smoothstep(7.5,15.,rd));o.h=hsum;return o;}
`;
// ferns, grass and flowers: which plant grows where
export const undergrowth = (shrub, L) => `
 vec2 o=mod(iG.xy-uEyeXZ,${L}.)-${L / 2}.+uEyeXZ;float D=length(o-uEyeXZ);vec4 mk=textureLod(tMaskV,o/6144.+.5,0.);vec2 nn=textureLod(tNrmV,o/6144.+.5,1.).xy*2.-1.;float hy=hNear(o,0),rd=mk.b*32.;
 float nz=textureLod(tNoiseV,o/27.,0.).r,n3=textureLod(tNoiseV,o/173.,0.).g,n4=textureLod(tNoiseV,o/9.1+.3,0.).b,n5=textureLod(tNoiseV,o/43.+.7,0.).a;
 float open;{vec2 q=o;float n=textureLod(tNoiseV,q/520.,0.).r*.65+textureLod(tNoiseV,q/170.+.31,0.).g*.35;float g=1.-smoothstep(.20,.32,n);${spots}open=g;}
 float verge=smoothstep(5.1,6.1,rd+(nz-.5)*.7)*(1.-smoothstep(8.,17.,rd)),damp=smoothstep(.45,.85,mk.r);
 ${shrub ? `float fern=smoothstep(.40,.66,n5*.6+n4*.4);float den=mix(fern*(.62+.38*damp),smoothstep(.45,.75,n4*.6+nz*.4)*.55,open);den=max(den,verge*(.35+.55*n4));float pk=fract(iG.z*7.31+n4*.6);
 float sp=open>.45?(pk<.36?6.:pk<.56?7.:pk<.78?4.:pk<.88?5.:pk<.94?3.:2.):(pk<.66?2.:pk<.74?3.:pk<.87?4.:pk<.92?5.:pk<.96?6.:2.);if(verge>.4&&pk>.80&&n3>.5)sp=6.;
 float sz=sp==2.?1.10:sp==3.?1.15:sp==4.?1.25:sp==5.?1.55:sp==6.?.62:.50;sz*=.62+.70*fract(iG.z*7.3);`
    : `float den=open*(.55+.45*smoothstep(.3,.7,nz));den=max(den,verge*(.35+.65*smoothstep(.30,.60,nz*.55+n4*.45)));den=max(den,smoothstep(.62,.84,n5*.5+nz*.5)*.40+damp*.35);
 float sp=iG.z>.80?1.:0.;float sz=(sp==1.?.52:.40)*(.50+.80*fract(iG.z*7.3)*fract(iG.z*7.3)+.40*n3+.25*open);`}
 den*=step(5.25,rd+nz*.5)*(1.-smoothstep(${shrub ? '.56,.76' : '.44,.62'},length(nn)))*smoothstep(1.0,1.9,hy)*step(mk.r,.955);float on=step(iG.w,den);`;
