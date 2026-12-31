// Земята, гледана отгоре: ниви и пътища с остри граници, смятани за всеки пиксел, а не по върховете на мрежата;
// храсти и корони със сянка, ясни петна от суха и сочна трева. Отблизо нищо не се сменя: слоят идва плавно между 45 и 130 м от окото.
import * as THREE from 'three';
import { ROADS, PATHS, roadDist, riverDist, seaDist, forestAt, poiAt } from '../../shared/world.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { noise2, rng, clamp } from '../../shared/noise.js';
import { U } from './world-atmo.js';

const HX = WORLD_W / 2, HZ = WORLD_D / 2;
export const NIVA = { u: 52, v: 36, a: 0.42, b: -0.27 }; // същата решетка като fieldAt в world-terrain.js

// ---------- пътища: във всяка клетка от 64 м до осем отсечки; шейдърът мери разстоянието до тях
const C = 64, CW = Math.ceil(WORLD_W / C), CH = Math.ceil(WORLD_D / C), SEG = 8;
function roadTex() {
  const d = new Float32Array(CW * SEG * CH * 4), n = new Uint8Array(CW * CH), put = (a, b, w) => { // [x0, z0, dx, dz в 1/64 + ширина]
    const dx = b[0] - a[0], dz = b[1] - a[1], m = w + 3, L = Math.hypot(dx, dz) || 1, val = Math.round(dz * 64) + clamp(w, 0.3, 7.9) / 16;
    for (let j = Math.max(0, Math.floor((Math.min(a[1], b[1]) - m + HZ) / C)); j <= Math.min(CH - 1, Math.floor((Math.max(a[1], b[1]) + m + HZ) / C)); j++) for (let i = Math.max(0, Math.floor((Math.min(a[0], b[0]) - m + HX) / C)); i <= Math.min(CW - 1, Math.floor((Math.max(a[0], b[0]) + m + HX) / C)); i++) {
      const cx = -HX + (i + 0.5) * C - a[0], cz = -HZ + (j + 0.5) * C - a[1], e = Math.abs(cx * dz - cz * dx) / L; if (e > C * 0.7072 + m) continue; const k = j * CW + i; if (n[k] >= SEG) continue; d.set([a[0], a[1], dx, val], (j * CW * SEG + i * SEG + n[k]++) * 4);
    } };
  for (const r of [...ROADS, ...PATHS]) { const p = r.p; let i = 0; while (i < p.length - 1) { // опростяване: до 0.4 м встрани
    let j = i + 1; for (let k = i + 2; k < p.length; k++) { const a = p[i], b = p[k], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; if (L > 60) break; let ok = true; for (let q = i + 1; q < k && ok; q++) ok = Math.abs((p[q][0] - a[0]) * dz - (p[q][1] - a[1]) * dx) / L < 0.4; if (!ok) break; j = k; }
    const m = p[(i + j) >> 1]; put(p[i], p[j], Math.max(0.8, -roadDist(m[0], m[1]))); i = j; } }
  const t = new THREE.DataTexture(d, CW * SEG, CH, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
}
// ---------- корони: плочка от 64 м; rg наклонът на короната, b височина, a случайност (редките се избират по нея и повторението не личи)
function crownTex() {
  const S = 512, T = 64, R = rng(6871), P = [], cell = 4, G = T / cell, grid = Array.from({ length: G * G }, () => []); for (let k = 0; k < 2600 && P.length < 620; k++) { const x = R() * T, z = R() * T, r = 0.75 + R() ** 1.8 * 1.9; let ok = true; for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1 && ok; i++) for (const q of grid[((Math.floor(z / cell) + j + G) % G) * G + (Math.floor(x / cell) + i + G) % G]) { let dx = Math.abs(q.x - x), dz = Math.abs(q.z - z); dx = Math.min(dx, T - dx); dz = Math.min(dz, T - dz); if (dx * dx + dz * dz < ((q.r + r) * 0.86) ** 2) { ok = false; break; } } if (!ok) continue; const q = { x, z, r, id: R(), s: R() * 9 }; P.push(q); grid[Math.floor(z / cell) * G + Math.floor(x / cell)].push(q); }
  const h = new Float32Array(S * S), id = new Float32Array(S * S), M = T / S;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (i + 0.5) * M, z = (j + 0.5) * M; let bd = 1e9, B = null, bx = 0, bz = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) for (const c of grid[((Math.floor(z / cell) + q + G) % G) * G + (Math.floor(x / cell) + p + G) % G]) { let dx = x - c.x, dz = z - c.z; dx -= Math.round(dx / T) * T; dz -= Math.round(dz / T) * T; const e = Math.hypot(dx, dz) / c.r; if (e < bd) { bd = e; B = c; bx = dx; bz = dz; } }
    const k = j * S + i; if (!B) continue; id[k] = B.id; const a = Math.atan2(bx, bz), e = bd * (1 + 0.13 * Math.sin(a * 3 + B.s) + 0.09 * Math.sin(a * 5 + B.s * 2.3)); h[k] = Math.max(0, 1 - e * e) ** 0.6 * (0.88 + 0.12 * Math.sin(bx * 5.1 + B.s) * Math.sin(bz * 4.7 + B.s * 1.7)); }
  const d = new Uint8Array(S * S * 4); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i, at = (a, b) => h[((j + b) & (S - 1)) * S + ((i + a) & (S - 1))]; d[k * 4] = clamp(128 - (at(1, 0) - at(-1, 0)) * 190, 0, 255); d[k * 4 + 1] = clamp(128 - (at(0, 1) - at(0, -1)) * 190, 0, 255); d[k * 4 + 2] = h[k] * 255; d[k * 4 + 3] = id[k] * 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// ---------- ниви: какво расте във всяка клетка (две посоки на оран) и къде изобщо може да има нива; пълнят се на части, най-близкото първо
