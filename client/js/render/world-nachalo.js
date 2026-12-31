// Първите 30 минути: огньовете по вала, пламтящите стрели, факлите на ромейския флот, крайният огън, мъглата и топлината над гнездото.
// Обсадата зад вала е по изворите; светлината на Ребрата и гнездото са измислени. Всичко е само за окото: без твърди неща и без промяна на терена.
// Нощното зависи от часа на небето (uNight). Сиянията и мъглата са едно рисуване, стрелите също; пламъците са общите на селищата (towns.addFx).
import * as THREE from 'three';
import { heightAt, waterAt, TOWN_LAYOUT } from '../../shared/world.js';
import { POIS } from '../../shared/geo.js';
import { OGAN } from '../../shared/nachalo.js';
import { GNEZDO, spineZ } from '../../shared/rebra.js';
import { rng, noise2 } from '../../shared/noise.js';
import { GB } from './world-geo.js';
import { U } from './world-atmo.js';
import { UDAR } from './world-udar.js';
import { tagVariants } from './hd-mats.js';
import { isHigh, baseQuality } from '../core/quality.js';

const O = POIS.ongal, V = POIS.ongal_val, TAU = Math.PI * 2, WALL = TOWN_LAYOUT.filter((p) => p.poi === 'ongal_val' && p.t === 'palisade'), SHIPS = TOWN_LAYOUT.filter((p) => p.poi === 'romei_stan' && p.t === 'ship');

