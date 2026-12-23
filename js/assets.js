// Loading: 16-bit terrain, texture arrays, models.
import * as THREE from 'three';
import { MAP } from './maps.js';

// Everything lives in pack/. The pictures are kept at close to their original quality: see the note at the top of each reader below.
const SIZES = { car: .48, 'terrain.png': 2.87, 'mountains.png': 1.30, 'ground.png': 1.14, 'farground.png': 0.62, 'ground-bumps.jpg': 2.88, 'colours.jpg': 1.17, 'dry.jpg': 1.47, 'dry-bumps.jpg': 1.88, 'props.json': 0.63, 'traffic.json': 1.85, 'road.json': 0.11, 'leaf.webp': 0.27, 'plants.webp': 0.72, 'forest/terrain.png': 2.40, 'forest/mountains.png': 1.23, 'forest/ground.png': 1.04, 'forest/farground.png': 0.61, 'forest/road.json': 0.14, 'forest/plants.webp': 0.60, 'forest/trees.webp': 0.73, 'forest/timber.json': 0.13, 'forest/soil.jpg': 1.47, 'forest/soil-bumps.jpg': 1.98 };
let need = 12; const got = {};
export let onProgress = () => {}; export const setProgress = f => onProgress = f;
const bump = (n, v) => { if (!SIZES[n]) return; got[n] = v; onProgress(Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / need)); };
const pause = () => new Promise(r => setTimeout(r));

// a broken download can sit in the browser's cache and fail every time after: whatever does not read properly is fetched again, past the cache
const stale = new Set(), sure = async (name, read) => { try { return await read(); } catch (e) { console.warn('reading ' + name + ' again: ' + (e?.message || e)); stale.add(name); try { return await read(); } catch (f) { throw new Error(name + ': ' + (f?.message || f)); } } };
async function grab(name, as = name, again = true) {
  try {
    const early = self.__early?.[name]; if (early) delete self.__early[name]; const res = await (early || fetch('pack/' + name, again && !stale.has(name) ? {} : { cache: 'reload' })); if (!res.ok) throw new Error(name + ' ' + res.status);
    if (!res.body) { const b = await res.arrayBuffer(); bump(as, SIZES[as]); return new Uint8Array(b); }
    const rd = res.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; bump(as, Math.min(SIZES[as], n / 1e6)); }
    bump(as, SIZES[as]); const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  } catch (e) { if (!again) throw e; await new Promise(r => setTimeout(r, 900)); return grab(name, as, false); }
}
const inflate = async (parts, kind) => new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream(kind))).arrayBuffer());
const text = async (n, as) => JSON.parse(new TextDecoder().decode(await grab(n, as)));
const b64 = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return b; };

