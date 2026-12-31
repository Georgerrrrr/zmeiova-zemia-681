// „Моето змейче“: живото змейче, нравът му, пътят от яйце до змей, грижата, украсите и приключението на деня.
// Сървърът решава всичко (docs/CONTRACT.md §30); тук няма срокове, наказания, цени и сила.
import { DNI, NRAVI, SPOMENI } from '../../../shared/data/index.js';
import { POIS } from '../../../shared/geo.js';
import { h, fill, btn, ico, svgEl, setText, setShown, setAttr } from '../dom.js';
import { STEPS, litse } from '../zmeyche.js';
import { poiName } from '../names.js';
import { createRod } from '../rod.js';
import { T } from '../../i18n/index.js';

const NAKIT = { d_sledi: ['claw', '#d8c0a0'], d_kamacheta: ['leaf', '#8fc45a'], d_oblatsi: ['feather', '#f2efe6'], d_pazach: ['thread', '#e0523e'], d_patishta: ['horse', '#c9ced6'], d_ritam: ['bell', '#ffd35a'], d_vartove: ['ring', '#b8b2a6'], d_ogledalo: ['pearl', '#6fb4f0'], d_bilki: ['herb', '#7fcf7a'], d_ehoto: ['horn', '#e6d3a8'], d_smelost: ['fang', '#f4ead2'], d_svatba: ['daisy', '#ffe08a'], d_granitsi: ['oak', '#a8c05a'], d_grea: ['gem', '#f5a13a'], d_vrah: ['feather_eagle', '#c79a6a'] };
const bow = () => svgEl('<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="#e2574c" d="M12 9C9 5 4 4 2 6C1 9 2 13 4 15C7 15 10 13 12 11C14 13 17 15 20 15C22 13 23 9 22 6C20 4 15 5 12 9Z"/><path fill="#b83a34" d="M11 12L6 21L9 20L11 22L12 15L13 22L15 20L18 21L13 12Z"/><circle cx="12" cy="11" r="2.6" fill="#f0776a"/></svg>');
const nakitIco = (id) => (NAKIT[id] ? ico(...NAKIT[id]) : bow());
/** Украсите идват от приключенията и от общите спомени. */
const nakitIme = (id) => [DNI, SPOMENI].find((t) => Object.hasOwn(t, id))?.[id].nakit;
/** Какво се прави, когато мястото не е едно. */
const FREE = { kill: T('Всеки враг наоколо се брои.'), gather: T('Всяка билка, дърво или камък се брои.'), horo: T('Става на всяко хоро.'), walk: T('Накъдето ти се ходи, само да е пеша.') };
const GAP = 1600; // сървърът приема една грижа на 1,5 сек

