// Музикален плейър: реди откъси един след друг, прелива между темите, прави паузи, пуска записите за бос и заглавие.
import { hashStr } from './dsp.js';
import { BEAT } from '../../../shared/horo.js';
import { HORO_SEC } from './horo.js';
const REC = { title: 'long_road_ahead', boss: ['black_vortex', null, 'volatile_reaction'] }; // null = собствената генеративна тема
const FADE = { combat: 0.5, boss: 0.6, horo: 0.8 }, SLIP = 0.12; // толкова може да се размине хорото със стъпките, преди да се нагласи

export function createMusic({ ctx, out, pool }) {
  const seed = (Math.random() * 1e9) | 0, idx = {}, live = new Set();
  let want = 'title', cur = null, pending = null, tag = 0, restUntil = 0, played = 0, since = ctx.currentTime, wantAt = 0, beatNow = null, bossN = hashStr(String(seed)) % 3, spareCombat = null, spareBusy = false, song = null, fixedAt = 0;

  const kind = (t) => (t.startsWith('combat') ? 'combat' : t === 'boss' ? 'boss' : t === 'horo' ? 'horo' : t.startsWith('town') ? 'town' : t === 'title' ? 'title' : 'explore');
  const next = (t) => (idx[t] = (idx[t] ?? Math.floor(Math.random() * 3)) + 1);
  function toBuffer(s) { const b = ctx.createBuffer(2, s.L.length, s.sr); b.copyToChannel(s.L, 0); b.copyToChannel(s.R, 1); return { b, body: s.body }; }
  function fade(v, sec) {
    const t = ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + sec);
    if (v.src) { try { v.src.stop(t + sec + 0.05); } catch { drop(v); } } else setTimeout(() => drop(v), sec * 1000 + 80);
  }
  function drop(v) {
    if (!live.delete(v)) return;
    if (v.src) { v.src.onended = null; v.src.disconnect(); v.src.buffer = null; }
    if (v.el) { v.el.onended = v.el.onerror = null; v.el.pause(); v.node.disconnect(); v.el.removeAttribute('src'); v.el.load(); }
    v.g.disconnect(); if (cur === v) cur = null;
  }
  /** Къде трябва да е хорото в миг t (сек от началото му), с отчетено закъснение на изхода. */
  const horoAt = (t) => (beatNow?.() ?? 0) + (ctx.outputLatency || ctx.baseLatency || 0) + t - ctx.currentTime;
  const horoIdx = () => Math.max(0, Math.floor((horoAt(ctx.currentTime) + 0.6) / HORO_SEC));
  /** Влиза на следващия удар, на мястото, което свири и при останалите в кръга. */
  function startHoro(seg, i) {
    const t = ctx.currentTime + 0.06, at = horoAt(t), go = Math.max(0, Math.ceil(at / BEAT)) * BEAT, off = go - i * HORO_SEC;
    return off < -1 || off >= HORO_SEC - 0.05 ? null : startSeg('horo', seg, t + go - at + Math.max(0, -off), off > 0.1 ? 0.25 : 0.02, Math.max(0, off), i);
  }
  const quiet = (sec, except) => { for (const v of live) if (v !== except) fade(v, sec); };
  function startSeg(theme, seg, at, fadeIn, off = 0, i = 0) {
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = Math.max(ctx.currentTime + 0.03, at);
    src.buffer = seg.b; src.connect(g).connect(out);
    g.gain.setValueAtTime(fadeIn ? 0 : 1, t); if (fadeIn) g.gain.linearRampToValueAtTime(1, t + fadeIn);
    const v = { theme, src, g, end: t + seg.body - off, zero: t - off, i }; src.onended = () => drop(v); src.start(t, off); live.add(v); return v;
  }
  function startRec(theme, file) {
    const el = new Audio(new URL(`../../assets/audio/music/${file}.mp3`, import.meta.url).href), g = ctx.createGain(), t = ctx.currentTime;
    el.crossOrigin = 'anonymous'; el.loop = theme === 'boss'; el.preload = 'auto';
    const node = ctx.createMediaElementSource(el); node.connect(g).connect(out); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.85, t + 0.8);
    const v = { theme, el, node, g, end: Infinity }; live.add(v);
    const bad = () => { drop(v); recDead.add(file); }; el.onerror = bad; el.onended = () => { drop(v); restUntil = ctx.currentTime + 4; titleDone = true; };
    el.play().catch(bad); return v;
  }
  /** Песента на играча: започва от мястото, до което е стигнало хорото, и се върти. */
  function startSong() {
    const el = new Audio(), g = ctx.createGain(), node = ctx.createMediaElementSource(el), mine = song, sec = Math.max(0, beatNow?.() ?? 0), t = ctx.currentTime;
    node.connect(g).connect(out); g.gain.setValueAtTime(0, t);
    const v = { theme: 'horo', el, node, g, end: Infinity, song: true }; live.add(v);
    const bad = () => { if (!live.has(v)) return; const was = cur === v; drop(v); if (song === mine) song = null; if (was && want === 'horo') begin(); }; // повреден файл: наша мелодия
    el.onloadedmetadata = () => { if (sec > 3 && el.duration > 10) el.currentTime = sec % el.duration; };
    el.onplaying = () => { el.onplaying = null; const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(mine.gain, n + 1.4); };
    el.onerror = bad; el.loop = true; el.src = mine.url; el.play().catch((e) => { if (e?.name !== 'AbortError') bad(); }); return v;
  }
  const recDead = new Set(); let titleDone = false;

  async function request(theme, chain) {
    const my = ++tag; pending = { theme, chain };
    let seg = null; const hi = theme === 'horo' ? (chain && cur ? cur.i + 1 : horoIdx()) : 0;
    if (kind(theme) === 'combat' && spareCombat?.theme === theme && !chain) { seg = spareCombat.seg; spareCombat = null; }
    else { const s = await pool.music(theme, theme === 'horo' ? hi : next(theme), seed); if (s) seg = toBuffer(s); }
    if (my !== tag) return; // междувременно е поискано друго
    pending = null;
    if (!seg) { restUntil = ctx.currentTime + 10; return; }
    if (chain && cur && cur.theme === theme) { cur.next = true; cur = startSeg(theme, seg, cur.end, 0, 0, hi); }
    else if (theme === 'horo') { const v = startHoro(seg, hi); if (!v) { request(theme, false); return; } for (const x of live) if (x !== v) fade(x, x.theme === 'horo' ? 0.25 : FADE.horo); cur = v; }
    else { const f = FADE[kind(theme)] || 2.5; quiet(f); cur = startSeg(theme, seg, 0, Math.min(f, 1.5)); }
    played++;
  }
  function tick() {
    const t = ctx.currentTime;
    if (!spareCombat && !spareBusy && !pending && cur && t - since > 8) { // винаги готов откъс за внезапен бой
      spareBusy = true; const th = Math.random() < 0.5 ? 'combat' : 'combat2';
      pool.music(th, next(th), seed).then((s) => { spareBusy = false; if (s) spareCombat = { theme: th, seg: toBuffer(s) }; });
    }
    if (cur?.theme !== want && pending?.theme !== want && t >= wantAt) {
      if (cur || restUntil <= t || kind(want) === 'combat' || kind(want) === 'boss') { begin(); return; }
    }
    // друг кръг или поправен часовник: хорото се нагласява към стъпките
    if (want === 'horo' && cur?.theme === 'horo' && cur.src && !pending && t > cur.zero + 0.3 && t - fixedAt > 3) { const off = horoAt(t) - (t - cur.zero + cur.i * HORO_SEC); if (Math.abs(off) > SLIP) { fixedAt = t; request('horo', false); return; } }
    if (cur?.theme === want && cur.src && !pending && cur.end - t < 5) {
      const k = kind(want), max = k === 'explore' ? 4 : k === 'town' ? 6 : 1e9;
      if (played >= max) { if (cur.end - t < 0.5) { cur = null; restUntil = t + (k === 'town' ? 14 : 28) + Math.random() * 18; played = 0; } }
      else request(want, true);
    }
  }
  function begin() {
    const k = kind(want); played = 0; tag++; pending = null; since = ctx.currentTime;
    let file = null;
    if (k === 'boss') { file = REC.boss[bossN++ % REC.boss.length]; } else if (k === 'title' && !titleDone) file = REC.title;
    if (k === 'horo' && song) { quiet(FADE.horo); cur = startSong(); return; }
    if (file && !recDead.has(file)) { quiet(FADE[k] || 1.5); cur = startRec(want, file); } else request(want, false);
  }
  return {
    tick,
    /** Избор на тема; delay = секунди изчакване преди смяната (срещу трептене по граници). */
    set(theme, delay = 0, beat = null) {
      if (beat) beatNow = beat;
      if (kind(theme) === 'combat' && kind(want) === 'combat') return;
      if (kind(theme) === 'combat' && spareCombat) theme = spareCombat.theme;
      if (theme === want) return;
      want = theme; wantAt = ctx.currentTime + delay; if (kind(theme) !== 'explore') restUntil = 0;
    },
    /** Своя песен за хорото {url, gain} или null = нашата. */
    setSong(s) { song = s; if (want === 'horo' && cur?.theme === 'horo') begin(); },
    /** drift: с колко секунди музиката на хорото изостава от стъпките. */
    info: () => ({ drift: cur?.theme === 'horo' && cur.src ? +(horoAt(ctx.currentTime) - (ctx.currentTime - cur.zero + cur.i * HORO_SEC)).toFixed(3) : 0, want, now: cur?.theme || null, rec: !!cur?.el, song: !!cur?.song, live: live.size, resting: restUntil > ctx.currentTime, pending: pending?.theme || null }),
  };
}
