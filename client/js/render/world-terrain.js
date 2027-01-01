// Терен: дърво от плочки (CDLOD) с плавно преливане между нивата. Ниво 0 съвпада точно с heightAt.
import { OGAN } from '../../shared/nachalo.js';
import * as THREE from 'three';
import { podkovaAt, PODKOVA, POIS, heightRaw, heightFar, caveUnder, heightTile, HTILE, HCELL, regionIndexAt, forestAt, seaDist, roadDist, riverDist, boundaryDist, poiAt, colliderAt, nodesNear, LAKES, lakeAt } from '../../shared/world.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { noise2, hash2, smooth, clamp } from '../../shared/noise.js';
import { atmo, U } from './world-atmo.js';
import { GLAVA } from '../../shared/peshteri.js';
import { REBRA } from '../../shared/rebra.js';
import { squareR } from '../../shared/town-walls.js';
import { baseQuality, isHigh } from '../core/quality.js';
import { groundHD, MACRO } from './hd-mats.js';
import { OT_PARS, OT_FIELD, otTop, otgoreUniforms, plow } from './world-otgore.js';

const HX = WORLD_W / 2, HZ = WORLD_D / 2, N = HTILE, V = N + 1, LEVELS = 5; // 64, 128, 256, 512, 1024 м
const refl = (v, h) => (v > h ? 2 * h - v : v < -h ? -2 * h - v : v);
/** Отвъд северния край светът е огледален; огледалните заливи там нямат вода, затова отгоре са суша, а не кафяво дъно. */
const H = (x, z) => { const h = heightFar(refl(x, HX - 0.01), refl(z, HZ - 0.01)); return z < -HZ && h < 3 ? h + (3 - h) * smooth(0, 60, -HZ - z) : h; };

