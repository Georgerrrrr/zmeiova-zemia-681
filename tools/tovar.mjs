// Товарен тест на официалния сървър: истински WebSocket връзки само към 127.0.0.1. Как се пуска и какво е измерено: docs/ТОВАР.md
//   node tools/tovar.mjs --n 100 --kade grad|pole --sek 60 [--db postgresql://…@127.0.0.1:…] [--profil файл.cpuprofile] [--opit vrashtane|baven|boklucite] [--deflate]
// grad: всички в началния град; pole: по трима из целия свят, бият се с каквото намерят. Без --db светът е в JSON файл.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const SELF = fileURLToPath(import.meta.url), PASS = 'tri-dumi-tuk', PER_PROC = 100, HERO_LEVEL = 20, GROUP = 3;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const quant = (list, q) => { const a = [...list].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0; };
const letters = (i) => [...String(i)].map((c) => 'абвгдежзик'[c]).join('');
const ipOf = (i) => `10.77.${i >> 8}.${i & 255}`;

// ---------- сървърът, в отделен процес ----------
async function serverRole() {
  const { startServer } = await import('../server/index.js'), { createStorage } = await import('../server/storage.js');
  const { RESOURCE_NODES, isWalkable, inSafeZone, heightAt } = await import('../shared/world.js'), { Session } = await import('node:inspector/promises');
  const dir = process.env.SAVE_DIR, kade = process.env.KADE, inner = process.env.DB ? await (await import('../official/db.js')).openDb(process.env.DB, { dir, onLost: (e) => { console.error('База:', e.message); process.exit(1); } }) : createStorage(dir);
  let saves = [], late = [], cpu = process.cpuUsage(), at = performance.now(), prof = null;
  const timed = (fn) => (d) => { const t = performance.now(), r = fn(d), rec = { sync: performance.now() - t, all: 0 }; rec.all = rec.sync; saves.push(rec); r?.then?.(() => { rec.all = performance.now() - t; }, () => {}); return r; };
  const place = (d) => { // героите се разполагат преди пускането: по мрежата никой не се телепортира
    if (kade !== 'pole' || !d?.chars) return d;
    const spots = RESOURCE_NODES.filter((q) => isWalkable(q.x + 2, q.z + 2) && !inSafeZone(q.x, q.z)), need = Math.ceil(d.chars.length / GROUP), step = Math.floor(spots.length / need);
    d.chars.forEach((c, i) => { const s = spots[Math.floor(i / GROUP) * step], x = s.x + 2, z = s.z + 2; Object.assign(c, { x, z, y: heightAt(x, z), level: HERO_LEVEL, dead: false, hp: null }); });
    return d;
  };
  const storage = { flush: async () => {}, ...inner, load: () => place(inner.load()), save: timed(inner.save), saveAsync: timed(inner.saveAsync) };
  const srv = await startServer({ port: 0, host: '127.0.0.1', saveDir: dir, storage, saveMs: 10e3, official: true });
  let last = performance.now(); setInterval(() => { const t = performance.now(); late.push(t - last - 10); last = t; }, 10); // колко закъснява всяко събитие
  process.on('message', async (m) => {
    if (m.t === 'reset') { saves = []; late = []; cpu = process.cpuUsage(); at = performance.now(); if (m.prof) { prof = new Session(); prof.connect(); await prof.post('Profiler.enable'); await prof.post('Profiler.start'); } }
    if (m.t === 'stats') {
      const u = process.cpuUsage(cpu), ms = performance.now() - at, s = srv.stats(); if (m.gc) globalThis.gc?.(); const mem = process.memoryUsage();
      if (prof) { const { profile } = await prof.post('Profiler.stop'); fs.writeFileSync(m.prof, JSON.stringify(profile)); prof = null; }
      process.send({ t: 'stats', ...s, cpu: (u.user + u.system) / 1e3 / ms * 100, rss: mem.rss / 1e6, heap: mem.heapUsed / 1e6, ext: mem.external / 1e6, late: [quant(late, 0.5), quant(late, 0.95), quant(late, 0.99), quant(late, 1)], saves: { n: saves.length, syncMax: Math.max(0, ...saves.map((x) => x.sync)), allMax: Math.max(0, ...saves.map((x) => x.all)) } });
    }
    if (m.t === 'stop') { const t = performance.now(); await srv.close(); await inner.close?.(); process.send({ t: 'stopped', ms: performance.now() - t }, () => process.exit(0)); }
  });
  process.on('disconnect', () => process.exit(0));
  process.send({ t: 'ready', port: srv.port });
}

