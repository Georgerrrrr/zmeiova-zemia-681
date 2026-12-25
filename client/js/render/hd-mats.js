// Материали за „високо" и „ултра": земя, градежи и скали върху HD пакета (hd-load.js). Физически верен блясък, отражение от небето,
// преливане по височина, скрити повторения, влага край водата; на ултра и паралакс отблизо. Докато слоят пътува, чете се обикновената текстура.
import * as THREE from 'three';
import { regionIndexAt } from '../../shared/world.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { atmo, U } from './world-atmo.js';
import { FALL } from './hd-load.js';

// ---------- влияние на областите: сухо, иглолистно, влажно, римско/крайбрежно
//               лудогорие        море          дунав            балкан          тракия         странджа     родопи          рила           дъно
const REG = [[0.35, 0, 0.3, 0], [0.55, 0, 0.1, 1], [0.6, 0, 0.1, 0.3], [0, 0.4, 0.85, 0], [1, 0, 0, 1], [0.1, 0, 1, 0.2], [0, 0.95, 0.6, 0.1], [0, 1, 0.45, 0.6], [0.4, 0, 0, 1]];
let regTex = null;
function regionMap() {
  if (regTex) return regTex; const C = 32, w = Math.ceil(WORLD_W / C), h = Math.ceil(WORLD_D / C); let a = new Float32Array(w * h * 4);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++) for (const v of REG[regionIndexAt(-WORLD_W / 2 + (i + 0.5) * C, -WORLD_D / 2 + (j + 0.5) * C)] || REG[0]) a[k++] = v;
  for (let p = 0; p < 3; p++) { const b = new Float32Array(a.length); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 4; c++) { let s = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s += a[(Math.min(h - 1, Math.max(0, j + y)) * w + Math.min(w - 1, Math.max(0, i + x))) * 4 + c]; b[(j * w + i) * 4 + c] = s / 9; } a = b; }
  regTex = new THREE.DataTexture(Uint8Array.from(a, (v) => v * 255), w, h); regTex.magFilter = regTex.minFilter = THREE.LinearFilter; regTex.needsUpdate = true; return regTex;
}

/** Общото: четене на слой (обикновен ↔ HD), преливане по височина и светлина от небето. */
const COMMON = (n, base, fall) => /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uG, uGN, uHC, uHM; uniform float uHas[${n}]; uniform vec3 uLightDir, uLightCol, uAmb;
const int FB[${n}] = int[${n}](${fall.join(', ')});
struct Sur { vec3 c; vec2 n; float r, h, a; };
Sur rd(int l, vec2 u, vec2 a, vec2 b){
  float k = uHas[l]; Sur s = Sur(vec3(0.0), vec2(0.0), 0.9, 0.5, 1.0);
  if (k < 1.0) { float f = float(FB[l]); s.c = textureGrad(uG, vec3(u, f), a, b).rgb; s.n = textureGrad(uGN, vec3(u, f), a, b).rg * 2.0 - 1.0; s.h = clamp(dot(s.c, vec3(0.8)), 0.0, 1.0); }
  if (k > 0.0) { vec4 C = textureGrad(uHC, vec3(u, float(l)), a, b), M = textureGrad(uHM, vec3(u, float(l)), a, b); s.c = mix(s.c, C.rgb, k); s.a = mix(1.0, C.a, k); s.n = mix(s.n, M.rg * 2.0 - 1.0, k); s.r = mix(s.r, M.b, k); s.h = mix(s.h, M.a, k); }
  return s;
}
Sur mx(Sur p, Sur q, float t){ return Sur(mix(p.c, q.c, t), mix(p.n, q.n, t), mix(p.r, q.r, t), mix(p.h, q.h, t), mix(p.a, q.a, t)); }
/** Горният слой влиза първо в ниското на долния: ръбът следва камъчетата, не размита линия. */
float hw(float hp, float hq, float w){ float A = hp + 1.0 - w, B = hq * 0.9 + w, m = max(A, B) - 0.16, x = max(A - m, 0.0), y = max(B - m, 0.0); return y / (x + y) * smoothstep(0.0, 0.05, w); }
vec3 envSky(vec3 N, vec3 V, float r){ // небето като източник: отражението се размива с грапавостта
  vec3 R = normalize(mix(reflect(-V, N), N, r * r)); vec3 avg = uSkyHor * 0.62 + uSkyTop * 0.38, gr = (uAmb * 0.5 + uLightCol * max(uLightDir.y, 0.0) * 0.16) * vec3(0.30, 0.27, 0.19);
  vec3 s = mix(skyBase(normalize(vec3(R.x, max(R.y, 0.0) + 0.01, R.z))), avg, smoothstep(0.25, 0.9, r)); float e = 0.10 + r * 0.45; return mix(gr, s, smoothstep(-e, e, R.y));
}`;
const LIGHT = (s) => s
  .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
  .replace('#include <lights_fragment_end>', /* glsl */`{ vec3 Nw = inverseTransformDirection(geometryNormal, viewMatrix), Vw = normalize(cameraPosition - vWPos); radiance += envSky(Nw, Vw, material.roughness);
      irradiance *= 0.93 + 0.14 * dot(Nw, normalize(vec3(uSunDir.x, 0.3, uSunDir.z))); } // откъм слънцето небето е по-светло
    #include <lights_fragment_end>`)
  .replace('#include <aomap_fragment>', /* glsl */`{ float nv = saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectDiffuse *= gA; reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, gA, material.roughness); reflectedLight.directDiffuse *= mix(1.0, gA, 0.4); reflectedLight.directSpecular *= gA; }`);