// Land. Each grid is stored coarse to fine: every new point is guessed from its neighbours with a smooth curve and only
// the correction is kept: exact beside the road and within 15 cm on the hillsides. The corrections sit in a plain grey PNG, read
// directly because a canvas may alter pixels.
async function land(name) {
  const buf = await grab(name), dv = new DataView(buf.buffer), id = []; let p = 8, w, h;
  while (p < buf.length) { const l = dv.getUint32(p), t = dv.getUint32(p + 4); if (t === 0x49484452) { w = dv.getUint32(p + 8); h = dv.getUint32(p + 12); } else if (t === 0x49444154) id.push(buf.subarray(p + 8, p + 8 + l)); p += l + 12; }
  const raw = await inflate(id, 'deflate'), b = new Uint8Array(w * h); for (let y = 0; y < h; y++) b.set(raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)), y * w);
  const out = [], q = new DataView(b.buffer); for (let o = 0; o + 4 < b.length;) { const l = q.getUint32(o, true); if (!l) break; await pause(); out.push(await grid(b.slice(o + 4, o + 4 + l))); o += 4 + l; } return out;
}
export async function grid(b) {
  const D = new DataView(b.buffer, b.byteOffset, b.length), n = D.getUint32(0, true), L = D.getUint32(4, true), cb = D.getUint32(8, true), ns = D.getUint32(12, true), ne = D.getUint32(16, true), steps = []; let o = 20; for (let i = 0; i < ns; i++, o += 4) steps.push(D.getUint32(o, true));
  const R = new Uint16Array(n * n), s0 = 1 << L; for (let y = 0; y < n; y += s0) for (let x = 0; x < n; x += s0, o += 2) R[y * n + x] = D.getUint16(o, true); const cls = b.subarray(o, o += cb * cb), sh = Math.log2(n / cb); let e = b.length - ne * 2, k = o;
  for (let l = L - 1; l >= 0; l--) { const s = 1 << l, d = 2 * s, m = n / d, top = (m - 1) * d, st = steps.map(v => Math.max(1, v * (l === 0 ? 4 : l === 1 ? 3 : 2) >> 2)), T = m % 32 ? m : 32, od = [[], [], [], []]; for (let i = 0; i < m; i++) { const c = i * d + s;[-3, -1, 1, 3].forEach((f, j) => od[j].push(Math.max(0, Math.min(top, c + f * s)))); } const [A, B, C, E] = od.map(a => Int32Array.from(a));
    for (let kind = 0; kind < 3; kind++) { const oy = kind ? s : 0, ox = kind === 1 ? 0 : s;
      for (let ty = 0; ty < m; ty += T) for (let tx = 0; tx < m; tx += T) for (let y = ty; y < ty + T; y++) { const Y = y * d + oy, r = Y * n, cr = (Y >> sh) * cb, ya = A[y] * n, yb = B[y] * n, yc = C[y] * n, ye = E[y] * n;
        for (let x = tx; x < tx + T; x++) { const X = x * d + ox; let v = b[k++], g; if (v === 255) { v = D.getUint16(e, true); e += 2; }
          if (kind === 0) g = (9 * (R[r + B[x]] + R[r + C[x]]) - R[r + A[x]] - R[r + E[x]] + 8) >> 4; else { const f = (9 * (R[yb + X] + R[yc + X]) - R[ya + X] - R[ye + X] + 8) >> 4; g = kind === 1 ? f : (((9 * (R[r + B[x]] + R[r + C[x]]) - R[r + A[x]] - R[r + E[x]] + 8) >> 4) + f + 1) >> 1; }
          if (v) g += (v & 1 ? -(v + 1 >> 1) : v >> 1) * st[cls[cr + (X >> sh)]]; R[r + X] = g < 0 ? 0 : g; } }
      if (l < 2) await pause(); } }
  return { w: n, h: n, d: R };
}
const layers = (g, fill) => { const n = g[0].d.length, d = new Uint8Array(n * 3); for (let c = 0; c < 3; c++) { const s = g[c]?.d; for (let i = 0, o = c; i < n; i++, o += 3) d[o] = s ? Math.min(255, s[i]) : fill; } return { w: g[0].w, h: g[0].h, d }; };
async function road() { const j = await text(MAP.dir + 'road.json'), b = await inflate([b64(j.d)], 'deflate-raw'), n = j.n; let o = 0; for (const k in j.q) { const a = new Array(n), m = j.q[k], two = k === 'x' || k === 'y' || k === 'z'; let p = 0, pp = 0; for (let i = 0; i < n; i++) { const z = b[o + i] | b[o + n + i] << 8 | b[o + 2 * n + i] << 16 | b[o + 3 * n + i] << 24, d = z & 1 ? -(z + 1 >>> 1) : z >>> 1, v = p + d + (two ? pp : 0); pp = v - p; p = v; a[i] = v / m; } j[k] = a; o += 4 * n; } return j; }
const img = async name => { const b = new Blob([await grab(name)], { type: name.endsWith('jpg') ? 'image/jpeg' : 'image/webp' }); return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
// rock, scree, asphalt and snow are shared; each road brings its own two kinds of soil, which go in the middle
function arrayTex(im, srgb, size, aniso, soil) {
  const n = 6, c = document.createElement('canvas'); c.width = size; c.height = size * n; const x = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }), h = im.width; x.imageSmoothingQuality = 'high';
  for (const [src, from, to] of [[im, 0, 0], [im, 1, 1], [soil, 0, 2], [soil, 1, 3], [im, 2, 4], [im, 3, 5]]) x.drawImage(src, 0, from * h, h, h, 0, to * size, size, size);
  const t = new THREE.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, size, size * n).data.buffer), size, size, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
