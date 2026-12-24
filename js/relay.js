// The second way into a room, for devices whose networks do not let them talk to each other directly: mobile data, and most college and office Wi-Fi.
// Messages then go through a free public relay (itty.ws) over an ordinary secure web connection. Before leaving the device they are locked with a key made
// from the room code. The relay is told neither the code nor anything that is said, and keeps nothing.
const HUBS = ['wss://itty.ws/c/', 'wss://ittysockets.io/c/'], EVERYONE = 0xffffffff, SIZE = 40, utf = new TextEncoder(), text = new TextDecoder(), now = () => performance.now();
const pack = u => { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }, unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const canRelay = () => typeof WebSocket !== 'undefined' && !!globalThis.crypto?.subtle && self.__hubs !== false;

// one player at the far end. It looks like a direct connection to the rest of the game.
class Line {
  constructor(relay, to) { this.relay = relay; this.to = to; this.peer = 'far-' + to; this.label = 'talk'; this.far = true; this.open = true; this.ev = {}; }
  on(k, f) { (this.ev[k] ||= []).push(f); return this; }
  emit(k, x) { for (const f of this.ev[k] || []) f(x); }
  send(m) { this.relay.post(0, this.to, utf.encode(JSON.stringify(m))); }
  close() { this.open = false; if (this.relay.lines.get(this.to) === this) this.relay.lines.delete(this.to); }
}

export class Relay {
  // host: is this the one who opened the room? met(line): somebody new is knocking. states(bytes, from): where cars are
  constructor(code, host, { met, states, up }) {
    this.code = code; this.host = host; this.me = host ? 0 : 1 + crypto.getRandomValues(new Uint32Array(1))[0] % 0xfffffff0; this.met = met; this.states = states; this.onup = up; this.lines = new Map(); this.up = false; this.dead = false; this.hub = 0; this.fails = 0; this.out = this.in = Promise.resolve(); this.wait = []; this.sent = []; this.told = new Map();
    this.beat = setInterval(() => { if (this.up && now() - this.quiet > 20000) this.post(3, EVERYONE, new Uint8Array(0)); }, 5000); this.start();
  }
  async start() {
    try { // the key and the name of the meeting place both come from the code, slowly on purpose, so that neither gives the code away
      const base = await crypto.subtle.importKey('raw', utf.encode(this.code), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf.encode('nyima-la friends 1'), iterations: 150000 }, base, 384)); this.key = await crypto.subtle.importKey('raw', b.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']); this.place = 'nyima-la-' + Array.from(b.slice(32), x => x.toString(16).padStart(2, '0')).join('');
      this.last = await this.lock(0, this.host ? EVERYONE : 0, utf.encode('{"k":"bye"}')); } catch { this.dead = true; return; }
    this.dial();
  }
  dial() {
    if (this.dead) return; clearTimeout(this.redo); const H = self.__hubs || HUBS; let w; try { w = this.ws = new WebSocket(H[this.hub % H.length] + this.place); } catch { return this.retry(); }
    const slow = setTimeout(() => { if (!this.up && this.ws === w) { try { w.close(); } catch { } this.lost(w); } }, 8000);
    w.onopen = () => { clearTimeout(slow); if (this.ws !== w || this.dead) { w.close(); return; } this.up = true; this.fails = 0; this.quiet = now(); for (const s of this.wait.splice(0)) w.send(s); this.onup?.(); };
    w.onmessage = e => { if (this.ws !== w) return; let m; try { m = JSON.parse(e.data).message; } catch { return; } if (typeof m === 'string' && m.length < 9000) this.in = this.in.then(() => this.read(m)).catch(() => { }); };
    w.onclose = w.onerror = () => { clearTimeout(slow); this.lost(w); };
  }
  lost(w) { if (this.ws !== w) return; this.ws = null; this.up = false; this.retry(); }
  retry() { if (this.dead) return; this.hub++; this.fails++; clearTimeout(this.redo); this.redo = setTimeout(() => this.dial(), Math.min(8000, 300 * 2 ** this.fails)); }
  // back from sleep: do not sit out the pause
  wake() { if (!this.up && !this.dead && this.key) { this.fails = 0; if (!this.ws) this.dial(); } }
  async lock(kind, to, body) { const d = new Uint8Array(9 + body.length), v = new DataView(d.buffer), iv = crypto.getRandomValues(new Uint8Array(12)); d[0] = kind; v.setUint32(1, this.me); v.setUint32(5, to); d.set(body, 9); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, d)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return JSON.stringify(pack(o)); }
  // kind 0: words, 1: where cars are, 2: "I do not know you", 3: only to keep the line open. The relay takes 50 messages a second from each of us; places can be left out, words cannot
  post(kind, to, body) {
    if (this.dead) return; const t = now(); while (this.sent.length && t - this.sent[0] > 1000) this.sent.shift(); if (kind === 1 && (!this.up || this.sent.length > 28 || this.ws.bufferedAmount > 16000)) return; this.sent.push(t); this.quiet = t;
    this.out = this.out.then(() => this.key && this.lock(kind, to, body)).then(s => { if (!s || this.dead) return; if (this.up && this.ws?.readyState === 1) this.ws.send(s); else if (kind === 0 && this.wait.length < 40) this.wait.push(s); }).catch(() => { });
  }
  async read(m) {
    const u = unpack(m); if (u.length < 37) return; const d = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, this.key, u.subarray(12))), v = new DataView(d.buffer), kind = d[0], from = v.getUint32(1), to = v.getUint32(5), body = d.subarray(9); if (this.dead || from === this.me || to !== this.me && to !== EVERYONE) return;
    if (kind === 1) { const l = this.lines.get(from); if (this.host && !l) return this.stranger(from); for (let i = 0; i + SIZE <= body.length && i < SIZE * 8; i += SIZE) this.states(body.slice(i, i + SIZE).buffer, l); return; }
    if (kind === 2) { this.lines.get(from)?.emit('close'); return; } if (kind !== 0) return;
    const x = JSON.parse(text.decode(body)); let l = this.lines.get(from); if (!l) { if (!this.host || from === 0) return; if (x?.k !== 'hi') return this.stranger(from); if (this.lines.size > 12) return; l = new Line(this, from); this.lines.set(from, l); this.met(l); } l.emit('data', x);
  }
  // somebody who thinks they are in, but was let go: tell them, and they knock again
  stranger(id) { const t = now(); if (t - (this.told.get(id) ?? -1e9) < 3000) return; if (this.told.size > 50) this.told.clear(); this.told.set(id, t); this.post(2, id, new Uint8Array(0)); }
  // the line to the host, for those who come in
  line() { const l = new Line(this, 0); this.lines.set(0, l); return l; }
  place_(list) { if (!list.length) return; const b = new Uint8Array(SIZE * list.length); list.forEach((x, i) => b.set(new Uint8Array(x), i * SIZE)); this.post(1, EVERYONE, b); }
  // the page is closing: there is no time left to lock a message, so the goodbye was made beforehand
  bye() { if (this.up && this.last) try { this.ws.send(this.last); } catch { } }
  stop() { if (this.dead) return; this.dead = true; this.up = false; clearInterval(this.beat); clearTimeout(this.redo); const w = this.ws; this.ws = null; try { w?.close(); } catch { } }
}