// ---------- вал: железни кошове с огън над коловете, през един сегмент
const BASKETS = WALL.filter((p) => Math.round((p.x - V.x + 900) / 9) % 2 === 0).map((p) => ({ x: p.x + 4.4, z: p.z - 0.75, y: heightAt(p.x + 4.4, p.z - 0.75) }));
function valGeo(low) {
  const g = new GB(), R = rng(6811), n = low ? 5 : 8; for (const b of BASKETS) {
    const h = 5.35 + R() * 0.3; b.top = b.y + h; g.push(b.x - V.x, b.y, b.z - V.z, R() * 6, 0, (R() - 0.5) * 0.05); g.mat('bark', '#8a6648', 0, 0.5).cyl(0.11, 0.075, h - 0.1, n, 0, -0.3, 0, { uv: 1 });
    g.mat('marble', '#3c3732', 0, 0.5).lathe([[0.05, h - 0.35], [0.24, h - 0.2], [0.34, h + 0.06], [0.29, h + 0.06], [0.2, h - 0.08]], n); g.mat('rockface', '#ff5a14', 1, 1).rock(0.22, 0.1, 0.22, R, { y: h, det: 0 }); g.pop();
  } return g.build();
}
// ---------- крайният огън: камъни, жарава, трупи за сядане и кожи; всичко е ниско и до 5.5 м, наоколо е открито за битка и за кацане
const POLES = [0.55, 1.75, 3.0, 4.15, 5.4].map((a) => { const x = OGAN.x + Math.sin(a) * 12.4, z = OGAN.z + Math.cos(a) * 12.4; return { x, z, y: heightAt(x, z) }; });
function hide(g, x, z, rx, rz, yaw, col, R, n) { // кожа, легнала по земята: неправилен край, шийка и лапи
  const y0 = heightAt(OGAN.x, OGAN.z), c = Math.cos(yaw), s = Math.sin(yaw), s0 = R() * 9, H = (px, pz, up) => heightAt(OGAN.x + px, OGAN.z + pz) - y0 + up, at = (a, k) => { const paw = 1 + 0.24 * Math.max(0, Math.cos(a * 4 + 0.8)) ** 5 + 0.09 * Math.sin(a * 5 + s0) + 0.05 * Math.sin(a * 9 + s0 * 2), u = Math.sin(a) * rx * paw * k, v = Math.cos(a) * rz * paw * k; return [x + u * c + v * s, z - u * s + v * c]; };
  g.mat('hide', col, 0, 0.8); const rows = []; for (const [k, up, m] of [[0, 0.075, 1.12], [0.45, 0.07, 1.08], [0.8, 0.06, 0.94], [1, 0.045, 0.72], [1.02, -0.06, 0.5]]) { const row = []; for (let i = 0; i <= n; i++) { const [px, pz] = at(i / n * TAU, k), b = 0.02 * Math.sin(px * 7 + pz * 5); row.push(g.vert(px, H(px, pz, up + b), pz, 0, 1, 0, px * 0.8, pz * 0.8, m * (0.82 + 0.3 * Math.max(0, 1 - Math.abs(Math.sin(i / n * Math.PI * 2)) * 1.4) * (k < 0.9 ? 1 : 0.3) + 0.14 * noise2(px * 6 + s0, pz * 6)))); } rows.push(row); }
  for (let j = 1; j < rows.length; j++) for (let i = 0; i < n; i++) g.i.push(rows[j - 1][i], rows[j][i], rows[j][i + 1], rows[j - 1][i], rows[j][i + 1], rows[j - 1][i + 1]);
}
function oganGeo(low) {
  const g = new GB(), R = rng(6812), y0 = heightAt(OGAN.x, OGAN.z), H = (x, z) => heightAt(OGAN.x + x, OGAN.z + z) - y0;
  for (let i = 0; i < 16; i++) { const a = (i + R() * 0.4) / 16 * TAU, r = 1.42 + R() * 0.14, k = 0.21 + R() * 0.13, x = Math.sin(a) * r, z = Math.cos(a) * r; g.mat('rockface', R() < 0.4 ? '#8d837a' : '#a59c92', 0, 0.6).rock(k * 1.2, k * 0.85, k, R, { x, z, y: H(x, z) + 0.08, det: low ? 0 : 1 }); }
  { const n = low ? 16 : 40, rows = [], K = low ? [0, 0.3, 0.55, 0.8, 1.05, 1.3] : [0, 0.16, 0.3, 0.44, 0.58, 0.72, 0.86, 1, 1.15, 1.3], hill = (r) => 0.035 + 0.075 * Math.exp(-(((r - 0.62) / 0.34) ** 2)) - 0.02 * Math.max(0, r - 1.1) / 0.2; for (let j = 0; j < K.length; j++) { const row = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, r = K[j], x = Math.sin(a) * r, z = Math.cos(a) * r, q = noise2(x * 9 + 7, z * 9), e = noise2(x * 3 + 2, z * 3 + 5), hot = r > 0.36 && r < 1.1 ? Math.max(0, q * 0.9 + e * 0.5 - 0.12) : 0; g.mat('sand', r < 0.36 ? '#35322f' : hot > 0.2 ? '#4a2014' : q > 0 ? '#25211f' : '#191615', Math.min(0.22, hot * 0.4), 2); row.push(g.vert(x, H(x, z) + hill(r) + (i % n ? q * 0.022 : 0), z, 0, 1, 0, x, z)); } rows.push(row); } // леглото на яйцето: топла пепел, а жаравата е около него
    for (let j = 1; j < K.length; j++) for (let i = 0; i < n; i++) g.i.push(rows[j - 1][i], rows[j][i], rows[j][i + 1], rows[j - 1][i], rows[j][i + 1], rows[j - 1][i + 1]); }
  for (let i = 0, N = low ? 36 : 170; i < N; i++) { const a = R() * TAU, r = 0.40 + 0.66 * R() ** 0.8, x = Math.sin(a) * r, z = Math.cos(a) * r, k = 0.012 + R() * R() * 0.026, h = R(); g.mat('sand', h < 0.45 ? '#2a2321' : h < 0.85 ? '#a8380e' : '#e0701c', h < 0.45 ? 0 : 0.15 + 0.35 * R(), 1).rock(k * 1.3, k * 0.7, k, R, { x, z, y: H(x, z) + 0.045 + 0.075 * Math.exp(-(((r - 0.62) / 0.34) ** 2)), det: 0 }); } // дребни въглени в меката пепел
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + (R() - 0.5) * 0.3, r0 = 0.56 + R() * 0.12, r1 = 1.25 + R() * 0.3, b = a + (R() - 0.5) * 0.5; if (a > 3.7 || a < 0.3) continue; /* откъм юртите: чисто за сцената с излюпването */ g.mat('bark', '#2c2320', 0, 0.6).beam([Math.sin(a) * r0, 0.1, Math.cos(a) * r0], [Math.sin(b) * r1, 0.3 + R() * 0.1, Math.cos(b) * r1], 0.07, 0.085, low ? 5 : 7); g.mat('sand', '#8a2c0c', 0.3, 1).rock(0.03, 0.025, 0.03, R, { x: Math.sin(a) * r0, z: Math.cos(a) * r0, y: 0.1, det: 0 }); }
  for (const [a, l] of [[0.75, 2.5], [2.05, 2.8], [3.5, 2.4], [5.65, 2.2]]) { // трупи за сядане; откъм юртите е отворено
    const x = Math.sin(a) * 4.5, z = Math.cos(a) * 4.5, y = H(x, z); g.push(x, y, z, a + Math.PI / 2); g.push(0, 0.24, 0, 0, Math.PI / 2, 0).mat('bark', '#a07c5a', 0, 0.5).cyl(0.27, 0.24, l, low ? 7 : 11, 0, -l / 2, 0, { uv: 2, ao: 1 }); for (const s of [-1, 1]) g.push(0, s * l / 2, 0, 0, s < 0 ? Math.PI : 0).mat('planks', '#e0b888', 0, 1.6).cyl(0.25, 0.25, 0.012, low ? 7 : 11, 0, 0, 0).pop(); g.pop(); g.pop();
  }
  const hn = low ? 14 : 28; for (const [a, r, rx, rz, c] of [[0.2, 2.75, 0.75, 1.0, '#5c4230'], [1.35, 2.9, 0.85, 1.1, '#cfc4ae'], [2.75, 2.8, 0.75, 0.95, '#3f3028'], [4.2, 2.7, 0.8, 1.15, '#7d5c40'], [5.2, 3.0, 0.7, 0.95, '#b5a084']]) hide(g, Math.sin(a) * r, Math.cos(a) * r, rx, rz, a + Math.PI / 2 + (R() - 0.5) * 0.5, c, R, hn);
  { const x = 2.05, z = -1.75, y = H(x, z); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; g.mat('logs', '#7a5a3e').beam([x + Math.sin(a) * 0.62, y - 0.05, z + Math.cos(a) * 0.62], [x - Math.sin(a) * 0.06, y + 1.35, z - Math.cos(a) * 0.06], 0.035, 0.028, 5); } g.mat('marble', '#3a3632', 0, 0.5).beam([x, y + 1.28, z], [x, y + 0.75, z], 0.012, 0.012, 4).lathe([[0.02, 0.32], [0.2, 0.36], [0.27, 0.52], [0.24, 0.7], [0.27, 0.76], [0.23, 0.76]].map(([r, h]) => [r, h + y]), low ? 8 : 14, x, 0, z); }
  { const x = 0.4, z = 5.7, y = H(x, z); for (let i = 0; i < 9; i++) { const k = i < 4 ? 0 : i < 7 ? 1 : 2, u = (i - [0, 4, 7][k] - [1.5, 1, 0.5][k]) * 0.27; g.push(x + u * 0.7, y + 0.12 + k * 0.23, z + u * 0.7, -Math.PI / 4 + Math.PI / 2 + (R() - 0.5) * 0.12, Math.PI / 2).mat('bark', '#8d6b4e', 0, 0.6).cyl(0.13, 0.12, 1.2, 7, 0, -0.6, 0, { uv: 1 }); g.push(0, 0.6, 0).mat('planks', '#d8b48a', 0, 2).cyl(0.115, 0.115, 0.01, 7, 0, 0, 0).pop(); g.pop(); } } // дърва
  for (const p of POLES) { g.push(p.x - OGAN.x, p.y - y0, p.z - OGAN.z, R() * 6, 0, (R() - 0.5) * 0.08); g.mat('bark', '#8a6648', 0, 0.5).cyl(0.075, 0.055, 2.3, 6, 0, -0.2, 0, { uv: 1 }); g.mat('cloth', '#5a4632', 0, 1).cyl(0.09, 0.12, 0.34, 7, 0, 2.0, 0); g.mat('rockface', '#ff5a14', 1, 1).cyl(0.09, 0.1, 0.05, 7, 0, 2.33, 0); g.pop(); }
  return g.build();
}

