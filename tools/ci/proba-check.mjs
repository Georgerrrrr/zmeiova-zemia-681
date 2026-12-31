// Пуска готовата пробна версия и играе с нея: направо нов герой, свят, никакво обръщение навън, „Следващ ден“, „Започни отначало“, втори запис до истинската игра.
// node tools/ci/proba-check.mjs <изпълним файл> [аргументи]
import { chromium } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const [exe, ...extra] = process.argv.slice(2), WIN = process.platform === 'win32', OUT = path.resolve('dist/ci'), DATA = path.join(os.tmpdir(), 'zemia681-proba-ci'), CDP = 9333, sleep = (t) => new Promise((r) => setTimeout(r, t));
fs.mkdirSync(OUT, { recursive: true }); fs.rmSync(DATA, { recursive: true, force: true });
const step = (t) => console.log('✔ ' + t), must = (v, t) => { if (!v) throw new Error('НЕ МИНА: ' + t); step(t); };
const until = async (f, t, ms = 240e3) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(300)) { const v = await Promise.resolve().then(f).catch(() => null); if (v) { step(t); return v; } } throw new Error('НЕ МИНА навреме: ' + t); };
const log = () => { try { return fs.readFileSync(path.join(DATA, 'proba.log'), 'utf8'); } catch { return ''; } };
/** Връзките на приложението към чужди адреси, по списъка на самата система. */
const outside = () => {
  if (WIN) return execFileSync('powershell', ['-NoProfile', '-Command', "$p=(Get-Process Zemia681-PROBA -EA SilentlyContinue).Id; Get-NetTCPConnection -EA SilentlyContinue | ? { $p -contains $_.OwningProcess -and $_.State -ne 'Listen' -and $_.State -ne 'Bound' -and $_.RemoteAddress -notin '127.0.0.1','::1','0.0.0.0','::' } | % { \"$($_.RemoteAddress):$($_.RemotePort)\" }"], { encoding: 'utf8' }).split(/\s+/).filter(Boolean);
  return execFileSync('ss', ['-tnpH'], { encoding: 'utf8' }).split('\n').filter((l) => /electron|proba/i.test(l) && !/\s(127\.0\.0\.1|\[::ffff:127\.0\.0\.1\]):\d+\s+users/.test(l));
};
// На порта на истинската игра стои друг сървър: пробата не бива да му пречи, нито да го докосне
let touched = 0; const real = http.createServer((_q, r) => { touched++; r.end('istinskata'); }); await new Promise((ok) => { real.once('error', ok); real.listen(8080, '127.0.0.1', ok); });
const protocol = () => { if (!WIN) return ''; try { return execFileSync('reg', ['query', 'HKCU\\Software\\Classes\\zemia681'], { encoding: 'utf8', stdio: 'pipe' }); } catch { return ''; } };

