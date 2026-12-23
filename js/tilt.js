// Steering by turning the phone like a wheel. The phone's own motion sensors say which way is up; how far the right-hand side of the screen has
// dropped below level is how far the wheel is turned. That works whether the phone is held upright or leaned back, and either way round.
import { clamp, lerp, sstep } from './common.js';
const RAD = Math.PI / 180, FULL = { gentle: 42, normal: 30, quick: 20 }; // degrees of turn for full lock
export const canTilt = () => 'DeviceOrientationEvent' in window;
export class Tilt {
  constructor() { this.on = false; this.level = 0; this.raw = 0; this.zero = 0; this.feel = 'normal'; this.hear = e => this.read(e); }
  // Has to be called from a tap: iPhones ask the player first. -> true, or why not: 'refused' or 'silent'
  async start() {
    if (this.on) return true; const D = window.DeviceOrientationEvent; if (!D) return 'silent'; let no = false; if (D.requestPermission) { try { no = await D.requestPermission() !== 'granted'; } catch { no = true; } } // some browsers ask, some answer no and still send
    this.seen = 0; addEventListener('deviceorientation', this.hear); const t = performance.now(); while (!this.seen && performance.now() - t < (no ? 500 : 1500)) await new Promise(q => setTimeout(q, 40));
    if (!this.seen) { removeEventListener('deviceorientation', this.hear); return no ? 'refused' : 'silent'; } this.on = true; this.centre(true); return true;
  }
  stop() { removeEventListener('deviceorientation', this.hear); this.on = false; this.level = this.raw = 0; }
  read(e) {
    if (e.beta === null || e.gamma === null) return; const b = e.beta * RAD, g = e.gamma * RAD, a = (screen.orientation?.angle ?? window.orientation ?? 0) * RAD, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b); // the part of "up" that lies along the phone's own sides
    // held up or leaned back it is the angle turned; lying almost flat it is how far the right side dips
    const r = y * Math.sin(a) - x * Math.cos(a), v = x * Math.sin(a) + y * Math.cos(a), w = sstep(.22, .45, Math.hypot(r, v)), d = lerp(Math.asin(clamp(r, -1, 1)), Math.atan2(r, v), w) / RAD, now = performance.now(), dt = Math.min(.1, (now - (this.last || now)) / 1000 || .016); this.last = now; this.raw = this.seen ? this.raw + (d - this.raw) * (1 - Math.exp(-dt / .035)) : d; this.seen++;
  }
  // the way the phone is held now means straight ahead; turning it on ignores a phone that is lying at an odd angle
  centre(first) { this.zero = first && Math.abs(this.raw) > 12 ? 0 : clamp(this.raw, -35, 35); }
  // -1 to 1, with a little play in the middle
  get steer() { if (!this.on) return 0; const d = this.raw - this.zero, k = clamp((Math.abs(d) - 1.2) / ((FULL[this.feel] || 30) - 1.2), 0, 1); return Math.sign(d) * k ** 1.2; }
}