// ---------- играчите: по PER_PROC в процес ----------
async function botsRole() {
  const { isWalkable, heightAt } = await import('../shared/world.js'), { ABILITIES } = await import('../shared/data/abilities.js'), { SPEED, INTERACT_RANGE } = await import('../shared/constants.js');
  const { PORT, KADE: kade, DEFLATE } = process.env, bots = []; let t0 = performance.now(), sum = null;
  const clear = () => { t0 = performance.now(); sum = { bytes: 0, kinds: {}, ping: [], lost: 0, correct: 0, dead: 0, hits: 0, errors: {} }; }; clear();
  /** Един играч: влиза (жетон, парола или нов акаунт) и чака welcome. */
  function join(b, tries = 0) {
    return new Promise((ok) => {
      const ws = b.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { 'cf-connecting-ip': ipOf(b.i) }, perMessageDeflate: DEFLATE === '1' }), from = performance.now(), done = (v) => { clearTimeout(late); ok(v); };
      const late = setTimeout(() => { b.fail = b.fail || 'не влезе за 60 сек'; ws.terminate(); done(-1); }, 60e3);
      b.send = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }; b.on = false; b.ents = new Map();
      ws.on('error', (e) => { b.fail = e.message; });
      ws.on('close', (code) => { if (b.on && b.ws === ws) { b.on = false; sum.lost++; sum.errors['затворена ' + code] = (sum.errors['затворена ' + code] || 0) + 1; } });
      ws.on('open', () => b.send(b.token ? { t: 'auth', mode: 'token', token: b.token } : { t: 'auth', mode: b.known ? 'login' : 'register', user: 'tovar' + b.i, pass: PASS + b.i }));
      ws.on('message', (raw) => {
        sum.bytes += raw.length + (raw.length > 65535 ? 10 : raw.length > 125 ? 4 : 2); const kind = raw.toString('latin1', 6, raw.indexOf(34, 6)); sum.kinds[kind] = (sum.kinds[kind] || 0) + raw.length;
        if (kind === 'snap' && kade === 'grad' && b.on) return; // в града никой не търси врагове; тестовата машина не бива да се занимава с това
        if (kind === 'ev' && kade === 'grad') return;
        const m = JSON.parse(raw);
        if (m.t === 'error') { const k = m.msg.slice(0, 50); sum.errors[k] = (sum.errors[k] || 0) + 1; if (!b.on) { b.fail = m.msg; if (m.code === 'auth' && b.token && !tries) { b.token = null; ws.terminate(); clearTimeout(late); ok(join(b, 1)); } } }
        else if (m.t === 'authOk') { b.known = true; b.token = m.token; if (m.chars.length) b.send({ t: 'enter', charId: m.chars[0].id }); else b.send({ t: 'createChar', name: 'Товар' + letters(b.i), race: ['bulgar', 'slav', 'thracian', 'romei'][b.i % 4], classId: ['warrior', 'mage', 'ranger', 'priest', 'rogue', 'berserker'][b.i % 6], look: {} }); }
        else if (m.t === 'chars' && !b.on && m.chars.length) b.send({ t: 'enter', charId: m.chars[0].id });
        else if (m.t === 'welcome') { b.id = m.id; b.me = m.you; b.home = { x: m.you.x, z: m.you.z }; b.x = m.you.x; b.y = m.you.y; b.z = m.you.z; b.a = b.i; b.at = performance.now(); b.on = true; b.fail = null; done(performance.now() - from); }
        else if (m.t === 'self') Object.assign(b.me, m);
        else if (m.t === 'correct') { sum.correct++; b.x = m.x; b.y = m.y; b.z = m.z; b.send({ t: 'move', x: b.x, y: b.y, z: b.z, yaw: b.a, anim: 'idle' }); }
        else if (m.t === 'pong') { if (b.pingAt) sum.ping.push(performance.now() - b.pingAt); b.pingAt = 0; }
        else if (m.t === 'ev') { for (const e of m.list) if (e.k === 'dmg' && e.src === b.id) sum.hits++; }
        else if (m.t === 'snap') { for (const e of m.add) if (e.kind === 'mob') b.ents.set(e.id, e); for (const e of m.upd) { const o = b.ents.get(e.id); if (o) Object.assign(o, e); } for (const id of m.del) b.ents.delete(id); }
      });
    });
  }
  const step = (b, x, z, d) => { const l = Math.hypot(x - b.x, z - b.z); if (l < 0.3) return false; const k = Math.min(1, d / l), nx = b.x + (x - b.x) * k, nz = b.z + (z - b.z) * k; if (!isWalkable(nx, nz)) return false; b.a = Math.atan2(x - b.x, z - b.z); b.x = nx; b.z = nz; b.y = heightAt(nx, nz); return true; };
  function play(b, k) { // 15 пъти в секунда, колкото праща и истинската игра
    const t = performance.now(), dt = Math.min(0.2, (t - b.at) / 1000), n = k + b.i; b.at = t;
    if (n % 75 === 0 && !b.pingAt) { b.pingAt = t; b.send({ t: 'ping', c: Date.now() }); }
    if (b.me.dead) { if (n % 45 === 0) { sum.dead++; b.send({ t: 'respawn' }); } return; }
    if (n % 600 === 0) b.send({ t: 'chat', ch: n % 2400 ? 'say' : 'world', text: 'Здравейте, търся дружина за Змея ' + n });
    let foe = null, best = 100; if (kade === 'pole') for (const e of b.ents.values()) if (e.anim !== 'dead' && e.hp > 0) { const d = Math.hypot(e.x - b.x, e.z - b.z); if (d < best) { best = d; foe = e; } }
    const way = 4.6 * dt; let moved;
    if (foe) {
      if (b.foe !== foe.id) { b.foe = foe.id; b.send({ t: 'target', id: foe.id }); b.send({ t: 'attack', on: true }); }
      moved = best > 2 && step(b, foe.x, foe.z, way); if (!moved) b.a = Math.atan2(foe.x - b.x, foe.z - b.z);
    } else { if (!b.goal || !step(b, b.goal.x, b.goal.z, way)) { const a = Math.random() * 7, r = Math.random() * (kade === 'grad' ? 30 : 60); b.goal = { x: b.home.x + Math.sin(a) * r, z: b.home.z + Math.cos(a) * r }; } moved = true; if (kade === 'grad' && n % 300 > 200) moved = false; }
    if (n % 22 === 0) { const l = b.me.bar.filter((a) => ABILITIES[a] && (foe || ABILITIES[a].target !== 'enemy') && a !== 'home' && !ABILITIES[a].common), a = l[Math.floor(Math.random() * l.length)]; if (a) b.send({ t: 'cast', ability: a }); }
    if (moved || n % 15 === 0) b.send({ t: 'move', x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), yaw: +b.a.toFixed(2), anim: moved ? 'run' : 'idle' });
  }
  let k = 0; const loop = setInterval(() => { k++; for (const b of bots) if (b.on) play(b, k); }, 1000 / 15);
  process.on('message', async (m) => {
    if (m.t === 'join') { for (const i of m.list) if (!bots.some((b) => b.i === i)) bots.push({ i, known: m.known }); const l = bots.filter((b) => m.list.includes(b.i)); process.send({ t: 'joined', ms: await Promise.all(l.map((b) => join(b))), fails: l.filter((b) => b.fail).map((b) => b.fail) }); }
    if (m.t === 'forget') for (const b of bots) b.token = null;
    if (m.t === 'drop') { for (const b of bots) { b.on = false; b.ws.terminate(); } process.send({ t: 'dropped' }); }
    if (m.t === 'freeze') { const b = bots.find((q) => q.i === m.i); if (b) { b.ws._socket.pause(); b.frozen = performance.now(); } }
    if (m.t === 'reset') clear();
    if (m.t === 'sum') process.send({ t: 'sum', ...sum, ms: performance.now() - t0, on: bots.filter((b) => b.on).length, n: bots.length });
    if (m.t === 'bye') { clearInterval(loop); process.exit(0); }
  });
  process.on('disconnect', () => process.exit(0)); process.send({ t: 'ready' });
}

