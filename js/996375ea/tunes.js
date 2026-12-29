// Your own music while you drive. Two ways, both inside the rules of the services:
// YouTube plays in its own player, which stays in full view for as long as it makes a sound (its terms ask for that) and is only fetched once the
// player has pressed something here. Spotify does not allow its player or its songs inside a game, so it and every other app play by themselves,
// and the game turns its own music off and its engine down to make room. How far down is the player's to set, for each kind of music.
const $ = id => document.getElementById(id), KEY = 'nyima.tunes';
// To begin with; the player's own come on top of these. "UULF" and a channel's code is that channel's newest videos, which lasts, while a live
// stream's address changes whenever it is started again.
export const STATIONS = [
  { l: 'UULFXuO_AmrcE16fDoNiq9JZZg', n: 'Coke Studio India', d: 'Newest songs' },
  { l: 'UULFSJ4gkVC6NrvII8umztf0Ow', n: 'Lofi Girl', d: 'Slow beats, long mixes' },
  { v: '4xDzrJKXOOY', n: 'Synthwave radio', d: 'Lofi Girl, live' },
  { l: 'UULFOxqgCwgOqC2lMqC5PYz_Dg', n: 'Chillhop Music', d: 'Jazz and hip hop beats' },
  { l: 'UULF_aEa8K-EOJ3D6gOs7HcyNg', n: 'NoCopyrightSounds', d: 'Electronic' }];
// what a pasted link points at: a video, a playlist, or the reason it cannot be used
export function parse(t) {
  t = t.trim(); if (/^[\w-]{11}$/.test(t)) return { v: t }; if (/spotify\.|^spotify:/i.test(t)) return { no: 'spotify' }; let u; try { u = new URL(/^https?:/i.test(t) ? t : 'https://' + t); } catch { return { no: 'link' }; }
  const h = u.hostname.replace(/^(www|m|music)\./, ''), q = u.searchParams; let v = null; if (h === 'youtu.be') v = u.pathname.slice(1, 12); else if (h === 'youtube.com' || h === 'youtube-nocookie.com') v = q.get('v') || /^\/(?:shorts|live|embed|v)\/([\w-]{11})/.exec(u.pathname)?.[1]; else return { no: 'link' };
  const l = q.get('list'); if (l && !/^(RD|UL|WL|LL|LM)/.test(l) && /^[\w-]{12,64}$/.test(l)) return { l, i: Math.max(0, (+q.get('index') || 1) - 1) }; if (l && !v) return { no: 'private' }; return /^[\w-]{11}$/.test(v || '') ? { v } : { no: 'link' }; // mixes and private lists only exist for the person signed in
}
const WHY = { 2: 'That link does not work', 5: 'This one cannot play in a browser', 100: 'That video is gone or private', 101: 'YouTube will not play this one outside its own site', 150: 'YouTube will not play this one outside its own site', 153: 'YouTube could not tell which site is asking, so it will not play here' };
const MARKS = { play: 'M8 5v14l11-7z', pause: 'M7 5h4v14H7zM13 5h4v14h-4z', next: 'M6 5l9 7-9 7zM16 5h3v14h-3z', prev: 'M18 5l-9 7 9 7zM5 5h3v14H5z' };

