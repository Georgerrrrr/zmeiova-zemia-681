// Втората страница на „Моето змейче“: яйцето за приятел, змейският род и картичката. Само официален свят (docs/CONTRACT.md §30, Побратими).
// Никакви броячи и подканяне: яйцето чака спокойно. Имената са от играчи и влизат само като текст.
import { h, fill, btn, svgEl } from './dom.js';
import { litse } from './zmeyche.js';
import { cardInvite, copyInvite, invite, onInvite, retryInvite } from '../core/invite.js';
import { NRAVI } from '../../shared/data/index.js';
import { T } from '../i18n/index.js';

const scales = () => { let s = ''; for (let r = 0; r < 9; r++) for (let i = 0; i < 9; i++) { const x = 4 + i * 24 + (r % 2 ? 12 : 0), y = 26 + r * 23; s += `<path d="M${x - 12} ${y}Q${x} ${y + 26} ${x + 12} ${y}" fill="#ffd9a0" fill-opacity=".055" stroke="#ffdca8" stroke-opacity=".22" stroke-width="1.4"/>`; } return s; };
/** Спящото яйце: люспеста черупка, топлина отдолу и сянката на едно свито змейче. */
const egg = () => svgEl(`<svg class="egg" viewBox="0 0 200 250" aria-hidden="true"><defs><radialGradient id="eggA" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#e08a55"/><stop offset=".5" stop-color="#a8452a"/><stop offset="1" stop-color="#4c1a14"/></radialGradient><radialGradient id="eggB" cx=".5" cy=".62" r=".42"><stop offset="0" stop-color="#ffc56a" stop-opacity=".95"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/></radialGradient><clipPath id="eggC"><path d="M100 12C148 12 182 88 182 146C182 200 146 236 100 236C54 236 18 200 18 146C18 88 52 12 100 12Z"/></clipPath></defs>
  <g clip-path="url(#eggC)"><path d="M0 0H200V250H0Z" fill="url(#eggA)"/><path class="eggl" d="M0 0H200V250H0Z" fill="url(#eggB)"/><path class="eggz" d="M66 178C52 150 70 118 100 118C132 118 148 146 138 170C130 192 98 196 90 178C85 164 100 154 110 162C104 160 98 168 103 174C112 184 128 172 124 154C119 136 92 134 84 154C79 168 84 182 92 190C80 192 71 188 66 178ZM80 126L74 106L92 119Z" fill="#5a1d14" fill-opacity=".5"/>${scales()}</g><path d="M62 60C70 42 82 32 94 28" fill="none" stroke="#fff3dc" stroke-opacity=".5" stroke-width="6" stroke-linecap="round"/></svg>`);
const SCALE = 'M-16-15Q0-21 16-15C19 2 12 15 0 23C-12 15-19 2-16-15Z';

