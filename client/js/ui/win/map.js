import { POIS, project } from '../../../shared/geo.js';
import { DUNGEON_GATES, surfaceAt } from '../../../shared/world.js';
import { DUNGEONS } from '../../../shared/dungeons.js';
import { REGIONS } from '../../../shared/constants.js';
import { MOBS, NPCS, QUESTS, ITEMS } from '../../../shared/data/index.js';
import { h, ico, fill } from '../dom.js';
import { iconPath } from '../icons.js';
import { mapArt, fogArt, borderPath, riverPaths, isSeen, RIVERS, MW, MH, SCALE, GEO } from '../mapart.js';
import { T, LANG } from '../../i18n/index.js';
import { questHelp } from '../../core/questhelp.js';

const ICON = { altar: 'skull', barrow: 'tomb', camp: 'camp', ruin: 'ruin', landmark: 'star' };
const AREA = [['ludogorie', 26.75, 43.62], ['danube', 25.15, 43.56], ['balkan', 24.55, 42.83], ['thrace', 25.95, 42.13], ['strandzha', 27.3, 42.12], ['rhodope', 24.75, 41.72], ['rila', 23.45, 42.0], ['coast', 28.12, 42.9]].map(([id, a, b]) => ({ id, ...project(a, b) }));
const FONT = 'Madara, Georgia, serif';
export default {
  id: 'map', title: T('Карта на българските земи'), icon: 'map', cls: 'w-map',
  build(ctx) {
    const { state } = ctx, here = () => surfaceAt(state.pos.x, state.pos.z), cv = h('canvas', { class: 'mapcv', 'aria-label': T('Карта') }), wrap = h('div', { class: 'mapwrap' }, cv), side = h('div', { class: 'mapside scroll' });
    const g = cv.getContext('2d'); let art = null, z = 1, cx = 0, cy = 0, vw = 0, vh = 0, dpr = 1, dirty = true, sel = null, hits = [], fq = null;
    const isKnown = (p) => !!state.me?.discovered?.includes?.(p.id) || isSeen(p.x, p.z);
    const minZ = () => Math.max(Math.min(vw / MW, vh / MH), 0.2), P = (x, zz) => [((x + GEO.width / 2) * SCALE - cx) * z + vw / 2, ((zz + GEO.depth / 2) * SCALE - cy) * z + vh / 2];
    function clamp() { z = Math.max(minZ(), Math.min(5, z)); const hw = vw / 2 / z, hh = vh / 2 / z; cx = hw * 2 >= MW ? MW / 2 : Math.max(hw, Math.min(MW - hw, cx)); cy = hh * 2 >= MH ? MH / 2 : Math.max(hh, Math.min(MH - hh, cy)); }
    function center(x, zz, k) { cx = (x + GEO.width / 2) * SCALE; cy = (zz + GEO.depth / 2) * SCALE; if (k) z = k; clamp(); dirty = true; }
    function size() { const r = wrap.getBoundingClientRect(); if (!r.width) return; vw = r.width; vh = r.height; dpr = Math.min(2, devicePixelRatio || 1); cv.width = vw * dpr; cv.height = vh * dpr; clamp(); dirty = true; }
    function label(t, x, y, px, col, o = {}) { g.font = `${px}px ${FONT}`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; if ('letterSpacing' in g) g.letterSpacing = (o.ls || 0) + 'px'; g.lineWidth = o.w ?? 3.5; g.strokeStyle = o.halo || 'rgba(28,16,6,.85)'; if (o.w !== 0) g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); if ('letterSpacing' in g) g.letterSpacing = '0px'; }
    function icon(id, x, y, s, col, ring) { if (ring) { g.beginPath(); g.arc(x, y, s * 0.78, 0, 7); g.fillStyle = 'rgba(28,16,6,.88)'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = ring; g.stroke(); } g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 512, s / 512); g.fillStyle = col; g.fill(iconPath(id)); g.restore(); }
    /** Поръките: осветени области и номера, същите като в списъка отстрани. */
    function drawQuests() {
      const H = questHelp(), all = H.filter((q) => !fq || q.id === fq);
      for (const q of all) for (const s of q.spots) if (s.r) {
        const [x, y] = P(s.x, s.z), r = Math.max(9, s.r * SCALE * z); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = s.main ? 'rgba(255,196,40,.34)' : 'rgba(255,196,40,.2)'; g.fill(); g.lineWidth = s.main ? 2.6 : 1.5; g.strokeStyle = s.main ? '#fff0a8' : '#ffd23ecc'; g.stroke();
      }
      const put = []; for (const q of [...all].reverse()) for (const s of q.spots.filter((k) => k.main || q.ready)) {
        let [x, y] = P(s.x, s.z); for (const o of put) if (Math.hypot(o[0] - x, o[1] - y) < 22) x = o[0] + 23; put.push([x, y]); badge(q, x, y);
      }
    }
    function badge(q, x, y) {
      g.beginPath(); g.arc(x, y, 12, 0, 7); g.fillStyle = q.ready ? '#2f7d2a' : '#7a1518'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#ffd23e'; g.stroke(); label(q.ready ? '?' : String(q.n), x, y + 1, 17, '#fff6cf', { w: 3 }); hits.push({ q, x, y, r: 14 });
    }
    /** Показва поръката: тя и най-близкото ѝ място, заедно с героя. */
    function focus(id) {
      fq = id; const s = questHelp().find((k) => k.id === id)?.spots[0]; sel = null; info(); if (!s) { dirty = true; return; }
      const dx = Math.abs(s.x - state.pos.x) + 120, dz = Math.abs(s.z - state.pos.z) + 120; center((s.x + state.pos.x) / 2, (s.z + state.pos.z) / 2, Math.min(3.2, vw / (dx * SCALE * 1.25), vh / (dz * SCALE * 1.25)));
    }
    function draw() {
      dirty = false; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = 'high'; g.fillStyle = '#8a7a58'; g.fillRect(0, 0, vw, vh); hits = [];
      if (!art) { label(T('Писарят разгръща картата…'), vw / 2, vh / 2, 20, '#f3e3b8'); return; }
      const [x0, y0] = P(-GEO.width / 2, -GEO.depth / 2); g.drawImage(art, x0, y0, MW * z, MH * z); g.strokeStyle = '#4a2f14'; g.lineWidth = 2; g.strokeRect(x0, y0, MW * z, MH * z);
      if (z > 1.3) { g.strokeStyle = '#4d86a0'; riverPaths(g, P, SCALE * z * 0.9, 1.2); }
      // граница: светъл ореол + шевична пунктирна линия
      borderPath(g, P); g.lineJoin = 'round'; g.strokeStyle = 'rgba(243,227,184,.55)'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#8d1b1f'; g.lineWidth = 2.4; g.setLineDash([9, 5]); g.stroke(); g.setLineDash([]);
      g.imageSmoothingEnabled = true; g.drawImage(fogArt(), x0, y0, MW * z, MH * z);
      const small = vw < 520, reg = Math.max(13, Math.min(30, 17 * z * (small ? 0.85 : 1)));
      for (const a of AREA) { const r = REGIONS[a.id], [x, y] = P(a.x, a.z); g.globalAlpha = 0.85; label(r.name, x, y, reg, '#fff3d0', { ls: reg * 0.16, halo: 'rgba(60,35,12,.55)', w: 3 }); if (z > 0.75) label(T('нива {level}–{level2}', { level: r.level[0], level2: r.level[1] }), x, y + reg * 0.95, Math.max(11, reg * 0.55), '#f3dfae', { halo: 'rgba(60,35,12,.6)', w: 3 }); g.globalAlpha = 1; }
      { const [x, y] = P(2070, 250); label(T('Понт Евксински'), x, y, reg * 0.9, '#d6eaee', { ls: 2, halo: 'rgba(20,50,62,.6)' }); }
      if (z > 1.5) for (const r of RIVERS) { const p = r.points[r.points.length >> 1]; if (!p) continue; const [x, y] = P(p[0], p[1]); label(T(r.name), x, y - 9, 12, '#bfe2ee', { halo: 'rgba(18,48,62,.8)', w: 3 }); }
      const visited = new Set(state.me?.visited || []), placed = [];
      const fits = (x, y, w, hh) => { for (const b of placed) if (Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + hh) / 2) return false; placed.push([x, y, w, hh]); return true; };
      const list = Object.values(POIS).sort((a, b) => (b.kind === 'city') - (a.kind === 'city') || (b.start ? 1 : 0) - (a.start ? 1 : 0) || (b.kind === 'altar') - (a.kind === 'altar'));
      for (const p of list) { const [x, y] = P(p.x, p.z); const s = p.kind === 'city' ? 24 : 17; placed.push([x, y, s, s]); }
      for (const p of list) {
        const [x, y] = P(p.x, p.z); if (x < -40 || y < -40 || x > vw + 40 || y > vh + 40) continue;
        const city = p.kind === 'city', known = city ? visited.has(p.id) : isKnown(p), s = (city ? (p.start ? 24 : 19) : 15) * (small ? 0.9 : 1);
        icon(city ? (p.start ? 'yoke_yi' : p.style === 'bulgar' || p.style === 'slav' ? 'yurt' : 'castle') : ICON[p.kind] || 'star', x, y, s, known ? '#ffe9a8' : '#b9a67c', p === sel ? '#ffffff' : city ? (known ? '#e8b94a' : '#8f7a4c') : p.kind === 'altar' ? '#d23b32' : '#a88a52');
        hits.push({ p, x, y, r: s });
        const px = city ? (small ? 12.5 : 15) : 12, mod = p.modern && p.modern !== p.name ? `(${p.modern})` : '', full = p.name;
        g.font = `${px}px ${FONT}`; const w = g.measureText(full).width + 6, ly = y + s * 0.78 + px * 0.75;
        if ((city || z > 1.15 || p === sel) && (fits(x, ly, w, px - 3) || p === sel)) { label(full, x, ly, px, known ? (city ? '#fff0c2' : '#f0d9a6') : '#e0cfa6'); if (mod && (p === sel || (!small && city) || z > 1.3) && (fits(x, ly + px * 0.9, w, px * 0.7) || p === sel)) label(mod, x, ly + px * 0.95, px * 0.78, '#e6d3a2', { w: 3 }); }
      }
      for (const q of DUNGEON_GATES) { const [x, y] = P(q.x, q.z), d = DUNGEONS[q.id]; if (x < -40 || y < -40 || x > vw + 40 || y > vh + 40) continue; icon('skull', x, y, 17, '#e6c8ff', '#7a3fb0'); if (z > 0.9) label(LANG === 'en' ? d.en : d.name, x, y - 17, 13, '#ecd8ff', { w: 3 }); if (z > 1.15) label(T('подземие · нива {level}–{level2}', { level: d.level[0], level2: d.level[1] }), x, y - 30, 10.5, '#d9bff2', { w: 3 }); }
      drawQuests();
      for (const [gx, gz] of state.me?.graves || []) { const [x, y] = P(gx, gz); g.save(); g.lineCap = 'round'; for (const [w, c] of [[8, '#1a0f07'], [4, '#e9e2d2']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(x, y + 9); g.lineTo(x, y - 11); g.moveTo(x - 7, y - 4); g.lineTo(x + 7, y - 4); g.stroke(); } g.restore(); label(T('Твоят гроб'), x, y + 20, 13, '#fff0c2'); }
      const bind = state.me?.bind; if (bind) { const [x, y] = P(bind.x, bind.z); icon('bed', x, y - 20, 17, '#ffd79a', '#a8662a'); }
      for (const m of state.party || []) { if (m.id === state.me?.id || m.x == null) continue; const mp = surfaceAt(m.x, m.z), [x, y] = P(mp.x, mp.z); g.beginPath(); g.arc(x, y, 6, 0, 7); g.fillStyle = '#5ab0ff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#0c1c2b'; g.stroke(); label(m.name, x, y - 14, 13, '#bfe0ff'); }
      if (state.me) { const me = here(), [x, y] = P(me.x, me.z); g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fillStyle = 'rgba(255,226,130,.28)'; g.fill(); g.rotate(Math.PI - state.pos.yaw); g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fillStyle = '#ffe26b'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#3a1b05'; g.stroke(); g.restore(); }
      // роза на ветровете
      if (!small) { g.save(); g.translate(vw - 54, 64); for (let i = 0; i < 8; i++) { const l = i % 2 ? 17 : 32; g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, -l); g.lineTo(5, -5); g.lineTo(0, 0); g.closePath(); g.fillStyle = '#e8c46a'; g.fill(); g.beginPath(); g.moveTo(0, -l); g.lineTo(-5, -5); g.lineTo(0, 0); g.closePath(); g.fillStyle = '#5b2a16'; g.fill(); } g.restore(); label(T('С'), vw - 54, 17, 15, '#fff0c2'); }
    }
    function select(p) { sel = p; dirty = true; info(); }
    const infoEl = h('div', { class: 'mapinfo', hidden: true }); wrap.append(infoEl);
    const KIND = { city: T('Селище'), altar: T('Свърталище на страшилище'), barrow: T('Могила'), camp: T('Вражи стан'), ruin: T('Руини'), landmark: T('Забележително място') };
    const tap = (k) => { if (!k?.q) return select(k?.p || null); fq = k.q.id === fq ? null : k.q.id; list(); select(null); };
    function info() {
      infoEl.hidden = !sel; if (!sel) return; const boss = sel.boss && MOBS[sel.boss], d = Math.round(Math.hypot(sel.x - here().x, sel.z - here().z));
      fill(infoEl, h('h4', null, sel.name), h('small', null, T('{kind} · днес: {modern}', { kind: KIND[sel.kind], modern: sel.modern })), h('p', null, T('Ниво {level}+ · на {n} м от теб', { level: sel.level || 1, n: d })), boss ? h('p', { class: 'warn' }, T('Тук се призовава {name}.', { name: boss.name })) : null, boss?.offering ? h('p', null, T('Дар: {qty} × {name}', { qty: boss.offering.qty, name: ITEMS[boss.offering.item]?.name || boss.offering.item })) : null, sel.kind === 'city' && !(state.me?.visited || []).includes(sel.id) ? h('p', { class: 'dim' }, T('Стигни пеш, за да можеш после да пътуваш дотук.')) : null);
    }
    const pts = new Map(); let moved = 0, pd = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; pd = 0; });
    cv.addEventListener('pointermove', (e) => {
      const a = pts.get(e.pointerId); if (!a) { const q = hits.find((k) => Math.hypot(k.x - e.offsetX, k.y - e.offsetY) < k.r); cv.style.cursor = q ? 'pointer' : 'grab'; return; }
      const dx = e.offsetX - a[0], dy = e.offsetY - a[1]; moved += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pts.size === 2) { const [p, q] = [...pts.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pd) z *= d / pd; pd = d; } cx -= dx / z / pts.size; cy -= dy / z / pts.size; clamp(); dirty = true;
    });
    const up = (e) => { if (pts.delete(e.pointerId) && moved < 8 && e.type === 'pointerup') tap(hits.filter((k) => Math.hypot(k.x - e.offsetX, k.y - e.offsetY) < Math.max(k.r, 16)).sort((a, b) => Math.hypot(a.x - e.offsetX, a.y - e.offsetY) - Math.hypot(b.x - e.offsetX, b.y - e.offsetY))[0] || null); pd = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const mx = (e.offsetX - vw / 2) / z + cx, my = (e.offsetY - vh / 2) / z + cy, o = z; z *= Math.exp(-e.deltaY * 0.0012); clamp(); cx = mx - (mx - cx) * o / z; cy = my - (my - cy) * o / z; clamp(); dirty = true; }, { passive: false });
    const zb = (k) => () => { z *= k; clamp(); dirty = true; };
    wrap.append(h('div', { class: 'mapbtns' }, h('button', { class: 'ib', onclick: zb(1.4), 'aria-label': T('Приближи') }, ico('plus')), h('button', { class: 'ib', onclick: zb(1 / 1.4), 'aria-label': T('Отдалечи') }, h('b', null, '–')), h('button', { class: 'ib', onclick: () => center(state.pos.x, state.pos.z, Math.max(z, 1.4)), 'aria-label': T('Покажи ме') }, ico('target'))));
    function list() {
      const vis = new Set(state.me?.visited || []), row = (p, ic, c) => h('button', { class: 'maprow' + (c ? '' : ' unk'), onclick: () => { center(p.x, p.z, Math.max(z, 1.5)); select(p); } }, ico(ic), h('span', null, p.name, h('small', null, p.modern)), h('em', null, p.level || 1));
      const all = Object.values(POIS).sort((a, b) => (a.level || 0) - (b.level || 0));
      const H = questHelp(), dist = (d) => T('{n} м', { n: Math.round(d) });
      fill(side, h('h3', null, T('Поръки')), H.length ? H.map((q) => { const d = QUESTS[q.id], s = q.spots[0]; return h('button', { class: 'maprow qrow' + (q.id === fq ? ' on' : ''), onclick: () => { if (fq === q.id) { fq = null; dirty = true; } else focus(q.id); list(); } }, h('i', { class: 'qn' + (q.ready ? ' rd' : '') }, q.ready ? '?' : q.n), h('span', null, d.name, h('small', null, q.ready ? T('Върни се при {name}{name2}', { name: NPCS[d.turnIn]?.name || '', name2: '' }) : s ? (s.raw ? T('Изработва се от: {item} (K)', { item: ITEMS[s.raw].name }) : s.night ? T('Само нощем') : T('Осветено на картата')) : T('Попитай хората в селищата'))), h('em', null, s ? dist(s.d) : '')); }) : h('p', { class: 'dim' }, T('Нямаш поръки. Потърси хора със знак „!“ над главата.')), h('h3', null, T('Селища')), all.filter((p) => p.kind === 'city').map((p) => row(p, vis.has(p.id) ? 'yurt' : 'road', vis.has(p.id))), h('h3', null, T('Страшилища')), all.filter((p) => p.kind === 'altar').map((p) => row(p, 'skull', isKnown(p))), h('h3', null, T('Места')), all.filter((p) => !['city', 'altar'].includes(p.kind)).map((p) => row(p, ICON[p.kind], isKnown(p))));
    }
    const ro = new ResizeObserver(size); ro.observe(wrap); let last = 0, px = 0, pz = 0;
    return {
      el: h('div', { class: 'mapbody' }, wrap, side),
      open(o) { fq = o?.quest || null; list(); size(); z = innerWidth < 620 ? vh / MH : minZ(); center(here().x, here().z); if (fq) focus(fq); mapArt().then((a) => { art = a; dirty = true; }); document.fonts?.load?.('16px Madara').then(() => { dirty = true; }); },
      refresh(k) { if (k.has('visited') || k.has('discovered') || k.has('quests')) list(); if (k.has('graves')) dirty = true; dirty = true; },
      tick() { const t = performance.now(); if (t - last > 300 && (Math.hypot(px - state.pos.x, pz - state.pos.z) > 1.5 || state.party)) { last = t; px = state.pos.x; pz = state.pos.z; dirty = true; } if (dirty && vw) draw(); },
    };
  },
};