// ---------- цвят на земята по области (sRGB 0..1), замъглен по границите
//               лудогорие   море       дунав      балкан     тракия     странджа   родопи     рила       дъно
const TINT = ['#5c6e3b', '#657340', '#6b7341', '#536a38', '#707142', '#4e6637', '#516838', '#5a693d', '#6f6a4c', '#62713f'].map((c) => { const q = new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace); return [q.r, q.g, q.b]; });
const TC = 16, TNX = Math.ceil(WORLD_W / TC) + 1, TNZ = Math.ceil(WORLD_D / TC) + 1, TMAP = new Float32Array(TNX * TNZ * 3);
{
  for (let j = 0, k = 0; j < TNZ; j++) for (let i = 0; i < TNX; i++, k += 3) { const c = TINT[regionIndexAt(-HX + i * TC, -HZ + j * TC)]; TMAP[k] = c[0]; TMAP[k + 1] = c[1]; TMAP[k + 2] = c[2]; }
  const B = new Float32Array(TMAP.length);
  for (let p = 0; p < 4; p++) {
    for (let j = 0; j < TNZ; j++) for (let i = 0; i < TNX; i++) for (let c = 0; c < 3; c++) { const k = (j * TNX + i) * 3 + c, a = i ? k - 3 : k, b = i < TNX - 1 ? k + 3 : k, u = j ? k - TNX * 3 : k, d = j < TNZ - 1 ? k + TNX * 3 : k; B[k] = (TMAP[k] * 2 + TMAP[a] + TMAP[b] + TMAP[u] + TMAP[d]) / 6; }
    TMAP.set(B);
  }
}
/** Цветът на едрите петна (macro в hd-mats.js), сметнат тук за тревата: стръкът поема цвета на земята под себе си. c: линейни r, g, b; променя се на място. */
let NZ = null, NS = 0;
const nzAt = (x, z, ch) => { if (!NZ) return 0.5; const u = (x % 1 + 1) % 1 * NS - 0.5, v = (z % 1 + 1) % 1 * NS - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, M = NS - 1, g = (p, q) => NZ[((q & M) * NS + (p & M)) * 4 + ch]; return ((g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b) / 255; };
export function macro(c, x, z) {
  const zr = nzAt(x * 0.021, z * 0.021, 0), zg = nzAt(x * 0.021, z * 0.021, 1), fr = nzAt(x * 0.0043, z * 0.0043, 0), fg = nzAt(x * 0.0043, z * 0.0043, 1), l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, k = zr * 0.45 + fg * 0.55, d = smooth(0.49, 0.63, k) * 0.42, w = smooth(0.51, 0.39, k) * 0.55, m = Math.max(0.45, 0.84 + (fr - 0.5) * 0.9 + (zg - 0.5) * 0.7);
  const D = [1.34, 1.04, 0.44], W = [0.7, 1.06, 0.42]; for (let q = 0; q < 3; q++) { let v = c[q] + (l * D[q] - c[q]) * d; v += (l * W[q] - v) * w; c[q] = v * m; } return c;
}
/** Ниви в равнините: 0 няма, 1 жито, 2 оран, 3 лавандула, 4 макове, 5 рози. */
export function fieldAt(x, z) {
  const r = regionIndexAt(x, z); if (r !== 0 && r !== 2 && r !== 4 && r !== 1) return 0;
  const a = noise2(x / 420, z / 420) > 0 ? 0.42 : -0.27, u = x + z * a, v = z - x * a, cu = Math.floor(u / 52), cv = Math.floor(v / 36), fu = u / 52 - cu, fv = v / 36 - cv;
  if (fu < 0.05 || fu > 0.95 || fv < 0.07 || fv > 0.93) return 0;
  const ck = cu * 4096 + cv; let ty = FIELDS.get(ck); if (ty === undefined) { if (FIELDS.size > 6000) FIELDS.clear(); FIELDS.set(ck, ty = fieldType(r, cu, cv, a)); }
  if (!ty || forestAt(x, z) > 0.2 || riverDist(x, z) < 6 || roadDist(x, z) < 1.6 || seaDist(x, z) < 40 || poiAt(x, z)) return 0;
  return ty;
}
const FIELDS = new Map();
/** Какво расте в нивата (cu, cv): само по равно и ниско, никога по планинските склонове. */
function fieldType(r, cu, cv, a) {
  const h = hash2(cu, cv, 5), cx = (cu + 0.5) * 52, cz = (cv + 0.5) * 36, q = 1 / (1 + a * a), wx = (cx - cz * a) * q, wz = (cz + cx * a) * q;
  if (h > [0.3, 0.12, 0.52, 0, 0.42][r] || noise2(wx / 170 + 9, wz / 170) < -0.1) return 0;
  if (forestAt(wx, wz) > 0.12) return 0;
  let lo = 1e9, hi = -1e9; for (const [i, j] of [[0, 0], [-24, -16], [24, -16], [-24, 16], [24, 16], [0, -20], [0, 20], [-30, 0], [30, 0]]) { const y = heightRaw(wx + i, wz + j); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo > 5.5 || hi > 34) return 0;
  const g = hash2(cu, cv, 9); return r === 4 ? (g < 0.3 ? 3 : g < 0.5 ? 5 : g < 0.78 ? 1 : 2) : g < 0.55 ? 1 : g < 0.72 ? 2 : g < 0.9 ? 4 : 0;
}
const mix3 = (o, r, g, b, t) => { o[0] += (r - o[0]) * t; o[1] += (g - o[1]) * t; o[2] += (b - o[2]) * t; };
const G = { c: [0, 0, 0], dirt: 0, sand: 0, forest: 0, field: 0, f: 0, pave: 0, city: 0, wear: 0 };
/** Цвят и слоеве на земята в точка. Връща общ обект (без заделяне). */
export function groundAt(x, z, y, fine = true, bake = 3) { // bake: 1 нивите, 2 пътищата; без тях ги рисува шейдърът (world-otgore.js)
  x = refl(x, HX - 0.01); z = refl(z, HZ - 0.01);
  const fx = clamp((x + HX) / TC, 0, TNX - 1.001), fz = clamp((z + HZ) / TC, 0, TNZ - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = (j * TNX + i) * 3, w = TNX * 3, c = G.c;
  for (let q = 0; q < 3; q++) c[q] = (TMAP[k + q] * (1 - u) + TMAP[k + 3 + q] * u) * (1 - v) + (TMAP[k + w + q] * (1 - u) + TMAP[k + w + 3 + q] * u) * v;
  const n1 = noise2(x / 75, z / 75 + 3), n2 = noise2(x / 19, z / 19), n = n1 * 0.6 + n2 * 0.4;
  c[0] *= 1 + n * 0.16; c[1] *= 1 + n * 0.1; c[2] *= 1 + n * 0.04;
  const alp = smooth(112, 150, y + n2 * 12); if (alp > 0) mix3(c, 0.40, 0.405, 0.29, alp * 0.75);
  const fo = forestAt(x, z); G.forest = smooth(0.18, 0.75, fo + n2 * 0.12); mix3(c, 0.29, 0.315, 0.19, G.forest * 0.55);
  const pk = podkovaAt(x, z); if (pk) { mix3(c, 0.56, 0.47, 0.34, pk.dry * (0.88 + n2 * 0.12) * (1 - G.forest * 0.7)); mix3(c, 0.2, 0.145, 0.1, pk.burnt * 0.8); } // суха лятна трева
  let stone = 0; if (pk) { const e = Math.hypot(x - POIS.ongal_gledka.x, z - POIS.ongal_gledka.z); if (e < 26) stone = smooth(24, 9, e + n2 * 9) * 0.75; stone = Math.max(stone, smooth(26, 12, Math.hypot(x - PODKOVA.x + 20, z - PODKOVA.z + 20) + n2 * 8) * 0.6); mix3(c, 0.62, 0.55, 0.44, stone); } // чакъл и голи камъни: на билото и по главата на хълма
  const sd = seaDist(x, z); G.sand = y < -0.1 && sd < 12 ? 1 : smooth(30, 9, sd + n2 * 9) * smooth(2.6, 1.0, y);
  const rd = riverDist(x, z); if (rd < 5) { const s = smooth(3.4, 0.2, rd + n2 * 1.4 + Math.max(0, n1) * 3.4); G.sand = Math.max(G.sand, s * 0.75); }
  for (const l of LAKES) if (Math.abs(x - l.x) < l.rx * 1.3 && Math.abs(z - l.z) < l.rz * 1.3) { const s = smooth(1.12, 0.94, lakeAt(l, x, z)); if (s > 0) { G.sand = Math.max(G.sand, s); G.forest *= 1 - s; mix3(c, 0.52, 0.48, 0.38, s * 0.8); } } // езерното дъно е пясък и тиня, не трева
  let dirt = 0; G.pave = G.city = G.wear = 0; const ro = roadDist(x, z); if (ro < 3 && bake & 2) dirt = smooth(1.1, -0.9, ro + n2 * 0.8); dirt = Math.max(dirt, stone * 0.42);
  { const e = Math.hypot(x - OGAN.x, z - OGAN.z); if (e < 11) dirt = Math.max(dirt, smooth(8.5, 4.2, e + n2 * 2)); } // крайният огън: отъпкано наоколо
  const p = poiAt(x, z);
  if (p) {
    const d = Math.hypot(x - p.x, z - p.z) / p.radius, m = noise2(x / 6.5, z / 6.5) * 0.5 + 0.5;
    if (p.kind === 'city') { G.forest *= smooth(0.8, 1, d); 
      // утъпкан площад, калдъръм край пътя и в средата на римските градове; трева само по краищата и на петна
      const w1 = noise2(x / 11 + 3, z / 11) * 0.5 + 0.5, path = smooth(3.4, -0.6, ro + n2 * 1.6 + (m - 0.5)), e = d + (w1 - 0.5) * 0.3 + (m - 0.5) * 0.12, stone = p.style === 'roman' || p.style === 'port';
      const pn = noise2(x / 10.5 + 40, z / 10.5) * 0.62 + noise2(x / 4.1, z / 4.1 + 9) * 0.38, way = smooth(6.5, 1.5, ro + n2 * 1.2), green = smooth(0.02, 0.3, pn + smooth(0.3, 0.95, d) * 0.42 - 0.2) * (1 - way) * smooth(0.26, 0.4, d); // тревата си връща каквото хората не тъпчат
      dirt = Math.max(dirt, path, smooth(0.96, 0.7, e) * (1 - green * 0.86)); G.city = 1; G.wear = Math.max(way, smooth(0.44, 0.2, d + (w1 - 0.5) * 0.2), smooth(0.05, -0.3, pn) * 0.8) * (1 - green); const yard = squareR(p, Math.atan2(x - p.x, z - p.z)); /* начертан площад: калдъръмът следва линията му */ G.pave = Math.max(yard ? smooth(1.16, 0.98, d * p.radius / yard + (w1 - 0.5) * 0.12) : smooth(stone ? 0.52 : 0.2, stone ? 0.36 : 0.12, d + (w1 - 0.5) * 0.12), stone ? smooth(1.6, -0.2, ro + (m - 0.5)) * smooth(1.05, 0.9, d) : 0); if (p.start) G.pave = 0; /* степен стан: само утъпкана пръст */ dirt = Math.max(dirt, G.pave); }
    else if (p.kind !== 'landmark') dirt = Math.max(dirt, smooth(0.95, 0.35, d) * m * 1.1);
  }
  G.dirt = Math.min(1, dirt); G.field = 0; G.f = 0;
  if (bake & 1) { const f = fieldAt(x, z); G.f = f; if (f) { if (f === 1) { mix3(c, 0.62, 0.50, 0.29, 0.85); G.field = 0.35; } else if (f === 2) { G.field = 1; } else if (f === 3) { mix3(c, 0.42, 0.38, 0.46, 0.6); G.field = 0.4; } else if (f === 4) { mix3(c, 0.48, 0.38, 0.22, 0.4); } else { mix3(c, 0.46, 0.38, 0.28, 0.4); G.field = 0.35; } G.forest = 0; } }
  const cu = fine && caveUnder(x, z, 3.4); if (cu && y < cu.top - 2) { mix3(c, 0.42, 0.37, 0.31, 0.85); G.dirt = 0.9; G.forest = G.field = G.sand = 0; }
  const bd = boundaryDist(x, z); if (bd < 0) mix3(c, 0.38, 0.4, 0.33, clamp(-bd / 260, 0, 0.35));
  return G;
}

// ---------- материал: снимкови слоеве, смесени по наклон, височина, област и светлост на самата текстура
function material(T, noiseTex, quality) {
  if (isHigh(quality)) return groundHD(T, noiseTex, quality); // снимкови материали с паралакс и влага
  const lo = quality === 'low', m = atmo(lo ? new THREE.MeshLambertMaterial({ color: 0xffffff }) : new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x191919, shininess: 10 }), (s) => {
    s.uniforms.uG = { value: T.ground }; s.uniforms.uGrassR = U.uGrassR; s.uniforms.uGN = { value: T.groundN }; s.uniforms.uNoise = { value: noiseTex }; Object.assign(s.uniforms, otgoreUniforms(noiseTex, lo ? 2 : 4)); s.uniforms.uMorph = m.userData.morph;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aMorph; attribute vec4 aTint; attribute vec4 aSplat; varying vec4 vTint; varying vec4 vSplat; varying vec3 vN; uniform vec3 uCam; uniform vec2 uMorph;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; { vec2 wp = (modelMatrix * vec4(position, 1.0)).xz; float r = uMorph.x * exp2(floor(aTint.a * 255.0 / 40.0 + 0.2));
        float k = clamp((distance(wp, uCam.xz) / r - 0.68) / 0.27, 0.0, 1.0); transformed.y = mix(position.y, aMorph, k); }
        vTint = aTint; { float L = floor(aTint.a * 255.0 / 40.0 + 0.2); vTint.a = (aTint.a * 255.0 - L * 40.0) / 15.0; } vSplat = aSplat; vN = normal;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(objectNormal, 0.0)).xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uG, uGN; uniform sampler2D uNoise; varying vec4 vTint; varying vec4 vSplat; varying vec3 vN;
      #define GRASS_K 0.94
      ${MACRO}
      #ifdef LOWQ
        #define GT 0.42
      #else
        #define GT 0.31
      #endif
      ${OT_PARS}
      uniform vec4 uGrassR; vec3 gNW; float gSpec = 0.0, gLum;
      vec3 gt(vec2 u, float l, vec2 a, vec2 b){ return textureGrad(uG, vec3(u, l), a, b).rgb; }
      vec2 gn(vec2 u, float l, vec2 a, vec2 b){
      #ifdef LOWQ
        return vec2(0.0);
      #else
        return textureGrad(uGN, vec3(u, l), a, b).rg * 2.0 - 1.0;
      #endif
      }
      float hb(float w, float h){ return smoothstep(0.0, 1.0, clamp((w - 0.5) * 2.4 + 0.5 + (h - 0.5) * 1.1 * step(0.001, w) * step(w, 0.999), 0.0, 1.0)); } // слоят минава първо по вдлъбнатото`)
      .replace('#include <map_fragment>', /* glsl */`
      vec3 nW = normalize(vN); vec2 p = vWPos.xz, dx = dFdx(p) * 1.15, dy = dFdy(p) * 1.15; bool city = vTint.a > 0.5; float leafy = city ? 0.0 : vSplat.z, wear = city ? vSplat.z : smoothstep(0.62, 0.98, vSplat.x); float dist = distance(vWPos, cameraPosition); ${OT_FIELD}
      leafy *= 1.0 - otF;
      vec4 nz = texture2D(uNoise, p * 0.021), nf = texture2D(uNoise, p * 0.0043);
      float far = smoothstep(12.0, 90.0, dist), nearK = 1.0 - smoothstep(30.0, 95.0, dist); vec2 bump = vec2(0.0);
      vec3 g1 = gt(p * GT, 0.0, dx * GT, dy * GT);
      #ifndef LOWQ
      vec3 g2 = gt(p.yx * 0.071 + 0.37, 0.0, dx.yx * 0.071, dy.yx * 0.071); g1 = mix(g1, g2, far * 0.7 + 0.22); if (nearK > 0.0) bump = gn(p * 0.31, 0.0, dx * 0.31, dy * 0.31) * 0.5;
      #endif
      g1 *= 5.0; float lum = dot(g1, vec3(0.333)); g1 *= pow(max(lum, 0.05), mix(-0.20, -0.12, far)); /* меко: контрастът между стръковете се свива, цветът остава */
      vec3 col = macro(tn * tn, nz.rg, nf.rg) * g1 * mix(1.0, 0.74, uGrassR.z * (1.0 - smoothstep(uGrassR.x, uGrassR.y, dist)) * (1.0 - clamp(vSplat.x * 1.6 - 0.2, 0.0, 1.0)));
      vec3 gF = col; float gk = 0.0; { gk = uGrassR.z * smoothstep(uGrassR.x, uGrassR.y, dist) * step(vTint.a, 0.5); if (gk > 0.0) { float tu = texture2D(uNoise, p * 0.17).g * 0.55 + nz.g * 0.45; col *= mix(1.0, GRASS_K * mix(0.80, 1.18, smoothstep(0.3, 0.7, tu)), gk); gF = col; } } // отвъд тревата: нейният цвят и туфи, за да няма ръб
      float h = lum * 0.5;
      float wF = clamp(leafy * 1.25 - 0.22 + (nz.g - 0.5) * 0.9 + (nz.a - 0.5) * 0.5, 0.0, 1.0);
      if (wF > 0.06) { vec3 f = gt(p * 0.23, 5.0, dx * 0.23, dy * 0.23); f *= pow(max(dot(f, vec3(4.7)), 0.05), -0.45); wF = hb(wF, 1.0 - h) * (1.0 - far * 0.45); col = mix(col, f * vec3(0.90, 1.06, 1.18) * (1.0 + (nz.r - 0.5) * 0.9), wF); bump = mix(bump, gn(p * 0.23, 5.0, dx * 0.23, dy * 0.23), wF); }
      if (sw > 0.01 && vTint.a < 0.5) { mat2 rt = mat2(0.92, -0.39, 0.39, 0.92); vec2 q = rt * p * 0.11, qa = rt * dx * 0.11, qb = rt * dy * 0.11; vec3 f = gt(q, 6.0, qa, qb); float k = smoothstep(0.0, 0.3, sw); col = mix(col, sw > 0.8 ? f : mix(col, f, 0.45), k); bump = mix(bump, transpose(rt) * gn(q, 6.0, qa, qb), k * 0.8); }
      if (gk > 0.0 && sw < 0.01) col = mix(col, gF, gk * 0.6 * wF);
      // високопланински тревник с камъни и сипеи
      float hy = vWPos.y + (nz.r - 0.5) * 24.0 + (nf.g - 0.5) * 34.0, st = nW.y + (nz.r - 0.5) * 0.14 + (nz.a - 0.5) * 0.06, dry1 = 1.0 - clamp(vSplat.x * 1.6 + vSplat.y * 1.6, 0.0, 1.0);
      float wA = smoothstep(78.0, 128.0, hy) * smoothstep(0.98, 0.9, nW.y + (nf.r - 0.5) * 0.12) * dry1;
      wA = max(wA, smoothstep(128.0, 165.0, hy) * smoothstep(0.42, 0.62, nz.g) * dry1) * 0.92;
      if (wA > 0.01) { vec3 a = gt(p * 0.085, 9.0, dx * 0.085, dy * 0.085); wA = hb(wA, dot(a, vec3(2.2))); col = mix(col, a * mix(vec3(1.0), tn * 2.4, 0.4), wA); bump = mix(bump, gn(p * 0.085, 9.0, dx * 0.085, dy * 0.085), wA); }
      float wC = smoothstep(0.88, 0.8, st) * smoothstep(0.62, 0.76, st) * smoothstep(0.38, 0.6, nz.g + 0.12) * smoothstep(24.0, 90.0, hy); wC = max(wC, smoothstep(150.0, 190.0, hy) * smoothstep(0.56, 0.66, nz.r * 0.6 + nf.r * 0.4) * dry1);
      wC = max(wC, smoothstep(0.05, 0.5, vSplat.y) * smoothstep(3.0, 9.0, vWPos.y)); // чакъл край планинските реки
      if (wC > 0.01) { vec3 a = gt(p * 0.16, 8.0, dx * 0.16, dy * 0.16); wC = hb(wC, dot(a, vec3(1.6))); col = mix(col, a * 0.9, wC); bump = mix(bump, gn(p * 0.16, 8.0, dx * 0.16, dy * 0.16) * 1.2, wC); }
      float wS = smoothstep(0.3, 0.7, vSplat.y + (nz.g - 0.5) * 0.5) * (1.0 - smoothstep(4.0, 10.0, vWPos.y));
      if (wS > 0.01) { float wet = 1.0 - smoothstep(0.1, 0.75, vWPos.y + (nz.g - 0.5) * 0.4); col = mix(col, gt(p * 0.2, 3.0, dx * 0.2, dy * 0.2) * mix(1.0, 0.5, wet), wS); bump = mix(bump, gn(p * 0.2, 3.0, dx * 0.2, dy * 0.2) * (1.0 - wet * 0.6), wS); gSpec = wet * wS * 3.0; }
      float wD = vSplat.x + (nz.a - 0.5) * 0.30 + (nz.g - 0.5) * 0.24;
      if (wD > 0.12) { vec3 d1 = gt(p * 0.27, 1.0, dx * 0.27, dy * 0.27);
        #ifndef LOWQ
        d1 = mix(d1, gt(p.yx * 0.06, 1.0, dx.yx * 0.06, dy.yx * 0.06), 0.3 + far * 0.4);
        #endif
        float dh = dot(d1, vec3(2.9)), rim; d1 *= pow(max(dh, 0.05), -0.42) * (1.02 + (nz.r - 0.5) * 1.1 + (nf.g - 0.5) * 0.9) * vec3(1.02, 1.0, 1.0); wD = clamp((wD - 0.12) * 1.35, 0.0, 1.0); rim = smoothstep(0.03, 0.3, wD) * (1.0 - smoothstep(0.4, 0.85, wD)); wD = hb(wD, 1.0 - h);
        { float k = wear * mix(0.88, smoothstep(1.7, 0.7, dh), 0.5) * (1.0 - far * 0.35); d1 = mix(d1, mix(0.135, dot(d1, vec3(0.3, 0.6, 0.1)), 0.42) * (1.0 + (nz.g - 0.5) * 1.1 + (nf.r - 0.5) * 0.6) * vec3(1.36, 1.0, 0.60), k * 0.85); bump *= 1.0 - 0.5 * k; } // утъпкано: прах пълни ниското
        col = mix(col, d1, wD) * (1.0 - 0.20 * rim - 0.30 * wD * (1.0 - wear) * smoothstep(0.50, 0.60, nz.r * 0.6 + nz.a * 0.4)); bump = mix(bump, gn(p * 0.27, 1.0, dx * 0.27, dy * 0.27) * (1.0 - 0.5 * wear), wD); }
      if (vTint.a > 0.5 && sw > 0.02) { float wP = hb(clamp(sw * 1.3 - 0.15 + (nz.r - 0.5) * 0.5, 0.0, 1.0), 0.5); vec3 q = gt(p * 0.36, 7.0, dx * 0.36, dy * 0.36); col = mix(col, q * vec3(1.03, 0.97, 0.88) * (0.82 + 0.35 * nz.g), wP); bump = mix(bump, gn(p * 0.36, 7.0, dx * 0.36, dy * 0.36) * 1.2, wP); gSpec = max(gSpec, wP * 0.25); }
      gNW = nW + vec3(bump.x, 0.0, bump.y) * nearK * 0.9;
      float wood = leafy * smoothstep(30.0, 60.0, vWPos.y); col = mix(col, vec3(0.040, 0.062, 0.026) * (0.55 + 1.1 * nf.g), wood * smoothstep(90.0, 260.0, dist) * 0.72); /* отдалеч склонът се слива в гора */
      float wR = 1.0 - smoothstep(0.7 - wood * 0.17, 0.82 - wood * 0.17, st);
      if (wR > 0.01) {
        float ax = step(abs(nW.z), abs(nW.x)); vec3 wp = vWPos + (nf.rgb - 0.5) * 7.0 + (nz.rgb - 0.5) * 0.8; vec2 q = mix(wp.xy, wp.zy, ax) * 0.085; /* изкривено: пластовете не вървят по конец */ vec2 qa = clamp(dFdx(q), -0.2, 0.2), qb = clamp(dFdy(q), -0.2, 0.2);
        vec3 r = gt(q, 2.0, qa, qb); vec2 rn = gn(q, 2.0, qa, qb);
        #ifndef LOWQ
        r = mix(r, gt(q * 0.27 + 0.4, 2.0, qa * 0.27, qb * 0.27), 0.45); rn = rn * 0.8 + gn(q * 0.27 + 0.4, 2.0, qa * 0.27, qb * 0.27) * 0.9;
        #endif
        r *= mix(vec3(1.12, 1.02, 0.86), vec3(0.94, 0.98, 1.04), smoothstep(45.0, 140.0, vWPos.y)) * (0.72 + 0.4 * nf.g + 0.05 * sin(vWPos.y * 0.5 + nz.r * 9.0 + nf.g * 14.0)); // пластове
        r = mix(r, r * vec3(0.66, 0.82, 0.42), smoothstep(0.5, 0.75, st) * 0.6 * (1.0 - smoothstep(130.0, 165.0, vWPos.y))); wR = hb(wR, 0.5 + (dot(r, vec3(0.333)) - 0.2) * 2.0);
        col = mix(col, r, wR); gNW = mix(gNW, nW + (ax > 0.5 ? vec3(0.0, rn.y, rn.x) : vec3(rn.x, rn.y, 0.0)) * (1.0 - smoothstep(80.0, 300.0, dist)), wR);
      }
      float wN = smoothstep(182.0, 226.0, vWPos.y + (nz.r - 0.5) * 40.0 + (nz.a - 0.5) * 22.0 + (nf.r - 0.5) * 44.0 + (nW.y - 0.8) * 46.0 - nW.z * 46.0) * smoothstep(0.5, 0.74, st);
      if (wN > 0.01) { vec3 sn = gt(p * 0.13, 4.0, dx * 0.13, dy * 0.13); wN = mix(wN, hb(wN, 1.0 - h), 0.5); /* мек преход: рехав сняг между тревата и камъка */ col = mix(col, sn * 0.88, wN); gNW = mix(gNW, nW + vec3(gn(p * 0.13, 4.0, dx * 0.13, dy * 0.13) * 0.8, 0.0).xzy, wN); gSpec = mix(gSpec, 1.2, wN); }
      { float otDry = clamp(1.0 - max(max(wD, wS * 1.4), max(max(wR, wN), max(wA * 0.7, wC))), 0.0, 1.0), otFree = 1.0 - max(wN, step(0.6, vSplat.y) * step(vWPos.y, 1.0)), lf = leafy; ${otTop('col')} }
      if (vWPos.y < 0.12) col *= mix(1.0, 0.6, smoothstep(0.12, -0.35, vWPos.y));
      float cl = smoothstep(0.5, 0.72, texture2D(uNoise, p * 0.0011 + vec2(uTime * 0.0034, uTime * 0.0015)).r) * (1.0 - uNight);
      col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), 0.24 * uNight); gLum = dot(col, vec3(0.333)); diffuseColor.rgb = col * (1.0 - (0.38 + 0.12 * otK) * cl);`)
      .replace('#include <normal_fragment_maps>', `#ifndef LOWQ
        normal = normalize((viewMatrix * vec4(normalize(gNW), 0.0)).xyz);
      #endif`)
      .replace('#include <lights_phong_fragment>', `#include <lights_phong_fragment>
        material.specularStrength = clamp(gLum * 0.8, 0.05, 0.6) + gSpec; material.specularShininess = 10.0 + gSpec * 22.0;`);
  }, 'terr' + quality);
  m.userData.morph = { value: new THREE.Vector2(100, 0) };
  if (lo) m.defines = { ...m.defines, LOWQ: 1 };
  return m;
}