export function createRod(ctx, shot) {
  const { state, net, bus } = ctx; let list = null, sig = '', askT = 0;
  const left = h('div', { class: 'rdegg' }), line = h('div', { class: 'rdline' }), eye = h('input', { type: 'checkbox', class: 'sw2', onchange: () => net.send({ t: 'rod', op: eye.checked ? 'hide' : 'show' }) });
  const hide = h('label', { class: 'rdhide' }, h('span', null, T('Не ме показвай'), h('small', null, T('Другите в рода няма да виждат името ти.'))), eye), text = h('p', { class: 'dim' });
  const el = h('div', { class: 'rdbody scroll', hidden: true }, left, h('div', { class: 'rdside' }, h('h4', null, T('Змейският род')), text, line, hide));
  const ask = () => { clearTimeout(askT); askT = setTimeout(() => net.send({ t: 'rod' }), 250); }; // сървърът отговаря най-много веднъж в секунда
  bus.on('msg:rod', (m) => { list = m; clearTimeout(askT); if (!el.hidden) lineR(); });
  onInvite(() => { sig = ''; if (!el.hidden) render(); });
  async function give() {
    const v = invite(); if (!v) return ctx.toast(T('Поканата се взима от началния екран на играта, от „Приятели“.'), 'info'); if (v.state === 'failed') retryInvite(); if (v.state !== 'ready') return ctx.toast(T('Поканата още се прави. Опитай след малко.'), 'info');
    ctx.toast(...(await copyInvite() ? [T('Поканата е копирана. Прати я на приятеля си.'), 'info'] : [T('Линкът не можа да се копира. Вземи го от началния екран.'), 'error']));
  }
  /** Редицата по една извита линия: по-старите горе, моята люспа в средата. */
  function lineR() {
    const L = list?.list?.length ? list.list : [{ n: state.me?.name, me: true }], me = Math.max(0, L.findIndex((x) => x.me)), k = Math.max(me, L.length - 1 - me, 1), gap = k > 3 ? 36 : k > 2 ? 48 : 58, H = (k * 2 + 1) * gap, X = (i) => 74 + 40 * Math.sin(i * 1.05), Y = (i) => H / 2 + i * gap;
    let d = ''; for (let i = -k - 0.5; i <= k + 0.5; i += 0.25) d += `${d ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(i).toFixed(1)}`; const lone = L.length === 1; text.textContent = lone ? T('Всеки род започва с едно змейче. Този започва с твоето.') : T('Който ти даде яйце, е над теб. На когото дадеш, е под теб.');
    const at = L.map((x, i) => [x, i - me]), empty = []; if (lone) empty.push(-1, 1); line.style.height = H + 'px';
    fill(line, svgEl(`<svg viewBox="0 0 340 ${H}" width="340" height="${H}" aria-hidden="true"><defs><linearGradient id="rdg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3a04a" stop-opacity="${list?.up ? 0.7 : 0}"/><stop offset=".25" stop-color="#e3a04a" stop-opacity=".7"/><stop offset=".75" stop-color="#e3a04a" stop-opacity=".7"/><stop offset="1" stop-color="#e3a04a" stop-opacity="${list?.down ? 0.7 : 0}"/></linearGradient></defs><path d="${d}" fill="none" stroke="url(#rdg)" stroke-width="2.5" stroke-linecap="round"/>${empty.map((i) => `<path d="${SCALE}" transform="translate(${X(i)} ${Y(i)}) scale(.72)" fill="#1a110a" stroke="#8a6528" stroke-dasharray="3 4" stroke-width="1.6"/>`).join('')}${at.map(([x, i]) => `<g transform="translate(${X(i).toFixed(1)} ${Y(i).toFixed(1)}) scale(${x.me ? 1.35 : 0.85})"><path d="${SCALE}" fill="${x.me ? '#e9a53f' : x.n ? '#a8452a' : '#3b2a1c'}" stroke="${x.me ? '#ffe9a8' : '#e3a04a'}" stroke-opacity="${x.n ? 1 : 0.4}" stroke-width="1.6"/><path d="M-11-11Q0-15 11-11C13 0 8 9 0 15C-8 9-13 0-11-11Z" fill="#fff3d0" fill-opacity="${x.n ? 0.2 : 0.06}"/><path d="M-10-10Q0-14 10-10" stroke="#fff6dc" stroke-opacity="${x.n ? 0.55 : 0.12}" stroke-width="1.6" stroke-linecap="round" fill="none"/></g>`).join('')}</svg>`),
      at.map(([x, i]) => h('span', { class: 'rdn' + (x.me ? ' me' : x.n ? '' : ' no'), style: { left: Math.round(X(i) + (x.me ? 36 : 26)) + 'px', top: Math.round(Y(i)) + 'px' } }, x.n || T('Не се показва'))));
  }
  function render() {
    const r = state.me?.rod, z = state.me?.zmeyche; if (!r || !z) return; if (document.activeElement !== eye) eye.checked = !!r.hide; const s = JSON.stringify([r, z.tint, z.stage, z.name, invite()?.state]); if (s === sig) return; if (sig) ask(); sig = s; lineR();
    const from = r.ot ? T('Твоето дойде от {name}.', { name: r.ot }) : r.otHid ? T('Твоето дойде от приятел.') : '', card = btn(T('Картичка'), share, r.dar ? '' : 'gold'), warm = (t) => h('p', null, t);
    fill(left, h('div', { class: 'rdart' }, r.dar ? egg() : h('div', { class: 'rdtwo' }, litse(z.tint, z.stage), litse((z.tint + 1) % 5, 0))), h('div', { class: 'rdsay' }, h('h3', null, r.dar ? T('Второто яйце') : r.na ? T('Излюпи се при {name}', { name: r.na }) : T('Излюпи се при приятел')), warm(r.dar ? T('Спи и сънува. Пазиш го за приятел, когато решиш.') : T('Сега някъде има още едно змейче, което те помни.')), from ? h('p', { class: 'dim' }, from) : null),
      h('div', { class: 'zmacts' }, r.dar ? btn(T('Покани приятел'), give, 'gold') : null, card)); for (const b of left.querySelectorAll('.btn')) b.classList.add('zmb');
  }
  // ---------- картичката: змейчето, името му, нравът и поканата; името на героя не влиза ----------
  async function draw(pic, url) {
    const z = state.me.zmeyche, c = h('canvas', { width: 1080, height: 1350, class: 'rdcard', role: 'img', 'aria-label': T('Картичка с {name}', { name: z.name || T('Моето малко змейче') }) }), g = c.getContext('2d'), W = 1080; await document.fonts?.load?.('60px Madara').catch(() => 0);
    const ell = (x, y, a, b, col) => { g.save(); g.translate(x, y); g.scale(1, b / a); const q = g.createRadialGradient(0, 0, 0, 0, 0, a); q.addColorStop(0, col); q.addColorStop(1, col.slice(0, 7) + '00'); g.fillStyle = q; g.fillRect(-a, -a, a * 2, a * 2); g.restore(); };
    g.fillStyle = '#1c110a'; g.fillRect(0, 0, W, 1350); ell(540, 640, 760, 640, '#5a3018ff'); ell(540, 1000, 560, 190, '#f0964690'); g.drawImage(pic, 70, 120, 940, 940);
    const line = (t, y, size, col, max = 940) => { g.font = `${size}px Madara, Georgia, serif`; const w = g.measureText(t).width; if (w > max) g.font = `${Math.floor(size * max / w)}px Madara, Georgia, serif`; g.fillStyle = col; g.fillText(t, 540, y); }; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    line(z.name || T('Моето малко змейче'), 150, 104, '#ffe9a8'); const n = (z.nrav || []).filter((k) => Object.hasOwn(NRAVI, k)).map((k) => NRAVI[k]); if (n[0]) { line(n[0].name, 1100, 56, '#ffc27a'); line(n[0].text, 1152, 34, '#e6d6b4'); }
    const u = url.replace(/^https?:\/\//, ''); if (u) { line(T('Излюпи и ти едно:'), 1226, 30, '#c9b48a'); g.font = '28px "Segoe UI", Roboto, sans-serif'; const w = g.measureText(u).width; if (w > 980) g.font = `${Math.floor(28 * 980 / w)}px "Segoe UI", Roboto, sans-serif`; g.fillStyle = '#ffe9a8'; g.fillText(u, 540, 1264); }
    line(T('681: Земя на змейове'), 1316, 30, '#c9a66a'); return c;
  }
  async function share() {
    const pic = shot(); if (!pic) return ctx.toast(T('Още миг, змейчето се намества.'), 'info');
    try {
      const url = await cardInvite(), box = h('div', { class: 'rdshare' }), save = () => c.toBlob((b) => { if (!b) return ctx.toast(T('Картичката не стана. Опитай пак.'), 'error'); const a = h('a', { href: URL.createObjectURL(b), download: 'zmeyche.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }, 'image/png');
      let c = await draw(pic, url);
      // поканата на картичката няма срок, затова играчът може да я отмени оттук
      const swap = async (e) => { const b = e.currentTarget; b.disabled = true; const u = await cardInvite(true); if (u) { c = await draw(pic, u); show(true); ctx.toast(T('Старите картички вече не канят от твое име. Тази е с нова покана.'), 'info'); } else { b.disabled = false; ctx.toast(T('Не стана. Опитай пак.'), 'error'); } };
      const show = (has) => fill(box, c, btn(T('Свали картичката'), save, 'gold'), has ? btn(T('Отмени старата покана'), swap, 'small') : null, has ? h('p', { class: 'dim' }, T('Поканата важи, докато не я отмениш. Който я ползва, ти праща молба за приятелство.')) : null); show(!!url); ctx.sheet(T('Картичка'), box);
    } catch (e) { console.warn('Картичка', e.message); ctx.toast(T('Картичката не стана. Опитай пак.'), 'error'); }
  }
  bus.on('phase', () => { list = null; sig = ''; });
  return { el, render, open() { ask(); render(); } };
}
