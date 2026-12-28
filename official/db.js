// Записът на официалния свят в PostgreSQL. За играта изглежда като server/storage.js; пишат се само променените редове.
// Всяко записване е една транзакция: предмет, минал от герой на герой, никога не остава и при двамата, нито изчезва.
import pg from 'pg';
import { createHmac, randomBytes } from 'node:crypto';
import { createStorage } from '../server/storage.js';

const LOCK = 681681, LOST_MS = 120e3;
// json, а не jsonb: пази реда на ключовете точно както го е записала играта
const SCHEMA = `
CREATE TABLE IF NOT EXISTS world (key text PRIMARY KEY, data json NOT NULL);
CREATE TABLE IF NOT EXISTS accounts (key text PRIMARY KEY, data json NOT NULL, updated timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS heroes (id text PRIMARY KEY, account text NOT NULL, name text NOT NULL, race text NOT NULL, class text NOT NULL, level int NOT NULL, gold bigint NOT NULL, data json NOT NULL, updated timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS heroes_account ON heroes (account);
CREATE INDEX IF NOT EXISTS heroes_name ON heroes (lower(name));`;
const PRIVATE = new Set(['epoch', 'heroKey']); // служебни редове, не са част от света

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
/** Само разликата между записаното и новото. → брой редове */
async function writeRows(c, old, rows) {
  const diff = (t) => [...rows[t]].filter(([k, v]) => old[t].get(k) !== v), lost = (t) => [...old[t].keys()].filter((k) => !rows[t].has(k) && !(t === 'world' && PRIVATE.has(k)));
  let n = 0;
  for (const [t, key] of [['world', 'key'], ['accounts', 'key'], ['heroes', 'id']]) {
    const gone = lost(t), ch = diff(t); n += gone.length + ch.length;
    if (gone.length) await c.query(`DELETE FROM ${t} WHERE ${key} = ANY($1::text[])`, [gone]);
    if (!ch.length) continue;
    const p = [ch.map((r) => r[0]), ch.map((r) => r[1])];
    if (t === 'world') await c.query('INSERT INTO world (key, data) SELECT * FROM unnest($1::text[], $2::json[]) ON CONFLICT (key) DO UPDATE SET data = excluded.data', p);
    else if (t === 'accounts') await c.query('INSERT INTO accounts (key, data) SELECT * FROM unnest($1::text[], $2::json[]) ON CONFLICT (key) DO UPDATE SET data = excluded.data, updated = now()', p);
    else await c.query(`INSERT INTO heroes (id, account, name, race, class, level, gold, data)
      SELECT k, d->>'user', d->>'name', d->>'race', d->>'classId', (d->>'level')::int, floor((d->>'gold')::numeric)::bigint, d FROM unnest($1::text[], $2::json[]) AS u(k, d)
      ON CONFLICT (id) DO UPDATE SET account = excluded.account, name = excluded.name, race = excluded.race, class = excluded.class, level = excluded.level, gold = excluded.gold, data = excluded.data, updated = now()`, p);
  }
  return n;
}

/** Отваря базата и я заключва за този сървър: втори върху същия свят не тръгва. onLost(e): записът не успява от две минути. */
export async function openDb(url, { dir, onLost = () => {} } = {}) {
  const { hash, verify } = createStorage(dir);
  let c = null, last = null, epoch = 0, pending = null, running = null, badAt = 0, closed = false;
  async function open() {
    const n = await connect(url);
    try {
      let got = false; for (let i = 0; i < 20 && !got; i++) { got = (await n.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK])).rows[0].ok; if (!got) await new Promise((r) => setTimeout(r, 250)); }
      if (!got) throw Object.assign(new Error('Друг сървър вече работи върху този свят.'), { code: 'LOCKED' });
      await n.query(SCHEMA); const rows = await readRows(n), was = Number(rows.world.get('epoch') || 0);
      if (epoch && was !== epoch) throw Object.assign(new Error('Докато нямаше връзка с базата, друг сървър е поел света.'), { code: 'TAKEN' });
      if (!epoch) { await n.query("INSERT INTO world VALUES ('epoch', $1::json) ON CONFLICT (key) DO UPDATE SET data = excluded.data", [String(was + 1)]); epoch = was + 1; }
      last = rows; c = n; n.on('end', () => { if (c === n) c = null; });
    } catch (e) { await n.end().catch(() => {}); throw e; }
  }
  await open();
  let key = last.world.has('heroKey') ? JSON.parse(last.world.get('heroKey')) : null;
  if (!key) { key = randomBytes(32).toString('hex'); const s = JSON.stringify(key); await c.query("INSERT INTO world VALUES ('heroKey', $1::json)", [s]); last.world.set('heroKey', s); }

  async function drain() {
    while (pending) {
      const rows = pending; pending = null;
      try {
        if (!c) await open(); // след прекъсване: чете наново, защото не се знае дали последното е стигнало
        await tx(c, '', () => writeRows(c, last, rows)); last = rows; badAt = 0;
      } catch (e) {
        const dead = c; c = null; dead?.end().catch(() => {}); pending ||= rows; badAt ||= Date.now();
        if (e.code === 'TAKEN' || Date.now() - badAt > LOST_MS) onLost(e);
        throw e;
      }
    }
  }
  const save = (data) => { if (data) pending = rowsOf(data); return (running ||= drain().finally(() => { running = null; })); };
  return {
    hash, verify, heroUid: (h) => createHmac('sha256', key).update(`${h.id}|${h.created}`).digest('hex').slice(0, 32),
    load: () => toWorld(last), save, saveAsync: save,
    /** Чака започнатото; true, ако всичко е на диска. */
    async flush() { await running; if (pending) await save(); return true; },
    async close() { if (closed) return; closed = true; try { await running; } catch { /* вече е съобщено */ } const n = c; c = null; await n?.end().catch(() => {}); },
  };
}

/** Целият свят като JSON (вида на world.json) + тайната на героите; чете се в един миг, без да спира играта. null = празна база. */
export async function exportWorld(url) {
  const c = await connect(url);
  try { const rows = await tx(c, ' ISOLATION LEVEL REPEATABLE READ READ ONLY', () => readRows(c)), d = toWorld(rows); return d && { ...d, heroKey: JSON.parse(rows.world.get('heroKey')) }; }
  catch (e) { if (e.code === '42P01') return null; throw e; } finally { await c.end().catch(() => {}); }
}
/** Внася свят в базата. replace: заменя каквото има; без него пълна база се отказва. */
export async function importWorld(url, { heroKey, ...data }, { replace = false } = {}) {
  if (!data.version || !Array.isArray(data.accounts) || !Array.isArray(data.chars)) throw new Error('Това не е запис на света.');
  const c = await connect(url);
  try {
    if (!(await c.query('SELECT pg_try_advisory_lock($1) AS ok', [LOCK])).rows[0].ok) throw new Error('Първо спри сървъра.');
    await c.query(SCHEMA);
    await tx(c, '', async () => {
      const old = await readRows(c); if (old.world.has('version') && !replace) throw new Error('В базата вече има свят. За да го замениш, добави --replace.');
      const rows = rowsOf(data); if (heroKey) rows.world.set('heroKey', JSON.stringify(heroKey));
      await writeRows(c, old, rows);
    });
    return { accounts: data.accounts.length, heroes: data.chars.length };
  } finally { await c.end().catch(() => {}); }
}
