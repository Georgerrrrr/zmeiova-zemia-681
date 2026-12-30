// Записът на официалния свят в PostgreSQL. За играта изглежда като server/storage.js; пишат се само променените редове.
// Всяко записване е една транзакция: предмет, минал от герой на герой, никога не остава и при двамата, нито изчезва.
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createStorage } from '../server/storage.js';

const LOCK = 681681, LOST_MS = 120e3;
// json, а не jsonb: пази реда на ключовете точно както го е записала играта
const SCHEMA = `
CREATE TABLE IF NOT EXISTS world (key text PRIMARY KEY, data json NOT NULL);
CREATE TABLE IF NOT EXISTS accounts (key text PRIMARY KEY, data json NOT NULL, updated timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS heroes (id text PRIMARY KEY, account text NOT NULL, name text NOT NULL, race text NOT NULL, class text NOT NULL, level int NOT NULL, gold bigint NOT NULL, data json NOT NULL, updated timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS heroes_account ON heroes (account);
CREATE INDEX IF NOT EXISTS heroes_name ON heroes (lower(name));`;
/** Стъпки на базата: само се добавят отдолу, пуснатите не се променят. Всяка минава веднъж и цяла. */
export const STEPS = [
  SCHEMA,
  // История на героите: копие най-много веднъж на час и винаги преди изтриване. Връща се с baza.js. Гледките са само за четене.
  `CREATE TABLE hero_history (n bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), uid text NOT NULL, hero text NOT NULL, account text NOT NULL, name text NOT NULL, level int NOT NULL, gold bigint NOT NULL, gone boolean NOT NULL DEFAULT false, data json NOT NULL);
  CREATE INDEX hero_history_uid ON hero_history (uid, at);
  CREATE INDEX hero_history_name ON hero_history (name);
  CREATE INDEX hero_history_at ON hero_history (at);
  CREATE VIEW hero_items AS
    SELECT h.id AS hero, h.name, h.account, 'раница' AS place, i->>'item' AS item, coalesce((i->>'qty')::int, 1) AS qty FROM heroes h, json_array_elements(h.data->'inventory') i WHERE json_typeof(i) = 'object'
    UNION ALL SELECT h.id, h.name, h.account, 'носи', e.value->>'item', coalesce((e.value->>'qty')::int, 1) FROM heroes h, json_each(h.data->'equipment') e WHERE json_typeof(e.value) = 'object';
  CREATE VIEW hero_quests AS
    SELECT h.id AS hero, h.name, q AS quest, true AS done FROM heroes h, json_array_elements_text(h.data->'quests'->'done') q
    UNION ALL SELECT h.id, h.name, a->>'id', false FROM heroes h, json_array_elements(h.data->'quests'->'active') a;`,
  // Дневник на златото и редките вещи (server/game/ledger.js). bad: какво не излиза; празно = обикновен ред.
  `CREATE TABLE gold_log (id text PRIMARY KEY, at timestamptz NOT NULL, uid text NOT NULL, account text, name text NOT NULL, why text NOT NULL, gold bigint NOT NULL, sum bigint NOT NULL, items json, other text, bad text);
  CREATE INDEX gold_log_name ON gold_log (name, at);
  CREATE INDEX gold_log_at ON gold_log (at);
  CREATE INDEX gold_log_bad ON gold_log (at) WHERE bad IS NOT NULL;`,
];
const HISTORY_DAYS = 30, LOG_DAYS = 90, PRUNE_MS = 6 * 3600e3;
/** Довежда базата до последната стъпка. База от по-нова игра не се пипа. */
async function upgrade(c) {
  await c.query('CREATE TABLE IF NOT EXISTS steps (n int PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())');
  const at = (await c.query('SELECT coalesce(max(n), 0)::int AS n FROM steps')).rows[0].n;
  if (at > STEPS.length) throw Object.assign(new Error(`Базата е от по-нова версия на играта (${at}, а тази знае до ${STEPS.length}). Обнови сървъра.`), { code: 'NEWER' });
  for (let n = at; n < STEPS.length; n++) await tx(c, '', async () => { await c.query(STEPS[n]); await c.query('INSERT INTO steps (n) VALUES ($1)', [n + 1]); });
}
const PAST = "INSERT INTO hero_history (uid, hero, account, name, level, gold, gone, data) SELECT coalesce(h.data->>'uid', h.id), h.id, h.account, h.name, h.level, h.gold, $2, h.data FROM heroes h WHERE h.id = ANY($1::text[])";
const PRIVATE = new Set(['epoch', 'heroKey', 'erased']); // служебни редове, не са част от света