const bind = (s, T, k) => { const h = T.hd.uniforms[k]; Object.assign(s.uniforms, { uG: { value: T[k] }, uGN: { value: T[k + 'N'] }, uHC: h.c, uHM: h.m, uHas: h.has, uLightDir: U.uLightDir, uLightCol: U.uLightCol, uAmb: U.uAmb }); };

// ---------- земя
const G_PARS = /* glsl */`uniform sampler2D uNoise, uReg; uniform vec4 uMapB; varying vec4 vTint; varying vec4 vSplat; varying vec3 vN; vec3 gNW; float gR = 0.9, gM = 0.0, gA = 1.0;
/** Без видимо повторение: два отместени прочита, избрани от едър шум и прелети по височина. */
Sur st(int l, vec2 u, vec2 a, vec2 b){
  float k = texture2D(uNoise, u * 0.043 + float(l) * 0.17).g * 9.0, i = floor(k), f = k - i; Sur p = rd(l, u + sin(vec2(3.0, 7.0) * i) * 0.5, a, b); if (f < 0.2) return p;
  Sur q = rd(l, u + sin(vec2(3.0, 7.0) * (i + 1.0)) * 0.5, a, b); if (f > 0.8) return q; return mx(p, q, smoothstep(0.2, 0.8, f + (q.h - p.h) * 0.3));
}
#ifdef ULTRA
vec2 plx(int l, vec2 p, float sc, float dep, vec2 dx, vec2 dy, vec3 V, float n){ // релеф с дълбочина: лъчът върви през картата на височините
  vec2 o = -V.xz / max(V.y, 0.3) * dep, u = vec2(0.0); float t = 0.0, d = 1.0 / n, h0 = 1.0, h = 1.0; vec2 a = dx * sc, b = dy * sc;
  for (float i = 0.0; i < n; i++) { h = textureGrad(uHM, vec3((p + o * t) * sc, float(l)), a, b).a; if (h >= 1.0 - t) break; h0 = h; t += d; }
  float e1 = h - (1.0 - t), e0 = (1.0 - t + d) - h0; return o * (t - d * clamp(e1 / max(e1 + e0, 1e-3), 0.0, 1.0));
}
#endif`;
const G_MAP = /* glsl */`
vec3 nW = normalize(vN); vec2 p = vWPos.xz, dx = dFdx(p), dy = dFdy(p); vec3 Vv = cameraPosition - vWPos; float dist = length(Vv); Vv /= dist;
vec4 nz = texture2D(uNoise, p * 0.021), nf = texture2D(uNoise, p * 0.0043), rg = texture2D(uReg, (p - uMapB.xy) / uMapB.zw + (nf.rg - 0.5) * 0.02); rg = clamp(rg + (nz - 0.5) * 0.25, 0.0, 1.0);
float far = smoothstep(12.0, 90.0, dist), nearK = 1.0 - smoothstep(60.0, 180.0, dist); bool city = vTint.a > 0.5; int pv = rg.a > 0.45 ? 7 : 18;
#ifdef ULTRA
{ float k = 1.0 - smoothstep(9.0, 18.0, dist); if (k > 0.0 && nW.y > 0.8) {
  if (city && vSplat.w > 0.3 && uHas[pv] >= 1.0) p += plx(pv, p, 0.36, 0.055 * k * smoothstep(0.3, 0.6, vSplat.w), dx, dy, Vv, 14.0);
  else if (!city && vSplat.w > 0.8 && uHas[6] >= 1.0) { mat2 rt = mat2(0.92, -0.39, 0.39, 0.92); vec3 v2 = Vv; v2.xz = rt * Vv.xz; p += transpose(rt) * plx(6, rt * p, 0.11, 0.16 * k * smoothstep(0.8, 1.0, vSplat.w), rt * dx, rt * dy, v2, 12.0); }
  else if (city && vSplat.x > 0.5 && uHas[1] >= 1.0) p += -Vv.xz / max(Vv.y, 0.35) * (1.0 - rd(1, p * 0.27, dx * 0.27, dy * 0.27).h) * 0.02 * k; } }
#endif
#define AT(l, s) st(l, p * s, dx * s, dy * s)
Sur A = AT(0, 0.31); { float wd = smoothstep(0.42, 0.62, rg.r), wl = smoothstep(0.45, 0.65, rg.b) * (1.0 - wd); // степна трева, ливада
  if (wd > 0.01) { Sur q = AT(11, 0.27); A = mx(A, q, hw(A.h, q.h, wd * 0.85)); } else if (wl > 0.01) { Sur q = AT(10, 0.22); A = mx(A, q, hw(A.h, q.h, wl * 0.8)); } }
vec3 g1 = mix(A.c, rd(0, p.yx * 0.071 + 0.37, dx.yx * 0.071, dy.yx * 0.071).c, far * 0.6) * 4.9; g1 = mix(g1 * g1 * 0.62 + g1 * 0.2, g1 * 0.9, far); float lum = mix(dot(g1, vec3(0.333)), 1.0, far * 0.25);
vec3 tint = vTint.rgb * vTint.rgb, dry = vec3(dot(tint, vec3(0.5, 0.45, 0.1))) * vec3(1.25, 1.08, 0.66); tint = mix(tint, dry, smoothstep(0.48, 0.78, nz.r * 0.6 + nf.g * 0.4) * 0.38);
A.c = tint * g1 * (0.78 + nf.r * 0.42); A.n *= 0.9; float moist = 0.0;
float wF = clamp(vSplat.z * 1.35 - 0.12 + (nz.g - 0.5) * 0.7, 0.0, 1.0);
if (wF > 0.01) { Sur f = AT(5, 0.23); float wv = rg.g > 0.45 ? smoothstep(0.45, 0.66, rg.g) : smoothstep(0.45, 0.25, rg.g) * smoothstep(0.42, 0.56, nf.g * 0.6 + nz.b * 0.35); // букова шума, борови игли
  if (wv > 0.01) { Sur q; if (rg.g > 0.45) q = AT(15, 0.25); else q = AT(14, 0.30); f = mx(f, q, hw(f.h, q.h, wv)); } f.c *= 0.8 + 0.4 * nz.r; A = mx(A, f, hw(A.h, f.h, wF) * (1.0 - far * 0.4)); }
if (vSplat.w > 0.01 && !city) { mat2 rt = mat2(0.92, -0.39, 0.39, 0.92); Sur f = rd(6, rt * p * 0.11, rt * dx * 0.11, rt * dy * 0.11); f.n = transpose(rt) * f.n; float k = smoothstep(0.0, 0.3, vSplat.w); vec3 gc = A.c; A = mx(A, f, k * 0.85); A.c = mix(gc, vSplat.w > 0.8 ? f.c : mix(gc, f.c, 0.45), k); }
float hy = vWPos.y + (nz.r - 0.5) * 24.0 + (nf.g - 0.5) * 34.0, stp = nW.y + (nz.r - 0.5) * 0.14 + (nz.a - 0.5) * 0.06, dry1 = 1.0 - clamp(vSplat.x * 1.6 + vSplat.y * 1.6, 0.0, 1.0);
float wA = smoothstep(78.0, 128.0, hy) * smoothstep(0.98, 0.9, nW.y + (nf.r - 0.5) * 0.12) * dry1; wA = max(wA, smoothstep(128.0, 165.0, hy) * smoothstep(0.42, 0.62, nz.g) * dry1) * 0.92;
if (wA > 0.01) { Sur q = AT(9, 0.085); q.c *= mix(vec3(1.0), vTint.rgb * 2.4, 0.4); q.n *= 1.2; A = mx(A, q, hw(A.h, q.h, wA)); }
float wC = smoothstep(0.88, 0.8, stp) * smoothstep(0.62, 0.76, stp) * smoothstep(0.38, 0.6, nz.g + 0.12) * smoothstep(24.0, 90.0, hy); wC = max(wC, smoothstep(150.0, 190.0, hy) * smoothstep(0.56, 0.66, nz.r * 0.6 + nf.r * 0.4) * dry1);
float riv = smoothstep(0.05, 0.5, vSplat.y) * smoothstep(1.0, 2.2, vWPos.y), bed = riv * smoothstep(4.0, 12.0, vWPos.y); wC = max(wC, bed);
if (wC > 0.01) { Sur q; if (bed > 0.01) { q = AT(19, 0.26); q.c *= 0.9; } else q = AT(8, 0.17); q.n *= 1.2; A = mx(A, q, hw(A.h, q.h, wC)); }
float wS = smoothstep(0.3, 0.7, vSplat.y + (nz.g - 0.5) * 0.5) * (1.0 - smoothstep(4.0, 10.0, vWPos.y));
if (wS > 0.01) { Sur q = AT(3, 0.2); A = mx(A, q, hw(A.h, q.h, wS)); }
float wM = smoothstep(0.06, 0.3, vSplat.y + (nz.a - 0.5) * 0.16) * smoothstep(0.95, 0.55, vSplat.y) * smoothstep(1.0, 2.2, vWPos.y) * (1.0 - smoothstep(5.0, 12.0, vWPos.y)); // тиня край реките
if (wM > 0.01) { Sur q = AT(13, 0.24); A = mx(A, q, hw(A.h, q.h, wM)); }
float wD = vSplat.x + (nz.a - 0.5) * 0.32;
if (wD > 0.12) { Sur q = AT(1, 0.27); float e = smoothstep(0.5, 0.72, rg.r); if (e > 0.01) { Sur q2 = AT(12, 0.24); q = mx(q, q2, hw(q.h, q2.h, e)); } q.c *= 0.86 + nz.r * 0.3 + nf.g * 0.2; wD = clamp((wD - 0.12) * 1.35, 0.0, 1.0); A = mx(A, q, hw(A.h, q.h, wD)); }
if (city && vSplat.w > 0.02) { float w = clamp(vSplat.w * 1.3 - 0.15 + (nz.r - 0.5) * 0.5, 0.0, 1.0); Sur q = rd(pv, p * 0.36, dx * 0.36, dy * 0.36); q.c *= vec3(1.03, 0.97, 0.88) * (0.82 + 0.35 * nz.g); q.n *= 1.15; A = mx(A, q, hw(A.h, q.h, w)); }
gNW = nW + vec3(A.n.x, 0.0, A.n.y) * nearK * 0.95;
#ifdef ULTRA
{ float k = (1.0 - smoothstep(3.0, 11.0, dist)) * uHas[1]; if (k > 0.0) { vec4 d = textureGrad(uHM, vec3(p * 1.73, 1.0), dx * 1.73, dy * 1.73); gNW.xz += (d.rg * 2.0 - 1.0) * 0.4 * k; A.c *= 1.0 + (d.a - 0.45) * 0.3 * k; } } // зърно отблизо
#endif
float wR = 1.0 - smoothstep(0.7, 0.82, stp);
if (wR > 0.01) {
  vec3 w3 = pow(abs(nW), vec3(6.0)); float zx = w3.x / (w3.x + w3.z + 1e-4); Sur R = Sur(vec3(0.0), vec2(0.0), 0.0, 0.0, 0.0); vec3 rn = vec3(0.0); float W = 0.0;
  float ss = (1.0 - rg.g) * (1.0 - rg.b) * smoothstep(0.45, 0.6, nf.b + 0.3 * rg.r), ms = smoothstep(0.35, 0.7, rg.b + (nz.g - 0.5) * 0.8) * (1.0 - smoothstep(110.0, 160.0, vWPos.y)); int alt = ss > ms * 0.8 ? 16 : 17; float wa = abs(ss - ms * 0.8) * 1.6; wa = clamp(wa, 0.0, 1.0) * (alt == 17 ? 0.75 : 1.0);
  for (int i = 0; i < 2; i++) { float w = i == 0 ? zx : 1.0 - zx; if (w < 0.08) continue; vec2 q = (i == 0 ? vWPos.zy : vWPos.xy) * 0.085, qa = clamp(dFdx(q), -0.2, 0.2), qb = clamp(dFdy(q), -0.2, 0.2);
    Sur s = rd(2, q, qa, qb), t = rd(2, q * 0.27 + 0.4, qa * 0.27, qb * 0.27); s.c = mix(s.c, t.c, 0.4); s.n = s.n * 0.9 + t.n * 0.8; if (wa > 0.02) { float sc = alt == 16 ? 1.3 : 2.6; Sur m = rd(alt, q * sc, qa * sc, qb * sc); s = mx(s, m, hw(s.h, m.h, wa)); }
    w *= 0.4 + s.h; W += w; R.c += s.c * w; R.r += s.r * w; R.h += s.h * w; R.a += s.a * w; rn += (i == 0 ? vec3(0.0, s.n.y, s.n.x) : vec3(s.n, 0.0)) * w; }
  R.c /= W; R.r /= W; R.h /= W; R.a /= W; rn /= W;
  R.c *= mix(vec3(1.10, 1.02, 0.88), vec3(0.94, 0.98, 1.04), smoothstep(45.0, 140.0, vWPos.y)) * (0.74 + 0.4 * nf.g + 0.12 * sin(vWPos.y * 0.7 + nz.r * 5.0));
  R.c = mix(R.c, R.c * vec3(0.66, 0.82, 0.42), smoothstep(0.5, 0.75, stp) * 0.6 * (1.0 - smoothstep(130.0, 165.0, vWPos.y))); wR = hw(A.h, R.h, wR); A = mx(A, R, wR); gNW = mix(gNW, nW + rn * 1.1 * (1.0 - smoothstep(120.0, 420.0, dist)), wR);
}
{ // влага: край морето приливът, край реките брегът; водата пълни ниското и заглажда
  float wet = smoothstep(0.75, 0.1, vWPos.y + (nz.g - 0.5) * 0.4) * wS; wet = max(wet, smoothstep(0.2, 0.62, vSplat.y + (nz.g - 0.5) * 0.3) * smoothstep(1.0, 2.0, vWPos.y) * (1.0 - smoothstep(0.9, 0.7, nW.y))); wet = max(wet, wM * 0.75);
  if (wet > 0.0) { float pool = smoothstep(0.55, 0.15, A.h + (1.0 - wet) * 0.8); A.c *= mix(1.0, 0.52, wet); A.r = mix(A.r, mix(0.42, 0.07, pool), wet); gNW = mix(gNW, nW, wet * (0.25 + 0.7 * pool)); A.a = mix(A.a, 1.0, pool); } }
float wN = smoothstep(196.0, 214.0, vWPos.y + (nz.r - 0.5) * 34.0 + (nf.r - 0.5) * 44.0 + (nW.y - 0.8) * 46.0 - nW.z * 46.0) * smoothstep(0.5, 0.7, stp);
if (wN > 0.01) { Sur q = AT(4, 0.13); q.c *= 0.88; float t = hw(A.h, q.h, wN); A = mx(A, q, t); gNW = mix(gNW, nW + vec3(q.n.x, 0.0, q.n.y) * 0.8, t); }
if (vWPos.y < 0.12) A.c *= mix(1.0, 0.6, smoothstep(0.12, -0.35, vWPos.y));
float cl = smoothstep(0.5, 0.72, texture2D(uNoise, vWPos.xz * 0.0011 + vec2(uTime * 0.0016, uTime * 0.0007)).r) * (1.0 - uNight);
gR = clamp(mix(A.r, 0.92, far * 0.6), 0.05, 1.0); gA = mix(A.a, 1.0, far * 0.6); diffuseColor.rgb = A.c * (1.0 - 0.38 * cl);`;