// ---------- сияния, петна светлина по земята, зарево и мъгла: едно рисуване; петната по земята са второ
const HALO = 0, POOL = 1, MIST = 2, WATER = 3, SKY = 4;
function glows() {
  const R = rng(6813), L = [], add = (k, x, y, z, s, c, a = 1) => { const q = new THREE.Color(c); L.push([x, y, z, s, q.r * a, q.g * a, q.b * a, k]); }, F = '#ff8a34';
  for (const b of BASKETS) { add(HALO, b.x, b.top + 0.35, b.z, 3.4, F, 0.5); add(POOL, b.x, b.y + 0.35, b.z - 2.2, 7, F, 0.34); add(POOL, b.x, heightAt(b.x, b.z + 5) + 0.3, b.z + 5, 7, F, 0.26); }
  for (const p of POLES) add(HALO, p.x, p.y + 2.5, p.z, 1.9, F, 0.45); add(HALO, OGAN.x, heightAt(OGAN.x, OGAN.z) + 1.1, OGAN.z, 6, F, 0.12); add(POOL, OGAN.x, heightAt(OGAN.x, OGAN.z) + 0.25, OGAN.z, 10, F, 0.17);
  for (const s of SHIPS) { const w = Math.max(0, waterAt(s.x, s.z)), c = Math.cos(s.rot), n = Math.sin(s.rot); for (const [d, h, k] of [[7.2, 3.1, 1], [-7.2, 3.1, 1], [0.6, 9.4, 0.8]]) { const x = s.x + n * d, z = s.z + c * d; add(HALO, x, w + h, z, 5.5 * k, F, 0.95); add(WATER, x, w + 0.08, z, 5 * k, F, 0.5); } }
  // зарево над ромейския бряг и опожарената тръстика: личи над коловете на вала
  const T = POIS.ongal_trastika, B = POIS.romei_stan; add(SKY, B.x, 9, B.z + 26, 105, '#ff7a30', 0.1); add(SKY, B.x - 95, 7, B.z - 5, 70, '#ff7a30', 0.08); add(SKY, T.x + 5, 8, T.z + 14, 72, '#ff7428', 0.12);
  // мъглата тръгва рядка от брега и се сгъстява към гнездото; осветена е отвътре
  for (let i = 0; i < 40; i++) { const u = 150 + (i % 20) / 20 * 108 + (R() - 0.5) * 5, x = O.x + u, near = Math.exp(-(((x - GNEZDO.x) / 26) ** 2)), side = i % 2 ? 1 : -1, z = spineZ(x) + side * (7 + R() * 15) - near * 8; add(MIST, x, Math.max(0, waterAt(x, z)) + 0.9 + R() * 0.7, z, 11 + R() * 7, near > 0.45 ? '#7fd8b4' : '#4f9fae', 0.05 + near * 0.075); }
  add(HALO, GNEZDO.x, GNEZDO.y + 0.9, GNEZDO.z, 10, '#ff8a3a', 0.42); add(POOL, GNEZDO.x, GNEZDO.y + 0.2, GNEZDO.z, 3.2, '#ff7a2a', 0.42);
  return L;
}
/** Кръгло петно светлина, което приляга по терена: решетка с височините му, без режещи ръбове. */
const LIGHT = /* glsl */`void light(vec3 c, float a, float k){ // топло върху синьо: покрива малко, вместо само да събира, иначе нощното небе порозовява
  #ifdef TONE_MAPPING
    float t = max(c.r, max(c.g, c.b)), m = pow(t * a, 0.68); gl_FragColor = vec4(pow(c / max(t, 1e-4), vec3(0.4545)) * m * 0.95, min(m * k * 0.8, 0.85));
  #else
    gl_FragColor = vec4(c * a, min(max(c.r, max(c.g, c.b)) * a * k, 0.85));
  #endif
}`;
const BLEND = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
function poolMesh(L) {
  const N = 8, p = [], q = [], c = [], ix = []; for (const [x, y, z, s, r, g, b] of L) { const o = p.length / 3, flat = y > 4.9 && Math.abs(x - GNEZDO.x) < 1; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = j / N * 2 - 1; p.push(x + u * s, flat ? y : heightAt(x + u * s, z + v * s) + 0.12, z + v * s); q.push(u, v, (x * 0.37 + z * 0.71) % 1); c.push(r, g, b); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = o + j * (N + 1) + i, d = a + N + 1; ix.push(a, d, d + 1, a, d + 1, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: U, vertexShader: 'attribute vec3 aQ, aC; uniform float uTime, uNight; varying vec2 vQ; varying vec3 vC; void main(){ vQ = aQ.xy; vC = aC * uNight * (0.88 + 0.08 * sin(uTime * 9.0 + aQ.z * 50.0) + 0.06 * sin(uTime * 17.0 + aQ.z * 31.0)); vec4 e = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * e; e.xyz *= 1.0 - min(0.9 / length(e.xyz), 0.2); vec4 n = projectionMatrix * e; gl_Position.z = n.z / n.w * gl_Position.w; }',
    fragmentShader: 'precision highp float; varying vec2 vQ; varying vec3 vC; ' + LIGHT + ' void main(){ float a = max(1.0 - length(vQ), 0.0); a = a * a * (3.0 - 2.0 * a) * 0.8; if (a < 0.002) discard; light(vC, a, 0.5); }' }));
  m.renderOrder = 7; m.name = 'nachalo-pool'; return m;
}
const GV = /* glsl */`attribute vec4 iG, iH; uniform float uTime, uNight; varying vec2 vQ; varying vec3 vC; varying float vK; ${UDAR}
void main(){ vec2 q = position.xy; float s = iG.w, k = iH.w, h = fract(iG.x * 0.37 + iG.z * 0.71), d = distance(cameraPosition, iG.xyz); vK = k; vQ = q; vec3 w = iG.xyz, r = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - w)), up = normalize(cross(cameraPosition - w, r));
  float f = 0.88 + 0.08 * sin(uTime * 9.0 + h * 50.0) + 0.06 * sin(uTime * 17.0 + h * 31.0), a = uNight * f;
  if (k < 0.5) { w += (r * q.x + up * q.y) * s; a *= smoothstep(1.5, 9.0, d); }
  else if (k < 2.5) { w.x += sin(uTime * 0.05 + h * 40.0) * 5.0; w += r * q.x * s + vec3(0.0, q.y * s * 0.2, 0.0); a = max(uNight, 0.0) * smoothstep(9.0, 26.0, d) * (0.8 + 0.2 * sin(uTime * 0.5 + h * 30.0)); if (uPat.x > 0.0) a *= mix(1.0, mix(1.5, 0.35, udar(iG.x)), uPat.x); }
  else if (k < 3.5) { vec3 v = normalize(vec3(cameraPosition.x - w.x, 0.0, cameraPosition.z - w.z)); w += r * q.x * s * 0.16 + v * (q.y * 0.5 + 0.5) * s * 2.2; a *= 0.8 + 0.2 * sin(uTime * 3.0 + h * 9.0); }
  else { w += r * q.x * s + vec3(0.0, q.y * s * 0.3, 0.0); a = uNight * (0.86 + 0.1 * sin(uTime * 1.7 + h * 9.0) + 0.06 * sin(uTime * 4.1)) * smoothstep(40.0, 110.0, d); }
  vC = iH.rgb * a; gl_Position = a < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0); if (k < 0.5 && a >= 0.004) { vec4 n = projectionMatrix * viewMatrix * vec4(w + (cameraPosition - w) / d * min(min(s * 0.45, 2.6), d * 0.4), 1.0); gl_Position.z = n.z / n.w * gl_Position.w; } }`; // сиянието не се реже от земята под него