// Изтрити от самите играчи акаунти: само отпечатък (без име) и кога. Старо резервно копие не ги връща. Ново име със същите букви е друг акаунт: различава ги мигът на създаване.
const ERASED = 'iztriti.json', markOf = (a) => createHash('sha256').update(`681|${a.key}|${a.created}`).digest('hex');
const cleanErased = (l) => (Array.isArray(l) ? l : []).filter((e) => Array.isArray(e) && /^[0-9a-f]{64}$/.test(e[0]) && Number.isFinite(e[1])).map(([h, at]) => [h, at]);
const joinErased = (...lists) => [...new Map(lists.flatMap(cleanErased))];
/** Списъкът стои и до базата, за да важи и ако самата база се загуби. Няма файл = няма изтрити; нечетимият файл е грешка, а не празен списък. */
export function readErased(dir) {
  const f = path.join(dir, ERASED); let raw; try { raw = fs.readFileSync(f, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw Object.assign(new Error(`Списъкът на изтритите акаунти не се чете: ${f} (${e.code || e.message})`), { code: 'ERASED' }); }
  let l; try { l = JSON.parse(raw.replace(/^\uFEFF/, '')); } catch { /* не е JSON */ } const ok = cleanErased(l);
  if (!Array.isArray(l) || ok.length !== l.length) throw Object.assign(new Error(`Списъкът на изтритите акаунти е повреден: ${f}`), { code: 'ERASED' });
  return ok;
}
/** При пускане: обединява файла със списъка от базата и го записва наново. Повреденият остава настрана под друго име. */
function mendErased(dir, inDb) {
  const f = path.join(dir, ERASED); let own = [], safe = true;
  try { own = readErased(dir); } catch (e) {
    console.error(`${e.message}. Ползвам списъка от базата (${inDb.length}).`); const to = `${f}.povreden-${Date.now()}`;
    try { fs.renameSync(f, to); console.error(`Повреденият файл е запазен като ${to}.`); } catch (x) { safe = false; console.error('Повреденият файл не можа да се премести и не го пипам:', x.message); }
  }
  const all = joinErased(inDb, own); if (safe && (all.length !== own.length || !fs.existsSync(f)) && all.length) try { writeErased(dir, all); } catch (e) { console.error('Списъкът на изтритите не се записа до базата:', e.message); }
  return all;
}
export function writeErased(dir, list) { const f = path.join(dir, ERASED); fs.writeFileSync(f + '.tmp', JSON.stringify(list), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }
/** Маха от света изтритите акаунти с всичко тяхно. → махнатите акаунти */
export function dropErased(d, erased) {
  const marks = new Set(erased.map((e) => e[0])), out = marks.size ? d.accounts.filter((a) => marks.has(markOf(a))) : []; if (!out.length) return out;
  const keys = new Set(out.map((a) => a.key)), ids = new Set(d.chars.filter((h) => keys.has(h.user)).map((h) => h.id));
  d.accounts = d.accounts.filter((a) => !keys.has(a.key)); d.chars = d.chars.filter((h) => !ids.has(h.id));
  if (Array.isArray(d.graves)) d.graves = d.graves.filter((g) => !ids.has(g?.owner)); for (const k of ['falls', 'refunds']) if (Array.isArray(d[k])) d[k] = d[k].filter((e) => !ids.has(e?.[0]));
  return out;
}

const connect = async (url) => { const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 8000, query_timeout: 30000, keepAlive: true }); c.on('error', () => {}); await c.connect(); return c; };
const tx = async (c, how, fn) => { await c.query('BEGIN' + how); try { const r = await fn(); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } };

/** Светът → редове за трите таблици, като готов текст: играта продължава да мени обектите, докато базата пише. */
function rowsOf(d) {
  const { accounts = [], chars = [], ...rest } = d, map = (l, k) => new Map(l.map((x) => [x[k], JSON.stringify(x)]));
  return { world: new Map(Object.entries(rest).filter(([, v]) => v !== undefined).map(([k, v]) => [k, JSON.stringify(v)])), accounts: map(accounts, 'key'), heroes: map(chars, 'id') };
}
async function readRows(c) {
  const get = async (t, k) => new Map((await c.query(`SELECT ${k} AS k, data::text AS d FROM ${t}`)).rows.map((r) => [r.k, r.d]));
  return { world: await get('world', 'key'), accounts: await get('accounts', 'key'), heroes: await get('heroes', 'id') };
}
function toWorld(rows) {
  if (!rows.world.has('version')) return null;
  const o = {}; for (const [k, v] of rows.world) if (!PRIVATE.has(k)) o[k] = JSON.parse(v);
  o.accounts = [...rows.accounts.values()].map((s) => JSON.parse(s));
  o.chars = [...rows.heroes.values()].map((s) => JSON.parse(s)).sort((a, b) => parseInt(a.id.slice(1), 10) - parseInt(b.id.slice(1), 10));
  return o;
}
/** Само разликата между записаното и новото. forget: имена на изтрити акаунти, чиято история също се трие. → брой редове */
async function writeRows(c, old, rows, forget = []) {
  const diff = (t) => [...rows[t]].filter(([k, v]) => old[t].get(k) !== v), lost = (t) => [...old[t].keys()].filter((k) => !rows[t].has(k) && !(t === 'world' && PRIVATE.has(k)));
  let n = 0;
  for (const [t, key] of [['world', 'key'], ['accounts', 'key'], ['heroes', 'id']]) {
    const gone = lost(t), ch = diff(t); n += gone.length + ch.length;
    if (gone.length && t === 'heroes') await c.query(PAST, [gone, true]);
    if (gone.length) await c.query(`DELETE FROM ${t} WHERE ${key} = ANY($1::text[])`, [gone]);
    if (!ch.length) continue;
    const p = [ch.map((r) => r[0]), ch.map((r) => r[1])];
    if (t === 'world') await c.query('INSERT INTO world (key, data) SELECT * FROM unnest($1::text[], $2::json[]) ON CONFLICT (key) DO UPDATE SET data = excluded.data', p);
    else if (t === 'accounts') await c.query('INSERT INTO accounts (key, data) SELECT * FROM unnest($1::text[], $2::json[]) ON CONFLICT (key) DO UPDATE SET data = excluded.data, updated = now()', p);
    else await c.query(`INSERT INTO heroes (id, account, name, race, class, level, gold, data)
      SELECT k, d->>'user', d->>'name', d->>'race', d->>'classId', (d->>'level')::int, floor((d->>'gold')::numeric)::bigint, d FROM unnest($1::text[], $2::json[]) AS u(k, d)
      ON CONFLICT (id) DO UPDATE SET account = excluded.account, name = excluded.name, race = excluded.race, class = excluded.class, level = excluded.level, gold = excluded.gold, data = excluded.data, updated = now()`, p);
    if (t === 'heroes') await c.query(PAST + " AND NOT EXISTS (SELECT 1 FROM hero_history x WHERE x.uid = coalesce(h.data->>'uid', h.id) AND NOT x.gone AND x.at > now() - interval '1 hour')", [p[0], false]);
  }
  if (forget.length) for (const t of ['hero_history', 'gold_log']) await c.query(`DELETE FROM ${t} WHERE account = ANY($1::text[])`, [forget]);
  return n;
}

