// Първите 30 минути: яйцето, излюпването, името на змейчето и полетът. Поръките са в data/quests/nachalo.js, местата в shared/nachalo.js.
import { QUESTS } from '../../shared/data/quests.js';
import { spotOf, OGAN } from '../../shared/nachalo.js';
import { STARTS } from '../../shared/data/starts.js';
import { POIS_ } from './refs.js';
import { own, isInt } from './util.js';
import { NAME_RE } from './accounts.js';
import { tx } from './text.js';

/** Цветът е изненада: 0–4 по 19 на сто, 5 (сняг) 5 на сто. r: случайно 0..1. */
export const drawTint = (r) => (r >= 0.95 ? 5 : Math.min(4, Math.max(0, Math.floor(r / 0.19))));
export const TINTS = 6, RENAME_MS = 24 * 3600e3;
const WAIT_NAME = 45e3, SEE = 14e3; // колко чака змеицата за името; колко трае първото гледане
const DAY_RE = /^\d{4}-\d\d-\d\d$/;
/** Денят по българско време: по него ще расте змейчето. */
export const sofiaDay = (ms) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms); } catch { return new Date(ms).toISOString().slice(0, 10); } };
/** Име като на герой: само кирилица или само латиница, първата буква главна. */
export const zmeyName = (v) => { const n = typeof v === 'string' && v.length <= 40 ? v.trim().normalize('NFC') : ''; return NAME_RE.test(n) ? n[0].toUpperCase() + n.slice(1).toLowerCase() : null; };
/** Записаното или донесеното → чисто змейче или null. */
export function cleanZmeyche(raw, now) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !isInt(raw.tint, 0, TINTS - 1)) return null;
  const past = (v) => (Number.isFinite(v) ? Math.min(now, Math.max(0, Math.floor(v))) : 0);
  return { name: zmeyName(raw.name), tint: raw.tint, born: past(raw.born), stage: 0, days: isInt(raw.days, 1, 1e4) ? raw.days : 1, lastDay: typeof raw.lastDay === 'string' && DAY_RE.test(raw.lastDay) ? raw.lastDay : sofiaDay(past(raw.born)), at: past(raw.at), hide: raw.hide === true };
}
/** Героят е създаден с гръбнака: за него той е задължителен, за другите го няма. */
export const onSpine = (p) => p.quests.active.some((a) => own(QUESTS, a.id)?.spine) || p.quests.done.some((id) => own(QUESTS, id)?.spine);
/** Първата поръка за ново начало или null. */
export const firstQuest = (start) => { const id = own(STARTS, start)?.first; return id && own(QUESTS, id) ? id : null; };
const LINE = Object.values(QUESTS).filter((q) => q.spine), need = (o) => o.count || 1;

