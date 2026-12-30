// Приемник на доклади (F2) за „681: Земя на змейове“: Cloudflare Worker → частно хранилище в GitHub.
// Целият файл се поставя в редактора на Cloudflare, стъпките са в docs/ДОКЛАДИ-CLOUDFLARE.md.
// Настройки: GITHUB_KEY (Secret) и REPO („собственик/хранилище“). По желание: DAY_MAX (число) и RATE (Rate Limiting binding).
// КЛЮЧ НЕ СЕ ПИШЕ ТУК: файлът е публичен. Проверките на доклада са същите като в server/reports.js и се сменят заедно.

const API = 'https://api.github.com';
const MAX_BODY = 3 * 1024 * 1024, MAX_TEXT = 2000;
const PER_IP = 100, WINDOW_MS = 600e3; // човек не стига дотук: спира само програма, която залива адреса (виж allow)
const DAY_MAX = 3000;                  // записи в хранилището за ден (доклад със снимка е два записа); брои ги самият GitHub
const KEEP_MS = 90 * 864e5, PRUNE = 10; // докладите се пазят 90 дни; на едно почистване най-много толкова, защото безплатният план дава 50 заявки навън
const PAUSES = [300, 1200];            // нов опит при затруднение в GitHub
const ID_RE = /^\d{8}-\d{6}-[0-9a-f]{8}$/, REPO_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.+$)[\w.-]{1,100}$/;
const INFO = ['version', 'time', 'name', 'race', 'classId', 'level', 'region', 'x', 'y', 'z', 'anim', 'quality', 'fps', 'ping', 'gpu', 'screen', 'lang', 'solo', 'quests', 'target', 'errors'];
const ERR = {
  method: [405, 'Само POST.'], path: [404, 'Приемникът работи. Добави /report в края на адреса.'],
  big: [413, 'Докладът е твърде голям.'], bad: [400, 'Докладът не е попълнен правилно.'], shot: [400, 'Снимката не е истински jpg.'],
  rate: [429, 'Прати вече няколко доклада. Опитай пак след малко.'], day: [429, 'За днес има твърде много доклади. Опитай пак утре.'],
  busy: [503, 'GitHub има затруднение. Опитай пак след малко.'],
};
/** Грешна настройка: вижда я собственикът, като отвори /report. Стойността на ключа не участва никъде. */
const SETUP = {
  nokey: 'Липсва GITHUB_KEY. Добави го като Secret и натисни Deploy.', norepo: 'Липсва REPO или не е във вида „име/хранилище“.',
  key: 'GitHub не приема ключа. Направи нов и смени GITHUB_KEY.', repo: 'Няма такова хранилище или ключът няма достъп до него.',
  open: 'Хранилището е публично. Докладите искат частно.', write: 'Ключът може само да чете. Дай му „Contents: Read and write“.',
};
class Refuse extends Error { constructor(code, why, wait) { super(code); this.code = code; this.why = why; this.wait = wait; } }
const setup = (why) => new Refuse('setup', why, 3600), pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// ---------- проверка на доклада (като server/reports.js) ----------
// eslint-disable-next-line no-control-regex
const plain = (s) => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ');
const noAddress = (s) => s.replace(/\b(?:https?|wss?|file):\/\/[^\s/)]*/gi, '').replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '*').replace(/([\\/](?:Users|home)[\\/])[^\\/\s]+/gi, '$1*');
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
function clean(v, depth) {
  if (typeof v === 'string') return noAddress(plain(v)).slice(0, 300);
  if (typeof v === 'boolean' || Number.isFinite(v)) return v;
  if (!v || typeof v !== 'object' || !depth) return null;
  if (Array.isArray(v)) return v.slice(0, 30).map((x) => clean(x, depth - 1));
  return Object.fromEntries(Object.entries(v).slice(0, 10).filter(([k]) => /^[a-z]\w{0,19}$/i.test(k)).map(([k, x]) => [k, clean(x, depth - 1)]));
}
function parse(raw) {
  let m; try { m = JSON.parse(raw); } catch { throw new Refuse('bad'); }
  if (!isObj(m) || (m.kind !== 'bug' && m.kind !== 'idea') || typeof m.text !== 'string') throw new Refuse('bad');
  const text = plain(m.text.replace(/\r\n?/g, '\n')).trim();
  if (!text || text.length > MAX_TEXT || (m.info != null && !isObj(m.info))) throw new Refuse('bad');
  if (m.id != null && (typeof m.id !== 'string' || !ID_RE.test(m.id))) throw new Refuse('bad');
  const info = Object.fromEntries(INFO.filter((k) => Object.hasOwn(m.info || {}, k)).map((k) => [k, clean(m.info[k], 3)]));
  const shot = m.shot ?? null;
  // FF D8 FF в base64 винаги започва с „/9j/“; снимката остава base64, защото GitHub я иска така, а процесорното време тук е малко
  if (shot !== null && (typeof shot !== 'string' || shot.length < 8 || shot.length % 4 || !shot.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(shot))) throw new Refuse('shot');
  return { id: m.id ?? null, kind: m.kind, text, info, shot };
}
/** Обявеното твърде голямо тяло се отказва, преди да се чете; необявеното спира на тавана. */
async function readBody(req) {
  if (Number(req.headers.get('content-length')) > MAX_BODY) throw new Refuse('big');
  if (!req.body) throw new Refuse('bad');
  const reader = req.body.getReader(), dec = new TextDecoder(); let n = 0, s = '';
  for (;;) {
    let c; try { c = await reader.read(); } catch { throw new Refuse('bad'); } // връзката прекъсна
    if (c.done) return s + dec.decode();
    if ((n += c.value.byteLength) > MAX_BODY) { reader.cancel().catch(() => {}); throw new Refuse('big'); }
    s += dec.decode(c.value, { stream: true });
  }
}

