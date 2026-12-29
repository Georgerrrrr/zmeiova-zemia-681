// Обявяването срещу истински Worker, ако има URL (wrangler dev с код от KEY_DIR), иначе само подписът и поведението.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAnnouncer, serverKey, signed } from './objava.js';
import { fixedAddress, openFixed } from './adres.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ob-')), URL_ = process.env.OFFICIAL_TEST_URL, L = 'https://a-b-c.trycloudflare.com';

test('ключът се прави веднъж и подписът се познава по кода', () => {
  const d = tmp(), a = serverKey(d), b = serverKey(d); assert.equal(a.code, b.code); assert.match(a.code, /^[0-9a-f]{64}$/);
  const pub = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(a.code, 'hex').toString('base64url') }, format: 'jwk' }), m = signed(a.key, L, 5);
  assert.ok(crypto.verify(null, Buffer.from(`681-official|${L}|5`), pub, Buffer.from(m.sig, 'hex')));
});

test('мъртъв линк се сменя, а без интернет се чака', async () => {
  let net = true, live = true, dead = 0; const posts = [], get = async (u, o) => { if (!net) throw new Error('няма'); if (o?.method === 'POST') { posts.push(JSON.parse(o.body).url); return { ok: true, status: 200, json: async () => ({ ok: true }) }; } return { ok: live }; };
  const a = createAnnouncer({ dir: tmp(), where: 'x', fetch: get, say() {}, onDead: () => dead++ }); await a.set(L); assert.deepEqual(posts, [L]);
  net = false; for (let i = 0; i < 6; i++) await a.tick(); assert.equal(dead, 0, 'без интернет');
  net = true; await a.tick(); live = false; await a.tick(); await a.tick(); assert.equal(dead, 0); await a.tick(); assert.equal(dead, 1); assert.equal(posts.at(-1), null);
  live = true; await a.set(L); await a.stop(); assert.equal(posts.at(-1), null, 'спрян');
});

test('невписан сървър показва кода си', async () => {
  for (const r of [{ ok: false, status: 403 }, { ok: true, status: 200, json: async () => { throw new Error('текст'); } }]) { const said = [], a = createAnnouncer({ dir: tmp(), where: 'x', fetch: async () => r, say: (t) => said.push(t) }); await a.set(L); assert.ok(said[0].includes(a.code), said[0]); await a.stop(); }
});

test('услугата приема само своя сървър', { skip: !URL_ }, async () => {
  const me = serverKey(process.env.KEY_DIR), other = serverKey(tmp()), at = async () => (await (await fetch(URL_)).json()).url, post = async (b) => (await fetch(URL_, { method: 'POST', body: JSON.stringify(b) })).status;
  assert.equal(await at(), null); assert.equal(await post(signed(other.key, L)), 403); assert.equal(await at(), null);
  const m = signed(me.key, L); assert.equal(await post(m), 200); assert.equal(await at(), L); assert.equal(await post(m), 409, 'повторено'); assert.equal(await post(signed(me.key, L, Date.now() - 36e5)), 409, 'старо');
  assert.equal(await post({ ...signed(me.key, L), url: 'https://d-e.trycloudflare.com' }), 403, 'сменен линк'); assert.equal(await post(signed(me.key, 'http://evil.com')), 400); assert.equal(await post(signed(me.key, 'https://evil.com/x')), 400); assert.equal(await post(signed(other.key, 'https://igra.example.com')), 403, 'чужд постоянен адрес'); assert.equal(await post(signed(me.key, 'https://igra.example.com')), 200); assert.equal(await at(), 'https://igra.example.com'); assert.equal(await post({}), 400);
  assert.equal(await post(signed(me.key, null)), 200); assert.equal(await at(), null, 'спрян');
});

test('постоянен адрес: чете се от папката, пада и тръгва пак сам, спира докрай', { skip: process.platform === 'win32' }, async () => {
  const d = tmp(), id = '00000000-0000-4000-8000-000000000000', bin = path.join(d, 'cf'), runs = path.join(d, 'runs'); assert.equal(fixedAddress(d), null);
  fs.writeFileSync(path.join(d, 'adres.json'), JSON.stringify({ host: 'igra.example.com', tunnel: id })); assert.equal(fixedAddress(d), null, 'без ключа на тунела'); fs.writeFileSync(path.join(d, 'tunel.json'), '{}');
  const at = fixedAddress(d); assert.equal(at.url, 'https://igra.example.com'); fs.writeFileSync(bin, `#!/bin/sh\necho "$@" >> "${runs}"\n[ "$(wc -l < "${runs}")" = 1 ] && exit 1\nexec sleep 30\n`, { mode: 0o755 });
  const all = []; let t; const url = await new Promise((ok) => { t = openFixed({ bin, port: 5, dir: d, at, wait: 60, check: async () => fs.readFileSync(runs, 'utf8').split('\n').length > 2, onState: (s) => { all.push(s.state); if (s.state === 'ready') ok(s.url); } }); });
  assert.equal(url, at.url); assert.deepEqual(all, ['starting', 'starting', 'ready']); assert.match(fs.readFileSync(runs, 'utf8'), new RegExp(`--config .*--url http://127.0.0.1:5 .*run ${id}`)); t.stop(); fs.rmSync(d, { recursive: true, force: true });
});
