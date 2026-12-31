// Проба на ездата: местен свят във временна папка, в който двама герои вече имат горд змей. Само за разработка.
//   node tools/ezda-proba.mjs [порт]     → http://127.0.0.1:8168, акаунти yazdach1 и yazdach2, парола krila-nad-ongal
// Не отваря съществуващ запис, не слуша извън този компютър и не влиза в пакетите. В самата игра няма команда, която да прави това.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/index.js';
import { createStorage } from '../server/storage.js';
import { createGame } from '../server/game/game.js';
import { cleanZmeyche } from '../server/game/zmeyche.js';
import { heightAt } from '../shared/world.js';
import { POIS } from '../shared/geo.js';
import { QUESTS } from '../shared/data/index.js';

export const PROBA = { users: [['yazdach1', 'Борил', 'warrior', 2, 'Искра'], ['yazdach2', 'Калина', 'mage', 5, 'Скреж']], pass: 'krila-nad-ongal' };
/** Пише нов свят в dir; отказва, ако там вече има нещо. */
export function posei(dir, { parva = true } = {}) {
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error('Папката не е празна. Пробата прави само нов свят.');
  const g = createGame({ storage: createStorage(dir), now: () => Date.now() }), now = Date.now(), O = POIS.ongal;
  PROBA.users.forEach(([user, name, classId, tint, zname], i) => {
    let id; const c = g.connect((m) => { id = m.chars?.[0]?.id ?? id; }, { ip: 'proba' + i, close() {} }); c.receive({ t: 'auth', mode: 'register', user, pass: PROBA.pass }); c.receive({ t: 'createChar', name, race: 'bulgar', classId, look: {} }); c.receive({ t: 'enter', charId: id });
    const p = [...g.world.players.values()].find((q) => q.name === name); p.quests = { active: [], done: Object.values(QUESTS).filter((q) => q.spine || q.id === 'q_n_dar').map((q) => q.id) }; p.zmeyche = cleanZmeyche({ tint, name: zname, born: now - 40 * 864e5, days: 21, at: now, ezda: !parva }, now); p.x = O.x + 10 + i * 6; p.z = O.z + 42; p.y = heightAt(p.x, p.z); c.close();
  });
  g.closeAll(); g.save();
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'z681-ezda-')); posei(dir, { parva: !process.argv.includes('--bez-scena') });
  const srv = await startServer({ port: +process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 8168, host: '127.0.0.1', saveDir: dir });
  console.log(`Ездата: ${srv.urls.local}  акаунт ${PROBA.users.map((u) => u[0]).join(' или ')}, парола ${PROBA.pass}\nСветът е в ${dir} и се трие при спиране.`);
  const stop = async () => { await srv.close().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); }; process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
