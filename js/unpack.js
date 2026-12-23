// Opening the packed files: land grids and models. Runs in workers so that the menu stays quick; js/assets.js uses the same code if workers are missing.
const inflate = async (parts, kind) => new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream(kind))).arrayBuffer());
const b64 = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return b; };

// Land. Each grid is stored coarse to fine: every new point is guessed from its neighbours with a smooth curve and only
// the correction is kept: exact beside the road and within 15 cm on the hillsides. The corrections sit in a plain grey PNG, read
// directly because a canvas may alter pixels.
async function land(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.length), id = []; let p = 8, w, h; if (dv.getUint32(0) !== 0x89504e47) throw new Error('not a picture');
  while (p < buf.length) { const l = dv.getUint32(p), t = dv.getUint32(p + 4); if (t === 0x49484452) { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); } else if (t === 0x49444154) id.push(buf.subarray(p + 8, p + 8 + l)); p += l + 12; }
  const raw = await inflate(id, 'deflate'), b = new Uint8Array(w * h); if (raw.length < h * (w + 1)) throw new Error('cut short'); for (let y = 0; y < h; y++) b.set(raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)), y * w);
  const out = [], q = new DataView(b.buffer); for (let o = 0; o + 4 < b.length;) { const l = q.getUint32(o, true); if (!l) break; out.push(grid(b.slice(o + 4, o + 4 + l))); o += 4 + l; } return out;
}
export function grid(b) {
  const D = new DataView(b.buffer, b.byteOffset, b.length), n = D.getUint32(0, true), L = D.getUint32(4, true), cb = D.getUint32(8, true), ns = D.getUint32(12, true), ne = D.getUint32(16, true), steps = []; let o = 20; for (let i = 0; i < ns; i++, o += 4) steps.push(D.getUint32(o, true));
  const R = new Uint16Array(n * n), s0 = 1 << L; for (let y = 0; y < n; y += s0) for (let x = 0; x < n; x += s0, o += 2) R[y * n + x] = D.getUint16(o, true); const cls = b.subarray(o, o += cb * cb), sh = Math.log2(n / cb); let e = b.length - ne * 2, k = o;
  for (let l = L - 1; l >= 0; l--) { const s = 1 << l, d = 2 * s, m = n / d, top = (m - 1) * d, st = steps.map(v => Math.max(1, v * (l === 0 ? 4 : l === 1 ? 3 : 2) >> 2)), T = m % 32 ? m : 32, od = [[], [], [], []]; for (let i = 0; i < m; i++) { const c = i * d + s;[-3, -1, 1, 3].forEach((f, j) => od[j].push(Math.max(0, Math.min(top, c + f * s)))); } const [A, B, C, E] = od.map(a => Int32Array.from(a));
    for (let kind = 0; kind < 3; kind++) { const oy = kind ? s : 0, ox = kind === 1 ? 0 : s;
      for (let ty = 0; ty < m; ty += T) for (let tx = 0; tx < m; tx += T) for (let y = ty; y < ty + T; y++) { const Y = y * d + oy, r = Y * n, cr = (Y >> sh) * cb, ya = A[y] * n, yb = B[y] * n, yc = C[y] * n, ye = E[y] * n;
        for (let x = tx; x < tx + T; x++) { const X = x * d + ox; let v = b[k++], g; if (v === 255) { v = D.getUint16(e, true); e += 2; }
          if (kind === 0) g = (9 * (R[r + B[x]] + R[r + C[x]]) - R[r + A[x]] - R[r + E[x]] + 8) >> 4; else { const f = (9 * (R[yb + X] + R[yc + X]) - R[ya + X] - R[ye + X] + 8) >> 4; g = kind === 1 ? f : (((9 * (R[r + B[x]] + R[r + C[x]]) - R[r + A[x]] - R[r + E[x]] + 8) >> 4) + f + 1) >> 1; }
          if (v) g += (v & 1 ? -(v + 1 >> 1) : v >> 1) * st[cls[cr + (X >> sh)]]; R[r + X] = g < 0 ? 0 : g; } }
    } }
  return { w: n, h: n, d: R };
}
// smaller and smaller copies of a height grid
function halves(a, s, levels) { const mips = []; for (let l = 1; l < levels; l++) { const n = s / 2, b = new Uint16Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = 2 * y * s + 2 * x; b[y * n + x] = (a[i] + a[i + 1] + a[i + s] + a[i + s + 1] + 2) >> 2; } mips.push(b); a = b; s = n; } return mips; }
// Models. Each point is stored once; a corner is a point plus a normal and a shade. Flat faces keep no normal: it is worked
// out from the face. Triangles mostly say "share that recent edge, add this corner".
export function unpack(j, b, shade) {
  const at = []; j.s.reduce((o, l) => (at.push(o), o + l), 0); let [px, pX, pi, pI, ic, ia, ix, fl, na, nb, pa, ao, cr, cg, cb, uu, uU] = at; const zz = z => z & 1 ? -(z + 1 >> 1) : z >> 1;
  return j.o.map(o => {
    const nv = o.v, I = nv > 65535 ? new Uint32Array(o.t) : new Uint16Array(o.t), ef = new Int32Array(32), vf = new Int32Array(16); let eh = 0, vh = 0, hw = 0, last = 0;
    const edge = (a, c) => { eh = eh + 15 & 15; ef[2 * eh] = a; ef[2 * eh + 1] = c; }, vert = a => { vh = vh + 15 & 15; vf[vh] = a; }, get = c => { if (!c) { vert(hw); return hw++; } if (c < 15) return vf[vh + c - 1 & 15]; let z = 0, s = 0, q; do { q = b[ix++]; z |= (q & 127) << s; s += 7; } while (q & 128); last += zz(z); vert(last); return last; };
    for (let t = 0; t < o.t; t += 3) { const c = b[ic++], e = c >> 4; let A, B, C; if (e < 15) { const k = 2 * (eh + e & 15); A = ef[k]; B = ef[k + 1]; C = get(c & 15); edge(C, B); edge(A, C); } else { const k = (A = get(c & 15), b[ia++]); B = get(k >> 4); C = get(k & 15); edge(B, A); edge(C, B); edge(A, C); } I[t] = A; I[t + 1] = B; I[t + 2] = C; }
    const Q = new Int32Array(o.q * 3), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), O = shade ? new Float32Array(nv).fill(1) : null, K = o.h & 3 ? new Float32Array(nv * 3) : null, U = o.h & 8 ? new Uint16Array(nv * 2) : null, flat = new Uint8Array(nv), M = (1 << o.b) - 1; let up = 0, x = 0, y = 0, z = 0, n0 = 0, n1 = 0, sh = 0, r0 = 0, g0 = 0, b0 = 0, u0 = 0, u1 = 0; const PI = new Int32Array(nv);
    for (let i = 0; i < nv; i++) {
      const d = b[pi++] | b[pI++] << 8; let g; if (!d) { x += zz(b[px] | b[pX] << 8); y += zz(b[px + 1] | b[pX + 1] << 8); z += zz(b[px + 2] | b[pX + 2] << 8); px += 3; pX += 3; g = up++; Q[3 * g] = x; Q[3 * g + 1] = y; Q[3 * g + 2] = z; } else g = up - d; PI[i] = g; for (let k = 0; k < 3; k++) P[3 * i + k] = o.o[k] + Q[3 * g + k] * o.s;
      if (b[fl++]) flat[i] = 1; else { n0 += zz(b[na] | b[nb] << 8); n1 += zz(b[na + 1] | b[nb + 1] << 8); na += 2; nb += 2; let u = n0 / M * 2 - 1, v = n1 / M * 2 - 1; const w = 1 - Math.abs(u) - Math.abs(v); if (w < 0) { const t = (1 - Math.abs(v)) * (u >= 0 ? 1 : -1); v = (1 - Math.abs(u)) * (v >= 0 ? 1 : -1); u = t; } const m = Math.hypot(u, v, w); N[3 * i] = u / m; N[3 * i + 1] = v / m; N[3 * i + 2] = w / m; }
      if (o.h & 1) { const c = 3 * b[pa++]; sh = sh + zz(b[ao++]) & 255; for (let k = 0; k < 3; k++) K[3 * i + k] = (Math.round(o.l[c + k] * sh / 255) / 255) ** 2; } else if (o.h & 2) { const r = r0 + b[cr++] & 255, a = g0 - r0 + r + b[cg++] & 255, c = b0 - g0 + a + b[cb++] & 255; r0 = r; g0 = a; b0 = c; K[3 * i] = (r / 255) ** 2; K[3 * i + 1] = (a / 255) ** 2; K[3 * i + 2] = (c / 255) ** 2; }
      if (o.h & 4) { sh = sh + zz(b[ao++]) & 255; if (O) O[i] = (sh / 255) ** 2; } if (U) { u0 = u0 + zz(b[uu] | b[uU] << 8) & 65535; u1 = u1 + zz(b[uu + 1] | b[uU + 1] << 8) & 65535; uu += 2; uU += 2; U[2 * i] = u0; U[2 * i + 1] = u1; }
    }
    for (let t = 0; t < o.t; t += 3) if (flat[I[t]] === 1 || flat[I[t + 1]] === 1 || flat[I[t + 2]] === 1) { const A = 3 * PI[I[t]], B = 3 * PI[I[t + 1]], C = 3 * PI[I[t + 2]], e = Q[B] - Q[A], f = Q[B + 1] - Q[A + 1], g = Q[B + 2] - Q[A + 2], h = Q[C] - Q[A], k = Q[C + 1] - Q[A + 1], l = Q[C + 2] - Q[A + 2], X = f * l - g * k, Y = g * h - e * l, Z = e * k - f * h, m = Math.hypot(X, Y, Z) || 1; for (let c = 0; c < 3; c++) { const i = I[t + c]; if (flat[i] === 1) { flat[i] = 2; N[3 * i] = X / m; N[3 * i + 1] = Y / m; N[3 * i + 2] = Z / m; } } }
    return { n: o.n, m: o.m, c: o.c, r: o.r, k: o.k, P, N, K, O, U, I };
  });
}

