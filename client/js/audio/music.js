// Музикален плейър: реди откъси един след друг, прелива между темите, прави паузи, пуска записите. Няма ли запис (или не се зареди), свири синтезираната тема от composer.js.
import { hashStr } from './dsp.js';
import { HOROS, horoBeat, beatSec } from '../../../shared/horo.js';
import { horoSec, horoTrack } from './horo.js';
import { RECORDS } from './records.js';
const REC = { title: ['z_glavna', 'z_glavna2'], boss: ['black_vortex', null, 'volatile_reaction'] }; // null = собствената генеративна тема
const SCENE = /^(izlyupvane|polet|glavna|dar|yazda)$/, LETI = /^leti2?$/, PUT = /^(rebra|mayka)$/, LEVEL = { scene: 0.9, put: 0.8, leti: 0.95, combat: 0.8, siege: 0.78, town: 0.62, explore: 0.66 }, QUIET = /^(night|altar|tomb|lake|ruin|inn)$/; // записите са на −18 LUFS; тихите места са с ~1 dB по-долу
const PLAYS = { scene: 1, put: 1e9, leti: 2, combat: 1e9, siege: 1e9, town: 2, explore: 1 }; // изсвирвания подред, после тишина за природата
const WAIT = { scene: 1.6, put: 2.5, leti: 8, combat: 0.7, siege: 2, town: 6, explore: 6 }, RETRY = 60, RESUME = 240; // сек: чакане на записа преди резервата; нов опит след грешка; колко се помни докъде е стигнала темата
const FADE = { scene: 0.7, put: 2.2, leti: 3.6, tiho: 2.5, combat: 0.5, siege: 1.5, boss: 0.6, horo: 0.8, town: 4, explore: 5 }, SLIP = 0.12; // толкова може да се размине хорото със стъпките, преди да се нагласи

