// Официалният свят сменя линка си, докато играч е вътре: вижда съобщение, приложението намира новия адрес и го връща в същия герой, в същия прозорец.
// node tools/ci/moved-check.mjs   (Linux: под xvfb-run)
import { createRequire } from 'node:module';
import fs from 'node:fs'; import http from 'node:http'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path';
import { startServer } from '../../server/index.js';
const require = createRequire(import.meta.url), { _electron } = (() => { try { return require('playwright-core'); } catch { return require('playwright'); } })(), T = fs.mkdtempSync(path.join(os.tmpdir(), 'moved-')), DATA = path.join(T, 'данни');
const sleep = (t) => new Promise((r) => setTimeout(r, t)), until = async (f, t, ms = 60000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) try { const v = await f(); if (v) { console.log('✔', t); return v; } } catch (e) { last = e; } throw new Error('НЕ МИНА навреме: ' + t + ' ' + (last?.message || '')); };
const srv = await startServer({ port: 0, host: '127.0.0.1', saveDir: path.join(T, 'свят'), official: true });
/** Линкът: врата към света, която може да изчезне. */
const door = async () => { const all = new Set(), s = net.createServer((a) => { const b = net.connect(srv.port, '127.0.0.1'); for (const x of [a, b]) { all.add(x); x.on('error', () => {}); x.on('close', () => { a.destroy(); b.destroy(); all.delete(x); }); } a.pipe(b).pipe(a); }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${s.address().port}`, close() { s.close(); for (const x of all) x.destroy(); } }; };
let at = null; const where = http.createServer((q, r) => { r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify({ url: at })); }); await new Promise((r) => where.listen(0, '127.0.0.1', r));
const one = await door(); at = one.url; let app = null, bad = 0; const guard = setTimeout(() => { console.log('НЕ МИНА: твърде дълго'); app?.process().kill(); process.exit(1); }, 150000);
try {
  fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(path.join(DATA, 'prefs.json'), JSON.stringify({ news: '0.3.999999', screen: 'window', name: 'proba' }));
  app = await _electron.launch({ executablePath: process.env.APP || require(path.resolve('desktop/node_modules/electron')), args: [...(process.env.APP ? [] : ['desktop']), '--no-sandbox', '--enable-unsafe-swiftshader'], env: { ...process.env, Z681_DATA: DATA, Z681_FEED: 'http://127.0.0.1:9/', Z681_OFFICIAL: `http://127.0.0.1:${where.address().port}/official` }, timeout: 60000 });
  app.process().stdout.on('data', (d) => /линк|Error/.test(d) && process.stdout.write('  | ' + d)); app.process().stderr.on('data', (d) => /Error:/.test(d) && process.stdout.write('  | ' + d));
  const w = await app.firstWindow(); await w.waitForSelector('#signin:not([hidden])', { timeout: 60000 }); await w.evaluate(() => document.getElementById('news').close()); await w.click('#tabNew'); await w.fill('#accUser', 'strannik'); await w.fill('#accPass', 'kon-reka-lampa'); await w.click('#signGo'); await w.waitForSelector('#home:not([hidden])');
  let page = null; app.on('window', (x) => { page = x; });
  w.evaluate(() => app681.joinOfficial()).then((r) => r?.error && console.log(r.error), (e) => console.log(e.message)); await until(() => page, 'официалният свят се отваря', 60000);
  await app.evaluate(({ BrowserWindow: B }) => { for (const x of B.getAllWindows()) if (/^http/.test(x.webContents.getURL())) { x.setFullScreen(false); x.unmaximize(); x.setMinimumSize(200, 150); x.setSize(480, 300); } });
  await until(() => page.evaluate(() => window.__game?.state.phase === 'chars'), 'влиза без парола', 60000); await page.evaluate(() => __game.net.send({ t: 'createChar', name: 'Странник', classId: 'warrior', race: 'bulgar' })); await page.waitForFunction(() => __game.state.chars.length); await page.evaluate(() => __game.actions.enter(__game.state.chars[0].id));
  await until(() => page.evaluate(() => __game.state.phase === 'game' && __game.state.me.name === 'Странник'), 'героят е в света');
  await page.evaluate(() => { window.__say = []; __game.bus.on('msg:toast', (m) => window.__say.push(m.text)); }); at = null; one.close(); const t0 = Date.now();
  await until(() => page.evaluate(() => window.__say.some((t) => /прекъсна/.test(t))), 'играчът вижда, че връзката е прекъснала', 20000); await until(() => page.evaluate(() => window.__say.some((t) => /прави нова/.test(t))), 'и че сървърът прави нова', 60000);
  if (await page.evaluate(() => __game.state.phase) !== 'game') throw new Error('НЕ МИНА: изхвърлен е от света'); const two = await door(); at = two.url; const t1 = Date.now();
  await until(() => page.evaluate((u) => location.origin === u && window.__game?.state.phase === 'game' && __game.state.me.name, two.url), 'върна се сам в същия герой на новия адрес', 60000); console.log(`  ${((t1 - t0) / 1000).toFixed(0)} сек без линк, ${((Date.now() - t1) / 1000).toFixed(0)} сек след новия`);
  if (page.isClosed() || app.windows().filter((x) => /^http/.test(x.url())).length !== 1) throw new Error('НЕ МИНА: прозорецът не е същият'); console.log('Смяната на линка мина.');
} catch (e) { console.log(e.message); bad = 1; for (const x of app?.windows() || []) console.log(x.url(), await x.evaluate(() => JSON.stringify({ say: window.__say, roams: window.__roams, w: window.__game?.net.waiting, ph: window.__game?.state.phase })).catch((q) => q.message)); fs.mkdirSync('dist/ci', { recursive: true }); for (const [i, p] of (app?.windows() || []).entries()) await p.screenshot({ path: `dist/ci/moved-${i}.png`, timeout: 8000 }).catch(() => {}); }
clearTimeout(guard); app?.process().kill(); process.exit(bad);