// ---------- защита от злоупотреба ----------
const hits = new Map(); // хеш на адреса → часове. Живее в паметта на тази машина на Cloudflare: спира обикновено заливане, не упорит нападател
async function allow(req, env) {
  let ip = req.headers.get('cf-connecting-ip') || '?';
  if (ip.includes(':')) { const [a, b = ''] = ip.split('::'), h = a.split(':').filter(Boolean), t = b.split(':').filter(Boolean); ip = (ip.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h).slice(0, 4).join(':'); } // домът получава цяла /64 мрежа
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`681|${new Date().toISOString().slice(0, 10)}|${ip}`));
  const who = [...new Uint8Array(d, 0, 12)].map((b) => b.toString(16).padStart(2, '0')).join(''), t = Date.now() - WINDOW_MS;
  if (hits.size > 5000) for (const [k, a] of hits) if (a.at(-1) <= t) hits.delete(k);
  if (hits.size > 20000) hits.clear();
  const mine = (hits.get(who) || []).filter((x) => x > t);
  if (mine.length >= PER_IP) throw new Refuse('rate', '', Math.ceil((mine[0] - t) / 1000));
  hits.set(who, [...mine, Date.now()]);
  if (env.RATE?.limit && !(await env.RATE.limit({ key: who })).success) throw new Refuse('rate', '', 60);
}

