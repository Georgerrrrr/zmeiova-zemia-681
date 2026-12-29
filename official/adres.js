// Постоянен адрес за официалния свят: собствен тунел в Cloudflare акаунта на собственика (безплатен, ако домейнът е негов).
// В папката на записа: adres.json {host, tunnel} и tunel.json (таен, прави го `cloudflared tunnel create`). Няма ли ги, остава временният линк.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** → {url, id, cred} или null */
export function fixedAddress(dir) {
  const cred = path.join(dir, 'tunel.json'); let a; try { a = JSON.parse(fs.readFileSync(path.join(dir, 'adres.json'), 'utf8').replace(/^\uFEFF/, '')); } catch { return null; }
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a?.host) && /^[0-9a-f-]{36}$/.test(a?.tunnel) && fs.existsSync(cred) ? { url: 'https://' + a.host, id: a.tunnel, cred } : null;
}

/** Същият вид като openTunnel: onState({state:'starting'|'ready', url?}). Адресът не се сменя; падне ли тунелът, тръгва пак сам. */
export function openFixed({ bin, port, dir, at, onState, wait = 3000, check = (u) => fetch(u + '/world', { signal: AbortSignal.timeout(8000) }).then((r) => r.ok) }) {
  let p = null, stopped = false, fails = 0, timer = null; const cfg = path.join(dir, 'zemia681-tunel.yml'), log = path.join(dir, 'link.log');
  function run() {
    if (stopped) return; clearTimeout(timer); onState({ state: 'starting' }); fs.writeFileSync(cfg, 'no-autoupdate: true\n'); try { if (fs.statSync(log).size > 5e6) fs.rmSync(log); } catch { /* още няма */ }
    const me = p = spawn(bin, ['--config', cfg, 'tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`, '--credentials-file', at.cred, 'run', at.id], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const note = (d) => fs.appendFile(log, d, () => {}); me.stdout.on('data', note); me.stderr.on('data', note);
    const again = () => { if (p !== me) return; p = null; if (!stopped) timer = setTimeout(run, Math.min(60e3, wait * ++fails)); }; me.on('error', again); me.on('exit', again);
    const look = async () => { if (p !== me || stopped) return; const ok = await check(at.url).catch(() => false); if (p !== me || stopped) return; if (ok) { fails = 0; onState({ state: 'ready', url: at.url }); } else setTimeout(look, wait); }; setTimeout(look, wait);
  }
  run(); return { retry() { if (!p && !stopped) run(); }, stop() { stopped = true; clearTimeout(timer); p?.kill(); p = null; } };
}