export const JOBS = {
  async text(buf) { return JSON.parse(new TextDecoder().decode(await inflate([b64(JSON.parse(new TextDecoder().decode(buf)).d)], 'deflate-raw'))); },
  async heights(buf, levels) { const g = (await land(buf))[0]; return { w: g.w, d: g.d, mips: halves(g.d, g.w, levels) }; },
  async masks(buf) { const g = await land(buf), n = g[0].d.length, d = new Uint8Array(n * 3), t = new Uint8Array(n * 4).fill(255); for (let c = 0; c < 3; c++) { const s = g[c]?.d; for (let i = 0, o = c, p = c; i < n; i++, o += 3, p += 4) t[p] = d[o] = s ? Math.min(255, s[i]) : 255; } return { w: g[0].w, d, t }; },
  async shapes(buf, shade) { const j = JSON.parse(new TextDecoder().decode(buf)); return unpack(j, await inflate([b64(j.d)], 'deflate-raw'), shade); },
  async road(buf) { const j = JSON.parse(new TextDecoder().decode(buf)), b = await inflate([b64(j.d)], 'deflate-raw'), n = j.n; let o = 0; for (const k in j.q) { const a = new Array(n), m = j.q[k], two = k === 'x' || k === 'y' || k === 'z'; let p = 0, pp = 0; for (let i = 0; i < n; i++) { const z = b[o + i] | b[o + n + i] << 8 | b[o + 2 * n + i] << 16 | b[o + 3 * n + i] << 24, d = z & 1 ? -(z + 1 >>> 1) : z >>> 1, v = p + d + (two ? pp : 0); pp = v - p; p = v; a[i] = v / m; } j[k] = a; o += 4 * n; } return j; } };

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) { postMessage('up'); onmessage = async ({ data: [id, job, buf, arg] }) => { try { const out = await JOBS[job](buf, arg), own = new Set(), look = v => { if (ArrayBuffer.isView(v)) own.add(v.buffer); else if (v && typeof v === 'object') for (const k in v) look(v[k]); }; if (job !== 'road' && job !== 'text') look(out); postMessage([id, out], [...own]); } catch (e) { postMessage([id, null, String(e?.message || e)]); } }; }
