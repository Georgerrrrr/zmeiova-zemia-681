// Доклади за бъгове (F2): POST /report → <записи>/reports/<id>/{report.json,shot.jpg}. docs/CONTRACT.md §14.
// Всичко в доклада е чужд вход: проверява се, ограничава се и само се записва.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export const MAX_BODY = 3 * 1024 * 1024, MAX_TEXT = 2000, MAX_ON_DISK = 300;
export const ID_RE = /^\d{8}-\d{6}-[0-9a-f]{8}$/;
/** Докладите се пазят 90 дни, после се трият сами: от папката на домакина (тук), от хранилището (cloud/doklad-worker.js). */
export const KEEP_MS = 90 * 864e5;
export const reportTime = (id) => Date.UTC(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8), +id.slice(9, 11), +id.slice(11, 13), +id.slice(13, 15));
/** Маха докладите над 90 дни, пратени или не. → колко */
export async function pruneReports(dir, now = Date.now()) {
  let names = [], n = 0; try { names = await fs.promises.readdir(dir); } catch { return 0; }
  for (const id of names) if (ID_RE.test(id) && reportTime(id) < now - KEEP_MS) try { await fs.promises.rm(path.join(dir, id), { recursive: true, force: true }); n++; } catch (e) { console.error('Стар доклад не се изтри:', e.code || e.message); }
  return n;
}
const FORWARD = Symbol('forward');
const MAX_BUSY = 8, BODY_MS = 120e3; // 3 MB през бавен домашен интернет отнемат до минута
const INFO = ['version', 'time', 'name', 'race', 'classId', 'level', 'region', 'x', 'y', 'z', 'anim', 'quality', 'fps', 'ping', 'gpu', 'screen', 'lang', 'solo', 'quests', 'target', 'errors'];
const MSG = {
  auth: 'Влез в играта, за да пратиш доклад.', busy: 'Предишният доклад още се праща.', full: 'При домакина има твърде много доклади.',
  big: 'Докладът е твърде голям.', bad: 'Докладът не е попълнен правилно.', shot: 'Снимката не е истински jpg.', fail: 'Докладът не можа да се запише.', method: 'Само POST.',
};
const STATUS = { auth: 401, busy: 429, full: 507, big: 413, bad: 400, shot: 400, fail: 500, method: 405 };
class Refuse extends Error { constructor(code) { super(code); this.code = code; } }

// eslint-disable-next-line no-control-regex
const plain = (s) => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ');
/** Грешките носят адреса на страницата и пътища от диска: махаме ги. */
const noAddress = (s) => s.replace(/\b(?:https?|wss?|file):\/\/[^\s/)]*/gi, '').replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '*').replace(/([\\/](?:Users|home)[\\/])[^\\/\s]+/gi, '$1*');
function clean(v, depth = 2) {
  if (typeof v === 'string') return noAddress(plain(v)).slice(0, 300);
  if (typeof v === 'boolean' || Number.isFinite(v)) return v;
  if (!v || typeof v !== 'object' || !depth) return null;
  if (Array.isArray(v)) return v.slice(0, 30).map((x) => clean(x, depth - 1));
  return Object.fromEntries(Object.entries(v).slice(0, 10).filter(([k]) => /^[a-z]\w{0,19}$/i.test(k)).map(([k, x]) => [k, clean(x, depth - 1)]));
}
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

/** Тялото → {kind, text, info, jpg}; хвърля Refuse. */
export function parseReport(raw) {
  let m; try { m = JSON.parse(raw); } catch { throw new Refuse('bad'); }
  if (!isObj(m) || (m.kind !== 'bug' && m.kind !== 'idea') || typeof m.text !== 'string') throw new Refuse('bad');
  const text = plain(m.text.replace(/\r\n?/g, '\n')).trim();
  if (!text || text.length > MAX_TEXT) throw new Refuse('bad');
  if (m.info != null && !isObj(m.info)) throw new Refuse('bad');
  const info = Object.fromEntries(INFO.filter((k) => Object.hasOwn(m.info || {}, k)).map((k) => [k, clean(m.info[k], 3)]));
  let jpg = null;
  if (m.shot != null) {
    if (typeof m.shot !== 'string' || m.shot.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(m.shot)) throw new Refuse('shot');
    jpg = Buffer.from(m.shot, 'base64');
    if (jpg.length < 4 || jpg[0] !== 0xff || jpg[1] !== 0xd8 || jpg[2] !== 0xff) throw new Refuse('shot');
  }
  return { kind: m.kind, text, info, jpg };
}