const GF = /* glsl */`precision highp float; varying vec2 vQ; varying vec3 vC; varying float vK; uniform float uTime; uniform sampler2D uNoise;
${LIGHT}
void main(){ float r = length(vQ), a = max(1.0 - r, 0.0); if (a <= 0.0) discard; if (vK < 0.5) a = a * a * 0.45 + pow(a, 7.0) * 1.6; else { float n = texture2D(uNoise, vQ * vec2(0.35, 0.12) + vC.rg * 3.0 + uTime * 0.004).r; a = a * a * (3.0 - 2.0 * a) * mix(1.0, smoothstep(0.25, 0.75, n) * 1.5, vK < 2.5 ? 0.8 : 0.35); }
  light(vC, a, vK < 0.5 ? 0.35 : vK > 1.5 && vK < 2.5 ? 0.6 : 0.9);
}`;
function glowMesh(noiseTex, L) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iG', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((q) => q.slice(0, 4))), 4)); g.setAttribute('iH', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap((q) => q.slice(4))), 4)); g.instanceCount = L.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: GV, fragmentShader: GF, uniforms: { ...U, uNoise: { value: noiseTex } }, ...BLEND })); m.frustumCulled = false; m.renderOrder = 7; m.name = 'nachalo-glow'; return m;
}

