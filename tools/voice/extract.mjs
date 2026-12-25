// Изважда всички реплики за озвучаване от shared/data → JSON на stdout: [{keys,text,voice,rate,pitch,fx,group}]
//   node tools/voice/extract.mjs [--lang=bg|en]
import * as D from '../../shared/data/index.js';
import { HERO_CAST, castHero, castMob, castNpc, linesFor, npcSex, textKey } from '../../client/js/audio/cast.js';
const lang = process.argv.find((a) => a.startsWith('--lang='))?.slice(7) || 'bg';
if (lang !== 'bg') await (await import('../../shared/data/localize.js')).localize(lang);
const jobs = new Map(), byKey = new Map();
/** Еднакъв текст с еднакъв глас е един файл, колкото и ключове да сочат към него. */
function add(key, text, [voice, rate = 1, pitch = 1, fx = ''], group) {
  text = text?.trim(); if (!text) return;
  const id = [voice, rate, pitch, fx, text].join('|'), old = byKey.get(key); if (old === id) return;
  if (old) { console.error(`Един ключ, два гласа: ${key} „${text}“`); return; }
  byKey.set(key, id); if (!jobs.has(id)) jobs.set(id, { keys: [], text, voice, rate, pitch, fx, group }); jobs.get(id).keys.push(key);
}
const own = (v, cast, group) => add(v.id, v.text, cast, group);
const common = (v, cast, group) => add(`${v.id}@${cast[0]}`, v.text, [cast[0]], group); // общите реплики са с нормално темпо
for (const v of Object.values(D.VOICE)) { if (v.npc) own(v, castNpc(D.NPCS[v.npc]), 'npc'); else if (v.mob) own(v, castMob(v.mob, v.sex), 'mob'); }
for (const race of Object.keys(HERO_CAST)) for (const sex of ['m', 'f']) for (const when of ['levelup', 'low_hp', 'no_mana', 'cant', 'aggro', 'death']) {
  const l = linesFor(D, { who: 'self', race, sex, when }); for (const v of [...l.own, ...l.common]) common(v, castHero(race, sex), 'self');
}
const quests = Object.values(D.QUESTS), giver = new Set(quests.flatMap((q) => [q.giver, q.turnIn]));
for (const n of Object.values(D.NPCS)) for (const when of ['greet', giver.has(n.id) && 'quest', n.vendor?.length && 'vendor']) if (when) for (const v of linesFor(D, { who: 'npc', def: n.id, race: n.race, sex: npcSex(n), when }).common) common(v, castNpc(n), 'npc');
const said = (text, id, group) => add(textKey(text?.trim() || '', npcSex(D.NPCS[id])), text, castNpc(D.NPCS[id]), group);
for (const n of Object.values(D.NPCS)) said(n.greeting, n.id, 'greeting');
for (const q of quests) { said(q.text, q.giver, 'quest'); said(q.done, q.turnIn, 'quest'); }
process.stdout.write(JSON.stringify([...jobs.values()]));
