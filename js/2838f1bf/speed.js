// How much can this graphics chip carry? Names say little: the same chip is quick in one machine and slow in a thin, warm one, and new ones
// appear every month. So a small picture is drawn over and over for about a tenth of a second and timed. The result is on a scale where a
// GTX 1660 Ti laptop is 1. It is kept, and corrected by how fast the game really ran.
const KEY = 'nyima.speed';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { } };
export const RATE = 1.33; // rounds of the test (512 x 512 dots, 24 looks each) per millisecond on that laptop
export async function speed(gl, gpu) {
  const old = read(); if (old.v === 1 && old.gpu === gpu && old.score) return old; let score = 0;
  try {
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; }, p = gl.createProgram(), S = 512; gl.attachShader(p, mk(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(q,0.,1.);}'));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;uniform sampler2D t;uniform float k;out vec4 o;void main(){vec2 u=gl_FragCoord.xy*.0137+k;vec4 c=vec4(0.);for(int i=0;i<24;i++){vec4 a=texture(t,u);c+=a*a.wzyx+exp(-a);u=u*1.13+a.xy*.31+vec2(.17,.29);c=normalize(c+.01)*sqrt(abs(c.yzwx)+.1);}o=c;}')); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw 0;
    const mkT = (n, d) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }, D = new Uint8Array(256 * 256 * 4); let r = 7; for (let i = 0; i < D.length; i++) { r = Math.imul(r, 48271) >>> 0; D[i] = r >>> 9; }
    gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); const out = mkT(S, null), tex = mkT(256, D), fb = gl.createFramebuffer(), px = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
    const run = n => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, S, S); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1f(gl.getUniformLocation(p, 'k'), n * .37); const t = performance.now(); for (let i = 0; i < n; i++) gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    // chips doze when idle, so it is the best round that counts
    run(1); let n = 1, best = 0, t0 = performance.now(), k = 0; while (k < 5 && performance.now() - t0 < 260) { const t = run(n); if (t < 9 && n < 512) { n = Math.min(512, Math.ceil(n * Math.min(6, 13 / Math.max(t, .8)))); continue; } best = Math.max(best, n / t); k++; await new Promise(q => setTimeout(q)); } if (!best) best = n / Math.max(.5, run(n)); score = best / RATE;
    gl.deleteProgram(p); gl.deleteTexture(tex); gl.deleteTexture(out); gl.deleteFramebuffer(fb);
  } catch (e) { console.warn('speed test', e); }
  const o = { v: 1, gpu, score: +score.toFixed(4) }; if (score) write(o); return o;
}
// the game ran badly at a level: never choose it again by itself (for a fortnight, in case the machine was only busy)
export const tooMuch = tier => { const o = read(); if (!o.v) return; o.cap = tier; o.cv = 2; o.when = Date.now(); write(o); };
export const capOf = o => o.cap && o.cv === 2 && // earlier versions gave up a level too easily: theirs do not count
  Date.now() - (o.when || 0) < 12096e5 ? o.cap : null;