async function writeLog(c, l) {
  for (let i = 0; i < l.length; i += 500) { const p = l.slice(i, i + 500), col = (k) => p.map((r) => r[k]);
    await c.query('INSERT INTO gold_log (id, at, uid, account, name, why, gold, sum, items, other, bad) SELECT * FROM unnest($1::text[], $2::timestamptz[], $3::text[], $4::text[], $5::text[], $6::text[], $7::bigint[], $8::bigint[], $9::json[], $10::text[], $11::text[]) ON CONFLICT DO NOTHING', Array.from({ length: 11 }, (_, k) => col(k))); }
}

/** Отваря базата и я заключва за този сървър: втори върху същия свят не тръгва. onLost(e): записът не успява от две минути. */
export async function openDb(url, { dir, onLost = () => {} } = {}) {
  const { hash, verify } = createStorage(dir);
  const book = []; // редове за дневника на златото: влизат в същата транзакция като героите, за които се отнасят
  let c = null, last = null, epoch = 0, pending = null, running = null, badAt = 0, closed = false;
  /** Историята е за 30 дни и когато сървърът не спира със седмици. */
  let prunedAt = 0; const prune = async (n) => { await n.query(`DELETE FROM hero_history WHERE at < now() - interval '${HISTORY_DAYS} days'`); await n.query(`DELETE FROM gold_log WHERE at < now() - interval '${LOG_DAYS} days'`); prunedAt = Date.now(); };
  async function open() {
    const n = await connect(url);
    try {
      let got = false; for (let i = 0; i < 20 && !got; i++) { got = (await n.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK])).rows[0].ok; if (!got) await new Promise((r) => setTimeout(r, 250)); }
      if (!got) throw Object.assign(new Error('Друг сървър вече работи върху този свят.'), { code: 'LOCKED' });
      await upgrade(n); await prune(n); const rows = await readRows(n), was = Number(rows.world.get('epoch') || 0);
      if (epoch && was !== epoch) throw Object.assign(new Error('Докато нямаше връзка с базата, друг сървър е поел света.'), { code: 'TAKEN' });
      if (!epoch) { await n.query("INSERT INTO world VALUES ('epoch', $1::json) ON CONFLICT (key) DO UPDATE SET data = excluded.data", [String(was + 1)]); epoch = was + 1; }
      last = rows; c = n; n.on('end', () => { if (c === n) c = null; });
    } catch (e) { await n.end().catch(() => {}); throw e; }
  }
  await open();
  let erased = mendErased(dir, last.world.has('erased') ? cleanErased(JSON.parse(last.world.get('erased'))) : []), forget = []; // forget: изтрити, които още не са записани в базата
  const load = () => { const d = toWorld(last); return d && { d, out: dropErased(d, erased) }; };
  for (const a of load()?.out || []) forget.push({ key: a.key }); // върната отвън стара база
  let key = last.world.has('heroKey') ? JSON.parse(last.world.get('heroKey')) : null;
  if (!key) { key = randomBytes(32).toString('hex'); const s = JSON.stringify(key); await c.query("INSERT INTO world VALUES ('heroKey', $1::json)", [s]); last.world.set('heroKey', s); }

  async function drain() {
    while (pending) {
      const rows = pending; pending = null;
      try {
        if (!c) await open(); // след прекъсване: чете наново, защото не се знае дали последното е стигнало
        if (rows.forget.length) rows.world.set('erased', JSON.stringify(rows.erased));
        await tx(c, '', async () => { await writeLog(c, book.slice(0, rows.book)); await writeRows(c, last, rows, rows.forget.map((f) => f.key)); }); book.splice(0, rows.book); if (pending) pending.book -= rows.book; last = rows; badAt = 0; if (Date.now() - prunedAt > PRUNE_MS) await prune(c).catch((e) => console.error('Старата история не се изчисти:', e.message));
        if (rows.forget.length) { forget = forget.filter((f) => !rows.forget.includes(f)); try { writeErased(dir, rows.erased); } catch (e) { console.error('Списъкът на изтритите не се записа до базата:', e.message); } }
      } catch (e) {
        const dead = c; c = null; dead?.end().catch(() => {}); pending ||= rows; badAt ||= Date.now();
        if (e.code === 'TAKEN' || Date.now() - badAt > LOST_MS) onLost(e);
        throw e;
      }
    }
  }
  const save = (data) => { if (data) pending = Object.assign(rowsOf(data), { forget: [...forget], erased, book: book.length }); return (running ||= drain().finally(() => { running = null; })); };
  return {
    hash, verify, heroUid: (h) => createHmac('sha256', key).update(`${h.id}|${h.created}`).digest('hex').slice(0, 32),
    load: () => load()?.d ?? null, save,
    /** Изтрит акаунт: със следващия запис си отива и историята му, в същата транзакция. */
    forget(a) { erased = joinErased(erased, [[markOf(a), Date.now()]]); forget.push({ key: a.key }); },
    saveAsync: save,
    /** Ред от дневника; стига до базата със следващия запис. */
    note(r, bad = null) { book.push([randomBytes(9).toString('base64url'), new Date(r.at).toISOString(), String(r.uid), r.account, r.name, r.why, Math.round(r.gold), Math.round(Number.isFinite(r.sum) ? r.sum : -1), JSON.stringify(r.items || {}), r.with || null, bad]); },
    /** Чака започнатото; true, ако всичко е на диска. */
    async flush() { await running; if (pending) await save(); return true; },
    async close() { if (closed) return; closed = true; try { await running; } catch { /* вече е съобщено */ } const n = c; c = null; await n?.end().catch(() => {}); },
  };
}