export class Tunes {
  constructor(g) { // s.loud: how loud the car and the road are beside each kind of music
    this.g = g; this.s = Object.assign({ src: 'game', mine: [], vol: 70, tune: 100 }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })()); { const was = { game: 100, youtube: 60, own: 65 }, l = this.s.loud = Object.assign({ game: 40, youtube: 40, own: 40 }, this.s.loud); if (!(this.s.v >= 2)) { this.s.v = 2; for (const k in was) if (l[k] === was[k]) l[k] = 40; } } // whoever never touched the old starting volumes gets the new one too
    this.now = null; this.playing = false; if (this.s.src === 'youtube') this.s.src = 'game'; // never starts by itself on a new visit
    $('t-add').onsubmit = e => { e.preventDefault(); this.add($('t-link').value); }; $('t-x').onclick = () => this.open(false); this.slide('t-vol', 't-vn', v => { this.s.vol = v; this.p?.setVolume?.(v); }); this.slide('t-gv', 't-gn', v => { this.s.loud[this.kind] = v; this.hear(v); }); this.slide('t-mv', 't-mn', v => { this.s.tune = v; const p = g.prefs; if (p.music !== v > 0) { p.music = v > 0; g.keep(); } this.hear(v); }); this.fixed = /iPhone|iPad/.test(navigator.userAgent) || /Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1; // there a page may not set how loud a video is
    for (const [id, f] of [['t-prev', () => this.skip(-1)], ['t-play', () => this.toggle()], ['t-next', () => this.skip(1)]]) $(id).onclick = f; $('t-stop').onclick = () => this.stop(); $('tunes-b').onclick = () => { $('tunes-b').blur(); this.open($('tunes').hidden); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.hush('tab', true); else this.hush('tab', false); }); this.mark('t-prev', 'prev'); this.mark('t-next', 'next'); this.mark('t-play', 'play'); this.apply(); this.list();
  }
  // a slider that is heard while it moves
  slide(id, out, f) { const e = $(id); e.oninput = () => { f(+e.value); $(out).textContent = e.value; this.apply(); this.keep(); this.g.ui.vol?.(); }; e.onchange = () => e.blur(); }
  hear(v) { const g = this.g, p = g.prefs, a = g.audio; if (v > 0 && !p.sound) { p.sound = true; g.keep(); } a.on = p.sound; a.start(); a.quick = true; clearTimeout(this.qt); this.qt = setTimeout(() => a.quick = false, 800); }
  // which of the kept loudnesses counts now: the one beside YouTube also while something is being chosen there
  get kind() { return this.s.src === 'own' ? 'own' : this.playing || this.s.src === 'youtube' && !$('tunes').hidden ? 'youtube' : 'game'; }
  sliders() { const p = this.g.prefs, set = (id, out, v) => { $(id).value = v; $(out).textContent = v; }; set('t-gv', 't-gn', p.sound ? this.s.loud[this.kind] : 0); set('t-mv', 't-mn', p.music ? this.s.tune : 0); set('t-vol', 't-vn', this.s.vol); $('t-mr').hidden = this.s.src !== 'game'; $('t-yr').hidden = this.s.src !== 'youtube' || this.fixed; $('t-ios').hidden = this.s.src !== 'youtube' || !this.fixed; }
  keep() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { } }
  mark(id, m) { $(id).innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="${MARKS[m]}"/></svg>`; }
  get all() { return [...this.s.mine, ...STATIONS]; }
  // the drawer. In free drive the car keeps to its lane meanwhile, until a pedal is touched.
  open(on) {
    const g = this.g, e = $('tunes'); if (on === !e.hidden) return; e.hidden = !on; document.body.classList.toggle('tuning', on); $('tunes-b').setAttribute('aria-expanded', on); this.apply(); this.fit();
    if (on) { this.list(); this.src(); if (g.mode === 'drive' && !g.comp && !g.auto && !g.car.dead && !g.wreck && g.car.speed > 2 && Math.abs(g.car.info?.t) < 4) { g.auto = this.lane = true; g.ui.toast('The car keeps to its lane while you choose', 3000); } } else { if (this.lane && g.auto) { g.auto = false; g.ui.toast('You have the wheel'); } this.lane = false; document.activeElement?.blur(); }
  }
  // which of the three is chosen
  src() {
    const o = [['game', 'The game’s music'], ['youtube', 'YouTube'], ['own', 'Another app']]; $('t-src').replaceChildren(...o.map(([v, n]) => { const b = document.createElement('button'); b.textContent = n; b.setAttribute('aria-pressed', this.s.src === v); b.onclick = () => { if (v !== 'youtube') this.stop(); this.s.src = v; this.keep(); this.apply(); this.src(); }; return b; }));
    $('t-yt').hidden = this.s.src !== 'youtube'; $('t-own').hidden = this.s.src !== 'own'; $('t-game').hidden = this.s.src !== 'game';
  }
  // make room: the game's own music stops and the engine drops back while something else is playing
  apply() {
    const own = this.s.src === 'own', yt = this.playing, a = this.g.audio; a.music = this.g.prefs.music && !own && !yt; a.room = (this.s.loud[this.kind] / 100) ** 1.6; a.tune = (this.s.tune / 100) ** 1.6; try { if (navigator.audioSession) navigator.audioSession.type = own ? 'ambient' : 'auto'; } catch { } // on an iPhone this lets another app go on playing
    this.sliders(); document.body.classList.toggle('yt', !!this.shown); $('t-bar').hidden = !this.now; $('t-now').textContent = this.now ? this.title || this.now.n : ''; this.mark('t-play', yt ? 'pause' : 'play'); $('t-play').setAttribute('aria-label', yt ? 'Pause' : 'Play');
  }
  list() {
    const row = (s, mine) => { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('b'), d = document.createElement('span'); n.textContent = s.n; d.textContent = s.d || (s.l ? 'Playlist' : 'Video'); b.append(n, d); b.setAttribute('aria-pressed', !!this.now && this.now.v === s.v && this.now.l === s.l); b.onclick = () => this.play(s); li.append(b); if (mine) { const x = document.createElement('button'); x.className = 'x'; x.textContent = 'Remove'; x.setAttribute('aria-label', 'Remove ' + s.n); x.onclick = () => { this.s.mine = this.s.mine.filter(q => q !== s); this.keep(); this.list(); }; li.append(x); } return li; };
    $('t-list').replaceChildren(...this.s.mine.map(s => row(s, true)), ...STATIONS.map(s => row(s)));
  }
  say(t) { $('t-say').textContent = t; }
  add(t) {
    const r = parse(t); if (r.no) return this.say({ spotify: 'Spotify does not allow its player inside games. Choose “Another app” above and play it there.', link: 'That is not a YouTube link. Copy one from YouTube’s Share button.', private: 'That list only exists for you when signed in. Share a normal playlist instead.' }[r.no]);
    $('t-link').value = ''; this.say(''); let s = this.all.find(q => r.v ? q.v === r.v : q.l === r.l); if (!s) { s = { ...r, n: r.l ? 'Playlist' : 'Video' }; this.s.mine.unshift(s); this.s.mine.length = Math.min(this.s.mine.length, 30); this.keep(); } this.play(s);
  }
  // YouTube's own script and player, fetched the first time something is chosen
  load() {
    return this.api ||= new Promise((yes, no) => { const t = setTimeout(() => no(new Error('slow')), 15000); window.onYouTubeIframeAPIReady = () => { clearTimeout(t); yes(window.YT); }; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(t); no(new Error('blocked')); }; document.head.append(s); }).catch(e => { this.api = null; throw e; });
  }
  async play(s) {
    this.now = s; this.sent = false; this.title = ''; this.miss = 0; this.s.src = 'youtube'; this.shown = true; $('ytbox').hidden = false; this.say('Opening YouTube'); this.apply(); this.list(); if (innerWidth <= 560 && innerHeight < 560) this.open(false); this.fit(); const me = this.turn = {};
    try { const YT = await this.load(); if (this.turn !== me) return; if (!this.p) await new Promise(q => { this.p = new YT.Player('yt', { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, origin: location.origin }, events: { onReady: q, onStateChange: e => this.state(e.data), onError: e => this.wrong(e.data), onAutoplayBlocked: () => this.say('Press play on the picture once') } }); }); if (this.turn !== me) return; this.p.setVolume(this.s.vol); if (this.used) { this.p.stopVideo(); await new Promise(q => setTimeout(q, 300)); if (this.turn !== me) return; } this.used = true; this.say(''); // without the stop, a second playlist only starts when a third is asked for
      this.sent = true; if (s.l) this.p.loadPlaylist({ list: s.l, listType: 'playlist', index: s.i || 0 }); else this.p.loadVideoById(s.v); }
    catch (e) { if (this.turn !== me) return; this.stop(); this.say(e.message === 'blocked' || e.message === 'slow' ? 'YouTube could not be reached from here' : 'That did not play'); this.g.ui.toast('YouTube could not be reached', 3000); }
  }
  state(n) { // 1 playing, 2 paused, 0 ended, 3 fetching
    if (n === 1) { this.playing = true; this.say(''); const t = this.p.getVideoData?.().title, s = this.now; if (t && s && this.sent) { this.title = t; if (this.s.mine.includes(s) && /^(Playlist|Video)$/.test(s.n)) { s.n = t.slice(0, 80) + (s.l ? ' and more' : ''); this.keep(); this.list(); } } if (this.quiet?.size) { this.held = true; this.p.pauseVideo(); return; } } else if (n === 2) this.playing = false; else if (n === 0) { this.playing = false; if (this.now && !this.now.l) this.skip(1); }
    this.apply();
  }
  wrong(n) { if (this.now?.l && [100, 101, 150].includes(n) && (this.miss = (this.miss || 0) + 1) < 6) { setTimeout(() => this.now?.l && this.p.nextVideo(), 600); return; } // one song in a list that may not play here: on to the next
    const t = WHY[n] || 'That did not play'; this.playing = false; this.say(t); this.g.ui.toast(t, 3800); this.apply(); }
  toggle() { if (!this.p || !this.now) return this.play(this.now || this.all[0]); this.playing ? this.p.pauseVideo() : this.p.playVideo(); }
  skip(d) { if (!this.now) return this.play(this.all[0]); if (this.now.l && this.p) { const l = this.p.getPlaylist?.()?.length || 0, i = this.p.getPlaylistIndex?.() ?? 0; if (l > 1 && i + d >= 0 && i + d < l) return d > 0 ? this.p.nextVideo() : this.p.previousVideo(); } const a = this.all, k = a.findIndex(s => s.v === this.now.v && s.l === this.now.l); this.play(a[(k + d + a.length) % a.length]); }
  stop() { this.turn = null; this.p?.stopVideo?.(); this.playing = false; this.shown = false; this.now = null; $('ytbox').hidden = true; this.apply(); this.list(); }
  // it may not sound while it cannot be seen: paused behind another tab, or under a page of the menu on a narrow screen, and taken up again after
  hush(why, on) { const Q = this.quiet ||= new Set(); if (on) { Q.add(why); if (this.playing) { this.held = true; this.p.pauseVideo(); } } else if (Q.delete(why) && !Q.size && this.held) { this.held = false; if (this.now) this.p.playVideo(); } }
  fit() { const narrow = innerWidth < 760, cover = narrow && (!!document.querySelector('.panel:not([hidden])') || !$('tunes').hidden && innerWidth <= 560 && innerHeight < 560); if (this.shown) { this.hush('page', cover); $('ytbox').style.visibility = cover ? 'hidden' : ''; } }
}
