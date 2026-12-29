// Loading. The menu comes first, then what the road cannot do without, then the finest ground pictures and the traffic.
import * as THREE from '../../vendor/three-276d0543.js';
import { MAP } from './maps.js';
import { FILES } from './files.js';
import { JOBS } from './unpack.js';

// Everything lives in pack/. js/files.js lists each file's size and a short fingerprint. A file that has been read once is kept in the
// browser under that fingerprint, so it is only downloaded again when it has changed.
const size = n => FILES[n]?.[0] || .3, D = MAP.dir, F = !!MAP.forest;
export const FIRST = [D + 'terrain.png', D + 'road.json', D + 'ground.png', D + 'start-colours.jpg', D + 'start-bumps.jpg', D + 'mountains.png', D + 'farground.png'], THEN = ['props.json', 'driver.json', D + 'plants.webp', ...F ? ['forest/trees.webp', 'forest/timber.json'] : ['leaf.webp']], LATER = [F ? 'forest/soil.jpg' : 'dry.jpg', 'colours.jpg', F ? 'forest/soil-bumps.jpg' : 'dry-bumps.jpg', 'ground-bumps.jpg', 'traffic.json'];
export const net = { need: 1, got: {}, list: [], sent: 0, log: {}, on: () => {} };
const sum = () => { let g = 0; for (const n of net.list) g += Math.min(size(n), net.got[n] || 0); return g; }, bump = (n, v) => { net.got[n] = v; net.done = sum(); net.on(net.done, net.need); for (const w of gates) if (net.done >= w.at) { gates.delete(w); w.go(); } };
const gates = new Set(), past = f => new Promise(go => { const at = net.need * f; if ((net.done || 0) >= at) go(); else gates.add({ at, go }); }); // wait until this share of the first part is in

let shelf; const store = () => shelf ||= (async () => { try { return await caches.open('nyima-la'); } catch { return null; } })(), key = n => new URL('pack/' + n + '?' + (FILES[n]?.[1] || 0), document.baseURI).href;
const keep = async (n, b) => { try { const s = await store(); if (s) await s.put(key(n), new Response(b)); } catch { } };
export async function tidy() { try { const s = await store(); if (!s) return; const ok = new Set(Object.keys(FILES).map(key)); for (const r of await s.keys()) if (!ok.has(r.url)) s.delete(r); } catch { } }
export const saved = async n => { try { return !!await (await store())?.match(key(n)); } catch { return false; } };

// a broken download can sit in the browser's cache and fail every time after: whatever does not read properly is fetched again, past the cache
const stale = new Set(), fresh = new Map();
// The address on Vercel has a monthly limit, the one on Cloudflare has none and holds the same files: there the large files come from Cloudflare.
// Where it does not answer, or not in time, the rest comes from the address the page itself is on.
let larder = /(^|\.)vercel\.app$/.test(location.hostname) ? 'https://nyima-la.pages.dev/' : '';
async function ask(path, o) {
  if (!larder) return fetch(path, o); const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
  try { const r = await fetch(larder + path, { ...o, signal: c.signal }); if (!r.ok) throw new Error(r.status); return r; } catch { larder = ''; return fetch(path, o); } finally { clearTimeout(t); }
}
async function grab(name, low, again = true) {
  try {
    if (!stale.has(name)) { try { const hit = await (await store())?.match(key(name)); if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); bump(name, size(name)); return b; } } catch { } }
    const o = stale.has(name) || !again ? { cache: 'reload' } : {}; if (low) o.priority = 'low'; if (!again) larder = ''; const res = await ask('pack/' + name + (self.__stamp ? '?' + (FILES[name]?.[1] || 0) : ''), o); if (!res.ok) throw new Error(name + ' ' + res.status);
    let out; if (!res.body) out = new Uint8Array(await res.arrayBuffer()); else { const rd = res.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; bump(name, Math.min(size(name) * .999, n / 1e6)); } out = new Uint8Array(n); let k = 0; for (const p of parts) { out.set(p, k); k += p.length; } }
    const odd = self.__stamp && FILES[name] && Math.abs(out.length / 1e6 - size(name)) > .0006; if (odd && again) throw new Error(name + ' is not the right one'); // an old copy, from the minute in which a release spreads
    net.sent += out.length / 1e6; bump(name, size(name)); if (!odd) fresh.set(name, 1); return out;
  } catch (e) { if (!again) throw e; await new Promise(r => setTimeout(r, 900)); return grab(name, low, false); }
}
async function read(name, use, low) {
  for (let i = 0; ; i++) { try { const t = performance.now(), b = await grab(name, low), u = performance.now(), copy = fresh.delete(name) ? b.slice() : null, r = await use(b); net.log[name] = [t, u, performance.now()].map(Math.round); if (copy) keep(name, copy); return r; } catch (e) { if (i) throw new Error(name + ': ' + (e?.message || e)); console.warn('reading ' + name + ' again: ' + (e?.message || e)); stale.add(name); } }
}