/** Земя за високо/ултра. Геометрията, цветът по области и маските идват от world-terrain.js. */
export function groundHD(T, noiseTex, quality) {
  const m = atmo(new THREE.MeshStandardMaterial({ color: 0xffffff }), (s) => {
    bind(s, T, 'ground'); s.uniforms.uNoise = { value: noiseTex }; s.uniforms.uReg = { value: regionMap() }; s.uniforms.uMapB = { value: new THREE.Vector4(-WORLD_W / 2, -WORLD_D / 2, WORLD_W, WORLD_D) }; s.uniforms.uMorph = m.userData.morph;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aMorph; attribute vec4 aTint; attribute vec4 aSplat; varying vec4 vTint; varying vec4 vSplat; varying vec3 vN; uniform vec3 uCam; uniform vec2 uMorph;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; { vec2 wp = (modelMatrix * vec4(position, 1.0)).xz; float r = uMorph.x * exp2(floor(aTint.a * 255.0 / 40.0 + 0.2));
        float k = clamp((distance(wp, uCam.xz) / r - 0.68) / 0.27, 0.0, 1.0); transformed.y = mix(position.y, aMorph, k); }
        vTint = aTint; { float L = floor(aTint.a * 255.0 / 40.0 + 0.2); vTint.a = (aTint.a * 255.0 - L * 40.0) / 15.0; } vSplat = aSplat; vN = normal;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(objectNormal, 0.0)).xyz);');
    s.fragmentShader = LIGHT(s.fragmentShader.replace('#include <dithering_pars_fragment>', COMMON(FALL.ground.length, 10, FALL.ground) + G_PARS).replace('#include <map_fragment>', G_MAP)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(gNW), 0.0)).xyz);'));
  }, 'terrHD' + quality);
  m.userData.morph = { value: new THREE.Vector2(100, 0) }; m.defines = { ...m.defines, ...(quality === 'ultra' ? { ULTRA: 1 } : {}) }; return m;
}