/** Чете до MAX_BODY; null = връзката прекъсна. keep=false само изчаква клиента да допрати, за да види отговора. */
function readBody(req, keep = true) {
  return new Promise((ok, no) => {
    if (req.destroyed) return ok(null); // прекъснала е, преди да почнем да четем: „close“ вече е минал
    const parts = []; let n = 0;
    const end = (fn, v) => { clearTimeout(timer); req.off('data', data); fn(v); };
    const data = (b) => { n += b.length; if (n > MAX_BODY) end(no, new Refuse('big')); else if (keep) parts.push(b); };
    const timer = setTimeout(() => { end(ok, null); req.destroy(); }, BODY_MS);
    req.on('data', data); req.once('end', () => end(ok, Buffer.concat(parts))); req.once('close', () => end(ok, null)); req.once('error', () => end(ok, null));
  });
}

/**
 * userOf(жетон) → ключ на влязъл акаунт или null; onReport(id) след успешен запис.
 * collects(): домакинът качва докладите при създателя; тогава приема и чакащите доклади от чуждите светове на гостите (заглавие x-681-forward).
 */
export function createReports({ dir, userOf, collects = () => false, version = '', now = Date.now, onReport }) {
  const busy = new Set(); // акаунти с доклад в момента: по един наведнъж, иначе без ограничение на броя
  const names = async () => { try { return await fs.promises.readdir(dir); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };
  const count = async () => (await names()).filter((n) => ID_RE.test(n)).length;
  /** Пълна папка: маха най-стария вече качен доклад (носи файл „sent“); некачените не се пипат. */
  async function makeRoom() {
    for (const n of (await names()).filter((x) => ID_RE.test(x)).sort()) if (fs.existsSync(path.join(dir, n, 'sent'))) { await fs.promises.rm(path.join(dir, n), { recursive: true, force: true }); return true; }
    return false;
  }
  names().then((l) => Promise.all(l.filter((n) => n.startsWith('.tmp-')).map((n) => fs.promises.rm(path.join(dir, n), { recursive: true, force: true })))).catch(() => {}); // останки от спрян запис

  pruneReports(dir, now()); setInterval(() => pruneReports(dir, now()), 6 * 3600e3).unref?.();

  async function save(r) {
    const at = new Date(now()).toISOString(), id = `${at.slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${randomBytes(4).toString('hex')}`;
    const tmp = path.join(dir, '.tmp-' + id);
    try {
      await fs.promises.mkdir(tmp, { recursive: true });
      if (r.jpg) await fs.promises.writeFile(path.join(tmp, 'shot.jpg'), r.jpg, { mode: 0o600 });
      await fs.promises.writeFile(path.join(tmp, 'report.json'), JSON.stringify({ id, received: at, server: version, kind: r.kind, text: r.text, shot: !!r.jpg, info: r.info }, null, 2) + '\n', { mode: 0o600 });
      await fs.promises.rename(tmp, path.join(dir, id)); // появява се наведнъж и цял
    } catch (e) { await fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => {}); throw e; }
    return id;
  }

  async function accept(req) {
    const pass = req.headers['x-681-forward'] === '1' && collects() ? FORWARD : null; // без акаунт: гостите вървят един по един
    const tk = req.headers['x-681-token'], user = pass || (typeof tk === 'string' && tk.length <= 100 ? userOf(tk) : null);
    if (!user) throw new Refuse('auth');
    if (busy.has(user) || busy.size >= MAX_BUSY) throw new Refuse('busy');
    busy.add(user);
    try {
      if (Number(req.headers['content-length']) > MAX_BODY) throw new Refuse('big');
      if (await count() + busy.size > MAX_ON_DISK && !await makeRoom()) throw new Refuse('full');
      const raw = await readBody(req); if (!raw || !req.complete) return null;
      return await save(parseReport(raw.toString('utf8')));
    } finally { busy.delete(user); }
  }

  return async function handle(req, res) {
    const head = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }; // без бисквитки: пропускът е жетонът
    const answer = (code, o, h) => { if (res.destroyed || res.headersSent) return; const b = JSON.stringify(o); res.writeHead(code, { ...head, 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(b), ...h }); res.end(b); };
    if (req.method === 'OPTIONS') { res.writeHead(204, { ...head, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type, x-681-token', 'Access-Control-Max-Age': '600' }); return res.end(); }
    if (req.method === 'GET') return answer(200, { ok: true, collects: !!collects() });
    try {
      if (req.method !== 'POST') throw new Refuse('method');
      const id = await accept(req); if (!id) return;
      answer(200, { ok: true, id });
      try { onReport?.(id); } catch (e) { console.error('Доклад:', e.message); }
    } catch (e) {
      const code = e instanceof Refuse ? e.code : 'fail'; if (code === 'fail') console.error('Доклад:', e.message);
      const large = code === 'big' || Number(req.headers['content-length']) > MAX_BODY;
      if (!large && !req.readableEnded) try { await readBody(req, false); } catch { /* твърде дълго: затваряме */ }
      answer(STATUS[code], { ok: false, code, msg: MSG[code] }, { ...(req.complete ? {} : { Connection: 'close' }), ...(code === 'method' ? { Allow: 'GET, POST, OPTIONS' } : {}) });
      if (!req.complete) { req.resume(); setTimeout(() => req.destroy(), 2000).unref(); }
    }
  };
}
