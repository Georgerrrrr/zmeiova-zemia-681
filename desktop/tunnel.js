// Линк за приятели от други мрежи: безплатен „quick tunnel" на Cloudflare. Без акаунт, без настройка на рутера.
// Връзката тръгва отвътре навън, затова работи и зад чужд рутер или мобилен интернет.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dns from 'node:dns/promises';

// Понякога има и междинна част: https://a-b-c-d.z1.trycloudflare.com. Служебният api.trycloudflare.com няма тире.
const URL_RE = /https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+(?:\.[a-z0-9-]+)*\.trycloudflare\.com/;
/** Чете изхода на cloudflared: адрес и готова връзка. */
export function parseTunnel(state, text) {
  const url = URL_RE.exec(text)?.[0];
  if (url && !state.url) state.url = url;
  if (/Registered tunnel connection/.test(text)) state.up = true;
  return state;
}

/** Има ли вече такъв адрес: питаме направо сървърите на trycloudflare.com. Домашният DNS (и Windows)
 *  помнят отговора „няма такъв адрес" с минути, затова не го питаме, преди адресът наистина да съществува. */
let NS = null;
export async function published(host) {
  if (!NS) {
    const ips = await Promise.all((await dns.resolveNs('trycloudflare.com')).map((n) => dns.resolve4(n).catch(() => [])));
    NS = ips.flat(); if (!NS.length) { NS = null; throw new Error('няма DNS'); }
  }
  const r = new dns.Resolver({ timeout: 2000, tries: 1 }); r.setServers(NS);
  return (await r.resolve4(host)).length > 0;
}
/** Собствени настройки за cloudflared. Без тях той чете ~/.cloudflared/config.yml: има ли човекът друг тунел, правилата му важат и за нашия линк и всичко връща 404. */
function ownConfig(log) {
  const f = path.join(log ? path.dirname(log) : os.tmpdir(), 'zemia681-link.yml');
  try { fs.writeFileSync(f, 'no-autoupdate: true\n'); return ['--config', f]; } catch { return []; }
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// waitMs: измерено с tools/ci/link-time.mjs, адресът се появява за 8 до 38 секунди. По-кратко чакане започва отначало точно преди да стане.
/** onState({state:'starting'|'ready'|'failed', url?}); stop() спира и не пуска наново. */
export function openTunnel({ bin, port, onState, waitMs = 50000, steady = 700, log = null, exists = published, check = (u) => fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(4000) }).then((r) => r.ok) }) {
  let proc = null, stopped = false, tries = 0, dead = 0, timer = null;
  const say = (s) => { if (!stopped) onState(s); };
  function run() {
    if (stopped) return;
    say({ state: 'starting' });
    if (!fs.existsSync(bin)) return say({ state: 'failed' });
    // Играта може да заеме целия процесор; връзката с приятелите има предимство
    const st = { url: null, up: false }; let checking = false, text = '';
    const p = proc = spawn(bin, [...ownConfig(log), 'tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    if (p.pid) try { os.setPriority(p.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* без права: остава обикновен */ }
    const read = async (d) => {
      if (log) fs.appendFile(log, d, () => {});
      text = (text + d).slice(-8000); parseTunnel(st, text); // адресът може да дойде на две парчета
      if (!st.url || !st.up || checking) return;
      checking = true;
      const note = (s) => { if (log) fs.appendFile(log, `[играта] ${s}\n`, () => {}); };
      const host = new URL(st.url).hostname, end = Date.now() + waitMs; let there = false, blind = false;
      while (!there && !blind && Date.now() < end && proc === p && !stopped) {
        // ENOTFOUND/ENODATA: още го няма. Друга грешка: тази мрежа не пуска такива въпроси, значи остава само обикновената проба.
        there = await exists(host).catch((e) => { blind = !/ENOTFOUND|ENODATA/.test(e.code || e.message); if (blind) note('адрес: ' + (e.code || e.message)); return false; });
        if (!there && !blind) await pause(1000);
      }
      note(`${host}: ${there ? 'съществува' : blind ? 'не може да се провери' : 'не се появи'}`);
      if (blind) await pause(6000);
      // Първите секунди само част от сървърите на Cloudflare знаят адреса: готов е чак след три успешни отваряния поред
      for (let i = 0, good = 0, miss = 0; miss < 4 && i < 14 && (there || blind) && proc === p && !stopped; i++) {
        if (await check(st.url).catch((e) => { note('проба: ' + (e.cause?.code || e.message)); return false; })) { if (++good >= 3) { tries = dead = 0; return say({ state: 'ready', url: st.url }); } await pause(steady); }
        else { good = 0; miss++; await pause(1500); }
      }
      if (proc !== p || stopped) return;
      // Понякога Cloudflare дава адрес, който така и не се появява: искаме друг, вместо да покажем мъртъв линк
      if (!there && !blind && ++dead < 3) { note('искам нов адрес'); proc = null; p.kill(); return run(); }
      say({ state: 'ready', url: st.url, unchecked: true }); // домашният DNS може да бави отговора, а за приятелите линкът да работи
    };
    p.stdout.on('data', read); p.stderr.on('data', read);
    const again = () => { if (proc !== p) return; proc = null; if (stopped) return; const busy = /failed with status 429/.test(text); /* Cloudflare: твърде много нови линкове; бързите опити само удължават отказа */ if (busy || ++tries > 4) return say({ state: 'failed', busy }); timer = setTimeout(run, 2000 * tries); };
    p.on('error', again); p.on('close', again);
  }
  run();
  return { retry() { if (!proc && !stopped) { clearTimeout(timer); tries = dead = 0; run(); } }, stop() { stopped = true; clearTimeout(timer); proc?.kill(); proc = null; } };
}
