import { h, ico, setClass } from './dom.js';
import { T, trMsg } from '../i18n/index.js';
const CH = { say: [T('Наблизо'), '#f3ead2'], world: [T('Свят'), '#ffcf8a'], party: [T('Дружина'), '#8fc6ff'], whisper: [T('Тайно'), '#f09cf0'], system: ['', '#e8d068'], loot: ['', '#9ade6a'], combat: ['', '#d9897a'] };
const EMO = { хоро: 'dance', махай: 'wave', поклон: 'bow', викни: 'cheer', седни: 'sit', dance: 'dance', wave: 'wave', bow: 'bow', cheer: 'cheer', sit: 'sit' };
export function createChat(ctx) {
  const { state, bus, net, actions } = ctx; let ch = 'say', to = '', lastTo = '', open = false; const hist = []; let hi = 0;
  const log = h('div', { class: 'log', role: 'log', 'aria-live': 'off' }), chBtn = h('button', { class: 'chbtn', type: 'button', onclick: () => { const o = ['say', 'world', 'party']; set(o[(o.indexOf(ch) + 1) % o.length]); input.focus(); } });
  const input = h('input', { class: 'inp', maxLength: 240, placeholder: T('Напиши нещо…'), 'aria-label': T('Чат'), autocomplete: 'off', onkeydown: key, oninput: parse, onfocus: () => setOpen(true), onblur: () => setTimeout(() => { if (document.activeElement !== input && !input.value) setOpen(false); }, 150) });
  const el = h('div', { class: 'chat hud-solid' }, log, h('div', { class: 'chatin' }, chBtn, input, h('button', { class: 'ib', 'aria-label': T('Изпрати'), onclick: () => send() }, ico('check'))));
  function setOpen(v) { open = v; setClass(el, 'open', v); if (v) log.scrollTop = 1e6; }
  function set(c, w) { ch = c; to = w || ''; chBtn.textContent = c === 'whisper' ? T('До ') + to : CH[c][0]; chBtn.style.color = CH[c][1]; }
  function parse() { const m = /^\/(\S+)\s/.exec(input.value); if (!m) return; const k = m[1].toLowerCase(), c = { н: 'say', с: 'world', д: 'party', s: 'say', w: 'world', p: 'party' }[k]; if (c) { set(c); input.value = input.value.slice(m[0].length); } else if (['ш', 'о', 't', 'r'].includes(k)) { const w = k === 'о' || k === 'r' ? lastTo && [0, lastTo] : /^\/[шt]\s+(\S+)\s/i.exec(input.value); if (w) { set('whisper', w[1]); input.value = ''; } } }
  function send() {
    const t = input.value.trim(); if (t) { hist.push(t); hi = hist.length; const e = /^\/(\S+)$/.exec(t); if (e) { const id = EMO[e[1].toLowerCase()]; if (id) { if (actions.emote) actions.emote(id); else net.send({ t: 'emote', id }); } else add({ ch: 'system', text: T('Няма такава команда.') }); } else net.send(ch === 'whisper' ? { t: 'chat', ch, text: t, to } : { t: 'chat', ch, text: t }); }
    input.value = ''; input.blur(); setOpen(false);
  }
  function key(e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); send(); } else if (e.key === 'Escape') { input.value = ''; input.blur(); setOpen(false); } else if (e.key === 'ArrowUp' && hi > 0) { input.value = hist[--hi]; e.preventDefault(); } else if (e.key === 'ArrowDown') { input.value = hist[++hi] || ''; hi = Math.min(hi, hist.length); } }
  function whisper(n) { set('whisper', n); input.focus(); }
  function add(m) {
    const c = CH[m.ch] || CH.say, self = m.from && m.from === state.me?.name, stick = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    if (m.ch === 'whisper' && !self && m.from) lastTo = m.from;
    const row = h('p', { style: { color: c[1] } }, c[0] ? h('span', { class: 'ch' }, m.ch === 'whisper' ? (self ? T('До {to}: ', { to: m.to || to }) : T('Тайно от ')) : m.ch === 'say' ? '' : `[${c[0]}] `) : null, m.from && !(m.ch === 'whisper' && self) ? h('button', { class: 'who', onclick: () => { if (!self) whisper(m.from); } }, m.from) : null, m.from && !(m.ch === 'whisper' && self) ? ': ' : '', m.from || m.t !== 'chat' ? String(m.text ?? '') : trMsg(m, 'text'));
    log.append(row); while (log.childElementCount > 120) log.firstElementChild.remove(); if (stick) log.scrollTop = 1e6; setClass(row, 'new', true); setTimeout(() => row.classList.remove('new'), 9000);
  }
  bus.on('msg:chat', add); set('say');
  return { el, add, whisper, focus() { setOpen(true); input.focus(); }, clear() { log.textContent = ''; }, get open() { return open; } };
}
