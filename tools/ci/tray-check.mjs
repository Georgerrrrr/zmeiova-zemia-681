// Zemia681-server.exe в готовата папка (след server-check.mjs, който вече е свалил играта): скрито пускане, прозорец, спиране с копие. Само Windows.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const kit = path.resolve(process.argv[2]), exe = path.join(kit, 'Zemia681-server.exe'), logFile = path.join(kit, 'save-official', 'sarvar.log'), sleep = (t) => new Promise((r) => setTimeout(r, t));
const ps = (c) => execFileSync('powershell', ['-NoProfile', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;$ProgressPreference='SilentlyContinue';${c};exit 0`], { encoding: 'utf8' }).trim(), log = () => { try { return fs.readFileSync(logFile, 'utf8'); } catch { return ''; } };
const until = async (f, what, ms = 60e3) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) if (await f()) { console.log('✓', what); return; } throw new Error('НЕ МИНА: ' + what); };
// измислена нова версия 0.9.9: само описът, пакетът го няма, затова натискането трябва да стигне до опит за сваляне
const OPIS = { version: '0.9.9', engine: 'x', pack: 'igra-0.9.9.pack', size: 10, files: { 'official/start.js': ['0'.repeat(64), 10, 0, 10] } };
let offer = false; const feed = http.createServer((q, r) => { if (!offer || !q.url.endsWith('igra.json')) return r.writeHead(404).end(); r.end(JSON.stringify(OPIS)); }); await new Promise((d) => feed.listen(0, '127.0.0.1', d));
const env = { ...process.env, CI: '1', LINK: '0', PORT: '8698', DB_PORT: '5693', Z681_FEED: `http://127.0.0.1:${feed.address().port}/`, Z681_LOOK_MS: '3000' }, up = () => fetch('http://127.0.0.1:8698/world').then((r) => r.ok, () => false);
const windows = () => ps("Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.ProcessName -match 'Zemia681|node|postgres|cmd|cloudflared|WindowsTerminal' } | ForEach-Object { $_.ProcessName + ': ' + $_.MainWindowTitle }");
const run = (...a) => spawn(exe, a, { env, stdio: 'ignore' }); fs.mkdirSync('dist/ci', { recursive: true }); let bad = 0, p, gone = false;
try {
  // server-check спира насила; базата му може да е останала на друг порт
  ps(`& '${path.join(kit, 'node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe')}' status -D none 2>$null; Get-Process postgres -ErrorAction Ignore | Stop-Process -Force -ErrorAction Ignore`); await sleep(1500);
  const c = spawn('cmd.exe', ['/c', 'ping -n 15 127.0.0.1 >nul'], { detached: true, stdio: 'ignore' }); await until(() => /cmd|Terminal/.test(windows()), 'пробата наистина вижда черен прозорец', 12e3); try { execFileSync('taskkill', ['/T', '/F', '/PID', String(c.pid)], { stdio: 'ignore' }); } catch { /* свършил е */ } await sleep(1500);
  const before = windows(); p = run('--skrito'); p.on('exit', () => { gone = true; });
  await until(up, 'тръгва скрито'); await sleep(2000); const w = windows(); if (w !== before) throw new Error('НЕ МИНА: видим прозорец: ' + w); console.log('✓ няма нито един видим прозорец');
  run(); await until(() => /Zemia681/.test(windows()), 'второто пускане само показва прозореца', 15e3); await sleep(1500);
  offer = true; await until(() => /Има нова версия 0\.9\.9/.test(log()), 'вижда новата версия', 40e3); await sleep(1500);
  const UI = `Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes;$r=[Windows.Automation.AutomationElement]::RootElement;function Get-B($n){$r.FindAll('Descendants',(New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ProcessIdProperty,${p.pid})))|Where-Object{$_.Current.Name -like $n -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button'}|Select-Object -First 1};`;
  const text = ps(`${UI}(Get-B 'Обнови до*').Current.Name`); if (!/Обнови до 0\.9\.9/.test(text)) throw new Error('НЕ МИНА: бутонът казва: ' + text); console.log('✓ бутонът става „Обнови до 0.9.9“');
  ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing;$b=New-Object Drawing.Bitmap 1280,800;[Drawing.Graphics]::FromImage($b).CopyFromScreen(0,0,0,0,$b.Size);$b.Save('${path.resolve('dist/ci/sarvar.png')}');$b.Save('${path.resolve('dist/ci/sarvar.jpg')}',[Drawing.Imaging.ImageFormat]::Jpeg)`); if (process.env.SNIMKA) for (const x of fs.readFileSync('dist/ci/sarvar.jpg').toString('base64').match(/.{1,4000}/g)) console.log('SNIMKA ' + x);
  ps(`Add-Type -Name W -Namespace Z -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);'; Get-Process Zemia681-server | Where-Object MainWindowHandle -ne 0 | ForEach-Object { [void][Z.W]::PostMessage($_.MainWindowHandle, 0x112, [IntPtr]0xF060, [IntPtr]0) }`); // същото като X
  await until(() => !/Zemia681/.test(windows()), 'X скрива прозореца', 10e3); await sleep(2000); if (gone || !(await up())) throw new Error('НЕ МИНА: сървърът спря от X'); console.log('✓ сървърът продължава след X');
  const click = (n) => ps(`Add-Type -Name C -Namespace Z -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);';${UI}$b=Get-B '${n}';if($b){[void][Z.C]::PostMessage([IntPtr]$b.Current.NativeWindowHandle,0xF5,[IntPtr]0,[IntPtr]0);'да'}`);
  run(); await sleep(2500); if (!/да/.test(click('Обнови до*'))) throw new Error('НЕ МИНА: няма бутон за натискане'); await sleep(2000); if (/Проверката за нова версия не стана/.test(log())) throw new Error('НЕ МИНА: тръгна без въпрос'); if (!/да/.test(click('*Yes*'))) throw new Error('НЕ МИНА: няма въпрос преди смяната');
  await until(() => /Проверката за нова версия не стана/.test(log()), 'натиснатият бутон тръгва да сваля', 20e3); if (!(await up())) throw new Error('НЕ МИНА: сървърът падна от провалено сваляне'); console.log('✓ провалено сваляне не спира сървъра'); offer = false;
  const n = (log().match(/Резервно копие/g) || []).length; run('--spri'); await until(() => gone, 'спира и излиза', 100e3);
  if ((log().match(/Резервно копие: /g) || []).length <= n || !/Светът е записан/.test(log())) throw new Error('НЕ МИНА: няма запис при спиране'); console.log('✓ светът и копието са записани при спиране');
  for (let i = 2; i <= 4; i++) { gone = false; const was = (log().match(/Светът е записан/g) || []).length; p = run('--skrito'); p.on('exit', () => { gone = true; }); await until(up, `пускане ${i}`); if (i > 2) await sleep(i * 1500); run('--spri'); await until(() => gone, `спиране ${i}`, 45e3); if ((log().match(/Светът е записан/g) || []).length <= was) throw new Error('НЕ МИНА: спиране без запис'); }
  await sleep(1500); const left = ps("Get-Process postgres,cloudflared -ErrorAction Ignore | ForEach-Object ProcessName"); if (left || (await up())) throw new Error('НЕ МИНА: останаха процеси ' + left); console.log('✓ нищо не остава да работи');
} catch (e) { console.log(e.message); bad = 1; }
if (bad) { console.log(log().split('\n').slice(-40).join('\n')); console.log(windows()); try { execFileSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore' }); } catch { /* вече е спрян */ } }
console.log(bad ? 'НЕ МИНА' : 'Програмата на сървъра мина.'); process.exit(bad);