export function heightTex(d, w, levels) {
  const mk = (data, s) => ({ data, width: s, height: s }), mips = [mk(d, w)]; let a = d, s = w;
  for (let l = 1; l < levels; l++) { const n = s / 2, b = new Uint16Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = 2 * y * s + 2 * x; b[y * n + x] = (a[i] + a[i + 1] + a[i + s] + a[i + s + 1] + 2) >> 2; } mips.push(mk(b, n)); a = b; s = n; }
  const t = new THREE.DataTexture(d, w, w, THREE.RedIntegerFormat, THREE.UnsignedShortType); t.internalFormat = 'R16UI'; t.magFilter = THREE.NearestFilter; t.minFilter = levels > 1 ? THREE.NearestMipmapNearestFilter : THREE.NearestFilter; t.generateMipmaps = false; if (levels > 1) t.mipmaps = mips; t.unpackAlignment = 2; t.needsUpdate = true; return { t, mips };
}
export function rgbTex(p) { const n = p.w * p.h, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { d[4 * i] = p.d[3 * i]; d[4 * i + 1] = p.d[3 * i + 1]; d[4 * i + 2] = p.d[3 * i + 2]; d[4 * i + 3] = 255; } const t = new THREE.DataTexture(d, p.w, p.h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
// Models. Each point is stored once; a corner is a point plus a normal and a shade. Flat faces keep no normal: it is worked
// out from the face. Triangles mostly say "share that recent edge, add this corner".
export async function model(n, as) { const j = await text(n, as); return unpack(j, await inflate([b64(j.d)], 'deflate-raw'), !!as); }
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
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); if (K) G.setAttribute('color', new THREE.BufferAttribute(K, 3)); if (O) G.setAttribute('aO', new THREE.BufferAttribute(O, 1)); if (U) G.setAttribute('uv', new THREE.BufferAttribute(U, 2, true)); G.setIndex(new THREE.BufferAttribute(I, 1)); return { name: o.n, geometry: G, material: { name: o.m, color: new THREE.Color(...o.c), roughness: o.r, metalness: o.k } };
  });
}
export async function loadAll(q, carFile) {
  const D = MAP.dir, F = MAP.forest, base = [D + 'terrain.png', D + 'mountains.png', D + 'ground.png', D + 'farground.png', 'ground-bumps.jpg', 'colours.jpg', 'props.json', 'traffic.json', 'car', D + 'road.json', D + 'plants.webp'], extra = F ? ['forest/soil.jpg', 'forest/soil-bumps.jpg', 'forest/trees.webp', 'forest/timber.json'] : ['dry.jpg', 'dry-bumps.jpg', 'leaf.webp']; need = [...base, ...extra].reduce((a, n) => a + SIZES[n], 0);
  const S = sure, one = n => S(n, async () => (await land(n))[0]), mask3 = n => S(n, () => land(n).then(g => layers(g, 255))), pic = n => S(n, () => img(n)), shapes = (n, as) => S(n, () => model(n, as)), more = Promise.all(F ? [pic(extra[0]), pic(extra[1]), pic(extra[2]), shapes(extra[3]), import('./forest.js').catch(() => import('./forest.js?again'))] : [pic(extra[0]), pic(extra[1]), pic(extra[2])]);
  const [near, far, mask, fmask, alb, nrm, props, traffic, car, rd, grass, X] = await Promise.all([one(base[0]), one(base[1]), mask3(base[2]), mask3(base[3]), pic(base[5]), pic(base[4]), shapes('props.json'), shapes('traffic.json'), shapes(carFile, 'car'), S(D + 'road.json', road), pic(base[10]), more]);
  const cut = im => { const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return { near, far, mask, fmask, tAlb: arrayTex(alb, true, q.tex, q.aniso, X[0]), tNor: arrayTex(nrm, false, q.tex, q.aniso, X[1]), props, traffic, car, road: rd, leaf: F ? null : cut(X[2]), grass: cut(grass), ...F && { trees: cut(X[2]), timber: X[3], Woods: X[4].Woods } };
}
