// Обновяване, докато се играе: известие в играта, теглене на заден план, „Презареди“ връща в същия герой с новата версия, а приятелят се връща сам.
// LINK=1: приятелят влиза през истински линк на Cloudflare.
// APP=<разпакованото приложение> node tools/ci/reload-check.mjs
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
const require = createRequire(import.meta.url), { _electron } = (() => { try { return require('playwright-core'); } catch { return require('playwright'); } })();
const APP = path.resolve(process.env.APP || 'dist/desktop/win-unpacked'), exe = path.join(APP, process.platform === 'win32' ? 'ZemiaNaZmeiove.exe' : 'zemia-na-zmeiove'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'zemia-reload-')), DATA = path.join(T, 'данни'), V = ['0.3.99990', '0.3.99991'];
const sleep = (t) => new Promise((r) => setTimeout(r, t)), step = (t) => console.log('✔ ' + t), must = (v, t) => { if (!v) throw new Error('НЕ МИНА: ' + t); step(t); };
const until = async (f, t, ms = 60000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { try { const v = await f(); if (v) { step(t); return v; } } catch (e) { last = e; } } throw new Error('НЕ МИНА навреме: ' + t + ' ' + (last?.message || '')); };
let feed = null, sent = 0; // няма обновяване, докато не го „пуснем“
const publish = (v, broken) => {
  const src = path.join(T, 'src'), out = path.join(T, 'feed-' + v); fs.rmSync(src, { recursive: true, force: true }); fs.cpSync(path.join(APP, 'resources/game'), src, { recursive: true });
  const g = JSON.parse(fs.readFileSync(path.join(src, 'game.json'), 'utf8')), put = (f, t) => { fs.appendFileSync(path.join(src, f), t); const b = fs.readFileSync(path.join(src, f)); g.files[f] = [crypto.createHash('sha256').update(b).digest('hex'), b.length]; };
  put('client/js/main.js', `\nwindow.__proba = '${v}';\n`); put('desktop/ui/launcher.css', '\n/* нов лаунчер */\n'); if (broken) put('server/index.js', '\nthrow new Error("счупена версия");\n');
  g.version = v; fs.writeFileSync(path.join(src, 'game.json'), JSON.stringify(g)); execFileSync(process.execPath, ['tools/pack-update.mjs', src, out], { stdio: 'ignore' }); feed = out;
};
const srv = http.createServer((q, r) => { const f = feed && path.join(feed, path.basename(q.url.split('?')[0])); if (!f || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } const m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), a = m ? +m[1] : 0, z = m ? +m[2] : fs.statSync(f).size - 1; sent += z - a + 1; r.writeHead(m ? 206 : 200, { 'Content-Length': z - a + 1 }); fs.createReadStream(f, { start: a, end: z }).pipe(r); });
await new Promise((d) => srv.listen(0, '127.0.0.1', d));
/** Причината се вижда и в списъка с проверки (annotation), дори ако дневникът се изгуби. */
const why = (text) => fs.writeSync(2, `НЕ МИНА: ${text}` + (process.env.GITHUB_ACTIONS ? `\n::error title=Презареждане::${String(text).replace(/%/g, '%25').replace(/\r?\n/g, '%0A').slice(0, 1500)}` : '') + '\n');
/** Затваря и децата на всяко приложение: живи копия задушават машината и качването на снимките. */
const stopAll = () => { for (const a of [app, ...pals.map((x) => x.app)]) { const q = a?.process(); if (!q?.pid) continue; try { if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(q.pid), '/T', '/F'], { stdio: 'ignore', timeout: 15000 }); else q.kill(); } catch { q.kill(); } } };
setInterval(() => console.log(`  … ${Math.round(process.uptime())} сек, свободна памет ${Math.round(os.freemem() / 1e6)} MB`), 30000).unref(); const FRIENDS = +process.env.FRIENDS || 1; let app = null; const pals = []; /* {app, page, name} */ const guard = setTimeout(() => { why('твърде дълго'); stopAll(); process.exit(1); }, +process.env.LIMIT || 280000);
const open = async (data, user, more = []) => { fs.mkdirSync(data, { recursive: true }); fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ news: '0.3.999999', screen: 'window' })); const a = await _electron.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', ...more], env: { ...process.env, Z681_DATA: data, Z681_FEED: `http://127.0.0.1:${srv.address().port}/` }, timeout: 90000 }); a.process().stdout.on('data', (d) => /презареждане/.test(d) && process.stdout.write('  ' + d)); a.process().stderr.on('data', (d) => /\[|rror/.test(d) && !/dbus|gpu|viz|ozone/i.test(d) && process.stderr.write(d)); await a.context().addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => setTimeout(() => raf(f), 1000); }); /* без видеокарта няколко игри наведнъж задушават машината: рисува се по кадър в секунда, в малък прозорец */ const w = await a.firstWindow(); await w.waitForSelector('#signin:not([hidden])', { timeout: 60000 }); await w.evaluate(() => document.getElementById('news').close()); await w.click('#tabNew'); await w.fill('#accUser', user); await w.fill('#accPass', 'kon-reka-lampa'); await w.click('#signGo'); await w.waitForSelector('#home:not([hidden])'); return [a, w]; };
/** Малък прозорец на играта: четири големи без видеокарта спряха цялата машина на GitHub. */
const small = (a) => a.evaluate(({ BrowserWindow: B }) => { for (const w of B.getAllWindows()) if (/^http/.test(w.webContents.getURL())) { w.setFullScreen(false); w.unmaximize(); w.setMinimumSize(200, 150); w.setSize(480, 300); } }).catch(() => {});
const play = async (p, name, a) => { await small(a); await p.waitForFunction(() => window.__game, null, { timeout: 90000 }); await p.waitForFunction(() => __game.state.phase === 'chars', null, { timeout: 60000 }); await p.evaluate((n) => __game.net.send({ t: 'createChar', name: n, classId: 'warrior', race: 'bulgar' }), name); await p.waitForFunction(() => __game.state.chars.length); await p.evaluate(() => { __game.actions.setSetting('quality', 'low'); __game.actions.enter(__game.state.chars[0].id); }); await p.waitForFunction(() => __game.state.phase === 'game'); await p.waitForFunction(() => { if (__game.intro.on) __game.intro.at = 99; return !__game.intro.on; }, null, { timeout: 60000, polling: 500 }); /* въведението крие известията, а без видеокарта трае минути */ };
const inGame = (p, v) => p.evaluate((v) => window.__proba === v && __game.state.phase === 'game' && __game.state.me.name, v);
try {
  let w; [app, w] = await open(DATA, 'proba');
  await w.click('label:has(#modeHost)'); const pg = app.waitForEvent('window', { timeout: 90000 }); await w.click('#play'); const game = await pg; await play(game, 'Домакин', app); const port = new URL(game.url()).port; step('с едно „Играй“ домакинът е в света си');
  let link = !!process.env.LINK, address = link ? await until(() => w.textContent('#link'), 'линкът през Cloudflare е готов', 260000) : `127.0.0.1:${port}`;
  const more = []; if (link) { // повреди ли се при Cloudflare публикуването на адреси, приятелят стига до същия линк през техен сървър направо: пътят е пак през интернет
    const host = new URL(address).hostname; if (await dns.resolve4(host).then((l) => l.length > 0, () => false)) step('адресът се намира от DNS'); else {
      const ip = (await dns.resolve4('trycloudflare.com'))[0], code = () => new Promise((ok) => https.get({ host: ip, servername: host, headers: { host }, path: '/', timeout: 8000 }, (r) => { r.resume(); ok(r.statusCode); }).on('error', () => ok(0)).on('timeout', function () { this.destroy(); })); let c = 0; for (let i = 0; i < 5 && c !== 200; i++) { c = await code(); if (c !== 200) await sleep(3000); }
      if (c === 530) { link = false; address = `127.0.0.1:${port}`; console.log('::warning title=Презареждане::Cloudflare не познава собствения си линк (530): авария при тях. Обновяването се проверява без линк.'); } // не е грешка на играта; другите проверки остават
      else { more.push(`--host-resolver-rules=MAP ${host} ${ip}`); console.log('  ВНИМАНИЕ: Cloudflare не е публикувал адреса в DNS; влизам в същия линк през ' + ip); }
    }
  }
  for (let i = 1; i <= FRIENDS; i++) {
    const name = 'Гостенин' + ['', 'а', 'ът'][i - 1], [a, gw] = await open(path.join(T, 'гост' + i), 'gostenin' + i, more); pals.push({ app: a, page: null, name });
    await gw.click('#joinOpen'); await gw.fill('#address', address); let page = null; a.on('window', (x) => { page = x; });
    for (let n = 0; n < 8 && !page; n++) { await gw.click('#joinForm .gold').catch(() => {}); for (let k = 0; k < 40 && !page; k++) await sleep(500); } // като човек: не стане ли, пак
    must(page, 'приятел ' + i + ' отвори играта' + (link ? ' през линка' : '')); pals[i - 1].page = page; await play(page, name, a);
  }
  step(`${FRIENDS} приятели играят, всеки от своето приложение`);
  publish(V[0]); const t0 = Date.now(); await until(() => game.locator('.appup .gold').isVisible(), 'известието излиза в играта само', 70000); console.log(`  след ${((Date.now() - t0) / 1000).toFixed(0)} сек`); for (const x of pals) await until(() => x.page.locator('.appup .gold').isVisible(), 'известието излиза и при ' + x.name, 70000); must(sent < 9e6, 'преди „Обнови“ не се тегли'); fs.mkdirSync('dist/ci', { recursive: true }); await game.screenshot({ path: 'dist/ci/izvestie.png' });
  await game.locator('.appup .gold').evaluate((b) => b.click()); await until(async () => /Презареди/i.test(await game.locator('.appup').innerText()), 'свалено, докато се играе'); must(await game.evaluate(() => __game.state.phase === 'game' && !window.__proba), 'играта не е прекъсвала'); await game.screenshot({ path: 'dist/ci/prezaredi.png' });
  for (const x of pals) { await x.page.locator('.appup .gold').evaluate((b) => b.click()); await until(async () => /Свалена/i.test(await x.page.locator('.appup').innerText()), 'свалено и при ' + x.name); } await pals[0].page.screenshot({ path: 'dist/ci/priyatel.png' });
  const t1 = Date.now(); await game.locator('.appup .gold').evaluate((b) => b.click()); must(await until(() => inGame(game, V[0]), 'след „Презареди“ е в играта с новата версия', 90000) === 'Домакин', JSON.stringify(await game.evaluate(() => ({ load: Math.round(performance.timing.loadEventEnd - performance.timing.navigationStart), now: Math.round(performance.now()), slow: performance.getEntriesByType('resource').sort((a, b) => b.duration - a.duration).slice(0, 5).map((x) => x.name.split('/').pop() + ' ' + Math.round(x.startTime) + '+' + Math.round(x.duration)), n: performance.getEntriesByType('resource').length }))) + ` същият герой, за ${((Date.now() - t1) / 1000).toFixed(0)} сек`);
  must(!game.isClosed() && app.windows().length === 2, 'същият прозорец'); await until(async () => (await w.textContent('#version')).includes(V[0]), 'лаунчерът показва новата версия');
  for (const x of pals) must(await until(() => inGame(x.page, V[0]), x.name + ' се върна сам, с новата версия', 90000) === x.name, `и със същия герой, до ${((Date.now() - t1) / 1000).toFixed(0)} сек след „Презареди“`);
  if (link) must(await w.textContent('#link') === address && (await Promise.all(pals.map((x) => x.page.evaluate(() => location.origin)))).every((o) => o === address), 'линкът е същият и всички са през него');
  publish(V[1], true); await app.evaluate(({ app: a }) => a.emit('browser-window-focus')); await sleep(1000); await until(async () => { if (await game.locator('.appup .gold').isVisible()) return true; await sleep(5000); await app.evaluate(({ app: a }) => a.emit('browser-window-focus')); return false; }, 'второ известие'); await game.locator('.appup .gold').evaluate((b) => b.click()); await until(async () => /Презареди/i.test(await game.locator('.appup').innerText()), 'и счупената е свалена'); await game.locator('.appup .gold').evaluate((b) => b.click()); await sleep(1500);
  must(await until(() => inGame(game, V[0]), 'счупена нова версия: играта се връща към старата', 90000) === 'Домакин', 'със същия герой'); console.log('Обновяването по време на игра мина.');
} catch (e) { why(e.message); process.exitCode = 1; for (const [i, p] of [...(app?.windows() || []), ...pals.flatMap((x) => x.app.windows())].entries()) await p.screenshot({ path: `dist/ci/greshka-${i}.png`, timeout: 8000 }).catch(() => {}); }
clearTimeout(guard); stopAll(); setTimeout(() => process.exit(), 1500);
