// Driving with friends. One player opens a room and gets a code; the others type it or follow the link. A free public service (PeerJS) introduces the
// devices to each other, and from then on they talk directly, with the host passing messages on. Where their networks do not allow that, the messages go
// through a relay instead (relay.js). Nothing is stored anywhere. These files and the library are only fetched when somebody asks for a room.
import * as THREE from '../../vendor/three-276d0543.js';
import { clamp, lerp } from './common.js';
import { CARS, PAINTS, HORNS } from './car.js';
import { Race, Rival, COURSES, bump } from './race.js';
import { MAP, MAPS } from './maps.js';
import { Relay, canRelay } from './relay.js';
const V = THREE.Vector3, Q = THREE.Quaternion, VER = 1, PRE = 'nyima-la-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', RATE = 1 / 20, SIZE = 40, now = () => performance.now();
export const MAX = 6, COLOURS = ['#ff7447', '#6fc9ff', '#9be36b', '#ff8fd0', '#c7a6ff', '#ffe08a'];
export const clean = n => String(n ?? '').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12);
export const asCode = t => { t = String(t ?? '').trim(); const m = /[?&]room=([A-Za-z0-9]{5})/.exec(t); return (m ? m[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); };
const WHY = { none: 'No room has that code. Check it with your friend, and that their game is still open.', reach: 'Your friend\'s game did not answer. Ask them to reload the page and open a new room, then try the new code.', service: 'No way through to other players from this network. Check your connection, or try mobile data or a phone hotspot.', full: `That room is full. It holds ${MAX} players.`, old: 'You and your friend have different versions of the game. Both of you, reload the page and try again.', lost: 'The connection to the room was lost', bye: 'The host closed the room', roads: 'That room keeps changing its road. Ask your friend to open a new one.' };
const real = x => Number.isFinite(x) && Math.abs(x) < 1e12;
// How much one connection may say in a second. A normal game needs a tenth of it; what goes beyond is not read, and whoever floods the room is let go
const quota = (most, over) => { let t = 0, n = 0; return () => { const k = now(); if (k - t > 1000) { t = k; n = 0; } if (++n === most * 5) over?.(); return n <= most; }; };

// A friend's car: the same body the rivals use, moved by what their device says, a moment behind so that it runs smoothly between two messages.
const A = new V(), B = new V(), Qa = new Q();
class Friend extends Rival {
  constructor(room, i) { super(room.shell, 0, [i.name, i.car, i.id + 1, PAINTS[i.paint] || PAINTS['Clay red'], 1]); this.pal = true; this.room = room; this.id = i.id; this.info = i; this.css = COLOURS[i.id]; this.c.immune = true; this.c.clean = true; this.buf = []; this.off = 1e12; this.jit = .02; this.pr = 0; this.s = this.t = this.sp = 0; this.done = null; this.out = false; this.err = new V(); this.hid = true; this.away = false; this.toot = 0; this.solid = false; this.dist = 1e9; this.beep = 0; }
  hear(d) {
    const g = (o, n = 100) => d.getInt16(o) / n, f = d.getUint8(1), s = { t: d.getUint32(4) / 1000, f, p: new V(d.getFloat32(8), d.getFloat32(12), d.getFloat32(16)), q: new Q(g(20, 32767), g(22, 32767), g(24, 32767), g(26, 32767)).normalize(), v: new V(g(28), g(30), g(32)), st: d.getInt8(34) / 127, rpm: d.getUint8(35) * 25, pr: d.getFloat32(36) }; if (![s.p.x, s.p.y, s.p.z, s.pr, s.q.x, s.q.w].every(real) || s.p.length() > 2e4) return;
    const B = this.buf, l = B[B.length - 1], late = now() / 1000 - s.t; if (l && s.t <= l.t) return; if (late < this.off) this.off = late; else this.off += Math.min(.002, (late - this.off) * .004); this.jit += (Math.min(.3, late - this.off) - this.jit) * .06; if (l && (l.p.distanceTo(s.p) > 25 || s.t - l.t > 2)) { B.length = 0; this.err.set(0, 0, 0); this.solid = false; } B.push(s); if (B.length > 40) B.shift(); this.last = now();
  }
  update(dt, night, lampOf) {
    const c = this.c, B = this.buf, n = B.length; if (!n) { this.g.visible = false; return; } const at = now() / 1000 - this.off - clamp(.055 + this.jit * 2.4, .07, .34), z = B[n - 1]; let s = z, p = A, i = n - 1; while (i > 0 && B[i].t > at) i--; const a = B[i], b = B[i + 1];
    if (b && a.t <= at) { const h = b.t - a.t, u = (at - a.t) / h, u2 = u * u, u3 = u2 * u; s = a; p.copy(a.p).multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(a.v, (u3 - 2 * u2 + u) * h).addScaledVector(b.p, 3 * u2 - 2 * u3).addScaledVector(b.v, (u3 - u2) * h); c.q.slerpQuaternions(a.q, b.q, u); c.v.lerpVectors(a.v, b.v, u); c.sIn = lerp(a.st, b.st, u); c.rpm = lerp(a.rpm, b.rpm, u); this.pr = lerp(a.pr, b.pr, u); }
    else { const u = clamp(at - s.t, -.1, .35); p.copy(s.p).addScaledVector(s.v, u); c.q.copy(s.q); c.v.copy(s.v).multiplyScalar(at - s.t > .6 ? 0 : 1); c.sIn = s.st; c.rpm = s.rpm; this.pr = s.pr; }
    c.o.set(0, 0, 0); if (this.was && this.was.distanceTo(p) < 9) { const step = Bv.copy(this.was).addScaledVector(c.v, dt).sub(p); this.err.add(step.sub(this.err).multiplyScalar(step.length() > .05 ? 1 : 0)); } this.err.multiplyScalar(Math.exp(-dt * 9)); if (this.err.length() > 6) this.err.set(0, 0, 0); c.p.copy(p).add(this.err); (this.was ||= new V()).copy(c.p);
    const f = z.f, dead = !!(f & 8); this.inp.brake = f & 1 ? 1 : 0; c.throttle = c.rpm > 1500 ? .6 : .1; this.lampOn = !!(f & 2); this.blow = !!(f & 4); this.away = !!(f & 16) || now() - this.last > 2500; this.hid = !!(f & 32) || now() - this.last > 9000; if (dead && !c.dead) { c.dead = true; this.burn.value = 0; if (!this.hid) this.room.g.rivalEvent('boom', this); } else if (!dead && c.dead) { c.dead = false; this.burn.value = 0; }
    const w = this.R.w; c.info = w.near(c.p.x, c.p.z, c.hint ?? -1); c.hint = c.info.i; this.s = c.info.s; this.t = c.info.t; const fw = c.fwd, sp = this.sp = c.v.x * fw.x + c.v.y * fw.y + c.v.z * fw.z, e = G0(this.room.g); this.dist = c.p.distanceTo(e); const near = this.dist < 70 && !this.hid, st = c.sIn * lerp(.60, .072, clamp(Math.abs(sp) / 32, 0, 1)); for (const h of c.wh) { h.ang += sp * dt / c.S.r; h.steer = h.f ? -st : 0; let l = .4; if (near) { A.set(h.x, -.10, h.z).applyQuaternion(c.q).add(c.p); const g = w.ground(A.x, A.z, h.hint); h.hint = g.i; l = clamp(A.y - g.y - c.S.r, .16, c.S.rest); } h.len += (l - h.len) * Math.min(1, dt * 18); }
    this.g.visible = !this.hid && this.dist < 1300; this.R.lamp = this.lampOn ? 1 : 0; this.draw(dt, night); this.toot = Math.max(0, this.toot - dt * 1.4); if (this.blow && !this.hid) { this.beep -= dt; if (this.beep <= 0) { this.beep = .37; this.toot = 1; if (this.dist < 160 && this.room.g.mode === 'drive') this.room.g.audio.horn(clamp(1.1 - this.dist / 160, .08, .9), HORNS[this.car]); } } else this.beep = 0;
  }
  gone() { this.tag?.remove(); this.g.parent?.remove(this.g); this.g.traverse(o => { o.material?.dispose?.(); }); }
}
const Bv = new V(), G0 = g => g.cam.position;

// The same race as against the rivals, but everyone in it is a person and the clock is the host's.
class Meet extends Race {
  constructor(room) { const r = room.g.solo; super(r.w, r.scene, r.glow, r.fx); this.room = room; this.meet = true; this.gate = r.gate; this.cars = []; this.best = {}; }
  start(a_, b_, car) {
    const { c, o, at } = this.plan, C = this.course = COURSES[this.id = c], room = this.room, slot = k => ({ s: C.a - 4.5 - 7.5 * k, t: k & 1 ? 1.75 : -1.75, pr: -4.5 - 7.5 * k }); this.level = { n: 'Friends' }; this.on = true; this.at = at; this.t = (room.clock() - at) / 1000; this.len = C.len; this.a = C.a; this.put(this.gate[0], C.a); this.put(this.gate[1], (C.a + C.len) % this.L); if (C.len > this.L - 60) this.gate[0].visible = false;
    this.cars = room.cars.filter(f => o.includes(f.id)); for (const f of this.cars) { f.pr = slot(o.indexOf(f.id)).pr; f.done = null; f.out = false; f.solid = false; } const m = slot(Math.max(0, o.indexOf(room.id))); Object.assign(this.me, { pr: m.pr, s: m.s, t: m.t, sp: 0, done: null, out: false, c: car }); this.rank(); return m;
  }
  stop() { if (!this.on) return; this.on = false; for (const g of this.gate) g.visible = false; }
  think(dt, car, lamp) { const me = this.me; this.t = (this.room.clock() - this.at) / 1000; me.t = car.info.t; me.s = car.info.s; me.sp = Math.max(0, car.speed); let k = 0; if (me.sp > 14) for (const f of this.cars) { const d = ((f.s - me.s) % this.L + this.L * 1.5) % this.L - this.L / 2; if (d > 4 && d < 26 && f.sp > 12 && Math.abs(f.t - me.t) < 1.6) k = Math.max(k, clamp((26 - d) / 17, 0, 1)); } car.draft += (k - car.draft) * Math.min(1, dt * 3); }
  sub() { }
  frame(dt, car, pr) { const me = this.me; me.pr = pr; if (me.done === null && pr >= this.len) { me.done = this.t; this.room.say({ k: 'done', t: me.done }); } this.rank(); }
  finish() { const l = [this.me, ...this.cars].map(q => ({ n: q.me ? 'You' : q.n, me: q.me, car: q.me ? this.room.g.prefs.car : q.car, css: q.css, out: q.out, t: q.done, pr: q.pr })).sort((a, b) => (a.t ?? 1e9 - a.pr) - (b.t ?? 1e9 - b.pr)); return { l, pos: l.findIndex(q => q.me) + 1, t: this.me.done, newT: false, prev: null, meet: true }; }
}

export class Room {
  constructor(g) {
    this.g = g; this.state = 'out'; this.cars = []; this.who = new Map(); this.acc = 0; this.sent = 0; this.net = new Map(); this.seq = 0; this.ui = () => { }; addEventListener('pagehide', () => { if (this.on) { this.far?.bye(); this.say({ k: 'bye' }); this.back(); } }); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); }); let beat = now(); setInterval(() => { const n = now(); if (n - beat > 5000) this.wake(); beat = n; if (this.on && now() - this.sent > 900) this.send(true); if (this.on && !this.host) this.tell(this.talk, { k: 'ping', t: now() }); if (this.on) this.tidy(); }, 1000);
  }
  get on() { return this.state === 'in'; }
  get host() { return this.on && this.id === 0; }
  get link() { const u = new URL(location.href); u.hash = ''; u.search = ''; u.searchParams.set('room', this.code); u.searchParams.set('map', MAP.id); return u.href; }
  // back from another app, or from a locked screen
  wake() { const n = now(), p = this.peer; for (const q of this.net.values()) q.last = n; this.lastHost = n; if (p && !p.destroyed && p.disconnected) try { p.reconnect(); } catch { } this.far?.wake(); }
  // a car just put on the road does not shove, and is not shoved, for a moment
  fresh() { this.calm = now() + 1800; for (const f of this.cars) f.solid = false; }
  // the host's clock, in thousandths of a second
  clock() { return now() + (this.host ? 0 : this.skew || 0); }
  async lib() { return this.P ||= (self.__Peer || (await import('../../vendor/peer.min.js')).Peer); }
  // how devices find out their own address on the internet. (The library's own relays, meant for devices that cannot reach each other, were switched off at some point.)
  opts() { return self.__peerOpts || { debug: 0, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], sdpSemantics: 'unified-plan' } }; }
  // the other way in. The host always listens on it; a guest turns to it when the direct way does not open
  relay(code, host, up) { this.far?.stop(); this.far = null; if (!canRelay()) return; const R = this.far = new Relay(code, host, { up: () => this.far === R && up?.(), met: l => this.far === R && this.accept(l), states: (b, l) => { if (this.far !== R || !this.on) return; if (this.host) { const n = l && this.net.get(l.peer); if (n) this.state_(b, n.id); } else if (this.talk?.far) this.state_(b, -1); } }); }
  fail(why) { const t = WHY[why] || WHY.reach; this.shut(); this.note = t; this.ui(); return false; }
  shut() { clearTimeout(this.to); this.turn = null; const p = this.peer; this.peer = null; this.talk = this.fast = null; this.net.clear(); this.state = 'out'; this.far?.stop(); this.far = null; try { p?.destroy(); } catch { } }
  begin(name) { this.name = clean(name) || 'Driver'; try { localStorage.setItem('nyima.name', this.name); } catch { } this.note = ''; this.state = 'busy'; this.ui(); return this.turn = {}; }
  // ---------- the one who opens the room
  async open(name) {
    if (this.state !== 'out') return; const me = this.begin(name); let P = null; try { P = await this.lib(); } catch { } if (this.turn !== me) return; this.code = '';
    for (let i = 0; i < 4; i++) { // either way will do: friends come in by whichever works for them
      const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join(''); let p = null, r; r = await new Promise(q => { let bad = !P; const far = () => bad && this.far?.up && q('far'); this.relay(code, true, () => far()); if (P) { p = new P(PRE + code, this.opts()); p.on('open', () => q('ok')); p.on('error', e => { if (e.type === 'unavailable-id') return q('taken'); bad = true; if (!canRelay()) q('none'); else far(); }); } else if (!canRelay()) q('none'); setTimeout(() => { bad = true; far(); }, 5000); setTimeout(() => q('none'), 15000); });
      if (this.turn !== me) { try { p?.destroy(); } catch { } return; } if (r === 'taken') { p.destroy(); continue; } this.peer = p; if (r === 'none') return this.fail('service'); this.code = code; break; }
    if (!this.code) return this.fail('service'); this.id = 0; this.peer?.on('connection', c => this.accept(c)); this.peer?.on('disconnected', () => { const p = this.peer; setTimeout(() => { if (p && p === this.peer && !p.destroyed && p.disconnected) try { p.reconnect(); } catch { } }, 2500); }); this.entered(); return true;
  }
  accept(c) {
    if (c.label === 'fast') { c.on('open', () => { const n = this.net.get(c.peer); if (n) n.fast = c; else c.close(); }); const ok = quota(80, () => this.drop(c.peer)); c.on('data', d => { if (!ok()) return; const n = this.net.get(c.peer); if (n) this.state_(d, n.id); }); return; }
    const ok = quota(80, () => { this.drop(c.peer); try { c.close(); } catch { } });
    c.on('data', m => { if (!ok() || !m || typeof m !== 'object') return; const n = this.net.get(c.peer), into = id => this.tell(c, { k: 'in', id, all: [this.mine(), ...[...this.who.values()].filter(q => q.id !== id)], time: this.g.prefs.time, wet: this.g.prefs.wet, race: this.g.race?.meet && this.g.race.on ? 1 : 0 }); if (n) { n.last = now(); if (m.k === 'hi') into(n.id); else this.hear(m, n); return; } if (m.k !== 'hi') return;
      if (m.v !== VER) { this.tell(c, { k: 'no', why: 'old' }); return; } if (m.map !== MAP.id) { this.tell(c, { k: 'map', map: MAP.id }); return; } let id = 1; while (this.who.has(id) && id < MAX) id++; if (id >= MAX) { this.tell(c, { k: 'no', why: 'full' }); return; }
      const i = this.card(id, m); this.net.set(c.peer, { id, talk: c, fast: null, last: now(), far: !!c.far }); into(id); this.add(i); this.say({ k: 'new', who: i }, id); });
    c.on('close', () => this.drop(c.peer)); c.on('error', () => this.drop(c.peer));
  }
  drop(peer) { const n = this.net.get(peer); if (!n) return; this.net.delete(peer); try { n.fast?.close(); n.talk.close(); } catch { } this.remove(n.id); this.say({ k: 'left', id: n.id }); }
  tidy() { if (this.host) { for (const [p, n] of this.net) if (now() - n.last > 14000) this.drop(p); } else if (now() - (this.lastHost || now()) > 14000) this.end('lost'); }
  // ---------- those who come in
  async join(code, name, again = 0) {
    if (this.state !== 'out') return; code = asCode(code); if (code.length < 5) { this.note = 'A room code has five letters and numbers.'; this.ui(); return false; } const me = this.begin(name); let P = null; try { P = await this.lib(); } catch { } if (this.turn !== me) return; this.code = code; this.tries = again; let known = false; try { known = sessionStorage.getItem('nyima.far') === code; } catch { }
    const until = now() + (again ? 9000 : 22000), live = () => this.turn === me && this.state === 'busy'; let p = null, opened = false, knocks = 0, asked = 0, bad = !P, far = known || !P;
    // the relay is made ready at once but only used when the direct way has failed or is taking long
    const hi = c => this.tell(c, { k: 'hi', v: VER, map: MAP.id, ...this.mine() }), take = c => { const ok = quota(300); c.on('data', m => { if (ok() && this.turn === me && this.talk === c && m && typeof m === 'object') { this.lastHost = now(); this.hear(m); } }); c.on('close', () => { if (this.turn !== me || this.talk !== c) return; if (this.on) this.end('lost'); else if (live() && !c.far) turn(); }); return c; };
    const turn = () => { far = true; if (!live() || this.talk?.far || !this.far?.up) return; const old = this.talk, c = this.talk = take(this.far.line()); try { old?.close(); } catch { } const ask = () => { if (!live() || this.talk !== c) return; asked++; hi(c); setTimeout(ask, 2500); }; ask(); };
    this.relay(code, false, () => far && turn()); if (!P && !this.far) return this.miss('service');
    this.to = setTimeout(() => live() && this.miss(knocks || asked && !opened ? 'none' : opened ? 'reach' : 'service'), again ? 14000 : 34000);
    const from = now(), watch = setInterval(() => { if (!live()) return clearInterval(watch); if (bad && !opened && !this.far?.up && now() > from + 12000) return this.miss('service'); if (!knocks && (opened || !asked)) return; if (now() > until) return this.miss('none'); if (now() > from + 3500 && !this.note) { this.note = 'No answer from that room yet, still trying. Check the code, and ask your friend to open the game again.'; this.ui(); } }, 500);
    if (!P) return; p = this.peer = new P(this.opts());
    const knock = () => { if (!live() || this.talk?.far) return; const c = this.talk = take(p.connect(PRE + code, { reliable: true, serialization: 'json', label: 'talk' })); c.on('open', () => { if (live() && this.talk === c) { clearTimeout(slow); hi(c); } }); c.on('error', () => { if (live() && this.talk === c) turn(); }); c.on('iceStateChanged', x => { if (x === 'failed' && live() && this.talk === c) turn(); }); };
    const slow = setTimeout(turn, 4500); if (far) turn();
    p.on('error', e => { if (!live()) return; if (e.type === 'peer-unavailable') { knocks++; turn(); setTimeout(knock, 2200); } else { bad = true; turn(); if (!this.far) this.miss(opened ? 'reach' : 'service'); } });
    p.on('open', () => { if (!opened) { opened = true; knock(); } });
  }
  // it did not work out. After a lost connection there are a few more tries before giving up.
  miss(why) { const n = this.tries, c = this.code, m = this.name; if (n && n < 4 && why !== 'service') { this.shut(); this.note = 'Reconnecting to the room'; this.ui(); setTimeout(() => this.state === 'out' && this.code === c && this.join(c, m, n + 1), 1500); return false; } if (n) { this.g.ui.toast(WHY.lost, 4000); return this.fail(why === 'none' ? 'lost' : why); } return this.fail(why); }
  // ---------- both
  mine() { const p = this.g.prefs; return { id: this.id ?? 0, name: this.name, car: p.car, paint: p.paint }; }
  card(id, m) { return { id: clamp(id | 0, 0, MAX - 1), name: clean(m.name) || 'Driver', car: CARS[m.car] ? m.car : 'kiang', paint: PAINTS[m.paint] ? m.paint : 'Clay red' }; }
  tell(c, m) { try { if (c?.open) c.send(m); } catch { } }
  // to everyone: the host sends it round, the others send it to the host
  say(m, but) { if (!this.on) return; if (this.host) { for (const n of this.net.values()) if (n.id !== but) this.tell(n.talk, m); } else this.tell(this.talk, m); }
  entered() { clearTimeout(this.to); this.state = 'in'; this.note = ''; this.since = now(); this.lastHost = now(); this.skew = 0; this.trip = 1e9; this.ready(); this.ui(); }
  hear(m, n) { // n: who it came from, when this is the host
    const id = n?.id;
    if (this.state === 'busy') {
      if (m.k === 'no') return this.fail(m.why); if (m.k === 'map' && MAPS[m.map]) { let h = null; try { h = JSON.parse(sessionStorage.getItem('nyima.hops')); } catch { } h = h?.c === this.code && Date.now() - h.t < 60000 ? h : { c: this.code, n: 0, t: Date.now() }; if (++h.n > 3) return this.fail('roads'); try { sessionStorage.setItem('nyima.hops', JSON.stringify(h)); } catch { } try { sessionStorage.setItem('nyima.join', JSON.stringify([this.code, this.name])); if (this.talk?.far) sessionStorage.setItem('nyima.far', this.code); } catch { } const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('map', m.map); u.searchParams.set('room', this.code); this.shut(); location.href = u.href; return; }
      if (m.k === 'in') { this.id = clamp(m.id | 0, 1, MAX - 1); try { if (this.talk?.far) { sessionStorage.setItem('nyima.far', this.code); const p = this.peer; this.peer = null; setTimeout(() => { try { p?.destroy(); } catch { } }, 0); } else { sessionStorage.removeItem('nyima.far'); this.far?.stop(); this.far = null; } } catch { } this.kept ||= [this.g.prefs.time, this.g.prefs.wet]; this.entered(); this.tell(this.talk, { k: 'ping', t: now() }); this.speed(); for (const i of Array.isArray(m.all) ? m.all.slice(0, MAX) : []) if ((i.id | 0) !== this.id) this.add(this.card(i.id, i), true); this.sky(m); } return;
    }
    if (m.k === 'ping' && n && real(m.t)) this.tell(n.talk, { k: 'pong', t: m.t, h: now() }); else if (m.k === 'pong' && !n && real(m.t) && real(m.h)) { const r = now() - m.t; this.trip = Math.min(this.trip * 1.02 + .2, 1e9); if (r <= this.trip + 4) { const s = m.h + r / 2 - now(); this.skew = this.synced && this.g.race?.meet && this.g.race.on ? this.skew : r < this.trip ? s : lerp(this.skew, s, .2); this.trip = Math.min(this.trip, r); this.synced = true; } }
    else if (m.k === 's' && Array.isArray(m.b) && m.b.length === SIZE) this.state_(new Uint8Array(m.b).buffer, n ? id : -1);
    else if (m.k === 'look') { const i = this.card(n ? id : m.id, { ...m, name: this.who.get(n ? id : m.id | 0)?.name }); if (this.who.has(i.id)) { this.add(i, true); if (n) this.say({ k: 'look', ...i }, id); } }
    else if (m.k === 'done' && real(m.t)) { const w = n ? id : m.id | 0, f = this.g.race?.meet && this.g.race.cars.find(q => q.id === w); if (f && f.done === null) { f.done = clamp(m.t, 1, 7200); this.g.ui.standings?.(); if (this.g.race.on) this.g.ui.toast(`${f.n} has finished`, 2500); } if (n) this.say({ k: 'done', id, t: m.t }, id); }
    else if (m.k === 'bye') { if (n) { for (const [p, q] of this.net) if (q === n) this.drop(p); } else this.end('bye'); }
    else if (!n) { if (m.k === 'new' && m.who) { if ((m.who.id | 0) !== this.id) this.add(this.card(m.who.id, m.who)); } else if (m.k === 'left') this.remove(m.id | 0); else if (m.k === 'sky') this.sky(m); else if (m.k === 'race') this.grid(m); }
  }
  // the quick channel, for where everyone is; until it is there, or where it never comes, the other one carries it more slowly
  speed() { const p = this.peer; if (!p || this.talk?.far) return; try { const c = p.connect(PRE + this.code, { reliable: false, serialization: 'raw', label: 'fast' }); c.on('open', () => { if (this.peer === p) this.fast = c; }); c.on('data', d => { if (this.peer === p) { this.lastHost = now(); this.state_(d, -1); } }); c.on('close', () => { if (this.fast === c) this.fast = null; }); } catch { } }
  state_(b, from) { if (b instanceof Uint8Array) b = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); if (!(b instanceof ArrayBuffer) || b.byteLength !== SIZE) return; const d = new DataView(b), id = from >= 0 ? from : d.getUint8(0); if (from >= 0) { d.setUint8(0, id); let own = null; for (const n of this.net.values()) if (n.id === id) { own = n; n.last = now(); } for (const n of this.net.values()) if (n !== own && !(own?.far && n.far)) this.pass(n, b); } this.cars.find(f => f.id === id)?.hear(d); }
  pass(n, b) { if (n.far) { (this.mail ||= new Map()).set(new Uint8Array(b)[0], b); return; } try { if (n.fast?.open) n.fast.send(b); else if ((this.seq & 1) === 0) this.tell(n.talk, { k: 's', b: Array.from(new Uint8Array(b)) }); } catch { } }
  send(idle) {
    const g = this.g, c = g.car; if (!c) return; const drive = g.mode === 'drive' && !g.titleMenu, there = drive || (g.mode === 'menu' || g.mode === 'photo') && !g.titleMenu, b = new ArrayBuffer(SIZE), d = new DataView(b), r = (o, v, n) => d.setInt16(o, clamp(Math.round(v * n), -32767, 32767)); this.sent = now(); this.seq++;
    const lamp = g.lampOn === undefined ? g.lamp > 0 : g.lampOn; d.setUint8(0, this.id); d.setUint8(1, (c.brake > .05 && c.gear > 0 ? 1 : 0) | (lamp ? 2 : 0) | (g.horn > 0 && drive ? 4 : 0) | (c.dead ? 8 : 0) | (!drive || idle ? 16 : 0) | (there ? 0 : 32)); d.setUint32(4, now()); d.setFloat32(8, c.p.x); d.setFloat32(12, c.p.y); d.setFloat32(16, c.p.z); r(20, c.q.x, 32767); r(22, c.q.y, 32767); r(24, c.q.z, 32767); r(26, c.q.w, 32767); const mv = drive && !idle ? 100 : 0; r(28, c.v.x, mv); r(30, c.v.y, mv); r(32, c.v.z, mv); d.setInt8(34, clamp(Math.round(c.sIn * 127), -127, 127)); d.setUint8(35, clamp(c.rpm / 25, 0, 255)); d.setFloat32(36, g.pr || 0);
    if (this.host) { for (const n of this.net.values()) this.pass(n, b); if (this.mail?.size && (idle || (this.seq & 1) === 0)) { this.far?.place_([...this.mail.values()]); this.mail.clear(); } } else { try { if (this.talk?.far) { if (idle || (this.seq & 1) === 0) this.far?.place_([b]); } else if (this.fast?.open) this.fast.send(b); else if ((this.seq & 1) === 0) this.tell(this.talk, { k: 's', b: Array.from(new Uint8Array(b)) }); } catch { } }
  }
  // ---------- people and their cars
  add(i, quiet) { this.who.set(i.id, i); if (!quiet) this.g.ui.toast(`${i.name} is here`, 3000); this.build(i); this.ui(); }
  remove(id) { const i = this.who.get(id); if (!i) return; this.who.delete(id); const f = this.cars.find(q => q.id === id); if (f) { this.cars.splice(this.cars.indexOf(f), 1); f.out = f.done === null; f.gone(); } if (this.on) this.g.ui.toast(`${i.name} has left`, 3000); this.g.ui.standings?.(); this.ui(); }
  // the car bodies are the rivals' and arrive the first time they are needed
  ready() { return this.rd ||= (async () => { const g = this.g; while (!g.live) await new Promise(q => setTimeout(q, 200)); await g.solo.base(); this.shell = { w: g.world, scene: g.scene, glow: g.traffic.gm, parts: g.solo.parts, lamp: 0, t: 1 }; this.meet = new Meet(this); for (const i of this.who.values()) this.build(i); if (this.later) { const m = this.later; this.later = null; this.grid(m); } })().catch(e => { console.warn(e); this.rd = null; setTimeout(() => this.on && this.ready(), 4000); }); }
  build(i) { if (!this.shell || !this.who.has(i.id)) return; const w = this.built ||= new Map(), t = now(); if (t - (w.get(i.id)?.t ?? -1e9) < 700) { const q = w.get(i.id); q.to ||= setTimeout(() => { q.to = 0; const j = this.who.get(i.id); if (j) this.build(j); }, 750); return; } w.set(i.id, { t, to: 0 }); const k = this.cars.findIndex(q => q.id === i.id), old = this.cars[k]; if (old && old.car === i.car && old.info.paint === i.paint) { old.info = i; return; } const f = new Friend(this, i); if (old) { Object.assign(f, { buf: old.buf, off: old.off, jit: old.jit, last: old.last, pr: old.pr, done: old.done }); old.gone(); this.cars[k] = f; const R = this.meet.cars, j = R.indexOf(old); if (j >= 0) R[j] = f; } else this.cars.push(f); this.g.r.compileAsync?.(this.g.scene, this.g.cam).catch(() => { }); }
  look() { if (!this.on) return; const m = this.mine(); this.say(this.host ? { k: 'look', ...m } : { k: 'look', car: m.car, paint: m.paint }); this.ui(); }
  // light and weather are the host's
  sky(m) { const g = this.g; if (typeof m.wet === 'boolean' && g.prefs.wet !== m.wet) { g.prefs.wet = m.wet; if (g.live) g.applyTime(); } if (typeof m.time === 'string' && m.time !== g.prefs.time) g.setTime(m.time, true); }
  back() { if (!this.kept) return; const g = this.g, [t, w] = this.kept; this.kept = null; g.prefs.wet = w; const was = g.prefs.time; g.prefs.time = t; g.keep(); if (was !== t) { g.prefs.time = was; g.setTime(t, true); } if (g.live) g.applyTime(); }
  // where to come in: behind the host, or else behind anybody who is driving
  spot(f = this.cars.find(q => q.id === 0 && !q.hid) || this.cars.find(q => !q.hid)) { if (!f || !f.buf.length) return undefined; const L = this.g.world.c.len, o = this.g.world.at(f.s, {}), w = f.c.fwd, way = w.x * o.tx + w.z * o.tz < 0 ? -1 : 1; let s = f.s - 11 * way; for (let k = 0; k < 8 && this.cars.some(q => !q.hid && Math.abs(((q.s - s) % L + L * 1.5) % L - L / 2) < 6); k++) s -= 7 * way; return (s + L) % L; }
  // ---------- every frame
  frame(dt) { if (!this.on) return; this.acc += dt; if (this.acc >= RATE) { this.acc = Math.min(this.acc - RATE, RATE); this.send(); } const night = this.g.sky.tp?.night ? .13 : 1; for (const f of this.cars) f.update(dt, night); }
  // two cars touching: each device moves its own
  sub(car) { for (const f of this.cars) { const c = f.c, dx = car.p.x - c.p.x, dz = car.p.z - c.p.z, d = dx * dx + dz * dz; if (!f.solid) { if (d > 30 && f.buf.length && now() > (this.calm || 0)) f.solid = true; continue; } if (d > 24 || f.hid || f.away || c.dead || Math.abs(car.p.y - c.p.y) > 2) continue; const v = bump(car, c); if (v > .8) car.impact(v * c.S.m / (car.S.m + c.S.m), bump.x, car.p.y - .1, bump.z, bump.nx, 0, bump.nz, 'car'); } }
  // ---------- racing
  race(course) { if (!this.host || !COURSES[course]) return; if (!this.cars.length) { this.g.ui.toast('Nobody else is here yet'); return; } if (!this.meet) return; this.course = course; const o = [...this.who.keys()]; o.splice(Math.floor(Math.random() * (o.length + 1)), 0, 0); const m = { k: 'race', c: course, o, at: this.clock() + 6500 }; this.say(m); this.grid(m); }
  again() { if (this.host) this.race(this.course || this.g.prefs.course); else this.g.ui.toast('The host starts the races', 3000); }
  grid(m) { const g = this.g; if (!COURSES[m.c] || !Array.isArray(m.o) || !real(m.at)) return; if (!g.live || !this.meet || !this.cars.length) { this.later = m; return; } if (Math.abs(m.at - this.clock()) > 20000) return; if (g.mode === 'photo') g.photo(false); this.meet.stop(); g.race.stop(); this.meet.plan = { c: m.c, o: m.o.map(x => x | 0).slice(0, MAX), at: m.at }; g.race = this.meet; g.start('race'); }
  // ---------- leaving
  end(why) { if (!this.on) return; if (!why) this.say({ k: 'bye' }); const g = this.g, racing = g.race?.meet && g.race.on, code = this.code; this.wasHost = this.host; for (const f of [...this.cars]) f.gone(); this.cars.length = 0; this.who.clear(); this.meet?.stop(); g.race = g.solo; const p = this.peer, R = this.far; this.peer = this.far = null; this.talk = this.fast = null; this.net.clear(); this.mail?.clear(); this.state = 'out'; this.code = ''; this.turn = null; setTimeout(() => { R?.stop(); try { p?.destroy(); } catch { } }, 250); this.back(); this.note = why ? WHY[why] : ''; if (racing && g.mode === 'drive') g.start('drive', g.car.info?.s); if (why === 'lost' && !this.wasHost) { g.ui.toast('Connection lost. Trying to get back in', 4000); this.code = code; this.note = 'Reconnecting to the room'; this.ui(); setTimeout(() => this.state === 'out' && this.code === code && this.join(code, this.name, 1), 1200); return; } if (why) g.ui.toast(WHY[why], 4500); this.ui(); }
}
