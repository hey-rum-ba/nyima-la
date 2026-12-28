// The last half minute, remembered: where the car, its wheels and everything close to it were, thirty times a second and far more often while time runs slow, and what was hit.
// It is what a crash video is made from. Everything goes into one block of numbers that is written over and over, so remembering costs nothing while driving.
import * as THREE from '../vendor/three.min.js?276d0543';
const N = 900, NEAR = 14, EACH = 16, V = THREE.Vector3, Q = THREE.Quaternion;
const keys = o => Object.keys(o).filter(k => typeof o[k] === 'number' || typeof o[k] === 'boolean'), copy = e => { const o = { ...e }; for (const k in o) { if (o[k]?.isVector3) o[k] = o[k].clone(); else if (Array.isArray(o[k])) o[k] = o[k].map(x => Array.isArray(x) ? x.slice() : x); } return o; };
const BIG = { hit: 0, break: 14, boom: 30 };
export class Recorder {
  constructor(g) {
    this.g = g; const c = g.car; this.ck = keys(c); this.dk = Object.keys(c.d); this.wk = keys(c.wh[0]); this.head = 13 + 1 + this.ck.length + this.dk.length + 4 * (this.wk.length + 3); this.S = this.head + 1 + NEAR * EACH; this.a = new Float32Array(N * this.S); this.t = new Float64Array(N); this.clear(); this.old = []; this.m = this.keep = null;
  }
  clear() { this.n = 0; this.i = 0; this.last = -1; this.ev = []; }
  // the car is put back on the road, or the drive is over: what is on the way to becoming a video is kept, the rest is forgotten
  stop() { this.cut(); this.clear(); }
  take() {
    const g = this.g, c = g.car, t = g.time; if (this.last > t) this.clear(); if (this.n && t - this.last < (g.slow > 0 || t < (this.hot || 0) ? 1 / 125 : 1 / 32)) return; this.last = t; const A = this.a, k0 = this.i * this.S; let k = k0; this.t[this.i] = t; const w3 = v => { A[k++] = v.x; A[k++] = v.y; A[k++] = v.z; }, w4 = q => { w3(q); A[k++] = q.w; };
    w3(c.p); w4(c.q); w3(c.v); w3(c.sp3 || c.p); A[k++] = g.lampOn === undefined ? g.lamp : g.lampOn ? Math.max(1, g.lamp) : 0; for (const q of this.ck) A[k++] = +c[q]; for (const q of this.dk) A[k++] = c.d[q]; for (const w of c.wh) { for (const q of this.wk) A[k++] = +w[q]; w3(w.cp); }
    let n = 0; const at = k++, put = (id, m, a, b, d, e, f, h, i, j) => { A[k++] = id; w3(m.position); w4(m.quaternion); A[k++] = a; A[k++] = b; A[k++] = d; A[k++] = e; A[k++] = f; A[k++] = h; A[k++] = i; A[k++] = j; n++; };
    this.others((id, o) => { if (n < NEAR && o.g.visible && o.g.position.distanceToSquared(c.p) < 8100) { const v = o.v; put(id, o.g, v ? v.yaw : 0, v ? v.sp : 0, v ? v.roll.value : 0, v ? v.st.value.x : 0, v?.vl.value.x || 0, v?.vl.value.y || 0, v ? v.lean : 0, v?.vl.value.z || 0); } }); A[at] = n; this.i = (this.i + 1) % N; this.n = Math.min(N, this.n + 1);
    if (this.ev.length > 400) this.ev.splice(0, 200); if (this.m && t > (this.m.boom || this.m.t) + 5) this.cut();
  }
  // traffic, rivals and friends, each under a number of its own
  others(f) { const g = this.g; if (g.traffic?.on) g.traffic.v.forEach((v, i) => f(i, { g: v.m, v })); const r = g.room?.on ? g.room.cars : g.race?.on ? g.race.cars : null; r?.forEach((c, i) => c.g && f(1000 + i, { g: c.g })); }
  heard(e) {
    const t = this.g.time; if (e.t === 'repair') { this.old = []; return; } if (e.t === 'scrape') return; const o = { at: t, e: copy(e) }; this.ev.push(o); if (this.old.length < 160) this.old.push(o);
    const s = e.t === 'hit' ? e.dv > 8.5 ? e.dv : 0 : BIG[e.t] || 0; if (!s || this.g.mode !== 'drive') return; this.hot = t + .5; const m = this.m; if (m && t - (m.boom || m.t) < 4.5) { if (e.t === 'boom') m.boom = t; m.s = Math.max(m.s, s); return; } if (m) this.cut(); this.m = { t, s, boom: e.t === 'boom' ? t : 0, real: performance.now() };
  }
  cut() { const m = this.m; if (!m) return; this.m = null; const s = this.slice(m.t - 5, (m.boom || m.t) + 5, m); if (s) this.keep = s; }
  slice(from, to, mark = null) {
    const S = this.S, L = []; for (let j = 0; j < this.n; j++) { const i = (this.i - this.n + j + N) % N; if (this.t[i] >= from && this.t[i] <= to) L.push(i); } if (L.length < 12) return null; const a = new Float32Array(L.length * S), t = new Float64Array(L.length); L.forEach((i, j) => { a.set(this.a.subarray(i * S, i * S + S), j * S); t[j] = this.t[i]; }); const g = this.g, p = g.prefs, ev = this.ev.filter(o => o.at >= t[0] && o.at <= to);
    return { a, t, n: t.length, S, mark, ev, old: this.old.filter(o => o.at < t[0]), car: p.car, paint: p.paint, when: performance.now(), rec: this };
  }
  // the crash there is something to show of, else the last seconds of the drive
  pick() { if (this.m) { const m = this.m, s = this.slice(m.t - 5, (m.boom || m.t) + 5, m); if (s) return s; } if (this.keep && performance.now() - this.keep.mark.real < 9e4) return this.keep; return this.slice(this.g.time - 10, this.g.time); }
}
const a4 = new Q(), b4 = new Q();
// put a copy of the car, and what was around it, where they were at one moment
export function recall(s, t, P, others) {
  const T = s.t, r = s.rec; let lo = 0, hi = s.n - 1; if (t <= T[0]) hi = 1; else if (t >= T[hi]) lo = hi - 1; else while (hi - lo > 1) { const m = lo + hi >> 1; if (T[m] <= t) lo = m; else hi = m; } const f = Math.min(1, Math.max(0, (t - T[lo]) / Math.max(1e-6, T[hi] - T[lo]))), A = s.a, i0 = lo * s.S, i1 = hi * s.S; let k = 0;
  const l = () => { const x = A[i0 + k], y = A[i1 + k]; k++; return x + (y - x) * f; }, v3 = v => v.set(l(), l(), l()), v4 = q => { a4.fromArray(A, i0 + k); b4.fromArray(A, i1 + k); k += 4; return q.slerpQuaternions(a4, b4, f); }; v3(P.p); v4(P.q); v3(P.v); v3(P.sp3); P.lampL = l();
  const step = () => { const x = A[(f < .5 ? i0 : i1) + k]; k++; return x; }; for (const q of r.ck) { if (typeof P[q] === 'boolean') P[q] = !!step(); else P[q] = l(); } for (const q of r.dk) P.d[q] = l(); for (const w of P.wh) { for (const q of r.wk) { if (typeof w[q] === 'boolean') w[q] = !!step(); else if (q === 'sf' || q === 'i') w[q] = step(); else w[q] = l(); } v3(w.cp); }
  const n = A[i0 + k], n1 = A[i1 + k]; k++; const m = new Map(); for (let j = 0; j < n1; j++) m.set(A[i1 + k + j * EACH], i1 + k + j * EACH); for (let j = 0; j < n; j++) { const x = i0 + k + j * EACH, y = m.get(A[x]) ?? x, L = q => A[x + q] + (A[y + q] - A[x + q]) * f; others(A[x], [L(1), L(2), L(3)], a4.fromArray(A, x + 4).slerp(b4.fromArray(A, y + 4), f), A[x + 8], L(9), A[y + 10] < A[x + 10] - 3 ? A[y + 10] : L(10), L(11), A[x + 12], A[x + 13], L(14), A[x + 15]); }
}
export { V, Q };
