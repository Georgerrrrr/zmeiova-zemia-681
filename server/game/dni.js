// Змейчето всеки ден: грижа, растеж, нрав, приключение на деня и украси. Данните са в shared/data/zmeyche.js, дните в shared/dni.js.
import { DNI, ETAPI, NRAVI, QUESTS, SPOMENI } from '../../shared/data/index.js';
import { dayNo, sofiaDay } from '../../shared/dni.js';
import { POIS_ } from './refs.js';
import { own, isInt } from './util.js';
import { tx } from './text.js';

const LIST = Object.values(DNI), STEPS = Object.values(ETAPI), KEYS = Object.keys(NRAVI), FIRST = '2026-12-01'; // преди този ден змейчета няма
export const MAX_HRANA = 30;
const CAP = 40, MIN = 15, FADE = 0.85, STAY = 1.15; // нрав: най-много на ден, от колко личи, колко остава на ден с грижа, предимство на сегашния
const KINDS = new Set(['landmark', 'altar', 'barrow', 'ruin']);
const TRY = 1500, STEP = 5; // ms между две гальовки; най-много метри пеша за половин секунда
export const stageOf = (days) => STEPS.findLast((e) => days >= e.day).stage;
/** Дните, които се виждат: пробните на домакина, ако има, иначе истинските. */
export const daysOf = (z) => z.proba?.days ?? z.days;
export const nextOf = (days) => { const e = STEPS.find((x) => x.day > days); return e ? { stage: e.stage, left: e.day - days } : null; };
export const dailyOf = (day) => LIST[((dayNo(day) % LIST.length) + LIST.length) % LIST.length];
const DAY_RE = /^\d{4}-\d\d-\d\d$/, isDay = (v) => typeof v === 'string' && DAY_RE.test(v) && Number.isFinite(dayNo(v)), num = (v, max) => (Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0), obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
/** Ежедневното в записа, почистено: дните не са повече от календарните от излюпването, денят не е в бъдещето. */
export function cleanDni(raw, born, now) {
  const today = sofiaDay(now), b = sofiaDay(born) > FIRST ? sofiaDay(born) : FIRST, days = Math.min(isInt(raw.days, 1, 1e4) ? raw.days : 1, Math.max(1, dayNo(today) - dayNo(b) + 1));
  const lastDay = isDay(raw.lastDay) ? (raw.lastDay > today ? today : raw.lastDay) : sofiaDay(born), nr = obj(raw.nr), dn = obj(raw.dn), top = [...new Set(Array.isArray(raw.top) ? raw.top : [])].filter((k) => own(NRAVI, k)).slice(0, 2);
  const nakiti = [...new Set(Array.isArray(raw.nakiti) ? raw.nakiti.slice(0, 200) : [])].filter((k) => typeof k === 'string' && (own(DNI, k) || own(SPOMENI, k))), d = obj(raw.den), D = typeof d.id === 'string' && own(DNI, d.id);
  const places = Array.isArray(d.places) ? d.places.filter((x) => typeof x === 'string' && own(POIS_, x)).slice(0, 3) : [];
  const spomeni = [...new Set(Array.isArray(raw.spomeni) ? raw.spomeni.slice(0, 50) : [])].filter((k) => typeof k === 'string' && own(SPOMENI, k));
  return { spomeni, days, stage: stageOf(days), lastDay, nr: Object.fromEntries(KEYS.map((k) => [k, num(nr[k], 400)])), dn: { day: isDay(dn.day) ? dn.day : today, ...Object.fromEntries(KEYS.map((k) => [k, num(dn[k], CAP)])) }, top,
    hrana: isInt(raw.hrana, 0, MAX_HRANA) ? raw.hrana : 0, nakiti, nakit: typeof raw.nakit === 'string' && nakiti.includes(raw.nakit) ? raw.nakit : null,
    den: D && isDay(d.day) && d.day <= today && (!['tour', 'stay'].includes(D.do) || places.length === (D.do === 'tour' ? D.n : 1)) ? { day: d.day, id: D.id, places, n: num(d.n, D.n), done: d.done === true } : null };
}

