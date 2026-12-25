// Български говор: предварително записани файлове → speechSynthesis (bg) → тишина. Винаги връща текста за субтитри.
import { hashStr } from './dsp.js';
const BASE = new URL('../../assets/voice/', import.meta.url);
/** Ключ в manifest.json за произволен текст (куест, поздрав). Същото изчислява tools/voice/extract.mjs. */
export const textKey = (text, sex = 'm') => 't:' + hashStr(text).toString(36) + (sex === 'f' ? '@f' : '');
const NONE = Object.freeze({ text: '', id: null, dur: 0 });
const RACE = { zmey: 0.88, samodiva: 1.12, romei: 1.04, thracian: 0.97 };
const GAP = { self: 7, npc: 1.2, mob: 5 }; // мин. секунди между реплики от същия вид

export function createVoice({ getCtx, out, spatial, duck, getData, volume }) {
  let manifest = {}, bg = [], cur = null; const bufs = new Map(), last = new Map(), when = new Map(), dead = new Set();
  fetch(new URL('manifest.json', BASE)).then((r) => (r.ok ? r.json() : {})).then((m) => { if (m && typeof m === 'object') manifest = m; }).catch(() => {});
  const synth = globalThis.speechSynthesis;
  const scan = () => { try { bg = (synth?.getVoices() || []).filter((v) => /^bg/i.test(v.lang)); } catch { bg = []; } };
  scan(); synth?.addEventListener?.('voiceschanged', scan);

  function stop() { const c = cur; cur = null; if (!c) return; c.done = true; clearTimeout(c.timer); if (c.src) { try { c.src.stop(); } catch { /* не е започнал */ } } else synth?.cancel(); duck(false); }
  function finish(c) { if (c.done) return; c.done = true; clearTimeout(c.timer); c.nodes?.forEach((n) => n.disconnect()); if (cur === c) { cur = null; duck(false); } }
  async function load(file) {
    if (bufs.has(file)) { const b = bufs.get(file); bufs.delete(file); bufs.set(file, b); return b; }
    const r = await fetch(new URL(file, BASE)); if (!r.ok) throw new Error(r.status);
    const b = await getCtx().decodeAudioData(await r.arrayBuffer()); bufs.set(file, b); if (bufs.size > 24) bufs.delete(bufs.keys().next().value); return b;
  }
  /** Пуска реплика: file → TTS → тишина. */
  function utter(text, keys, { sex = 'm', pitch = 1, rate = 1, pos = null }) {
    stop(); const ctx = getCtx(), c = (cur = { done: false }), file = keys.map((k) => manifest[k]).find((f) => f && !dead.has(f));
    if (ctx && file) {
      load(file).then((b) => {
        if (c.done) return; const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), sp = spatial(pos, 14);
        s.buffer = b; g.gain.value = sp.g; p.pan.value = sp.pan * 0.7; s.connect(g).connect(p).connect(out()); c.src = s; c.nodes = [s, g, p]; s.onended = () => finish(c); s.start(); duck(true);
      }).catch(() => { dead.add(file); if (!c.done) tts(c, text, sex, pitch, rate, pos); });
    } else tts(c, text, sex, pitch, rate, pos);
  }
  function tts(c, text, sex, pitch, rate, pos) {
    const vol = volume() * spatial(pos, 14).g;
    if (!synth || !bg.length || !globalThis.SpeechSynthesisUtterance || vol < 0.02) { finish(c); return; }
    const male = (v) => /ivan|иван|borislav|dimitar|male\b/i.test(v.name) && !/female/i.test(v.name), v = bg.find((x) => male(x) === (sex !== 'f')) || bg[0], fits = male(v) === (sex !== 'f');
    const parts = text.match(/[^.!?…]+[.!?…]*\s*/g) || [text]; let left = parts.length; // Chrome реже дълги изречения
    for (const part of parts) { const u = new SpeechSynthesisUtterance(part.trim()); u.voice = v; u.lang = v.lang; u.volume = Math.min(1, vol); u.pitch = Math.max(0.1, Math.min(2, pitch * (fits ? 1 : sex === 'f' ? 1.45 : 0.7))); u.rate = Math.max(0.5, Math.min(1.6, rate)); u.onend = u.onerror = () => { if (--left <= 0) finish(c); }; synth.speak(u); }
    duck(true); c.timer = setTimeout(() => finish(c), 4000 + text.length * 120); // някои браузъри не пращат onend
  }
  function pick(list, key) { if (!list.length) return null; const p = last.get(key), pool = list.length > 1 ? list.filter((v) => v.id !== p) : list, v = pool[Math.floor(Math.random() * pool.length)]; last.set(key, v.id); return v; }

  return {
    speak({ who, def, race, sex, when: w, pos } = {}) {
      const D = getData(); if (!D?.VOICE || !w) return NONE;
      const npc = who === 'npc' ? D.NPCS?.[def] : null; sex ||= npc?.voice?.sex || npc?.look?.sex || 'm'; race ||= npc?.race;
      const now = performance.now() / 1000, gk = who === 'mob' ? 'mob' + def + w : who === 'self' ? 'self' + w : 'npc' + def;
      if (now - (when.get(gk) ?? -99) < (GAP[who] || 1)) return NONE;
      const all = Object.values(D.VOICE).filter((v) => v.when === w && (!v.sex || v.sex === sex));
      let list = who === 'npc' ? all.filter((v) => v.npc === def) : who === 'mob' ? all.filter((v) => v.mob === def) : [];
      if (!list.length && who !== 'mob') { const g = all.filter((v) => !v.npc && !v.mob); list = g.filter((v) => v.race && v.race === race); if (!list.length || (who === 'self' && Math.random() < 0.35)) { const c = g.filter((v) => !v.race); if (c.length) list = c; } }
      // без собствена реплика: поздравът на героя
      const v = list.length ? pick(list, gk) : npc?.greeting && ['greet', 'quest', 'vendor'].includes(w) ? { id: textKey(npc.greeting, sex), text: npc.greeting } : null; if (!v) return NONE;
      if (when.size > 300) when.clear(); when.set(gk, now);
      // репликите на героя не прекъсват чужда реч; фоновите („idle“) също
      if (!(cur && (who === 'self' || w === 'idle'))) utter(v.text, [v.id + '@' + sex, v.id], { sex, pos: who === 'self' ? null : pos, pitch: (npc?.voice?.pitch || 1) * (who === 'mob' ? 0.75 : RACE[race] || 1), rate: (npc?.voice?.rate || 1) * (who === 'mob' ? 0.92 : 1) });
      return { text: v.text, id: v.id, dur: 900 + v.text.length * 65 };
    },
    say(text, { sex = 'm', pitch = 1, rate = 1, pos = null } = {}) { if (!text) return NONE; utter(String(text), [textKey(text, sex), textKey(text)], { sex, pitch, rate, pos }); return { text, id: null, dur: 900 + text.length * 65 }; },
    stop, status: () => ({ files: Object.keys(manifest).length, tts: bg.map((v) => v.name), speaking: !!cur }),
  };
}
