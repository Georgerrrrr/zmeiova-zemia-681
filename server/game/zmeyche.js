// Първите 30 минути: яйцето, излюпването, името на змейчето и полетът. Поръките са в data/quests/nachalo.js, местата в shared/nachalo.js.
import { QUESTS } from '../../shared/data/quests.js';
import { KOPIE, OGAN, SARTSE, TOPLO, sartse, spotOf, tiho, toplina } from '../../shared/nachalo.js';
import { STARTS } from '../../shared/data/starts.js';
import { POIS_ } from './refs.js';
import { FALLEN, spineZ } from '../../shared/rebra.js';
import { footAt } from '../../shared/world.js';
import { own, isInt } from './util.js';
import { NAME_RE } from './accounts.js';
import { sofiaDay } from '../../shared/dni.js';
import { cleanDni, daysOf, installDni, stageOf } from './dni.js';
import { tx } from './text.js';
import { ETAPI } from '../../shared/data/zmeyche.js';

/** Цветът е изненада: 0–4 по 19 на сто, 5 (сняг) 5 на сто. r: случайно 0..1. */
export const drawTint = (r) => (r >= 0.95 ? 5 : Math.min(4, Math.max(0, Math.floor(r / 0.19))));
export const TINTS = 6, RENAME_MS = 24 * 3600e3;
const WAIT_NAME = 45e3, SEE = 14e3; // колко чака змеицата за името; колко трае първото гледане
/** Име като на герой: само кирилица или само латиница, първата буква главна. */
export const zmeyName = (v) => { const n = typeof v === 'string' && v.length <= 40 ? v.trim().normalize('NFC') : ''; return NAME_RE.test(n) ? n[0].toUpperCase() + n.slice(1).toLowerCase() : null; };
/** Записаното или донесеното → чисто змейче или null. */
export function cleanZmeyche(raw, now) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !isInt(raw.tint, 0, TINTS - 1)) return null;
  const past = (v) => (Number.isFinite(v) ? Math.min(now, Math.max(0, Math.floor(v))) : 0);
  const born = past(raw.born), q = cleanProba(raw.proba), z = { name: zmeyName(raw.name), tint: raw.tint, born, at: past(raw.at), hide: raw.hide === true, ...(raw.ezda === true ? { ezda: true } : {}), ...cleanDni(raw, born, now), ...(q ? { proba: q } : {}) }; if (q) z.stage = stageOf(daysOf(z)); return z;
}
/** Пробата на домакина стои отделно от истинското: days и tint (null: истинските), ezda: гледал ли е първото качване, dar: змейчето е само за проба. */
function cleanProba(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null; const q = { days: isInt(r.days, 1, 1e4) ? r.days : null, tint: isInt(r.tint, 0, TINTS - 1) ? r.tint : null, ezda: r.ezda === true, dar: r.dar === true }; return q.days || q.tint !== null || q.dar ? q : null;
}
/** Героят е създаден с гръбнака: за него той е задължителен, за другите го няма. */
export const onSpine = (p) => p.quests.active.some((a) => own(QUESTS, a.id)?.spine) || p.quests.done.some((id) => own(QUESTS, id)?.spine);
/** Първата поръка за ново начало или null. */
export const firstQuest = (start) => { const id = own(STARTS, start)?.first; return id && own(QUESTS, id) ? id : null; };
const LINE = Object.values(QUESTS).filter((q) => q.spine), need = (o) => o.count || 1;