export const zmeyche = {
  id: 'zmeyche', title: T('Моето змейче'), icon: 'dragon', cls: 'w-zmey', snd: 'open',
  build(ctx) {
    const { state, net } = ctx, z = () => state.me?.zmeyche; let pv = null, two = false, gen = 0, busy = 0, tray = false, pick = null, sigs = {}, noteT = 0;
    const once = (k, v, f) => { v = JSON.stringify(v); if (sigs[k] !== v) { sigs[k] = v; f(); } };
    // ---------- змейчето ----------
    const nameT = h('span'), name = h('button', { class: 'zmname', title: T('Смени името'), onclick: () => ctx.open('ime') }, nameT, svgEl('<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 20L5 15.500L16 4.500L19.500 8L8.500 19Z"/></svg>'));
    const nrav = h('p', { class: 'zmnrav' }), worn = h('span', { class: 'zmworn', hidden: true }), wait = h('span', { class: 'zmwait' }), box = h('div', { class: 'zmbox', role: 'img' }, wait), motes = h('div', { class: 'zmmotes', 'aria-hidden': 'true' }), note = h('p', { class: 'zmnote', role: 'status', hidden: true }), trayEl = h('div', { class: 'zmtray', hidden: true });
    const treat = h('small'), pet = btn(T('Погали'), () => care('gali'), 'gold'), feed = btn(T('Нахрани'), () => care('hrani')), deco = btn(T('Украси'), () => { tray = !tray; pick = null; render(); }); feed.append(treat); for (const b of [pet, feed, deco]) b.classList.add('zmb');
    const head = h('div', { class: 'zmhead' }, name, nrav), stage = h('div', { class: 'zmst' }, head, box, motes, worn, note, trayEl), ride = h('button', { class: 'btn zmb', hidden: true, onclick: () => { ctx.close('zmeyche'); ctx.actions.yazdi?.(); } }, h('span', null, T('Яхни'))), acts = h('div', { class: 'zmacts' }, pet, feed, deco, ride);
    function say(t) { clearTimeout(noteT); setText(note, t); setShown(note, true); noteT = setTimeout(() => setShown(note, false), 3600); }
    function puff(how) {
      for (let i = 0; i < 7; i++) { const n = h('i', { style: { left: 30 + Math.random() * 40 + '%', top: 34 + Math.random() * 26 + '%', '--x': Math.round(Math.random() * 60 - 30) + 'px', animationDelay: i * 0.07 + 's' } }); motes.append(n); setTimeout(() => n.remove(), 1900); }
      if (how === 'hrani') { const n = h('b', null, ico('honey', '#ffc34a')); motes.append(n); setTimeout(() => n.remove(), 700); }
    }
    /** Защо сега не може: думите са от него, а не от правилата. */
    const why = () => { const m = state.me; return m.dead ? T('Стои до теб и чака да се събудиш.') : m.dungeon ? T('Тук долу е тъмно и се е сгушило. Погали го, като излезете.') : m.polet || m.ride ? T('Сега държи здраво. Погали го, като кацнете.') : m.mounted ? T('Не те стига от седлото. Слез от коня при него.') : ''; };
    function care(how) {
      const q = z(), t = performance.now(), w = q && why(); if (!q) return; if (w) return say(w); if (how === 'hrani' && !q.hrana) return say(T('Торбичката е празна. Лакомство се носи от приключението на деня.')); if (t < busy) return; busy = t + GAP;
      net.send({ t: 'zmeyche', op: 'grizha', how }); pv?.act(how); if (how === 'hrani') setTimeout(() => pv?.act('joy'), 1500); puff(how); try { ctx.actions.audio?.zmeyche?.(how === 'gali' ? 'gali' : 'gu'); } catch { /* без звук */ }
      if (how === 'hrani') setTimeout(() => { try { if (ctx.isOpen('zmeyche')) ctx.actions.audio?.zmeyche?.('radost'); } catch { /* */ } }, 1300);
    }
    // ---------- пътят ----------
    const road = h('div', { class: 'zmroad', role: 'group', 'aria-label': T('От яйце до змей') }), roadT = h('div', { class: 'zmroadt' });
    function roadR(q) {
      once('road', [q.stage, q.tint, pick], () => { const at = pick ?? q.stage; fill(road, STEPS.map((s, i) => h('button', { class: `zms ${i < q.stage ? 'past' : i === q.stage ? 'now' : 'next'}${i === at ? ' on' : ''}`, 'aria-label': s.name, 'aria-pressed': String(i === at), style: { '--k': (0.74 + i * 0.043).toFixed(3) }, onclick: () => { pick = i === q.stage ? null : i; render(); } }, litse(q.tint, i)))); });
      once('roadT', [q.stage, q.next, q.cared, pick], () => {
        const n = q.next, s = STEPS[pick ?? q.stage]; fill(roadT, h('h4', null, s.name), h('p', null, pick != null && pick > q.stage + 1 ? T('Още е далеч. Ще видите заедно.') : s.text), pick != null ? null : h('p', { class: 'dim' }, !n ? T('Порасна. И пак е твоето змейче.') : n.left > 1 ? T('После идва „{stage}“, след още {n} дни заедно.', { stage: STEPS[n.stage].name, n: n.left }) : q.cared ? T('Другия път, когато се видите: „{stage}“.', { stage: STEPS[n.stage].name }) : T('Съвсем скоро: „{stage}“.', { stage: STEPS[n.stage].name })));
      });
    }
    // ---------- приключението ----------
    const day = h('div', { class: 'zmday' });
    function dayR(q) {
      const e = state.me.den, D = e && Object.hasOwn(DNI, e.id) ? DNI[e.id] : null, P = e?.poi && Object.hasOwn(POIS, e.poi) ? POIS[e.poi] : null;
      once('day', [e, q.hide], () => {
        if (!D) return fill(day, h('h4', null, T('Днешното приключение')), h('p', null, T('Още го измисля. Ще ти каже, като тръгнете.')));
        if (e.done) return fill(day, h('small', null, T('Днешното приключение')), h('h4', null, D.name), h('p', null, D.done));
        fill(day, h('small', null, T('Днешното приключение')), h('h4', null, D.name), h('p', null, D.text), e.n ? h('span', { class: 'zmbar', role: 'img', 'aria-label': T('Стигнахте до {n} от {of}', { n: e.n, of: e.of }) }, h('i', { style: { '--v': Math.min(1, e.n / Math.max(1, e.of)).toFixed(3) } })) : null,
          q.hide ? h('div', { class: 'zmgo' }, h('p', { class: 'dim' }, T('Сега се е скрило. Покажи го и тръгвайте.')), btn(T('Покажи го'), () => net.send({ t: 'zmeyche', op: 'show' }), 'small')) : P ? h('div', { class: 'zmgo' }, btn(T('Покажи къде'), () => ctx.open('map', { poi: e.poi }), '', 'map'), h('span', { class: 'dim' }, poiName(e.poi))) : h('p', { class: 'dim' }, FREE[D.do] || ''));
      });
    }
    // ---------- украсите ----------
    function trayR(q) {
      const L = (q.nakiti || []).filter(nakitIme); setShown(trayEl, tray); setAttr(deco, 'aria-expanded', String(tray));
      once('tray', [L, q.nakit], () => { fill(trayEl, L.length ? L.map((k) => h('button', { class: 'zmn' + (k === q.nakit ? ' on' : ''), 'aria-pressed': String(k === q.nakit), onclick: () => net.send({ t: 'zmeyche', op: 'nakit', id: k === z()?.nakit ? null : k }) }, nakitIco(k), h('span', null, nakitIme(k)))) : h('p', null, T('Още няма украси. Всяко приключение носи по една за спомен.'))); fill(worn, q.nakit ? nakitIco(q.nakit) : null); worn.title = (q.nakit && nakitIme(q.nakit)) || ''; });
      setShown(worn, !!q.nakit && !tray);
    }
    // ---------- втората страница: побратимите. Само в официалния свят (rod не е null) ----------
    const rod = createRod(ctx, () => pv?.shot(1000)), flip = h('button', { class: 'zmflip', hidden: true, onclick: () => { two = !two; tray = false; render(); if (two) rod.open(); } });
    function pageR() { const on = !!state.me?.rod; if (!on) two = false; setShown(flip, on); setText(flip, two ? T('Змейчето') : T('Побратими')); setShown(first, !two); setShown(rod.el, two); if (two) rod.render(); }
    function render() {
      const q = z(); if (!q) return ctx.close('zmeyche'); pageR(); setText(nameT, q.name || T('Дай му име')); setAttr(box, 'aria-label', q.name || T('Твоето змейче'));
      once('nrav', q.nrav, () => { const L = (q.nrav || []).filter((k) => Object.hasOwn(NRAVI, k)).map((k) => NRAVI[k]); fill(nrav, L[0] ? [h('b', null, L.map((n) => n.name).join(' · ')), h('span', null, L[0].text)] : h('span', null, T('Тепърва се опознавате. Гледа те и се учи от теб.'))); });
      setText(treat, q.hrana ? q.hrana : ''); setShown(treat, !!q.hrana); setShown(ride, !!ctx.actions.canYazdi?.() && !state.me?.yz); roadR(q); dayR(q); trayR(q); pv?.days(q.days | 0);
    }
    function live() {
      const q = z(), my = ++gen; once('wait', q.tint + '/' + q.stage, () => fill(wait, litse(q.tint, q.stage)));
      import('../../render/zmeyche-preview.js').then((m) => { if (my !== gen) return; pv = m.zmeychePreview(box, { tint: q.tint, days: q.days | 0, quality: state.settings.quality, small: !!state.isTouch, onTap: () => care('gali'), headroom: () => (head.offsetWidth < stage.clientWidth ? 0 : head.offsetHeight + 6), onReady: () => { if (my === gen) box.classList.add('ready'); } }); }).catch((e) => console.warn('[ui] без живо змейче:', e.message)); // остава рисуваното лице
    }
    const first = h('div', { class: 'zmbody' }, stage, acts, h('div', { class: 'zmside scroll' }, h('section', null, road, roadT), day)), all = h('div', { class: 'zmall' }, first, rod.el);
    return {
      el: all,
      open() { if (!flip.isConnected) all.closest('.win').querySelector('.wh h2').after(flip); if (pv) return render(); two = false; tray = false; pick = null; setShown(note, false); render(); if (z()) live(); },
      close() { gen++; pv?.dispose(); pv = null; box.classList.remove('ready'); clearTimeout(noteT); motes.textContent = ''; },
      back() { if (!tray && !two) return false; tray = two = false; render(); return true; },
      refresh(k) { if (k.has('zmeyche') || k.has('den') || k.has('rod') || k.has('yz')) render(); },
    };
  },
};
