// Пускането на официалния сървър от готовата папка (tools/server-zip.mjs). Тегли играта първия път и пуска най-новата версия; после тя се обновява сама (start.js).
// Този файл не се обновява, затова е малък: всичко друго е в igra/<версия>/.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { best, look, markBad } from './official/obnova.js';

const BASE = path.dirname(fileURLToPath(import.meta.url)), HOME = path.join(BASE, 'igra'), SAVE = path.join(BASE, 'save-official'), win = process.platform === 'win32', wait = (t) => new Promise((r) => setTimeout(r, t));
fs.mkdirSync(HOME, { recursive: true }); fs.mkdirSync(SAVE, { recursive: true });

/** Пита веднъж дали да тръгва с Windows. Отговорът е файл в папката Startup, който може да се изтрие на ръка. */
async function autostart() {
  const asked = path.join(SAVE, 'autostart.txt'); if (!win || !process.stdin.isTTY || fs.existsSync(asked)) return;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout }), a = (await rl.question('Да тръгва ли сървърът сам при включване на компютъра? (д/н) ')).trim().toLowerCase(); rl.close();
  const yes = /^(д|да|y|yes)$/.test(a), to = path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Zemia681-server.cmd');
  if (yes) { fs.writeFileSync(to, `@echo off\r\nchcp 65001 >nul\r\nstart "" /min "${path.join(BASE, 'official-server.bat')}"\r\n`); console.log('Готово. Ще тръгва сам.'); } fs.writeFileSync(asked, yes ? to : 'не');
}
let child = null, stopping = false; for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { stopping = true; if (!child) process.exit(0); if (!win) child.kill(s); });

await autostart();
for (;;) {
  let v = best(HOME);
  while (!v) {
    try {
      let last = -1; const r = await look({ home: HOME, onProgress: (a, b) => { const p = b ? Math.floor((a / b) * 100) : 100; if (p >= last + 10 || last < 0) { last = p; console.log(`Свалям играта, само първия път: ${p}% от ${Math.round(b / 1048576)} MB`); } } });
      v = best(HOME); if (!r && !v) { console.log('Още няма версия за сървър. Опитвам пак след минута.'); await wait(60e3); }
    } catch (e) { console.log(`Свалянето прекъсна (${e.message}). Продължавам оттам след малко.`); await wait(10e3); }
  }
  const from = Date.now(), code = await new Promise((done) => {
    child = fork(path.join(v.dir, 'official', 'start.js'), [], { stdio: 'inherit', env: { LINK: '1', ...process.env, Z681_HOME: HOME, SAVE_DIR: SAVE, TUNNEL: path.join(BASE, win ? 'cloudflared.exe' : 'cloudflared') } }); child.on('exit', (c) => done(c ?? 1)); child.on('error', () => done(1));
  });
  child = null; if (stopping || code === 0 || code === 3) process.exit(code);
  if (Date.now() - from < 60e3) { markBad(HOME, v.version); if (best(HOME)) { console.log(`Версия ${v.version} не тръгна. Връщам предишната.`); continue; } fs.rmSync(path.join(HOME, 'losha.json'), { force: true }); }
  console.log('Сървърът спря. Пускам го пак след 30 секунди.'); await wait(30e3); if (stopping) process.exit(0);
}
