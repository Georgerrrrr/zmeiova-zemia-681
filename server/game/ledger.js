// Дневник на златото и редките вещи. Гледа се разликата преди и след всяко съобщение, а не всяко място в кода: нов начин за печелене влиза тук сам.
// Ред: {at, uid, account, hero, name, why, gold, sum, items, with: uid на другия}. Сигнал: когато нещо не излиза (размяна, която прави злато) или някой печели необичайно бързо.
import { ITEMS } from '../../shared/data/items.js';

export const RARE = 3, HOUR = 3600e3, GOLD_HOUR = 6000, RARE_HOUR = 25; // най-скъпата вещ струва 644, а всички награди от поръки заедно са 5369: повече за час не идва от обикновена игра
const FREE = new Set(['admin', 'create']), rare = (id) => (ITEMS[id]?.quality || 0) >= RARE;

export function createLedger({ now, write, alarm = () => {} }) {
  const touched = new Set();
  const count = (p) => { const m = {}; const add = (s) => { if (s?.item && rare(s.item)) m[s.item] = (m[s.item] || 0) + (s.qty || 1); }; for (const s of p.inventory) add(s); for (const k in p.equipment) add(p.equipment[k]); if (Array.isArray(p.bags)) for (const s of p.bags) add(typeof s === 'string' ? { item: s } : s); return m; };
  const state = (p) => ({ gold: p.gold, items: count(p) });
  function row(p, why) {
    const was = p._led, is = state(p); p._led = is; const items = {}; let n = 0;
    for (const k of new Set([...Object.keys(was.items), ...Object.keys(is.items)])) { const d = (is.items[k] || 0) - (was.items[k] || 0); if (d) { items[k] = d; n++; } }
    const gold = is.gold - was.gold; return gold || n ? { at: now(), uid: p.uid || p.charId, account: p.user || p.session?.account?.key || null, hero: p.charId, name: p.name, why, gold, sum: is.gold, items } : null;
  }
  function watch(p, r) {
    if (!Number.isFinite(p.gold) || p.gold < 0) alarm({ ...r, what: 'злато извън смисъла' });
    if (FREE.has(r.why)) return; const w = (p._ledHour ||= { from: r.at, gold: 0, rare: 0, told: false }); if (r.at - w.from > HOUR) Object.assign(w, { from: r.at, gold: 0, rare: 0, told: false });
    if (r.why !== 'trade' && r.gold > 0) w.gold += r.gold; if (r.why !== 'trade') for (const k in r.items) if (r.items[k] > 0) w.rare += r.items[k];
    if (!w.told && (w.gold > GOLD_HOUR || w.rare > RARE_HOUR)) { w.told = true; alarm({ ...r, what: `за час ${w.gold} злато и ${w.rare} редки вещи` }); }
  }
  return {
    enter(p) { p._led = state(p); }, touch(p) { if (p._led && !p.bot) touched.add(p); },
    /** След всяко съобщение и всеки такт. */
    settle(why) {
      if (!touched.size) return; const rows = []; for (const p of touched) { const r = row(p, why); if (r) rows.push([p, r]); } touched.clear(); if (!rows.length) return;
      if (why === 'trade') { let gold = 0; const sum = {}; for (const [, r] of rows) { gold += r.gold; for (const k in r.items) sum[k] = (sum[k] || 0) + r.items[k]; } if (rows.length === 2) { rows[0][1].with = rows[1][1].uid; rows[1][1].with = rows[0][1].uid; } if (gold || Object.values(sum).some(Boolean)) for (const [, r] of rows) alarm({ ...r, what: 'размяната не излиза' }); }
      for (const [p, r] of rows) { watch(p, r); write(r); }
    },
  };
}
