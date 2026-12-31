// Чат, емоции, групи, PvP.
import { PARTY_MAX } from './refs.js';
import { bucket, within } from './util.js';
import { tx } from './text.js';

const EMOTES = new Set(['wave', 'dance', 'cheer', 'bow', 'sit']);
const SAY_RANGE = 40, INVITE_MS = 60e3;

export function installSocial(G) {
  const { world } = G;
  const parties = new Map(); // id → {id, leader:charId, members:[charId], cache:Map(charId→последно известно)}
  let nextParty = 1;
  G.parties = parties;
  const byChar = (id) => G.byChar.get(id) || null;
  const byName = (n) => { const id = typeof n === 'string' ? G.names.get(n.trim().toLowerCase()) : null; return id ? byChar(id) : null; };
  const partyOf = (p) => parties.get(p.party) || null;

  world.sameParty = (a, b) => !!a && !!b && (a === b || (!!a.party && a.party === b.party));
  G.inPartyWith = (p, charId) => p.charId === charId || !!partyOf(p)?.members.includes(charId);

  const info = (pt, id) => {
    const p = byChar(id);
    if (p) pt.cache.set(id, { id: p.id, charId: id, name: p.name, classId: p.classId, level: p.level, hp: Math.ceil(p.hp), maxHp: p.maxHp, res: Math.round(p.res), maxRes: p.maxRes, x: Math.round(p.x), z: Math.round(p.z), dead: p.dead, dungeon: p.dungeon?.id || null });
    return { ...pt.cache.get(id), online: !!p, leader: pt.leader === id };
  };
  const pushParty = (pt) => {
    const msg = { t: 'party', members: pt.members.map((id) => info(pt, id)) }, sig = JSON.stringify(msg);
    if (sig === pt.sig) return; pt.sig = sig;
    for (const id of pt.members) { const p = byChar(id); if (p) world.send(p, msg); }
  };
  const system = (pt, text) => { for (const id of pt.members) { const p = byChar(id); if (p) world.system(p, text); } };
  function removeMember(pt, id) {
    pt.members = pt.members.filter((x) => x !== id); pt.cache.delete(id);
    const p = byChar(id); if (p) { p.party = null; world.send(p, { t: 'party', members: null }); }
    if (pt.members.length < 2 || !pt.members.some(byChar)) {
      for (const x of pt.members) { const q = byChar(x); if (q) { q.party = null; world.send(q, { t: 'party', members: null }); world.system(q, tx('Дружината се разпусна.')); } }
      parties.delete(pt.id); return;
    }
    if (pt.leader === id) pt.leader = pt.members.find(byChar);
    pushParty(pt);
  }
  /** Изтрит герой: и дружината му го забравя. */
  /** p влиза в дружината на q; няма ли, прави се нова. → false, ако е пълна или p вече е в друга */
  /** Може ли p да влезе при q: ok, same (вече са заедно), own (в друга дружина е), full. */
  G.partyCan = (q, p) => { const g = partyOf(q); return p.party ? (g && p.party === g.id ? 'same' : 'own') : g && g.members.length >= PARTY_MAX ? 'full' : 'ok'; };
  G.partyJoin = (q, p) => {
    let g = partyOf(q); if (p.party || g && g.members.length >= PARTY_MAX) return false;
    if (!g) { g = { id: nextParty++, leader: q.charId, members: [q.charId], cache: new Map() }; parties.set(g.id, g); q.party = g.id; }
    g.members.push(p.charId); p.party = g.id; system(g, tx('{name} се присъедини към дружината.', { name: p.name })); pushParty(g); return true;
  };
  G.partyForget = (id) => { for (const pt of [...parties.values()]) if (pt.members.includes(id)) removeMember(pt, id); };
  G.partyTick = () => { for (const pt of parties.values()) pushParty(pt); };
  G.partyEnter = (p) => { p.party = null; for (const pt of parties.values()) if (pt.members.includes(p.charId)) { p.party = pt.id; pt.sig = null; } };
  G.partyLeaveWorld = (p) => { // вика се, след като героят вече не е в света
    const pt = partyOf(p); if (!pt) return;
    if (!pt.members.some(byChar)) { parties.delete(pt.id); return; }
    if (pt.leader === p.charId) pt.leader = pt.members.find(byChar);
    pt.sig = null; pushParty(pt);
  };

  /** Покана за приятел в лаунчера: само предаваме кода на другия. Самият списък не е на сървъра на играта. */
  G.on('friend', { state: 'game', dead: true }, (s, m) => {
    const p = s.player, q = world.players.get(m.id); if (!q || q === p || typeof m.code !== 'string' || !/^[a-z2-7]{20}$/.test(m.code)) return;
    if (p.friendAt > world.now) return s.error(tx('Изчакай малко, преди да поканиш пак.')); p.friendAt = world.now + 5000;
    world.send(q, { t: 'friendAsk', from: p.name, code: m.code }); world.system(p, tx('Покани {name} за приятел.', { name: q.name }));
  });

  G.on('party', { state: 'game', dead: true }, (s, m) => {
    const p = s.player, pt = partyOf(p);
    if (m.op === 'invite') {
      const q = byName(m.name);
      if (!q) return s.error(tx('Няма такъв герой в играта.'));
      if (q === p) return s.error(tx('Не можеш да поканиш себе си.'));
      if (q.party) return s.error(tx('{name} вече е в дружина.', { name: q.name }));
      if (pt && pt.leader !== p.charId) return s.error(tx('Само водачът кани.'));
      if (pt && pt.members.length >= PARTY_MAX) return s.error(tx('Дружината е пълна.'));
      if (q.invite && q.invite.from !== p.charId && q.invite.until > world.now) return s.error(tx('{name} вече обмисля друга покана.', { name: q.name }));
      q.invite = { from: p.charId, until: world.now + INVITE_MS };
      world.send(q, { t: 'partyInvite', from: p.name });
      world.system(p, tx('Покани {name} в дружината.', { name: q.name }));
    } else if (m.op === 'accept' || m.op === 'decline') {
      const inv = p.invite; p.invite = null;
      if (!inv || inv.until < world.now) return s.error(tx('Поканата е изтекла.'));
      const q = byChar(inv.from);
      if (!q) return s.error(tx('Този, който те покани, вече не е в играта.'));
      if (m.op === 'decline') return world.system(q, tx('{name} отказа поканата.', { name: p.name }));
      if (p.party) return s.error(tx('Вече си в дружина.'));
      const g = partyOf(q);
      if (g && g.leader !== q.charId) return s.error(tx('Поканата вече не важи.'));
      if (g && g.members.length >= PARTY_MAX) return s.error(tx('Дружината е пълна.'));
      G.partyJoin(q, p);
    } else if (m.op === 'leave') {
      if (!pt) return s.error(tx('Не си в дружина.'));
      system(pt, tx('{name} напусна дружината.', { name: p.name })); removeMember(pt, p.charId);
    } else if (m.op === 'kick') {
      if (!pt || pt.leader !== p.charId) return s.error(tx('Само водачът може да гони.'));
      const id = typeof m.name === 'string' ? G.names.get(m.name.trim().toLowerCase()) : null;
      if (!id || id === p.charId || !pt.members.includes(id)) return s.error(tx('Няма такъв член.'));
      system(pt, tx('{name} беше изгонен от дружината.', { name: G.chars.get(id)?.name || '?' })); removeMember(pt, id);
    }
  });

  G.on('chat', { state: 'game', dead: true }, (s, m) => {
    const p = s.player;
    if (typeof m.text !== 'string') return;
    // eslint-disable-next-line no-control-regex
    const text = m.text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').trim().slice(0, 240);
    if (!text) return;
    if (s.account?.quiet && m.ch !== 'party') return s.error(tx('Чатът ти е спрян заради нарушени правила. Можеш да пишеш само на дружината си.'), 'quiet');
    if (!(s.chatB ||= bucket(0.8, 6))(world.now)) return s.error(tx('Говориш твърде бързо.'), 'rate');
    const msg = { t: 'chat', ch: m.ch, from: p.name, text, id: p.id };
    if (m.ch === 'say') { for (const q of world.nearby(p.x, p.z, SAY_RANGE, (e) => e.kind === 'player')) world.send(q, msg); }
    else if (m.ch === 'world') { for (const q of world.players.values()) world.send(q, msg); }
    else if (m.ch === 'party') {
      const pt = partyOf(p); if (!pt) return s.error(tx('Не си в дружина.'));
      for (const id of pt.members) { const q = byChar(id); if (q) world.send(q, msg); }
    } else if (m.ch === 'whisper') {
      const q = byName(m.to); if (!q) return s.error(tx('Няма такъв герой в играта.'));
      msg.to = q.name; world.send(q, msg); if (q !== p) world.send(p, msg);
    }
  });
  G.on('emote', { state: 'game' }, (s, m) => {
    if (!EMOTES.has(m.id) || !(s.emoteB ||= bucket(1, 3))(world.now)) return;
    if (m.id === 'dance' ? !G.horoStart(s.player) : (G.horoStop(s.player), false)) return s.error(tx('Сега не е време за хоро.'));
    world.emit({ k: 'emote', id: s.player.id, emote: m.id }, s.player.x, s.player.z);
  });
  /** Огледай друг играч: какво носи и какво може. До 60 м или от дружината. */
  G.on('inspect', { state: 'game', dead: true }, (s, m) => {
    const p = s.player, q = typeof m.id === 'string' ? world.players.get(m.id) : null;
    if (!q || !within(p, q, 60) && !world.sameParty(p, q)) return s.error(tx('Твърде далеч си.'));
    if (!(s.lookB ||= bucket(2, 6))(world.now)) return;
    const st = q.stats || {}, pick = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v).map(([k, v]) => [k, { item: v.item }]));
    world.send(p, { t: 'inspect', id: q.id, name: q.name, race: q.race, classId: q.classId, level: q.level, look: q.look, equipment: pick(q.equipment), maxHp: q.maxHp, maxRes: q.maxRes,
      stats: Object.fromEntries(['power', 'armor', 'crit', 'block', 'parry', 'speed'].filter((k) => Number.isFinite(st[k])).map((k) => [k, st[k]])) });
  });
  G.on('pvp', { state: 'game' }, (s, m) => {
    const p = s.player, on = m.on === true;
    if (on === p.pvp) return;
    if (p.combatUntil > world.now) return s.error(tx('Не може по време на бой.'));
    p.pvp = on; world.dirty(p, 'pvp');
    world.toast(p, on ? tx('Вече можеш да се биеш с други играчи.') : tx('Вече си в мир с другите играчи.'), 'info');
  });
}
