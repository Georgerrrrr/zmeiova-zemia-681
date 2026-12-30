// Гмуркане: кога главата е под водата, колко дъх остава, колко бързо се изплува.
import { waterAt, heightAt } from '../../shared/world.js';
import { SPEED, BREATH_MS } from './refs.js';
import { perk } from '../../shared/data/races.js';

export const breathMs = (p) => BREATH_MS * perk(p.race, 'breath');
import { r2 } from './util.js';

const HEAD = 1.6;            // стъпалата са толкова под повърхността, когато главата потъне (на вода се стои на 1.25)
const REFILL = 8, DROWN = 0.05, RISE_CAP = 1.5;

export function installDive(G) {
  const { world } = G;
  G.isUnder = (o) => waterAt(o.x, o.z) - o.y > HEAD;
  G.breathOf = (p) => Math.min(1, r2(p.breathLeft / breathMs(p)));
  /** Нагоре под водата се върви с SPEED.swim: иначе лъжлив клиент „диша“ от дъното. Стъпилият на дъното може да върви по него. */
  G.mayRise = (p, m, dt) => {
    p.riseBudget = Math.min(RISE_CAP, p.riseBudget + SPEED.swim * 1.4 * dt);
    if (!G.isUnder(p) || m.y <= p.y || m.y <= heightAt(m.x, m.z) + 0.6) return true;
    if (m.y - p.y > p.riseBudget + 0.3) return false;
    p.riseBudget -= m.y - p.y; return true;
  };
  /** На половин секунда. */
  G.breathTick = (p) => {
    const at = world.now, dt = Math.min(1000, at - (p.breathAt ?? at)), before = G.breathOf(p); p.breathAt = at;
    if (p.dead) p.breathLeft = breathMs(p);
    else if (!G.isUnder(p)) p.breathLeft = Math.min(breathMs(p), p.breathLeft + dt * REFILL);
    else if (G.reedBreath(p)) p.breathLeft = Math.min(breathMs(p), p.breathLeft + dt);
    else if (p.breathLeft > 0) p.breathLeft = Math.max(0, p.breathLeft - dt);
    else { p._hpAcc = -p.maxHp * 0.05; world.combat.dealDamage(p, p, p.maxHp * DROWN * dt / 1000, { school: 'nature', dot: true, noMods: true }); } // без дъх кръвта не се възстановява
    if (G.breathOf(p) !== before) world.dirty(p, 'breath');
  };
}
