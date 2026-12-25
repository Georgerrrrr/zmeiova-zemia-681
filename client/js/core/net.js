// Връзка със сървъра (WebSocket или вграден соло сървър) и прилагане на съобщенията в state.
import { state, bus, setPhase, setTarget } from './state.js';
import { T, LANG, trMsg } from '../i18n/index.js';
import { MOBS } from '../../shared/data/mobs.js';
import { NPCS } from '../../shared/data/npcs.js';

let link = null;         // {send(obj), close()}
let snaps = null;        // приемник за снимките (interp)
export const setSnapSink = (s) => { snaps = s; };

function wsUrl(server) {
  let s = (server || '').trim();
  if (!s) s = location.host;
  if (/^wss?:\/\//.test(s)) return s.replace(/\/$/, '') + (/\/ws$/.test(s) ? '' : '/ws');
  const secure = /^https:/.test(s) || (!/^http:/.test(s) && location.protocol === 'https:');
  s = s.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!secure && !/:\d+$/.test(s) && s !== location.host) s += ':8080';
  return `${secure ? 'wss' : 'ws'}://${s}/ws`;
}

export async function connect(server) {
  net.close();
  if (state.solo) {
    const { createSoloLink } = await import('./solo.js');
    link = await createSoloLink(receive);
    return;
  }
  await new Promise((ok, fail) => {
    let ws; try { ws = new WebSocket(wsUrl(server)); } catch { fail(new Error(T('Невалиден адрес на сървър.'))); return; }
    const timer = setTimeout(() => { ws.close(); fail(new Error(T('Сървърът не отговаря.'))); }, 8000);
    ws.onopen = () => { clearTimeout(timer); ok(); };
    ws.onerror = () => { clearTimeout(timer); fail(new Error(T('Няма връзка със сървъра.'))); };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } receive(m); };
    ws.onclose = () => {
      if (link?.ws !== ws) return;
      link = null;
      if (state.phase !== 'login') { reset(); setPhase('login'); bus.emit('msg:error', { t: 'error', msg: T('Връзката със сървъра прекъсна.'), code: 'disconnected' }); }
    };
    link = { ws, send: (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }, close: () => ws.close() };
  });
}

/** Сървърът праща имената на български; на друг език ги вземаме по id от преведените данни. */
function localName(e) {
  if (LANG === 'bg') return;
  if (e.k) { e.name = trMsg(e, 'name'); return; } // гроб или торба: шаблон { k, v }
  const d = e.kind === 'mob' ? MOBS[e.mob] : e.kind === 'npc' ? NPCS[e.npc] : null;
  if (d) e.name = d.name;
}

function reset() {
  state.me = null; state.ents.clear(); state.structs.clear(); state.nodesDown.clear();
  state.party = null; state.near = null; state.buildPiece = null; setTarget(null);
  bus.emit('reset');
}

export const net = {
  send(o) { link?.send(o); },
  close() { const l = link; link = null; l?.close(); },
  get connected() { return !!link; },
};

const applyEvent = {
  nodeDown: (e) => state.nodesDown.add(e.node),
  nodeUp: (e) => state.nodesDown.delete(e.node),
  structAdd: (e) => state.structs.set(e.s.id, e.s),
  structDel: (e) => state.structs.delete(e.id),
  structHp: (e) => { const s = state.structs.get(e.id); if (s) s.hp = e.hp; },
  structOpen: (e) => { const s = state.structs.get(e.id); if (s) s.open = e.open; },
};

const apply = {
  authOk(m) { state.chars = m.chars; setPhase('chars'); },
  chars(m) { state.chars = m.chars; if (state.phase === 'game') { reset(); setPhase('chars'); } },
  welcome(m) {
    reset();
    state.timeOffset = m.time - Date.now(); state.me = m.you; state.online = m.online || 1;
    for (const id of m.down || []) state.nodesDown.add(id);
    for (const s of m.structs || []) state.structs.set(s.id, s);
    Object.assign(state.pos, { x: m.you.x, y: m.you.y, z: m.you.z, yaw: m.you.yaw || 0 });
    bus.emit('enter');
    setPhase('game');
  },
  self(m) {
    if (!state.me) return;
    const keys = Object.keys(m).filter((k) => k !== 't');
    for (const k of keys) state.me[k] = m[k];
    if ('target' in m && m.target !== state.targetId) setTarget(m.target);
    bus.emit('self', keys);
  },
  snap(m) {
    for (const e of m.add || []) { localName(e); state.ents.set(e.id, e); bus.emit('entAdd', e); }
    for (const u of m.upd || []) { const e = state.ents.get(u.id); if (!e) continue; Object.assign(e, u); bus.emit('entUpd', u); }
    for (const id of m.del || []) { state.ents.delete(id); if (state.targetId === id) { setTarget(null); net.send({ t: 'target', id: null }); } bus.emit('entDel', id); }
    snaps?.(m);
  },
  ev(m) {
    for (const e of m.list || []) { applyEvent[e.k]?.(e); bus.emit('ev', e); bus.emit('ev:' + e.k, e); }
  },
  correct(m) { Object.assign(state.pos, { x: m.x, y: m.y, z: m.z }); },
  party(m) { state.party = m.members && m.members.length ? m.members : null; },
  pong(m) { state.ping = Math.round(performance.now() - m.c); state.online = m.online ?? state.online; state.timeOffset = m.time + state.ping / 2 - Date.now(); },
};

function receive(m) {
  if (!m || typeof m.t !== 'string') return;
  try { apply[m.t]?.(m); } catch (e) { console.error('[net]', m.t, e); }
  bus.emit('msg:' + m.t, m);
}
setInterval(() => { if (link && state.phase === 'game') net.send({ t: 'ping', c: performance.now() }); }, 4000);