/** Целият свят като JSON (вида на world.json) + тайната на героите; чете се в един миг, без да спира играта. null = празна база. */
export async function exportWorld(url) {
  const c = await connect(url);
  try { const rows = await tx(c, ' ISOLATION LEVEL REPEATABLE READ READ ONLY', () => readRows(c)), d = toWorld(rows); return d && { ...d, heroKey: JSON.parse(rows.world.get('heroKey')), ...(rows.world.has('erased') ? { erased: JSON.parse(rows.world.get('erased')) } : {}) }; }
  catch (e) { if (e.code === '42P01') return null; throw e; } finally { await c.end().catch(() => {}); }
}
/** Внася свят в базата. replace: заменя каквото има; без него пълна база се отказва. Изтритите от самите играчи акаунти (в базата, в копието и в erased) не се връщат. */
export async function importWorld(url, { heroKey, erased: inside, ...data }, { replace = false, erased = [] } = {}) {
  if (!data.version || !Array.isArray(data.accounts) || !Array.isArray(data.chars)) throw new Error('Това не е запис на света.');
  let skipped = 0; const c = await connect(url);
  try {
    if (!(await c.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK])).rows[0].ok) throw new Error('Първо спри сървъра.');
    await upgrade(c);
    await tx(c, '', async () => {
      const old = await readRows(c); if (old.world.has('version') && !replace) throw new Error('В базата вече има свят. За да го замениш, добави --replace.');
      const all = joinErased(old.world.has('erased') ? JSON.parse(old.world.get('erased')) : [], inside, erased); skipped = dropErased(data, all).length;
      const rows = rowsOf(data); if (all.length) rows.world.set('erased', JSON.stringify(all)); if (heroKey) rows.world.set('heroKey', JSON.stringify(heroKey));
      await writeRows(c, old, rows);
    });
    return { accounts: data.accounts.length, heroes: data.chars.length, ...(skipped ? { skipped } : {}) };
  } finally { await c.end().catch(() => {}); }
}

