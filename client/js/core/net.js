// Връзка със сървъра (WebSocket или вграден соло сървър) и прилагане на съобщенията в state.
import { state, bus, setPhase, setTarget } from './state.js';
import { T, LANG, trMsg } from '../i18n/index.js';
import { MOBS } from '../../shared/data/mobs.js';
import { NPCS } from '../../shared/data/npcs.js';
import { unpack } from '../../shared/wire.js';
import { WEB, befriend, wsPath } from './pokana.js';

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
  return `${secure ? 'wss' : 'ws'}://${s}${s === location.host ? wsPath() : '/ws'}${key ? '?k=' + key : ''}`;
}

// Кратко прекъсване (домашен интернет, тунел): връща се сам в същия герой, без нова парола
const back = { server: null, token: null, charId: null, until: 0 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function lost(msg) { reset(); setPhase('login'); bus.emit('msg:error', { t: 'error', msg, code: 'disconnected' }); }
async function comeBack() {
  const roams = !!window.__roams, run = back.until = performance.now() + (roams ? 600000 : 60000), inGame = state.phase === 'game'; // __roams: официалният свят; при нов адрес приложението само отваря новата страница
  if (inGame) bus.emit('msg:toast', { t: 'toast', kind: 'error', text: T('Връзката прекъсна. Свързвам те отново…') });
  for (let n = 0; performance.now() < run && back.until === run && !link; n++) {
    if (roams && n && n % 6 === 0) bus.emit('msg:toast', { t: 'toast', kind: 'error', text: T('Още няма връзка. Сървърът прави нова, не затваряй играта: ще се върнеш сам.') });
    await wait(Math.min(1000 + n * 700, 5000)); if (back.until !== run || link) return;
    try { await open(back.server); } catch { continue; }
    back.enter = inGame ? back.charId : null; net.send({ t: 'auth', mode: 'token', token: back.token, owner: window.__account?.owner }); return;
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
    ws.binaryType = 'arraybuffer'; let opened = false; ws.onopen = () => { opened = true; clearTimeout(timer); ws.send('{"t":"wire","v":1}'); ok(); };
    ws.onerror = () => { clearTimeout(timer); if (ws.readyState !== 1 && link?.ws === ws && !opened) link = null; /* неуспешен опит не е ново прекъсване */ fail(new Error(T('Няма връзка със сървъра.'))); };
    ws.onmessage = (e) => { let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : unpack(e.data); } catch { return; } receive(m); };
    ws.onclose = (ev) => {
      if (link?.ws !== ws) return;
      link = null;
      // 4000: сървърът сам затваря (вход от друго място, спрян свят); 1012: тръгва пак веднага
      if (state.phase !== 'login') { if (back.token && ev.code !== 4000) comeBack(); else lost(T('Връзката със сървъра прекъсна.')); }
    };
    link = { ws, send: (o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }, close: () => ws.close() };
  });
}

/** След презареждане на страницата (нова версия): връща се в същия герой, без да се избира. Важи три минути и само веднъж. */
const AGAIN = 'z681.again';
function takeAgain() { try { const a = JSON.parse(sessionStorage.getItem(AGAIN)); sessionStorage.removeItem(AGAIN); return a && Date.now() - a.at < 180000 ? a.id : null; } catch { return null; } }

const deleting = new Set(); // героите, за които самият играч натисна „Изтрий“
/** Приложението е дало героите на играча (window.__heroes): носим ги в този свят, преди да се покажат. Редът е на приложението: своите и най-старите първи. */
function bringHeroes(enter, only) {
  const app = window.__heroes; if (!app || typeof app !== 'object') return false;
  if (enter) { net.send({ t: 'heroSync' }); return true; }
  const all = new Map(), gone = [...new Set([...(Array.isArray(app.gone) ? app.gone : []), ...state.heroGone])];
  for (const h of [...(Array.isArray(app.heroes) ? app.heroes : []), ...Object.values(state.heroPacks)]) if (h?.uid && (!only || only.includes(h.uid)) && !gone.includes(h.uid) && !(all.get(h.uid)?.rev >= h.rev)) all.set(h.uid, h);
  for (const h of [...all.values()].slice(0, 60)) net.send({ t: 'heroBring', hero: h });
  net.send({ t: 'heroSync', gone: gone.slice(-500) }); return true;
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
  send(o) { if (o.t === 'enter') back.charId = o.charId; else if (o.t === 'deleteChar') deleting.add(o.charId); link?.send(o); },
  close() { back.until = 0; const l = link; link = null; l?.close(); },
  again() { try { if (state.phase === 'game' && back.charId) sessionStorage.setItem(AGAIN, JSON.stringify({ id: back.charId, at: Date.now() })); } catch { /* ще се избере на ръка */ } },
  get connected() { return !!link; },
  /** Приложението пита, докато играем в официалния свят: прекъсната ли е връзката и с кой герой сме. */
  get waiting() { return !link && back.until > performance.now() ? { hero: state.phase === 'game' ? back.charId : null } : null; },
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

let freed = false; // приятелството от поканата се записва веднъж
const apply = {
  authOk(m) {
    state.official = m.official === true; state.chars = m.chars; back.token = m.token; back.until = 0; const id = back.enter ?? takeAgain(); back.enter = null;
    if (id && m.chars.some((c) => c.id === id)) { net.send({ t: 'enter', charId: id }); bringHeroes(true); return; }
    if (!freed) { freed = true; befriend(); }
    const at = link; if (bringHeroes()) setTimeout(() => { if (link === at && state.phase === 'login') setPhase('chars'); }, 8000); else setPhase('chars'); // иначе ги показва отговорът 'chars'
  },
  /** Акаунтът в официалния свят вече го няма: на входа, без нов опит за връзка. */
  accountGone(m) {
    back.token = null; net.close(); state.chars = []; state.official = false; try { localStorage.removeItem('z681.user'); localStorage.removeItem('z681.last'); sessionStorage.removeItem(AGAIN); } catch { /* без localStorage */ }
    lost(m.late ? T('Акаунтът ти е изтрит, но сървърът още го записва. Провери пак след няколко минути.') : T('Акаунтът ти и героите в него са изтрити от официалния свят. Влезеш ли пак, започваш отначало.'));
  },
  /** Сървърът е пускан наново и вече не помни сесията. */
  error(m) { if (m.code === 'auth' && back.until && state.phase !== 'login') { if ((window.__account || WEB) && !state.solo) { net.again(); location.reload(); return; } /* домакинът е пуснал нова версия: взимаме я и влизаме пак */ net.close(); back.token = null; lost(trMsg(m, 'msg')); } },
  chars(m) { state.chars = m.chars; if (state.phase === 'game') reset(); setPhase('chars'); },
  heroPack(m) { const h = m.hero; if (typeof h?.uid !== 'string') return; state.heroPacks[h.uid] = h; state.heroVer++; },
  heroGone(m) { for (const u of m.uids || []) { delete state.heroPacks[u]; if (!state.heroGone.includes(u)) state.heroGone.push(u); if (deleting.has(m.charId)) state.heroMine.push(u); } state.heroWorld = String(m.world || ''); state.heroVer++; },
  /** Сървърът не смогва или героят още е в света: носим ги пак след малко. */
  heroWait(m) { const at = link; setTimeout(() => { if (link === at && state.phase === 'chars' && Array.isArray(m.uids)) bringHeroes(false, m.uids); }, Math.min(60000, Math.max(2000, +m.ms || 5000))); },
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
    if ('target' in m && m.target !== state.targetId && !(m.target == null && String(state.targetId).startsWith('life:'))) setTarget(m.target);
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