// Unpacking happens in workers; if they cannot start, or one dies, the same code runs here
let crew = null; const here = (job, b, arg) => new Promise(r => setTimeout(r)).then(() => JOBS[job](b, arg));
function hire() {
  if (crew) return crew; crew = { free: [], wait: [], all: 0, ok: null }; const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)); let first; crew.ok = new Promise(r => first = r); setTimeout(() => first(crew.all > 0), 4000);
  for (let i = 0; i < n; i++) try { const w = new Worker(import.meta.resolve?.('./unpack.js') || new URL('./unpack.js', import.meta.url), { type: 'module' }); w.jobs = new Map(); w.onerror = e => { e.preventDefault?.(); w.dead = true; const k = crew.free.indexOf(w); if (k >= 0) { crew.free.splice(k, 1); crew.all--; } for (const j of w.jobs.values()) j.no(new Error('worker')); w.jobs.clear(); if (!crew.all) { first(false); crew.wait.splice(0).forEach(f => f(null)); } }; w.onmessage = ({ data }) => { if (data === 'up') { crew.all++; first(true); return give(w); } const [id, out, err] = data, j = w.jobs.get(id); if (!j) return; w.jobs.delete(id); give(w); err ? j.no(new Error(err)) : j.yes(out); }; } catch { }
  return crew;
}
const give = w => { const f = crew.wait.shift(); if (f) f(w); else crew.free.push(w); }; let ticket = 0;
async function open(job, b, arg) {
  const c = hire(); if (!await c.ok || !c.all) return here(job, b, arg); const w = c.free.pop() || await new Promise(r => c.wait.push(r)); if (!w) return here(job, b, arg); const id = ++ticket, own = b.byteLength === b.buffer.byteLength ? b : b.slice(), spare = own.slice();
  try { return await new Promise((yes, no) => { w.jobs.set(id, { yes, no }); w.postMessage([id, job, own, arg], [own.buffer]); }); } catch (e) { if (e.message !== 'worker') throw e; return here(job, spare, arg); }
}
export const rest = () => { setTimeout(() => { if (crew) { for (const w of crew.free.splice(1)) { w.terminate(); crew.all--; } } }, 3000); }; // one is enough after the start