// ---------- градежи и скали
/** Вариант на градежа 0..3 по област: 0 чисто, 1 друг майстор, 2 мъх и старост. Стените и кулите на един град са от един камък. */
const VAR = [[0.45, 0.85], [0.5, 0.92], [0.4, 0.85], [0.2, 0.55], [0.5, 0.95], [0.2, 0.55], [0.15, 0.45], [0.2, 0.55]];
export function buildVariant(piece, x, z) { const f = Math.abs(/^stone$|wall|tower|gate|palisade/.test(piece.t) ? [...String(piece.poi)].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) * 0.6180339 % 1 : (Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1)), v = VAR[regionIndexAt(x, z)] || VAR[0]; return f < v[0] ? 0 : f < v[1] ? 1 : 2; }
/** Записва варианта в алфата на цвета: [[първи връх, вариант], …]. */
export function tagVariants(geo, ranges) { const c = geo.attributes.aCol; ranges.forEach(([a, v], i) => { const b = ranges[i + 1]?.[0] ?? c.count; for (let k = a; k < b; k++) c.array[k * 4 + 3] = v * 60; }); }

const B_PARS = /* glsl */`varying vec3 vC; varying vec2 vT; varying vec3 vL; varying vec3 vO; varying vec3 vNO; varying vec2 vVr; vec3 gN = vec3(0.0); float gR = 0.9, gM = 0.0, gA = 1.0;
int pick(int l, int v){ if (v == 0) return l; if (l == 0) return v == 1 ? 16 : 17; if (l == 1) return 18; if (l == 2) return 21; if (l == 3) return 23; if (l == 4) return v == 1 ? 4 : 24; if (l == 5) return 22; if (l == 8) return v == 1 ? 19 : 20; return l; }
float deep(int l){ // дълбочина на релефа в метри
  return l == 1 || l == 18 ? 0.05 : l == 8 || l == 19 || l == 20 ? 0.045 : l == 2 || l == 21 ? 0.055 : l == 4 || l == 24 ? 0.07 : l == 5 || l == 22 ? 0.07 : l == 3 || l == 23 ? 0.014 : l == 0 || l == 16 ? 0.02 : l == 17 ? 0.03 : l == 14 || l == 27 ? 0.03 : l == 7 ? 0.006 : 0.0; }`;