// ---------- пламтящи стрели: залп отвън, после отговор отвътре; забитата още гори малко
const PERIOD = 17, FLY = 3.1;
const AV = /* glsl */`attribute vec3 iA, iB; attribute vec2 iT; uniform float uTime, uNight; varying vec2 vQ; varying float vA;
vec3 at(float t){ vec3 p = mix(iA, iB, t); p.y += 4.0 * iT.y * t * (1.0 - t); return p; }
void main(){ float c = mod(uTime - iT.x, ${PERIOD}.0), t = c / ${FLY}, h = fract(iT.x * 7.3); vQ = position.xy; vec3 w; if (t < 1.0) { // опашката е пътят отпреди миг
    vec3 p = at(t), b = at(max(t - 0.095, 0.0)), m = mix(b, p, position.y * 0.5 + 0.5), e = normalize(cross(p - b + vec3(0.0, 1e-3, 0.0), cameraPosition - m)); float d = distance(cameraPosition, m); w = m + e * position.x * (0.15 + d * 0.0016) * (0.25 + 0.75 * (position.y * 0.5 + 0.5)); vA = uNight * smoothstep(0.0, 0.05, t); }
  else { float g = (c - ${FLY}) / 5.0, s = (0.55 + 0.12 * sin(uTime * 13.0 + h * 40.0)) * (1.0 - g); vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - iB)); w = iB + r * position.x * s + vec3(0.0, (position.y * 0.8 + 0.7) * s, 0.0); vA = -uNight * (1.0 - g); }
  gl_Position = abs(vA) < 0.004 || t > 2.55 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
const AF = /* glsl */`precision highp float; varying vec2 vQ; varying float vA; void main(){ float a; vec3 c; if (vA > 0.0) { float y = vQ.y * 0.5 + 0.5; a = (1.0 - vQ.x * vQ.x) * y * y; c = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.75, 0.35), y * y * y) * 1.7; } else { float r = length(vQ); a = max(1.0 - r, 0.0); a *= a; c = vec3(1.0, 0.42, 0.1) * 1.3; }
  gl_FragColor = vec4(c * a * abs(vA), 1.0); if (a < 0.004) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function arrowMesh(n) {
  const R = rng(6814), A = [], B = [], T = []; for (let i = 0; i < n; i++) { const out = i % 3 === 2, k = Math.floor(i / 6), x = V.x - 62 + (k % 3) * 42 + R() * 46, za = V.z + 74 + R() * 24, zb = V.z - 8 - R() * 26, x1 = x + (R() - 0.5) * 14, a = [x, heightAt(x, za) + 1.7, za], b = [x1, heightAt(x1, zb) + 0.05, zb]; if (out) { b[2] = V.z + 34 + R() * 44; b[1] = heightAt(x1, b[2]) + 0.05; a[2] = V.z - 3 - R() * 5; a[1] = heightAt(x, a[2]) + 1.7; }
    A.push(...a); B.push(...b); T.push((k % 3) * 5.4 + (out ? 2.6 : 0) + R() * 0.9 + 0.01, 13 + R() * 7); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 3)); g.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(T), 2)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: AV, fragmentShader: AF, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.frustumCulled = false; m.renderOrder = 8; m.name = 'nachalo-streli'; return m;
}

