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
  const key = s === location.host && /^#host=([\w-]+)$/.exec(location.hash)?.[1]; // приложението дава на домакина ключ за админ панела
  return `${secure ? 'wss' : 'ws'}://${s}/ws${key ? '?k=' + key : ''}`;
}

// Кратко прекъсване (домашен интернет, тунел): връща се сам в същия герой, без нова парола
const back = { server: null, token: null, charId: null, until: 0 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function lost(msg) { reset(); setPhase('login'); bus.emit('msg:error', { t: 'error', msg, code: 'disconnected' }); }
async function comeBack() {
  const run = back.until = performance.now() + 60000, inGame = state.phase === 'game';
  if (inGame) bus.emit('msg:toast', { t: 'toast', kind: 'error', text: T('Връзката прекъсна. Свързвам те отново…') });
  for (let n = 0; performance.now() < run && back.until === run && !link; n++) {
    await wait(Math.min(1000 + n * 700, 5000)); if (back.until !== run || link) return;
    try { await open(back.server); } catch { continue; }
    back.enter = inGame ? back.charId : null; net.send({ t: 'auth', mode: 'token', token: back.token }); return;
  }
  if (back.until === run && !link) lost(T('Връзката със сървъра прекъсна.'));
}

export async function connect(server) {
  net.close(); back.until = 0; back.token = null; back.server = server;
  try { return await open(server); } catch (e) { if (!e.slow) throw e; return open(server); } // много бавна машина: още един опит
}
async function open(server) {
  if (state.solo) {
    const { createSoloLink } = await import('./solo.js');
    link = await createSoloLink(receive);
    return;
  }
  await new Promise((ok, fail) => {
    let ws; try { ws = new WebSocket(wsUrl(server)); } catch { fail(new Error(T('Невалиден адрес на сървър.'))); return; }
    // На слаба машина първото рисуване спира страницата за секунди: преди отказ даваме ход на вече дошлия отговор
    const timer = setTimeout(() => setTimeout(() => { if (ws.readyState === 1) return; link = null; ws.close(); fail(Object.assign(new Error(T('Сървърът не отговаря.')), { slow: true })); }, 1000), 20000);
    ws.onopen = () => { clearTimeout(timer); ok(); };
    ws.onerror = () => { clearTimeout(timer); fail(new Error(T('Няма връзка със сървъра.'))); };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } receive(m); };
    ws.onclose = (ev) => {
      if (link?.ws !== ws) return;
      link = null;
      // 4000: сървърът сам затваря (вход от друго място)
      if (state.phase !== 'login') { if (back.token && ev.code !== 4000) comeBack(); else lost(T('Връзката със сървъра прекъсна.')); }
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
  state.party = null; state.near = null; state.duel = null; state.follow = null; setTarget(null);
  bus.emit('reset');
}

export const net = {
  send(o) { if (o.t === 'enter') back.charId = o.charId; link?.send(o); },
  close() { back.until = 0; const l = link; link = null; l?.close(); },
  get connected() { return !!link; },
  /** Доклад (F2): същият сървър, от който играем, и жетонът от authOk; null без връзка или в соло. */
  get report() { return link?.ws && back.token ? { url: link.ws.url.replace(/^ws/, 'http').replace(/\/ws(\?.*)?$/, '/report'), token: back.token } : null; },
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
  authOk(m) {
    state.chars = m.chars; back.token = m.token; back.until = 0; const id = back.enter; back.enter = null;
    if (id && m.chars.some((c) => c.id === id)) net.send({ t: 'enter', charId: id }); else setPhase('chars');
  },
  /** Сървърът е пускан наново и вече не помни сесията. */
  error(m) { if (m.code === 'auth' && back.until && state.phase !== 'login') { net.close(); back.token = null; lost(trMsg(m, 'msg')); } },
  chars(m) { state.chars = m.chars; if (state.phase === 'game') { reset(); setPhase('chars'); } },
  welcome(m) {
    reset();
    state.timeOffset = m.time - Date.now(); state.me = m.you; state.admin = m.admin === true; state.online = m.online || 1;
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
  correct(m) { if (!m.dash) Object.assign(state.pos, { x: m.x, y: m.y, z: m.z }); },
  duel(m) { state.duel = m; },
  duelEnd() { state.duel = null; },
  party(m) { state.party = m.members && m.members.length ? m.members : null; },
  pong(m) { state.ping = Math.round(performance.now() - m.c); state.online = m.online ?? state.online; state.timeOffset = m.time + state.ping / 2 - Date.now(); },
};

function receive(m) {
  if (!m || typeof m.t !== 'string') return;
  try { apply[m.t]?.(m); } catch (e) { console.error('[net]', m.t, e); }
  bus.emit('msg:' + m.t, m);
}
setInterval(() => { if (link && state.phase === 'game') net.send({ t: 'ping', c: performance.now() }); }, 4000);