// ---------- обща топология + поли срещу пролуки
const INDEX = (() => {
  const o = [], id = (i, j) => j * V + i;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = id(i, j), b = a + 1, c = a + V, d = c + 1; o.push(a, c, b, b, c, d); }
  let s = V * V; const edge = (f) => { for (let i = 0; i < N; i++) { const a = f(i), b = f(i + 1); o.push(a, b, s + i, b, s + i + 1, s + i); } s += V; };
  edge((i) => id(N - i, 0)); edge((i) => id(i, N)); edge((i) => id(0, i)); edge((i) => id(N, N - i));
  return new THREE.BufferAttribute(new Uint16Array(o), 1);
})();
const EDGE = [(i) => [N - i, 0], (i) => [i, N], (i) => [0, i], (i) => [N, N - i]];

/** Каменната глава и косата под Змейските ребра се рисуват подробно и отдалеч, иначе входът на пещерата и пътеката не личат. */
const rocky = (l, i, j) => { const s = 64 << l, x = -HX + i * s, z = -HZ + j * s; return x < GLAVA.x + 76 && x + s > GLAVA.x - 100 && z < GLAVA.z + 72 && z + s > GLAVA.z - 64 || x < REBRA.x + 60 && x + s > REBRA.x - 60 && z < REBRA.z + 12 && z + s > REBRA.z - 12; };
export function createTerrain({ scene, tex, noiseTex, quality }) {
  NZ = noiseTex.image.data; NS = noiseTex.image.width;
  const group = new THREE.Group(); group.name = 'terrain'; scene.add(group); const shade = [];
  const chunks = new Map(); let first = true, plowed = false, up = 0, upAt = 0, vx = 0, vz = 0, lastT = 0, mat, view = 1, Q = quality, base = 100, base0 = 100, sel = [], px = 1e9, pz = 1e9, stamp = 0, pending = [];
  const setQuality = (q) => { mat?.dispose(); mat = material(tex, noiseTex, q); Q = q; base0 = base = { low: 78, medium: 104, high: 150 }[baseQuality(q)] * (1 + (view - 1) * 0.35); mat.userData.morph.value.x = base; for (const c of chunks.values()) c.mesh.material = mat; px = 1e9; };
  function build(l, ci, cj) {
    const cave = l === 0 && rocky(l, ci, cj), size = 64 << l, cell = size / N, x0 = -HX + ci * size, z0 = -HZ + cj * size, W = V + 2, h = new Float32Array(W * W);
    if (l === 0) for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) { // общи точки с плочките на heightAt
      const gx = ci * N + a - 1, gz = cj * N + b - 1, ti = Math.floor(gx / N), tj = Math.floor(gz / N);
      h[b * W + a] = ti < 0 || tj < 0 || ti >= HX * 2 / 64 || tj >= Math.ceil(HZ * 2 / 64) ? H(-HX + gx * HCELL, -HZ + gz * HCELL) : heightTile(ti, tj)[(gz - tj * N) * V + gx - ti * N];
    } else for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) h[b * W + a] = H(x0 + (a - 1) * cell, z0 + (b - 1) * cell);
    const n = V * V + V * 4, pos = new Float32Array(n * 3), mor = new Float32Array(n), nor = new Int8Array(n * 4), tint = new Uint8Array(n * 4), spl = new Uint8Array(n * 4);
    let lo = 1e9, hi = -1e9; const at = (a, b) => h[(b + 1) * W + a + 1], e = Math.min(cell, 8) / 2;
    shade.length = 0; if (l < 2) for (const q of nodesNear(x0 + size / 2, z0 + size / 2, size * 0.75)) if (q.type.startsWith('tree_') && q.type !== 'tree_dead') shade.push(q); // сянката под короните: контакт със земята и отвъд картата на сенките
    for (let b = 0, k = 0; b < V; b++) for (let a = 0; a < V; a++, k++) {
      const y = at(a, b), x = x0 + a * cell, z = z0 + b * cell; pos[k * 3] = a * cell; pos[k * 3 + 1] = y; pos[k * 3 + 2] = b * cell; if (y < lo) lo = y; if (y > hi) hi = y;
      mor[k] = a & 1 ? (b & 1 ? (at(a + 1, b - 1) + at(a - 1, b + 1)) / 2 : (at(a - 1, b) + at(a + 1, b)) / 2) : b & 1 ? (at(a, b - 1) + at(a, b + 1)) / 2 : y; if (cave) mor[k] = y;
      let dx, dz; if (l > 1) { dx = (H(x + e, z) - H(x - e, z)) / (2 * e); dz = (H(x, z + e) - H(x, z - e)) / (2 * e); } else { dx = (at(a + 1, b) - at(a - 1, b)) / (2 * cell); dz = (at(a, b + 1) - at(a, b - 1)) / (2 * cell); }
      const s = 127 / Math.sqrt(1 + dx * dx + dz * dz); nor[k * 4] = -dx * s; nor[k * 4 + 1] = s; nor[k * 4 + 2] = -dz * s;
      const g = groundAt(x, z, y, true, l ? 0 : 2); if (z < -HZ - 20) g.sand = 0; // леко засенчване в падините
      let ao = clamp(1 - ((at(a - 1, b) + at(a + 1, b) + at(a, b - 1) + at(a, b + 1)) / 4 - y) / cell * 0.55, 0.66, 1.12);
      if (shade.length) { let w = 0; for (const q of shade) { const r2 = (4.6 * q.scale) ** 2, d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < r2) w = Math.max(w, 1 - d / r2); } if (w) { ao *= 1 - w * 0.34; if (!g.city) g.forest = Math.max(g.forest, Math.min(0.5, w * 0.7)); } }
      if (l < 2 && poiAt(x, z) && colliderAt(x, z, 1.6)) { ao *= colliderAt(x, z, 0.5) ? 0.55 : 0.74; g.dirt = Math.max(g.dirt, 0.42); g.wear *= 0.6; }
      for (let q = 0; q < 3; q++) tint[k * 4 + q] = clamp(g.c[q] * ao * 255, 0, 255); tint[k * 4 + 3] = l * 40 + (g.city ? 15 : 0); if (g.city) { g.field = g.pave; g.forest = g.wear; }
      spl[k * 4] = g.dirt * 255; spl[k * 4 + 1] = g.sand * 255; spl[k * 4 + 2] = g.forest * 255; spl[k * 4 + 3] = g.field * 255;
    }
    let k = V * V; for (const f of EDGE) for (let i = 0; i < V; i++, k++) { const [a, b] = f(i), s = b * V + a; pos[k * 3] = pos[s * 3]; pos[k * 3 + 1] = pos[s * 3 + 1] - cell * 1.4; pos[k * 3 + 2] = pos[s * 3 + 2]; mor[k] = mor[s] - cell * 1.4; for (let q = 0; q < 4; q++) { nor[k * 4 + q] = nor[s * 4 + q]; tint[k * 4 + q] = tint[s * 4 + q]; spl[k * 4 + q] = spl[s * 4 + q]; } }
    const g = new THREE.BufferGeometry(); g.setIndex(INDEX); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aMorph', new THREE.BufferAttribute(mor, 1)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true)); g.setAttribute('aSplat', new THREE.BufferAttribute(spl, 4, true));
    const r = size * 0.71; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, (lo + hi) / 2, size / 2), Math.hypot(r, (hi - lo) / 2 + cell * 1.4)); g.boundingBox = new THREE.Box3(new THREE.Vector3(0, lo - cell, 0), new THREE.Vector3(size, hi, size));
    const m = new THREE.Mesh(g, mat); m.position.set(x0, 0, z0); m.receiveShadow = true; m.castShadow = l === 0; m.matrixAutoUpdate = false; m.updateMatrix(); m.visible = false;
    group.add(m); return { mesh: m, l, stamp: 0 };
  }
  const key = (l, i, j) => l * 1e8 + (i + 500) * 1e4 + (j + 500);
  const boxDist = (l, i, j) => { const s = 64 << l, x = -HX + i * s, z = -HZ + j * s, dx = Math.max(x - px, 0, px - x - s), dz = Math.max(z - pz, 0, pz - z - s); return Math.sqrt(dx * dx + dz * dz); };
  function get(l, i, j, d) { const k = key(l, i, j), c = chunks.get(k); if (c) return c; pending.push({ l, i, j, k, d }); return null; }
  function visit(l, i, j, out) { // връща true, ако областта е покрита с готови плочки
    if (l > 0 && (boxDist(l, i, j) < base * (1 << (l - 1)) || rocky(l, i, j) && boxDist(l, i, j) < 560)) {
      const t = []; let ok = true; for (let q = 0; q < 4; q++) ok = visit(l - 1, i * 2 + (q & 1), j * 2 + (q >> 1), t) && ok;
      if (ok) { for (const c of t) out.push(c); return true; }
      const own = chunks.get(key(l, i, j)); if (own) { out.push(own); return true; }
    }
    const c = get(l, i, j, boxDist(l, i, j)); if (c) { out.push(c); return true; } return false;
  }
  const TOP = LEVELS - 1, S = 64 << TOP, RI = [-1, Math.ceil(WORLD_W / S)], RJ = [-1, Math.ceil(WORLD_D / S)];
  /** Отвисоко далечните нива са по-подробни (иначе реките и брегът се губят в едрата мрежа). */
  const rise = () => 1 + { low: 0.8, medium: 0.5, high: 0.25 }[baseQuality(Q)] * smooth(30, 140, up);
  /** Плочките, които ще трябват след малко по посоката на движение: строят се след спешните, без да се показват. */
  function ahead() { const s = Math.hypot(vx, vz); if (s < 9) return; const ox = px, oz = pz, n = pending.length, t = Math.min(3, 90 / s); px += vx * t; pz += vz * t; const have = new Set(pending.map((p) => p.k)); for (let j = RJ[0]; j <= RJ[1]; j++) for (let i = RI[0]; i <= RI[1]; i++) visit(TOP, i, j, []); px = ox; pz = oz; pending = pending.filter((p, i) => i < n || !have.has(p.k) && (p.later = true)); }
  function select() {
    base = base0 * rise(); mat.userData.morph.value.x = base;
    pending = []; stamp++; const out = [];
    for (let j = RJ[0]; j <= RJ[1]; j++) for (let i = RI[0]; i <= RI[1]; i++) visit(TOP, i, j, out);
    ahead(); for (const c of sel) c.mesh.visible = false; for (const c of out) { c.mesh.visible = true; c.stamp = stamp; } sel = out;
  }
  setQuality(quality);
  return {
    material: () => mat,
    group, setQuality, setView(v) { if (v !== view) { view = v; setQuality(Q); } }, count: () => sel.length, chaka: () => pending.filter((p) => !p.later).length,
    update(cam, budgetMs = 5) {
      if (!plowed) { plowed = plow(cam.x, cam.z, (u, v, a) => { const q = 1 / (1 + a * a), cx = (u + 0.5) * 52, cz = (v + 0.5) * 36, X = (cx - cz * a) * q, Z = (cz + cx * a) * q; if (Math.abs(X) > HX || Math.abs(Z) > HZ) return 0; const k = regionIndexAt(X, Z); return k === 0 || k === 1 || k === 2 || k === 4 ? fieldType(k, u, v, a) : 0; }, first ? 90 : 1.5); first = false; }
      const jump = Math.hypot(cam.x - px, cam.z - pz), tn = performance.now(), dt = (tn - lastT) / 1000; if (jump > 5 && dt > 0.02) { const k = jump > 200 ? 0 : 1; vx += ((cam.x - px) / dt * k - vx) * 0.3; vz += ((cam.z - pz) / dt * k - vz) * 0.3; lastT = tn; const l = Math.hypot(vx, vz); if (l > 60) { vx *= 60 / l; vz *= 60 / l; } }
      up = cam.y - H(cam.x, cam.z);
      const tall = Math.abs(up - upAt) > 12; if (jump > 5 || tall || pending.length) {
        if (jump > 5 || tall) { upAt = up; px = cam.x; pz = cam.z; select(); }
        if (pending.length) {
          const t0 = performance.now(), limit = jump > 200 ? 2500 : budgetMs; // при телепорт се догонва наведнъж
          do {
            pending.sort((a, b) => (a.later ? 1 : 0) - (b.later ? 1 : 0) || b.l - a.l || a.d - b.d);
            for (const p of pending) { if (!chunks.has(p.k)) { const c = build(p.l, p.i, p.j); chunks.set(p.k, c); } if (performance.now() - t0 > limit) break; }
            select();
          } while (pending.length && performance.now() - t0 < limit);
        }
        if (chunks.size > 620) for (const [k, c] of chunks) if (c.stamp < stamp - 60 && c.l < TOP) { group.remove(c.mesh); c.mesh.geometry.dispose(); chunks.delete(k); if (chunks.size < 520) break; }
      }
    },
  };
}