const B_MAP = /* glsl */`float layF = floor(vL.x + 0.5); int lay = int(layF); float bd = distance(vWPos, cameraPosition); bool tri = lay == 10 || lay == 11; Sur S; vec2 dux = dFdx(vT), duy = dFdy(vT); vec3 q3 = vO * vL.z, qx = dFdx(q3), qy = dFdy(q3);
vec3 e1 = dFdx(vWPos), e2 = dFdy(vWPos), Nf = normalize(cross(e1, e2)); float det = dux.x * duy.y - dux.y * duy.x; bool okT = abs(det) > 1e-12; vec3 tgU = vec3(0.0), btU = vec3(0.0); if (okT) { tgU = (e1 * duy.y - e2 * dux.y) / det; btU = (e2 * dux.x - e1 * duy.x) / det; }
if (tri) {
  vec3 Nt = normalize(vNO), w = pow(abs(Nt), vec3(5.0)); w /= w.x + w.y + w.z; S = Sur(vec3(0.0), vec2(0.0), 0.0, 0.0, 0.0); float W = 0.0; int alt = lay; float wa = 0.0;
  if (lay == 10) { float f = fract(vVr.y * 7.3 + 0.13); alt = f < 0.5 ? 25 : 26; wa = f < 0.2 ? 0.0 : f < 0.5 ? 0.9 : smoothstep(-0.2, 0.9, Nt.y) * 0.95; } // сив напукан варовик или мъх отгоре
  for (int i = 0; i < 3; i++) { float k = i == 0 ? w.x : i == 1 ? w.y : w.z; if (k < 0.06) continue; vec2 u = i == 0 ? q3.zy : i == 1 ? q3.xz : q3.xy, a = i == 0 ? qx.zy : i == 1 ? qx.xz : qx.xy, b = i == 0 ? qy.zy : i == 1 ? qy.xz : qy.xy;
    Sur s = rd(lay, u, a, b); if (wa > 0.02) { float sc = alt == 26 ? 1.7 : 1.0; Sur m = rd(alt, u * sc, a * sc, b * sc); s = mx(s, m, hw(s.h, m.h, wa)); }
    k *= 0.35 + s.h; W += k; S.c += s.c * k; S.r += s.r * k; S.a += s.a * k; S.h += s.h * k; gN += (i == 0 ? vec3(0.0, s.n.y, s.n.x) : i == 1 ? vec3(s.n.x, 0.0, s.n.y) : vec3(s.n, 0.0)) * k; }
  S.c /= W; S.r /= W; S.a /= W; S.h /= W; gN /= W; if (lay == 10) S.c = mix(S.c, S.c * vec3(0.72, 0.86, 0.5), smoothstep(0.55, 0.95, Nt.y) * 0.45);
} else {
  int l2 = pick(lay, int(vVr.x + 0.5)); if (lay == 14) l2 = fract(vVr.y * 5.1) < 0.35 ? 27 : 14; vec2 u = vT;
  #ifdef ULTRA
  { float D = deep(l2) * (1.0 - smoothstep(10.0, 22.0, bd)); if (D > 0.0005 && okT && uHas[l2] >= 1.0) { // паралакс
    vec3 V = (cameraPosition - vWPos) / bd; float vn = max(abs(dot(V, Nf)), 0.28); vec2 o = -vec2(dot(V, tgU) / max(dot(tgU, tgU), 1e-6), dot(V, btU) / max(dot(btU, btU), 1e-6)) / vn * D; const float n = 14.0; float t = 0.0, h0 = 1.0, h = 1.0;
    for (float i = 0.0; i < n; i++) { h = textureGrad(uHM, vec3(u + o * t, float(l2)), dux, duy).a; if (h >= 1.0 - t) break; h0 = h; t += 1.0 / n; } float a = h - (1.0 - t), b = (1.0 - t + 1.0 / n) - h0; u += o * (t - clamp(a / max(a + b, 1e-3), 0.0, 1.0) / n); } }
  #endif
  S = rd(l2, u, dux, duy);
  #ifdef ULTRA
  { float k = (1.0 - smoothstep(2.5, 9.0, bd)) * uHas[15]; if (k > 0.0 && lay != 7 && lay != 13 && lay != 6) { vec4 d = textureGrad(uHM, vec3(vT * 4.7, 15.0), dux * 4.7, duy * 4.7); S.n += (d.rg * 2.0 - 1.0) * 0.3 * k; S.c *= 1.0 + (d.a - 0.45) * 0.22 * k; } }
  #endif
}
if (lay == 9) { S.c = mix(vec3(0.66, 0.64, 0.59), S.c * (1.0 + 0.25 * (1.0 - uHas[9])), mix(0.42, 0.85, uHas[9])); if (dot(vC, vec3(0.333)) < 0.2) { gM = 0.85; S.r = 0.5; S.c = vec3(0.75); } } // мрамор; тъмното е ковано желязо
vec3 bC = S.c * vC; if (lay >= 1 && lay <= 4) { float bl = dot(bC, vec3(0.3, 0.55, 0.15)); bC = mix(vec3(bl) * vec3(1.06, 1.0, 0.92), bC, 0.72); }
float bL = dot(S.c, vec3(0.333)); bC *= 0.88 + 0.24 * (0.5 + 0.5 * sin(vWPos.x * 0.31 + vWPos.y * 0.9 + sin(vWPos.z * 0.27) * 2.0));
float lampM = lay == 13 ? step(0.8, vL.y) : 0.0; diffuseColor.rgb = mix(bC, vec3(0.035, 0.032, 0.03), lampM * (1.0 - uNight)); gR = clamp(mix(S.r, 0.16, lampM), 0.05, 1.0); gA = S.a;`;