export function installZmeyche(G) {
  const { world } = G, save0 = G.toSave;
  G.toSave = (p) => ({ ...save0(p), zmeyche: p.zmeyche });
  const scene = G.scene = (p, id, ms) => world.send(p, { t: 'ev', list: [{ k: 'scena', id, ms }] });
  const say = (p, q, f) => world.send(p, { t: 'ev', list: [{ k: 'duma', q, f }] });
  G.zmeySelf = (p) => { const z = p.zmeyche; return z ? { name: z.name, tint: z.tint, born: z.born, stage: z.stage, days: z.days, hide: z.hide } : null; };
  G.zmeySnap = (p) => { const z = p.zmeyche; return z && !z.hide ? { n: z.name, c: z.tint, s: z.stage } : null; };

  /** Дава поръка без разговор: следващата от гръбнака. */
  function begin(p, id) {
    if (p.quests.active.some((a) => a.id === id) || p.quests.done.includes(id)) return;
    p.quests.active.push({ id, progress: QUESTS[id].objectives.map(() => 0), ready: false }); p.questVer++; world.dirty(p, 'quests');
    world.toast(p, tx('Нова задача: {quest}', { quest: ['QUESTS', id] }), 'quest'); say(p, id, 'text');
  }
  G.zmeyEnter = (p) => {
    p.zmeyche = cleanZmeyche(G.chars.get(p.charId)?.zmeyche ?? p.zmeyche, world.now); p.yaytse = null; p.nestAt = 0; p.ogan = 0; p.later = false; p.awake = p.fireAt = 0; p.loading = world.now + 25e3; // бавна машина: враговете чакат, докато клиентът тръгне
    if (onSpine(p) && !p.quests.active.some((a) => QUESTS[a.id].spine)) { const q = LINE.find((x) => !p.quests.done.includes(x.id)); if (q && (q.auto && q.id !== 'q_n_senkya')) begin(p, q.id); } // записът е между две поръки
  };
  /** След „welcome“: сцената на новия герой. */
  G.zmeyWelcome = (p) => { const a = p.quests.active.find((x) => x.id === firstQuest(p.start)); if (a && !a.progress[0]) scene(p, 'n_nachalo', 9000); };

  // ---------- яйце, излюпване, полет (2 пъти в секунда)
  const prior = (q, a, i) => q.objectives.slice(0, i).every((o, j) => (a.progress[j] || 0) >= need(o));
  const got = (p, a, i, n = 1) => { a.progress[i] = n; world.dirty(p, 'quests'); G.refreshQuests(p); };
  function hatch(p) {
    if (!p.zmeyche) { // тегли се веднъж и е на диска преди сцената: излизане, влизане или срив не дават втори опит
      p.zmeyche = cleanZmeyche({ tint: drawTint(G.chance()), born: world.now, lastDay: sofiaDay(world.now) }, world.now);
      if (!p.bot) { G.heroPack(p, true); try { Promise.resolve(G.save(G.official)).catch((e) => console.error('Змейчето още не е записано:', e.message)); } catch (e) { console.error('Змейчето още не е записано:', e.message); } }
    }
    p.later = false; p.awake = world.now; world.dirty(p, 'zmeyche'); scene(p, 'n_izlyupvane', 9000); world.toast(p, tx('Излюпи се!'), 'level');
  }
  const near = (p, o) => { const c = spotOf(o, POIS_); return Math.hypot(p.x - c.x, p.z - c.z) < (c.radius || o.r); };
  G.zmeyTick = (p) => {
    let egg = null;
    if (!p.ride && !p.dungeon) for (const a of [...p.quests.active]) {
      const q = QUESTS[a.id]; let mine = q.objectives.some((o, i) => o.kind === 'take' && a.progress[i] >= 1) || q.objectives.some((o) => o.hold);
      if (mine) { if (q.objectives.every((o, i) => o.hold ? a.progress[i] >= 1 : true) && Math.hypot(p.x - OGAN.x, p.z - OGAN.z) < 8) p.ogan = 1; else if (q.objectives.some((o, i) => o.kind === 'defend' && a.progress[i] > 0)) p.ogan = 1; egg = p.ogan ? 'ogan' : 'nosi'; }
      if (q.objectives[0].kind === 'hatch' && !a.progress[0]) egg = 'ogan';
      if (p.dead || a.ready) continue;
      q.objectives.forEach((o, i) => {
        if (a.progress[i] >= need(o) || o.after && !prior(q, a, i)) return;
        if (o.kind === 'take') { const c = POIS_[o.poi], in_ = Math.hypot(p.x - c.x, p.z - c.z) < c.radius && p.y >= (c.up ?? -1e9); if (!in_) p.nestAt = 0; else if (!p.nestAt) p.nestAt = world.now; else if (world.now - p.nestAt >= o.sec * 1000) { p.nestAt = 0; p.ogan = 0; got(p, a, i); world.toast(p, tx('Яйцето е топло и бие в ръцете ти.'), 'level'); } }
        else if (p.combatUntil > world.now) p.fireAt = 0;
        else if (o.kind === 'hatch') { if (!near(p, o)) p.fireAt = 0; else if (!p.fireAt) p.fireAt = world.now; else if (world.now - p.fireAt >= 3000) { p.fireAt = 0; egg = null; got(p, a, i); hatch(p); } }
        else if (o.kind === 'polet' && near(p, o)) { p.awake ||= world.now - SEE; const t = world.now - p.awake; if (t >= SEE && (p.zmeyche?.name || p.later || t >= WAIT_NAME)) { const ms = G.poletStart(p); if (ms) { got(p, a, i); scene(p, 'n_polet', ms); } } } // брои се от тръгването: прекъсната връзка не го връща
      });
    }
    if (egg !== p.yaytse) { p.yaytse = egg; world.dirty(p, 'yaytse'); }
    // поръките без разговор завършват сами
    if (!p.dead && !p.ride) for (const a of [...p.quests.active]) { const q = QUESTS[a.id]; if (!q.auto || !a.ready) continue; say(p, q.id, 'done'); G.finishQuest(p, q, a, []); if (q.next) begin(p, q.next); }
  };

  G.on('zmeyche', { state: 'game', dead: true }, (s, m) => {
    const p = s.player, z = p.zmeyche; if (!z) return s.error(tx('Още нямаш змейче.'), 'zmeyche');
    if (m.op === 'later') { p.later = true; return; }
    if (m.op === 'hide' || m.op === 'show') { z.hide = m.op === 'hide'; world.dirty(p, 'zmeyche'); return; }
    if (m.op !== 'name') return;
    const name = zmeyName(m.name); if (!name) return s.error(tx('Името е от 2 до 16 букви, само на кирилица или само на латиница.'), 'zmeyche');
    if (name === z.name) return;
    if (z.name && world.now - z.at < RENAME_MS) return s.error(tx('Името на змейчето се сменя веднъж на ден.'), 'zmeyche');
    z.name = name; z.at = world.now; world.dirty(p, 'zmeyche'); world.toast(p, tx('{name} вдигна глава. Това е името му.', { name }), 'level');
  });
}
