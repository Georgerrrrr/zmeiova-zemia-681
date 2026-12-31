// Сървър: статични файлове + WebSocket на /ws. `node server/index.js` или import { startServer } (десктоп приложението).
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { TICK_HZ } from '../shared/constants.js';
import { pack } from '../shared/wire.js';
import { createStorage } from './storage.js';
import { createGame } from './game/game.js';
import { createReports } from './reports.js';
import { readDoor } from './vrata.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SAVE_MS = 30e3, MAX_MSG = 32 * 1024, MAX_CONN = 300, MAX_PER_IP = 12, MAX_BUFFER = 8 * 1024 * 1024;
/** През тунела всички идват от този компютър; истинският адрес е в заглавката и се вярва само на местна връзка. */
export const clientIp = (req) => { const a = req.socket.remoteAddress || ''; return /^(::ffff:)?127\.|^::1$/.test(a) && typeof req.headers['cf-connecting-ip'] === 'string' ? req.headers['cf-connecting-ip'].slice(0, 45) : a; };
/** Админ е само домакинът: от същия компютър, по местен адрес, не през тунел или прокси и не от чужда страница. ADMIN=off го изключва.
 *  Приложението дава и таен ключ (ADMIN_KEY), който само неговият прозорец праща: така и суров TCP тунел не прави госта домакин. */
export const isHost = (req) => {
  const h = req.headers, local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
  if (process.env.ADMIN === 'off' || !/^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress || '') || !local.test(h.host || '')) return false;
  if (Object.keys(h).some((k) => k.startsWith('cf-') || k.startsWith('x-forwarded') || k === 'forwarded' || k === 'via' || k === 'x-real-ip')) return false;
  if (process.env.ADMIN_KEY && !String(req.url).endsWith('?k=' + process.env.ADMIN_KEY)) return false;
  return !h.origin || h.origin === `http://${h.host}`;
};
const gzip = promisify(zlib.gzip);

const threeRoot = () => { // в пакетирано приложение node_modules може да е на друго място
  for (let d = ROOT; ; d = path.dirname(d)) {
    const p = path.join(d, 'node_modules', 'three');
    if (fs.existsSync(p)) return p;
    if (path.dirname(d) === d) return path.join(ROOT, 'node_modules', 'three');
  }
};
// /server/game се дава, защото същият код върви и в браузъра (соло игра)
const MOUNTS = [['/shared/', path.join(ROOT, 'shared')], ['/vendor/three/', threeRoot()], ['/server/game/', path.join(ROOT, 'server', 'game')], ['/', path.join(ROOT, 'client')]];
const MIME = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', map: 'application/json; charset=utf-8', gltf: 'model/gltf+json', md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml', webmanifest: 'application/manifest+json; charset=utf-8',
  glb: 'model/gltf-binary', bin: 'application/octet-stream', wasm: 'application/wasm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', ico: 'image/x-icon',
  ktx2: 'image/ktx2', hdr: 'image/vnd.radiance', mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
};
const TEXT = new Set(['html', 'js', 'mjs', 'css', 'json', 'map', 'gltf', 'md', 'txt', 'svg', 'webmanifest', 'ttf', 'otf']);
const CODE = new Set(['html', 'js', 'mjs', 'css', 'json', 'webmanifest', 'map']);