/** Градежи и скали за високо/ултра: същите атрибути като в world-mats.js. */
export function buildHD(T, quality, defines = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff }); m.defines = { ...m.defines, ...defines, ...(quality === 'ultra' ? { ULTRA: 1 } : {}) };
  return atmo(m, (s) => {
    bind(s, T, 'build');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aCol, aLay; varying vec3 vC; varying vec2 vT; varying vec3 vL; varying vec3 vO; varying vec3 vNO; varying vec2 vVr; uniform float uTime;
      #ifdef SHAKE
      attribute vec2 aInst;
      #endif`).replace('#include <begin_vertex>', `vec3 transformed = position; vC = aCol.rgb * aCol.rgb * 2.0; vT = uv; vL = vec3(aLay.x, aLay.y / 255.0, aLay.w / 200.0); vO = position; vNO = normal; vVr = vec2(aCol.a * 4.25, 0.0);
      #ifdef SHAKE
        float sh = uTime - aInst.x; if (sh >= 0.0 && sh < 0.6) transformed.xz += sin(sh * 48.0) * exp(-sh * 7.0) * 0.07;
        vC *= 0.84 + 0.3 * aInst.y; vO += aInst.y * 7.0; vVr = vec2(0.0, aInst.y);
        #ifdef USE_INSTANCING
          vL.z *= clamp(length(instanceMatrix[0].xyz), 0.6, 6.0);
        #endif
      #endif
      #ifdef FLAG
        if (aLay.z > 0.5) { float w = uv.x; vec4 q = modelMatrix * vec4(position, 1.0); transformed.y += sin(uTime * 3.1 - w * 5.0 + q.x) * 0.16 * w; transformed.x += cos(uTime * 2.3 - w * 4.0 + q.z) * 0.12 * w; }
      #endif`);
    s.fragmentShader = LIGHT(s.fragmentShader.replace('#include <dithering_pars_fragment>', COMMON(FALL.build.length, 16, FALL.build) + B_PARS).replace('#include <map_fragment>', B_MAP)
      .replace('#include <normal_fragment_maps>', /* glsl */`{ float nk = 1.0 - smoothstep(60.0, 160.0, bd); if (nk > 0.0) { if (tri) normal = normalize(normal + mat3(viewMatrix) * gN * 1.0 * nk); else if (okT) normal = normalize(normal + mat3(viewMatrix) * (normalize(tgU) * S.n.x + normalize(btU) * S.n.y) * nk); } }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`{ float em = vL.y; vec3 eC = S.c * vC;
        if (lay == 10 && em > 0.005 && em < 0.6) totalEmissiveRadiance += vec3(3.2, 0.62, 0.08) * smoothstep(0.17, 0.02, bL) * em * (0.75 + 0.35 * sin(uTime * 1.3 + vWPos.y * 1.5 + vWPos.x)) * mix(0.8, 1.6, uNight);
        else totalEmissiveRadiance += eC * em * mix(mix(0.5, 0.0, lampM), 2.2, uNight); }`));
  }, 'buildHD' + quality + JSON.stringify(m.defines));
}
