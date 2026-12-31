// Голямата карта (M). Отдалечено: само най-нужното; отблизо: места, области, реки. Рисува се само при промяна.
import { POIS, project } from '../../../shared/geo.js';
import { DUNGEON_GATES, surfaceAt } from '../../../shared/world.js';
import { DUNGEONS } from '../../../shared/dungeons.js';
import { REGIONS } from '../../../shared/constants.js';
import { MOBS, NPCS, QUESTS, ITEMS } from '../../../shared/data/index.js';
import { h, ico, fill, btn, store } from '../dom.js';
import { drawSign, signEl, eyeEl, listEl, getMark, setMark } from '../mapsigns.js';
import { mapArt, seaArt, fogArt, takeFresh, riverPaths, isSeen, RIVERS, MW, MH, SCALE, GEO, BORDER } from '../mapart.js';
import { won, next, ahead, yearText, eraText, centerOf, drawLands } from '../maplands.js';
import { OPEN_LANDS } from '../../../shared/lands.js';
import { OPEN_STARTS, startOf } from '../../../shared/starts.js';
import { T, LANG } from '../../i18n/index.js';
import { questHelp } from '../../core/questhelp.js';
import { objectives } from './hero.js';

const AREA = [['ongal', 28.75, 45.42], ['ludogorie', 26.75, 43.62], ['danube', 25.15, 43.56], ['balkan', 24.55, 42.83], ['thrace', 25.95, 42.13], ['strandzha', 27.3, 42.12], ['rhodope', 24.75, 41.72], ['rila', 23.45, 42.0], ['coast', 27.72, 42.95]].map(([id, a, b]) => ({ id, ...project(a, b) })).concat(OPEN_STARTS.filter((s) => s.zone).map((s) => ({ id: s.id, x: POIS[s.id].x, z: POIS[s.id].z })));
const HEAD = 'Madara, Georgia, serif', BODY = '"Segoe UI", "Noto Sans", Roboto, Arial, sans-serif';
const spot = (type) => (p) => ({ type, key: p.id, id: p.id, name: p.name, modern: p.modern, level: p.level || 1, x: p.x, z: p.z, p }), byLevel = (a, b) => a.level - b.level, all = Object.values(POIS).filter((p) => !p.inner);
// вид → места (поръките идват от questHelp); прави се при отварянето, когато имената вече са преведени
const spots = () => ({
  city: all.filter((p) => p.kind === 'city').map(spot('city')).sort(byLevel),
  boss: all.filter((p) => p.kind === 'altar').map(spot('boss')).sort(byLevel),
  dungeon: DUNGEON_GATES.map((q) => { const d = DUNGEONS[q.id], at = POIS[d.at]; return { type: 'dungeon', key: 'd:' + q.id, id: q.id, name: LANG === 'en' ? d.en : d.name, modern: at.modern, level: d.level[0], x: q.x, z: q.z, d, p: at }; }).sort(byLevel),
  place: all.filter((p) => !['city', 'altar'].includes(p.kind)).map(spot('place')).sort(byLevel),
  land: OPEN_LANDS.map((l) => ({ type: 'land', key: 'l:' + l.id, id: l.id, name: l.name, level: l.levels[0], ...centerOf(l.id), l })),
});
const range = (i, half) => { const v = BORDER.map((p) => (p[i] + half) * SCALE); return [Math.min(...v) - 22, Math.max(...v) + 22]; }, BX = range(0, GEO.width / 2), BY = range(1, GEO.depth / 2); // докъдето се движи картата
const SIZE = { city: 17, boss: 15, dungeon: 16, place: 12 };
export default {
  id: 'map', title: T('Карта на българските земи'), icon: 'map', cls: 'w-map', resize: true,
  build(ctx) {
    const SPOTS = spots(), { state } = ctx, here = () => surfaceAt(state.pos.x, state.pos.z), cv = h('canvas', { class: 'mapcv', 'aria-label': T('Карта') }), me_ = h('canvas', { width: 72, height: 72, class: 'map-me', 'aria-hidden': 'true' }), wrap = h('div', { class: 'mapwrap' }, cv, me_), side = h('div', { class: 'mapside' }), body = h('div', { class: 'mapbody' }, wrap, side);
    const g = cv.getContext('2d'); let art = null, z = 1, cx = 0, cy = 0, vw = 0, vh = 0, dpr = 1, dirty = true, sel = null, hits = [], hot = null, fq = null, clear = 1, t0 = 0;
    const hide = new Set(store.get('map.hide', [])); let tab = store.get('map.tab', 'quest');
    const visited = (s) => (state.me?.visited || []).includes(s.id), known = (s) => (s.type === 'city' && visited(s)) || isSeen(s.x, s.z) || !!state.me?.discovered?.includes?.(s.p.id);
    const minZ = () => Math.max(0.12, Math.min(vw / (BX[1] - BX[0]), vh / (BY[1] - BY[0]))), P = (x, zz) => [((x + GEO.width / 2) * SCALE - cx) * z + vw / 2, ((zz + GEO.depth / 2) * SCALE - cy) * z + vh / 2];
    // Героят е отделно платно над картата: мести се и се върти всеки кадър, както на малката карта, а картата се прерисува само при нужда.
    { const q = me_.getContext('2d'); q.scale(2, 2); q.translate(18, 18); q.beginPath(); q.arc(0, 0, 17, 0, 7); q.fillStyle = 'rgba(255,226,130,.25)'; q.fill(); q.beginPath(); q.moveTo(0, -13); q.lineTo(9, 10); q.lineTo(0, 5); q.lineTo(-9, 10); q.closePath(); q.lineJoin = 'round'; q.lineWidth = 4; q.strokeStyle = '#2a1203'; q.stroke(); q.fillStyle = '#ffe26b'; q.fill(); }
    let was = '';
    function arrow() { const p = here(), [x, y] = P(p.x, p.z), t = state.me ? `translate(${(x - 18).toFixed(1)}px,${(y - 18).toFixed(1)}px) rotate(${(Math.PI - state.pos.yaw).toFixed(4)}rad)` : ''; if (t !== was) { was = t; me_.hidden = !t; me_.style.transform = t; } }
    function clamp() { z = Math.max(minZ(), Math.min(5, z)); const hw = vw / 2 / z, hh = vh / 2 / z; const all = z <= minZ() * 1.02, fit = (c, v, [a, b]) => (all && v * 2 >= b - a ? (a + b) / 2 : Math.max(a + 22, Math.min(b - 22, c))); /* всяка точка от света може да е в средата, и самата граница */ cx = fit(cx, hw, BX); cy = fit(cy, hh, BY); }
    function center(x, zz, k) { cx = (x + GEO.width / 2) * SCALE; cy = (zz + GEO.depth / 2) * SCALE; if (k) z = k; clamp(); dirty = true; }
    function size() { const r = wrap.getBoundingClientRect(); if (!r.width) return; const far = vw && z <= minZ() * 1.02; vw = r.width; vh = r.height; dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); if (far) z = 0; clamp(); dirty = true; }

    // ---------- надписи без припокриване ----------
    let placed = [];
    const hit = (x, y, w, hh) => x - w / 2 < 3 || x + w / 2 > vw - 3 || y - hh / 2 < 3 || y + hh / 2 > vh - 3 || placed.some((b) => Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + hh) / 2);
    const block = (x, y, w, hh = w) => placed.push([x, y, w, hh]);
    function text(t, x, y, px, col, o = {}) { g.font = `${o.w || ''} ${px}px ${o.f || HEAD}`; g.textAlign = 'center'; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = (o.ls || 0) + 'px'; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = o.halo || 'rgba(24,15,7,.72)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); if ('letterSpacing' in g) g.letterSpacing = '0px'; }
    /** Името до знака: отдолу, отгоре, вдясно или вляво, където е свободно; иначе се пропуска. */
    function label(s, x, y, r, px, col, sub, must) {
      g.font = `${px}px ${HEAD}`; const w0 = g.measureText(s.name).width; g.font = `${Math.round(px * 0.78)}px ${BODY}`; const w = Math.max(w0, sub ? g.measureText(sub).width : 0) + 8, hh = px + (sub ? px * 0.9 : 0), d = r / 2 + hh / 2 + 3;
      const at = [[x, y + d], [x, y - d], [x + r / 2 + w / 2 + 3, y], [x - r / 2 - w / 2 - 3, y]], q = at.find(([a, b]) => !hit(a, b, w, hh)) || (must ? at[0] : null); if (!q) return; block(q[0], q[1], w, hh);
      text(s.name, q[0], q[1] - (sub ? px * 0.42 : 0), px, col); if (sub) text(sub, q[0], q[1] + px * 0.55, Math.round(px * 0.78), '#d8c9a4', { f: BODY });
    }
    /** Изкачаща бележка над посоченото място. */
    function tip(s, x, y, r) {
      const a = s.name, b = s.type === 'fall' ? T('на {n} м от теб', { n: far(s) }) : s.type === 'quest' ? '' : [s.modern && s.modern !== s.name ? s.modern : '', T('ниво {level}', { level: s.level })].filter(Boolean).join(' · '); g.font = `16px ${HEAD}`; const w0 = g.measureText(a).width; g.font = `12px ${BODY}`; const w = Math.max(w0, b ? g.measureText(b).width : 0) + 22, hh = b ? 44 : 28, tx = Math.max(w / 2 + 4, Math.min(vw - w / 2 - 4, x)), ty = y - r / 2 - hh / 2 - 7 < hh / 2 + 4 ? y + r / 2 + hh / 2 + 7 : y - r / 2 - hh / 2 - 7;
      g.beginPath(); g.roundRect(tx - w / 2, ty - hh / 2, w, hh, 4); g.fillStyle = '#1a1009f2'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#a87a30'; g.stroke(); g.textAlign = 'center'; g.fillStyle = '#ffe9a8'; g.font = `16px ${HEAD}`; g.fillText(a, tx, ty - (b ? 8 : -1)); if (b) { g.fillStyle = '#cdbb94'; g.font = `12px ${BODY}`; g.fillText(b, tx, ty + 12); }
    }

    // ---------- рисуване ----------
    const far = (a) => Math.round(Math.hypot(a.x - here().x, a.z - here().z));
    /** Къде е паднал героят. Третото число 1 значи торба, която го чака. */
    const fallen = () => (state.me?.graves || []).map(([x, z, bag]) => { const at = surfaceAt(x, z), last = !bag; return { type: 'fall', key: 'fall:' + x + ',' + z, name: last ? T('Тук падна') : T('Тук те чака торба'), x: at.x, z: at.z, last }; });
    const questOf = (q) => ({ type: 'quest', key: 'q:' + q.id, id: q.id, name: QUESTS[q.id].name, q });
    function draw() {
      dirty = false; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.fillStyle = '#423a2d'; g.fillRect(0, 0, vw, vh); hits = []; placed = [];
      if (!art) { text(T('Писарят разгръща картата…'), vw / 2, vh / 2, 20, '#f3e3b8'); return; }
      block(vw / 2, 22, 190, 34); // надписът с годината
      const [x0, y0] = P(-GEO.width / 2, -GEO.depth / 2), mw = MW * z, mh = MH * z, k = z / minZ(), mid = k > 1.35, near = k > 2, small = vw < 520;
      // отвъд краищата картината продължава огледално до рамката, а на изток е само море: няма празни ивици и разтеглени черти
      const lay = (c) => { for (const i of [-1, 0]) for (const j of [-1, 1, 0]) { if ((i < 0 && x0 <= 0) || (j < 0 && y0 <= 0) || (j > 0 && y0 + mh >= vh)) continue; g.save(); g.translate(x0, y0 + (j > 0 ? 2 * mh : 0)); g.scale(i ? -1 : 1, j ? -1 : 1); g.drawImage(c, 0, 0, mw, mh); g.restore(); } };
      lay(art); if (mid) { g.strokeStyle = '#5a8a9a'; riverPaths(g, P, SCALE * z * 0.8, 1); }
      const show = (t) => !hide.has(t); lay(fogArt(clear)); if (show('land')) drawLands(g, P); lay(seaArt());
      if (x0 + mw < vw) { const e = x0 + mw, q = g.createLinearGradient(e - 60 * z, 0, e, 0); q.addColorStop(0, '#24414d00'); q.addColorStop(1, '#24414d'); g.fillStyle = q; g.fillRect(e - 60 * z, 0, 60 * z + 1, vh); g.fillStyle = '#24414d'; g.fillRect(e, 0, vw - e, vh); }
      const on = (x, y, m = 30) => x > -m && y > -m && x < vw + m && y < vh + m, me = here(), [mx, my] = P(me.x, me.z), H = questHelp(), late = [], put = (s, x, y, r) => { block(x, y, r + 2); hits.push({ s, x, y, r }); };
      // областите са само за избраната поръка: къде живеят враговете ѝ или къде се събира търсеното
      const Q = fq && H.find((q) => q.id === fq);
      for (const s of Q?.spots || []) if (s.r) { const [x, y] = P(s.x, s.z); g.beginPath(); g.arc(x, y, Math.max(11, s.r * SCALE * z), 0, 7); g.fillStyle = `rgba(255,206,70,${s.main ? 0.34 : 0.22})`; g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(24,14,6,.45)'; g.stroke(); g.lineWidth = s.main ? 2.4 : 1.6; g.strokeStyle = `rgba(255,224,120,${s.main ? 1 : 0.75})`; g.stroke(); }
      // знаци
      const bind = state.me?.bind, home = bind && P(bind.x, bind.z); let homeIn = false, signs = [];
      for (const type of ['city', 'boss', 'dungeon', 'place']) for (const s of SPOTS[type]) {
        const must = s.key === sel?.key; if (!must && (!show(type) || (type === 'place' && !mid))) continue; const kn = known(s); if (!kn && !must) continue; const [x, y] = P(s.x, s.z); if (!on(x, y)) continue;
        if (type === 'place' && !must && signs.some((o) => o.s.type === 'dungeon' && Math.hypot(o.x - x, o.y - y) < 18)) continue;
        const isHome = type === 'city' && bind?.city === s.id && home && Math.hypot(home[0] - x, home[1] - y) < 20; homeIn ||= isHome; const r = SIZE[type] * (s.id === startOf(state.me).id ? 1.2 : 1) * (small ? 0.9 : 1) * (near ? 1.15 : 1); signs.push({ s, x, y, r, kn, must, sign: isHome ? 'home' : type }); put(s, x, y, r);
      }
      if (home && !homeIn && on(...home)) { block(home[0], home[1], 18); late.push(() => drawSign(g, 'home', home[0], home[1], 16)); }
      // точките на поръките стоят до знака, ако мястото е заето
      const badge = (x, y) => { for (const [dx, dy] of [[0, 0], [16, -14], [-16, -14], [16, 14], [-16, 14], [0, -24], [28, 0], [-28, 0], [0, 26], [38, -16]]) if (!hit(x + dx, y + dy, 21, 21)) return [x + dx, y + dy]; return [x, y - 24]; };
      if (state.me) block(mx, my, 24);
      if (Q) { for (const s of Q.spots) if (!s.r) { const [x, y] = P(s.x, s.z); if (on(x, y)) { const free = !hit(x, y, 12, 12); put(questOf(Q), x, y, 19); late.push(() => goal(x, y, Q.ready, free)); } } }
      if (show('quest')) for (const q of H) { if (q === Q) continue; const s = q.spots[0]; if (!s) continue; let [x, y] = P(s.x, s.z); if (!on(x, y)) continue; [x, y] = badge(x, y); put(questOf(q), x, y, 12); late.push(() => dot(x, y, q.ready)); }
      const mk = getMark(); if (mk) { const [x, y] = P(mk.x, mk.z); if (on(x, y)) { const by = signs.some((o) => Math.hypot(o.x - x, o.y - y) < 16) ? y - 17 : y - 7; block(x + 3, by, 18, 20); late.push(() => drawSign(g, 'mark', x + 3, by, 18)); } }
      const falls = fallen().filter((s) => Math.hypot(s.x - me.x, s.z - me.z) > 6).map((s) => { const [x, y] = P(s.x, s.z); return { s, x, y }; }).filter((o) => on(o.x, o.y)); // в същото подземие знакът би стоял под стрелката
      for (const { s, x, y } of falls) { put(s, x, y, 24); late.push(() => cross(x, y)); }
      const pals = []; for (const m of state.party || []) { if (m.id === state.me?.id || m.x == null) continue; const mp = surfaceAt(m.x, m.z), [x, y] = P(mp.x, mp.z); if (!on(x, y)) continue; block(x, y, 14); pals.push({ name: String(m.name), x, y }); }
      for (const s of Q?.spots || []) if (s.r && s.what) { const [x, y] = P(s.x, s.z); if (on(x, y)) late.push(() => text(s.what, x, y + Math.max(11, s.r * SCALE * z) + 11, 14, '#ffe9a8')); }
      // надписи по важност: избраното, градовете, дружината, после останалото
      const names = signs.filter((o) => o.must || o.s.type === 'city' || (mid && o.s.type !== 'place') || near).sort((a, b) => b.must - a.must || (b.s.type === 'city') - (a.s.type === 'city') || b.kn - a.kn || (a.s.type === 'place') - (b.s.type === 'place') || a.s.level - b.s.level), size = small ? 13 : 15.5;
      for (const o of names.filter((q) => q.must || q.s.type === 'city')) label(o.s, o.x, o.y, o.r, o.s.id === startOf(state.me).id ? size + 1.5 : size, o.kn ? '#fff0c6' : '#d5c7a2', (near || o.must) && o.s.modern !== o.s.name ? o.s.modern : '', o.must);
      const red = show('land') && ahead(); if (red) { const c = centerOf(red.id), [x, y] = P(c.x, c.z), px = small ? 13 : 16; g.font = `${px}px ${HEAD}`; const w = g.measureText(red.name).width + 10; for (const dy of [0, 34, -34, 64, -64]) if (!hit(x, y + dy, w, px * 2)) { block(x, y + dy, w, px * 2); text(red.name, x, y + dy - px * 0.45, px, '#ffb59c'); text(yearText(red), x, y + dy + px * 0.6, 12, '#e8a48e', { f: BODY }); break; } }
      for (const o of falls) label(o.s, o.x, o.y, 24, 14, '#fff6df', '', true);
      for (const m of pals) label(m, m.x, m.y, 14, 13.5, '#bfe0ff', '', true);
      if (mid) for (const a of AREA) { if (!isSeen(a.x, a.z)) continue; const [x, y] = P(a.x, a.z), r = REGIONS[a.id], px = Math.min(24, 13 + k * 2.4), s = T('нива {level}–{level2}', { level: r.level[0], level2: r.level[1] }); g.font = `${px}px ${HEAD}`; const w = g.measureText(r.name).width + r.name.length * px * 0.16; for (const [dx, dy] of [[0, 0], [0, 45], [0, -45], [90, 0], [-90, 0], [60, 80], [-60, -80]]) if (!hit(x + dx, y + dy + 7, w, px + 20)) { block(x + dx, y + dy + 7, w, px + 20); g.globalAlpha = 0.8; text(r.name, x + dx, y + dy, px, '#f4ead0', { ls: px * 0.16, halo: 'rgba(40,30,14,.45)' }); text(s, x + dx, y + dy + px * 0.5 + 9, 12, '#e6d8b4', { f: BODY, halo: 'rgba(40,30,14,.5)' }); g.globalAlpha = 1; break; } }
      for (const o of names.filter((q) => !q.must && q.s.type !== 'city')) label(o.s, o.x, o.y, o.r, 13.5, o.s.type === 'dungeon' ? '#e6d2fb' : o.s.type === 'boss' ? '#ffd0c4' : '#eadfc0', near && k > 3 && o.s.modern !== o.s.name ? o.s.modern : '');
      { const [x, y] = P(2130, 330); if (!hit(x, y, 130, 16)) text(T('Понт Евксински'), x, y, Math.min(20, 12 + k * 2), '#a9c6cd', { ls: 2, halo: 'rgba(20,44,54,.5)' }); }
      const streams = new Set(); if (near) for (const r of RIVERS) { if (streams.has(r.name)) continue; const q = r.points.filter((p) => isSeen(p[0], p[1])), p = q[q.length >> 1]; if (!p) continue; const [x, y] = P(p[0], p[1]), n = T(r.name); g.font = `12px ${BODY}`; const w = g.measureText(n).width + 8; if (hit(x, y - 10, w, 14)) continue; streams.add(r.name); block(x, y - 10, w, 14); text(n, x, y - 10, 12, '#b4d6e0', { f: BODY, halo: 'rgba(18,44,56,.75)' }); }
      for (const o of [...signs].reverse()) if (o.must || !state.me || Math.hypot(o.x - mx, o.y - my) > 11) drawSign(g, o.sign, o.x, o.y, o.r, o.kn, o.must || o.s.key === hot);
      for (const f of late) f();
      for (const m of pals) { g.beginPath(); g.arc(m.x, m.y, 5.5, 0, 7); g.fillStyle = '#5ab0ff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0c1c2b'; g.stroke(); }
      arrow();
      const o = hot && hits.find((q) => q.s.key === hot); if (o && o.s.key !== sel?.key) tip(o.s, o.x, o.y, o.r);
    }
    /** Без избрана поръка: по една малка точка за всяка, без номера и без кръгове. */
    function dot(x, y, ready) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.lineWidth = 4; g.strokeStyle = 'rgba(24,14,6,.85)'; g.stroke(); g.fillStyle = ready ? '#7fd36a' : '#ffd23e'; g.fill(); }
    /** Точна цел на избраната поръка (човек, вход): пръстен, а точка само ако мястото няма свой знак. */
    function goal(x, y, ready, free) { const c = ready ? '#8fe07a' : '#ffe078'; g.beginPath(); g.arc(x, y, 19, 0, 7); g.lineWidth = 5; g.strokeStyle = 'rgba(24,14,6,.6)'; g.stroke(); g.lineWidth = 2.4; g.strokeStyle = c; g.stroke(); if (free) dot(x, y, ready); }
    function cross(x, y) { g.save(); g.lineCap = 'round'; for (const [w, c] of [[7, 'rgba(24,14,6,.9)'], [3.4, '#e9e2d2']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(x, y + 9); g.lineTo(x, y - 9); g.moveTo(x - 6, y - 3); g.lineTo(x + 6, y - 3); g.stroke(); } g.restore(); }

    // ---------- бележка за избраното място ----------
    const infoEl = h('div', { class: 'mapinfo', hidden: true }); wrap.append(infoEl); const era = h('div', { class: 'mapera' }); wrap.append(era);
    const KIND = { city: T('Селище'), altar: T('Свърталище на страшилище'), barrow: T('Могила'), camp: T('Вражи стан'), ruin: T('Руини'), landmark: T('Забележително място') };
    const ROLE = [['quest', T('поръки')], ['vendor', T('търговци')], ['trainer', T('учители')], ['inn', T('странноприемница')], ['travel', T('превоз')], ['stable', T('коне')]];
    const questNote = (q) => { const d = QUESTS[q.id], s = q.spots[0]; return q.ready ? T('Върни се при {name}{name2}', { name: NPCS[d.turnIn]?.name || '', name2: '' }) : s ? (s.raw ? T('Изработва се от: {item}', { item: ITEMS[s.raw].name }) : s.night ? T('Само нощем') : T('Осветено на картата')) : T('Попитай хората в селищата'); };
    function what(s) {
      if (s.type === 'city') { const r = new Set(Object.values(NPCS).filter((n) => n.city === s.id).map((n) => n.role)); return [T('Тук има: {names}', { names: ROLE.filter(([k]) => r.has(k)).map(([, t]) => t).join(', ') }), state.me?.bind?.city === s.id ? T('Тук ти е домът.') : null, visited(s) ? null : T('Стигни пеш, за да можеш после да пътуваш дотук.')]; }
      if (!known(s)) return [T('Тези земи още са под мъгла.')];
      if (s.type === 'dungeon') return [T('Босове: {names}', { names: s.d.bosses.map((b) => MOBS[b.mob]?.name).filter(Boolean).join(', ') })];
      const b = s.p.boss && MOBS[s.p.boss]; if (b) return [T('Тук се призовава {name}.', { name: b.name }), b.offering ? T('Дар: {qty} × {name}', { qty: b.offering.qty, name: ITEMS[b.offering.item]?.name || b.offering.item }) : null];
      const m = Object.values(MOBS).filter((q) => q.poi?.includes(s.id)).map((q) => q.name); return [m.length ? T('Тук се въдят: {names}', { names: m.slice(0, 3).join(', ') }) : null];
    }
    function info() {
      infoEl.hidden = !sel || sel.type === 'quest' && !body.classList.contains('bare'); if (!sel) return; /* поръката се чете в списъка; бележката е само при скрит списък */ const x = h('button', { class: 'ib', 'aria-label': T('Затвори'), onclick: () => select(null) }, h('b', null, '×'));
      if (sel.type === 'quest') { const q = questHelp().find((o) => o.id === sel.id); if (!q) return select(null); return fill(infoEl, h('header', null, h('h4', null, sel.name), x), h('p', null, questNote(q)), q.spots[0] ? h('small', null, T('на {n} м от теб', { n: far(q.spots[0]) })) : null); }
      if (sel.type === 'fall') { const s = fallen().find((o) => o.key === sel.key); if (!s) return select(null); const d = SPOTS.dungeon.find((o) => Math.hypot(o.x - s.x, o.z - s.z) < 8); return fill(infoEl, h('header', null, h('h4', null, s.name), x), d ? h('p', null, T('До входа на подземието: {name}', { name: d.name })) : null, s.last ? h('p', null, T('Знакът изчезва, щом стигнеш дотук, или с времето.')) : null, h('small', null, T('на {n} м от теб', { n: far(s) }))); }
      if (sel.type === 'land') { const l = sel.l, mine = won().includes(l.id), q = QUESTS[l.win[0]]; return fill(infoEl, h('header', null, signEl('land'), h('h4', null, l.name), x), h('small', null, yearText(l) + ' · ' + l.ruler), h('p', { class: 'lv' }, T('Нива {level}–{level2}', { level: l.levels[0], level2: l.levels[1] })), mine ? null : h('p', null, T('Печели се с поръката „{name}“', { name: q.name })), h('p', null, T('По изворите: {text}', { text: l.history })), l.invented ? h('small', null, T('Измислено: {text}', { text: l.invented })) : null); }
      const m = getMark(), on = m?.key === sel.key, s = sel, d = s.d, name = s.modern !== s.name ? T('{kind} · днес: {modern}', { kind: d ? T('Подземие') : KIND[s.p.kind], modern: s.modern }) : d ? T('Подземие') : KIND[s.p.kind];
      fill(infoEl, h('header', null, signEl(s.type), h('h4', null, s.name), x), h('small', null, name), h('p', { class: 'lv' }, d ? T('Нива {level}–{level2} · на {n} м от теб', { level: d.level[0], level2: d.level[1], n: far(s) }) : T('Ниво {level}+ · на {n} м от теб', { level: s.level, n: far(s) })), what(s).filter(Boolean).map((t) => h('p', null, t)), btn(on ? T('Махни отметката') : T('Отбележи'), () => { setMark(on ? null : { key: s.key, name: s.name, x: s.x, z: s.z }); dirty = true; info(); }, 'small'));
    }
    function select(s) { sel = s; fq = s?.type === 'quest' ? s.id : null; dirty = true; info(); list(); }
    const go = (s) => { select(s); center(s.x, s.z, Math.max(z, minZ() * 2.05)); };
    /** Показва поръката: тя и най-близкото ѝ място, заедно с героя. */
    function focus(id) {
      const q = questHelp().find((o) => o.id === id), s = q?.spots[0]; if (!q) return; tab = 'quest'; select(questOf(q)); if (!s) return; const me = here();
      const dx = Math.abs(s.x - me.x) + 160, dz = Math.abs(s.z - me.z) + 160; center((s.x + me.x) / 2, (s.z + me.z) / 2, Math.min(3.2, vw / (dx * SCALE * 1.3), vh / (dz * SCALE * 1.3)));
    }

    // ---------- влачене, колелце, щипване ----------
    const pts = new Map(); let moved = 0, pd = 0;
    const at = (e, r = 0) => hits.map((o) => ({ o, d: Math.hypot(o.x - e.offsetX, o.y - e.offsetY) })).filter(({ o, d }) => d < Math.max(o.r * 0.7, r)).sort((a, b) => a.d - b.d)[0]?.o.s || null;
    const point = (k) => { if (k !== hot) { hot = k; dirty = true; } };
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; pd = 0; });
    cv.addEventListener('pointermove', (e) => {
      const a = pts.get(e.pointerId); if (!a) { if (e.pointerType === 'mouse') point(at(e)?.key || null); return; }
      const dx = e.offsetX - a[0], dy = e.offsetY - a[1]; moved += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pts.size === 2) { const [p, q] = [...pts.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pd) z *= d / pd; pd = d; } cx -= dx / z / pts.size; cy -= dy / z / pts.size; clamp(); dirty = true;
    });
    const up = (e) => { if (pts.delete(e.pointerId) && moved < 8 && e.type === 'pointerup') { const s = at(e, 16); select(s && s.key !== sel?.key ? s : null); } pd = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => point(null));
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const mx = (e.offsetX - vw / 2) / z + cx, my = (e.offsetY - vh / 2) / z + cy, o = z; z *= Math.exp(-e.deltaY * 0.0012); clamp(); cx = mx - (mx - cx) * o / z; cy = my - (my - cy) * o / z; clamp(); dirty = true; }, { passive: false });
    const zb = (k) => () => { z *= k; clamp(); dirty = true; };
    const flip = h('button', { class: 'ib', onclick: () => fold(!body.classList.contains('bare'), true) }, listEl());
    function fold(bare, save) { body.classList.toggle('bare', bare); if (sel) info(); flip.classList.toggle('on', !bare); flip.setAttribute('aria-pressed', String(!bare)); flip.title = bare ? T('Покажи списъка') : T('Скрий списъка'); flip.setAttribute('aria-label', flip.title); if (save && innerWidth >= 760) store.set('map.bare', bare); }
    wrap.append(h('div', { class: 'mapbtns' }, h('button', { class: 'ib', onclick: zb(1.4), 'aria-label': T('Приближи') }, ico('plus')), h('button', { class: 'ib', onclick: zb(1 / 1.4), 'aria-label': T('Отдалечи') }, h('b', null, '–')), h('button', { class: 'ib', onclick: () => center(here().x, here().z, Math.max(z, minZ() * 1.6)), title: T('Покажи ме'), 'aria-label': T('Покажи ме') }, ico('target'))), h('div', { class: 'mapbtns r' }, flip));

    // ---------- списък: легенда, филтри и места на едно ----------
    const GROUPS = [['quest', T('Поръки')], ['land', T('Земи')], ['city', T('Градове')], ['boss', T('Страшилища')], ['dungeon', T('Подземия')], ['place', T('Забележителности')]];
    let shownSig = '';
    /** Избраната поръка се чете направо тук, до картата: какво остава, къде и цялата история. */
    const questText = (q) => { const d = QUESTS[q.id], a = state.me?.quests?.active.find((x) => x.id === q.id), who = NPCS[d.turnIn]?.name || '', c = POIS[NPCS[d.turnIn]?.city]; if (!a) return null;
      return h('div', { class: 'mapq' }, q.ready ? h('p', { class: 'good' }, T('Готово! Върни се при {name}{name2}', { name: who, name2: c ? ` (${c.name})` : '' })) : [objectives(d, a), h('p', { class: 'dim' }, T('После се върни при {name}{name2}', { name: who, name2: c ? ` (${c.name})` : '' }))], h('p', { class: 'story' }, d.text), h('small', { class: 'dim' }, NPCS[d.giver]?.name || ''), btn(T('Дневник'), () => ctx.open('quests', { id: q.id }), 'small', 'quest')); };
    const questRow = (q) => { const s = q.spots[0], on = q.id === fq; return [h('button', { class: 'maprow' + (q.id === fq ? ' on' : ''), 'aria-pressed': String(q.id === fq), onclick: () => (q.id === fq ? select(null) : focus(q.id)) }, h('i', { class: 'qn' + (q.ready ? ' rd' : '') }, q.ready ? '?' : '!'), h('span', null, QUESTS[q.id].name, h('small', null, questNote(q))), s ? h('em', null, T('{n} м', { n: Math.round(s.d) })) : null), on ? questText(q) : null]; };
    const spotRow = (s) => h('button', { class: 'maprow one' + (known(s) ? '' : ' unk') + (s.key === sel?.key ? ' on' : ''), onclick: () => go(s) }, h('span', null, s.name, s.modern !== s.name ? h('small', null, s.modern) : null), h('em', { title: T('Ниво {level}', { level: s.level }) }, s.level));
    function rows(t) {
      if (t === 'quest') { const H = questHelp(); return H.length ? H.map(questRow) : [h('p', { class: 'dim' }, T('Нямаш поръки. Потърси хора със знак „!“ над главата.'))]; }
      if (t === 'land') { // спечелените и следващата; останалите нямат имена
        const mine = won(), n = next(), L = SPOTS.land.filter((s) => mine.includes(s.id) || s.id === n?.id), far_ = SPOTS.land.length - L.length;
        return [...L.map((s) => h('button', { class: 'maprow' + (s.key === sel?.key ? ' on' : ''), onclick: () => go(s) }, h('span', null, s.name, h('small', null, mine.includes(s.id) ? yearText(s.l) + ' · ' + s.l.ruler : T('За спечелване') + ' · ' + yearText(s.l))), h('em', null, s.level))), far_ ? h('p', { class: 'dim' }, T('Още тъмни земи: {n}', { n: far_ })) : null];
      }
      const L = SPOTS[t].filter(known), n = SPOTS[t].length - L.length; return [...L.map(spotRow), n ? h('p', { class: 'dim' }, T('Под мъглата: още {n}', { n })) : null];
    }
    const listSig = () => questHelp().map((q) => [q.id, q.ready, q.spots[0]?.raw, Math.round((q.spots[0]?.d || 0) / 10)]).join('|');
    function list() {
      shownSig = listSig(); const old = side.querySelector('.mapl')?.scrollTop || 0;
      fill(side, GROUPS.map(([t, name]) => { const open = tab === t, off = hide.has(t), n = t === 'quest' ? questHelp().length : null; return [h('div', { class: 'mapg' + (open ? ' open' : '') + (off ? ' off' : '') }, h('button', { class: 'mapt', 'aria-expanded': String(open), onclick: () => { tab = open ? '' : t; store.set('map.tab', tab); list(); } }, signEl(t), h('span', null, name), n ? h('em', null, n) : null), h('button', { class: 'mape', 'aria-pressed': String(!off), title: off ? T('Покажи на картата') : T('Скрий от картата'), 'aria-label': (off ? T('Покажи на картата') : T('Скрий от картата')) + ': ' + name, onclick: () => { if (off) hide.delete(t); else hide.add(t); store.set('map.hide', [...hide]); dirty = true; list(); } }, eyeEl(!off))), open ? h('div', { class: 'mapl scroll' }, rows(t)) : null]; }));
      const l = side.querySelector('.mapl'); if (l && old) l.scrollTop = old;
    }
    new ResizeObserver(size).observe(wrap); let last = 0, px = 0, pz = 0, pw = 0, pals = '';
    return {
      el: body,
      open(o) {
        sel = null; fq = null; hot = null; era.textContent = eraText(); fold(innerWidth < 760 || !o?.quest && store.get('map.bare', false)); size(); z = innerWidth < 620 ? vh / MH : 0; center(here().x, here().z); select(null); if (o?.quest) focus(o.quest); else if (o?.poi) { const s = ['city', 'boss', 'place'].flatMap((k) => SPOTS[k]).find((q) => q.id === o.poi); if (s) { setMark({ key: s.key, name: s.name, x: s.x, z: s.z }); go(s); } }
        const fresh = takeFresh(); clear = fresh ? 0 : 1; t0 = 0; mapArt().then((a) => { art = a; dirty = true; }); document.fonts?.load?.('16px Madara').then(() => { dirty = true; });
      },
      close() { hot = null; clear = 1; },
      refresh(k) { if (['visited', 'discovered', 'quests', 'lands', 'graves', 'bind'].some((q) => k.has(q))) { era.textContent = eraText(); list(); if (sel) info(); dirty = true; } },
      tick() {
        const t = performance.now();
        if (clear < 1 && art) { t0 ||= t + 250; clear = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : Math.max(0, Math.min(1, (t - t0) / 1700)); dirty = true; } // мъглата над новото се разсейва
        if (t - last > 250) {
          last = t; const p = state.pos, one = 0.8 / (SCALE * z), who = (state.party || []).map((m) => (m.x == null ? '' : Math.round(m.x / one) + ',' + Math.round(m.z / one))).join(); let d = Math.abs(p.yaw - pw); if (d > Math.PI) d = Math.PI * 2 - d;
          if (Math.hypot(px - p.x, pz - p.z) > one || d > 0.08 || who !== pals) { px = p.x; pz = p.z; pw = p.yaw; pals = who; dirty = true; } if (listSig() !== shownSig) { list(); dirty = true; }
        }
        if (vw) { if (dirty) draw(); else arrow(); }
      },
    };
  },
};