export function installDni(G) {
  const { world } = G; let at = -1, day = '';
  const today = () => { const s = Math.floor(world.now / 1000); if (s !== at) { at = s; day = sofiaDay(world.now); } return day; };
  const dirty = (p) => world.dirty(p, 'zmeyche'), ev = (p, e) => world.send(p, { t: 'ev', list: [e] });
  G.zmeyMore = (z) => ({ cared: z.lastDay >= today(), next: nextOf(daysOf(z)), nrav: z.top, hrana: z.hrana, nakiti: z.nakiti, nakit: z.nakit, spomeni: z.spomeni });
  G.denSelf = (p) => { const d = p.zmeyche?.den; if (!d) return null; const D = DNI[d.id]; return { id: d.id, n: Math.floor(d.n), of: D.n, poi: d.done ? null : d.places[D.do === 'tour' ? Math.floor(d.n) : 0] ?? null, done: d.done }; };

  // ---------- нрав
  const points = (p, k, n) => { const z = p.zmeyche, d = z.dn; if (d.day !== today()) { z.dn = { day: today(), ...Object.fromEntries(KEYS.map((x) => [x, 0])) }; } const add = Math.min(n, CAP - z.dn[k]); if (add <= 0) return; z.dn[k] += add; z.nr[k] = Math.min(400, z.nr[k] + add); if (z.top.length < 2 && !z.top.includes(k) && z.nr[k] >= MIN) { z.top = [...z.top, k]; dirty(p); } };
  const settle = (z) => { for (const k of KEYS) z.nr[k] = Math.round(z.nr[k] * FADE * 10) / 10; const w = (k) => z.nr[k] * (z.top.includes(k) ? STAY : 1), l = KEYS.filter((k) => z.nr[k] >= MIN).sort((a, b) => w(b) - w(a)).slice(0, 2); if (l.length) z.top = l; };

  // ---------- грижа и растеж
  function care(p, how) {
    const z = p.zmeyche, t = today(), fresh = t > z.lastDay; let up = false;
    if (fresh) { // пропуснатите дни не се броят и не наказват
      settle(z); z.lastDay = t; const max = Math.max(1, dayNo(t) - dayNo(sofiaDay(z.born)) + 1), s = z.stage; z.days = Math.max(z.days, Math.min(z.days + 1, max)); if (z.proba?.days) z.proba.days = Math.min(1e4, z.proba.days + 1); z.stage = stageOf(daysOf(z)); up = z.stage > s;
      const e = 'e' + z.stage, n = nextOf(daysOf(z)); if (up) world.toast(p, z.name ? tx('{name} порасна: {stage}.', { name: z.name, stage: ['ETAPI', e] }) : tx('Змейчето порасна: {stage}.', { stage: ['ETAPI', e] }), 'level');
      if (n) { const stage = ['ETAPI', 'e' + n.stage]; world.toast(p, n.left === 1 ? tx('Другия път, когато се погрижиш за него: {stage}.', { stage }) : tx('Още {n} дни грижа до следващото: {stage}.', { n: n.left, stage }), 'info'); }
    }
    ev(p, { k: 'grizha', how, day: fresh, up, stage: z.stage }); dirty(p);
  }

  // ---------- приключение на деня
  /** Близки места за нивото на героя, без вражи станове; града, в който стои, не го брои. */
  function near(p, n) {
    const all = Object.values(POIS_).filter((c) => (KINDS.has(c.kind) || c.kind === 'city') && !c.boss).map((c) => ({ c, d: Math.hypot(c.x - p.x, c.z - p.z) })).filter((o) => o.d > o.c.radius && o.d < 2500), by = (l) => l.sort((a, b) => a.d - b.d), fit = by(all.filter((o) => o.c.kind === 'city' || o.c.level <= p.level + 2)), ok = fit;
    return [...ok, ...all.filter((o) => !ok.includes(o)).sort((a, b) => a.c.level - b.c.level || a.d - b.d)].slice(0, n).map((o) => o.c.id); // малко са на това ниво: още най-леките наоколо
  }
  function give(p) { const z = p.zmeyche, D = dailyOf(today()), places = D.do === 'tour' ? near(p, D.n) : D.do === 'stay' ? near(p, 1) : []; if (['tour', 'stay'].includes(D.do) && places.length < (D.do === 'tour' ? D.n : 1)) return; z.den = { day: today(), id: D.id, places, n: 0, done: false }; world.dirty(p, 'den'); world.toast(p, tx('Приключение на деня: {name}', { name: ['DNI', D.id] }), 'quest'); ev(p, { k: 'den', id: D.id, f: 'text' }); }
  function step(p, how, n = 1) {
    const z = p.zmeyche, d = z?.den; if (!d || d.done || DNI[d.id].do !== how) return; const D = DNI[d.id], was = Math.floor(d.n); d.n = Math.min(D.n, d.n + n); if (Math.floor(d.n) !== was && (how !== 'walk' || d.n >= D.n || Math.floor(d.n / 25) !== Math.floor(was / 25))) world.dirty(p, 'den'); if (d.n < D.n) return;
    d.done = true; const first = !z.nakiti.includes(D.id); z.hrana = Math.min(MAX_HRANA, z.hrana + 1); if (first) z.nakiti = [...z.nakiti, D.id]; world.dirty(p, 'den'); world.toast(p, tx('Приключението свърши: {name}. Има лакомство и украса за змейчето.', { name: ['DNI', D.id] }), 'quest'); ev(p, { k: 'den', id: D.id, f: 'done' }); care(p, 'den');
  }

  const busy = (p) => p.dead || p.ride || p.mounted || p.yz || p.fly || p.dungeon;
  /** Случи се нещо, докато змейчето е с теб: kill, gather. */
  G.zmeyDid = world.zmeyDid = (p, what) => { const z = p?.zmeyche; if (!z || z.hide || p.bot) return; points(p, what === 'kill' ? 'smelo' : 'lyubopitno', 1); step(p, what); };
  /** Два пъти в секунда, след zmeyTick. */
  G.dniTick = (p) => {
    const z = p.zmeyche; if (!z || p.bot) return; const t = world.now, s = p.dni ||= { x: p.x, z: p.z, t, min: t, go: 0, party: 0, horo: 0, day: today() }, dt = Math.min(1, (t - s.t) / 1000), d = Math.hypot(p.x - s.x, p.z - s.z); s.x = p.x; s.z = p.z; s.t = t;
    if (s.day !== today()) { s.day = today(); dirty(p); }
    const n = z.den; if ((!n || n.day < today() && (n.done || !n.n || s.fresh !== true)) && !p.dead && !p.ride && p.yz !== 2 && !p.dungeon && !p.quests.active.some((a) => QUESTS[a.id].spine)) give(p); s.fresh = true; // започнатото преди полунощ се довършва
    if (z.hide || busy(p)) return; const walked = d > 0.05 && d <= STEP ? d : 0; s.go += walked; if (p.ring) s.horo += dt; if (p.party && [...world.players.values()].some((q) => q !== p && world.sameParty(p, q) && Math.hypot(q.x - p.x, q.z - p.z) < 60)) s.party += dt;
    if (walked) step(p, 'walk', walked); if (p.ring) step(p, 'horo', dt);
    const e = z.den; if (e && !e.done && e.places.length) { const D = DNI[e.id], c = POIS_[e.places[D.do === 'tour' ? e.n : 0]]; if (Math.hypot(c.x - p.x, c.z - p.z) < Math.max(8, c.radius)) { if (D.do === 'tour') step(p, 'tour'); else if (p.combatUntil <= t) step(p, 'stay', dt); } }
    if (t - s.min < 60e3) return; if (s.horo > 20) points(p, 'veselyak', 4); if (s.party > 30) points(p, 'druzhelyubno', 2); if (s.go > 150) points(p, 'skitnik', 2); else if (s.go < 6 && !p.ring && p.combatUntil <= t) points(p, 'krotko', 1); s.min = t; s.go = s.party = s.horo = 0;
  };

  /** Съобщенията grizha и nakit; името и скриването са в zmeyche.js. Връща true, ако е негово. */
  G.dniMsg = (s, m) => {
    const p = s.player, z = p.zmeyche;
    if (m.op === 'nakit') { if (m.id !== null && !(typeof m.id === 'string' && z.nakiti.includes(m.id))) return s.error(tx('Тази украса още не е спечелена.'), 'zmeyche'), true; if (z.nakit !== m.id) { z.nakit = m.id; dirty(p); } return true; }
    if (m.op !== 'grizha') return false; if (m.how !== 'gali' && m.how !== 'hrani' || busy(p) || world.now < (p.careAt || 0)) return true; p.careAt = world.now + TRY;
    if (m.how === 'hrani') { if (!z.hrana) return s.error(tx('Нямаш лакомство за змейчето. Намира се в приключението на деня.'), 'zmeyche'), true; z.hrana--; }
    care(p, m.how); return true;
  };
}
