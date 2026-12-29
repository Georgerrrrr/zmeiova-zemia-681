// Истински Windows: тиха инсталация, пряк път, пускане, сървър за приятели, пет играчи отвън, запис, повторно пускане, деинсталиране.
// Без инсталатор: node tools/ci/windows-check.mjs <път до изпълнимия файл>
import { _electron } from 'playwright-core';
import WebSocket from 'ws';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const OUT = path.resolve('dist/ci'), DATA = path.join(os.tmpdir(), 'zemia681-ci'), sleep = (t) => new Promise((r) => setTimeout(r, t));
fs.mkdirSync(OUT, { recursive: true }); fs.rmSync(DATA, { recursive: true, force: true });
const step = (t) => console.log('✔ ' + t), must = (v, t) => { if (!v) throw new Error('НЕ МИНА: ' + t); step(t); };
const until = async (f, t, ms = 60000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) { const v = await f(); if (v) { step(t); return v; } } throw new Error('НЕ МИНА навреме: ' + t); };

let exe = process.argv[2], dir = null;
if (!exe) {
  const setup = fs.readdirSync('dist/desktop').find((f) => f.endsWith('-instalator.exe'));
  must(setup, 'инсталаторът е сглобен: ' + setup);
  execFileSync(path.resolve('dist/desktop', setup), ['/S'], { timeout: 300000 });
  const root = path.join(process.env.LOCALAPPDATA, 'Programs');
  exe = await until(() => { for (const d of fs.existsSync(root) ? fs.readdirSync(root) : []) { const f = path.join(root, d, 'ZemiaNaZmeiove.exe'); if (fs.existsSync(f)) return f; } return null; }, 'инсталира се без въпроси');
  dir = path.dirname(exe);
  await until(() => fs.readdirSync(path.join(os.homedir(), 'Desktop')).some((f) => f.startsWith('681')), 'има икона на работния плот');
}

const launch = async () => {
  const app = await _electron.launch({ executablePath: exe, args: process.platform === 'linux' ? ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-unsafe-swiftshader'], env: { ...process.env, Z681_DATA: DATA }, timeout: 90000 });
  const home = await app.firstWindow(); await home.waitForSelector('#newsOpen:not([hidden])', { timeout: 30000 }); if (await home.evaluate(() => document.getElementById('news').open)) throw new Error('НЕ МИНА: „Какво е ново“ закрива началния екран на нов играч'); return { app, home };
};
const openGame = async (app, click) => { const p = app.waitForEvent('window', { timeout: 60000 }); await click(); const g = await p; g.errors = []; g.on('pageerror', (e) => g.errors.push(e.message)); await g.waitForFunction(() => window.__game, null, { timeout: 180000 }); return g; };

const retry = async (f) => { for (let n = 1; ; n++) try { return await f(); } catch (e) { console.log(`опит ${n}: ${e.message}`); if (n >= 8) throw e; await sleep(4000); } };
const shot = async (page, name) => { const b = await page.screenshot({ type: 'jpeg', quality: 70, timeout: 120000 }); fs.writeFileSync(path.join(OUT, name + '.jpg'), b); if (process.env.CI) console.log(`СНИМКА ${name} ${b.toString('base64')}`); };
let done = false;
/** Играч отвън: истинска връзка към мрежовия адрес на домакина. */
async function friend(addr, i) {
  const c = { players: new Set(), log: [], name: 'Приятел' + 'абвгд'[i] }, ws = c.ws = new WebSocket(addr.replace(/^http/, 'ws') + '/ws');
  ws.on('close', (code, why) => { if (!done) console.log(`${c.name}: връзката падна, код ${code} ${why}`); });
  c.send = (m) => ws.send(JSON.stringify(m));
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.t !== 'snap') c.log.push(m); for (const e of m.add || []) if (e.kind === 'player') c.players.add(e.name); if (m.t === 'party') c.party = m.members; });
  await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
  const wait = async (f) => { for (let t = 0; t < 15000; t += 50) { const m = c.log.find(f); if (m) return m; await sleep(50); } throw new Error(c.name + ' не получи отговор'); };
  c.send({ t: 'auth', mode: 'register', user: 'priatel' + i, pass: 'kon-reka-lampa' + i }); await wait((m) => m.t === 'authOk');
  c.send({ t: 'createChar', name: c.name, race: 'bulgar', classId: 'warrior' });
  c.send({ t: 'enter', charId: (await wait((m) => m.t === 'chars' && m.chars.length)).chars[0].id }); return c;
}

