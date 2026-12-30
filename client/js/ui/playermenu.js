// Меню върху друг играч: от света (bus 'playerMenu') и от портретите в дружината.
import { CLASSES } from '../../shared/data/index.js';
import { PARTY_MAX } from '../../shared/constants.js';
import { h, ico } from './dom.js';
import { pick } from './names.js';
import { tellApp } from './appupdate.js';
import { T } from '../i18n/index.js';
import { isMuted, mute } from './muted.js';

export function createPlayerMenu(ctx, root) {
  const { state, bus, net } = ctx, el = h('div', { class: 'pmenu', role: 'menu', hidden: true, onkeydown: key }); root.append(el); let back = null;
  // Приятели в лаунчера: приложението дава код за един човек, а сървърът го предава на другия играч ('appfriends' от desktop/main.js)
  let pals = false, asking = null;
  addEventListener('appfriends', (e) => { const d = e.detail || {}; pals = !!d.on; if (d.code && asking) { net.send({ t: 'friend', id: asking, code: d.code }); asking = null; } if (d.say) ctx.toast(d.say, 'info'); });
  bus.on('msg:friendAsk', (m) => { if (pals) ctx.ask(m.from, T(' иска да сте приятели.'), () => tellApp('friend=' + m.code)); else ctx.toast(T('{name} иска да сте приятели. Това става само в приложението, не в браузъра.', { name: m.from }), 'info'); });
  const items = () => [...el.querySelectorAll('button:not(:disabled)')];
  function key(e) { const l = items(), i = l.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]?.focus(); } else if (e.key === 'Escape') { e.stopPropagation(); hide(); } }
  function hide() { if (el.hidden) return false; el.hidden = true; if (el.contains(document.activeElement)) back?.focus?.(); return true; }
  function show({ id, x, y, name: said }) {
    const P = state.party || [], m = P.find((q) => q.id === id), e = state.ents.get(id), name = m?.name ?? e?.name ?? said; if (!name || id === state.me?.id) return;
    const lead = P.find((q) => q.id === state.me.id)?.leader, pos = e || m, d = pos?.x != null ? Math.hypot(pos.x - state.pos.x, pos.z - state.pos.z) : 1e9, off = m?.online === false;
    const duel = state.duel?.with.id === id, busy = off || !e ? T('не е тук') : d > 20 ? T('ела до 20 м') : state.me.combat || state.duel ? T('не и в бой') : '', far = off || !e ? T('не е тук') : '';
    const why = !m ? T('само в дружина') : off ? T('не е тук') : state.me.combat ? T('не и в бой') : d > 10 ? T('ела до 10 м') : '';
    const it = (ic, t, fn, no) => h('button', { type: 'button', role: 'menuitem', disabled: !!no, onclick: () => { hide(); fn(); } }, ico(ic), h('span', null, t), no ? h('small', null, no) : null);
    const noInv = m ? T('вече е с теб') : !e ? T('не е тук') : P.length && !lead ? T('само водачът') : P.length >= PARTY_MAX ? T('дружината е пълна') : '', noSee = off || !e && !m ? T('не е тук') : !m && d > 60 ? T('ела до 60 м') : '';
    const c = pick(CLASSES, m?.classId ?? e?.classId), lvl = m?.level ?? e?.level;
    el.textContent = ''; el.append(...[h('header', null, h('b', null, name), h('small', null, [c?.name, lvl ? T('ниво {level}', { level: lvl }) : ''].filter(Boolean).join(' · '))),
      it('people', T('Покани в дружина'), () => net.send({ t: 'party', op: 'invite', name }), noInv),
      duel ? it('swords', T('Предай се'), () => net.send({ t: 'duel', op: 'stop' })) : it('swords', T('Дуел'), () => net.send({ t: 'duel', op: 'ask', id }), busy),
      state.follow === id ? it('person', T('Спри да следваш'), () => ctx.actions.follow(null)) : it('person', T('Следвай'), () => ctx.actions.follow(id), far),
      it('trade', T('Търгувай'), () => net.send({ t: 'trade', op: 'ask', id }), why),
      it('eye', T('Огледай'), () => net.send({ t: 'inspect', id }), noSee),
      it('talk', T('Прошепни'), () => { ctx.closeAll(); ctx.whisper(name); }, off ? T('не е тук') : ''),
      pals ? it('people', T('Добави приятел'), () => { asking = id; tellApp('friend=ask'); }, far) : '',
      m && lead ? it('exit', T('Изгони'), () => ctx.confirm(T('Да изгониш {name} от дружината?', { name }), () => net.send({ t: 'party', op: 'kick', name }), T('Изгони'))) : '',
      it('mute', isMuted(name) ? T('Чувай го пак') : T('Заглуши'), () => { const on = mute(name); ctx.toast(on ? T('Вече няма да виждаш какво пише {name}.', { name }) : T('Пак виждаш какво пише {name}.', { name }), 'info'); }),
      it('scroll', T('Докладвай играча'), () => ctx.reportPlayer(name)),
      state.admin && e ? [it('mute', T('Спри или пусни чата му'), () => net.send({ t: 'admin', op: 'quiet', id })), it('scroll', T('Смени обидното име'), () => ctx.confirm(T('{name} ще получи случайно име.', { name }), () => net.send({ t: 'admin', op: 'rename', id }), T('Смени'))), it('exit', T('Спри акаунта'), () => ctx.confirm(T('{name} няма да може да влиза повече. Връща се с команда в чата: /върни и името на акаунта.', { name }), () => net.send({ t: 'admin', op: 'ban', id }), T('Спри')))] : []].flat().filter(Boolean));
    el.hidden = false; const w = el.offsetWidth, hh = el.offsetHeight; el.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + 'px'; el.style.top = Math.max(6, Math.min(innerHeight - hh - 6, y)) + 'px'; ctx.tips.hide(); ctx.sfx('click');
  }
  addEventListener('pointerdown', (e) => { if (!el.hidden && !el.contains(e.target)) hide(); }, true); addEventListener('blur', hide);
  bus.on('playerMenu', show); bus.on('phase', hide);
  /** Десен бутон (или бутонът ⋮ при тъч) върху портрет; left: и ляв клик, освен върху бутон в него. */
  const attach = (n, id, left) => {
    const at = (e) => { back = null; const i = typeof id === 'function' ? id() : id; if (i != null) show({ id: i, x: e.clientX + 2, y: e.clientY + 2 }); };
    n.addEventListener('contextmenu', (e) => { e.preventDefault(); at(e); }); if (left) n.addEventListener('click', (e) => { if (!e.target.closest('button')) at(e); }); return n;
  };
  return { show, hide, attach, el };
}
