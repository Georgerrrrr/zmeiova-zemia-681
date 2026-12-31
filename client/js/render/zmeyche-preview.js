// Живото змейче в прозореца му: свой малък рендър с готовия модел (models-zmeyche-gotovo.js). Един за цялата игра:
// при затваряне спира, а минута по-късно освобождава видеокартата; бързото отваряне не чака нищо.
import * as THREE from 'three';
import './world-atmo.js';
import { drawPreview } from './models-mat.js';
import { makeSkinned } from './models-rig.js';
import { petState } from './models-zmeyche.js';
import { gotovo, loadGotovo, gotovoGeo, gotovoMaterial, gotovoPose, texReady, tallOf, gord } from './models-zmeyche-gotovo.js';
import { dress } from './models-zmeyche-nakit.js';
import { ETAPI } from '../../../shared/data/zmeyche.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), REST_MS = 60e3, YAW = -0.30;
let one = null;

function make() {
  const canvas = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' }); r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = 1.4;
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30), light = (c, k, x, y, z) => { const l = new THREE.DirectionalLight(c, k); l.position.set(x, y, z); s.add(l); };
  s.add(new THREE.HemisphereLight('#e2dfe6', '#8a5c3c', 0.95)); light('#ffe6c8', 2.7, 1.7, 2.4, 2.8); light('#c8d4f0', 0.5, -2.6, 0.8, 2.0); light('#ff9f55', 2.6, -1.8, 1.8, -2.8); // огън отзад по ръба, като край огнището
  const st = petState(0.4), pts = new Map(); st.calm = true; st.sit = 1;
  let m = null, geo = null, key = '', days = 1, raf = 0, last = 0, on = false, lost = false, slow = false, joy = 0, love = 0, chew = 0, yaw = YAW, lookX = 0, lookY = 0, seen = -1e9, onReady = null, gen = 0, moved = 0, tap = null, headroom = null, vd = gotovo, opt = null;
  async function build(o) {
    const my = ++gen, e0 = stage(), g = await loadGotovo(e0 >= 5 ? gord : gotovo) || await loadGotovo(), lod = o.quality === 'low' || o.small ? 1 : 0, half = o.quality === 'medium'; if (my !== gen) return;
    if (!g) throw new Error('няма модел'); await Promise.race([texReady(lod, half, g), new Promise((ok) => setTimeout(ok, 6000))]); if (my !== gen) return; const src = gotovoGeo(lod, g); vd = g;
    if (m) { s.remove(m.mesh); m.dispose(); geo.dispose(); }
    geo = new THREE.BufferGeometry(); geo.userData = src.userData; for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]); geo.setIndex(src.index); // своя обвивка: рисуваната част и освобождаването не пипат модела в света
    m = makeSkinned(geo, g.def, gotovoMaterial(o.tint, lod, false, half, g), 2.2, 0.8); s.add(m.mesh); shell();
  }
  /** Черупката на главата е само първия ден, както в света. */
  const stage = () => Object.values(ETAPI).reduce((a, e) => (days >= e.day ? Math.max(a, e.stage) : a), 0), shell = () => { if (geo) geo.setDrawRange(0, days > 1 ? geo.userData.shell : Infinity); };
  /** Леко отгоре, от очите на героя; top: колко точки отгоре са за името. */
  function aim(hh, over) { const half = Math.tan(cam.fov * Math.PI / 360), top = Math.min(hh * 0.4, over), e = st.et, need = 1.012 * tallOf(e, vd === gord) * (1 + 0.05 * e) * hh / (hh - top), H = Math.max(need, 1.72 * (1 + 0.075 * e) / cam.aspect), d = H / (2 * half), y = (vd === gord ? -0.46 : -0.16) + H / 2 - (H - need) * 0.35; cam.position.set(0, y + d * 0.36, d * 0.94); cam.lookAt(0, y, 0); }
  /** Снимка n×n с прозрачен фон за картичката или null, ако моделът още не е тук. */
  function shot(n) {
    if (!m || lost) return null; const pr = r.getPixelRatio(), c = document.createElement('canvas'); c.width = c.height = n; const p = petState(0.4); p.calm = true; p.sit = 1; p.blinkT = 9; p.look = 9; p.lookY = 0.16; p.joy = 0.12; p.et = st.et = stage(); for (let i = 0; i < 40; i++) gotovoPose(m.pose, p, 0.03);
    m.pose.solve(); m.flush(); m.mesh.rotation.y = YAW; r.setPixelRatio(1); r.setSize(n, n, false); cam.aspect = 1; cam.updateProjectionMatrix(); aim(n, 0); drawPreview(r, () => r.render(s, cam)); c.getContext('2d').drawImage(canvas, 0, 0); r.setPixelRatio(pr); canvas.width = 1; return c;
  }
  function loop(t) {
    if (!on) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (t - last) / 1000); if (dt < (slow ? 0.030 : 0.014)) return; last = t; const w = canvas.clientWidth, hh = canvas.clientHeight; if (lost || !m || !w || !hh) return;
    const pr = r.getPixelRatio(); if (Math.abs(canvas.width - w * pr) > 1 || Math.abs(canvas.height - hh * pr) > 1) { r.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix(); }
    joy = Math.max(0, joy - dt); love = Math.max(0, love - dt); chew = Math.max(0, chew - dt); if (!pts.size) yaw = damp(yaw, YAW, 1.2, dt);
    const near = t - seen < 2500; st.lookY = damp(st.lookY, clamp((near ? lookX * 0.8 : 0) - yaw * 0.7, -0.9, 0.9), 5, dt); st.lookP = damp(st.lookP, near ? clamp(lookY * 0.3 - 0.10, -0.35, 0.25) : -0.10, 5, dt);
    st.joy = damp(st.joy, joy > 0 ? 0.6 : love > 0 ? 0.3 : 0, 7, dt); st.sit = damp(st.sit, joy > 0 ? 0 : 1, 4, dt); st.lean = damp(st.lean || 0, love > 0 ? 1 : 0, 5, dt); st.open = chew > 0 ? 0.5 + 0.5 * Math.sin(t / 70) : damp(st.open, 0, 9, dt);
    const e = stage(), me = globalThis.__game?.state?.me?.zmeyche; st.et = damp(st.et, e, 2.5, dt); dress(m, e, me?.nakit || null, m.mesh.material, vd); gotovoPose(m.pose, st, dt); m.pose.solve(); m.flush(); m.mesh.rotation.y = yaw;
    aim(hh, headroom ? headroom() : 0); /* леко отгоре, от очите на героя */ drawPreview(r, () => r.render(s, cam)); if (onReady) { const f = onReady; onReady = null; f(); }
  }
  // ---------- ръката: поглед след нея, завъртане с влачене, докосване = погалване ----------
  const at = (e) => { const b = canvas.getBoundingClientRect(); lookX = clamp(((e.clientX - b.left) / b.width - 0.5) * 2, -1, 1); lookY = clamp(((e.clientY - b.top) / b.height - 0.45) * 2, -1, 1); seen = performance.now(); };
  canvas.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, e.clientX); moved = 0; try { canvas.setPointerCapture(e.pointerId); } catch { /* */ } at(e); });
  canvas.addEventListener('pointermove', (e) => { at(e); const x = pts.get(e.pointerId); if (x == null) return; const dx = e.clientX - x; moved += Math.abs(dx); pts.set(e.pointerId, e.clientX); if (moved > 8) yaw = clamp(yaw + dx * 0.011, -2.6, 2.6); });
  canvas.addEventListener('pointerup', (e) => { if (pts.delete(e.pointerId) && moved < 9) tap?.(e); }); canvas.addEventListener('pointercancel', (e) => pts.delete(e.pointerId));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); canvas.addEventListener('webglcontextrestored', () => { lost = false; });
  return {
    canvas, days(n) { if (n !== days) { const a = stage() >= 5; days = n; shell(); if (stage() >= 5 !== a && opt) build(opt).catch(() => {}); } },
    start(o) {
      on = true; slow = o.quality !== 'high' && o.quality !== 'ultra'; tap = o.onTap; headroom = o.headroom; onReady = o.onReady; days = o.days; opt = o; yaw = YAW; r.setPixelRatio(Math.min(o.quality === 'low' ? 1 : 1.75, devicePixelRatio || 1));
      const k = [o.tint, o.quality, !!o.small, stage() >= 5].join(); if (k !== key) { key = k; build(o).catch((e) => { key = ''; console.warn('Змейче', e.message); }); } else shell(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    },
    stop() { on = false; pts.clear(); cancelAnimationFrame(raf); canvas.remove(); },
    shot, act(k) { if (k === 'gali') love = Math.max(love, 2.6); else if (k === 'hrani') chew = 1.5; else joy = 1.9; },
    free() { gen++; if (m) { m.dispose(); geo.dispose(); } r.dispose(); r.forceContextLoss(); },
  };
}
/** Отваря змейчето в кутията box. o: tint, days, quality, small (телефон), onTap(e), onReady(), headroom(): колко точки отгоре са за името. */
export function zmeychePreview(box, o) {
  if (one) clearTimeout(one.t); else one = { v: make(), t: 0 }; const mine = one, v = mine.v; box.append(v.canvas); v.start(o);
  return { act: v.act, shot: v.shot, days: v.days, dispose() { v.stop(); mine.t = setTimeout(() => { if (one === mine) one = null; v.free(); }, REST_MS); } };
}
