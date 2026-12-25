// Музикален плейър: реди откъси един след друг, прелива между темите, прави паузи, пуска записите за бос и заглавие.
import { hashStr } from './dsp.js';
const REC = { title: 'long_road_ahead', boss: ['black_vortex', null, 'volatile_reaction'] }; // null = собствената генеративна тема
const FADE = { combat: 0.5, boss: 0.6, horo: 0.8 };

export function createMusic({ ctx, out, pool }) {
  const seed = (Math.random() * 1e9) | 0, idx = {}, live = new Set();
  let want = 'title', cur = null, pending = null, tag = 0, restUntil = 0, played = 0, since = ctx.currentTime, wantAt = 0, beatNow = null, bossN = hashStr(String(seed)) % 3, spareCombat = null, spareBusy = false;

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
  /** Следващият цял такт на хорото, за да пада тъпанът точно на стъпката. */
  const t0horo = () => { const lead = 0.03 + (ctx.outputLatency || 0), at = (beatNow?.() ?? 0) + lead + 0.05; return ctx.currentTime + 0.05 + Math.ceil(at) - at; };
  const quiet = (sec, except) => { for (const v of live) if (v !== except) fade(v, sec); };
  function startSeg(theme, seg, at, fadeIn) {
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = Math.max(ctx.currentTime + 0.03, at);
    src.buffer = seg.b; src.connect(g).connect(out);
    g.gain.setValueAtTime(fadeIn ? 0 : 1, t); if (fadeIn) g.gain.linearRampToValueAtTime(1, t + fadeIn);
    const v = { theme, src, g, end: t + seg.body }; src.onended = () => drop(v); src.start(t); live.add(v); return v;
  }
  function startRec(theme, file) {
    const el = new Audio(new URL(`../../assets/audio/music/${file}.mp3`, import.meta.url).href), g = ctx.createGain(), t = ctx.currentTime;
    el.crossOrigin = 'anonymous'; el.loop = theme === 'boss'; el.preload = 'auto';
    const node = ctx.createMediaElementSource(el); node.connect(g).connect(out); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.85, t + 0.8);
    const v = { theme, el, node, g, end: Infinity }; live.add(v);
    const bad = () => { drop(v); recDead.add(file); }; el.onerror = bad; el.onended = () => { drop(v); restUntil = ctx.currentTime + 4; titleDone = true; };
    el.play().catch(bad); return v;
  }
  const recDead = new Set(); let titleDone = false;

  async function request(theme, chain) {
    const my = ++tag; pending = { theme, chain };
    let seg = null;
    if (kind(theme) === 'combat' && spareCombat?.theme === theme && !chain) { seg = spareCombat.seg; spareCombat = null; }
    else { const s = await pool.music(theme, next(theme), seed); if (s) seg = toBuffer(s); }
    if (my !== tag) return; // междувременно е поискано друго
    pending = null;
    if (!seg) { restUntil = ctx.currentTime + 10; return; }
    if (chain && cur && cur.theme === theme) { cur.next = true; cur = startSeg(theme, seg, cur.end, 0); }
    else { const f = FADE[kind(theme)] || 2.5; quiet(f); cur = startSeg(theme, seg, theme === 'horo' ? t0horo() : 0, theme === 'horo' ? 0.15 : Math.min(f, 1.5)); }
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
    info: () => ({ want, now: cur?.theme || null, rec: !!cur?.el, live: live.size, resting: restUntil > ctx.currentTime, pending: pending?.theme || null }),
  };
}