let browser = null, child = null; const net = new Set(), seen = new Set(), errors = [];
const launch = async () => {
  child = spawn(path.resolve(exe), [...extra, `--remote-debugging-port=${CDP}`, '--enable-unsafe-swiftshader'], { env: { ...process.env, Z681_PROBA_DATA: DATA }, stdio: 'inherit' });
  browser = await until(() => chromium.connectOverCDP(`http://127.0.0.1:${CDP}`, { timeout: 5000 }), 'приложението тръгва', 180e3);
  const p = await until(() => browser.contexts()[0]?.pages().find((x) => x.url().startsWith('http://127.0.0.1:')), 'светът тръгна и страницата се отвори');
  p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (r) => { const u = new URL(r.url()); if (/^(http|ws)/.test(u.protocol)) seen.add(u.host); }); return p;
};
const look = () => { for (const c of outside()) net.add(c); }, watch = setInterval(() => { try { look(); } catch (e) { console.log('връзките не се прочетоха: ' + e.message); } }, 5000);
const phase = (p, f) => p.waitForFunction((x) => window.__game?.state.phase === x, f, { timeout: 300e3, polling: 500 });
const shot = async (p, n) => { try { await p.screenshot({ path: path.join(OUT, `proba-${n}.jpg`), type: 'jpeg', quality: 75, timeout: 180e3 }); step('снимка ' + n); } catch (e) { console.log(`без снимка ${n}: ${e.message.split('\n')[0]}`); } };
const shut = async () => { await page.evaluate(() => { history.replaceState(null, '', '#quit'); }).catch(() => {}); await until(async () => !(await fetch(`http://127.0.0.1:${CDP}/json/version`).catch(() => null)), 'приложението се затвори само', 60e3); await browser.close().catch(() => {}); await sleep(2000); };
const hero = async (name) => {
  await phase(page, 'chars'); must(await page.evaluate(() => !__game.state.chars.length && !document.querySelector('input[type=password]')), 'направо нов герой, без вход и парола');
  await shot(page, name === 'Пробен' ? '1-geroy' : '4-otnachalo');
};
const DAY = () => page.evaluate(() => document.getElementById('proba')?.innerText || '');
let page = null, ok = false;
try {
  page = await launch(); await hero('Пробен');
  await page.evaluate(() => __game.net.send({ t: 'createChar', name: 'Пробен', classId: 'warrior', race: 'bulgar' })); await page.waitForFunction(() => __game.state.chars.length, null, { timeout: 60e3 });
  await page.evaluate(() => __game.actions.enter(__game.state.chars[0].id)); await phase(page, 'game'); step('героят е в света');
  must(/681 ПРОБА/.test(await DAY()), 'надписът „681 ПРОБА“ се вижда'); must(!/Следващ ден/.test(await DAY()), 'преди излюпването няма „Следващ ден“');
  await sleep(6000); await shot(page, '2-svyat');
  must(new URL(page.url()).port !== '8080' && await fetch('http://127.0.0.1:8080/').then((r) => r.ok), 'на порта на истинската игра нищо не е пипано');

  // Змейче в записа, за да се пробва помощникът без половин час игра: пише се при спряно приложение
  await shut(); const file = path.join(DATA, 'save', 'world.json'), w = JSON.parse(fs.readFileSync(file, 'utf8')), c = w.chars.find((x) => x.name === 'Пробен'); must(c, 'героят е записан в отделната папка');
  const now = Date.now(); c.zmeyche = { tint: 0, name: 'Искра', born: now, lastDay: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Sofia' }).format(now), days: 1, stage: 1 }; fs.writeFileSync(file, JSON.stringify(w));
  page = await launch(); await phase(page, 'chars'); must(await page.evaluate(() => __game.state.chars.length === 1), 'второто пускане помни героя'); await page.evaluate(() => __game.actions.enter(__game.state.chars[0].id)); await phase(page, 'game');
  const Z = () => page.evaluate(() => { const z = __game.state.me?.zmeyche; return z && { stage: z.stage, cared: z.cared, left: z.next?.left ?? null }; }), stages = [(await until(Z, 'змейчето е тук')).stage]; let slow = 0;
  const full = process.env.PROBA_DAYS ? +process.env.PROBA_DAYS : 21;
  for (let d = 2; d <= full; d++) {
    const t = Date.now(); await page.waitForSelector('#probaDen', { state: 'visible', timeout: 60e3 }); await page.evaluate(() => document.getElementById('probaDen').click());
    await page.waitForFunction((n) => document.getElementById('proba')?.innerText.includes('Ден ' + n) && window.__game?.state.phase === 'game' && __game.state.me?.zmeyche, d, { timeout: 300e3, polling: 300 }); slow = Math.max(slow, Date.now() - t);
    if ((await Z()).cared) throw new Error(`НЕ МИНА: ден ${d} не е нов за змейчето`);
    for (let n = 0; !(await Z()).cared; n++) { if (n > 20) throw new Error(`НЕ МИНА: грижата на ден ${d} не се отчете`); await page.evaluate(() => __game.net.send({ t: 'zmeyche', op: 'grizha', how: 'gali' })); await sleep(1600); }
    const s = (await Z()).stage; if (s !== stages.at(-1)) { stages.push(s); console.log(`  ден ${d}: етап ${s}`); }
  }
  step(`„Следващ ден“ до ден ${full}: етапи ${stages.join(', ')}; най-бавната смяна ${Math.round(slow / 1000)} с`); if (full >= 21) must(stages.at(-1) === 6 && stages.length === 6, 'на 21-вия ден змейчето е пораснало докрай');
  await sleep(4000); await shot(page, '3-den-' + full);
  await page.evaluate(() => document.getElementById('probaOtnachalo').click()); must(/Да изтрия ли/.test(await DAY()), '„Започни отначало“ първо пита'); await page.evaluate(() => document.getElementById('probaOtnachalo').click());
  await page.waitForFunction(() => document.getElementById('proba')?.innerText.includes('Ден 1 ') || /Ден 1\n/.test(document.getElementById('proba')?.innerText || ''), null, { timeout: 300e3, polling: 300 }).catch(async () => { throw new Error('НЕ МИНА: отначало: ' + await DAY()); });
  await hero('Отначало'); look(); await shut();

  console.log('адреси от страницата: ' + [...seen].join(', ')); must([...seen].every((h) => h.startsWith('127.0.0.1:') && h !== '127.0.0.1:8080'), 'страницата говори само със собствения свят');
  must(!net.size, 'никаква връзка извън компютъра (по списъка на системата)' + (net.size ? ': ' + [...net].join(', ') : '')); must(!/\[спряно\]/.test(log()), 'нищо не е и опитвало да излезе навън'); must(!/\[грешка\]/.test(log()), 'без грешки в дневника');
  must(touched === 1, 'истинската игра на 8080 не е докосвана'); must(!protocol(), 'zemia681:// не е записано в Windows');
  for (const d of ['Zemia681', 'Zemia681-Proba']) must(!fs.existsSync(path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), d)), `папката ${d} не е създадена`);
  if (errors.length) console.log('Грешки в страницата: ' + [...new Set(errors)].slice(0, 5).join(' | ')); must(!errors.length, 'без грешки в страницата'); ok = true;
} catch (e) { console.error(e); if (page) await shot(page, 'greshka'); } finally {
  clearInterval(watch); console.log('--- proba.log\n' + log()); fs.writeFileSync(path.join(OUT, 'proba.log'), log()); real.close(); await browser?.close().catch(() => {}); child?.kill(); process.exit(ok ? 0 : 1);
}