/** Какво има в базата, с думи и числа. */
export async function overview(url) {
  const c = await connect(url), one = async (q) => (await c.query(q)).rows[0];
  try {
    await upgrade(c);
    return { ...(await one(`SELECT (SELECT count(*)::int FROM accounts) AS accounts, (SELECT count(*)::int FROM heroes) AS heroes, (SELECT coalesce(sum(gold), 0)::bigint::text FROM heroes) AS gold, (SELECT count(*)::int FROM hero_history) AS history, pg_size_pretty(pg_database_size(current_database())) AS size, (SELECT max(n) FROM steps) AS step`)),
      top: (await c.query('SELECT name, level, class, gold::text, updated FROM heroes ORDER BY level DESC, gold DESC LIMIT 10')).rows };
  } finally { await c.end().catch(() => {}); }
}
/** Името се изправя тук: lower() в базата не познава кирилица. */
export async function heroHistory(url, name) {
  const c = await connect(url);
  try { await upgrade(c); return (await c.query('SELECT n::int, at, name, level, gold::text, gone FROM hero_history WHERE name = $1 ORDER BY hero_history.n DESC LIMIT 60', [name[0].toUpperCase() + name.slice(1).toLowerCase()])).rows; } finally { await c.end().catch(() => {}); }
}
/** Дневникът на златото: на един герой, само сигналите (bad) или кой колко е спечелил за денонощие (top). */
export async function goldLog(url, { name = '', bad = false, top = false, limit = 60 } = {}) {
  const c = await connect(url);
  try {
    await upgrade(c); if (top) return (await c.query("SELECT name, sum(gold)::text AS gold, count(*)::int AS n FROM gold_log WHERE at > now() - interval '1 day' AND gold > 0 AND why NOT IN ('trade', 'admin') GROUP BY uid, name ORDER BY sum(gold) DESC LIMIT 15")).rows;
    return (await c.query(`SELECT l.at, l.name, l.why, l.gold::text, l.sum::text, l.items, l.bad, (SELECT h.name FROM heroes h WHERE h.data->>'uid' = l.other LIMIT 1) AS other FROM gold_log l WHERE ${bad ? 'bad IS NOT NULL' : 'l.name = $1'} ORDER BY l.at DESC LIMIT ${+limit}`, bad ? [] : [name[0].toUpperCase() + name.slice(1).toLowerCase()])).rows;
  } finally { await c.end().catch(() => {}); }
}
/** Връща един герой към копие от историята; другите не се пипат. Сегашното му състояние първо влиза в историята. Сървърът трябва да е спрян. */
export async function restoreHero(url, n) {
  const c = await connect(url);
  try {
    if (!(await c.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK])).rows[0].ok) throw new Error('Първо спри сървъра.');
    await upgrade(c);
    return await tx(c, '', async () => {
      const was = (await c.query('SELECT data::text AS d FROM hero_history WHERE n = $1', [n])).rows[0]; if (!was) throw new Error('Няма такова копие.');
      const hero = JSON.parse(was.d), old = await readRows(c), d = toWorld(old), acc = d?.accounts.find((a) => a.key === hero.user); if (!acc) throw new Error('Акаунтът на героя вече го няма.');
      const at = d.chars.findIndex((h) => (h.uid ? h.uid === hero.uid : h.id === hero.id));
      if (d.chars.some((h, i) => i !== at && h.name.toLowerCase() === hero.name.toLowerCase())) throw new Error(`Името „${hero.name}“ вече е на друг герой.`);
      if (at >= 0) { hero.id = d.chars[at].id; await c.query(PAST, [[hero.id], false]); d.chars[at] = hero; } else {
        if (d.chars.some((h) => h.id === hero.id)) hero.id = 'c' + d.nextChar++; // номерът вече е на друг
        d.chars.push(hero); acc.chars.push(hero.id); d.gone = (d.gone || []).filter((g) => g[0] !== hero.uid);
      }
      await writeRows(c, old, rowsOf(d)); return { name: hero.name, level: hero.level, gold: hero.gold };
    });
  } finally { await c.end().catch(() => {}); }
}
