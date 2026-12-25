// Докладите за бъгове (F2) от папката на домакина → частно хранилище в GitHub: направо с ключа на собственика или без ключ през приемника (cloud/doklad-worker.js).
// Без Electron вътре, за да се проверява отделно.
// Ключът живее само тук: не влиза в грешка, в дневник или в отговор към прозореца.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ID_RE = /^\d{8}-\d{6}-[0-9a-f]{8}$/, REPO_RE = /^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([\w.-]{1,100})$/, KEY_RE = /^[A-Za-z0-9_]{20,255}$/;
/** Частното хранилище за доклади; самата игра е публична и там доклади не влизат. */
export const DEFAULT_REPO = 'Georgerrrrr/zmeiova-zemia-dokladi';
const GAME_REPO = /\/zmeiova-zemia-681$/i;
const MAX_FILE = 4 * 1024 * 1024;
const TEXT = {
  key: 'GitHub не приема ключа. Направи нов и го въведи пак.',
  repo: 'Няма такова хранилище или ключът няма достъп до него.',
  open: 'Това хранилище е публично и всеки би видял докладите. Направи го частно или избери друго.',
  game: 'Това е публичното хранилище на самата игра. Докладите искат отделно, частно хранилище.',
  write: 'Ключът може само да чете. Дай му право „Contents: Read and write“ за това хранилище.',
  wait: 'GitHub иска да изчакаме. Опитвам пак сам.',
  net: 'Няма връзка с GitHub. Опитвам пак сам.',
  busy: 'GitHub има затруднение. Опитвам пак сам.',
  disk: 'Доклад от папката не може да се прочете.',
  off: 'Приемникът на докладите не отговаря. Опитвам пак сам.',
  later: 'Приемникът иска да изчакаме. Опитвам пак сам.',
  setup: 'Приемникът на докладите не е настроен докрай. Отвори адреса му в браузър, за да видиш какво липсва.',
  refused: 'Приемникът отказа доклад. Той остава в папката.',
};
class Fail extends Error { constructor(kind) { super(TEXT[kind]); this.kind = kind; } }