/** Сглобената игра за браузъра (tools/build-brauzar.mjs): в пакета е brauzar/, при разработка dist/brauzar. null = няма я. */
export const webDir = () => [path.join(ROOT, 'brauzar'), path.join(ROOT, 'dist', 'brauzar')].find((d) => fs.existsSync(path.join(d, 'paket.json'))) || null;
/** /igra/…: адресите с отпечатък не се сменят никога; снимките и звукът са същите файлове като в client/assets. → {file, ever} или null */
function webFile(url, web) {
  const p = url.split(/[?#]/, 1)[0], a = /^\/igra\/(a-[0-9a-f]{10})(\/assets\/.+)$/.exec(p);
  if (a) return { file: resolveStatic(a[2]), ever: a[1] === web.assets };
  if (p === '/igra/') return { file: path.join(web.dir, 'index.html'), ever: false };
  return /^\/igra\/b\/[\w@/-][\w@/.-]*$/.test(p) && !p.includes('..') ? { file: path.join(web.dir, p.slice(6)), ever: true } : null;
}

/** URL → файл в позволените папки или null. */
export function resolveStatic(url) {
  let p;
  try { p = decodeURIComponent(url.split(/[?#]/, 1)[0]); } catch { return null; }
  if (!p.startsWith('/') || p.includes('\0') || p.includes('\\')) return null;
  if (p.split('/').some((s) => s.startsWith('.'))) return null; // „..“ и скрити файлове
  if (p.endsWith('/')) p += 'index.html';
  const [prefix, dir] = MOUNTS.find(([m]) => p.startsWith(m));
  const f = path.resolve(dir, p.slice(prefix.length));
  return f.startsWith(dir + path.sep) ? f : null;
}

/** Правилата за страницата (CSP): само свои файлове и връзка само към своя сървър. Вграденото в index.html минава по отпечатък, който се смята от самия файл.
 *  data:/blob: в снимките: екранът за зареждане на приложението (insertCSS), курсорите и снимката към доклада. Приложението вкарва своето (executeJavaScript, insertCSS) отвън и не му трябва изключение. */
export function pagePolicy(html = '') {
  const sums = (tag) => [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(new RegExp(`<${tag}(?![^>]*\\ssrc=)[^>]*>([\\s\\S]*?)</${tag}>`, 'gi'))].map((m) => ` 'sha256-${createHash('sha256').update(m[1].replace(/\r\n?/g, '\n')).digest('base64')}'`).join('');
  return `default-src 'none'; script-src 'self'${sums('script')}; style-src 'self'${sums('style')}; img-src 'self' data: blob:; font-src 'self'; media-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
}
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' };

function createStatic() {
  const dir = webDir(), web = dir && { dir, assets: JSON.parse(fs.readFileSync(path.join(dir, 'paket.json'), 'utf8')).assets };
  const rules = new Map(), strict = pagePolicy(); // rules: страница → {tag, csp}
  const zipped = new Map(); // файл → {tag, body}
  const bare = /[\\/]client[\\/]js[\\/]render[\\/]models-[\w-]+\.js$/, THREE_URL = "from '/vendor/three/build/three.module.js'"; // models-worker.js ги зарежда в Worker, където import map не важи
  return async (req, res) => {
    const head = { ...SAFE, 'Content-Security-Policy': strict, 'Access-Control-Allow-Origin': '*', 'Cross-Origin-Resource-Policy': 'cross-origin' };
    const end = (code, h, body) => { res.writeHead(code, { ...head, ...h }); res.end(req.method === 'HEAD' ? undefined : body); };
    const text = (code, msg, h) => end(code, { 'Content-Type': 'text/plain; charset=utf-8', ...h }, msg);
    if (req.method !== 'GET' && req.method !== 'HEAD') return text(405, 'Само GET.', { Allow: 'GET, HEAD' });
    const own = req.url.startsWith('/igra/') ? (web && webFile(req.url, web)) || { file: null } : null, file = own ? own.file : resolveStatic(req.url);
    let st = null;
    if (file) try { st = await fs.promises.stat(file); } catch { /* няма го */ }
    if (!st?.isFile()) return text(404, 'Няма такъв файл.');
    const ext = path.extname(file).slice(1).toLowerCase(), swap = bare.test(file), tag = `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}${swap ? 'w' : ''}"`;
    const read = async () => swap ? Buffer.from((await fs.promises.readFile(file, 'utf8')).replace("from 'three'", THREE_URL)) : fs.promises.readFile(file);
    const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', ETag: tag, 'Cache-Control': own?.ever ? 'public, max-age=31536000, immutable' : CODE.has(ext) ? 'private, no-cache' /* без private Cloudflare го прави на „помни 4 часа“ и играчът остава със стария код */ : 'public, max-age=3600, stale-while-revalidate=86400' };
    const isText = TEXT.has(ext);
    if (isText) h.Vary = 'Accept-Encoding';
    if (ext === 'html') { let r = rules.get(file); if (r?.tag !== tag) rules.set(file, r = { tag, csp: pagePolicy(await fs.promises.readFile(file, 'utf8')) }); h['Content-Security-Policy'] = r.csp; } // и при 304
    if (req.headers['if-none-match'] === tag) return end(304, h);
    if (isText && st.size > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      let z = zipped.get(file);
      if (z?.tag !== tag) { z = { tag, body: await gzip(await read(), { level: 6 }) }; zipped.set(file, z); }
      return end(200, { ...h, 'Content-Encoding': 'gzip', 'Content-Length': z.body.length }, z.body);
    }
    if (swap) return end(200, h, await read());
    if (!isText) h['Accept-Ranges'] = 'bytes';
    let from = 0, to = st.size - 1, code = 200;
    const r = !isText && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); // звукът в Safari иска части
    if (r && (r[1] || r[2])) {
      if (r[1]) { from = +r[1]; if (r[2]) to = Math.min(to, +r[2]); } else from = Math.max(0, st.size - +r[2]);
      if (from > to) return text(416, '', { 'Content-Range': `bytes */${st.size}` });
      code = 206; h['Content-Range'] = `bytes ${from}-${to}/${st.size}`;
    }
    h['Content-Length'] = to - from + 1;
    if (req.method === 'HEAD' || !st.size) return end(code, h);
    res.writeHead(code, { ...head, ...h });
    const stream = fs.createReadStream(file, { start: from, end: to });
    stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy());
    stream.pipe(res);
  };
}

/** Адресите в домашната мрежа, на които приятелите могат да влязат. */
export const lanAddresses = () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')).map((i) => i.address);

const gameVersion = () => { try { return String(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version); } catch { return ''; } };

/** → {port, urls, stats(), guests(), close()} ; close() записва играта и освобождава порта. port: 0 = свободен порт. onReport(id): дошъл е доклад (F2). */
/** Смята предварително скъпото (разполагането на враговете), без порт и без запис: после startServer в същия процес тръгва веднага. */
export function warmUp() { createGame({ storage: { load: () => null, save() {} }, now: Date.now }); }
export async function startServer({ port = 8080, saveDir = path.join(ROOT, 'save'), host = '0.0.0.0', version = gameVersion(), onReport, collects, official = false, owner = null, door = null, storage = null, saveMs = SAVE_MS, onPlayer = null, onTest = null, onLedger = null, onAlarm = null, now = Date.now } = {}) { // now: часовникът на света; подава го само пробната версия (desktop/proba)
  const files = createStatic(); let report = null, game = null, again = false; // again: сървърът тръгва пак веднага, играчите да се върнат сами
  const serve = async (req, res) => (game && req.url.split('?', 1)[0] === '/world' ? (res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }), void res.end(JSON.stringify({ id: game.worldId, version }))) : report && req.url.split('?', 1)[0] === '/report' ? report(req, res) : files(req, res));
  const server = http.createServer((req, res) => { serve(req, res).catch((e) => { console.error('Заявка:', e.message); if (!res.headersSent) res.writeHead(500); res.end(); }); });
  // Първо портът, после светът: втори сървър върху същия запис не бива да тръгва.
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, host, () => { server.off('error', no); ok(); }); });
  try { game = createGame({ storage: storage || createStorage(path.resolve(saveDir)), now, official, owner, onPlayer, onTest, onLedger, onAlarm }); await storage?.flush(); } catch (e) { server.close(); throw e; }
  report = createReports({ dir: path.join(path.resolve(saveDir), 'reports'), userOf: game.userOf, version, onReport, collects });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MSG, perMessageDeflate: false }); // всеки Origin е добре: няма бисквитки, входът е с парола
  wss.on('error', (e) => console.error('WebSocket:', e.message));
  wss.on('connection', (ws, req) => {
    ws.on('error', () => {}); // счупена връзка: следва 'close'
    if (wss.clients.size > MAX_CONN) return ws.close(1013, 'full');
    const via = readDoor(req, door); ws.from = via?.ip || clientIp(req); if (official) { let n = 0; for (const c of wss.clients) if (c.from === ws.from) n++; if (n > MAX_PER_IP) return ws.close(1013, 'full'); } // един адрес не може да заеме целия свят; цяла къща пак се събира
    ws.host = isHost(req); ws.silent = 0; ws.on('pong', () => { ws.silent = 0; });
    const conn = game.connect((o) => {
      if (ws.readyState !== ws.OPEN) return;
      if (ws.bufferedAmount > MAX_BUFFER) { console.log(`Връзка прекъсната: не смогва да приема (${game.world.players.size} играчи)`); return ws.terminate(); }
      ws.send((ws.short && pack(o)) || JSON.stringify(o));
    }, { ip: ws.from, by: via?.by || '', admin: !official && isHost(req), close: () => (again ? ws.close(1012, 'restart') : ws.close(4000, 'bye')) });
    ws.on('message', (raw, binary) => {
      ws.silent = 0;
      if (binary) return;
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m?.t === 'wire') { ws.short = m.v === 1; return; } // приложението чете кратки снимки (shared/wire.js); който не каже, получава текст
      conn.receive(m);
    });
    ws.on('close', () => conn.close());
  });

  const times = new Float32Array(1200); let n = 0; // последната минута
  const tick = setInterval(() => { const t = performance.now(); game.tick(); times[n++ % times.length] = performance.now() - t; }, 1000 / TICK_HZ);
  const beat = setInterval(() => { for (const ws of wss.clients) { if (ws.silent >= 4) { console.log('Връзка прекъсната: мълчи над минута'); ws.terminate(); } else { ws.silent++; ws.ping(); } } }, 20e3); // лош интернет или задръстен компютър мълчи и по половин минута
  const saver = setInterval(() => { Promise.resolve().then(() => game.save(true)).catch((e) => console.error('Записът не успя:', e.message)); }, saveMs);

  const real = server.address().port, lan = host === '0.0.0.0' || host === '::' ? lanAddresses() : [];
  let closing = null;
  return {
    port: real, urls: { local: `http://localhost:${real}`, lan: lan.map((a) => `http://${a}:${real}`) },
    save: () => game.save(),
    /** Свързаните освен домакина: приложението пита по това дали да спре света за всички. */
    guests: () => [...wss.clients].filter((ws) => ws.readyState === ws.OPEN && !ws.host).length,
    /** Съобщение до всички играчи. */
    tell(text) { for (const p of game.world.players.values()) game.world.system(p, { text }); },
    stats() { // време на tick в ms
      const a = Array.from(times.subarray(0, Math.min(n, times.length))).sort((x, y) => x - y), at = (q) => a[Math.min(a.length - 1, Math.floor(a.length * q))] || 0;
      return { ticks: n, avg: a.reduce((x, y) => x + y, 0) / (a.length || 1), p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1), players: game.world.players.size - game.bots(), bots: game.bots(), entities: game.world.entities.size };
    },
    close: (restart = false) => (closing ||= (async () => {
      again = restart;
      clearInterval(tick); clearInterval(beat); clearInterval(saver);
      game.closeAll();
      let err = null; try { await game.save(); } catch (e) { err = e; }
      for (const ws of wss.clients) ws.terminate();
      wss.close(); server.closeAllConnections?.();
      await new Promise((ok) => server.close(ok));
      if (err) throw err;
    })()),
  };
}