// ---------- GitHub ----------
function config(env) {
  const key = String(env.GITHUB_KEY || '').trim(), repo = String(env.REPO || '').trim().replace(/^https:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, '');
  if (!/^\w{20,255}$/.test(key)) throw setup('nokey');
  if (!REPO_RE.test(repo)) throw setup('norepo');
  return { key, base: `${API}/repos/${repo}` };
}
/** Една заявка с нови опити. Причината за мрежова грешка нарочно не се предава нататък. */
async function call(cfg, method, path, body) {
  for (let n = 0; ; n++) {
    let r = null, o = null;
    try {
      r = await fetch(cfg.base + path, { method, redirect: 'manual', signal: AbortSignal.timeout(40000), headers: { Authorization: `Bearer ${cfg.key}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'zmeiova-zemia-doklad', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body });
      const t = await r.text(); try { o = JSON.parse(t); } catch { /* не е JSON */ }
    } catch { r = null; }
    if (r?.status === 401) throw setup('key');
    if (r?.status === 429 || (r?.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(o?.message)))) throw new Refuse('busy', '', Math.min(3600, Math.max(60, Number(r.headers.get('retry-after')) || 0)));
    if (r && r.status < 500) return { status: r.status, body: o, link: r.headers.get('link') || '' };
    if (n >= PAUSES.length) throw new Refuse('busy', '', 60);
    await pause(PAUSES[n]);
  }
}
/** Преди всеки запис: хранилището да е там и още да е частно. */
async function mustBePrivate(cfg) {
  const r = await call(cfg, 'GET', '');
  if (r.status !== 200) throw setup('repo');
  if (r.body?.private !== true) throw setup('open');
}
/** Вече записаното под този номер: име → {sha, size}. */
async function stored(cfg, id) {
  const r = await call(cfg, 'GET', `/contents/reporti/${id}`);
  if (r.status === 404) return new Map();
  if (r.status !== 200 || !Array.isArray(r.body)) throw new Refuse('busy', '', 60);
  return new Map(r.body.map((f) => [f.name, f]));
}
/** Колко записа има от полунощ (UTC): при страници по един запис номерът на последната страница е броят. */
async function today(cfg) {
  const r = await call(cfg, 'GET', `/commits?path=reporti&per_page=1&since=${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  if (r.status === 409) return 0; // още празно хранилище
  if (r.status !== 200 || !Array.isArray(r.body)) throw new Refuse('busy', '', 60);
  return Number(/[?&]page=(\d+)[^>]*>;\s*rel="last"/.exec(r.link)?.[1]) || r.body.length;
}
/** Файлът да влезе точно веднъж, дори отговорът на миналия опит да се е изгубил. size: размерът, по който познаваме своя файл. */
async function put(cfg, id, name, content, size, old) {
  for (let n = 0; ; n++) {
    if (old && (name === 'report.json' || old.size === size)) return;
    const sha = old ? `,"sha":${JSON.stringify(old.sha)}` : ''; // непълен доклад с друга снимка: довършва се с новата
    const r = await call(cfg, 'PUT', `/contents/reporti/${id}/${name}`, `{"message":"Доклад ${id}"${sha},"content":"${content}"}`); // content е проверен base64
    if (r.status === 200 || r.status === 201) return;
    if (r.status === 403) throw setup('write');
    if (r.status === 404) throw setup('repo');
    if ((r.status !== 409 && r.status !== 422) || n >= 3) throw new Refuse('busy', '', 60);
    await pause(150 + Math.random() * 400 * (n + 1)); // друг доклад е записан в същия миг или файлът вече е там
    old = (await stored(cfg, id)).get(name);
  }
}
const base64 = (s) => { let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b); };

async function save(cfg, r) {
  const at = new Date().toISOString();
  const id = r.id || `${at.slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${crypto.randomUUID().slice(0, 8)}`;
  await mustBePrivate(cfg);
  const have = r.id ? await stored(cfg, id) : new Map();
  if (have.has('report.json')) return id; // report.json се пише последен: докладът вече е цял
  if (await today(cfg) >= cfg.dayMax) throw new Refuse('day', '', 3600);
  if (r.shot) await put(cfg, id, 'shot.jpg', r.shot, r.shot.length / 4 * 3 - (r.shot.endsWith('==') ? 2 : r.shot.endsWith('=') ? 1 : 0), have.get('shot.jpg'));
  await put(cfg, id, 'report.json', base64(JSON.stringify({ id, received: at, server: 'приемник', kind: r.kind, text: r.text, shot: !!r.shot, info: r.info }, null, 2) + '\n'));
  return id;
}

let health = null; // {tag, until, job}: отварянето на /report не бива да изяжда заявките към GitHub
function check(env) {
  const cfg = config(env), tag = cfg.base + cfg.key;
  if (health?.tag !== tag || health.until < Date.now()) health = { tag, until: Date.now() + 60e3, job: (async () => {
    await mustBePrivate(cfg);
    const r = await call(cfg, 'PUT', '/contents/reporti/proba', '{}'); // празен запис: без право е 403/404, с право е 422 и нищо не се създава
    if (r.status === 403 || r.status === 404) throw setup('write');
  })() };
  return health.job;
}

/** Почистване по час (doklad.toml): трие от хранилището докладите над 90 дни, само папки reporti/<номер>. Снимката първо, report.json последен: прекъснато почистване продължава следващия път. → изтрити доклади */
export async function prune(cfg, now = Date.now()) {
  await mustBePrivate(cfg); const r = await call(cfg, 'GET', '/contents/reporti'); if (r.status === 404) return 0; if (r.status !== 200 || !Array.isArray(r.body)) throw new Refuse('busy', '', 60);
  const at = (id) => Date.UTC(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8), +id.slice(9, 11), +id.slice(11, 13), +id.slice(13, 15)); let n = 0;
  for (const { name: id } of r.body.filter((d) => d.type === 'dir' && ID_RE.test(d.name) && at(d.name) < now - KEEP_MS).sort((a, b) => (a.name < b.name ? -1 : 1)).slice(0, PRUNE)) {
    const files = [...(await stored(cfg, id)).values()].filter((f) => f.type === 'file').sort((a, b) => (a.name === 'report.json') - (b.name === 'report.json')); let ok = true;
    for (const f of files) { const d = await call(cfg, 'DELETE', `/contents/reporti/${id}/${encodeURIComponent(f.name)}`, JSON.stringify({ message: `Изтекъл доклад ${id}`, sha: f.sha })); if (d.status === 403) throw setup('write'); if (d.status !== 200 && d.status !== 404) { ok = false; break; } }
    if (ok) n++;
  }
  return n;
}

export default {
  async scheduled(_event, env) {
    try { const n = await prune(config(env)); if (n) console.log('Изтекли доклади:', n); } catch (e) { console.error('Почистване:', e instanceof Refuse ? `${e.code} ${e.why || ''}` : 'грешка'); }
  },
  async fetch(req, env, ctx) {
    const head = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' };
    const answer = (status, o, more) => new Response(JSON.stringify(o), { status, headers: { ...head, 'Content-Type': 'application/json; charset=utf-8', ...more } });
    try {
      if (new URL(req.url).pathname.replace(/\/+$/, '') !== '/report') throw new Refuse('path');
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '86400' } });
      if (req.method === 'GET') { await check(env); return answer(200, { ok: true, collects: true }); }
      if (req.method !== 'POST') throw new Refuse('method');
      if (Number(req.headers.get('content-length')) > MAX_BODY) throw new Refuse('big');
      await allow(req, env);
      const r = parse(await readBody(req)), cfg = config(env); cfg.dayMax = Number(env.DAY_MAX) > 0 ? Number(env.DAY_MAX) : DAY_MAX;
      const job = save(cfg, r); ctx?.waitUntil?.(job.catch(() => {})); // играчът може да затвори страницата по средата
      return answer(200, { ok: true, id: await job });
    } catch (e) {
      const x = e instanceof Refuse ? e : new Refuse('busy', '', 60), [status, msg] = x.code === 'setup' ? [503, SETUP[x.why]] : ERR[x.code];
      if (status >= 500) console.error('Доклад:', x.code, x.why || ''); // само вид на грешката: без ключ, адрес или текст
      return answer(status, { ok: false, code: x.code, msg }, { ...(x.wait ? { 'Retry-After': String(x.wait) } : {}), ...(x.code === 'method' ? { Allow: 'GET, POST, OPTIONS' } : {}) });
    }
  },
};