/** „собственик/име“ или адресът на хранилището → „собственик/име“; хвърля Error с текст за човека. */
export function repoName(input) {
  const s = String(input || '').trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/(\.git)?\/*$/, ''), m = REPO_RE.exec(s);
  if (!m || /^\.+$/.test(m[2])) throw new Error('Хранилището се пише като „име/хранилище“.');
  return s;
}
export const blobSha = (buf) => createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');

/** Адресът на приемника: https (или този компютър, за проба), иначе няма приемник. */
export const receiverUrl = (s) => (/^(https:\/\/[a-z0-9.-]+(:\d+)?|http:\/\/127\.0\.0\.1:\d+)\/report$/i.test(s || '') ? s : '');

/** receiver: адресът на приемника или ''. vault: {load() → {repo, key?, broken?}, save({repo, key}) → bool дали ключът е записан шифрован, clear()}; fetch: като браузърния. */
export function createReports({ dir, vault, fetch, receiver = '', api = 'https://api.github.com', onState = () => {}, delays = [1000, 4000] }) {
  let { repo, key = '', broken = false } = vault.load() || {}; repo ||= DEFAULT_REPO; let saved = !!key, error = broken ? 'Записаният ключ не може да се прочете. Въведи го пак.' : '', pending = 0, working = null, again = false, epoch = 0, quietUntil = 0;
  const state = () => ({ pending, repo, receiver: !!receiver, connected: !!key, saved, error, working: !!working }), emit = () => onState(state());
  const list = async () => {
    let names = []; try { names = await fs.promises.readdir(dir); } catch { /* още няма доклади */ }
    return names.filter((n) => ID_RE.test(n) && fs.existsSync(path.join(dir, n, 'report.json')) && !fs.existsSync(path.join(dir, n, 'sent'))).sort();
  };
  const refresh = async () => { pending = (await list()).length; emit(); return state(); };

  /** Една заявка: {status, body}. Причината за мрежова грешка нарочно не се предава нататък. */
  async function call(cfg, method, p, body) {
    let r, o = null;
    try {
      r = await fetch(api + p, { method, redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(90000), headers: { Authorization: `Bearer ${cfg.key}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
      const t = await r.text(); try { o = JSON.parse(t); } catch { /* не е JSON */ }
    } catch { throw new Fail('net'); }
    if (r.status === 401) throw new Fail('key');
    if (r.status === 429 || (r.status === 403 && (r.headers.get('retry-after') || r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(o?.message)))) { quietUntil = Date.now() + Math.min(3600, Math.max(60, Number(r.headers.get('retry-after')) || 0)) * 1000; throw new Fail('wait'); }
    if (r.status >= 500) throw new Fail('busy');
    return { status: r.status, body: o };
  }
  async function patient(fn) { for (let n = 0; ; n++) try { return await fn(); } catch (e) { if (!['net', 'busy', 'off'].includes(e.kind) || n >= delays.length) throw e; await new Promise((ok) => setTimeout(ok, delays[n])); } }

  /** Преди всяко качване: хранилището да е там и още да е частно (на снимките има имена на играчи). */
  async function check(cfg) {
    if (GAME_REPO.test(cfg.repo)) throw new Fail('game');
    const r = await patient(() => call(cfg, 'GET', `/repos/${cfg.repo}`));
    if (r.status !== 200) throw new Fail(r.status === 403 ? 'write' : 'repo');
    if (r.body?.private !== true) throw new Fail('open');
    if (r.body.permissions && r.body.permissions.push === false) throw new Fail('write');
  }
  /** Правото за запис не се вижда в отговора за хранилището. Празна заявка за запис: без право е 403/404, с право е 422 и нищо не се създава. */
  async function canWrite(cfg) {
    const r = await patient(() => call(cfg, 'PUT', `/repos/${cfg.repo}/contents/reporti/proba`, {}));
    if (r.status === 403 || r.status === 404) throw new Fail('write');
  }
  /** Файлът да е в хранилището точно веднъж, дори миналият опит да е прекъснал след записа. */
  async function put(cfg, id, name) {
    const f = path.join(dir, id, name); let buf;
    try { const st = await fs.promises.lstat(f); if (!st.isFile() || st.size > MAX_FILE) throw 0; buf = await fs.promises.readFile(f); } catch { throw new Fail('disk'); }
    const p = `/repos/${cfg.repo}/contents/reporti/${id}/${name}`, body = { message: `Доклад ${id}`, content: buf.toString('base64') };
    for (let n = 0; ; n++) {
      const r = await patient(() => call(cfg, 'PUT', p, body));
      if (r.status === 200 || r.status === 201) return;
      if (r.status === 403) throw new Fail('write');
      if (r.status === 404) throw new Fail('repo');
      if (n >= delays.length || (r.status !== 409 && r.status !== 422)) throw new Fail('busy');
      const old = await patient(() => call(cfg, 'GET', p)); // има го вече или друг запис ни е изпреварил
      if (old.status === 200 && old.body?.sha === blobSha(buf)) return;
      if (old.status === 200 && typeof old.body?.sha === 'string') body.sha = old.body.sha; else delete body.sha;
      await new Promise((ok) => setTimeout(ok, delays[n]));
    }
  }
  async function upload() {
    const cfg = { repo, key }, mine = epoch; let ids = await list(); pending = ids.length;
    if ((!cfg.key && !receiver) || !ids.length || Date.now() < quietUntil) return;
    emit(); if (!cfg.key) return deliver(ids, mine);
    try {
      await check(cfg); let skipped = false;
      for (const id of ids) {
        if (mine !== epoch) return;
        try {
          if (fs.existsSync(path.join(dir, id, 'shot.jpg'))) await put(cfg, id, 'shot.jpg');
          await put(cfg, id, 'report.json');
        } catch (e) { if (e.kind !== 'disk') throw e; skipped = true; continue; } // един счупен доклад не спира останалите
        await fs.promises.writeFile(path.join(dir, id, 'sent'), new Date().toISOString() + '\n'); pending--; emit();
      }
      if (mine === epoch) error = skipped ? TEXT.disk : '';
    } catch (e) { if (mine === epoch) error = e instanceof Fail ? e.message : TEXT.disk; }
  }
  /** Докладът от папката като тяло на POST /report; номерът го прави еднократен при приемника. */
  async function bodyOf(id, withId) {
    const file = (n) => path.join(dir, id, n), r = JSON.parse(await fs.promises.readFile(file('report.json'), 'utf8'));
    return JSON.stringify({ ...(withId ? { id } : {}), kind: r.kind, text: r.text, info: r.info, shot: r.shot && fs.existsSync(file('shot.jpg')) ? (await fs.promises.readFile(file('shot.jpg'))).toString('base64') : null });
  }
  /** Един доклад към приемника; „приет“ е само отговор със същия номер (страница за вход в чужда мрежа също връща 200). */
  async function post(body, id) {
    let r, o = null;
    try {
      r = await fetch(receiver, { method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body, signal: AbortSignal.timeout(130000) });
      const t = await r.text(); try { o = JSON.parse(t); } catch { /* не е JSON */ }
    } catch { throw new Fail('off'); }
    if (r.ok && o?.ok === true && o.id === id) return;
    if (['bad', 'shot', 'big'].includes(o?.code)) throw new Fail('refused');
    const wait = Math.min(3600, Number(r.headers.get('retry-after')) || 0) * 1000;
    if (r.status === 429) { quietUntil = Date.now() + Math.max(60e3, wait); throw new Fail('later'); }
    throw new Fail(o?.code === 'setup' ? 'setup' : 'off');
  }
  const refused = new Set(); // отказаните не се пращат пак до следващото пускане
  /** Без ключ: чакащите отиват при приемника; „sent“ се пише чак след неговото „да“. */
  async function deliver(ids, mine) {
    let trouble = refused.size ? 'refused' : '', lost = 0;
    for (const id of ids) {
      if (mine !== epoch) return; if (refused.has(id)) continue;
      let body; try { body = await bodyOf(id, true); } catch { trouble = 'disk'; continue; } // един счупен доклад не спира останалите
      try { await patient(() => post(body, id)); lost = 0; } catch (e) {
        if (!(e instanceof Fail)) throw e;
        trouble = e.kind; if (e.kind === 'refused') { refused.add(id); continue; }
        if (e.kind === 'off' && ++lost < 2) continue; // може само този да е твърде тежък за приемника
        break;
      }
      await fs.promises.writeFile(path.join(dir, id, 'sent'), new Date().toISOString() + '\n'); pending--; emit();
    }
    if (mine === epoch) error = TEXT[trouble] || '';
  }
  /** Качва чакащите; второ викане по същото време само заявява още един кръг. */
  function run() {
    if (working) { again = true; return working; }
    working = (async () => { do { again = false; await upload(); } while (again); })().catch(() => { error = TEXT.disk; }).finally(async () => { working = null; await refresh(); });
    return working;
  }

  /** Гост, когато няма приемник: чакащите доклади от собствените светове отиват при домакин, който ги качва. → брой предадени. */
  let handing = null;
  async function hand(origin) {
    if (key || receiver) return 0; const ids = await list(); if (!ids.length) return 0; // със свой ключ се качват направо, а с приемник отиват при него
    const opt = { redirect: 'error', credentials: 'omit', cache: 'no-store' }, url = origin + '/report';
    const q = await fetch(url, { ...opt, signal: AbortSignal.timeout(15000) }); if (!q.ok || (await q.json())?.collects !== true) return 0;
    let done = 0;
    for (const id of ids) {
      let body; try { body = await bodyOf(id, false); } catch { continue; } // счупен доклад не спира останалите
      const r = await fetch(url, { ...opt, method: 'POST', headers: { 'Content-Type': 'application/json', 'x-681-forward': '1' }, body, signal: AbortSignal.timeout(130000) });
      await r.arrayBuffer().catch(() => null); if (r.status === 400 || r.status === 413) continue; if (!r.ok) break;
      await fs.promises.writeFile(path.join(dir, id, 'sent'), new Date().toISOString() + '\n'); done++;
    }
    await refresh(); return done;
  }

  return {
    refresh, run, state,
    forward(origin) { return handing ||= hand(origin).finally(() => { handing = null; }); },
    async connect(input) {
      const name = repoName(input?.repo), k = String(input?.key || '').trim();
      if (!KEY_RE.test(k)) throw new Error('Това не прилича на ключ от GitHub. Копирай го целия.');
      quietUntil = 0; const cfg = { repo: name, key: k }; await check(cfg); await canWrite(cfg);
      epoch++; repo = name; key = k; error = ''; saved = vault.save({ repo, key }) === true;
      run(); return state();
    },
    disconnect() { epoch++; key = ''; saved = false; error = ''; vault.clear(); return refresh(); },
  };
}

/** Ключът в настройките, шифрован от системата. Няма ли истинско шифроване, не се записва изобщо. */
export function createVault({ safeStorage, read, write }) {
  const safe = () => { try { return safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && ['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend())); } catch { return false; } };
  return {
    load() {
      const r = read() || {}, repo = typeof r.repo === 'string' ? r.repo : ''; if (!r.key) return { repo };
      try { const key = safe() ? safeStorage.decryptString(Buffer.from(r.key, 'base64')) : ''; return KEY_RE.test(key) ? { repo, key } : { repo, broken: true }; } catch { return { repo, broken: true }; }
    },
    save({ repo, key }) {
      let enc = null; if (safe()) try { const b = safeStorage.encryptString(key); if (safeStorage.decryptString(b) === key) enc = b.toString('base64'); } catch { /* остава в паметта */ }
      const stored = write(enc ? { repo, key: enc } : { repo }); return !!enc && stored !== false;
    },
    clear() { write(undefined); },
  };
}

/** Друг адрес на API само за проба и само на този компютър. */
export const apiFor = ({ packaged, env }) => (env.Z681_GH_API && (!packaged || env.Z681_CHECK === '1') && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(env.Z681_GH_API) ? env.Z681_GH_API : undefined);
