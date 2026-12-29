// The car's mirrors: one on each door and one behind the windscreen. A small picture of the road behind is taken from the middle of the car. Each glass
// follows the driver's line of sight to where it goes after bouncing off, and shows what lies there. So one picture serves all three, each shows what can
// be seen from where it hangs, and left and right change sides as they do in real life. What the mirrors see of the car itself is taken close up from each
// of them, and only now and then, because it hardly changes. Nothing of this happens unless the driver has a mirror in view.
import * as THREE from '../../vendor/three-276d0543.js';
import { G } from './common.js';
import { COM } from './car.js';
const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, UP = new V(0, 1, 0), RIGHT = new V(1, 0, 0), ONE = new V(1, 1, 1);
const HUB = new V(0, 1.34, -.5), BACK = new Q().setFromAxisAngle(UP, Math.PI).multiply(new Q().setFromAxisAngle(RIGHT, -.052)); // where the picture is taken from, and which way
const FOV = 26, WIDE = 2.5, FAR = 9; // how far away the glass takes things to be when it allows for not being where the picture was taken
// door glass: middle, width, height. Inside mirror: middle; it hangs from the top of the windscreen, `up` above and `fore` ahead of it
const SITS = { kiang: { d: [.998, 1.285, -.5295, .172, .103], c: [0, 1.700, -.335], up: .115, fore: .075 }, bharal: { d: [.983, 1.30, -.5765, .144, .153], c: [0, 1.680, -.430], up: .095, fore: .055 }, chiru: { d: [.998, 1.30, -.5395, .177, .122], c: [0, 1.690, -.335], up: .110, fore: .075 } };
const IW = .232, IH = .058;
// points round a plate with rounded corners
const rim = (w, h, r, n = 6) => { const P = []; for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const t = (a + i / n) * Math.PI / 2; P.push([sx * (w / 2 - r) + Math.cos(t) * r, sy * (h / 2 - r) + Math.sin(t) * r]); } return P; };
// rings of points, one behind the other, joined into a skin; the first and last are closed if asked
function skin(rings, m, front, back) {
  const p = [], ix = [], n = rings[0].P.length, v = new V(), e = []; rings.forEach(R => R.P.forEach(([x, y]) => { v.set(x, y, R.z).applyMatrix4(m); p.push(v.x, v.y, v.z); e.push(R.e ?? 1); }));
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); }
  const lid = (k, turn) => { const R = rings[k], c = p.length / 3; v.set(0, 0, R.z).applyMatrix4(m); p.push(v.x, v.y, v.z); e.push(1); for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; turn ? ix.push(c, b, a) : ix.push(c, a, b); } }; if (front) lid(0, false); if (back) lid(rings.length - 1, true);
  const g = new THREE.BufferGeometry(), N = p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); g.setAttribute('aE', new THREE.Float32BufferAttribute(e, 1)); g.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(N), 1)); g.setAttribute('aO', new THREE.BufferAttribute(new Float32Array(N).fill(.4), 1)); return g;
}
const glass = (w, h, r, m) => { const a = rim(w, h, r), b = rim(w - .012, h - .012, Math.max(.004, r - .006)); return skin([{ P: b, z: 0, e: 1 }, { P: a, z: 0, e: 0 }], m, true, false); };
const VERT = 'attribute float aE;varying vec3 vP;varying float vE;void main(){vP=position;vE=aE;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FRAG = `varying vec3 vP;varying float vE;uniform vec3 uE,uN,uC;uniform float uK;uniform mat4 uM,uO;uniform sampler2D tR,tO;
void main(){vec3 d=normalize(vP-uE),n=normalize(uN+(vP-uC)*uK),b=reflect(d,n);vec4 h=uM*vec4(vP+b*${FAR.toFixed(1)},1.);vec3 c=min(texture2D(tR,clamp(h.xy/h.w*.5+.5,.002,.998)).rgb,vec3(30.));
 h=uO*vec4(uC+b,1.);vec4 o=texture2D(tO,h.xy/h.w*.5+.5);c=c*(1.-o.a)+o.rgb;gl_FragColor=vec4(c*vec3(.72,.75,.76)*mix(.12,1.,smoothstep(0.,.8,vE)),1.);}`;
export class Mirrors {
  constructor(r, scene, q, tier) {
    this.r = r; this.scene = scene; this.q = q; const w = { mini: 288, low: 352, phone: 384, phoneplus: 448, medium: 512, high: 640, ultra: 960 }[tier] || 512, LIN = THREE.LinearFilter, HF = THREE.HalfFloatType, k = w / 640;
    this.rt = new THREE.WebGLRenderTarget(w, Math.round(w / WIDE), { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, minFilter: LIN, magFilter: LIN, samples: q.msaa }); this.cam = new THREE.PerspectiveCamera(FOV, WIDE, .3, 17500);
    this.own = [[330, 220], [330, 220], [416, 122]].map(([a, b]) => new THREE.WebGLRenderTarget(Math.round(a * k), Math.round(b * k), { type: HF, minFilter: LIN, magFilter: LIN, samples: q.msaa })); for (const t of [this.rt, ...this.own]) r.initRenderTarget(t);
    // from a point of the car, or a direction seen from one, to the place in the picture
    const at = (cam, p, t) => { cam.updateProjectionMatrix(); return cam.projectionMatrix.clone().multiply(new M4().compose(p, t, ONE).invert()); }; this.toPic = at(this.cam, HUB, BACK);
    this.kind = [[1, 6.5, -.055, 1, 26], [-1, 5, -.055, 1.1, 26], [0, 0, -.035, 1 / 3, 13]].map(([side, out, down, bend, fov], i) => { const a = new V(side * Math.tan(out * Math.PI / 180), down, 1).normalize(); return { side, aim: a, bend, turn: new Q().setFromRotationMatrix(new M4().lookAt(new V(), a, UP)), cam: new THREE.PerspectiveCamera(fov, this.own[i].width / this.own[i].height, .02, 14) }; });
    this.n = 0; this.on = false; this.fr = new THREE.Frustum(); this.sp = new THREE.Sphere(new V(), .3); this.m = new M4(); this.eye = new V(); this.q0 = new Q();
  }
  // put glass into the doors' mirrors of this car and hang one inside
  hang(cm, id) {
    const S = SITS[id] || SITS.chiru, at = (cam, p, t) => { cam.updateProjectionMatrix(); return cam.projectionMatrix.clone().multiply(new M4().compose(p, t, ONE).invert()); }, group = new THREE.Group(); this.set = this.kind.map((K, i) => {
      const [x, y, z, w, h] = K.side ? S.d : [...S.c, IW, IH], p = new V(x * (K.side || 1), y, z), m = new M4(); if (K.side) m.setPosition(p); else { const n = new V(.37, 1.60, .22).sub(p).normalize().add(K.aim).normalize(); m.lookAt(n, new V(), UP); m.setPosition(p); } // the inside one is turned to the driver, as he would have set it
      const g = glass(w, h, K.side ? .022 : .024, m), me = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uE: { value: new V() }, uN: { value: new V() }, uC: { value: p }, uK: { value: K.bend }, uM: { value: this.toPic }, uO: { value: at(K.cam, p, K.turn) }, tR: { value: this.rt.texture }, tO: { value: this.own[i].texture } } })); group.add(me);
      if (!K.side) { const f = (d, z0) => rim(IW + d, IH + d, .028 + d / 3), box = new THREE.Mesh(skin([{ P: f(-.012), z: -.0015 }, { P: f(.008), z: -.0015 }, { P: f(.011), z: -.005 }, { P: f(.011), z: -.012 }, { P: f(-.012), z: -.026 }, { P: rim(.06, .03, .012), z: -.032 }], m, false, true), cm.dial.h.material), a = new V(0, 0, -.026).applyMatrix4(m), b = new V(p.x, p.y + S.up, p.z - S.fore), stem = new THREE.Mesh(skin([{ P: rim(.028, .028, .013, 2), z: 1 }, { P: rim(.022, .022, .01, 2), z: 0 }], new M4().lookAt(b, a, new V(0, 0, 1)).scale(new V(1, 1, a.distanceTo(b))).setPosition(a), false, false), cm.dial.h.material); box.receiveShadow = stem.receiveShadow = true; group.add(box, stem); this.fit(cm, box); this.fit(cm, stem); }
      this.fit(cm, me); return { me, p, i, K, at: -1e9 }; }); this.group = cm.mirrors = group; group.visible = false; cm.g.add(group); this.cm = cm;
  }
  // a blow that moves the bodywork moves these along
  fit(cm, me) { const a = me.geometry.attributes; me.userData.b = { p: a.position.array.slice(), n: a.normal.array.slice(), c: null }; cm.soft.push(me); }
  // before the picture is drawn: which mirrors can the driver see, and what do they need? Gives back the camera that looks behind, or nothing
  aim(inside, cam, car, head) {
    this.group.visible = inside; this.on = false; if (!inside) return null; const E = this.eye.copy(cam.position).sub(car.p).applyQuaternion(this.q0.copy(car.q).invert()); E.y += COM;
    this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const s of this.set) { this.sp.center.copy(s.p).applyMatrix4(this.cm.g.matrixWorld); s.on = this.fr.intersectsSphere(this.sp); if (!s.on) continue; this.on = true; const u = s.me.material.uniforms; u.uE.value.copy(E); u.uN.value.copy(E).sub(s.p).normalize().add(s.K.aim).normalize(); }
    if (!this.on) return null; const c = this.cam; c.position.copy(HUB); c.position.y -= COM; c.position.applyQuaternion(car.q).add(car.p); c.quaternion.copy(head).multiply(BACK); c.updateMatrixWorld(); return c;
  }
  // take the pictures. Normally the scene has just been drawn, so everything stands where it should and the shadows are ready. When a mirror comes
  // into view after a while it happens before, so that it never shows something old
  draw(world, ghost, slow, before) {
    if (!this.on) { this.late = true; return; } if (before && !this.late) return; if (this.done) { this.done = false; return; } this.done = !!before;
    const n = this.n++, { r, scene, cm } = this, every = this.q.mini ? slow > .028 ? 3 : 2 : slow > .040 ? 3 : slow > .0205 ? 2 : 1, now = before || n % every === 0, c0 = G.uCam.value.clone(), h0 = G.uHistOn.value, was = [], put = (o, v) => { if (o && o.visible !== v) { was.push([o, o.visible]); o.visible = v; } }; this.late = false;
    r.shadowMap.autoUpdate = false; scene.matrixWorldAutoUpdate = !!before; G.uHistOn.value = 0;
    if (now) { put(cm.g, false); put(ghost, false); const back = world.behind(put); G.uCam.value.copy(this.cam.position); r.setRenderTarget(this.rt); r.render(scene, this.cam); for (const [o, v] of was.splice(0)) o.visible = v; back(); }
    // the one whose view of the car itself is oldest
    const L = this.set.filter(s => s.on).sort((a, b) => a.at - b.at); for (const s of before ? L : L.slice(0, 1)) { if (n - s.at < 10 && !before) break; s.at = n; const o = s.K.cam, C = cm.g, a = r.getClearAlpha(), cc = r.getClearColor(this.cc ||= new THREE.Color()), i0 = cm.inside.value; o.position.copy(s.p).applyMatrix4(C.matrixWorld); o.quaternion.setFromRotationMatrix(C.matrixWorld).multiply(s.K.turn); o.updateMatrixWorld();
      for (const q of scene.children) if (q !== C && !q.isLight) put(q, false); put(this.group, false); put(cm.dial.m, false); put(cm.dial.h, false); if (s.K.side) cm.inside.value = 0; else { put(cm.parts.glass, false); for (const m of cm.parts.body.children) if (m.userData.k.name === 'leather') put(m, false); } /* the seats would hide the road */ G.uCam.value.copy(o.position); r.setClearColor(0, 0); r.setRenderTarget(this.own[s.i]); r.render(scene, o); r.setClearColor(cc, a); cm.inside.value = i0; for (const [o, v] of was.splice(0)) o.visible = v; }
    G.uCam.value.copy(c0); G.uHistOn.value = h0; scene.matrixWorldAutoUpdate = true; r.shadowMap.autoUpdate = true; r.setRenderTarget(null);
  }
}
