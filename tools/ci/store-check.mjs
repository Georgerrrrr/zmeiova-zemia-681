// Играе в инсталирания от пакета за Microsoft Store: вход, сам свят, герой, запис в папката на пакета, без наше обновяване.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const OFF = process.argv[3] === 'offline', OWN = process.argv[2], sleep = (t) => new Promise((r) => setTimeout(r, t)), step = (t) => console.log('✔ ' + t), must = (v, t) => { if (!v) throw new Error('НЕ МИНА: ' + t); step(t); };
const until = async (f, t, ms = 90000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) { const v = await f(); if (v) { step(t); return v; } } throw new Error('НЕ МИНА навреме: ' + t); };
fs.mkdirSync('dist/ci', { recursive: true });
let b, pages = () => b.contexts().flatMap((c) => c.pages());
const shot = async (p, n) => fs.writeFileSync(`dist/ci/store-${n}.jpg`, await p.screenshot({ type: 'jpeg', quality: 70, timeout: 120000 }));
try {
  b = await until(() => chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => null), 'приложението от пакета тръгва');
  const home = await until(() => pages()[0], 'лаунчерът се показа'); await home.waitForSelector('#signin:not([hidden]), #home:not([hidden])', { timeout: 60000 }); await sleep(3000); await shot(home, OFF ? 'offline-1' : '1');
  if (OFF) {
    if (await home.isVisible('#signin')) { await home.click('#tabIn').catch(() => {}); if (await home.isVisible('#accUser')) await home.fill('#accUser', 'domakin'); await home.fill('#accPass', 'kon-reka-lampa'); await home.click('#signGo'); await home.waitForSelector('#home:not([hidden])', { timeout: 60000 }); }
    await until(() => home.isDisabled('#modeOfficial'), 'без интернет официалният свят е изключен'); console.log('пише: ' + await home.textContent('#soon')); await shot(home, 'offline-2');
    await home.click('label:has(#modeSolo)'); await home.click('#play'); const g = await until(() => pages().find((p) => /^http:\/\/127/.test(p.url())), 'играта се отвори без интернет');
    await g.waitForFunction(() => window.__game?.state.phase === 'chars' && __game.state.chars.length, null, { timeout: 240000 }); step('героят от предишния път е тук'); await shot(g, 'offline-3'); process.exit(0);
  }
  console.log(await home.textContent('#version')); must(!(await home.isVisible('#update')), 'нашето обновяване е изключено');
  await home.click('#tabNew'); await home.fill('#accUser', 'domakin'); await home.fill('#accPass', 'kon-reka-lampa'); await home.click('#signGo'); await home.waitForSelector('#home:not([hidden])', { timeout: 60000 }); step('нов акаунт');
  await home.click('label:has(#modeSolo)'); await home.click('#play'); const game = await until(() => pages().find((p) => /^http:\/\/127/.test(p.url())), 'прозорецът на играта се отвори');
  await game.waitForFunction(() => window.__game?.state.phase === 'chars', null, { timeout: 240000 });
  await game.evaluate(() => __game.net.send({ t: 'createChar', name: 'Домакин', classId: 'warrior', race: 'bulgar' })); await game.waitForFunction(() => __game.state.chars.length, null, { timeout: 60000 });
  await game.evaluate(() => __game.actions.enter(__game.state.chars[0].id)); await game.waitForFunction(() => __game.state.phase === 'game', null, { timeout: 240000 }); step('героят е в света'); await sleep(5000); await shot(game, '2');
  const save = path.join(OWN, 'LocalCache', 'Roaming', 'Zemia681', 'save'); await until(() => fs.existsSync(save) && fs.readdirSync(save).length, 'записите са в папката на пакета: ' + save);
  console.log('Всичко мина.'); process.exit(0);
} catch (e) { console.error(e.message); if (b) for (const [i, p] of pages().entries()) await shot(p, 'greshka-' + i).catch(() => {}); process.exit(1); }