export function createMusic({ ctx, out, pool }) {
  const seed = (Math.random() * 1e9) | 0, idx = {}, live = new Set();
  let want = 'title', cur = null, pending = null, tag = 0, restUntil = 0, played = 0, since = ctx.currentTime, wantAt = 0, beatNow = null, bossN = hashStr(String(seed)) % 3, spare = null, spareBusy = false, loadingEl = null, lastFight = Math.random() < 0.5 ? 'combat' : 'combat2', fixedAt = 0;

  const kind = (t) => (t.startsWith('combat') ? 'combat' : t === 'siege' ? 'siege' : t === 'boss' ? 'boss' : t === 'horo' ? 'horo' : SCENE.test(t) ? 'scene' : PUT.test(t) ? 'put' : LETI.test(t) ? 'leti' : t.startsWith('town') || t === 'inn' ? 'town' : t === 'title' ? 'title' : 'explore');
  const next = (t) => (idx[t] = (idx[t] ?? Math.floor(Math.random() * 3)) + 1);
  function toBuffer(s) { const b = ctx.createBuffer(2, s.L.length, s.sr); b.copyToChannel(s.L, 0); b.copyToChannel(s.R, 1); return { b, body: s.body }; }
  function fade(v, sec) {
    const t = ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + sec);
    if (v.src) { try { v.src.stop(t + sec + 0.05); } catch { drop(v); } } else setTimeout(() => drop(v), sec * 1000 + 80);
  }
  /** Освобождава аудио елемент заедно с изтегленото. */
  function free(el) { el.onended = el.onerror = el.oncanplay = null; el.pause(); el.removeAttribute('src'); el.load(); }
  function drop(v) {
    if (!live.delete(v)) return;
    if (v.src) { v.src.onended = null; v.src.disconnect(); v.src.buffer = null; }
    if (v.el) { clearTimeout(v.timer); if (v.next) free(v.next); v.node.disconnect(); free(v.el); }
    v.g.disconnect(); if (cur === v) cur = null;
  }
  /** Къде трябва да е хорото в миг t (сек от началото му), с отчетено закъснение на изхода. */
  const horoAt = (t) => (beatNow?.() ?? 0) + (ctx.outputLatency || ctx.baseLatency || 0) + t - ctx.currentTime;
  const dance = () => beatNow?.kind || 0;
  const horoIdx = () => Math.max(0, Math.floor((horoAt(ctx.currentTime) + 0.6) / horoSec(dance())));
  /** Секундата на следващия удар от хорото. */
  const nextBeat = (at) => { if (at <= 0) return 0; const h = { kind: dance(), t0: 0 }, q = horoBeat(h, at * 1000), H = HOROS[h.kind]; return beatSec(H, q.phrase * H.steps.length + q.beat + (q.k > 1e-4 ? 1 : 0)); };
  /** Влиза на следващия удар, на мястото, което свири и при останалите в кръга. */
  function startHoro(seg, i) {
    const t = ctx.currentTime + 0.06, at = horoAt(t), go = nextBeat(at), sec = horoSec(dance()), off = go - i * sec;
    return off < -1 || off >= sec - 0.05 ? null : Object.assign(startSeg('horo', seg, t + go - at + Math.max(0, -off), off > 0.1 ? 0.25 : 0.02, Math.max(0, off), i), { dance: dance() });
  }
  const quiet = (sec, except) => { for (const v of live) if (v !== except) fade(v, sec); };
  function startSeg(theme, seg, at, fadeIn, off = 0, i = 0) {
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = Math.max(ctx.currentTime + 0.03, at);
    src.buffer = seg.b; src.connect(g).connect(out);
    g.gain.setValueAtTime(fadeIn ? 0 : 1, t); if (fadeIn) g.gain.linearRampToValueAtTime(1, t + fadeIn);
    const v = { theme, src, g, end: t + seg.body - off, zero: t - off, i }; src.onended = () => drop(v); src.start(t, off); live.add(v); return v;
  }
  const recDead = new Map(); let titleN = 0; const places = new Map(); // файл → кога пак; тема → {at, t}
  const alive = (file) => !(recDead.get(file) > ctx.currentTime), dead = (file) => recDead.set(file, ctx.currentTime + RETRY);
  const recOf = (theme) => (theme in RECORDS && alive('z_' + theme) ? 'z_' + theme : null);
  function element(file) { const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'auto'; el.src = new URL(`../../assets/audio/music/${file}.mp3`, import.meta.url).href; return el; }
  function startRec(theme, file, { el = element(file), gain = 0.85, fadeIn = 0.8, body = 0, n = 1 } = {}) {
    const g = ctx.createGain(), t = ctx.currentTime; el.loop = theme === 'boss'; el.oncanplay = null;
    const node = ctx.createMediaElementSource(el); node.connect(g).connect(out); g.gain.setValueAtTime(fadeIn ? 0 : gain, t); if (fadeIn) g.gain.linearRampToValueAtTime(gain, t + fadeIn);
    const v = { theme, el, node, g, end: Infinity, body, n, file, gain }; live.add(v);
    const bad = () => { if (!live.has(v)) return; drop(v); dead(file); }; el.onerror = bad; el.onended = () => { const was = cur === v; drop(v); if (was) rest(theme); };
    el.play().catch(bad); return v;
  }
  function rest(theme) { const k = kind(theme); restUntil = ctx.currentTime + (k === 'title' ? 4 : k === 'town' ? 12 + Math.random() * 14 : k === 'explore' ? 22 + Math.random() * 20 : k === 'scene' ? 1e6 : k === 'leti' ? 50 + Math.random() * 40 : 0); played = 0; }
  /** Записана тема: старата свири, докато новата е готова; тогава се преливат. Не дойде ли навреме, влиза синтезираната. */
  function requestRec(theme, file) {
    const my = ++tag, k = kind(theme), ready = spare?.el && spare.theme === theme ? spare : null, el = ready?.el || element(file); if (ready) spare = null;
    pending = { theme }; loadingEl = el; const was = places.get(theme); let done = false;
    const go = (ok) => {
      if (done) return; done = true; clearTimeout(timer); if (loadingEl === el) loadingEl = null; el.oncanplay = el.onerror = null;
      if (my !== tag) { free(el); return; } // междувременно е поискано друго
      pending = null; if (!ok) { free(el); dead(file); request(theme, false); return; }
      const twin = k === 'leti' && cur?.el && kind(cur.theme) === 'leti' ? cur : null; // ниско и високо са една и съща музика: сменя се такт в такт
      if (twin) el.currentTime = (twin.el.currentTime + 0.03) % RECORDS[theme];
      else if (k === 'put') el.currentTime = (beatNow?.() ?? 0) % RECORDS[theme]; // ребрата светят по часа на сървъра, и музиката с тях
      else if (k === 'scene') el.currentTime = Math.max(0, Math.min(RECORDS[theme] - 1, beatNow?.() ?? 0)); // върви с картината, и след връщане в играта
      else if (was && k !== 'combat' && k !== 'siege' && ctx.currentTime - was.t < RESUME && was.at < RECORDS[theme] - 20) el.currentTime = was.at; // след кратък бой темата продължава оттам
      places.delete(theme); const f = FADE[k] || 2.5; quiet(f); cur = startRec(theme, file, { el, gain: gainOf(theme), fadeIn: k === 'combat' || k === 'scene' ? 0.12 : f * 0.8, body: RECORDS[theme], n: twin?.n || 1 });
    };
    const timer = setTimeout(() => go(false), WAIT[k] * 1000); el.onerror = () => go(false); if (el.readyState >= 3) go(true); else el.oncanplay = () => go(true);
  }
  const gainOf = (theme) => (LEVEL[kind(theme)] || LEVEL.explore) * (QUIET.test(theme) ? 0.9 : 1);
  /** Следващо изсвирване: почва точно на края на последния такт, докато опашката на това заглъхва. */
  function chainRec(v) {
    const left = v.body - v.el.currentTime; if (left > 6 || v.timer || v.n >= (PLAYS[kind(v.theme)] || 1)) return;
    v.next = element(v.file); v.timer = setTimeout(() => { const el = v.next; v.next = null; if (cur !== v || want !== v.theme || el.readyState < 2) { free(el); return; } cur = startRec(v.theme, v.file, { el, gain: v.gain, fadeIn: 0, body: v.body, n: v.n + 1 }); }, Math.max(0, left * 1000 - 15));
  }

  async function request(theme, chain) {
    const my = ++tag, k0 = dance(); pending = { theme, chain };
    let seg = null; const hi = theme === 'horo' ? (chain && cur ? cur.i + 1 : horoIdx()) : 0;
    if (kind(theme) === 'combat' && spare?.seg && spare.theme === theme && !chain) { seg = spare.seg; spare = null; }
    else { const s = await pool.music(theme, theme === 'horo' ? horoTrack(k0, hi) : next(theme), seed); if (s) seg = toBuffer(s); }
    if (my !== tag) return; // междувременно е поискано друго
    if (theme === 'horo' && k0 !== dance()) { request(theme, false); return; } // хванал се е в друго хоро
    pending = null;
    if (!seg) { restUntil = ctx.currentTime + 10; return; }
    if (chain && cur && cur.theme === theme) { cur.next = true; cur = Object.assign(startSeg(theme, seg, cur.end, 0, 0, hi), { dance: k0 }); }
    else if (theme === 'horo') { const v = startHoro(seg, hi); if (!v) { request(theme, false); return; } for (const x of live) if (x !== v) fade(x, x.theme === 'horo' ? 0.25 : FADE.horo); cur = v; }
    else { const f = FADE[kind(theme)] || 2.5; quiet(f); cur = startSeg(theme, seg, 0, f > 2 ? f * 0.7 : f); /* старата тема заглъхва, докато новата се надига */ }
    played++;
  }
  function tick() {
    const t = ctx.currentTime;
    if (!spare && !spareBusy && !pending && cur && t - since > 8) { // винаги готов откъс за внезапен бой
      const th = lastFight === 'combat' ? 'combat2' : 'combat', file = recOf(th); lastFight = th;
      if (file) { const el = element(file), mine = { theme: th, el }; el.onerror = () => { dead(file); free(el); if (spare === mine) spare = null; }; spare = mine; }
      else { spareBusy = true; pool.music(th, next(th), seed).then((s) => { spareBusy = false; if (s) spare = { theme: th, seg: toBuffer(s) }; }); }
    }
    if (cur?.theme === want && pending && pending.theme !== want) { tag++; pending = null; if (loadingEl) { free(loadingEl); loadingEl = null; } } // върна се, преди новата тема да е готова
    if (cur?.el && cur.body && cur.theme === want) chainRec(cur);
    if (want === 'tiho') { if (cur) { quiet(FADE.tiho); cur = null; } if (pending) { tag++; pending = null; if (loadingEl) { free(loadingEl); loadingEl = null; } } return; } // нарочна тишина
    if (cur?.theme !== want && pending?.theme !== want && t >= wantAt) {
      if (cur || restUntil <= t || ['combat', 'boss', 'scene', 'put'].includes(kind(want))) { begin(); return; }
    }
    // друг кръг или поправен часовник: хорото се нагласява към стъпките
    if (want === 'horo' && cur?.theme === 'horo' && cur.src && !pending && (cur.dance !== dance() || t > cur.zero + 0.3 && t - fixedAt > 3)) { const off = horoAt(t) - (t - cur.zero + cur.i * horoSec(dance())); if (cur.dance !== dance() || Math.abs(off) > SLIP) { fixedAt = t; request('horo', false); return; } }
    if (cur?.theme === want && cur.src && !pending && cur.end - t < 5) {
      const k = kind(want), max = k === 'explore' ? 4 : k === 'town' ? 6 : 1e9;
      if (played >= max) { if (cur.end - t < 0.5) { cur = null; restUntil = t + (k === 'town' ? 14 : 28) + Math.random() * 18; played = 0; } }
      else request(want, true);
    }
  }
  function begin() {
    const k = kind(want); played = 0; tag++; pending = null; since = ctx.currentTime; if (loadingEl) { free(loadingEl); loadingEl = null; }
    if (cur?.el && cur.body) places.set(cur.theme, { at: cur.el.currentTime, t: since });
    let file = null;
    if (k === 'boss') { file = REC.boss[bossN++ % REC.boss.length]; } else if (k === 'title') { file = REC.title[titleN % 2]; if (!alive(file)) file = REC.title[(titleN + 1) % 2]; titleN++; }
    if (file && alive(file)) { quiet(FADE[k] || 1.5); cur = startRec(want, file); } else if (recOf(want)) requestRec(want, recOf(want)); else request(want, false);
  }
  return {
    tick,
    /** Избор на тема; delay = секунди изчакване преди смяната (срещу трептене по граници). */
    set(theme, delay = 0, beat = null) {
      if (beat) beatNow = beat;
      if (kind(theme) === 'combat' && kind(want) === 'combat') return;
      if (kind(theme) === 'combat' && spare) theme = spare.theme;
      if (theme === want) return; if (kind(theme) === 'leti' && kind(want) === 'leti' && !cur && !pending && restUntil > ctx.currentTime) { want = theme; return; } // тишината между две изсвирвания остава
      want = theme; wantAt = ctx.currentTime + delay; restUntil = 0; /* ново място: музиката му започва и насред пауза */
    },
    /** Своя песен за хорото {url, gain} или null = нашата. */
    /** drift: с колко секунди музиката на хорото изостава от стъпките. */
    info: () => ({ drift: cur?.theme === 'horo' && cur.src ? +(horoAt(ctx.currentTime) - (ctx.currentTime - cur.zero + cur.i * horoSec(dance()))).toFixed(3) : 0, dance: cur?.dance ?? null, want, now: cur?.theme || null, rec: !!cur?.el, file: cur?.file || null, at: cur?.el ? +cur.el.currentTime.toFixed(2) : null, live: live.size, resting: restUntil > ctx.currentTime, pending: pending?.theme || null }),
  };
}
