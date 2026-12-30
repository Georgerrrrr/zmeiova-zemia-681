// Верегава: гмуркането с тръстика и воините на Сабан в отбраната. Върви с включено начало, вика го starts.test.js.
import assert from 'node:assert/strict';
import { world, enterHero } from './starts-kit.mjs';
import { POIS, heightAt, waterAt } from '../shared/world.js';
import { QUESTS } from '../shared/data/index.js';
import { addItem } from '../server/game/inventory.js';
const o = QUESTS.q_ver_dah.objectives.find((x) => x.kind === 'dive'), C = POIS[o.poi], X = C.x + o.dx, Z = C.z + o.dz;
const under = (w, p, deep) => { w.game.world.place(p, X, Math.max(heightAt(X, Z) + 0.05, waterAt(X, Z) - deep), Z); p.sync = null; };
{ const w = world(), p = enterHero(w, 'slav'), a = { id: 'q_ver_dah', progress: [0, 0], ready: false }; p.level = 5; p.quests.active.push(a);
  under(w, p, 2); w.run(1500); assert.equal(a.progress[1], 0, 'без тръстика не става'); const low = p.breathLeft;
  addItem(p.inventory, 'reed', 1); w.game.world.place(p, X, waterAt(X, Z) - 1, Z); w.run(1500); assert.equal(a.progress[1], 0, 'с глава над водата не става');
  p.breathLeft = low; under(w, p, 2); w.run(1500); assert.equal(a.progress[1], 1, 'под водата с тръстика става'); }
{ const w = world(), p = enterHero(w, 'slav'); p.level = 5; p.quests.active.push({ id: 'q_ver_dah', progress: [0, 0], ready: false }); addItem(p.inventory, 'reed', 1); const G = POIS.ver_salove; // далеч от мястото дъхът пак стига
  under(w, p, 2); p.quests.active[0].progress[1] = 0; p.breathLeft = 9000; p.x = X; w.run(400); assert.ok(p.breathLeft >= 8900, 'дъхът не свършва, докато се търси мястото'); }
{ const w = world(), p = enterHero(w, 'slav'), at = POIS.ver_garlo, W = w.game.world; p.level = 7; W.recalc(p); p.quests.active.push({ id: 'q_ver_stena', progress: [1], ready: false }); W.place(p, at.x, heightAt(at.x, at.z + 4), at.z + 4);
  const own = () => [...W.entities.values()].filter((e) => e.mob === 'ver_konnik' && !e.dead), foes = () => [...W.entities.values()].filter((e) => e.siege && !e.dead); let hurt = 0, most = 0;
  for (let i = 0; i < 80 && !hurt; i++) { p.hp = p.maxHp; w.run(500); most = Math.max(most, own().length); hurt = foes().filter((e) => e.hp < e.maxHp).length; }
  assert.equal(most, 2, 'идват двама'); assert.ok(hurt, 'бият се сами, без героят да е ударил'); assert.ok(own().every((e) => e.noReward && !W.combat.canAttack(p, e)), 'никой не бие своите');
  p.quests.active.length = 0; w.run(25000); assert.equal(own().length, 0, 'после си отиват'); }
console.log('готово: 3'); process.exit(0);
