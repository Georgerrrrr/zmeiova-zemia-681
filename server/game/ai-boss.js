// Босове: появяване, три фази с ускоряване на темпото, помощници и гняв.
import { dist2d } from './combat-util.js';
import { tx } from './text.js';

const INTRO_MS = 3000;
const ENRAGE_MS = 7 * 60 * 1000;         // след толкова бой босът побеснява
const IDLE_DESPAWN_MS = 180000;          // ако никой не се върне, си отива
const TEMPO = [1, 0.82, 0.66];           // интервал между уменията по фази
const EXTRA_HP = 0.15, BASE_GROUP = 3;     // над трима участници всеки следващ дава още кръв на боса
export const FEW = { hp: [0.2, 0.5], damage: [0.14, 0.38], help: [0.1, 0.3] };   // сам и двама: босът се мери с тях; дойде ли още някой, силата му расте веднага
const hpFor = (n) => FEW.hp[n - 1] ?? 1 + EXTRA_HP * (n - BASE_GROUP), hitFor = (n) => FEW.damage[n - 1] ?? 1;
/** Помощниците на бос навън: срещу сам герой или двама са по-слаби. */
export function fitHelper(boss, m) { const k = boss.lair ? 1 : FEW.help[boss._group - 1] ?? 1; if (k === 1) return; m.maxHp = m.hp = Math.max(1, Math.round(m.maxHp * k)); m.stats = { ...m.stats, power: m.stats.power * k, weapon: { ...m.stats.weapon, damage: m.stats.weapon.damage.map((n) => n * k) } }; }
/** Нагласява силата по броя участници (само нагоре) и пази каква част от кръвта е останала. */
function fit(e, n) { const k = e.hp / e.maxHp; e._group = n; e.maxHp = Math.round(e._base.hp * hpFor(n)); e.hp = Math.max(1, Math.round(e.maxHp * k)); }
const RAGE_DAMAGE = 1.15, RAGE_HASTE = 1.25;

const poiOf = (ctx, e) => { let id = null, bd = 80; for (const p of Object.values(ctx.deps.POIS || {})) { const d = dist2d(p, e); if (d < bd && (p.boss === e.mob || !p.boss)) { bd = d; id = p.id; } } return id; };

export function startBoss(ctx, e, byPlayer, reset) {
  const { world } = ctx;
  e.phase = 1; e._tempo = 1; e._rage = false; e._enraged = 0; e._fightStart = 0; e._abil = null;
  e._base ||= { power: e.stats.power, damage: [...e.stats.weapon.damage], speed: e.def.attackSpeed };
  e._base.hp ||= e.maxHp; if (e.lair) { e.maxHp = e._base.hp; e.hp = Math.min(e.hp, e.maxHp); e._group = BASE_GROUP; } else fit(e, !reset && byPlayer ? near(ctx, e, byPlayer) : 1);
  setPower(e, e.lair ? 1 : hitFor(e._group), 1);
  e.expires = world.now + IDLE_DESPAWN_MS;
  if (reset) return;
  e._introUntil = world.now + INTRO_MS;
  e._poi = poiOf(ctx, e);
  if (byPlayer) { e.threat.set(byPlayer.id, 1); e.state = 'chase'; e._contact = e._progress = world.now + INTRO_MS; e._abil = freshTimers(ctx, e); }
}
/** Колко от дружината на викащия са край олтара: силата е ясна още преди първия удар. */
const near = (ctx, e, p) => { let n = 1; if (p.party) for (const q of ctx.world.players.values()) if (q !== p && !q.dead && q.party === p.party && dist2d(q, e) < 60) n++; return n; };
const freshTimers = (ctx, e) => (e.def.abilities || []).map((a) => ctx.world.now + INTRO_MS + a.every * ctx.between(250, 600));
function setPower(e, dmg, haste) {
  e.stats.power = e._base.power * dmg;
  e.stats.weapon.damage = e._base.damage.map((n) => n * dmg);
  if (haste !== e._haste) { e._haste = haste; e.def = { ...e.def, attackSpeed: e._base.speed / haste }; }
}

/** Помощници при смяна на фаза: обикновени същества от областта. Босовете с умение за призоваване си викат сами. */
function helperFor(ctx, e) {
  if (e._helper !== undefined) return e._helper;
  const { MOBS, ABILITIES } = ctx.deps;
  if (e.lair) return (e._helper = null);                     // бос в подземие вика само каквото му е дадено като умение
  for (const a of e.def.abilities || []) for (const f of ABILITIES[a.id]?.effects || []) if (f.kind === 'summon') return (e._helper = null);
  const shape = e.def.model?.shape;
  const list = Object.values(MOBS).filter((m) => !m.boss && !m.elite && !m.dungeon && m.behavior === 'hostile' && (m.regions || []).some((r) => (e.def.regions || []).includes(r)) && Math.abs(m.level[1] - e.level) <= 10)
    .sort((a, b) => (b.model?.shape === shape) - (a.model?.shape === shape) || Math.abs(a.level[1] - e.level) - Math.abs(b.level[1] - e.level) || a.hp - b.hp);
  return (e._helper = list[0]?.id ?? null);
}

export function thinkBoss(ctx, e, target) {
  const { world } = ctx, now = world.now;
  if (now < e._introUntil) return;
  if (!e._fightStart) { e._fightStart = now; e._abil ||= freshTimers(ctx, e); }
  e.expires = now + IDLE_DESPAWN_MS;
  const fighters = ctx.threatList(e).filter(([t]) => t.kind === 'player').length;
  if (!e.lair && fighters > e._group) fit(e, fighters);     // под земята силата я нагласява копието
  const hp = e.hp / e.maxHp, phase = hp <= 0.33 ? 3 : hp <= 0.66 ? 2 : 1;
  if (phase > e.phase) {
    e.phase = phase; e._tempo = TEMPO[phase - 1];
    const ev = { k: 'boss', id: e.id, mob: e.mob, poi: e._poi, phase }; if (e.lair) world.emit(ev, e.x, e.z); else world.emitAll(ev);
    const helper = helperFor(ctx, e);
    if (helper) ctx.summonAdds(e, helper, Math.min(4, 1 + Math.floor(fighters / 2)));
    if (phase === 3) { e._rage = true; tell(ctx, e, tx('{mob} побеснява!', { mob: ['MOBS', e.mob] })); } else tell(ctx, e, helper ? tx('{mob} зове помощници!', { mob: ['MOBS', e.mob] }) : tx('{mob} се разярява!', { mob: ['MOBS', e.mob] }));
  }
  const over = now - e._fightStart - ENRAGE_MS, enraged = over > 0 ? 1 + Math.floor(over / 15000) : 0;
  if (enraged && !e._enraged) tell(ctx, e, tx('Търпението на {mob} свърши!', { mob: ['MOBS', e.mob] }));
  e._enraged = enraged;
  setPower(e, (e.lair ? 1 : hitFor(e._group)) * (e._rage ? RAGE_DAMAGE : 1) * (1 + enraged * 0.4), e._rage ? RAGE_HASTE : 1);
}
const tell = (ctx, e, text) => { for (const p of ctx.world.players.values()) if (dist2d(p, e) < 90) ctx.world.toast(p, text, 'boss'); };
