// Играе в инсталирания от пакета за Microsoft Store: вход, сам свят, герой, запис в папката на пакета, без наше обновяване.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const OWN = process.argv[2], sleep = (t) => new Promise((r) => setTimeout(r, t)), step = (t) => console.log('✔ ' + t), must = (v, t) => { if (!v) throw new Error('НЕ МИНА: ' + t); step(t); };
const until = async (f, t, ms = 90000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) { const v = await f(); if (v) { step(t); return v; } } throw new Error('НЕ МИНА навреме: ' + t); };
fs.mkdirSync('dist/ci', { recursive: true });
let b, pages = () => b.contexts().flatMap((c) => c.pages());
const shot = async (p, n) => fs.writeFileSync(`dist/ci/store-${n}.jpg`, await p.screenshot({ type: 'jpeg', quality: 70, timeout: 120000 }));
try {
  b = await until(() => chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => null), 'приложението от пакета тръгва');
  const home = await until(() => pages()[0], 'лаунчерът се показа'); await home.waitForSelector('#signin:not([hidden])', { timeout: 60000 }); await sleep(3000); await shot(home, '1');
  console.log(await home.textContent('#version')); must(!(await home.isVisible('#update')), 'нашето обновяване е изключено');
  await home.click('#tabNew'); await home.fill('#accUser', 'domakin'); await home.fill('#accPass', 'kon-reka-lampa'); await home.click('#signGo'); await home.waitForSelector('#home:not([hidden])', { timeout: 60000 }); step('нов акаунт');
  await home.click('label:has(#modeSolo)'); await home.click('#play'); const game = await until(() => pages().find((p) => /^http:\/\/127/.test(p.url())), 'прозорецът на играта се отвори');
  await game.waitForFunction(() => window.__game?.state.phase === 'chars', null, { timeout: 240000 });
  await game.evaluate(() => __game.net.send({ t: 'createChar', name: 'Домакин', classId: 'warrior', race: 'bulgar' })); await game.waitForFunction(() => __game.state.chars.length, null, { timeout: 60000 });
  await game.evaluate(() => __game.actions.enter(__game.state.chars[0].id)); await game.waitForFunction(() => __game.state.phase === 'game', null, { timeout: 240000 }); step('героят е в света'); await sleep(5000); await shot(game, '2');
  const save = path.join(OWN, 'LocalCache', 'Roaming', 'Zemia681', 'save'); await until(() => fs.existsSync(save) && fs.readdirSync(save).length, 'записите са в папката на пакета: ' + save);
  console.log('Всичко мина.'); process.exit(0);
} catch (e) { console.error(e.message); if (b) for (const [i, p] of pages().entries()) await shot(p, 'greshka-' + i).catch(() => {}); process.exit(1); }
