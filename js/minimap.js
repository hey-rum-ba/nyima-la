// The map in the corner. Close up it turns with the car, so what is ahead is always at the top, and shows the lie of the land, the water, the road and
// everyone on it. Pressed, it opens out to the whole road. The land is painted once, a few rows at a time, from the same heights the mountains are made of.
import { clamp, lerp } from './common.js?0735294c';
import { MAP } from './maps.js?0735294c';
const HALF = 3072, INK = '#f5f0e6', ME = '#f2b632', AWAY = '#6fc9ff', TOWARDS = '#ff7447', DARK = '#14130f';
export class MiniMap {
  constructor(w, el, fine) {
    this.w = w; this.el = el; this.c = el.getContext('2d'); this.R = 220; this.wide = false; this.acc = 1; this.t = 0; const c = w.c, B = this.box = [1e9, 1e9, -1e9, -1e9]; this.parts = [];
    // the road in short pieces, so that only those near by have to be drawn
    for (let i = 0, step = 3, run = 60; i < c.n; i += run) { const p = new Path2D(), b = [1e9, 1e9, -1e9, -1e9]; for (let j = i; j <= Math.min(i + run, c.n); j += step) { const q = j % c.n, x = c.x[q], z = c.z[q]; j === i ? p.moveTo(x, z) : p.lineTo(x, z); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } if (i + run >= c.n) p.lineTo(c.x[0], c.z[0]); this.parts.push([p, b]); for (const k of [0, 1]) { B[k] = Math.min(B[k], b[k]); B[k + 2] = Math.max(B[k + 2], b[k + 2]); } }
    this.land = this.paint(fine ? 1536 : 896); this.places = MAP.places.map(([s, n]) => { const o = w.at(s < 0 ? w.passS + s : s, {}); return { n, x: o.x, z: o.z }; });
  }
  get ratio() { const B = this.box; return (B[2] - B[0] + 760) / (B[3] - B[1] + 620); }
  // the land seen from above, lit from the north-west
  *paint(N) {
    const w = this.w, d = w.nd, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), rows = 8, k = 4096 / N, F = MAP.forest, H = 1440 / 65535, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], st = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
    const P = F ? { low: [92, 98, 58], mid: [58, 78, 48], high: [118, 118, 84], steep: [92, 84, 70] } : { low: [142, 116, 80], mid: [128, 98, 76], high: [120, 104, 96], steep: [98, 76, 64] }, m = MAP.snow;
    for (let y0 = 0; y0 < N; y0 += rows) { const im = g.createImageData(N, Math.min(rows, N - y0)), D = im.data; let o = 0;
      for (let y = y0; y < y0 + im.height; y++) for (let x = 0; x < N; x++, o += 4) {
        const i = clamp(((x + .5) * k) | 0, 3, 4092), j = clamp(((y + .5) * k) | 0, 3, 4092), q = j * 4096 + i, h = d[q] * H - 40, dx = (d[q + 3] - d[q - 3]) * H / 9, dz = (d[q + 12288] - d[q - 12288]) * H / 9; let C;
        if (h < 0) C = mix([58, 142, 146], [22, 78, 102], st(0, 22, -h)); else {
          const sl = Math.hypot(dx, dz), n = w.ns(x * k / 190, y * k / 190, 0); C = mix(P.low, P.mid, st(8, 90, h + n * 40)); C = mix(C, P.high, st(150, 420, h)); C = mix(C, P.steep, st(.45, .95, sl) * .8); if (F) C = mix(C, [40, 62, 40], st(.42, .60, n) * (1 - st(.7, 1, sl)) * .8); else C = mix(C, [128, 124, 62], st(14, 2, h) * .55);
          C = mix(C, [224, 226, 230], st(m - 70, m + 70, h + n * 90) * (1 - st(.9, 1.4, sl) * .6) * .85); const lit = clamp((1 + (dx + dz) * .62) / Math.sqrt(1 + sl * sl), .46, 1.42); C = [C[0] * lit, C[1] * lit, C[2] * lit]; }
        D[o] = C[0] * .9; D[o + 1] = C[1] * .9; D[o + 2] = C[2] * .9; D[o + 3] = 255; }
      g.putImageData(im, 0, y0); yield; }
    g.setTransform(N / 6144, 0, 0, N / 6144, N / 2, N / 2); g.strokeStyle = F ? '#3f7f7c' : '#3b8f96'; g.lineCap = g.lineJoin = 'round'; for (const r of w.R.rivers) for (let i = 1; i < r.x.length; i++) { g.lineWidth = Math.max(9, r.w[i] * 2); g.beginPath(); g.moveTo(r.x[i - 1], r.z[i - 1]); g.lineTo(r.x[i], r.z[i]); g.stroke(); }
    this.pic = cv; this.land = null;
  }
  // a little of the painting, whenever there is time
  more(ms) { const t = performance.now(); while (this.land && performance.now() - t < ms) if (this.land.next().done) { this.land = null; this.acc = 1; } }
  size() { const e = this.el, r = Math.min(devicePixelRatio || 1, 2.5), W = Math.round(e.clientWidth * r), H = Math.round(e.clientHeight * r); if (W && (e.width !== W || e.height !== H)) { e.width = W; e.height = H; } this.px = r; return W > 0; }
  draw(g, dt) {
    this.pals = !!g.room?.on; this.t += dt; this.acc += dt; if (this.land) this.more(g.q.thin ? 1.5 : 3); if (this.acc < (g.q.thin ? .08 : .032)) return; const step = Math.min(this.acc, .2); this.acc = 0; if (!this.size()) return;
    const c = this.c, car = g.car, f = car.fwd, W = this.el.width, H = this.el.height, u = this.px, B = this.box; let k, x, z, a, cx = W / 2, cy = H / 2; this.R += (lerp(190, 430, clamp(car.speed / 34, 0, 1)) * (g.race.on ? .36 : 1) - this.R) * (1 - Math.exp(-step * 1.2));
    if (this.wide) { x = (B[0] + B[2]) / 2; z = (B[1] + B[3]) / 2; k = Math.min(W / (B[2] - B[0] + 760), (H - 26 * u) / (B[3] - B[1] + 520)); a = 0; cy -= 11 * u; } else { k = H / 2 / this.R; x = car.p.x; z = car.p.z; a = Math.atan2(f.x, -f.z); cy = H * .62; }
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = MAP.forest ? '#3c4a31' : '#6b563f'; c.fillRect(0, 0, W, H); c.translate(cx, cy); c.rotate(-a); c.scale(k, k); c.translate(-x, -z);
    const r = Math.hypot(W, H) / k * .75; if (this.pic) { const N = this.pic.width, q = N / 6144, x0 = clamp((x - r + HALF) * q, 0, N), z0 = clamp((z - r + HALF) * q, 0, N), x1 = clamp((x + r + HALF) * q, 0, N), z1 = clamp((z + r + HALF) * q, 0, N); if (x1 > x0 && z1 > z0) { c.imageSmoothingQuality = this.wide ? 'high' : 'low'; c.drawImage(this.pic, x0, z0, x1 - x0, z1 - z0, x0 / q - HALF, z0 / q - HALF, (x1 - x0) / q, (z1 - z0) / q); } }
    c.lineJoin = c.lineCap = 'round'; const near = this.parts.filter(([, b]) => b[0] < x + r && b[2] > x - r && b[1] < z + r && b[3] > z - r); for (const [col, m, px] of [['#14130fd0', 15, 6.2], ['#d9cfbd', 8.5, 3.4]]) { c.strokeStyle = col; c.lineWidth = Math.max(m, px * u / k); for (const [p] of near) c.stroke(p); }
    const at = (X, Z) => { const dx = (X - x) * k, dz = (Z - z) * k, C = Math.cos(a), S = Math.sin(a); return [cx + dx * C + dz * S, cy - dx * S + dz * C]; }, out = this.wide ? W : W * .5 + 12 * u; c.setTransform(1, 0, 0, 1, 0, 0);
    // a body with a pointed nose, turned the way it is going
    const mark = (X, Z, yaw, l, w, col, line = 1.4) => { const [px, py] = at(X, Z); if (Math.hypot(px - W / 2, py - H / 2) > out) return; c.save(); c.translate(px, py); c.rotate(-yaw - a); c.beginPath(); c.moveTo(0, -l * .62); c.lineTo(w / 2, -l * .28); c.lineTo(w / 2, l / 2); c.lineTo(-w / 2, l / 2); c.lineTo(-w / 2, -l * .28); c.closePath(); c.lineWidth = line * 2 * u; c.strokeStyle = DARK; c.stroke(); c.fillStyle = col; c.fill(); c.restore(); }, ring = (X, Z, t, col) => { const [px, py] = at(X, Z); c.beginPath(); c.arc(px, py, (5 + 13 * t) * u, 0, 6.283); c.globalAlpha = 1 - t; c.lineWidth = 1.8 * u; c.strokeStyle = col; c.stroke(); c.globalAlpha = 1; };
    if (this.wide) this.names(c, at, W, H, u);
    const s = this.wide ? .7 : 1, i = car.info, o = i ? this.w.at(i.s, {}) : null, way = o && f.x * o.tx + f.z * o.tz < 0 ? -1 : 1;
    if (g.traffic.on && !g.race.on && !g.room?.on) for (const v of g.traffic.v) { const e = v.k.hw > 1 ? [14, 7] : v.k.hw < .7 ? [8, 4.4] : [10.5, 6]; mark(v.p.x, v.p.z, v.yaw || 0, Math.max(e[0] * u * s, v.len * 2 * k), Math.max(e[1] * u * s, v.k.hw * 2 * k), v.dir === way ? AWAY : TOWARDS, 1.1); if (v.toot > 0) ring(v.p.x, v.p.z, 1 - v.toot, v.dir === way ? AWAY : TOWARDS); }
    const gm = g.gm.g; if (gm.visible) mark(gm.position.x, gm.position.z, Math.atan2(-f.x, -f.z), 10 * u * s, 7 * u * s, '#9fd8ff');
    if (g.horn > 0) ring(car.p.x, car.p.z, g.horn * 1.6 % 1, ME);
    { const [px, py] = at(car.p.x, car.p.z), S = 1.12 * u; c.save(); c.translate(px, py); c.rotate(Math.atan2(f.x, -f.z) - a); c.beginPath(); c.moveTo(0, -10 * S); c.lineTo(7 * S, 7.5 * S); c.lineTo(0, 3.8 * S); c.lineTo(-7 * S, 7.5 * S); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 4 * u; c.strokeStyle = DARK; c.stroke(); c.fillStyle = ME; c.fill(); c.restore(); }
    if (g.room?.on) this.friends(g, c, at, mark, ring, W, H, u, s); else if (g.race.on) for (const q of g.race.cars) { if (!q.out) mark(q.c.p.x, q.c.p.z, Math.atan2(-q.c.fwd.x, -q.c.fwd.z), 9 * u * s, 5.8 * u * s, q.css); }
    if (!this.wide) { const q = -a, R = W / 2 - 9 * u, nx = W / 2 + Math.sin(q) * R, ny = H / 2 - Math.cos(q) * R; c.fillStyle = DARK; c.beginPath(); c.arc(nx, ny, 7.5 * u, 0, 6.283); c.fill(); c.fillStyle = INK; c.font = `700 ${11 * u}px Khand,"Arial Narrow",Arial,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + .8 * u); }
  }
  // friends show wherever they are: too far for this map, they wait at its edge and point the way
  friends(g, c, at, mark, ring, W, H, u, s) {
    for (const q of g.room.cars) { if (q.hid) continue; const [x, y] = at(q.c.p.x, q.c.p.z), dx = x - W / 2, dy = y - H / 2, d = Math.hypot(dx, dy), edge = W / 2 - 13 * u; if (this.wide || d < edge) { mark(q.c.p.x, q.c.p.z, Math.atan2(-q.c.fwd.x, -q.c.fwd.z), 12 * u * s, 7.6 * u * s, q.css, 1.6); if (q.toot > 0) ring(q.c.p.x, q.c.p.z, 1 - q.toot, q.css); if (this.wide) { c.font = `600 ${13 * u}px Khand,"Arial Narrow",Arial,sans-serif`; c.textAlign = 'center'; c.lineWidth = 3.4 * u; c.strokeStyle = DARK; c.strokeText(q.n, x, y - 13 * u); c.fillStyle = q.css; c.fillText(q.n, x, y - 13 * u); } continue; }
      c.save(); c.translate(W / 2 + dx / d * edge, H / 2 + dy / d * edge); c.rotate(Math.atan2(dx, -dy)); c.beginPath(); c.moveTo(0, -8 * u); c.lineTo(6 * u, 5 * u); c.lineTo(-6 * u, 5 * u); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 3.4 * u; c.strokeStyle = DARK; c.stroke(); c.fillStyle = q.css; c.fill(); c.restore(); }
  }
  // the places along the road, each name where there is room for it; where there is none the dot has to do
  names(c, at, W, H, u) {
    const font = v => `600 ${v * u}px Khand,"Arial Narrow",Arial,sans-serif`, top = H - 25 * u, put = this.places.map(p => { const [x, y] = at(p.x, p.z); return [x - 5 * u, y - 5 * u, x + 5 * u, y + 5 * u]; }); c.textBaseline = 'middle'; c.textAlign = 'left'; c.lineJoin = 'round'; c.font = font(14);
    for (const p of this.places) { const [x, y] = at(p.x, p.z), w = c.measureText(p.n).width, R = x + 9 * u, L = x - 9 * u - w, side = x > W / 2 ? [L, R] : [R, L]; c.fillStyle = INK; c.strokeStyle = DARK; c.lineWidth = 2.4 * u; c.beginPath(); c.arc(x, y, 3.6 * u, 0, 6.283); c.stroke(); c.fill(); let spot = null;
      for (const dy of [0, 9, -9, 17, -17]) { for (const X of side) { const b = [X - 2 * u, y + (dy - 7) * u, X + w + 2 * u, y + (dy + 7) * u]; if (b[0] < 3 * u || b[2] > W - 3 * u || b[1] < 2 * u || b[3] > top || put.some(q => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1])) continue; spot = b; break; } if (spot) break; }
      if (!spot) continue; put.push(spot); const X = spot[0] + 2 * u, Y = spot[1] + 8 * u; c.lineWidth = 3.4 * u; c.strokeText(p.n, X, Y); c.fillText(p.n, X, Y); }
    const y = H - 12 * u, K = this.pals ? [[ME, 'You']] : [[ME, 'You'], [AWAY, 'Same way'], [TOWARDS, 'Oncoming']]; c.fillStyle = '#14130fcc'; c.fillRect(0, top, W, 25 * u); let x = 10 * u; for (const [col, t] of K) { c.fillStyle = col; c.beginPath(); c.arc(x + 4 * u, y, 4 * u, 0, 6.283); c.fill(); c.fillStyle = INK; c.fillText(t, x + 12 * u, y + u); x += c.measureText(t).width + 24 * u; }
  }
}
