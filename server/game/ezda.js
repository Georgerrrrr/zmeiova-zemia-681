// Езда и летене на собствения змей. Пътя го смята клиентът по shared/letene.js; тук се решава кой може, къде, колко бързо и кога слиза.
// p.yz: 0 пеш, 1 на гърба му на земята, 2 във въздуха. p.kaca: улучен е и до този час змеят трябва да е кацнал.
import { boundaryDist, caveUnder, ceilingAt, footAt, heightAt, inBounds, isWalkable, waterAt } from '../../shared/world.js';
import { DUNGEON_X } from '../../shared/dungeons.js';
import { LETI } from '../../shared/letene.js';
import { COMBAT_MS } from './combat-core.js';
import { isNum, wrapAngle } from './util.js';
import { tx } from './text.js';

/** От въздуха: ръцете са заети. Останалото (чат, карта, раница, дружина) е свободно. */
const HANDS = new Set(['attack', 'cast', 'use', 'mount', 'gather', 'interact', 'travel', 'bind', 'trade', 'duel', 'emote', 'dodge', 'craft', 'vendor', 'quest', 'lootOpen', 'lootTake', 'dungeonEnter', 'dungeonLeave', 'altar', 'learnProf', 'horoHit', 'target']);
/** След кацане от полет враговете не нападат първи толкова мс, освен ако героят не удари. */
const MIR = 3000;
const FREE = new Set(['target', 'emote', 'quest', 'use', 'craft', 'vendor', 'interact']), CALM = 8000; // CALM: след последния удар
/** Най-много: равен полет с течение и попътна следа; повече само за сметка на вече изгубена височина. */
const V = (LETI.leti + LETI.vyatar + LETI.niskoV + LETI.sledaV) * 1.08, UP = 27, BANK = 160, SLACK = 2.5;
const floorAt = (x, z) => Math.max(heightAt(x, z), waterAt(x, z)), wet = (x, z) => waterAt(x, z) - heightAt(x, z) > 0.6;
const r05 = (v, m) => (isNum(v) ? Math.round(Math.max(-m, Math.min(m, v)) * 20) / 20 : 0);