// ---------- водещият ----------
const ask = (p, m, want) => new Promise((ok, no) => { const on = (r) => { if (r?.t !== want) return; p.off('message', on); p.off('exit', bad); ok(r); }, bad = (c) => no(new Error(`Процесът спря (${c}).`)); p.on('message', on); p.once('exit', bad); if (m) p.send(m); });
const start = (role, env, execArgv = []) => { const p = fork(SELF, ['--rolya', role], { env: { ...process.env, ...env }, execArgv, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); return p; };

export async function run({ n = 50, kade = 'grad', sek = 60, db = '', dir, profil = '', opit = '', deflate = false, known = false, wave = 10, say = console.log }) {
  if (db && !/@?(127\.0\.0\.1|localhost)[:/]/.test(db)) throw new Error('Само база на този компютър.');
  let srv, crews = [];
  const up = async () => { srv = start('sarvar', { SAVE_DIR: dir, KADE: kade, DB: db, DEFLATE: deflate ? '1' : '' }, ['--expose-gc']); return (await ask(srv, null, 'ready')).port; };
  try {
    const port = await up(), ids = Array.from({ length: n }, (_, i) => i), groups = []; for (let i = 0; i < n; i += PER_PROC) groups.push(ids.slice(i, i + PER_PROC));
    crews = groups.map(() => start('igrachi', { PORT: String(port), KADE: kade, DEFLATE: deflate ? '1' : '' })); await Promise.all(crews.map((c) => ask(c, null, 'ready')));
    const enter = async (all) => { const t = performance.now(), res = []; if (all) res.push(...await Promise.all(crews.map((c, g) => ask(c, { t: 'join', list: groups[g], known }, 'joined')))); else for (const [g, c] of crews.entries()) for (let i = 0; i < groups[g].length; i += wave) res.push(await ask(c, { t: 'join', list: groups[g].slice(i, i + wave), known }, 'joined')); const ms = res.flatMap((r) => r.ms); return { all: performance.now() - t, ok: ms.filter((x) => x >= 0).length, p50: quant(ms, 0.5), max: Math.max(...ms), fails: res.flatMap((r) => r.fails) }; };
    const inn = await enter(false); await sleep(3000);
    const measure = async (s, prof = '') => {
      for (const c of crews) c.send({ t: 'reset' }); srv.send({ t: 'reset', prof: !!prof }); await sleep(s * 1000);
      const st = await ask(srv, { t: 'stats', prof }, 'stats'), l = await Promise.all(crews.map((c) => ask(c, { t: 'sum' }, 'sum'))), kinds = {}, errors = {};
      for (const c of l) { for (const k in c.kinds) kinds[k] = (kinds[k] || 0) + c.kinds[k]; for (const k in c.errors) errors[k] = (errors[k] || 0) + c.errors[k]; }
      const total = l.reduce((q, c) => q + c.bytes, 0), sec = l[0].ms / 1000, ping = l.flatMap((c) => c.ping), add = (k) => l.reduce((q, c) => q + c[k], 0), f = (v, d = 1) => +v.toFixed(d);
      return { players: st.players, tick: [st.p50, st.p95, st.p99, st.max].map((v) => f(v)), late: st.late.map((v) => f(v)), cpu: f(st.cpu, 0), rss: f(st.rss, 0), heap: f(st.heap, 0), kbs: f(total / sec / n / 1000), mbit: f(total * 8 / sec / 1e6), kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, f(v / sec / n / 1000, 2)]).filter(([, v]) => v >= 0.05)), ping: [f(quant(ping, 0.5)), f(quant(ping, 0.95)), f(quant(ping, 1))], lost: add('lost'), correct: add('correct'), dead: add('dead'), hits: add('hits'), saves: { n: st.saves.n, sync: f(st.saves.syncMax), all: f(st.saves.allMax) }, errors, load: os.loadavg()[0] };
    };
    const extra = {};
    if (opit === 'baven') { crews[0].send({ t: 'freeze', i: 0 }); await sleep(1000); }
    let trash = null; if (opit === 'boklucite') trash = garbage(port);
    const r = await measure(sek, profil);
    if (trash) extra.trash = await trash.stop();
    if (opit === 'baven') r.on = (await Promise.all(crews.map((c) => ask(c, { t: 'sum' }, 'sum')))).reduce((q, c) => q + c.on, 0);
    if (opit === 'rast') { extra.rast = []; for (let i = 0; i < 9; i++) { const m = await measure(60); srv.send({ t: 'reset' }); const g = await ask(srv, { t: 'stats', gc: true }, 'stats'); extra.rast.push([Math.round(g.heap), Math.round(g.rss), m.tick[1], m.lost]); say(JSON.stringify(extra.rast.at(-1))); } }
    if (opit === 'vrashtane') { // всички падат в един миг и се връщат в един миг: с жетон (сървърът е жив), после с парола (сървърът е рестартиран)
      for (const [how, forget] of [['жетон', false], ['парола', true]]) {
        await Promise.all(crews.map((c) => ask(c, { t: 'drop' }, 'dropped'))); if (forget) for (const c of crews) c.send({ t: 'forget' }); await sleep(12e3); // LINGER_MS
        srv.send({ t: 'reset' }); known = true; const e = await enter(true), st = await ask(srv, { t: 'stats' }, 'stats'); extra[how] = { върнати: e.ok, всички_мс: Math.round(e.all), медиана_мс: Math.round(e.p50), закъснение_макс: Math.round(st.late[3]), грешки: [...new Set(e.fails)] }; await sleep(3000);
      }
    }
    const end = await ask(srv, { t: 'stop' }, 'stopped'); srv = null;
    return { n, kade, db: !!db, in: { ok: inn.ok, ms: Math.round(inn.all), fails: [...new Set(inn.fails)].slice(0, 3) }, ...r, ...extra, stopMs: Math.round(end.ms) };
  } finally { for (const c of crews) if (c.connected) c.send({ t: 'bye' }); if (srv?.connected) srv.kill('SIGKILL'); }
}

