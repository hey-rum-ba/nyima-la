// What the ground of the forest road looks like: litter, moss, stones, and tree tops from far away.
import { MAP } from './maps.js';
const f = v => (+v).toFixed(1), spots = (MAP.glades || []).map(([x, z, r]) => `g=max(g,1.-smoothstep(${f(r * .78)},${f(r)},length(q-vec2(${f(x)},${f(z)}))));`).join('');
export const GLADE = `float glade(vec2 q){float n=texture(tNoise,q/520.).r*.65+texture(tNoise,q/170.+.31).g*.35;float g=1.-smoothstep(.20,.32,n);${spots}return g;}`;
export const FOREST_SURFACE = /* glsl */`
#ifndef WMIN
#define WMIN .01
#endif
struct Surf{vec3 alb;vec3 n;float rough;float ao;float h;float sn;};uniform vec4 uWoods;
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
  alb*=mix(vec3(1.),vec3(.66,.66,.64),uAir.w*(1.-wW)*.9);o.rough=mix(o.rough,.70,uAir.w*(1.-wW)*step(.8,o.rough));o.sn=wW;o.alb=alb;o.n=normalize(N+nn);o.ao=sky*mix(1.,.55+.6*hsum,.75*nearF)*mix(1.,.66,cv*smoothstep(7.5,15.,rd));o.h=hsum;return o;}
`;
// Which plant grows at a spot, if any: [how likely, which picture, height, slope where it thins, slope where it stops]
const st = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, fr = x => x - Math.floor(x), GL = MAP.glades || [], O = [0, 0, 0, 0, 0], give = (a, b, c, d, e) => { O[0] = a; O[1] = b; O[2] = c; O[3] = d; O[4] = e; return O; };
function forest(w, shrub, x, z, y, rd, mr, g, nz, n3, n4) {
  if (mr > .955) return give(0, 0, 0, .5, .7); let open = 1 - st(.20, .32, w.ns(x / 520, z / 520, 0) * .65 + w.ns(x / 170 + .31, z / 170 + .31, 1) * .35); for (let i = 0; i < GL.length; i++) { const q = GL[i], a = x - q[0], b = z - q[1], r = q[2]; if (a * a + b * b < r * r) open = Math.max(open, 1 - st(r * .78, r, Math.sqrt(a * a + b * b))); }
  const verge = st(5.1, 6.1, rd + (nz - .5) * .7) * (1 - st(8, 17, rd)), damp = st(.45, .85, mr), n5 = w.ns(x / 43 + .7, z / 43 + .7, 3), g7 = fr(g * 7.3);
  if (shrub) { const fern = st(.40, .66, n5 * .6 + n4 * .4) * (.62 + .38 * damp), o2 = st(.45, .75, n4 * .6 + nz * .4) * .55; let den = Math.max(fern + (o2 - fern) * open, verge * (.35 + .55 * n4)); const pk = fr(g * 7.31 + n4 * .6); let sp = open > .45 ? (pk < .36 ? 6 : pk < .56 ? 7 : pk < .78 ? 4 : pk < .88 ? 5 : pk < .94 ? 3 : 2) : (pk < .66 ? 2 : pk < .74 ? 3 : pk < .87 ? 4 : pk < .92 ? 5 : pk < .96 ? 6 : 2); if (verge > .4 && pk > .80 && n3 > .5) sp = 6; return give(den, sp, [0, 0, 1.10, 1.15, 1.25, 1.55, .62, .50][sp] * (.62 + .70 * fr(g * 97.3)), .56, .76); }
  let den = Math.max(open * (.55 + .45 * st(.3, .7, nz)), verge * (.35 + .65 * st(.30, .60, nz * .55 + n4 * .45))); den = Math.max(den, st(.62, .84, n5 * .5 + nz * .5) * .40 + damp * .35); const sp = g > .80 ? 1 : 0; return give(den, sp, (sp ? .52 : .40) * (.50 + .80 * g7 * g7 + .40 * n3 + .25 * open), .44, .62);
}
function desert(w, shrub, x, z, y, rd, mr, g, nz, n3, n4) {
  const verge = st(5.1, 6.1, rd + (nz - .5) * .7) * (1 - st(9, 24, rd)), lush = st(.25, .65, mr + (n3 - .5) * .4) * (1 - st(150, 300, y)), alt = 1 - st(290, 410, y + nz * 60);
  if (shrub) { const n5 = w.ns(x / 43 + .7, z / 43 + .7, 3), den = (verge * .95 + lush * .80 + .09) * st(.30, .68, n5 * .6 + n4 * .4) * (.45 + .55 * alt), pk = Math.min(1, Math.max(0, n4 * .72 + n5 * .18 + g * .22 - .06)); let sp = lush + verge * .35 > .45 ? (pk < .20 ? 2 : pk < .38 ? 3 : pk < .60 ? 4 : pk < .80 ? 5 : pk < .88 ? 6 : 7) : (pk < .30 ? 2 : pk < .42 ? 3 : pk < .50 ? 5 : 7); if (y > 250 && sp > 3 && sp < 7) sp = 7; return give(den, sp, [0, 0, .78, .74, 1.35, 1.45, .80, .62][sp] * (.66 + .62 * fr(g * 7.3)), .50, .72); }
  let den = st(.22, .62, mr + (n3 - .5) * .5 + (nz - .5) * .7) * (1 - st(150, 330, y + nz * 60)); den = Math.max(den, st(.70, .9, nz) * .45 * alt, verge * (.16 + .74 * st(.34, .66, nz * .55 + n4 * .45)) * (.35 + .65 * alt)); const gn = st(.30, .80, lush * .75 + verge * .30 + (n4 - .5) * .7), sp = g < gn * .72 ? 1 : g > .93 ? 7 : 0, g7 = fr(g * 97.3); return give(den, sp, (sp === 1 ? .34 : sp === 7 ? .42 : .44) * (.55 + .95 * g7 * g7 + .35 * n3), .34, .56);
}
export const PLANT = MAP.forest ? forest : desert;