export { LIGHT, BLEND, HALO, POOL, glowMesh, poolMesh };
export function createNachalo({ scene, noiseTex, towns }) {
  let q = 'medium', mat = null, on = null;
  const drop = () => { if (!on) return; on.pool.material.dispose(); for (const m of [on.val, on.ogan, on.glow, on.pool, on.arrows]) { scene.remove(m); m.geometry.dispose(); } on.glow.material.dispose(); on.arrows.material.dispose(); on = null; };
  function build() {
    const low = baseQuality(q) === 'low', vg = valGeo(low), L = glows(), solid = (g, x, y, z, name) => { const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); m.name = name; tagVariants(g, isHigh(q)); scene.add(m); return m; };
    const o = { val: solid(vg, V.x, 0, V.z, 'nachalo-val'), ogan: solid(oganGeo(low), OGAN.x, heightAt(OGAN.x, OGAN.z), OGAN.z, 'nachalo-ogan'), glow: glowMesh(noiseTex, L.filter((q) => q[7] !== POOL)), pool: poolMesh(L.filter((q) => q[7] === POOL)), arrows: arrowMesh(low ? 18 : 48) }; scene.add(o.glow, o.pool, o.arrows);
    // отрицателен размер = гори само нощем (world-towns.js)
    const oy = heightAt(OGAN.x, OGAN.z), R = rng(6815), ring = [0.75, 1.55, 2.3, 3.2].map((a, i) => [OGAN.x + Math.sin(a) * 1.12, oy + 0.08, OGAN.z + Math.cos(a) * 1.12, i === 1 || i === 2 ? 0.4 : 0.3, 99, false]); /* откъм юртите няма пламъци: оттам гледа сцената с излюпването */
    towns.addFx('nachalo-ogan', { x: OGAN.x, z: OGAN.z, r: 14, fires: [...ring, ...POLES.map((p) => [p.x, p.y + 2.3, p.z, -0.42, 9, false])], smokes: [[OGAN.x, oy + 1.4, OGAN.z, 0.8]] });
    const reeds = []; for (let i = 0; i < 16; i++) { const t = i < 7, a = R() * TAU, r = 8 + R() * 24, x = t ? POIS.ongal_trastika.x + Math.sin(a) * r : V.x - 50 + (i - 7) * 17 + R() * 9, z = t ? POIS.ongal_trastika.z + Math.cos(a) * r : V.z + 26 + R() * 40, y = heightAt(x, z); if (waterAt(x, z) < y) reeds.push([x, y + 0.05, z, -(0.8 + R() * 0.8), 14, false]); } // опожарената тръстика и стрелите, подпалили тревата отвън
    towns.addFx('nachalo-val', { x: V.x + 20, z: V.z, r: 90, fires: [...BASKETS.map((b) => [b.x, b.top, b.z, -0.95, 17, false]), ...reeds], smokes: reeds.filter((_, i) => i % 2 === 0).map((f) => [f[0], f[1] + 1.2, f[2], -1.5]) });
    towns.addFx('nachalo-flot', { x: POIS.romei_stan.x, z: POIS.romei_stan.z + 60, r: 80, fires: SHIPS.flatMap((s) => [7.2, -7.2].map((d) => [s.x + Math.sin(s.rot) * d, Math.max(0, waterAt(s.x, s.z)) + 2.7, s.z + Math.cos(s.rot) * d, -0.7, 12, false])), smokes: [] });
    towns.addFx('nachalo-gnezdo', { x: GNEZDO.x, z: GNEZDO.z, r: 6, fires: [[GNEZDO.x - 1.5, GNEZDO.y + 0.02, GNEZDO.z - 1.35, 0.22, 5, false], [GNEZDO.x + 1.45, GNEZDO.y + 0.02, GNEZDO.z + 0.35, 0.15, 5, false]], smokes: [[GNEZDO.x - 0.9, GNEZDO.y + 0.25, GNEZDO.z - 1.2, 0.3], [GNEZDO.x + 1.2, GNEZDO.y + 0.2, GNEZDO.z + 0.6, 0.24]] });
    return o;
  }
  return {
    setQuality(nq, m) { const re = on && baseQuality(nq) !== baseQuality(q); q = nq; mat = m; if (re) drop(); if (on) for (const o of [on.val, on.ogan]) { o.material = m; tagVariants(o.geometry, isHigh(q)); } },
    update(foc) {
      const dv = Math.hypot(foc.x - V.x, foc.z - V.z); if (!on && dv < 620) on = build(); if (!on) return; const n = U.uNight.value > 0.02;
      on.val.visible = dv < 420; on.ogan.visible = Math.hypot(foc.x - OGAN.x, foc.z - OGAN.z) < 240; on.glow.visible = n && dv < 760; on.pool.visible = n && dv < 420; on.arrows.visible = n && dv < 380;
    },
  };
}