/** Боклук по мрежата, докато другите играят: счупен JSON, грешни видове, огромни съобщения, порой. */
function garbage(port) {
  const open = (i) => new Promise((ok) => { const w = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { 'cf-connecting-ip': `10.99.0.${i}` } }); w.on('error', () => {}); w.on('open', () => ok(w)); w.on('close', () => ok(w)); });
  const BAD = ['', '{', 'null', '[]', '42', '"x"', '{"t":5}', '{"t":"__proto__"}', '{"t":"move","x":1e999}', '{"t":"auth","mode":{},"user":[],"pass":{}}', '{"t":"auth","mode":"token","token":{}}', '{"t":"createChar","name":"' + 'я'.repeat(9000) + '"}', '{"t":"enter","charId":{}}', '[' .repeat(16000), '{"t":"chat","text":' + '{"a":'.repeat(3000) + '1' + '}'.repeat(3000) + '}'];
  let on = true, sent = 0, big = 0, shut = 0;
  const work = (async () => { for (let i = 1; on; i = i % 250 + 1) { const w = await open(i); for (let r = 0; r < 20; r++) for (const s of BAD) if (w.readyState === 1) { w.send(s); sent++; } if (w.readyState === 1) { w.send(Buffer.alloc(4000, 255)); w.send('{"t":"chat","text":"' + 'x'.repeat(200e3) + '"}'); big++; } await sleep(200); if (w.readyState > 1) shut++; w.terminate(); } })();
  return { stop: async () => { on = false; await work; return { счупени: sent, огромни: big, затворени_след_огромно: shut }; } };
}

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };
if (arg('rolya') === 'sarvar') await serverRole(); else if (arg('rolya') === 'igrachi') await botsRole();
else if (process.argv[1] && fs.realpathSync(process.argv[1]) === SELF) {
  const dir = path.resolve(arg('papka') || fs.mkdtempSync(path.join(os.tmpdir(), 'tovar-'))), fresh = !arg('papka'), n = +arg('n', 50), db = arg('db', ''), kade = arg('kade', 'grad');
  fs.mkdirSync(dir, { recursive: true }); const o = { n, db, dir, kade, sek: +arg('sek', 60), profil: arg('profil', ''), opit: arg('opit', ''), deflate: !!arg('deflate', false), known: !!arg('poznati', false) };
  try {
    if (!o.known && kade === 'pole') { await run({ ...o, kade: 'grad', sek: 1, opit: '', profil: '', say() {} }); o.known = true; } // първо се раждат в града, после се разполагат из света
    console.log(JSON.stringify(await run(o)));
  } finally { if (fresh) fs.rmSync(dir, { recursive: true, force: true }); }
}
