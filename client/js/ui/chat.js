import { ITEMS } from '../../shared/data/index.js';
import { h, ico, setClass } from './dom.js';
import { nameEl } from './gear.js';
import { itemCard } from './tips.js';
import { T, trMsg } from '../i18n/index.js';
import { isMuted } from './muted.js';
const CH = { say: [T('Наблизо'), '#f3ead2'], world: [T('Свят'), '#ffcf8a'], party: [T('Дружина'), '#8fc6ff'], whisper: [T('Тайно'), '#f09cf0'], system: ['', '#e8d068'], loot: ['', '#9ade6a'], combat: ['', '#d9897a'] };
const UNBAN = /^\/(?:върни|unban)\s+(\S+)$/i; // админ: пуска отново спрян акаунт
const EMO = { хоро: 'dance', махай: 'wave', поклон: 'bow', викни: 'cheer', седни: 'sit', dance: 'dance', wave: 'wave', bow: 'bow', cheer: 'cheer', sit: 'sit' };
/** Предмет в чата се пише като [Име]. Познато име става цветно и с Ctrl + клик отваря прегледа; останалото си е текст. */
let byName = null;
const idOf = (name) => (byName ||= new Map(Object.values(ITEMS).map((i) => [i.name.toLowerCase(), i.id]))).get(name.toLowerCase());
export function createChat(ctx) {
  const { state, bus, net, actions } = ctx; let ch = 'say', to = '', lastTo = '', open = false; const hist = []; let hi = 0;
  const log = h('div', { class: 'log', role: 'log', 'aria-live': 'off' }), chBtn = h('button', { class: 'chbtn', type: 'button', onclick: () => { const o = ['say', 'world', 'party']; set(o[(o.indexOf(ch) + 1) % o.length]); input.focus(); } });
  const input = h('input', { class: 'inp', maxLength: 240, placeholder: T('Напиши нещо…'), 'aria-label': T('Чат'), autocomplete: 'off', onkeydown: key, oninput: parse, onfocus: () => setOpen(true), onblur: () => setTimeout(() => { if (document.activeElement !== input && !input.value) setOpen(false); }, 150) });
  const el = h('div', { class: 'chat hud-solid' }, log, h('div', { class: 'chatin' }, chBtn, input, h('button', { class: 'ib', 'aria-label': T('Изпрати'), onclick: () => send() }, ico('check'))));
  function setOpen(v) { open = v; setClass(el, 'open', v); if (v) log.scrollTop = 1e6; }
  function set(c, w) { ch = c; to = w || ''; chBtn.textContent = c === 'whisper' ? T('До ') + to : CH[c][0]; chBtn.style.color = CH[c][1]; }
  function parse() { const m = /^\/(\S+)\s/.exec(input.value); if (!m) return; const k = m[1].toLowerCase(), c = { н: 'say', с: 'world', д: 'party', s: 'say', w: 'world', p: 'party' }[k]; if (c) { set(c); input.value = input.value.slice(m[0].length); } else if (['ш', 'о', 't', 'r'].includes(k)) { const w = k === 'о' || k === 'r' ? lastTo && [0, lastTo] : /^\/[шt]\s+(\S+)\s/i.exec(input.value); if (w) { set('whisper', w[1]); input.value = ''; } } }
  const unban = (name) => net.send({ t: 'admin', op: 'unban', name });
  function send() {
    const t = input.value.trim(); if (t) { hist.push(t); hi = hist.length; const e = /^\/(\S+)$/.exec(t), un = state.admin && UNBAN.exec(t); if (un) unban(un[1]); else if (e) { const id = EMO[e[1].toLowerCase()]; if (state.admin && /^(fly|лети|летене)$/i.test(e[1])) net.send({ t: 'admin', op: 'fly', on: !state.me?.fly }); else if (id) { if (actions.emote) actions.emote(id); else net.send({ t: 'emote', id }); } else add({ ch: 'system', text: T('Няма такава команда.') }); } else net.send(ch === 'whisper' ? { t: 'chat', ch, text: t, to } : { t: 'chat', ch, text: t }); }
    input.value = ''; input.blur(); setOpen(false);
  }
  function key(e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); send(); } else if (e.key === 'Escape') { input.value = ''; input.blur(); setOpen(false); } else if (e.key === 'ArrowUp' && hi > 0) { input.value = hist[--hi]; e.preventDefault(); } else if (e.key === 'ArrowDown') { input.value = hist[++hi] || ''; hi = Math.min(hi, hist.length); } }
  function whisper(n) { set('whisper', n); input.focus(); }
  const link = (id) => { const n = h('button', { class: 'lnk', type: 'button' }, '[', nameEl(id), ']'); n._item = id; n._ownTap = true; n.addEventListener('click', () => ctx.tips.show(n, itemCard(id, { me: state.me }), true)); return ctx.tips.attach(n, () => itemCard(id, { me: state.me })); };
  const rich = (s) => s.split(/(\[[^[\]]{2,60}\])/).map((p) => { const id = p[0] === '[' && idOf(p.slice(1, -1)); return id ? link(id) : p; });
  function item(id) { const d = ITEMS[id]; if (!d) return; setOpen(true); if (ch === 'system') set('say'); const t = `[${d.name}] `; if (input.value.length + t.length <= 240) input.value += (input.value && !input.value.endsWith(' ') ? ' ' : '') + t; input.focus(); }
  const heard = []; // последните редове на другите: влизат в доклада за играч
  function add(m) {
    if (m.from && m.from !== state.me?.name) { if (isMuted(m.from)) return; heard.push([m.from, String(m.text ?? '')]); if (heard.length > 200) heard.shift(); }
    const c = CH[m.ch] || CH.say, self = m.from && m.from === state.me?.name, stick = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    if (m.ch === 'whisper' && !self && m.from) lastTo = m.from;
    const row = h('p', { style: { color: c[1] } }, c[0] ? h('span', { class: 'ch' }, m.ch === 'whisper' ? (self ? T('До {to}: ', { to: m.to || to }) : T('Тайно от ')) : m.ch === 'say' ? '' : `[${c[0]}] `) : null, m.from && !(m.ch === 'whisper' && self) ? h('button', { class: 'who', onclick: (e) => { if (!self) { const r = e.currentTarget.getBoundingClientRect(); bus.emit('playerMenu', { id: m.id, name: m.from, x: r.right + 4, y: r.top }); } } }, m.from) : null, m.from && !(m.ch === 'whisper' && self) ? ': ' : '', m.items ? [T('Получаваш: '), m.items.map((s, i) => [i ? ', ' : '', link(s.item), s.qty > 1 ? ` ×${s.qty}` : ''])] : m.from ? rich(String(m.text ?? '')) : m.t !== 'chat' ? String(m.text ?? '') : trMsg(m, 'text'));
    log.append(row); while (log.childElementCount > 120) log.firstElementChild.remove(); if (stick) log.scrollTop = 1e6; setClass(row, 'new', true); setTimeout(() => row.classList.remove('new'), 9000);
  }
  new ResizeObserver(() => { if (!open) log.scrollTop = 1e6; }).observe(log); // скъси ли се, последният ред остава видим
  bus.on('msg:chat', add); set('say');
  return { el, add, whisper, item, focus() { setOpen(true); input.focus(); }, said: (name) => heard.filter(([n]) => n === name).slice(-8).map(([, t]) => t), clear() { log.textContent = ''; }, get open() { return open; } };
}