const NU = 280, NV = 364, FT = new THREE.DataTexture(new Uint8Array(NU * NV * 2), NU, NV * 2, THREE.RedFormat); FT.needsUpdate = true;
const MC = 16, MW = Math.ceil(WORLD_W / MC) + 1, MH = Math.ceil(WORLD_D / MC) + 1, MT = new THREE.DataTexture(new Uint8Array(MW * MH * 2), MW, MH, THREE.RGFormat); MT.magFilter = MT.minFilter = THREE.LinearFilter; MT.unpackAlignment = 1; FT.unpackAlignment = 1; MT.needsUpdate = true;
let work = null, uni = null;
/** Пълни нивите за ms милисекунди; връща true, когато е готово. type(r-та посока): fieldTypeAt от world-terrain.js. */
export function plow(x, z, type, ms) {
  if (work === true) return true; if (!work) { work = []; for (let j = 0; j < MH; j++) work.push([Math.abs(-HZ + j * MC - z), 0, j]); [NIVA.a, NIVA.b].forEach((a, o) => { const v = Math.floor((z - x * a) / NIVA.v) + NV / 2; for (let j = 0; j < NV; j++) work.push([Math.abs(j - v) * NIVA.v + 8, 1 + o, j]); }); work.sort((a, b) => b[0] - a[0]); }
  const t0 = performance.now(); let k = 0; while (work.length && performance.now() - t0 < ms) { const [, o, j] = work.pop(); k++;
    if (!o) for (let i = 0; i < MW; i++) { const X = Math.min(HX - 1, -HX + i * MC), Z = Math.min(HZ - 1, -HZ + j * MC), m = poiAt(X, Z) ? -20 : Math.min((0.2 - forestAt(X, Z)) * 60, riverDist(X, Z) - 6, seaDist(X, Z) - 40); MT.image.data[(j * MW + i) * 2] = clamp(128 + noise2(X / 420, Z / 420) * 380, 0, 255); MT.image.data[(j * MW + i) * 2 + 1] = clamp(128 + m * 5, 0, 255); }
    else for (let i = 0; i < NU; i++) FT.image.data[((o - 1) * NV + j) * NU + i] = type(i - NU / 2, j - NV / 2, o === 1 ? NIVA.a : NIVA.b); }
  if (k && (!work.length || work.length % 24 < k || ms > 20)) FT.needsUpdate = MT.needsUpdate = true; if (!work.length) work = true; return work === true;
}
export function otgoreUniforms(noiseTex, aniso) { uni ??= { uOtR: { value: roadTex() }, uOtC: { value: crownTex() }, uOtF: { value: FT }, uOtM: { value: MT }, uOtSun: U.uLightDir }; uni.uOtC.value.anisotropy = aniso; uni.uOtC.value.needsUpdate = true; return uni; }

