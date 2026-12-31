// Побратими: кой от кого е получил яйце, родът и общият спомен. Само в официалния свят: само там поканата е подписана (pokana.js).
import { QUESTS } from '../../shared/data/index.js';
import { HEX_UID, isInt } from './util.js';
import { tx } from './text.js';
import { pack, unpack } from './pazi.js';

const KEEP_MS = 14 * 864e5, DAY = 864e5, QID = 'q_n_spomen', DREAM = 'ogan', DEEP = 4;
const PLACE = 2, HOME = 1; // за едно денонощие от един адрес: нови побратими; от адреса на самия канещ
export const netOf = (ip) => { const s = String(ip || '').replace(/^::ffff:/, ''); return s.includes(':') ? s.split(':').slice(0, 4).join(':') : s; }; // при IPv6 цялата къща е един /64
/** Записаният род: [{a: дарил, b: получил, at}] с uid на герои. Всеки получава и дава най-много веднъж, без кръгове. */
export function cleanRod(raw, has) {
  const ot = new Map(), na = new Map();
  for (const l of Array.isArray(raw) ? raw : []) { if (!l || !HEX_UID(l.a) || !HEX_UID(l.b) || !has(l.a) || !has(l.b) || ot.has(l.b) || na.has(l.a)) continue; let x = l.a; while (x && x !== l.b) x = ot.get(x)?.a; if (x) continue; const e = { a: l.a, b: l.b, at: isInt(l.at, 0, 1e14) ? l.at : 0 }; ot.set(e.b, e); na.set(e.a, e); }
  return { ot, na };
}

