// Линк за приятели от други мрежи: безплатен „quick tunnel" на Cloudflare. Без акаунт, без настройка на рутера.
// Връзката тръгва отвътре навън, затова работи и зад чужд рутер или мобилен интернет.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';

const URL_RE = /https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com/;
/** Чете изхода на cloudflared: адрес и готова връзка. */
export function parseTunnel(state, text) {
  const url = URL_RE.exec(text)?.[0];
  if (url && !state.url) state.url = url;
  if (/Registered tunnel connection/.test(text)) state.up = true;
  return state;
}

/** onState({state:'starting'|'ready'|'failed', url?}); stop() спира и не пуска наново. */
export function openTunnel({ bin, port, onState, log = null, check = (u) => fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(6000) }).then((r) => r.ok) }) {
  let proc = null, stopped = false, tries = 0, timer = null;
  const say = (s) => { if (!stopped) onState(s); };
  function run() {
    if (stopped) return;
    say({ state: 'starting' });
    if (!fs.existsSync(bin)) return say({ state: 'failed' });
    // Играта може да заеме целия процесор; връзката с приятелите има предимство
    const st = { url: null, up: false }; let checking = false;
    const p = proc = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    if (p.pid) try { os.setPriority(p.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* без права: остава обикновен */ }
    const read = async (d) => {
      if (log) fs.appendFile(log, d, () => {});
      parseTunnel(st, String(d));
      if (!st.url || !st.up || checking) return;
      checking = true;
      // Името се разнася за няколко секунди; твърде ранно питане се запомня като „няма такъв адрес"
      await new Promise((r) => setTimeout(r, 4000));
      for (let i = 0; i < 12 && proc === p && !stopped; i++) {
        if (await check(st.url).catch(() => false)) { tries = 0; return say({ state: 'ready', url: st.url }); }
        await new Promise((r) => setTimeout(r, 3000));
      }
      // Домашният DNS понякога бави отговора, а за приятелите линкът вече работи
      if (proc === p) say({ state: 'ready', url: st.url, unchecked: true });
    };
    p.stdout.on('data', read); p.stderr.on('data', read);
    const again = () => { if (proc !== p) return; proc = null; if (stopped) return; if (++tries > 4) return say({ state: 'failed' }); timer = setTimeout(run, 2000 * tries); };
    p.on('error', again); p.on('exit', again);
  }
  run();
  return { retry() { if (!proc && !stopped) { clearTimeout(timer); tries = 0; run(); } }, stop() { stopped = true; clearTimeout(timer); proc?.kill(); proc = null; } };
}