const wrap = l => l.map(o => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(o.P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(o.N, 3)); if (o.K) G.setAttribute('color', new THREE.BufferAttribute(o.K, 3)); if (o.O) G.setAttribute('aO', new THREE.BufferAttribute(o.O, 1)); if (o.U) G.setAttribute('uv', new THREE.BufferAttribute(o.U, 2, true)); G.setIndex(new THREE.BufferAttribute(o.I, 1)); return { name: o.n, geometry: G, material: { name: o.m, color: new THREE.Color(...o.c), roughness: o.r, metalness: o.k } }; });
const models = new Map(); // asked for once, however many want it
export function model(n, low) { let p = models.get(n); if (!p) { p = read(n, b => open('shapes', b, /^(car|kiang|bharal|race)/.test(n)), low).then(wrap); models.set(n, p); p.catch(() => models.delete(n)); } return p; }
const bitmap = (b, name) => createImageBitmap(new Blob([b], { type: name.endsWith('jpg') ? 'image/jpeg' : 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), img = (n, low) => read(n, b => bitmap(b, n), low);
const cut = im => { const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; };

// The ground: six layers of colour and six of bumps. Rock, scree, asphalt and snow are shared, each road brings its own two kinds of soil, which
// go in the middle. A small set comes first and fills every level but the sharpest. The full pictures then go in one layer at a time and the
// sharpest levels are let in slowly, so the ground gains detail without a visible change.
export class Ground {
  constructor(r, size, aniso) { this.r = r; this.gl = r.getContext(); this.size = size; this.lv = Math.log2(size) + 1; this.small = size <= 512; this.colour = this.make(true, aniso); this.bumps = this.make(false, aniso); }
  // three.js remembers how pictures are to be uploaded: change that only through it, or its next upload (the dials) comes out upside down
  bind(t) { const { r, gl } = this; r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D_ARRAY, t); r.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); r.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); r.state.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); r.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
  make(srgb, aniso) {
    const { r, gl, size } = this, T = gl.TEXTURE_2D_ARRAY, t = new THREE.DataArrayTexture(null, size, size, 6), raw = gl.createTexture(), ex = gl.getExtension('EXT_texture_filter_anisotropic'); t.raw = raw; this.bind(raw); gl.texStorage3D(T, this.lv, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, 6);
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (ex) gl.texParameterf(T, ex.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(ex.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    const p = r.properties.get(t); p.__webglInit = true; p.__webglTexture = raw; p.__version = t.version; return t;
  }
  put(t, level, layer, im) { const gl = this.gl; this.bind(t.raw); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, layer, im.width, im.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); }
  mips(t, base) { const gl = this.gl, T = gl.TEXTURE_2D_ARRAY; this.bind(t.raw); gl.texParameteri(T, gl.TEXTURE_BASE_LEVEL, base); gl.generateMipmap(T); }
  floor(t, l) { const gl = this.gl; this.bind(t.raw); gl.texParameterf(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_LOD, l); }
  static async slice(im, i, s) { const h = im.width; return createImageBitmap(im, 0, i * h, h, h, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...h !== s && { resizeWidth: s, resizeHeight: s, resizeQuality: 'high' } }); }
  async start(c, b) { for (const [t, im] of [[this.colour, c], [this.bumps, b]]) { const s = im.width, base = t.base = Math.log2(this.size / s); for (let i = 0; i < 6; i++) { const q = await Ground.slice(im, i, s); this.put(t, base, i, q); q.close(); } this.mips(t, base); im.close(); } }
  // the full pictures, a layer per frame; when somebody is watching, the sharpest level fades in
  async finish(get, frame, seen) {
    for (const [t, own, shared] of [[this.colour, LATER[0], LATER[1]], [this.bumps, LATER[2], LATER[3]]]) {
      const [a, b] = await Promise.all([get(own), get(shared)]); for (const [im, from, to] of [[b, 0, 0], [b, 1, 1], [a, 0, 2], [a, 1, 3], [b, 2, 4], [b, 3, 5]]) { const q = await Ground.slice(im, from, this.size); await frame(); this.put(t, 0, to, q); q.close(); } a.close(); b.close();
      await frame(); const slow = seen() && t.base; if (slow) this.floor(t, slow); this.mips(t, 0); if (slow) for (let k = slow; k > 0;) { k -= Math.min(.1, await frame()) / 1.5; this.floor(t, Math.max(0, k)); } this.floor(t, -1000);
    } this.full = true;
  }
}

export function heightTex(d, w, mips = []) { const t = new THREE.DataTexture(d, w, w, THREE.RedIntegerFormat, THREE.UnsignedShortType), m = [{ data: d, width: w, height: w }, ...mips.map((data, i) => ({ data, width: w >> i + 1, height: w >> i + 1 }))]; t.internalFormat = 'R16UI'; t.magFilter = THREE.NearestFilter; t.minFilter = mips.length ? THREE.NearestMipmapNearestFilter : THREE.NearestFilter; t.generateMipmaps = false; if (mips.length) t.mipmaps = m; t.unpackAlignment = 2; t.needsUpdate = true; return { t, mips: m }; }
export function rgbTex(p) { const t = new THREE.DataTexture(p.t, p.w, p.w); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }

// Shaders take several seconds to prepare the first time. Their text is in pack/shaders.json, so that work starts at once, beside the downloads,
// and is waiting in the browser's own store when the game asks for the same ones. If the text is out of date nothing breaks: it only takes longer.
// Only browsers known to keep finished shaders do this; elsewhere the work would be done twice.
// Turning shader text into something the graphics chip can run takes seconds the first time a device sees it. So the work starts while the road is
// still coming in, with texts that were collected beforehand. A few are asked for at a time, each in two steps, and never waited for: handing over
// everything at once kept the browser itself waiting. The texts must match what three.js asks for later to the letter, and so must the fixed place of
// "position", or the browser takes them for something new and starts over.
const quick = /Chrom(e|ium)\//.test(navigator.userAgent); let list = null; export const texts = () => quick ? list ||= read(D + 'shaders.json', b => open('text', b)).catch(e => (console.warn(e), null)) : null;
export function shaders(r, id) {
  const gl = r.getContext(), ex = quick && gl.getExtension('KHR_parallel_shader_compile'); if (!ex) return null; const l = [], C = ex.COMPLETION_STATUS_KHR, nap = ms => new Promise(q => setTimeout(q, ms)); let first = Infinity, over = false;
  (async () => {
    const j = await texts(); if (!j) return; const src = i => j.s[i].map(([a, n]) => j.l.slice(a, a + n).join('\n')).join('\n'), T = j.t[id] || { l: [], n: 0 }; first = T.n; const cores = navigator.hardwareConcurrency || 4; let open = false; Promise.allSettled([land.near, land.mask, land.far]).then(() => { open = true; }); // opening the land needs the processor as well: leave it some room
    for (let k = 0, busy; !over && (k < T.l.length || l.some(e => e.s < 2));) {
      busy = 0; for (const e of l) { if (e.s === 0 && e.h.every(h => gl.getShaderParameter(h, C))) { gl.bindAttribLocation(e.p, 0, 'position'); gl.linkProgram(e.p); e.s = 1; } else if (e.s === 1 && gl.getProgramParameter(e.p, C)) e.s = 2; if (e.s < 2) busy++; }
      for (const most = open ? Math.max(4, Math.min(10, cores)) : Math.max(3, Math.min(8, cores - 3)); k < T.l.length && busy < most; busy++) { const p = gl.createProgram(), h = T.l[k++].map((i, n) => { const h = gl.createShader(n ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(h, src(i)); gl.compileShader(h); gl.attachShader(p, h); return h; }); l.push({ p, h, s: 0 }); } await nap(8);
    } })().catch(e => { console.warn(e); }).finally(() => { over = true; });
  // the first ones are needed to start; the others belong to things that come later
  const till = async (n, ms) => { const t = performance.now(); while (!over && performance.now() - t < ms && !(l.length >= n() && l.slice(0, n()).every(e => e.s === 2))) await nap(12); };
  return { ready: ms => till(() => first, ms), rest: ms => till(() => Infinity, ms), drop() { over = true; for (const e of l) { e.h.forEach(h => gl.deleteShader(h)); gl.deleteProgram(e.p); } l.length = 0; } };
}

// the land takes longest to open, so it starts the moment this file runs
const land = { near: read(FIRST[0], b => open('heights', b, 5)), mask: read(FIRST[2], b => open('masks', b)), road: read(FIRST[1], b => JOBS.road(b)), far: read(FIRST[5], b => open('heights', b, 1)), fmask: read(FIRST[6], b => open('masks', b)) }; for (const k in land) land[k].catch(() => {});
// what the road cannot do without. Two waves, so that the land is being built while the rest is still on its way
export function loadAll(r, q, carFile) {
  if (q.thin) THEN[1] = 'driver-lite.json'; net.list = [...FIRST, ...THEN, carFile]; net.need = net.list.reduce((a, n) => a + size(n), 0); hire();
  const A = { leaf: null }, set = async (k, p) => { A[k] = await p; }; A.ground = new Ground(r, q.tex, q.aniso);
  A.first = Promise.all([set('near', land.near), set('road', land.road), set('mask', land.mask), Promise.all([img(FIRST[3]), img(FIRST[4])]).then(([c, b]) => A.ground.start(c, b)), set('far', land.far), set('fmask', land.fmask)]);
  const near = past(FIRST.reduce((a, n) => a + size(n), 0) / net.need * .9), then = f => near.then(f);
  A.second = Promise.all([set('props', then(() => model(THEN[0]))), then(() => model(THEN[1])).then(l => A.driver = l[0].geometry), then(() => img(THEN[2])).then(im => A.grass = cut(im)), then(() => model(carFile)).then(l => { A.car = l; A.carFile = carFile; }), ...F ? [then(() => img(THEN[3])).then(im => A.trees = cut(im)), set('timber', then(() => model(THEN[4]))), import('./forest.js').catch(() => import('./forest.js?again')).then(m => A.Woods = m.Woods)] : [then(() => img(THEN[3])).then(im => A.leaf = cut(im))]]);
  A.first.catch(() => {}); A.second.catch(() => {}); return A;
}
// fetched because somebody seems about to want it
export const ahead = { models: l => past(1).then(() => l.forEach(n => model(n, true).catch(() => {}))), road: () => past(1).then(async () => { if (ahead.on || !await store()) return; ahead.on = 1; const o = F ? '' : 'forest/'; for (const n of ['terrain.png', 'road.json', 'ground.png', 'start-colours.jpg', 'start-bumps.jpg', 'mountains.png', 'farground.png', 'plants.webp', 'shaders.json'].map(n => o + n).concat(o ? ['forest/trees.webp', 'forest/timber.json'] : ['leaf.webp'])) try { if (!await saved(n)) { const b = await grab(n, true); if (fresh.delete(n)) await keep(n, b); } } catch { } }) };
export const later = (A, frame, seen) => past(.97).then(async () => { const pic = n => img(n, true), t = model(LATER[4], true); t.catch(() => {}); return { traffic: t, ground: () => A.ground.small ? null : A.ground.finish(pic, frame, seen) }; });