export function installEzda(G) {
  const { world } = G;
  const why = (p) => {
    const z = p.zmeyche;
    if (!z) return tx('Още нямаш змейче.'); if (z.stage < LETI.etap) return tx('Змеят ти още расте. Ще те носи, когато стане горд змей.');
    if (p.ride || p.linger || p.fly) return tx('Сега не може. Опитай пак след малко.');
    if (p.dungeon || p.x > DUNGEON_X || Number.isFinite(ceilingAt(p.x, p.z)) || caveUnder(p.x, p.z)) return tx('Тук няма място за криле. Излез на открито.');
    if (p.combatUntil > world.now || (p.fightAt || 0) + CALM > world.now || p.duel || p.cast) return tx('Не може по време на бой.');
    if (p.trade) return tx('Първо довърши размяната.'); if (p.yaytse) return tx('Първо занеси яйцето.');
    if (p.anim === 'swim' || p.anim === 'dive' || waterAt(p.x, p.z) - heightAt(p.x, p.z) > 1.1) return tx('Змеят не иска във водата.');
    if (p.y > heightAt(p.x, p.z) + 7) return tx('Тук няма място за криле. Излез на открито.');
    return null;
  };
  const kachi = G.ezdaKachi = (s, again = false) => {
    const p = s.player; if (p.yz) return; const no = why(p); if (no) return s.error(no, 'yazdi');
    G.horoStop(p); G.dismount(p); G.mountStop(p); G.pickStop(p); world.combat.setAttack(p, false); world.combat.setBlock?.(p, false); world.combat.cancelCast?.(p);
    p.yz = 1; p.nk = [0, 0, 2]; p.kaca = 0; p.leti = { way: 14, up: 12, bank: 30, t: world.now }; p.anim = 'ride'; p.fallTop = null; p.airAt = 0; world.dirty(p, 'yz');
    const Q = p.zmeyche.proba || p.zmeyche; if (again || !Q.ezda) { Q.ezda = true; G.scene(p, 'yazda_parva', 12000); } // пробата не изяжда истинското първо качване
  };
  /** Къде стъпва, ако слезе сега: на място, а ако там не се стои, наблизо. */
  G.ezdaDolu = (p) => { if (p.yz !== 2) return p; const { x, z } = p; if (isWalkable(x, z)) return { x, y: heightAt(x, z), z }; if (inBounds(x, z) && waterAt(x, z) - heightAt(x, z) > 1.1) return { x, y: waterAt(x, z) - 1.25, z }; return G.findSpot(x, z); };
  /** Край на ездата; от въздуха героят се озовава на земята. */
  G.ezdaOff = (p) => {
    if (!p.yz) return; const at = p.yz === 2 ? G.ezdaDolu(p) : null; if (at || p.leti?.dolu > world.now - 5000) mir(p); p.yz = 0; p.nk = null; p.leti = null; if (p.kaca) { p.kaca = 0; world.dirty(p, 'kaca'); } if (p.anim === 'ride') p.anim = 'idle'; p.fallTop = null; p.airAt = 0; p.budget = 3; world.dirty(p, 'yz');
    if (at) world.place(p, at.x, at.y, at.z);
  };
  function mir(p) { if (!p.dead && p.combatUntil <= world.now) p.mir = world.now + MIR; }
  G.on('yazdi', { state: 'game' }, (s, m) => {
    const p = s.player; if (m.op === 'kachi') return kachi(s); if (m.op !== 'slez' || !p.yz) return;
    if (p.yz === 2 && p.y > floorAt(p.x, p.z) + 4) { if (!p.kaca) down(p, false); return; } // високо: змеят първо каца
    G.ezdaOff(p);
  });
  /** Срок за кацане: 6 сек, от по-високо колкото да не е падане. */
  function down(p, hit) { p.kaca = world.now + Math.max(6000, 2500 + (p.y - floorAt(p.x, p.z)) / 14 * 1000) + (hit ? 0 : 12000); world.dirty(p, 'kaca'); if (hit) world.toast(p, tx('Удариха ви! Змеят каца.'), 'error'); }
  /** Преди всяка команда. → true: спира я. */
  G.ezdaBusy = (s, m) => {
    const p = s.player; if (!p.yz || !HANDS.has(m.t) || m.t === 'attack' && m.on !== true) return false;
    if (p.yz === 2) { if (m.t === 'target') return false; s.error(tx('Първо кацни.')); return true; }
    if (!FREE.has(m.t)) G.ezdaOff(p); return false;
  };
  /** Движението, докато се язди. Обикновените команди за тялото (скок, издръжливост, падане) тук не важат. */
  G.ezdaMove = (p, m, back) => {
    const t = world.now, L = p.leti, dt = Math.min(1, Math.max(0, (t - L.t) / 1000)); L.t = t; p.lastMove = t;
    if (m.x > DUNGEON_X || !inBounds(m.x, m.z) || boundaryDist(m.x, m.z) < 1) return back(p);
    const land = floorAt(m.x, m.z), foot = footAt(m.x, m.z, m.y), low = m.y - Math.max(land, foot) < 2.4, ground = m.yz !== 2 && low && !wet(m.x, m.z);
    if (caveUnder(m.x, m.z) && m.y < land - 1.5) return back(p); // под скала змеят не влиза
    const cap = ground && p.yz === 1 ? LETI.galop * 1.25 : V; L.way = Math.min(cap, L.way + cap * dt); L.up = Math.min(UP, L.up + UP * dt);
    const d = Math.hypot(m.x - p.x, m.z - p.z), h = m.y - p.y; let need = Math.max(0, d - L.way - SLACK) + Math.max(0, h - L.up - SLACK);
    if (need > L.bank) { // меко: стига дотам, докъдето е можел, и клиентът продължава оттам
      L.bad = (L.bad || 0) + 1; return back(p);
    }
    L.bank = Math.min(BANK, L.bank - need + Math.max(0, -h) * 2.5); L.way = Math.max(-SLACK, L.way - d); L.up = Math.max(-SLACK, L.up - Math.max(0, h));
    if (m.y > Math.max(land, floorAt(p.x, p.z)) + LETI.tavan + 25) return back(p);
    p.x = m.x; p.z = m.z; p.y = Math.max(m.y, foot - 0.3, wet(m.x, m.z) ? land : -1e9); p.yaw = wrapAngle(m.yaw); p.anim = 'ride'; p.fallTop = null; p.airAt = 0;
    const n = Array.isArray(m.nk) ? m.nk : [], a = r05(n[0], 1.4), b = r05(n[1], 1), k = n[2] === 0 || n[2] === 1 || n[2] === 3 ? n[2] : 2; if (!p.nk || a !== p.nk[0] || b !== p.nk[1] || k !== p.nk[2]) p.nk = [a, b, k];
    const yz = ground ? 1 : 2; if (yz !== p.yz) { p.yz = yz; world.dirty(p, 'yz'); if (yz === 2) G.horoStop(p); else { L.dolu = t; mir(p); } }
  };
  /** Всеки тик: удар, срок, забранено място. */
  G.ezdaTick = (p) => {
    if (p.combatUntil > world.now) p.fightAt = p.combatUntil - COMBAT_MS; if (!p.yz) return; const z = p.zmeyche;
    if (p.dead || p.ride || p.dungeon || !z || z.stage < LETI.etap) return G.ezdaOff(p);
    const fight = p.combatUntil > world.now;
    if (p.yz === 1) { if (fight || p.kaca) G.ezdaOff(p); return; }
    if (fight && !p.kaca || fight && p.kaca - world.now > 12000) down(p, true); if (p.kaca && world.now >= p.kaca + 700) { p.kaca = 0; G.ezdaOff(p); }
  };
}