/** Преди main. Иска uNoise. */
export const OT_PARS = /* glsl */`
uniform highp sampler2D uOtR; uniform sampler2D uOtC, uOtF, uOtM; uniform vec3 uOtSun;
float otRoad(vec2 p){ ivec2 c = ivec2(floor((p + vec2(${HX.toFixed(1)}, ${HZ.toFixed(1)})) / ${C}.0)); if (c.x < 0 || c.y < 0 || c.x >= ${CW} || c.y >= ${CH}) return 99.0; float e = 99.0;
  for (int i = 0; i < ${SEG}; i++) { vec4 s = texelFetch(uOtR, ivec2(c.x * ${SEG} + i, c.y), 0); if (s.w == 0.0 && s.z == 0.0) break; float q = floor(s.w), w = (s.w - q) * 16.0; vec2 d = vec2(s.z, q / 64.0), r = p - s.xy; e = min(e, length(r - d * clamp(dot(r, d) / dot(d, d), 0.0, 1.0)) - w); } return e; }
/** Нива: x вид (0 няма), y до края на парцела в метри, zw по и напречно на браздите. */
vec4 otField(vec2 p){ vec2 m = texture2D(uOtM, ((p + vec2(${HX.toFixed(1)}, ${HZ.toFixed(1)})) / ${MC}.0 + 0.5) / vec2(${MW}.0, ${MH}.0)).rg; if (m.g < 0.502) return vec4(0.0); bool o = m.r > 0.502; float a = o ? ${NIVA.a} : ${NIVA.b}; vec2 q = vec2(p.x + p.y * a, p.y - p.x * a), s = q / vec2(${NIVA.u}.0, ${NIVA.v}.0), c = floor(s), f = s - c;
  float e = min(min(f.x - 0.05, 0.95 - f.x) * ${NIVA.u}.0, min(f.y - 0.07, 0.93 - f.y) * ${NIVA.v}.0); e = min(e, min((m.g - 0.502) * 51.0, abs(m.r - 0.502) * 90.0)); float t = floor(texelFetch(uOtF, ivec2(int(c.x) + ${NU / 2}, int(c.y) + ${NV / 2} + (o ? 0 : ${NV})), 0).r * 255.0 + 0.5); return vec4(t, e, q); }
float otLine(float x, float per, float w){ float f = fwidth(x) / per, t = abs(fract(x / per) - 0.5) * 2.0; return mix(smoothstep(w - f * 2.0 - 0.08, w + f * 2.0 + 0.08, t), 1.0 - w, smoothstep(0.3, 0.9, f)); }`;
/** Нивите: цветът tn и слоят с бразди sw, преди да се сметне земята. Иска p, city; dist. */
export const OT_FIELD = /* glsl */`
vec3 tn = vTint.rgb; float sw = vSplat.w, otK = smoothstep(45.0, 130.0, dist), otF = 0.0, otE = 0.0; vec4 fl = vec4(0.0); float otRo = 99.0; vec4 n9 = texture2D(uNoise, p * 0.093);
if (!city) { otRo = otRoad(p) + (n9.g - 0.5) * 1.5 + (n9.r - 0.5) * 0.8; fl = otField(p); if (fl.x > 0.5) { float w = max(fwidth(fl.y), 0.12), e = min(fl.y, otRo - 1.4) + (n9.a - 0.5) * 1.6; otF = clamp(e / w * 0.5 + 0.5, 0.0, 1.0) * step(vSplat.y, 0.4); otE = otF * (1.0 - smoothstep(0.6, 2.2, e));
  vec4 k = fl.x < 1.5 ? vec4(0.62, 0.50, 0.29, 0.85) : fl.x < 2.5 ? vec4(0.42, 0.35, 0.26, 0.5) : fl.x < 3.5 ? vec4(0.42, 0.38, 0.46, 0.6) : fl.x < 4.5 ? vec4(0.48, 0.38, 0.22, 0.4) : vec4(0.46, 0.38, 0.28, 0.4);
  tn = mix(tn, k.rgb, k.a * otF); sw = otF * (fl.x < 1.5 ? 0.35 : fl.x < 2.5 ? 1.0 : fl.x < 3.5 ? 0.4 : fl.x < 4.5 ? 0.0 : 0.35); } }`;
