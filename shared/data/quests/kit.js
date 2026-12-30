// Строителите на поръки: с тях са написани файловете до този. Тук няма съдържание.
// Целите са само убиване, събиране, посещение, разговор, ескорт и отбрана. Няма изработване и строеж.
import { curve } from '../../scale.js';
import { choiceFor } from '../ongal-gear.js';
const xpForLevel = (L) => 90 * Math.pow(L, 1.65) + 60 * L; // като shared/formulas.js
export const kill = (mob, count) => ({ kind: 'kill', mob, count }), collect = (item, count) => ({ kind: 'collect', item, count });
/** Ескорт: npc = даващият, path = проверени проходими точки от from до ръба на to (под 250 м, виж теста), ambush: {at: дял от пътя, mob, count}. */
export const escort = (npc, mob, to, path, ...ambush) => ({ kind: 'escort', npc, mob, from: path[0], to, path, ambush: ambush.map(([at, foe, count]) => ({ at, mob: foe, count })) });
export const visit = (poi) => ({ kind: 'visit', poi }), talk = (npc) => ({ kind: 'talk', npc });
/** Пренасяне: същото като разговор, но целта казва какво носиш. Не заема място в раницата и не се губи. */
export const carry = (npc, what) => ({ kind: 'talk', npc, carry: what });
/** Събиране само от един вид място: целта казва какво се търси и помощникът свети и води само там (същият предмет от другаде пак се брои). */
export const pickUp = (item, count, node, what) => ({ kind: 'collect', item, count, node, what });
const gifts = (text) => (text ? text.split(' ').map((p) => { const [item, q = 1] = p.split(':'); return { item, qty: +q }; }) : []);
/** weight: дял от XP за нивото; giver или 'giver>turnIn' */
export const Q = (id, level, name, who, requires, objectives, weight, items, text, done, main = false) => {
  const [giver, turnIn = giver] = who.split('>');
  return { id, name, text, done, giver, turnIn, level, requires, objectives, main, rewards: { xp: Math.round(xpForLevel(level) * weight * 0.56 / 5) * 5, gold: Math.round((4 + curve(level) * 4) * (0.5 + weight)), items: gifts(items) } };
};
/** Поръка, която по историята е към друга земя, а не към тази на даващия (id от data/lands.js). */
export const inLand = (land, q) => Object.assign(q, { land });
/** Отбрана на място срещу вълни: waves = [[[моб, брой], …], …], dir = откъде идват (0 = юг). Напредъкът е брой отбити вълни. */
/** Гмуркане: главата трябва да е под водата край мястото. dx, dz са от средата му; с предмета reed в раницата дъхът стига, докато си плитко. */
export const dive = (poi, dx, dz, r) => ({ kind: 'dive', poi, dx, dz, r, reed: 'reed' });
export const defend = (poi, dir, ...waves) => ({ kind: 'defend', poi, dir, waves, count: waves.length });
/** Награда по избор: един от два предмета за класа. extra: { ride: град } = след предаването конете те водят дотам. */
export const choose = (q, slots, extra) => Object.assign(q, { rewards: { ...q.rewards, choice: choiceFor(...slots) } }, extra);
