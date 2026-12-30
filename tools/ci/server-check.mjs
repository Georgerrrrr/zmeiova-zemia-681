// Официалният сървър от готовата папка: първо сваляне, обновяване с играч вътре, връщане от счупена версия. node tools/ci/server-check.mjs <готова папка>
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

const kit = path.resolve(process.argv[2]), win = process.platform === 'win32', T = fs.mkdtempSync(path.join(os.tmpdir(), 'srv-')), G = path.join(T, 'game'), F = path.join(T, 'feed'), sleep = (t) => new Promise((r) => setTimeout(r, t)), PORT = '8699';
const list = (d, o = {}) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) list(f, o); else if (f !== path.join(G, 'game.json')) { const b = fs.readFileSync(f); o[path.relative(G, f).split(path.sep).join('/')] = [crypto.createHash('sha256').update(b).digest('hex'), b.length]; } } return o; };
// малка игра: сървърът с данните и една страница, без моделите и звука
for (const d of ['server', 'shared']) fs.cpSync(d, path.join(G, d), { recursive: true }); for (const f of ['tunnel.js', 'quick.js']) fs.cpSync('desktop/' + f, path.join(G, 'desktop', f)); for (const m of ['ws', 'three']) fs.cpSync(fs.realpathSync('node_modules/' + m), path.join(G, 'node_modules', m), { recursive: true, filter: (f) => !/examples|src/.test(path.relative('node_modules', f)) || m === 'ws' });
for (const f of ['start.js', 'run.js', 'db.js', 'pg-local.js', 'objava.js', 'adres.js', 'obnova.js']) fs.cpSync('official/' + f, path.join(G, 'official', f)); fs.cpSync('client/index.html', path.join(G, 'client/index.html')); fs.cpSync('package.json', path.join(G, 'package.json'));
const publish = (version) => { fs.writeFileSync(path.join(G, 'game.json'), JSON.stringify({ version, engine: 'x', files: list(G) })); execFileSync(process.execPath, ['tools/pack-update.mjs', G, F]); };
const feed = http.createServer((q, r) => { const f = path.join(F, path.basename(q.url)), m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''); if (!fs.existsSync(f)) return r.writeHead(404).end(); const b = fs.readFileSync(f); if (m) { r.writeHead(206); r.end(b.subarray(+m[1], +m[2] + 1)); } else r.end(b); }); await new Promise((d) => feed.listen(0, '127.0.0.1', d));
let out = ''; const seen = async (re, what, ms = 60e3) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) if (re.test(out)) { console.log('✓', what); return; } throw new Error('НЕ МИНА: ' + what); };
const env = { ...process.env, CI: '1', LINK: '0', PORT, DB_PORT: '5694', Z681_LOOK_MS: '3000', Z681_WARN_MS: '3000', Z681_FEED: `http://127.0.0.1:${feed.address().port}/` };
let p = null; const start = () => { p = win ? spawn('cmd.exe', ['/c', path.join(kit, 'official-server.bat')], { env, stdio: ['ignore', 'pipe', 'pipe'] }) : spawn(path.join(kit, 'node'), ['boot.mjs'], { cwd: kit, env, stdio: ['ignore', 'pipe', 'pipe'] }); for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; process.stdout.write('  | ' + d); }); };
const join = (mode) => new Promise((ok, no) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), c = { ws, log: [], code: 0 }, send = (m) => ws.send(JSON.stringify(m)); let made = false; setTimeout(() => no(new Error('вход ' + mode)), 15e3); ws.on('error', no); ws.on('close', (x) => { c.code = x; }); ws.on('open', () => send({ t: 'auth', mode, user: 'proba', pass: 'tri-dumi-tuk1' }));
  ws.on('message', (d) => { const m = JSON.parse(d); c.log.push(m); if (m.t === 'authOk' && mode === 'register' && !made) { made = true; send({ t: 'createChar', name: 'Пробен', race: 'bulgar', classId: 'mage', look: {} }); } if ((m.t === 'chars' || m.t === 'authOk') && m.chars?.length) send({ t: 'enter', charId: m.chars[0].id }); if (m.t === 'welcome') { c.name = m.you.name; ok(c); } }); });
const ok = (v, what) => { if (!v) throw new Error('НЕ МИНА: ' + what); console.log('✓', what); }; let bad = 0;
try {
  publish('0.9.1'); start(); await seen(/Сървърът работи/, 'първо пускане: сваля играта и тръгва', 90e3); const a = await join('register'); ok(a.name === 'Пробен', 'играч влиза');
  fs.appendFileSync(path.join(G, 'server/index.js'), '\nconsole.log("НОВА-2");\n'); publish('0.9.2'); await seen(/НОВА-2/, 'новата версия тръгва сама'); ok(a.log.some((m) => m.t === 'chat' && /обновява след минута/.test(m.text)), 'играчът е предупреден'); ok(a.code === 1012, 'играчът знае да се върне');
  await sleep(2500); const b = await join('login'); ok(b.name === 'Пробен', 'героят е там'); b.ws.close(); await sleep(500);
  fs.appendFileSync(path.join(G, 'server/index.js'), '\nthrow new Error("счупена");\n'); publish('0.9.3'); await seen(/Версия 0\.9\.3 не работи\. Връщам 0\.9\.2/, 'счупената версия се връща'); await sleep(6000); const c = await join('login'); ok(c.name === 'Пробен', 'старата версия работи след връщането'); c.ws.close();
  if (win) { const w = execFileSync('powershell', ['-NoProfile', '-Command', "Get-Process postgres,initdb,pg_ctl,cloudflared -ErrorAction Ignore | Where-Object MainWindowHandle -ne 0 | ForEach-Object ProcessName; exit 0"], { encoding: 'utf8' }).trim(); ok(!w, 'базата няма свой прозорец ' + w); }
  { const sv = path.join(kit, 'save-official'), mark = path.join(sv, 'db.path'), pid = fs.readFileSync(path.join(fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8').trim() : sv, 'pg/postmaster.pid'), 'utf8').split('\n')[0].trim(); if (win) { try { execFileSync('taskkill', ['/T', '/F', '/PID', pid], { stdio: 'ignore' }); } catch { /* помощен процес на базата е свършил пръв; дали е спряла, казва следващият ред */ } } else process.kill(+pid, 'SIGQUIT'); await seen(/Базата пак работи/, 'спрялата база се вдига сама', 75e3); await sleep(12e3); const d = await join('login'); ok(d.name === 'Пробен', 'играта записва и работи след спряла база'); d.ws.close(); }
  ok((out.match(/Свалена е версия 0\.9\.3/g) || []).length === 1, 'лошата не се тегли пак');
} catch (e) { console.log(e.message); bad = 1; }
if (win) { try { execFileSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore' }); } catch { /* вече е спрян */ } } else { p.kill('SIGINT'); await Promise.race([new Promise((r) => p.on('exit', r)), sleep(15e3)]); if (!/Резервно копие/.test(out)) bad = 1; }
console.log(bad ? 'НЕ МИНА' : 'Официалният сървър мина.'); process.exit(bad);
