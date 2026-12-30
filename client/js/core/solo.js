// Соло режим: истинският сървърен код върви в браузъра, със запис в localStorage.
import { createGame } from '../../server/game/game.js';
import { TICK_HZ } from '../../shared/constants.js';
import { T } from '../i18n/index.js';

const KEY = 'z681.save';
let game = null;
// Соло паролата пази само локален запис; не е защита.
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return 'solo' + (h >>> 0); };

/** Един активен таб: два свята биха презаписвали един и същ запис. */
async function onlyTab() {
  if (!navigator.locks) return true;
  return new Promise((ok) => { navigator.locks.request(KEY, { ifAvailable: true }, (l) => { ok(!!l); return l ? new Promise(() => {}) : undefined; }).catch(() => ok(true)); });
}
export async function createSoloLink(receive) {
  if (!game && !(await onlyTab())) throw new Error(T('Играта вече е отворена в друг раздел. Затвори го и презареди.'));
  if (!game) {
    game = createGame({
      now: () => Date.now(),
      storage: {
        load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
        save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* паметта е пълна или забранена */ } },
        hash, verify: (p, h) => hash(p) === h, local: true, // паролата е служебна (main.js) и не минава през проверката за лесни
      },
    });
    setInterval(() => game.tick(), 1000 / TICK_HZ);
    setInterval(() => game.save(), 20000);
    addEventListener('pagehide', () => game.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
  }
  // structuredClone пази клиента и сървъра от споделени обекти
  const conn = game.connect((m) => { const c = structuredClone(m); queueMicrotask(() => receive(c)); }, { admin: true });
  return { send: (m) => { const c = structuredClone(m); queueMicrotask(() => conn.receive(c)); }, close: () => conn.close() };
}