const signIn = async (w, fresh) => { await w.waitForSelector('#signin:not([hidden]), #home:not([hidden])', { timeout: 30000 }); if (await w.isVisible('#home')) return step('акаунтът е запомнен'); await w.click(fresh ? '#tabNew' : '#tabIn'); await w.fill('#accUser', 'domakin'); await w.fill('#accPass', 'kon-reka-lampa'); await w.click('#signGo'); await w.waitForSelector('#home:not([hidden])', { timeout: 30000 }); step(fresh ? 'нов акаунт' : 'вход в акаунта'); };
let { app, home } = await launch();
step('приложението тръгва'); await sleep(800); await shot(home, '1-nachalo');
try {
  await signIn(home, true);
  await home.click('#settingsOpen'); await home.click('#expert summary'); await home.click('#lan'); await home.waitForSelector('#addresses code', { timeout: 10000 }); await shot(home, '1-nastroyki');
  const ip = (await home.$$eval('#addresses code', (e) => e.map((x) => x.textContent)))[0].split(':')[0]; await home.click('#settings [data-close]'); step('„Приятели в същата мрежа“ показва адрес');
  await home.click('label:has(#modeHost)'); const game = await openGame(app, () => home.click('#play')); step('с едно „Играй“ прозорецът на играта се зареди'); const addr = `${ip}:${new URL(game.url()).port}`;
  must((await fetch(`http://${addr}/`)).ok, 'играта се отваря в браузър от мрежовия адрес');
  // Линкът за приятели от други мрежи (Cloudflare). NO_LINK=1: където тунелът не е позволен.
  let link = null;
  if (!process.env.NO_LINK) {
    link = await until(() => home.textContent('#link'), 'линкът дойде на заден план', 120000);
    must(/^https:\/\/[a-z0-9.-]+\.trycloudflare\.com$/.test(link), 'линкът за приятели е готов');
    await until(async () => (await fetch(link + '/').catch(() => null))?.ok, 'играта се отваря през интернет от линка', 90000);
  }
  const F = await Promise.all([0, 1, 2, 3, 4].map((i) => retry(() => friend(link || `http://${addr}`, i))));
  await until(() => F.every((c) => c.players.size >= 4), 'петима приятели влязоха' + (link ? ' през интернет линка' : '') + ' и всеки вижда останалите', 30000);
  await game.waitForFunction(() => __game.state.phase === 'chars', null, { timeout: 240000 });
  await game.evaluate(() => __game.net.send({ t: 'createChar', name: 'Домакин', classId: 'warrior', race: 'bulgar' }));
  await game.waitForFunction(() => __game.state.chars.length, null, { timeout: 240000 });
  await game.evaluate(() => __game.actions.enter(__game.state.chars[0].id));
  await game.waitForFunction(() => __game.state.phase === 'game', null, { timeout: 240000 }); step('домакинът е в света');
  await game.waitForFunction(() => [...__game.state.ents.values()].filter((e) => e.kind === 'player').length >= 5, null, { timeout: 240000 }); step('домакинът вижда петимата');
  for (const c of F.slice(0, 4)) { await game.evaluate((n) => __game.net.send({ t: 'party', op: 'invite', name: n }), c.name); await until(() => c.log.some((m) => m.t === 'partyInvite'), c.name + ' получи покана', 20000); c.send({ t: 'party', op: 'accept' }); await sleep(300); }
  await until(() => F[0].party?.length === 5, 'дружина от петима', 20000);
  // мишката: само на „Цял екран" е затворена в прозореца. Тук екранът е един, затова затварянето се мери с прозорец, по-малък от него.
  if (process.platform === 'win32') {
    const mouse = () => app.evaluate(({ screen }) => { const m = globalThis.z681mouse, w = m.win; if (!w.isFocused()) { w.moveTop(); w.focus(); } return { focus: w.isFocused(), full: w.isFullScreen(), can: m.canHold, clip: m.clipNow(), all: screen.getPrimaryDisplay().size }; });
    const setMode = (k) => game.evaluate(async (q) => (await import('/js/core/fullscreen.js')).setAppScreen(q), k), tight = (m) => m.clip && m.clip.right - m.clip.left < m.all.width - 50, see = async (t) => console.log(t, JSON.stringify(await mouse()));
    must((await mouse()).can, 'командата на Windows за мишката е налична'); await until(async () => (await mouse()).full, 'играта тръгва на цял екран', 15000);
    await setMode('window'); await until(async () => !(await mouse()).full, 'от настройките минава в прозорец', 15000);
    await app.evaluate(() => { const m = globalThis.z681mouse; m.win.unmaximize(); m.win.setBounds({ x: 60, y: 60, width: 820, height: 560 }); }); await sleep(1500); await see('свободна'); must(!tight(await mouse()), 'в прозорец мишката е свободна');
    await app.evaluate(() => { globalThis.z681mouse.force = true; }); await until(async () => tight(await mouse()), 'мишката не излиза от играта', 15000).catch(async (e) => { await see('затворена'); throw e; });
    await app.evaluate(() => { globalThis.z681mouse.force = false; }); await until(async () => !tight(await mouse()), 'и пак се освобождава', 15000);
    await setMode('free'); await until(async () => (await mouse()).full, 'цял екран в прозорец', 15000); await setMode('full');
  }
  await sleep(4000); console.log('картина:', JSON.stringify(await game.evaluate(() => { const g = __game.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return { gpu: g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER), quality: __game.state.settings.quality, fps: +__game.fps.toFixed(1) }; })));
  await shot(game, '3-igra');
  must(F.every((c) => c.ws.readyState === 1), 'връзката на петимата издържа, докато домакинът играе');
  if (link) must((await home.textContent('#link')) === link, 'линкът не се е сменил');
  must(!game.errors.length, 'без грешки в играта ' + game.errors.join(' | '));
  for (const c of F.slice(1)) c.ws.close();
  await sleep(500); await game.close(); await home.waitForSelector('#leave[open]', { timeout: 30000 }); step('вътре има още някого: пита дали да спре света'); await shot(home, '4-vapros'); await home.click('#leaveKeep');
  must(await home.isVisible('#enter') && F[0].ws.readyState === 1, '„Нека играят“: светът продължава, а началният екран показва „Влез пак“'); await shot(home, '5-svetat-raboti'); done = true;
  await home.click('#stop');
  const world = await until(() => { try { const w = JSON.parse(fs.readFileSync(path.join(DATA, 'save', 'world.json'), 'utf8')); return w.chars.length === 6 && w; } catch { return null; } }, 'шестимата герои са записани на диска', 30000);
  done = true; await app.close();
  ({ app, home } = await launch()); await signIn(home); must(!(await home.textContent('body')).includes('Домакин'), 'началният екран не показва герои'); const again = await openGame(app, async () => { await home.click('label:has(#modeSolo)'); await home.click('#play'); });
  await again.waitForFunction(() => __game.state.chars[0]?.name === 'Домакин', null, { timeout: 150000 }); step('след ново пускане героят е там (' + world.chars.length + ' записани)');
  await app.close();
} catch (e) { for (const [i, w] of app.windows().entries()) await shot(w, 'greshka-' + i).catch(() => {}); try { console.log(fs.readFileSync(path.join(DATA, 'link.log'), 'utf8').split('\n').filter((l) => !/precheck|ICMP|\| {2}/.test(l)).join('\n').slice(-6000)); } catch { /* няма */ } await app.close().catch(() => {}); throw e; }

if (dir) {
  const un = fs.readdirSync(dir).find((f) => /^Uninstall.*\.exe$/i.test(f)); execFileSync(path.join(dir, un), ['/S'], { timeout: 120000 });
  await until(() => !fs.existsSync(exe), 'деинсталира се чисто'); must(fs.existsSync(path.join(DATA, 'save', 'world.json')), 'записите остават след деинсталиране');
}
console.log('Всичко мина.'); process.exit(0);
