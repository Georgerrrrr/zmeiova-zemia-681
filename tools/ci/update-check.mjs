// Истинско обновяване: инсталирана стара версия вижда новата, тегли разликата, инсталира се сама и пази записите.
import { _electron } from 'playwright-core';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
const NEW = path.resolve('dist/update'), OLD = path.resolve('dist/desktop'), DATA = path.join(os.tmpdir(), 'zemia681-up'), sleep = (t) => new Promise((r) => setTimeout(r, t)), step = (t) => console.log('✔ ' + t);
const until = async (f, t, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) { const v = await f(); if (v) { step(t); return v; } } throw new Error('НЕ МИНА навреме: ' + t); };
let sent = 0; const srv = http.createServer((q, r) => {
  const n = path.basename(decodeURIComponent(q.url.split('?')[0])), f = [NEW, OLD].map((d) => path.join(d, n)).find((x) => fs.existsSync(x)); if (!f) { r.writeHead(404); return r.end(); }
  const size = fs.statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''), a = m ? +m[1] : 0, b = m && m[2] ? +m[2] : size - 1; sent += b - a + 1;
  r.writeHead(m ? 206 : 200, { 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes', ...(m && { 'Content-Range': `bytes ${a}-${b}/${size}` }) }); fs.createReadStream(f, { start: a, end: b }).pipe(r);
}); await new Promise((d) => srv.listen(0, '127.0.0.1', d));
const setup = (d) => fs.readdirSync(d).find((f) => f.endsWith('-instalator.exe')), root = path.join(process.env.LOCALAPPDATA, 'Programs'), find = () => fs.readdirSync(root).map((d) => path.join(root, d, 'ZemiaNaZmeiove.exe')).find((f) => fs.existsSync(f));
execFileSync(path.join(OLD, setup(OLD)), ['/S'], { timeout: 300000 }); const exe = await until(find, 'старата версия е инсталирана', 60000);
fs.rmSync(DATA, { recursive: true, force: true }); fs.mkdirSync(path.join(DATA, 'save'), { recursive: true }); fs.writeFileSync(path.join(DATA, 'save', 'belejka.txt'), 'пази се');
const launch = async () => { const app = await _electron.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'], env: { ...process.env, Z681_DATA: DATA, Z681_FEED: `http://127.0.0.1:${srv.address().port}/` }, timeout: 90000 }); const w = await app.firstWindow(); await w.waitForSelector('#newsOpen:not([hidden])', { timeout: 30000 }); if (await w.evaluate(() => document.getElementById('news').open)) await w.click('#newsClose'); return [app, w]; };
const [app, w] = await launch(); app.process().stdout.on('data', (d) => process.stdout.write(d)); app.process().stderr.on('data', (d) => process.stderr.write(d));
const before = await w.textContent('#version'), want = /version: (\S+)/.exec(fs.readFileSync(path.join(NEW, 'latest.yml'), 'utf8'))[1];
await w.waitForSelector('#updateGo:not([hidden])', { timeout: 60000 }); step('вижда новата версия: ' + await w.textContent('#updateText')); sent = 0;
spawnSync('powershell', ['-NoProfile', '-Command', "Get-ChildItem ([Environment]::GetFolderPath('Desktop')) -Filter '681*.lnk' | Remove-Item"]); step('прекият път е изтрит нарочно: обновяването трябва да го върне');
await w.click('#updateGo'); const gone = new Promise((r) => app.on('close', r)); await Promise.race([gone, sleep(300000).then(async () => { throw new Error('НЕ МИНА: не се затвори за обновяване: ' + await w.textContent('#updateText')); })]);
step(`изтегли ${(sent / 1e6).toFixed(1)} MB от ${(fs.statSync(path.join(NEW, setup(NEW))).size / 1e6).toFixed(0)} MB`);
const running = () => spawnSync('tasklist', ['/FI', 'IMAGENAME eq ZemiaNaZmeiove.exe']).stdout.toString().includes('ZemiaNaZmeiove.exe');
await sleep(5000); await until(() => running() && find(), 'след обновяването играта се пуска сама', 180000); await sleep(4000); spawnSync('taskkill', ['/F', '/T', '/IM', 'ZemiaNaZmeiove.exe']); await sleep(3000);
// WScript.Shell не чете имена на кирилица: гледаме копие с латинско име
const lnk = spawnSync('powershell', ['-NoProfile', '-Command', "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $d=[Environment]::GetFolderPath('Desktop'); $w=New-Object -ComObject WScript.Shell; Get-ChildItem $d -Filter '681*.lnk' | ForEach-Object { $c=Join-Path $env:TEMP 'z681-link.lnk'; Copy-Item -LiteralPath $_.FullName $c -Force; $t=$w.CreateShortcut($c).TargetPath; \"$t|$(Test-Path -LiteralPath $t)\" }"], { encoding: 'utf8' }).stdout.trim();
if (!/ZemiaNaZmeiove\.exe\|True/.test(lnk)) throw new Error('НЕ МИНА: прекият път на работния плот след обновяване: „' + lnk + '“'); step('прекият път на работния плот работи: ' + lnk);
const [app2, w2] = await launch(); await w2.waitForFunction(() => document.getElementById('version').textContent); const after = await w2.textContent('#version');
if (!after.includes(want)) throw new Error(`НЕ МИНА: беше „${before}“, чаках ${want}, а е „${after}“`); step(`${before} → ${after}`);
await sleep(4000); if (await w2.isVisible('#update')) throw new Error('НЕ МИНА: новата версия пак иска обновяване'); step('новата версия не иска обновяване');
if (fs.readFileSync(path.join(DATA, 'save', 'belejka.txt'), 'utf8') !== 'пази се') throw new Error('НЕ МИНА: записите'); step('записите са на място');
await app2.close(); console.log('Обновяването мина.'); process.exit(0);
