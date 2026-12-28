// Today's run: one short stretch of road a day, the same for everybody, and ghosts small enough to travel inside a link.
import * as THREE from 'three';
import { clamp, lerp } from './common.js';
import { MAP } from './maps.js';
import { COM } from './car.js';
// the game's own address, for links and videos: wherever this copy really lives, and the main one for every other copy
export const HOME = /(^|\.)nyima-la\.pages\.dev$/.test(location.hostname) ? 'https://nyima-la.pages.dev/' : 'https://hey-rum-ba.github.io/nyima-la/';
// Where each stretch starts, how long it is, its name, where in the time an expert passes each fifth of it, and the expert's time in every car (Kiang, Bharal,
// Chiru) on a dry road, in rain and in snow. These were driven by the game's own hardest rival. Links that people have sent count on this table: add to its
// ends if need be, but never change or reorder it.
const STAGES = {
  nyima: [
    [640, 1900, 'The lake shore', [0.2671, 0.4288, 0.6045, 0.7664], [55.78, 57.37, 59, 56.4, 58.02, 59.6, 58.58, 60.53, 61.63]],
    [2200, 1700, 'Two bridges', [0.2315, 0.39, 0.534, 0.7612], [64.48, 67.18, 68.47, 64.17, 66.87, 68.43, 67.12, 69.88, 71.18]],
    [4050, 1700, 'The valley climb', [0.2003, 0.3898, 0.6101, 0.8262], [79.22, 82.9, 85.08, 78.65, 82.58, 84.57, 82.02, 85.43, 87.57]],
    [5550, 1600, 'The ladder', [0.2271, 0.4213, 0.6397, 0.8133], [75.53, 79.28, 81.37, 74.83, 78.52, 80.47, 78.42, 81.95, 83.8]],
    [7050, 1700, 'The high traverse', [0.222, 0.4137, 0.6057, 0.7908], [74.25, 77.08, 78.78, 73.42, 76.1, 77.73, 77.77, 80.9, 82.23]],
    [8500, 1800, 'Last pull to the pass', [0.2494, 0.4619, 0.6309, 0.7828], [70.9, 73.8, 75.53, 70.33, 73.37, 75.23, 74.15, 76.95, 78.68]],
    [9950, 2000, 'Off the top', [0.2735, 0.4912, 0.6482, 0.8363], [74.1, 77.38, 79.32, 73.83, 77.13, 79.08, 76.05, 79.47, 81.3]],
    [11400, 1900, 'The west face', [0.2324, 0.4105, 0.5971, 0.7727], [66.82, 69.98, 71.7, 66.53, 69.78, 71.63, 68.53, 71.6, 73.45]],
    [12700, 1700, 'The long drop', [0.2004, 0.3993, 0.6025, 0.8175], [72.2, 75.95, 78, 71.78, 75.35, 77.53, 73.4, 77.05, 79.18]],
    [14150, 1800, 'Monastery bends', [0.2206, 0.4168, 0.6233, 0.825], [80.57, 84.55, 87.03, 80.12, 84.43, 86.72, 82.33, 86.2, 88.52]]],
  forest: [
    [550, 1800, 'The river road', [0.242, 0.3826, 0.5372, 0.752], [58.6, 60.75, 62.1, 58.98, 60.98, 62.15, 61.85, 63.53, 64.47]],
    [2050, 1600, 'The stream road', [0.2174, 0.4048, 0.6155, 0.8107], [74.28, 77.78, 79.85, 73.72, 77.27, 79.6, 76.55, 80.02, 82.13]],
    [3650, 1500, 'The cedar climb', [0.2123, 0.3638, 0.5656, 0.7782], [71.13, 74.62, 76.72, 70.85, 74.27, 76.23, 73.67, 77.02, 78.77]],
    [4650, 1500, 'The hairpins', [0.2602, 0.4882, 0.6679, 0.8002], [70.42, 73.48, 75.57, 69.75, 73.27, 75.05, 73.08, 76.18, 77.95]],
    [6050, 1700, 'Over the saddle', [0.2559, 0.464, 0.6555, 0.8107], [74.63, 78.37, 80.4, 74.15, 77.82, 80.12, 76.2, 80, 82.18]],
    [7350, 1700, 'The long way down', [0.1976, 0.3959, 0.5984, 0.8096], [80.13, 84.15, 86.48, 79.82, 83.73, 86.33, 81.68, 85.77, 88.1]],
    [9100, 2100, 'The valley floor', [0.2712, 0.516, 0.674, 0.8248], [77.72, 81.58, 83.6, 77.93, 81.68, 83.85, 80.4, 84.1, 85.7]]],
};
const ORDER = { nyima: [6, 0, 3, 9, 4, 1, 7, 2, 5, 8], forest: [0, 3, 5, 1, 6, 2, 4] }, WHEELS = ['kiang', 'bharal', 'chiru'], SKY = ['golden', 'snow', 'morning', 'rain', 'noon', 'dusk', 'golden', 'night', 'rain', 'morning', 'snow', 'noon', 'golden', 'dusk'];
export const MEDALS = [['Gold', 1.05], ['Silver', 1.18], ['Bronze', 1.40]], SQUARE = ['🟩', '🟨', '🟧', '⬜', '🟥'], CUP = ['🥇', '🥈', '🥉', '🏁'];
// Days turn over at midnight in India. Run 1 was 25 December 2026.
const ZERO = 20812 - 1, SHIFT = 5.5 * 36e5;
export const today = (t = Date.now()) => Math.max(1, Math.floor((t + SHIFT) / 864e5) - ZERO), left = (t = Date.now()) => 864e5 - (t + SHIFT) % 864e5;
export const dateOf = n => new Date((n + ZERO) * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export function plan(n) {
  const map = n % 3 ? 'nyima' : 'forest', k = map === 'forest' ? n / 3 - 1 : n - 1 - Math.floor((n - 1) / 3), O = ORDER[map], [a, len, name, sp, T] = STAGES[map][O[k % O.length]], c = (n - 1 + Math.floor((n - 1) / 3)) % 3, time = SKY[(n - 1) % SKY.length], ref = T[c * 3 + (time === 'rain' ? 1 : time === 'snow' ? 2 : 0)];
  return { n, map, a, len, name, car: WHEELS[c], time, ref, sp: [...sp, 1].map(u => u * ref), medal: MEDALS.map(m => ref * m[1]) };
}
export const rank = (t, ref) => { const i = MEDALS.findIndex(m => t <= ref * m[1] + .005); return i < 0 ? 3 : i; };

// ---------- a drive as a short piece of text: how far along the road and how far across it, twice a second. Only the change in speed is written down, in as
// few bits as it needs, so a run of a minute and a half fits in about 250 letters.
const STEP = .5, QS = .25, QT = .1, ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
class Out { constructor() { this.b = []; } put(v, n) { for (let i = n - 1; i >= 0; i--) this.b.push(v >> i & 1); } text() { while (this.b.length % 6) this.b.push(0); let s = ''; for (let i = 0; i < this.b.length; i += 6) s += ABC[parseInt(this.b.slice(i, i + 6).join(''), 2)]; return s; } }
class In { constructor(s) { this.s = s; this.i = 0; } bit() { const c = ABC.indexOf(this.s[this.i / 6 | 0] ?? '!'); if (c < 0) throw new Error('short'); return c >> (5 - this.i++ % 6) & 1; } get(n) { let v = 0; while (n--) v = v * 2 + this.bit(); return v; } }
// whole numbers, small ones in few bits; how few is learned along the way
const coder = () => { let sum = 6, n = 1; const k = () => { let q = 0; while (n << q < sum) q++; return q; }, seen = u => { sum += u; if (++n > 24) { n >>= 1; sum >>= 1; } };
  return { write(o, v) { const u = v < 0 ? -2 * v - 1 : 2 * v, q = k(); let h = u >> q; if (h > 23) { o.put(0xffffff, 24); o.put(u, 16); } else { while (h--) o.put(1, 1); o.put(0, 1); o.put(u & (1 << q) - 1, q); } seen(u); }, read(i) { const q = k(); let h = 0; while (h < 24 && i.bit()) h++; const u = h === 24 ? i.get(16) : h * (1 << q) + i.get(q); seen(u); return u & 1 ? -(u + 1) / 2 : u / 2; } }; };
const sumOf = s => { let h = 7; for (const c of s) h = h * 31 + ABC.indexOf(c) & 4095; return h; };
export function wrapUp({ n, t, name = '', bad = 0, path }) {
  const o = new Out(), nm = new TextEncoder().encode(name.slice(0, 12)).slice(0, 31), m = Math.min(1023, path.length); o.put(1, 4); o.put(n, 14); o.put(Math.min(65535, Math.round(t * 100)), 16); o.put(bad & 31, 5); o.put(nm.length, 5); for (const b of nm) o.put(b, 8); o.put(m, 10); const A = coder(), B = coder(); let s1 = 0, s2 = 0, t1 = 0, t2 = 0;
  for (let i = 0; i < m; i++) { const s = Math.round(path[i][0] / QS), x = Math.round(clamp(path[i][1], -25, 25) / QT); A.write(o, s - 2 * s1 + s2); B.write(o, x - 2 * t1 + t2); s2 = s1; s1 = s; t2 = t1; t1 = x; } const s = o.text(), h = sumOf(s); return s + ABC[h >> 6] + ABC[h & 63];
}
export function unwrap(s) {
  try { const h = sumOf(s.slice(0, -2)); if (s.length < 20 || s.length > 2400 || s.slice(-2) !== ABC[h >> 6] + ABC[h & 63]) return null; const i = new In(s.slice(0, -2)); if (i.get(4) !== 1) return null; const n = i.get(14), t = i.get(16) / 100, bad = i.get(5), nm = new Uint8Array(i.get(5)); for (let q = 0; q < nm.length; q++) nm[q] = i.get(8); const m = i.get(10), path = [], A = coder(), B = coder(); let s1 = 0, s2 = 0, t1 = 0, t2 = 0;
    for (let q = 0; q < m; q++) { const s = A.read(i) + 2 * s1 - s2, x = B.read(i) + 2 * t1 - t2; path.push([s * QS, x * QT]); s2 = s1; s1 = s; t2 = t1; t1 = x; } if (n < 1 || t < 10 || m < 8) return null; return { n, t, bad, name: new TextDecoder().decode(nm).replace(/[^\p{L}\p{M}\p{N} ._'-]/gu, '').trim().slice(0, 12) || 'A friend', path }; } catch { return null; }
}

// ---------- what this player has done
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
export const mine = n => get('nyima.runs', {})[n] || null;
export const streak = (n = today()) => { const s = get('nyima.streak', { n: 0, k: 0 }); return s.n >= n - 1 ? s.k : 0; };
function keep(n, r) { const a = get('nyima.runs', {}); a[n] = r; for (const k of Object.keys(a).sort((x, y) => y - x).slice(30)) delete a[k]; put('nyima.runs', a); if (n === today()) { const s = get('nyima.streak', { n: 0, k: 0 }); if (s.n !== n) put('nyima.streak', { n, k: s.n === n - 1 ? s.k + 1 : 1 }); } }
// The Home Screen copy of a web page on an iPhone starts with empty pockets. Name, settings, streak and times go along in its address, without the long ghosts of old runs.
export function luggage() {
  const o = {}; try { for (const k of Object.keys(localStorage)) { if (!/^nyima\.[a-z.]+$/.test(k) || /\.(back|duel|home|far)$/.test(k)) continue; let v = localStorage.getItem(k); if (k === 'nyima.runs') { const a = JSON.parse(v), n = today(); for (const i of Object.keys(a).sort((x, y) => y - x).slice(8)) delete a[i]; for (const i in a) if (+i !== n) delete a[i].g; v = JSON.stringify(a); } else if (/\.best\./.test(k)) v = JSON.stringify({ ...JSON.parse(v), rec: [] }); if (v.length < 1500) o[k] = v; } } catch { }
  const b = new TextEncoder().encode(JSON.stringify(o)); let s = ''; for (const c of b) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const linkOf = (n, r, name) => HOME + 'run/?g=' + wrapUp({ n, t: r.t, name, bad: r.bad, path: unwrap(r.g)?.path || [] });
export const said = (n, r, name) => { const d = plan(n); return `Nyima La, run ${n}: ${clock(r.t)} ${CUP[rank(r.t, d.ref)]}\n${r.sq.map(q => SQUARE[q]).join('')}\nRace my ghost: ${linkOf(n, r, name)}`; };
export const clock = t => { t = Math.round(t * 100) / 100; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };

// ---------- the run itself. The rest of the game treats it like the time trial: it has a clock, splits, and a ghost.
const LEAD = 4.5, X = new THREE.Vector3(0, 0, 0), E = new THREE.Euler();
export class Run {
  constructor(w, d, rival) { this.w = w; this.d = d; this.rival = rival || null; this.L = w.c.len; this.start = (d.a - LEAD + this.L) % this.L; this.total = d.len + LEAD; this.fine = 5; this.reset(); }
  // whose ghost drives along: the friend's, or your own best of the day
  reset() { const m = mine(this.d.n); this.best = m; this.who = this.rival || (m ? { name: 'Your best', t: m.t, path: unwrap(m.g)?.path, me: true } : null); if (!this.who?.path?.length) this.who = null; this.t = -3.2; this.pr = 0; this.last = null; this.path = []; this.sp = []; this.bads = 0; this.done = false; this.msg = null; this.gap = null; this.hd = undefined; }
  get fifth() { return Math.min(4, Math.floor(this.pr / this.total * 5)); }
  spoil() { if (this.t > 0 && !this.done) this.bads |= 1 << this.fifth; }
  update(dt, car, at) {
    if (this.done) return; const L = this.L, t0 = this.t; this.t += dt; if (this.t < 0) return; const s = ((at - this.start) % L + L) % L, p0 = this.pr; if (this.last !== null) { let d = s - this.last; if (d > L / 2) d -= L; if (d < -L / 2) d += L; this.pr += d; } this.last = s;
    while (this.path.length * STEP <= this.t) this.path.push([Math.max(0, this.pr), car.info?.t || 0]);
    // crossings are timed between two frames, so nobody gains or loses a hundredth by their frame rate
    const k = this.sp.length, G = this.total * (k + 1) / 5; if (this.pr >= G) { const u = clamp((G - p0) / Math.max(1e-6, this.pr - p0), 0, 1), t = lerp(Math.max(0, t0), this.t, u); this.sp.push(t); const o = this.who && this.when(G); this.msg = { t, b: o ? t - o : t - this.d.sp[k] * MEDALS[0][1], k, gold: !o }; if (k === 4) this.finish(t); }
    if (this.who && !this.done) this.gap = this.pr > 2 ? this.t - this.when(this.pr) : null;
  }
  finish(t) {
    this.t = t; this.final = t; this.done = true; this.path.push([this.total, this.path.at(-1)?.[1] || 0]); const D = this.d, sq = this.sp.map((x, i) => this.bads >> i & 1 ? 4 : rank(x - (this.sp[i - 1] || 0), D.sp[i] - (D.sp[i - 1] || 0))), old = mine(D.n), tries = (old?.tries || 0) + 1; this.sq = sq; this.old = old; this.tries = tries;
    this.isBest = !old || t < old.t; const r = { t: Math.round(t * 100) / 100, sq, bad: this.bads, g: wrapUp({ n: D.n, t, bad: this.bads, path: this.path }) }; this.now = r; keep(D.n, this.isBest ? { ...r, tries } : { ...old, tries });
  }
  // how long the ghost took to get this far
  when(pr) { const P = this.who.path, T = this.who.t; let a = 0, b = P.length - 1; if (pr >= P[b][0]) return T; while (b - a > 1) { const m = a + b >> 1; if (P[m][0] <= pr) a = m; else b = m; } const u = (pr - P[a][0]) / Math.max(.01, P[b][0] - P[a][0]), tb = b === P.length - 1 ? T : b * STEP; return lerp(a * STEP, tb, clamp(u, 0, 1)); }
  // where the ghost is at a moment: smooth between the points, and facing the way it moves
  at(t) { const P = this.who.path, n = P.length - 1, T = this.who.t, tail = T - (n - 1) * STEP; let i = Math.min(n - 1, Math.max(0, Math.floor(t / STEP))), u = i === n - 1 ? (t - i * STEP) / Math.max(.02, tail) : t / STEP - i; u = clamp(u, 0, 1); const g = j => P[clamp(j, 0, n)], c = q => { const a = g(i - 1)[q], b = g(i)[q], d = g(i + 1)[q], e = g(i + 2)[q], m0 = (d - a) / 2, m1 = (e - b) / 2, w = u * u; return (2 * w * u - 3 * w + 1) * b + (w * u - 2 * w + u) * m0 + (3 * w - 2 * w * u) * d + (w * u - w) * m1; }; return [c(0), c(1)]; }
  spot(pr, x, o) { const a = this.w.at((this.start + pr) % this.L, {}), X1 = a.x - a.tz * x, Z1 = a.z + a.tx * x; o.set(X1, Math.abs(x) < 4.6 ? a.y + a.b * x : this.w.ground(X1, Z1, -1).y, Z1); return a; }
  ghost(p, q) {
    if (!this.who || this.done) return false; const t = Math.max(0, this.t); if (t > this.who.t + .4) return false; const [s, x] = this.at(t), [s1, x1] = this.at(t + .1), v = (s1 - s) * 10, a = this.spot(s, x, p), y0 = p.y; this.spot(s + 2, x, X); const pitch = Math.atan2(X.y - y0, 2), side = v > 1.5 ? Math.atan2(x1 - x, s1 - s) : 0; let yaw = Math.atan2(-a.tx, -a.tz) - side; if (this.hd !== undefined) yaw = this.hd + Math.atan2(Math.sin(yaw - this.hd), Math.cos(yaw - this.hd)) * .25; this.hd = yaw; p.y = y0 + COM; q.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')); this.p ||= new THREE.Vector3(); this.p.copy(p); this.p.y -= COM; return true;
  }
}
