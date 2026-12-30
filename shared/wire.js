// Кратък запис на снимките по мрежата. Движението (къде е и накъде гледа) е почти целият трафик, а като текст е около четири пъти по-дълго.
// Кадър: 1 байт вид, 4 байта дължина на текста, текстът (всичко друго), после движенията: 3 байта номер, 1 байт кои полета следват, x/y/z по 3 байта в сантиметри, yaw 2 байта в стотни. Нищо не се губи.
const KIND = 1, F = [['x', 1, 3], ['y', 2, 3], ['z', 4, 3], ['yaw', 8, 2]], MAX = { 3: 8388607, 2: 32767 }, enc = new TextEncoder(), dec = new TextDecoder();
const fits = (v, n) => typeof v === 'number' && Math.abs(v * 100) <= MAX[n] && Math.round(v * 100) / 100 === v;
/** Дели обновяването на движение и друго. → [номер, движение или null, друго или null] */
function split(u) {
  const id = u.id, n = typeof id === 'string' && id[0] === 'e' ? +id.slice(1) : -1; if (!(n >= 0 && n < 16777216) || 'e' + n !== id) return [-1, null, u];
  let go = null, rest = null; for (const f in u) if (f !== 'id') { const d = f === 'x' || f === 'y' || f === 'z' ? 3 : f === 'yaw' ? 2 : 0; if (d && fits(u[f], d)) (go ||= {})[f] = u[f]; else (rest ||= { id })[f] = u[f]; }
  return [n, go, rest || (go ? null : u)];
}
/** Снимка → байтове, или null, ако няма какво да се скъси. */
export function pack(m) {
  if (m.t !== 'snap' || !m.upd?.length) return null; const move = [], ids = [], rest = []; let size = 0;
  for (const u of m.upd) { const [n, go, more] = split(u); if (more) rest.push(more); if (!go) continue; move.push(go); ids.push(n); size += 4; for (const [f, , d] of F) if (go[f] !== undefined) size += d; }
  if (!move.length) return null; const text = enc.encode(JSON.stringify({ ...m, upd: rest })), b = new Uint8Array(5 + text.length + size), v = new DataView(b.buffer); b[0] = KIND; v.setUint32(1, text.length); b.set(text, 5); let at = 5 + text.length;
  const put = (n, d) => { if (d === 3) { b[at] = n >> 16 & 255; b[at + 1] = n >> 8 & 255; b[at + 2] = n & 255; } else v.setInt16(at, n); at += d; };
  move.forEach((u, i) => { put(ids[i], 3); const mask = at++; let k = 0; for (const [f, bit, d] of F) if (u[f] !== undefined) { k |= bit; put(Math.round(u[f] * 100), d); } b[mask] = k; }); return b;
}
/** Байтове → снимка; счупен кадър хвърля грешка. */
export function unpack(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.length); if (b[0] !== KIND) throw new Error('непознат кадър'); const end = 5 + v.getUint32(1), m = JSON.parse(dec.decode(b.subarray(5, end))); let at = end; const has = new Map(m.upd.map((u) => [u.id, u])); // другото за същия герой идва в текста: събира се в едно
  while (at < b.length) { const id = 'e' + (b[at] << 16 | b[at + 1] << 8 | b[at + 2]), was = has.get(id), u = was || { id }, k = b[at + 3]; at += 4; for (const [f, bit, d] of F) if (k & bit) { u[f] = (d === 3 ? (v.getInt16(at) << 8 | b[at + 2]) : v.getInt16(at)) / 100; at += d; } if (!was) m.upd.push(u); }
  return m;
}
