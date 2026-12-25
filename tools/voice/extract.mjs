// Изважда всички реплики за озвучаване от shared/data → JSON на stdout: [{key,text,sex,pitch,formant,rate,fx,group}]
import * as D from '../../shared/data/index.js';
import { textKey } from '../../client/js/audio/voice.js';
const jobs = new Map(), add = (key, text, o) => { if (text?.trim()) jobs.set(key, { key, text: text.trim(), sex: 'm', pitch: 1, rate: 1, formant: 1, fx: '', ...o }); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Глас на човек: височина спрямо записания мъжки глас и леко преместване на формантите (ръст). */
const person = (sex, pitch = 1, rate = 1) => (sex === 'f' ? { sex, pitch: clamp(1.68 * pitch, 1.5, 2.05), formant: clamp(1.13 + (pitch - 1) * 0.3, 1.08, 1.22), rate: rate * 1.02 } : { sex: 'm', pitch: clamp(pitch ** 0.8, 0.78, 1.25), formant: clamp(pitch ** 0.4, 0.88, 1.08), rate });
const RACE = { zmey: 0.88, samodiva: 1.1, thracian: 0.95, romei: 1.05 };
const BEAST = { zmey: [0.62, 0.74, 0.84, 'cave'], lamya: [0.68, 0.78, 0.88, 'cave'], drake: [0.72, 0.82, 0.9, 'cave'], karakondzhul: [0.82, 0.86, 1.05, 'cave'], troll: [0.68, 0.78, 0.9, ''], golem: [0.6, 0.72, 0.8, 'cave'], treant: [0.66, 0.76, 0.82, ''], wraith: [1.12, 1.02, 0.86, 'ghost'], skeleton: [0.9, 0.95, 0.95, 'ghost'] };
const npcOf = (id) => { const n = D.NPCS[id]; return n ? person(n.voice?.sex || n.look?.sex, n.voice?.pitch, n.voice?.rate) : person('m'); };
const keyFor = (text, id) => textKey(text, D.NPCS[id]?.voice?.sex || D.NPCS[id]?.look?.sex || 'm');

for (const v of Object.values(D.VOICE)) {
  if (v.npc) add(v.id, v.text, { ...npcOf(v.npc), group: 'npc' });
  else if (v.mob) {
    const sh = D.MOBS[v.mob]?.model?.shape, b = BEAST[sh];
    if (sh === 'samodiva') add(v.id, v.text, { ...person('f', 1.12, 0.92), fx: 'ghost', group: 'mob' });
    else if (b) add(v.id, v.text, { pitch: b[0], formant: b[1], rate: b[2], fx: b[3], group: 'mob' });
    else add(v.id, v.text, { ...person(v.sex, 0.86, 1), group: 'mob' });
  } else for (const sex of v.sex ? [v.sex] : ['m', 'f']) add(v.sex || sex === 'm' ? v.id : `${v.id}@f`, v.text, { ...person(sex, RACE[v.race] || 1), group: 'self' });
}
for (const n of Object.values(D.NPCS)) add(keyFor(n.greeting || '', n.id), n.greeting, { ...npcOf(n.id), group: 'greeting' });
for (const q of Object.values(D.QUESTS)) { add(keyFor(q.text || '', q.giver), q.text, { ...npcOf(q.giver), group: 'quest' }); add(keyFor(q.done || '', q.turnIn), q.done, { ...npcOf(q.turnIn), group: 'quest' }); }
process.stdout.write(JSON.stringify([...jobs.values()]));