export function installRod(G, saved) {
  const { world, accounts, chars } = G, { ot, na } = cleanRod([...(Array.isArray(saved) ? saved : []), ...unpack(accounts, chars)], (u) => G.byUid.has(u)), from = new Map();
  G.rodOut = () => { pack(accounts, chars, ot); return [...ot.values()]; };
  const charOf = (u) => { const id = G.byUid.get(u); return id === undefined ? null : G.byChar.get(id) || chars.get(id); }, live = (u) => { const p = G.byChar.get(G.byUid.get(u)); return p && !p.linger ? p : null; }, accOf = (c) => accounts.get(chars.get(G.byUid.get(c.uid))?.user);
  const heroes = (acc) => acc.chars.map((id) => G.byChar.get(id) || chars.get(id)).filter(Boolean), gave = (acc) => heroes(acc).some((c) => na.has(c.uid));
  const nameOf = (u) => { const c = charOf(u); return !c || c.rodHide || accOf(c)?.banned ? null : c.name; };
  const past = (p) => p.quests.done.includes('q_n_polet') && !p.quests.active.some((a) => QUESTS[a.id].spine);
  G.rodSelf = (p) => { const acc = G.official && p.zmeyche && accOf(p); if (!acc) return null; const o = ot.get(p.uid), n = na.get(p.uid); return { dar: !gave(acc), ot: o ? nameOf(o.a) : null, otHid: !!o && !nameOf(o.a), na: n ? nameOf(n.b) : null, naHid: !!n && !nameOf(n.b), hide: !!p.rodHide }; };
  const ev = (p, e) => world.send(p, { t: 'ev', list: [e] }), dirtyAround = (u) => { for (const x of [u, ot.get(u)?.a, na.get(u)?.b]) { const p = x && G.byChar.get(G.byUid.get(x)); if (p) world.dirty(p, 'rod'); } };

  // ---------- кой кого е поканил: пази се отделно от срещата, която се изтрива при първото отиване
  const login0 = G.pokanaLogin;
  G.pokanaLogin = (s) => { login0(s); const acc = s.account, k = acc.kani; if (k && world.now - k.at < 5 && !heroes(acc).some((c) => c.zmeyche)) acc.rodBy = { by: k.by, at: acc.rodBy?.by === k.by ? acc.rodBy.at : k.at }; };

  /** Мястото на поканения още има право на нови побратими днес. home: от същия адрес е и канещият. */
  function allowed(ip, home) { const t = world.now, k = netOf(ip); if (from.size > 5000) for (const [a, l] of from) if (t - l.at(-1) > DAY) from.delete(a); const l = (from.get(k) || []).filter((x) => t - x < DAY); if (l.length >= (home ? HOME : PLACE)) return false; from.set(k, [...l, t]); return true; }
  /** Яйцето минава от канещия към поканения. Не стане ли сега, опитва се пак, докато поканата важи. */
  function bond(s) {
    const p = s.player, acc = s.account, r = acc?.rodBy; if (!p || p.bot || !r || s.rodAt > world.now) return; s.rodAt = world.now + 10e3;
    const host = accounts.get(r.by); if (world.now - r.at > KEEP_MS || !host || host === acc || host.created > r.at || host.banned) { delete acc.rodBy; return; }
    if (!p.zmeyche || p.zmeyche.born < r.at || !past(p) || ot.has(p.uid) || heroes(acc).some((c) => ot.has(c.uid))) return;
    if (gave(host)) { delete acc.rodBy; return; } // яйцето вече е при друг приятел
    const on = G.online.get(r.by)?.player, l = heroes(host).filter((c) => c.zmeyche && (c.quests.done.includes('q_n_polet') || c.quests.done.includes('q_n_dar'))), h = l.find((c) => c.uid === on?.uid) || l.sort((a, b) => b.zmeyche.days - a.zmeyche.days)[0]; if (!h) return; // канещият още няма змейче
    for (let x = h.uid, i = 0; x && i < 1e5; x = ot.get(x)?.a, i++) if (x === p.uid) { delete acc.rodBy; return; }
    if (!allowed(s.ip, [...(host.seenFrom || [])].some((a) => netOf(a) === netOf(s.ip)))) { s.rodAt = world.now + 3600e3; return; }
    const e = { a: h.uid, b: p.uid, at: world.now }; ot.set(e.b, e); na.set(e.a, e); delete acc.rodBy; dirtyAround(p.uid); if (on) world.dirty(on, 'rod');
    const n = nameOf(h.uid), q = live(h.uid); ev(p, { k: 'rod', f: 'ot', n }); world.toast(p, n ? tx('Змейчето ти е от яйцето, което {name} пазеше за приятел.', { name: n }) : tx('Змейчето ти е от яйцето, което твой приятел пазеше.'), 'level');
    if (q) { ev(q, { k: 'rod', f: 'na', n: nameOf(p.uid) }); world.toast(q, p.rodHide ? tx('Твоето второ яйце се излюпи при приятел.') : tx('Твоето второ яйце се излюпи при {name}.', { name: p.name }), 'level'); }
    world.system(p, tx('В гнездото вече чака и твое яйце. То е за твой приятел, когато решиш.'));
  }

  // ---------- общият спомен
  const pairOf = (p) => { const n = na.get(p.uid), o = ot.get(p.uid), l = [n && [n.b, 'gore'], o && [o.a, 'dolu']].filter(Boolean); return l; };
  const has = (p) => p.zmeyche?.spomeni.includes(DREAM), quest = (p) => p.quests.active.find((a) => a.id === QID);
  /** С кого може да сънува сега: побратим в играта, на когото или на мен споменът още липсва. */
  const mates = (p) => pairOf(p).map(([u, half]) => ({ q: live(u), half })).filter((m) => m.q?.zmeyche && past(m.q) && !(has(p) && has(m.q)));
  function drop(p) { const a = quest(p); if (!a) return; p.quests.active.splice(p.quests.active.indexOf(a), 1); p.questVer++; world.dirty(p, 'quests'); }
  const stop = (p) => { if (p.spomen) { p.spomen = null; world.dirty(p, 'spomen'); } };
  const calm = (p) => !p.dead && !p.ride && !p.mounted && !p.yz && !p.fly && !p.dungeon && !p.ring && p.combatUntil <= world.now;
  const still = (p) => { const o = p.rodPos, ok = o && Math.hypot(o.x - p.x, o.z - p.z) < 1; p.rodPos = { x: p.x, z: p.z }; return ok; };
  function finish(p, half) {
    stop(p); const z = p.zmeyche, a = quest(p); if (!z.spomeni.includes(DREAM)) { z.spomeni = [...z.spomeni, DREAM]; z.nakiti = [...z.nakiti, DREAM]; world.dirty(p, 'zmeyche'); }
    ev(p, { k: 'spomen', id: DREAM, half, f: 'cyal' }); if (a) G.finishQuest(p, QUESTS[QID], a, []); world.toast(p, tx('Спомен: {name}', { name: ['SPOMENI', DREAM] }), 'level');
  }
  function dream(p, moved) {
    const o = QUESTS[QID].objectives[0], l = mates(p);
    if (!pairOf(p).length) { stop(p); return drop(p); } // побратимът е изтрил героя си
    if (quest(p)) p.rodAsked = true; else if (p.rodAsked && !has(p)) p.rodNo = true; // отказа я: до следващото влизане не го питаме пак
    if (l.length && !has(p) && !quest(p) && !p.rodNo && past(p) && p.quests.active.length < 20 && !p.quests.done.includes(QID)) { p.quests.active.push({ id: QID, progress: [0], ready: false }); p.questVer++; p.rodAsked = true; world.dirty(p, 'quests'); world.toast(p, tx('Нова задача: {quest}', { quest: ['QUESTS', QID] }), 'quest'); }
    const m = !moved.has(p) && calm(p) && past(p) && l.find(({ q }) => !moved.has(q) && calm(q) && (quest(p) || quest(q)) && Math.hypot(p.x - q.x, p.z - q.z) < o.r && Math.abs(p.y - q.y) < 4); if (!m) return stop(p);
    if (!p.spomen || p.spomen.with !== m.q.uid) { p.spomen = { id: DREAM, t: world.now, with: m.q.uid, half: m.half }; world.dirty(p, 'spomen'); ev(p, { k: 'spomen', id: DREAM, half: m.half, f: 'half' }); }
  }
  G.rodTick = () => {
    if (!G.official) return; const l = [...G.online.values()].filter((s) => s.player && !s.player.bot), moved = new Set(); for (const s of l) { bond(s); if (ot.has(s.player.uid) || na.has(s.player.uid)) { if (!still(s.player)) moved.add(s.player); } }
    for (const s of l) if (ot.has(s.player.uid) || na.has(s.player.uid)) dream(s.player, moved); else if (quest(s.player)) { stop(s.player); drop(s.player); }
    const ms = QUESTS[QID].objectives[0].sec * 1000; for (const s of l) { const p = s.player, d = p.spomen, q = d && live(d.with); if (q?.spomen?.with === p.uid && world.now - d.t >= ms && world.now - q.spomen.t >= ms) { const h = q.spomen.half; finish(p, d.half); finish(q, h); } }
  };

  // ---------- родът
  G.on('rod', { state: 'game', dead: true }, (s, m) => {
    const p = s.player; if (m.op === 'hide' || m.op === 'show') { if (!!p.rodHide === (m.op === 'hide')) return; if (world.now < (p.rodHideAt || 0)) return; p.rodHideAt = world.now + 1000; p.rodHide = m.op === 'hide'; return dirtyAround(p.uid); }
    if (m.op !== undefined || world.now < (p.rodAskAt || 0)) return; p.rodAskAt = world.now + 1000;
    const row = (u) => ({ n: u === p.uid ? p.name : nameOf(u), me: u === p.uid }), list = [row(p.uid)]; let a = p.uid, b = p.uid, x; for (let i = 0; i < DEEP && (x = ot.get(a)?.a); i++) list.unshift(row(a = x)); for (let i = 0; i < DEEP && (x = na.get(b)?.b); i++) list.push(row(b = x));
    s.send({ t: 'rod', list, up: ot.has(a), down: na.has(b) });
  });
  /** Изтритият герой изчезва от рода; дарилият му отново има яйце. */
  const drop0 = G.dropHero;
  G.dropHero = (c) => { const o = ot.get(c.uid), n = na.get(c.uid); if (o) { ot.delete(o.b); na.delete(o.a); } if (n) { ot.delete(n.b); na.delete(n.a); } drop0(c); if (o) dirtyAround(o.a); if (n) dirtyAround(n.b); };
  /** Изтрит акаунт: и чакащите покани от негово име си отиват. */
  G.rodForget = (key) => { for (const a of accounts.values()) { if (a.rodBy?.by === key) delete a.rodBy; if (a.kani?.by === key) delete a.kani; if (a.kaniBil) a.kaniBil = a.kaniBil.filter((k) => k !== key); } };
}