/** Накрая, върху цвета C: пътища, редове в нивите, петна, храсти и корони. dry: колко е трева (0..1); lf: гора 0..1. */
export const otTop = (C) => /* glsl */`
if (otK > 0.0 && !city) { vec2 ox = dFdx(p), oy = dFdy(p); float px_ = max(length(ox), length(oy));
  float gr = otDry * (1.0 - otF); { float q = nz.g * 0.42 + nf.g * 0.36 + (n9.g - 0.5) * 0.42 + n9.a * 0.22, w = max(fwidth(q), 0.006); float su = smoothstep(0.535 - w, 0.535 + w, q), so = 1.0 - smoothstep(0.425 - w, 0.425 + w, q); vec3 t = mix(vec3(1.0), vec3(1.26, 1.07, 0.70), su * 0.8) * mix(vec3(1.0), vec3(0.70, 0.86, 0.66), so * 0.75);
    float z1 = texture2D(uNoise, p * 0.31).g - 0.5, z2 = n9.r - 0.5; ${C} *= mix(vec3(1.0), t * (1.0 + z1 * 0.75 + z2 * 0.5), gr * otK); }
  if (gr > 0.05) { mat2 M = mat2(0.6, 0.8, -0.8, 0.6); vec2 q = M * p * 0.026; vec4 k = textureGrad(uOtC, q, M * ox * 0.026, M * oy * 0.026); vec2 kn = transpose(M) * (k.rg * 2.0 - 1.0); float on = smoothstep(0.08, 0.40, k.b) * smoothstep(0.66, 0.60, k.a + (nz.a - 0.5) * 0.5); // туфи: дребен ясен рисунък между храстите
    float lt = dot(kn, normalize(uOtSun.xz + 1e-4)) * 0.75 - 0.10; ${C} *= mix(vec3(1.0), vec3(1.0, 1.0, 0.92) * (1.0 + clamp(lt, -0.42, 0.5)), on * gr * otK); }
  if (otF > 0.0) { float r = fl.x < 1.5 ? otLine(fl.w, 6.0, 0.86) * 0.35 : fl.x < 2.5 ? 0.0 : otLine(fl.w, fl.x < 4.5 ? 2.6 : 3.4, 0.5); vec3 f = fl.x < 1.5 ? vec3(0.37, 0.27, 0.095) : fl.x < 2.5 ? vec3(0.118, 0.080, 0.050) : fl.x < 3.5 ? vec3(0.150, 0.118, 0.185) : fl.x < 4.5 ? vec3(0.20, 0.13, 0.045) : vec3(0.15, 0.12, 0.05); f *= 1.0 + (n9.g - 0.5) * 0.45 + (nz.g - 0.5) * 0.5;
    if (fl.x > 3.5 && fl.x < 4.5) f = mix(f, vec3(0.42, 0.045, 0.02), smoothstep(0.5, 0.62, n9.r * 0.6 + n9.a * 0.4) * 0.8); if (fl.x > 4.5) f = mix(f, vec3(0.34, 0.09, 0.12), otLine(fl.w, 3.4, 0.5) * 0.7); if (fl.x < 2.5 && fl.x > 1.5) f *= 0.82 + 0.36 * otLine(fl.w, 2.2, 0.5);
    f *= 1.0 - r * (fl.x < 1.5 ? 1.0 : 0.42); f = mix(f, vec3(0.05, 0.075, 0.025), otE * 0.7); ${C} = mix(${C}, f, otF * otK * 0.8); }
  if (otRo < 3.0) { float w = max(px_, 0.2), r = clamp(0.5 - otRo / w * 0.5, 0.0, 1.0), v = smoothstep(2.4, 0.0, otRo); vec3 d = vec3(0.30, 0.205, 0.125) * (0.86 + 0.5 * (n9.b - 0.5) + 0.4 * (nz.r - 0.5)); d *= 1.0 - 0.16 * smoothstep(-0.5, -1.4, otRo); ${C} = mix(mix(${C}, ${C} * vec3(0.92, 0.86, 0.72), v * otK * otDry), d, r * otK * otFree); gr *= 1.0 - v; }
  // храсти и млади дървета: малките корони по поляните, едрите в гората; сянката пада по слънцето
  float big = step(0.30, lf), dn = big > 0.5 ? clamp((lf - 0.30) * 2.4, 0.0, 0.9) : clamp((n9.g * 0.3 + nz.a * 0.4 + nf.g * 0.5 - 0.56) * 2.0, 0.0, 0.55) * smoothstep(0.30, 0.18, lf) + 0.025; dn *= gr * smoothstep(big > 0.5 ? 120.0 : 55.0, big > 0.5 ? 240.0 : 130.0, dist);
  if (dn > 0.01) { float s = big > 0.5 ? 0.0066 : 0.0156; mat2 M = big > 0.5 ? mat2(0.8, 0.6, -0.6, 0.8) : mat2(1.0); vec2 q = M * p * s, a = M * ox * s, b = M * oy * s; vec3 L = uOtSun; vec2 sh = M * (L.xz / max(L.y, 0.35)) * (big > 0.5 ? 3.2 : 1.1) * s; vec4 k = textureGrad(uOtC, q, a, b), g = textureGrad(uOtC, q + sh, a, b); // едната стъпка към слънцето: какво ни засенчва
    float w = clamp(px_ * s * 160.0, 0.04, 0.5), on = smoothstep(0.10 - w * 0.2, 0.16 + w, k.b) * smoothstep(dn + 0.02, dn - 0.02, k.a), of = smoothstep(0.10, 0.2 + w, g.b) * smoothstep(dn + 0.02, dn - 0.02, g.a); vec2 kn = transpose(M) * (k.rg * 2.0 - 1.0); float lt = clamp(0.62 + dot(kn, normalize(L.xz + 1e-4)) * 1.15 + (k.b - 0.5) * 0.35, 0.22, 1.55);
    ${C} *= 1.0 - 0.52 * of * (1.0 - on) * (1.0 - uNight * 0.6); vec3 cr = mix(vec3(0.050, 0.082, 0.024), vec3(0.092, 0.112, 0.030), fract(k.a * 57.0)); cr = mix(cr, vec3(0.13, 0.115, 0.035), step(0.93, fract(k.a * 91.0))); ${C} = mix(${C}, cr * lt * (big > 0.5 ? 0.92 : 1.12), on * 0.94); } }`;