async function main() {
  const want = process.env.PORT === undefined || process.env.PORT === '' ? 8080 : Number(process.env.PORT);
  if (!Number.isInteger(want) || want < 0 || want > 65535) { console.error(`Невалиден PORT: ${process.env.PORT}`); process.exit(1); }
  let srv;
  try { srv = await startServer({ port: want, saveDir: process.env.SAVE_DIR || undefined }); } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `Порт ${want} е зает. Спри другата програма или избери друг: PORT=8090 npm start` : `Сървърът не тръгна: ${e.message}`);
    process.exit(1);
  }
  console.log(`\n  681: Земя на змейове\n\n  На този компютър:    ${srv.urls.local}`);
  if (srv.urls.lan.length) srv.urls.lan.forEach((u, i) => console.log(`  ${i ? '                    ' : 'За приятели в мрежата:'} ${u}`)); else console.log('  Няма открита локална мрежа.');
  console.log('\n  Спиране: Ctrl+C (играта се записва сама)\n');
  let stopping = false;
  const stop = async (code) => { if (stopping) return; stopping = true; try { await srv.close(); console.log('Играта е записана. До скоро!'); } catch (e) { console.error('Записът не успя:', e.message); code = 1; } process.exit(code); };
  process.on('SIGINT', () => stop(0)); process.on('SIGTERM', () => stop(0)); process.on('SIGHUP', () => stop(0));
  process.on('uncaughtException', (e) => { console.error('Неочаквана грешка:', e); stop(1); });
}
if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