export function installZmeyche(G) {
  const { world } = G, save0 = G.toSave; installDni(G);
  G.toSave = (p) => ({ ...save0(p), zmeyche: p.zmeyche, ...(p.rodHide ? { rodHide: true } : {}) });
  const scene = G.scene = (p, id, ms) => world.send(p, { t: 'ev', list: [{ k: 'scena', id, ms }] });
  const say = (p, q, f) => world.send(p, { t: 'ev', list: [{ k: 'duma', q, f }] });
  G.zmeySelf = (p) => { const z = p.zmeyche; return z ? { name: z.name, tint: z.proba?.tint ?? z.tint, born: z.born, stage: z.stage, days: daysOf(z), hide: z.hide, ...(z.proba ? { proba: { days: z.days, dar: z.proba.dar } } : {}), ...G.zmeyMore(z) } : null; };
  G.zmeySnap = (p) => { const z = p.zmeyche; return z && (!z.hide || p.yz) ? { n: z.name, c: z.proba?.tint ?? z.tint, s: z.stage, r: z.top[0] || null, o: z.nakit } : null; };

  /** Маха пробата: остава истинското змейче с истинските му дни, а даденото само за проба си отива. */
  function istina(p) { const z = p.zmeyche; if (z.proba.dar) p.zmeyche = null; else { delete z.proba; z.stage = stageOf(z.days); } }
  const PROBA = {
    dai(s, p, m) { if (p.zmeyche) return s.error(tx('Вече имаш змейче.'), 'zmeyche'); if (!isInt(m.tint, 0, TINTS - 1)) return; p.zmeyche = cleanZmeyche({ tint: m.tint, born: world.now, lastDay: sofiaDay(world.now), proba: { dar: true, days: 1 } }, world.now); },
    tsvyat(s, p, m, q) { if (isInt(m.tint, 0, TINTS - 1)) q().tint = m.tint; },
    den(s, p, m, q) { const d = daysOf(p.zmeyche); q().days = Math.min(1e4, d + 1); },
    golyam(s, p, m, q) { const d = Math.max(daysOf(p.zmeyche), Object.values(ETAPI).at(-1).day); q().days = d; },
    bebe(s, p, m, q) { q().days = 1; },
    istina(s, p) { if (p.zmeyche.proba) istina(p); },
    kachi(s, p) { if (p.yz) return s.error(tx('Първо слез от змея.'), 'yazdi'); G.ezdaKachi(s, true); },
  };
  /** Помощник за домакина (админ панел, „Змейче“). Пипа само z.proba на собствения му герой; правото вече е проверено в admin.js. */
  G.zmeyProba = (s, p, m) => {
    if (G.official) return s.error(tx('В официалния свят змейчето расте само с грижа.')); const f = typeof m.what === 'string' && own(PROBA, m.what); if (!f) return;
    if (m.what !== 'dai' && !p.zmeyche) return s.error(tx('Още нямаш змейче.'), 'zmeyche'); const was = p.zmeyche?.stage;
    f(s, p, m, () => (p.zmeyche.proba ||= { days: null, tint: null, ezda: false, dar: false })); const z = p.zmeyche; if (z) z.stage = stageOf(daysOf(z));
    world.dirty(p, 'zmeyche', 'rod', 'den'); if (z && was !== undefined && z.stage !== was) world.toast(p, tx('Змейчето вече е: {stage}.', { stage: ['ETAPI', 'e' + z.stage] }), 'level');
  };

  /** Дава поръка без разговор: следващата от гръбнака. */
  function begin(p, id) {
    if (p.quests.active.some((a) => a.id === id) || p.quests.done.includes(id)) return;
    p.quests.active.push({ id, progress: QUESTS[id].objectives.map(() => 0), ready: false }); p.questVer++; world.dirty(p, 'quests');
    world.toast(p, tx('Нова задача: {quest}', { quest: ['QUESTS', id] }), 'quest'); say(p, id, 'text');
  }
  G.zmeyEnter = (p) => {
    p.rodHide = G.chars.get(p.charId)?.rodHide === true; p.zmeyche = cleanZmeyche(G.chars.get(p.charId)?.zmeyche ?? p.zmeyche, world.now); if (p.zmeyche?.proba && (G.official || !p.session?.admin)) istina(p); p.yaytse = null; p.nestAt = 0; p.ogan = 0; p.later = false; p.awake = p.fireAt = 0; p.put = p.step = p.dni = null; p.stopAt = p.gusts = 0; p.warmAt = world.now; p.loading = world.now + 25e3; // бавна машина: враговете чакат, докато клиентът тръгне
    if (!p.zmeyche) p.quests.done = p.quests.done.filter((id) => id !== 'q_n_dar'); // змейчето е изгубено (по-стар сървър, без копие): Тамира пак има яйце за него
    // от времето преди „Пътят на яйцето“: който е стигнал по-напред, не се връща заради новите стъпки
    const D = p.quests.done, past = LINE.findLastIndex((q) => D.includes(q.id) || p.quests.active.some((a) => a.id === q.id)); LINE.slice(0, Math.max(0, past)).forEach((q) => { if (!D.includes(q.id)) D.push(q.id); });
    p.quests.active = p.quests.active.filter((a) => !QUESTS[a.id].spine || !D.includes(a.id));
    for (const a of p.quests.active) { const l = QUESTS[a.id].objectives; if (QUESTS[a.id].spine || a.id === 'q_n_dar') l.forEach((o, i) => { if (l.some((x, j) => j > i && x.after && !x.loose && a.progress[j] > 0)) a.progress[i] = need(o); }); }
    if (onSpine(p) && !p.quests.active.some((a) => QUESTS[a.id].spine)) { const q = LINE.find((x) => !p.quests.done.includes(x.id)); if (q && (q.auto && q.id !== 'q_n_senkya')) begin(p, q.id); } // записът е между две поръки
  };
  /** След „welcome“: сцената на новия герой. */
  G.zmeyWelcome = (p) => { const a = p.quests.active.find((x) => x.id === firstQuest(p.start)); if (a && !a.progress[0]) scene(p, 'n_nachalo', 9000); };

  // ---------- яйце, излюпване, полет (2 пъти в секунда)
  const prior = (q, a, i) => q.objectives.slice(0, i).every((o, j) => (a.progress[j] || 0) >= need(o));
  const got = (p, a, i, n = 1) => { a.progress[i] = n; world.dirty(p, 'quests'); G.refreshQuests(p); };
  function hatch(p) {
    if (!p.zmeyche || p.zmeyche.proba?.dar) { // тегли се веднъж и е на диска преди сцената: излизане, влизане или срив не дават втори опит
      p.zmeyche = cleanZmeyche({ tint: drawTint(G.chance()), born: world.now, lastDay: sofiaDay(world.now) }, world.now);
      if (!p.bot) { G.heroPack(p, true); try { Promise.resolve(G.save(G.official)).catch((e) => console.error('Змейчето още не е записано:', e.message)); } catch (e) { console.error('Змейчето още не е записано:', e.message); } }
    }
    p.later = false; p.awake = world.now; world.dirty(p, 'zmeyche', 'rod'); scene(p, 'n_izlyupvane', 9000); world.toast(p, tx('Излюпи се!'), 'level');
  }
  const near = (p, o) => { const c = spotOf(o, POIS_); return Math.hypot(p.x - c.x, p.z - c.z) < (c.radius || o.r); };
  /** Случка по пътя на яйцето, само за този играч: рисуването и звукът я чакат. */
  const put = (p, w, n, c = p) => world.send(p, { t: 'ev', list: [{ k: 'put', w, n, x: c.x, z: c.z }] });
  const push = (p, c, w, n) => { world.place(p, c.x, footAt(c.x, c.z, 9), c.z); p.step = null; put(p, w, n, c); };
  /** Стъпките до яйцето: люспи, сърцето, копието, огнищата. Нито една не наранява и не връща напредък. */
  const STEP = {
    lyuspi(p, o, a, i, n) { const c = spotOf(o, POIS_, n); if (Math.hypot(p.x - c.x, p.z - c.z) >= c.radius) return; got(p, a, i, n + 1); put(p, 'lyuspa', n, c); world.toast(p, n + 1 < need(o) ? tx('Люспата пари. Напред проблясва друга.') : tx('Последната люспа. Следата води към Ребрата.'), 'info'); },
    sartse(p, o, a, i, n) {
      const c = SARTSE.stops[n + 1], from = SARTSE.stops[n], u = sartse(world.now); if (Math.hypot(p.x - c.x, p.z - c.z) < c.r) { p.gusts = 0; got(p, a, i, n + 1); return put(p, 'udar', n + 1, c); }
      if (u.lit || u.k < 0.1 || p.x < from.x + from.r || p.x > FALLEN.x || Math.abs(p.z - from.z) > SARTSE.half) return;
      // бавен компютър или бавни пръсти: след два неуспеха вятърът духа веднъж на удар и връща само две крачки, та всеки минава
      const soft = (p.gusts || 0) >= 2; if (soft && p.gustAt === u.beat) return; p.gustAt = u.beat; p.gusts = (p.gusts || 0) + 1; const x = Math.max(from.x, p.x - 2);
      push(p, soft ? { x, z: spineZ(x) } : from, 'vyatar', n); world.toast(p, tx('Вятърът те върна. Изчакай ребрата да светнат.'), 'info');
    },
    kopie(p, o, a, i) {
      if (!tiho(p)) { p.step = null; p.stopAt = 0; return; } const s = p.step, t = world.now; p.step = { x: p.x, z: p.z, t }; const d = s ? Math.hypot(p.x - s.x, p.z - s.z) : 0;
      if (s && t > s.t && d / (t - s.t) * 1000 > KOPIE.fast) { p.stopAt = 0; push(p, KOPIE.back, 'plashi', 0); return world.toast(p, tx('Тичането я плаши. Върви бавно.'), 'info'); }
      if (Math.hypot(p.x - KOPIE.x, p.z - KOPIE.z) > KOPIE.reach || p.y < KOPIE.y - 1 || d > 0.8) p.stopAt = 0; else if (!p.stopAt) p.stopAt = t; else if (t - p.stopAt >= KOPIE.hold) { p.stopAt = 0; got(p, a, i); put(p, 'kopie', 0, KOPIE); world.toast(p, tx('Копието излезе. Тя наведе глава.'), 'info'); }
    },
    toplo(p, o, a, i, n) {
      if (Math.hypot(p.x - OGAN.x, p.z - OGAN.z) < 9) { p.stopAt = 0; p.warmAt = world.now; got(p, a, i, need(o)); return world.toast(p, tx('Огънят стопли яйцето. Остани до него.'), 'info'); } // големият огън гори: право при него също е вярно
      const c = spotOf(o, POIS_, n); if (Math.hypot(p.x - c.x, p.z - c.z) >= c.radius) p.stopAt = 0; else if (!p.stopAt) p.stopAt = world.now; else if (world.now - p.stopAt >= TOPLO.stop) { p.stopAt = 0; p.warmAt = world.now; got(p, a, i, n + 1); put(p, 'ognishte', n, c); world.toast(p, tx('Огнището пламна. Яйцето изписука.'), 'info'); } },
  };
  /** Какво да се рисува по пътя: {k, n, t, h} или null. */
  function putOf(p, egg) {
    if (p.ride || p.dungeon) return null;
    for (const a of p.quests.active) { const q = QUESTS[a.id]; for (let i = 0; i < q.objectives.length; i++) {
      const o = q.objectives[i], n = a.progress[i] || 0, h = p.stopAt || null; if (o.kind === 'toplo') { if (egg === 'nosi') return { k: 'toplo', n, t: p.warmAt, h }; continue; }
      if (n >= need(o)) continue; if (o.kind === 'kopie') return { k: 'kopie', n: tiho(p) ? 1 : 0, t: null, h }; if (o.kind === 'lyuspi' || o.kind === 'sartse') return { k: o.kind, n, t: null, h: null }; if (o.kind === 'take') return { k: 'take', n: 0, t: null, h: p.nestAt || null }; break;
    } }
    return null;
  }
  const cold = (p, on) => { const has = p.auras.find((x) => x.aura === 'n_stud'); if (!on) return has && world.combat.removeAura(p, 'n_stud'); if (!has) world.toast(p, tx('Яйцето изстина. Намери огнище.'), 'info'); if (!has || has.until - world.now < 1500) world.combat.addAura(p, p, 'n_stud'); };
  G.zmeyTick = (p) => {
    let egg = null;
    if (!p.ride && p.yz !== 2 && !p.dungeon) for (const a of [...p.quests.active]) {
      const q = QUESTS[a.id]; let mine = q.objectives.some((o, i) => o.kind === 'take' && a.progress[i] >= 1) || q.objectives.some((o) => o.hold);
      if (mine) { if (q.objectives.every((o, i) => o.hold ? a.progress[i] >= need(o) : true) && Math.hypot(p.x - OGAN.x, p.z - OGAN.z) < 8) p.ogan = 1; else if (q.objectives.some((o, i) => o.kind === 'defend' && a.progress[i] > 0)) p.ogan = 1; egg = p.ogan ? 'ogan' : 'nosi'; }
      if (q.objectives[0].kind === 'hatch' && !a.progress[0]) egg = 'ogan';
      if (p.dead || a.ready) continue;
      q.objectives.forEach((o, i) => {
        if (a.progress[i] >= need(o) || o.after && !prior(q, a, i)) return;
        if (Object.hasOwn(STEP, o.kind)) STEP[o.kind](p, o, a, i, a.progress[i] || 0);
        else if (o.kind === 'take') { const c = POIS_[o.poi], in_ = Math.hypot(p.x - c.x, p.z - c.z) < c.radius && p.y >= (c.up ?? -1e9); if (!in_) p.nestAt = 0; else if (!p.nestAt) p.nestAt = world.now; else if (world.now - p.nestAt >= o.sec * 1000) { p.nestAt = 0; p.ogan = 0; p.warmAt = world.now; got(p, a, i); put(p, 'otlita', 0, KOPIE); world.toast(p, tx('Яйцето е топло и бие в ръцете ти.'), 'info'); } }
        else if (p.combatUntil > world.now) p.fireAt = 0;
        else if (o.kind === 'hatch') { if (!near(p, o)) p.fireAt = 0; else if (!p.fireAt) p.fireAt = world.now; else if (world.now - p.fireAt >= 3000) { p.fireAt = 0; egg = null; got(p, a, i); hatch(p); } }
        else if (o.kind === 'polet' && near(p, o)) { p.awake ||= world.now - SEE; const t = world.now - p.awake; if (t >= SEE && (p.zmeyche?.name || p.later || t >= WAIT_NAME)) { const ms = G.poletStart(p); if (ms) { got(p, a, i); scene(p, 'n_polet', ms); } } } // брои се от тръгването: прекъсната връзка не го връща
      });
    }
    if (egg !== p.yaytse) { p.yaytse = egg; world.dirty(p, 'yaytse'); }
    // поръките без разговор завършват сами
    if (!p.dead && !p.ride && p.yz !== 2) for (const a of [...p.quests.active]) { const q = QUESTS[a.id]; if (!q.auto || !a.ready) continue; say(p, q.id, 'done'); G.finishQuest(p, q, a, []); if (q.next) begin(p, q.next); }
    const way = putOf(p, egg); if (JSON.stringify(way) !== JSON.stringify(p.put ?? null)) { p.put = way; world.dirty(p, 'put'); }
    if (!p.dead) cold(p, way?.k === 'toplo' && toplina(way.t, world.now) <= 0);
  };

  G.on('zmeyche', { state: 'game', dead: true }, (s, m) => {
    const p = s.player, z = p.zmeyche; if (!z) return s.error(tx('Още нямаш змейче.'), 'zmeyche');
    if (G.dniMsg(s, m)) return;
    if (m.op === 'later') { p.later = true; return; }
    if (m.op === 'hide' || m.op === 'show') { z.hide = m.op === 'hide'; world.dirty(p, 'zmeyche'); return; }
    if (m.op !== 'name') return;
    const name = zmeyName(m.name); if (!name) return s.error(tx('Името е от 2 до 16 букви, само на кирилица или само на латиница.'), 'zmeyche');
    if (name === z.name) return;
    if (z.name && world.now - z.at < RENAME_MS) return s.error(tx('Името на змейчето се сменя веднъж на ден.'), 'zmeyche');
    z.name = name; z.at = world.now; world.dirty(p, 'zmeyche'); world.toast(p, tx('{name} вдигна глава. Това е името му.', { name }), 'level');
  });
}
