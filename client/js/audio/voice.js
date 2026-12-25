// Говор: предварително записани файлове на езика на играта → speechSynthesis → тишина. Винаги връща текста за субтитри.
import { getLang } from '../../../shared/i18n.js';
import { castHero, castMob, castNpc, linesFor, npcSex, textKey } from './cast.js';
export { textKey };
const BASE = new URL('../../assets/voice/', import.meta.url);
const NONE = Object.freeze({ text: '', id: null, dur: 0 });
const GAP = { self: 7, npc: 1.2, mob: 5 }; // мин. секунди между реплики от същия вид
const TALK = 14; // до толкова метра събеседникът се чува като до теб

export function createVoice({ getCtx, out, spatial, duck, getData, volume }) {
  const lang = getLang(), DIR = new URL(lang + '/', BASE);
  let manifest = {}, sys = [], cur = null; const bufs = new Map(), last = new Map(), when = new Map(), dead = new Set();
  const ready = fetch(new URL('manifest.json', DIR)).then((r) => (r.ok ? r.json() : {})).then((m) => { if (m && typeof m === 'object') manifest = m; }).catch(() => {});
  const synth = globalThis.speechSynthesis;
  const scan = () => { try { sys = (synth?.getVoices() || []).filter((v) => v.lang.toLowerCase().startsWith(lang)); } catch { sys = []; } };
  scan(); synth?.addEventListener?.('voiceschanged', scan);

  function stop() { const c = cur; cur = null; if (!c) return; c.done = true; clearTimeout(c.timer); if (c.src) { const n = getCtx().currentTime; c.g.gain.setTargetAtTime(0, n, 0.012); try { c.src.stop(n + 0.06); } catch { /* не е започнал */ } } else synth?.cancel(); duck(0); }
  function finish(c) { c.nodes?.forEach((n) => n.disconnect()); c.nodes = null; if (c.done) return; c.done = true; clearTimeout(c.timer); if (cur === c) { cur = null; duck(0); } }
  async function load(file) {
    if (bufs.has(file)) { const b = bufs.get(file); bufs.delete(file); bufs.set(file, b); return b; }
    const r = await fetch(new URL(file, DIR)); if (!r.ok) throw new Error(r.status);
    const b = await getCtx().decodeAudioData(await r.arrayBuffer()); bufs.set(file, b); if (bufs.size > 24) bufs.delete(bufs.keys().next().value); return b;
  }
  /** Събеседникът и героят са отпред и с пълна сила; чудовищата звучат от мястото си. */
  function place(pos, front) { const s = spatial(pos, 18); return front && s.d < TALK ? { g: 1, pan: s.pan * 0.2 } : { g: s.g, pan: s.pan * 0.6 }; }
  /** Пуска реплика: файл → говор на системата → тишина. front = разговор: музиката и ефектите се отдръпват повече. */
  function utter(text, keys, { sex = 'm', pitch = 1, rate = 1, pos = null, front = true }) {
    stop(); const ctx = getCtx(), c = (cur = { done: false }), pickFile = () => keys.map((k) => manifest[k]).find((f) => f && !dead.has(f));
    const other = () => { if (!c.done) tts(c, text, sex, pitch, rate, pos, front); };
    const play = (file) => load(file).then((b) => {
      if (c.done) return; const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), sp = place(pos, front);
      s.buffer = b; g.gain.value = sp.g; p.pan.value = sp.pan; s.connect(g).connect(p).connect(out()); c.src = s; c.g = g; c.nodes = [s, g, p]; s.onended = () => finish(c); s.start(); duck(front ? 2 : sp.g > 0.3 ? 1 : 0);
    }).catch(() => { dead.add(file); other(); });
    if (!ctx) { finish(c); return; }
    const file = pickFile(); if (file) play(file); else ready.then(() => { if (c.done) return; const f = pickFile(); if (f) play(f); else other(); });
  }
  function tts(c, text, sex, pitch, rate, pos, front) {
    const vol = volume() * place(pos, front).g;
    if (!synth || !sys.length || !globalThis.SpeechSynthesisUtterance || vol < 0.02) { finish(c); return; }
    const male = (v) => /ivan|иван|borislav|dimitar|david|george|guy|daniel|male\b/i.test(v.name) && !/female/i.test(v.name), v = sys.find((x) => male(x) === (sex !== 'f')) || sys[0], fits = male(v) === (sex !== 'f');
    const parts = text.match(/[^.!?…]+[.!?…]*\s*/g) || [text]; let left = parts.length; // Chrome реже дълги изречения
    for (const part of parts) { const u = new SpeechSynthesisUtterance(part.trim()); u.voice = v; u.lang = v.lang; u.volume = Math.min(1, vol); u.pitch = Math.max(0.1, Math.min(2, pitch * (fits ? 1 : sex === 'f' ? 1.45 : 0.7))); u.rate = Math.max(0.5, Math.min(1.6, rate)); u.onend = u.onerror = () => { if (--left <= 0) finish(c); }; synth.speak(u); }
    duck(front ? 2 : 1); c.timer = setTimeout(() => finish(c), 4000 + text.length * 120); // някои браузъри не пращат onend
  }
  function pick(list, key, first) { if (!list.length) return null; const p = last.get(key), pool = list.length > 1 ? list.filter((v) => v.id !== p) : list, v = (p === undefined && first) || pool[Math.floor(Math.random() * pool.length)]; last.set(key, v.id); return v; }

  return {
    speak({ who, def, race, sex, when: w, pos } = {}) {
      const D = getData(); if (!D?.VOICE || !w) return NONE;
      const npc = who === 'npc' ? D.NPCS?.[def] : null; if (npc) { sex = npcSex(npc); race = npc.race; } sex = sex === 'f' ? 'f' : 'm';
      const now = performance.now() / 1000, gk = who === 'mob' ? 'mob' + def + w : who === 'self' ? 'self' + w : 'npc' + def;
      if (now - (when.get(gk) ?? -99) < (GAP[who] || 1)) return NONE;
      const { own, common } = linesFor(D, { who, def, race, sex, when: w }), [glas] = who === 'mob' ? castMob(def, sex) : who === 'self' ? castHero(race, sex) : npc ? castNpc(npc) : castHero('slav', sex);
      // първата дума на всеки NPC е поздравът, изписан в прозореца му; после се редуват и останалите
      const hello = npc?.greeting && ['greet', 'quest', 'vendor'].includes(w) ? { id: textKey(npc.greeting, sex), text: npc.greeting } : null;
      const list = who === 'self' ? (own.length && (!common.length || Math.random() > 0.35) ? own : common) : own.length ? own : hello ? [hello, ...common] : common;
      const v = pick(list, gk, hello); if (!v) return NONE;
      if (when.size > 300) when.clear(); when.set(gk, now);
      // репликите на героя не прекъсват чужда реч; фоновите („idle“) също
      if (!(cur && (who === 'self' || w === 'idle'))) utter(v.text, [`${v.id}@${glas}`, v.id], { sex, front: who !== 'mob', pos: who === 'self' ? null : pos, pitch: who === 'mob' ? 0.75 : 1, rate: 1 });
      return { text: v.text, id: v.id, dur: 900 + v.text.length * 70 };
    },
    say(text, { sex = 'm', rate = 1, pos = null } = {}) { if (!text) return NONE; text = String(text).trim(); utter(text, [textKey(text, sex), textKey(text)], { sex, rate, pos }); return { text, id: null, dur: 900 + text.length * 70 }; },
    stop, status: () => ({ lang, files: Object.keys(manifest).length, tts: sys.map((v) => v.name), speaking: !!cur, recorded: !!cur?.src }),
  };
}
