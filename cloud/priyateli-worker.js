// Приятелите в лаунчера на „681: Земя на змейове“: кой е онлайн, кой е пуснал свят и запознаване на два компютъра за пряка връзка.
// Cloudflare Worker с един Durable Object (безплатният план стига). Качва се от .github/workflows/priyateli.yml. Тайни тук няма.
// Оттук минават имена, състояние и по едно писмо от двете страни при влизане (WebRTC). При BRAUZAR = "1" през /igra/ минава и играта за поканените в браузър (brauzar.js).
import { PAGES } from './priyateli-stranici.js';
import { createDoor, PICTURE } from './brauzar.js';
import KARTINA from './pokana.webp';
const USER_RE = /^[\p{Script=Latin}\p{Script=Cyrillic}0-9_-]{3,20}$/u, NAME_RE = /^[\p{Script=Latin}\p{Script=Cyrillic}0-9_-]{3,20}(#\d{1,2})?$/u, KEY_RE = /^[0-9a-f]{64}$/;
const LINK_RE = /^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9-]+)*\.trycloudflare\.com$/;
const HOME_RE = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/; // официалният свят може да има и постоянен адрес: пази го подписът на сървъра
const MAX = { sockets: 3000, perIp: 20, perUser: 5, friends: 100, sent: 30, same: 20, newPerIp: 10, msg: 24000, perMin: 90 };
const HERO_RE = /^[\p{L}\p{N} '_-]{1,24}$/u, CODE_RE = /^[a-z2-7]{20}$/, WEEK = 7 * 864e5, SOON = 10 * 60e3, KEEP_NAME = 365 * 864e5, STAYS = 8e15; // изтрито име: една година никой друг не може да го вземе
const GET = 'https://github.com/Georgerrrrr/zmeiova-zemia-681/releases/latest';
const page = (code) => `<!doctype html><html lang="bg"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><meta property="og:title" content="681: Земя на змейове"><meta property="og:description" content="Приятел те кани да играете заедно"><title>681: Земя на змейове</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:22px;background:#0b0908;color:#e9dcc3;font:20px Georgia,serif;text-align:center;padding:20px}h1{color:#e8b54a;margin:0}a.go{background:#5fe0c0;color:#06231c;padding:16px 54px;border-radius:4px;font-size:26px;font-weight:bold;text-decoration:none}a{color:#c9b48c}</style><h1>681: Земя на змейове</h1><div>Приятел те кани да играете заедно</div><a class="go" href="zemia681://friend/${code}">Приеми</a><a href="${GET}">Нямам играта, искам да я изтегля</a></html>`;
const newCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');
const OFFICIAL_MS = 10 * 60e3, STALE = 150e3, SWEEP = 120e3;
const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

// Копия на света: най-много 28, до 30 дни (изтрит акаунт не остава в тях), всяко до 60 MB на парчета по 1.5 MB
const COPY = { size: 60e6, part: 1.5e6, keep: 28, days: 30, late: 600e3 }, COPY_RE = /^\d{4}-\d\d-\d\dT[\d-]{8}\.json\.gz\.z681$/;

/** Отпечатъци на изтрито име: name го пази заето, owner познава само същия човек (името и ключа му заедно). */
const marksOf = async (name, hash) => ({ name: await hex('681-ime|' + name.toLowerCase()), owner: await hex(`681-ime|${name.toLowerCase()}|${hash}`) });

let door = null; // помни се, докато тази част на услугата е жива
const doorOf = (env) => (env.BRAUZAR === '1' ? (door ||= createDoor({ picture: KARTINA, ask: (code) => env.ZALA.get(env.ZALA.idFromName('1')).fetch('https://zala/_vrata?p=' + code).then((r) => r.json()) })) : null);

export default {
  async fetch(req, env, ctx) {
    const at = new URL(req.url).pathname, code = at.startsWith('/p/') ? at.slice(3) : '';
    const web = doorOf(env); if (web && CODE_RE.test(code)) return web.invite(req, code); if (web && at === PICTURE) return web.picture(); if (web && /^\/igra(\/|$)/.test(at)) return web.game(req, ctx);
    if (CODE_RE.test(code)) return new Response(page(code), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Referrer-Policy': 'no-referrer' } });
    if (Object.hasOwn(PAGES, at)) return new Response(PAGES[at], { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'public, max-age=3600' } }); // поверителност и правила
    if (at === '/official' || at === '/official/vrata') return env.ZALA.get(env.ZALA.idFromName('1')).fetch(req);
    if (at === '/kopie' || at.startsWith('/kopie/')) return env.SKLAD.get(env.SKLAD.idFromName('1')).fetch(req);
    if (at !== '/ws') return new Response('681: услугата за приятели работи.', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Само WebSocket.', { status: 426 });
    return env.ZALA.get(env.ZALA.idFromName('1')).fetch(req);
  },
};

/** Заключените копия на официалния свят. Качва ги само сървърът с ключа от OFFICIAL_KEY; чете ги само който знае кода за копията (от него идва пропускът). Самият код и съдържанието тук не се виждат. */
export class Sklad {
  constructor(state, env) {
    this.officialKey = env?.OFFICIAL_KEY || ''; this.state = state; this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, size INTEGER NOT NULL, sum TEXT NOT NULL, pass TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS parts (name TEXT NOT NULL, n INTEGER NOT NULL, body BLOB NOT NULL, PRIMARY KEY (name, n));`);
  }
  q(sql, ...a) { return this.sql.exec(sql, ...a).toArray(); }
  async fetch(req) {
    const say = (o, status = 200) => Response.json(o, { status, headers: { 'Cache-Control': 'no-store' } }), url = new URL(req.url), name = decodeURIComponent(url.pathname.slice(7)), H = (k) => req.headers.get(k) || '';
    const un = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16)), out = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (req.method === 'GET') { // Непознат пропуск и липсващо копие изглеждат еднакво
      const pass = /^Bearer ([0-9a-f]{64})$/.exec(H('Authorization'))?.[1]; if (!pass) return say({ error: 'none' }, 404); const mark = await out(un(pass));
      if (!name) { const l = this.q('SELECT name, size, at FROM files WHERE pass = ? ORDER BY name DESC', mark); return l.length ? say({ files: l }) : say({ error: 'none' }, 404); }
      const f = this.q('SELECT size, sum FROM files WHERE name = ? AND pass = ?', name, mark)[0]; if (!f) return say({ error: 'none' }, 404);
      const b = new Uint8Array(f.size); let i = 0; for (const p of this.sql.exec('SELECT body FROM parts WHERE name = ? ORDER BY n', name)) { b.set(new Uint8Array(p.body), i); i += p.body.byteLength; }
      return new Response(b, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Sum': f.sum } });
    }
    const size = +(H('Content-Length') || 1e9), at = +H('X-At'), sum = H('X-Sum'), pass = H('X-Pass'), sig = H('X-Sig'), now = Date.now();
    if (req.method !== 'POST' || !COPY_RE.test(name) || !(size > 0 && size <= COPY.size) || !Number.isSafeInteger(at) || ![sum, pass].every((x) => /^[0-9a-f]{64}$/.test(x)) || !/^[0-9a-f]{128}$/.test(sig)) return say({ error: size > COPY.size ? 'size' : 'bad' }, 400);
    if (!KEY_RE.test(this.officialKey)) return say({ error: 'key' }, 403); const key = await crypto.subtle.importKey('raw', un(this.officialKey), 'Ed25519', false, ['verify']);
    if (!(await crypto.subtle.verify('Ed25519', key, un(sig), new TextEncoder().encode(`681-kopie|${name}|${sum}|${pass}|${at}`)))) return say({ error: 'key' }, 403);
    if (Math.abs(now - at) > COPY.late) return say({ error: 'old' }, 409); if (this.q('SELECT 1 FROM files WHERE name = ?', name).length) return say({ ok: true, had: true });
    const body = await req.arrayBuffer(); if (body.byteLength > COPY.size || await out(body) !== sum) return say({ error: 'sum' }, 400);
    this.state.storage.transactionSync(() => {
      for (let n = 0; n * COPY.part < body.byteLength; n++) this.q('INSERT INTO parts VALUES (?, ?, ?)', name, n, body.slice(n * COPY.part, (n + 1) * COPY.part)); this.q('INSERT INTO files VALUES (?, ?, ?, ?, ?)', name, body.byteLength, sum, pass, at);
      const l = this.q('SELECT name, at FROM files ORDER BY name DESC'); for (const [i, f] of l.entries()) if (f.name !== name && (i >= COPY.keep || now - f.at > COPY.days * 864e5)) { this.q('DELETE FROM parts WHERE name = ?', f.name); this.q('DELETE FROM files WHERE name = ?', f.name); }
    });
    return say({ ok: true });
  }
}

export class Zala {
  constructor(state, env) {
    this.state = state; this.web = env?.BRAUZAR === '1'; this.officialKey = env?.OFFICIAL_KEY || ''; this.sql = state.storage.sql; this.rate = new Map();
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, low TEXT NOT NULL UNIQUE, hash TEXT NOT NULL, made INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS links (a INTEGER NOT NULL, b INTEGER NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID; CREATE INDEX IF NOT EXISTS links_b ON links (b);
      CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, user INTEGER NOT NULL, until INTEGER NOT NULL, left INTEGER NOT NULL) WITHOUT ROWID; CREATE INDEX IF NOT EXISTS codes_user ON codes (user);
      CREATE TABLE IF NOT EXISTS regs (ip TEXT NOT NULL, day INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (ip, day)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS gone (name TEXT PRIMARY KEY, owner TEXT NOT NULL, until INTEGER NOT NULL) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS official (one INTEGER PRIMARY KEY CHECK (one = 1), url TEXT, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS vrata (one INTEGER PRIMARY KEY CHECK (one = 1), door TEXT NOT NULL, at INTEGER NOT NULL);`);
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'p')); // проверката „жив ли си“ не буди обекта и не се брои
  }
  q(sql, ...a) { return this.sql.exec(sql, ...a).toArray(); }
  /** Живите връзки с техните данни. */
  all() { return this.state.getWebSockets().filter((w) => w.readyState === 1).map((ws) => ({ ws, d: ws.deserializeAttachment() || {} })); }
  send(ws, o) { try { ws.send(JSON.stringify(o)); } catch { /* току-що се е затворила */ } }

  /** Къде е официалният свят сега. Обявява го само сървърът с частта от ключа, отговаряща на OFFICIAL_KEY; замълчи ли, вече не е пуснат. */
  async official(req) {
    const say = (o, status = 200) => Response.json(o, { status, headers: { 'Cache-Control': 'no-store' } }), now = Date.now(), was = this.q('SELECT url, at FROM official')[0];
    if (req.method === 'GET') return say({ url: was?.url && now - was.at < OFFICIAL_MS ? was.url : null });
    if (req.method !== 'POST' || +(req.headers.get('Content-Length') || 1e9) > 1000) return say({ error: 'bad' }, 400);
    let m; try { m = await req.json(); } catch { return say({ error: 'bad' }, 400); }
    const un = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16));
    if (!m || !(m.url === null || (typeof m.url === 'string' && m.url.length < 200 && HOME_RE.test(m.url))) || !Number.isSafeInteger(m.at) || typeof m.sig !== 'string' || !/^[0-9a-f]{128}$/.test(m.sig)) return say({ error: 'bad' }, 400);
    if (!KEY_RE.test(this.officialKey)) return say({ error: 'key' }, 403);
    const key = await crypto.subtle.importKey('raw', un(this.officialKey), 'Ed25519', false, ['verify']);
    if (!(await crypto.subtle.verify('Ed25519', key, un(m.sig), new TextEncoder().encode(`681-official|${m.url || '-'}|${m.at}`)))) return say({ error: 'key' }, 403);
    if (Math.abs(now - m.at) > OFFICIAL_MS || m.at <= (this.q('SELECT at FROM official')[0]?.at || 0)) return say({ error: 'old' }, 409); // старо писмо не може да се прати пак
    this.q('INSERT INTO official VALUES (1, ?, ?) ON CONFLICT (one) DO UPDATE SET url = excluded.url, at = excluded.at', m.url, m.at); return say({ ok: true });
  }

  /** Ключът на вратата за браузъри: праща го само официалният сървър, с подпис. Навън не излиза никога. */
  async setDoor(req) {
    const say = (o, status = 200) => Response.json(o, { status, headers: { 'Cache-Control': 'no-store' } }); if (req.method !== 'POST' || +(req.headers.get('Content-Length') || 1e9) > 1000) return say({ error: 'bad' }, 400);
    let m; try { m = await req.json(); } catch { return say({ error: 'bad' }, 400); } if (!m || typeof m.door !== 'string' || !KEY_RE.test(m.door) || !Number.isSafeInteger(m.at) || typeof m.sig !== 'string' || !/^[0-9a-f]{128}$/.test(m.sig)) return say({ error: 'bad' }, 400);
    if (!KEY_RE.test(this.officialKey)) return say({ error: 'key' }, 403); const un = (h) => Uint8Array.from(h.match(/../g), (x) => parseInt(x, 16)), key = await crypto.subtle.importKey('raw', un(this.officialKey), 'Ed25519', false, ['verify']);
    if (!(await crypto.subtle.verify('Ed25519', key, un(m.sig), new TextEncoder().encode(`681-vrata|${m.door}|${m.at}`)))) return say({ error: 'key' }, 403);
    if (Math.abs(Date.now() - m.at) > OFFICIAL_MS || m.at <= (this.q('SELECT at FROM vrata')[0]?.at || 0)) return say({ error: 'old' }, 409);
    this.q('INSERT INTO vrata VALUES (1, ?, ?) ON CONFLICT (one) DO UPDATE SET door = excluded.door, at = excluded.at', m.door, m.at); return say({ ok: true, on: this.web });
  }
  /** Само за самата услуга (brauzar.js): къде е сървърът, ключът на вратата и чия е поканата. */
  inside(code) {
    const now = Date.now(), o = this.q('SELECT url, at FROM official')[0], c = CODE_RE.test(code) ? this.q('SELECT u.name FROM codes c JOIN users u ON u.id = c.user WHERE c.code = ? AND c.until > ?', code, now)[0] : null;
    return Response.json({ url: o?.url && now - o.at < OFFICIAL_MS ? o.url : null, door: this.q('SELECT door FROM vrata')[0]?.door || null, who: c?.name || '' });
  }

  async fetch(req) {
    const u = new URL(req.url); if (u.pathname === '/official') return this.official(req); if (u.pathname === '/official/vrata') return this.setDoor(req); if (u.pathname === '/_vrata') return this.inside(u.searchParams.get('p') || '');
    const ip = (await hex('681|' + (req.headers.get('cf-connecting-ip') || '?').split(':').slice(0, 4).join(':'))).slice(0, 24), on = this.all();
    if (on.length >= MAX.sockets || on.filter((x) => x.d.ip === ip).length >= MAX.perIp) return new Response('Твърде много връзки.', { status: 429 });
    const [client, ws] = Object.values(new WebSocketPair()); this.state.acceptWebSocket(ws); ws.serializeAttachment({ ip, at: Date.now(), sid: crypto.randomUUID() });
    if (!(await this.state.storage.getAlarm())) await this.state.storage.setAlarm(Date.now() + SWEEP);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const d = ws.deserializeAttachment() || {}, now = Date.now(); let r = this.rate.get(d.sid); if (!r || now - r.at > 60e3) this.rate.set(d.sid, r = { at: now, n: 0 });
    if (++r.n > MAX.perMin || typeof raw !== 'string' || raw.length > MAX.msg) { ws.close(1008, 'limit'); return this.gone(ws); }
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'hi') return d.u ? undefined : this.hi(ws, d, m);
    if (!d.u) return this.send(ws, { t: 'no', code: 'hi' });
    const id = Number.isSafeInteger(m.id) ? m.id : 0;
    if (m.t === 'play') { const h = m.hero, hero = h && typeof h.name === 'string' && HERO_RE.test(h.name) ? { name: h.name, level: Number.isInteger(h.level) && h.level > 0 && h.level < 1000 ? h.level : 1 } : null; if (JSON.stringify(hero) !== JSON.stringify(d.hero || null)) { ws.serializeAttachment({ ...d, hero }); this.tellFriends(d.u); } return; }
    if (m.t === 'erase') return this.erase(ws, d, m);
    if (m.t === 'code') m.keep === true ? this.card(ws, d, m.fresh === true) : this.code(ws, d, m.once === true); else if (m.t === 'use') this.use(ws, d, m);
    else if (m.t === 'add') this.add(ws, d, m); else if (m.t === 'accept' && id) this.accept(ws, d, id); else if (m.t === 'drop' && id) this.drop(d, id);
    else if (m.t === 'world') { ws.serializeAttachment({ ...d, host: m.on === true, link: m.on === true && LINK_RE.test(m.link || '') ? m.link : null }); this.tellFriends(d.u); } else if (m.t === 'rtc') this.rtc(ws, d, m, id);
  }

  /** Името е свободно за първия; следващият със същото име получава „Име#2“. Познава се по ключа, извлечен от паролата в приложението. */
  async hi(ws, d, m) {
    if (typeof m.user !== 'string' || !USER_RE.test(m.user) || typeof m.key !== 'string' || !KEY_RE.test(m.key)) return this.send(ws, { t: 'no', code: 'bad' });
    const name = m.user.normalize('NFC'), hash = await hex('681-priyateli|' + m.key), names = Array.from({ length: MAX.same }, (_, i) => (i ? `${name}#${i + 1}` : name)); let me = null, free = null, mark = null; const now = Date.now(), who = (n) => this.q('SELECT id, name, hash FROM users WHERE low = ?', n.toLowerCase())[0];
    for (const n of names) { const x = who(n); if (!x) break; if (x.hash === hash) { me = x; break; } }
    if (!me) { // свободно ли е името: изтритото се пази само като отпечатък, за да не се представи друг за човека
      const marks = await Promise.all(names.map((n) => marksOf(n, hash)));
      for (const [i, n] of names.entries()) {
        const x = who(n); if (x?.hash === hash) { me = x; break; } if (x) continue; const g = this.q('SELECT owner FROM gone WHERE name = ? AND until > ?', marks[i].name, now)[0];
        if (g && g.owner !== marks[i].owner) continue;
        if (g && m.back !== true) return this.send(ws, { t: 'no', code: 'gone' }); // изтрил се е сам: връща се само по изрично желание, не с всяко пускане
        free = n; mark = marks[i].name; break;
      }
    }
    if (!me) {
      const day = Math.floor(now / 864e5), n = this.q('SELECT n FROM regs WHERE ip = ? AND day = ?', d.ip, day)[0]?.n || 0; if (!free || n >= MAX.newPerIp) return this.send(ws, { t: 'no', code: 'full' });
      this.q('INSERT INTO regs VALUES (?, ?, 1) ON CONFLICT (ip, day) DO UPDATE SET n = n + 1', d.ip, day); this.q('DELETE FROM regs WHERE day < ?', day);
      me = this.q('INSERT INTO users (name, low, hash, made) VALUES (?, ?, ?, ?) RETURNING id, name', free, free.toLowerCase(), hash, now)[0]; this.q('DELETE FROM gone WHERE name = ? OR until < ?', mark, now);
    }
    const mine = this.all().filter((x) => x.d.u === me.id).sort((a, b) => a.d.at - b.d.at); for (const x of mine.slice(0, Math.max(0, mine.length - MAX.perUser + 1))) x.ws.close(1008, 'many');
    ws.serializeAttachment({ ...d, u: me.id, name: me.name, host: false, link: null, hero: null }); this.send(ws, { t: 'me', id: me.id, name: me.name }); this.tell(me.id); this.tellFriends(me.id);
  }

  /** Изтрива името, приятелствата и поканите на влезлия. Иска наново неговия ключ. Името остава запазено една година само като отпечатък. */
  async erase(ws, d, m) {
    const no = () => this.send(ws, { t: 'no', code: 'key' }); if (m.sure !== true || typeof m.key !== 'string' || !KEY_RE.test(m.key)) return no();
    const hash = await hex('681-priyateli|' + m.key), me = this.q('SELECT name, hash FROM users WHERE id = ?', d.u)[0]; if (!me || me.hash !== hash) return no();
    const mark = await marksOf(me.name, hash), near = this.q('SELECT b AS id FROM links WHERE a = ? UNION SELECT a FROM links WHERE b = ?', d.u, d.u).map((r) => r.id);
    if (!this.q('DELETE FROM users WHERE id = ? AND hash = ? RETURNING id', d.u, hash).length) return no(); // друга връзка вече го е изтрила
    this.q('DELETE FROM links WHERE a = ? OR b = ?', d.u, d.u); this.q('DELETE FROM codes WHERE user = ?', d.u); this.q('INSERT INTO gone VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET owner = excluded.owner, until = excluded.until', mark.name, mark.owner, Date.now() + KEEP_NAME);
    for (const x of this.all().filter((q) => q.d.u === d.u)) { x.ws.serializeAttachment({ ip: x.d.ip, sid: x.d.sid, at: x.d.at }); if (x.d.sid !== d.sid) { this.send(x.ws, { t: 'no', code: 'gone' }); x.ws.close(1000, 'gone'); } }
    this.send(ws, { t: 'ok', what: 'erased' }); this.tell(...near);
  }

  friends(u) { return this.q('SELECT x.b AS id FROM links x JOIN links y ON y.a = x.b AND y.b = x.a WHERE x.a = ?', u).map((r) => r.id); }
  isFriend(a, b) { return this.q('SELECT 1 FROM links WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', a, b, b, a).length === 2; }
  view(u, on) {
    const live = (id) => { const s = on.filter((x) => x.d.u === id), h = s.find((x) => x.d.host); return { on: s.length > 0, host: !!h, link: h?.d.link || null, hero: s.find((x) => x.d.hero)?.d.hero || null }; };
    const out = this.q('SELECT u.id, u.name, y.a IS NOT NULL AS both FROM links x JOIN users u ON u.id = x.b LEFT JOIN links y ON y.a = x.b AND y.b = x.a WHERE x.a = ? ORDER BY u.low', u);
    return { t: 'list', friends: out.filter((r) => r.both).map((r) => ({ id: r.id, name: r.name, ...live(r.id) })), sent: out.filter((r) => !r.both).map((r) => ({ id: r.id, name: r.name })),
      asks: this.q('SELECT u.id, u.name FROM links x JOIN users u ON u.id = x.a LEFT JOIN links y ON y.a = x.b AND y.b = x.a WHERE x.b = ? AND y.a IS NULL ORDER BY u.low LIMIT 50', u) };
  }
  tell(...ids) { const on = this.all(); for (const id of new Set(ids)) { const to = on.filter((x) => x.d.u === id); if (to.length) { const v = this.view(id, on); for (const x of to) this.send(x.ws, v); } } }
  tellFriends(u) { this.tell(...this.friends(u)); }

  add(ws, d, m) {
    const name = typeof m.name === 'string' ? m.name.trim().normalize('NFC') : ''; const x = NAME_RE.test(name) ? this.q('SELECT id FROM users WHERE low = ?', name.toLowerCase())[0] : null;
    if (!x) return this.send(ws, { t: 'no', code: 'who' }); if (x.id === d.u) return this.send(ws, { t: 'no', code: 'self' });
    const have = this.q('SELECT COUNT(*) AS n FROM links WHERE a = ?', d.u)[0].n, open = have - this.friends(d.u).length, asked = this.q('SELECT 1 FROM links WHERE a = ? AND b = ?', x.id, d.u).length;
    if (have >= MAX.friends || (!asked && open >= MAX.sent)) return this.send(ws, { t: 'no', code: 'many' });
    this.q('INSERT OR IGNORE INTO links VALUES (?, ?)', d.u, x.id); this.send(ws, { t: 'ok', what: asked ? 'friend' : 'sent' }); this.tell(d.u, x.id);
  }
  /** Код за покана: който го ползва, става приятел веднага, защото собственикът му сам го е дал. За линк: седмица и до 20 души; once (от играта): 10 минути и един човек. */
  code(ws, d, once) {
    const now = Date.now(), old = once ? null : this.q('SELECT code FROM codes WHERE user = ? AND left > 1 AND until > ? AND until < ?', d.u, now + WEEK / 2, STAYS)[0]; let code = old?.code;
    if (!code) { this.q('DELETE FROM codes WHERE user = ? AND until < ?', d.u, now); if (this.q('SELECT COUNT(*) AS n FROM codes WHERE user = ?', d.u)[0].n >= 20) return this.send(ws, { t: 'no', code: 'many' }); this.q('INSERT INTO codes VALUES (?, ?, ?, ?)', code = newCode(), d.u, now + (once ? SOON : WEEK), once ? 1 : 20); }
    this.send(ws, { t: 'code', code, once });
  }
  /** Кодът за картичката: един на човек, без срок, докато сам не го смени (fresh) или не се изтрие. Картичката може да е видяна от всеки, затова прави само молба за приятелство. */
  card(ws, d, fresh) {
    if (fresh) this.q('DELETE FROM codes WHERE user = ? AND until = ?', d.u, STAYS); let code = this.q('SELECT code FROM codes WHERE user = ? AND until = ?', d.u, STAYS)[0]?.code;
    if (!code) this.q('INSERT INTO codes VALUES (?, ?, ?, 1)', code = newCode(), d.u, STAYS); this.send(ws, { t: 'code', code, keep: true });
  }
  use(ws, d, m) {
    const c = typeof m.code === 'string' && CODE_RE.test(m.code) ? this.q('SELECT c.user AS id, u.name, c.until FROM codes c JOIN users u ON u.id = c.user WHERE c.code = ? AND c.until > ? AND c.left > 0', m.code, Date.now())[0] : null;
    if (!c) return this.send(ws, { t: 'no', code: 'old' }); if (c.id === d.u) return this.send(ws, { t: 'no', code: 'self' });
    if (c.until === STAYS) return this.add(ws, d, { name: c.name });
    if (!this.isFriend(d.u, c.id)) {
      for (const u of [d.u, c.id]) if (this.q('SELECT COUNT(*) AS n FROM links WHERE a = ?', u)[0].n >= MAX.friends) return this.send(ws, { t: 'no', code: 'many' });
      this.q('INSERT OR IGNORE INTO links VALUES (?, ?), (?, ?)', d.u, c.id, c.id, d.u); this.q('UPDATE codes SET left = left - 1 WHERE code = ?', m.code); this.tell(d.u, c.id);
    }
    this.send(ws, { t: 'ok', what: 'friend', name: c.name });
  }
  accept(ws, d, id) {
    if (!this.q('SELECT 1 FROM links WHERE a = ? AND b = ?', id, d.u).length) return; if (this.q('SELECT COUNT(*) AS n FROM links WHERE a = ?', d.u)[0].n >= MAX.friends) return this.send(ws, { t: 'no', code: 'many' });
    this.q('INSERT OR IGNORE INTO links VALUES (?, ?)', d.u, id); this.tell(d.u, id);
  }
  drop(d, id) { this.q('DELETE FROM links WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', d.u, id, id, d.u); this.tell(d.u, id); }
  /** Писмо за пряка връзка: само между приятели. Първото отива при този, който е пуснал свят, отговорът при точния компютър. */
  rtc(ws, d, m, id) {
    if (typeof m.d !== 'string' || !this.isFriend(d.u, id)) return this.send(ws, { t: 'no', code: 'rtc', n: m.n });
    const to = this.all().find((x) => x.d.u === id && (m.sid ? x.d.sid === m.sid : x.d.host)); if (!to) return this.send(ws, { t: 'no', code: 'rtc', n: m.n });
    this.send(to.ws, { t: 'rtc', id: d.u, sid: d.sid, n: String(m.n || '').slice(0, 40), d: m.d });
  }

  gone(ws) { const d = ws.deserializeAttachment() || {}; this.rate.delete(d.sid); if (!d.u) return; ws.serializeAttachment({ ip: d.ip, sid: d.sid, at: d.at }); this.tellFriends(d.u); }
  webSocketClose(ws) { try { ws.close(); } catch { /* вече е затворена */ } this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
  /** Заспал компютър не казва довиждане: който мълчи, вече не е онлайн. */
  async alarm() {
    const now = Date.now(); for (const { ws, d } of this.all()) if (now - Math.max(d.at, +this.state.getWebSocketAutoResponseTimestamp(ws) || 0) > STALE || (!d.u && now - d.at > 60e3)) { try { ws.close(1001, 'silent'); } catch { /* няма я */ } this.gone(ws); }
    if (this.all().length) await this.state.storage.setAlarm(now + SWEEP);
  }
}
