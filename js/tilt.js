// Steering by turning the phone like a wheel. The motion sensors say which way is up. As the phone turns clockwise in the player's hands, "up" walks
// round the phone the other way, and that angle is the turn of the wheel. Which edge is on top is read from gravity too, never from the browser:
// iPhones and Android phones report the direction of the screen the opposite way round, and trusting it once made the car steer backwards.
// Lying nearly flat, gravity cannot see such a turn, so there the turn is followed movement by movement, and dipping one side steers as well.
import { clamp, sstep } from './common.js?c841d776';
const RAD = Math.PI / 180, FULL = { gentle: 48, normal: 34, quick: 24 }; // degrees of turn for all the steering there is
export const canTilt = () => 'DeviceOrientationEvent' in window;
const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
// How much of the wheel the tyres can use at this speed. Between 50 and 90 km/h less than half of it already takes all their grip, so a small turn of
// the phone threw the car about. With this a full turn of the phone is a full corner at any speed, and half a turn is a gentle one.
export const hold = v => { if (v < 3) return 1; const lock = .60 + (.072 - .60) * sstep(0, 32, v); return Math.min(1, Math.atan(.84 * 9.81 * 2.68 * (1 + .0021 * v * v) / (v * v)) / lock); };
export class Tilt {
  constructor() { this.on = false; this.feel = 'normal'; this.flip = false; this.hear = e => this.read(e); this.turned = () => { if (this.on) setTimeout(() => this.level(), 350); }; this.reset(); }
  reset() { this.raw = 0; this.zero = 0; this.top = null; this.X = null; this.odd = 0; this.dip = 0; this.calm = 0; this.seen = 0; this.last = 0; }
  // Has to be called from a tap: iPhones ask the player first. -> true, or why not: 'refused' or 'silent'
  async start() {
    if (this.on) return true; const D = window.DeviceOrientationEvent; if (!D) return 'silent'; let no = false; if (D.requestPermission) { try { no = await D.requestPermission() !== 'granted'; } catch { no = true; } } // some browsers ask, some answer no and still send
    this.reset(); addEventListener('deviceorientation', this.hear); const t = performance.now(); while (!this.seen && performance.now() - t < (no ? 500 : 1500)) await new Promise(q => setTimeout(q, 40));
    if (!this.seen) { removeEventListener('deviceorientation', this.hear); return no ? 'refused' : 'silent'; } this.on = true; addEventListener('orientationchange', this.turned); return true;
  }
  stop() { removeEventListener('deviceorientation', this.hear); removeEventListener('orientationchange', this.turned); this.on = false; this.reset(); }
  // which edge of the phone is on top right now: the nearest quarter turn, or what the browser says while the phone lies flat
  level() { this.top = this.up > .3 ? Math.round(this.way / 90) * 90 : 90 - (window.orientation ?? 0); this.raw = this.calm = this.up > .3 ? wrap(this.way - this.top) : 0; this.zero = 0; this.odd = 0; }
  read(e, step) {
    if (e.beta === null || e.gamma === null) return; const A = (e.alpha || 0) * RAD, B = e.beta * RAD, C = e.gamma * RAD, sA = Math.sin(A), cA = Math.cos(A), sB = Math.sin(B), cB = Math.cos(B), sC = Math.sin(C), cC = Math.cos(C);
    const X = [cA * cC - sA * sB * sC, sA * cC + cA * sB * sC, -cB * sC], Y = [-cB * sA, cA * cB, sB], P = this.X, Q = this.Y, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; this.X = X; this.Y = Y; // the phone's right and top edges as directions in the room
    const now = performance.now(), dt = step || clamp((now - (this.last || now - 16)) / 1000, .001, .1); this.last = now; this.up = Math.hypot(X[2], Y[2]); this.way = Math.atan2(Y[2], X[2]) / RAD; this.seen++; if (this.top === null) this.level();
    // the turn since the last reading, seen from the front, then drawn to what gravity says as far as gravity can tell
    const move = P && e.alpha !== null ? -Math.atan2(dot(Q, X) - dot(P, Y), dot(P, X) + dot(Q, Y)) / RAD : 0, w = sstep(.25, .5, this.up), sure = wrap(this.way - this.top); if (Math.abs(move) < 30) this.raw += move;
    this.raw += wrap((w > .02 ? sure : 0) - this.raw) * (1 - Math.exp(-dt * (w * 22 + .12))); this.raw = clamp(wrap(this.raw), -100, 100);
    const t = this.top * RAD; this.dip = (1 - w) * Math.asin(clamp(-(X[2] * Math.sin(t) - Y[2] * Math.cos(t)), -1, 1)) / RAD; // how far the right side has dropped
    { const go = this.raw + this.dip - this.calm; this.calm += go * (1 - Math.exp(-dt / (.13 - .095 * sstep(2, 14, Math.abs(go))))); } // a shaking hand is smoothed away, a real turn goes straight through
    if (w > .9 && Math.abs(sure) > 72) { if ((this.odd += dt) > .8) this.level(); } else this.odd = 0; // nobody steers that far: the phone has been turned over to another edge
  }
  get angle() { return this.calm - this.zero; }
  // the way the phone is held now means straight ahead
  centre() { this.zero = clamp(this.raw + this.dip, -40, 40); }
  // -1 (left) to 1 (right), with a little play in the middle
  get steer() { if (!this.on) return 0; const d = this.angle, k = clamp((Math.abs(d) - 1.8) / ((FULL[this.feel] || 34) - 1.8), 0, 1); return Math.sign(d) * k ** 1.2 * (this.flip ? -1 : 1); }
}
