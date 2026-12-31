// Материали за „високо" и „ултра": земя, градежи и скали върху HD пакета (hd-load.js). Физически верен блясък, отражение от небето,
// преливане по височина, скрити повторения, влага край водата; на ултра и паралакс отблизо. Докато слоят пътува, чете се обикновената текстура.
import * as THREE from 'three';
import { regionIndexAt } from '../../shared/world.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { atmo, U } from './world-atmo.js';
import { FALL } from './hd-load.js';
import { OT_PARS, OT_FIELD, otTop, otgoreUniforms } from './world-otgore.js';

// ---------- влияние на областите: сухо, иглолистно, влажно, римско/крайбрежно
//               лудогорие        море          дунав            балкан          тракия         странджа     родопи          рила           дъно
const REG = [[0.35, 0, 0.3, 0], [0.55, 0, 0.1, 1], [0.6, 0, 0.1, 0.3], [0, 0.4, 0.85, 0], [1, 0, 0, 1], [0.1, 0, 1, 0.2], [0, 0.95, 0.6, 0.1], [0, 1, 0.45, 0.6], [0.4, 0, 0, 1], [0.5, 0, 0.15, 0.5]];
let regTex = null;
function regionMap() {
  if (regTex) return regTex; const C = 32, w = Math.ceil(WORLD_W / C), h = Math.ceil(WORLD_D / C); let a = new Float32Array(w * h * 4);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++) for (const v of REG[regionIndexAt(-WORLD_W / 2 + (i + 0.5) * C, -WORLD_D / 2 + (j + 0.5) * C)] || REG[0]) a[k++] = v;
  for (let p = 0; p < 3; p++) { const b = new Float32Array(a.length); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 4; c++) { let s = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s += a[(Math.min(h - 1, Math.max(0, j + y)) * w + Math.min(w - 1, Math.max(0, i + x))) * 4 + c]; b[(j * w + i) * 4 + c] = s / 9; } a = b; }
  regTex = new THREE.DataTexture(Uint8Array.from(a, (v) => v * 255), w, h); regTex.magFilter = regTex.minFilter = THREE.LinearFilter; regTex.needsUpdate = true; return regTex;
}

/** Едри петна по земята: сухо, свежо и светлина на десетки метри. Същата сметка за тревата прави macro() в world-terrain.js, затова стръковете и пръстта под тях са от един цвят. */
export const MACRO = /* glsl */`
vec3 macro(vec3 t, vec2 z, vec2 f){ // z, f: ситният и едрият прочит на шума
  float l = dot(t, vec3(0.3, 0.6, 0.1)), k = z.x * 0.45 + f.y * 0.55; t = mix(t, l * vec3(1.34, 1.04, 0.44), smoothstep(0.49, 0.63, k) * 0.42); t = mix(t, l * vec3(0.70, 1.06, 0.42), smoothstep(0.51, 0.39, k) * 0.55);
  return t * max(0.84 + (f.x - 0.5) * 0.9 + (z.y - 0.5) * 0.7, 0.45);
}`;
/** Средна светлост на слоевете: спрямо нея се притиска контрастът, за да не искри земята на точки. */
const LUM = [0.195, 0.115, 0.198, 0.351, 0.819, 0.071, 0.098, 0.187, 0.206, 0.091, 0.199, 0.158, 0.187, 0.047, 0.068, 0.081, 0.187, 0.105, 0.148, 0.182], EASE = [0, 0.42, 0, 0.2, 0, 0.45, 0.3, 0, 0.12, 0.3, 0, 0, 0.35, 0.3, 0.5, 0.45, 0, 0, 0, 0.1];

/** Общото: четене на слой (обикновен ↔ HD), преливане по височина и светлина от небето. */
const COMMON = (n, base, fall) => /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uG, uGN, uHC, uHM; uniform float uHas[${n}]; uniform vec3 uLightDir, uLightCol, uAmb;
const int FB[${n}] = int[${n}](${fall.join(', ')});
struct Sur { vec3 c; vec2 n; float r, h, a; };
Sur rd(int l, vec2 u, vec2 a, vec2 b){
  float k = uHas[l]; Sur s = Sur(vec3(0.0), vec2(0.0), 0.9, 0.5, 1.0);
  if (k < 1.0) { float f = float(FB[l]); s.c = textureGrad(uG, vec3(u, f), a, b).rgb; s.n = textureGrad(uGN, vec3(u, f), a, b).rg * 2.0 - 1.0; s.h = clamp(dot(s.c, vec3(0.8)), 0.0, 1.0); }
  if (k > 0.0) { vec4 C = textureGrad(uHC, vec3(u, float(l)), a, b), M = textureGrad(uHM, vec3(u, float(l)), a, b); s.c = mix(s.c, C.rgb KC, k); s.a = mix(1.0, C.a, k); s.n = mix(s.n, M.rg * 2.0 - 1.0, k); s.r = mix(s.r, M.b, k); s.h = mix(s.h, M.a, k); }
  return s;
}
Sur mx(Sur p, Sur q, float t){ return Sur(mix(p.c, q.c, t), mix(p.n, q.n, t), mix(p.r, q.r, t), mix(p.h, q.h, t), mix(p.a, q.a, t)); }
/** Горният слой влиза първо в ниското на долния: ръбът следва камъчетата, не размита линия. */
float hw(float hp, float hq, float w){ float A = hp + 1.0 - w, B = hq * 0.9 + w, m = max(A, B) - 0.16, x = max(A - m, 0.0), y = max(B - m, 0.0); return y / (x + y) * smoothstep(0.0, 0.05, w); }
vec3 envSky(vec3 N, vec3 V, float r){ // небето като източник: отражението се размива с грапавостта
  vec3 R = normalize(mix(reflect(-V, N), N, r * r)); vec3 avg = uSkyHor * 0.62 + uSkyTop * 0.38, gr = (uAmb * 0.5 + uLightCol * max(uLightDir.y, 0.0) * 0.16) * vec3(0.30, 0.27, 0.19);
  vec3 s = mix(skyBase(normalize(vec3(R.x, max(R.y, 0.0) + 0.01, R.z))), avg, smoothstep(0.25, 0.9, r)); float e = 0.10 + r * 0.45; return mix(gr, s, smoothstep(-e, e, R.y)) * mix(1.0, 0.22, smoothstep(0.35, 0.8, r)); // грапавото се самозасенчва под полегат ъгъл
}`;
const LIGHT = (s) => s
  .replace('#include <opaque_fragment>', 'if (!(dot(outgoingLight, vec3(1.0)) < 6e4)) outgoingLight = diffuseColor.rgb * uAmb;\n#include <opaque_fragment>') // грешно число не бива да стигне до сиянието
  .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
  .replace('#include <lights_fragment_end>', /* glsl */`{ vec3 Nw = inverseTransformDirection(geometryNormal, viewMatrix), Vw = normalize(cameraPosition - vWPos); radiance += envSky(Nw, Vw, material.roughness);
      irradiance *= 0.93 + 0.14 * dot(Nw, normalize(vec3(uSunDir.x, 0.3, uSunDir.z))); } // откъм слънцето небето е по-светло
    #include <lights_fragment_end>`)
  .replace('#include <aomap_fragment>', /* glsl */`{ float nv = saturate(dot(geometryNormal, geometryViewDir)); reflectedLight.indirectDiffuse *= mix(1.0, gA, 0.5) * GAIN; reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, gA, material.roughness); reflectedLight.directDiffuse *= mix(1.0, gA, 0.15) * GAIN; reflectedLight.directSpecular *= gA; float mt = mix(1.0, 0.22, smoothstep(0.25, 0.7, material.roughness)); reflectedLight.directSpecular *= mt; reflectedLight.indirectSpecular *= mt; }`);
const bind = (s, T, k) => { const h = T.hd.uniforms[k]; Object.assign(s.uniforms, { uG: { value: T[k] }, uGN: { value: T[k + 'N'] }, uHC: h.c, uHM: h.m, uHas: h.has, uLightDir: U.uLightDir, uLightCol: U.uLightCol, uAmb: U.uAmb }); };

// ---------- земя
const G_PARS = /* glsl */`uniform sampler2D uNoise, uReg; uniform vec4 uMapB; varying vec4 vTint; varying vec4 vSplat; varying vec3 vN; vec3 gNW; float gR = 0.9, gM = 0.0, gA = 1.0; bool gOne = false;
${MACRO}
const float LUM[20] = float[20](${LUM.map((v) => v.toFixed(3)).join(', ')}), EASE[20] = float[20](${EASE.map((v) => v.toFixed(2)).join(', ')});
/** Без видимо повторение: два отместени прочита, избрани от едър шум и прелети по височина. */
Sur st(int l, vec2 u, vec2 a, vec2 b){
  if (gOne) return rd(l, u, a, b); // надалеч слоят е почти равен цвят: един прочит стига
  float k = texture2D(uNoise, u * 0.043 + float(l) * 0.17).g * 9.0, i = floor(k), f = k - i, i0 = f > 0.8 ? i + 1.0 : i; Sur p = rd(l, u + sin(vec2(3.0, 7.0) * i0) * 0.5, a, b);
  if (f > 0.2 && f <= 0.8) { Sur q = rd(l, u + sin(vec2(3.0, 7.0) * (i + 1.0)) * 0.5, a, b); p = mx(p, q, smoothstep(0.2, 0.8, f + (q.h - p.h) * 0.3)); }
  return p;
}
// Опашка за горните слоеве: пазят се четирите най-горни. Така шейдърът има четири места за четене вместо едно за всеки материал: по-евтино и бързо се подготвя през Direct3D.
vec4 Q0 = vec4(0.0), Q1 = vec4(0.0), Q2 = vec4(0.0), Q3 = vec4(0.0), T0 = vec4(1.0), T1 = vec4(1.0), T2 = vec4(1.0), T3 = vec4(1.0);
void push(float l, float sc, float w, vec4 t){ float on = step(0.01, w); if (w > 0.985) Q0.z = Q1.z = Q2.z = Q3.z = 0.0; /* закритото отдолу не се чете */ Q3 = mix(Q3, Q2, on); T3 = mix(T3, T2, on); Q2 = mix(Q2, Q1, on); T2 = mix(T2, T1, on); Q1 = mix(Q1, Q0, on); T1 = mix(T1, T0, on); Q0 = mix(Q0, vec4(l, sc, w, 0.0), on); T0 = mix(T0, t, on); }
#ifdef ULTRA
vec2 plx(int l, vec2 p, float sc, float dep, vec2 dx, vec2 dy, vec3 V){ // релеф с дълбочина: лъчът върви през картата на височините, винаги 10 стъпки
  vec2 o = -V.xz / max(V.y, 0.3) * dep, a = dx * sc, b = dy * sc; float t = 0.0, h0 = 1.0, h = 1.0, live = 1.0;
  for (int i = 0; i < 10; i++) { float q = textureGrad(uHM, vec3((p + o * t) * sc, float(l)), a, b).a; h = mix(h, q, live); live *= step(q, 0.9999 - t); h0 = mix(h0, h, live); t += 0.1 * live; }
  float e1 = max(h - (1.0 - t), 0.0), e0 = max((1.1 - t) - h0, 0.0); return o * (t - 0.1 * clamp(e1 / max(e1 + e0, 1e-3), 0.0, 1.0));
}
#endif`;
const G_MAP = /* glsl */`
vec3 nW = normalize(vN); vec2 p = vWPos.xz, dx = dFdx(p), dy = dFdy(p); vec3 Px = dFdx(vWPos), Py = dFdy(vWPos), Vv = cameraPosition - vWPos; float dist = length(Vv); Vv /= dist;
vec4 nz = texture2D(uNoise, p * 0.021), nf = texture2D(uNoise, p * 0.0043), rg = texture2D(uReg, (p - uMapB.xy) / uMapB.zw + (nf.rg - 0.5) * 0.02); rg = clamp(rg + (nz - 0.5) * 0.25, 0.0, 1.0);
float far = smoothstep(12.0, 90.0, dist), nearK = 1.0 - smoothstep(60.0, 180.0, dist); bool city = vTint.a > 0.5; int pv = rg.a > 0.45 ? 7 : 18;
${OT_FIELD}
vec2 r1 = vec2(0.92, -0.39); mat2 rt = city ? mat2(1.0) : mat2(r1.x, r1.y, -r1.y, r1.x); int pf = city ? pv : 6; float ps = city ? 0.36 : 0.11; // калдъръм в града, бразди в нивата
#ifdef ULTRA
{ float k = (1.0 - smoothstep(9.0, 18.0, dist)) * (city ? smoothstep(0.3, 0.6, sw) : smoothstep(0.8, 1.0, sw)) * step(0.8, nW.y) * step(1.0, uHas[pf]); if (k > 0.01) { vec3 v2 = Vv; v2.xz = rt * Vv.xz; p += transpose(rt) * plx(pf, rt * p, ps, (city ? 0.055 : 0.16) * k, rt * dx, rt * dy, v2); } }
#endif
#define AT(l, s) st(l, p * s, dx * s, dy * s)
gOne = dist > 170.0; dx *= 1.2; dy *= 1.2; // малко по-меко от точното: зърното не се чете като пиксели
float wear = city ? vSplat.z : smoothstep(0.62, 0.98, vSplat.x), leafy = city ? 0.0 : vSplat.z * (1.0 - otF), wD0 = clamp((vSplat.x + (nz.a - 0.5) * 0.30 + (nz.g - 0.5) * 0.24 - 0.12) * 1.35, 0.0, 1.0); bool bare = wD0 > 0.985 && vWPos.y < 60.0;
vec3 tint = macro(tn * tn, nz.rg, nf.rg); Sur A = Sur(tint, vec2(0.0), 0.9, 0.5, 1.0); float lum = 1.0;
if (!bare) { A = AT(0, 0.31); { float wd = smoothstep(0.42, 0.62, rg.r), wl = smoothstep(0.45, 0.65, rg.b) * (1.0 - wd), w = wd > 0.01 ? wd * 0.7 : wl * 0.7; // степна трева, ливада
  if (w > 0.01) { int l = wd > 0.01 ? 11 : 10; float sc = wd > 0.01 ? 0.27 : 0.22; Sur q = AT(l, sc); A = mx(A, q, hw(A.h, q.h, w)); } }
vec3 g1 = A.c; if (far > 0.0) g1 = mix(g1, rd(0, p.yx * 0.071 + 0.37, dx.yx * 0.071, dy.yx * 0.071).c, far * 0.6); g1 *= 5.0; lum = dot(g1, vec3(0.333)); g1 *= pow(max(lum, 0.05), mix(-0.16, -0.12, far)); // меко: разликата между стръковете се свива, цветът остава
A.c = tint * g1 * mix(1.0, 0.70, uGrassR.z * (1.0 - smoothstep(uGrassR.x, uGrassR.y, dist)) * (1.0 - wD0)); /* между стръковете е сянка */ A.n *= 0.5; } float moist = 0.0;
A.c *= 1.0 + smoothstep(90.0, 320.0, dist) * ((nz.g - 0.5) * 0.7 + (nz.a - 0.5) * 0.5); // далечното не е равна боя
vec3 gF = A.c; float gk = 0.0;
{ gk = uGrassR.z * smoothstep(uGrassR.x, uGrassR.y, dist) * step(vTint.a, 0.5); if (gk > 0.0) { float tu = texture2D(uNoise, p * 0.17).g * 0.55 + nz.g * 0.45; A.c *= mix(1.0, GRASS_K * mix(0.74, 1.24, smoothstep(0.3, 0.7, tu)), gk); gF = A.c; } } // отвъд тревата: нейният цвят и туфи, за да няма ръб
float wF = clamp(leafy * 1.25 - 0.22 + (nz.g - 0.5) * 0.9 + (nz.a - 0.5) * 0.5, 0.0, 1.0);
{ float wv = rg.g > 0.45 ? smoothstep(0.45, 0.66, rg.g) : smoothstep(0.45, 0.25, rg.g) * smoothstep(0.42, 0.56, nf.g * 0.6 + nz.b * 0.35), wf = wF * (1.0 - far * 0.25); vec4 t = vec4(vec3(0.90, 1.06, 1.18) * (1.0 + (nz.r - 0.5) * 0.9), 0.8); push(5.0, 0.23, wf, t); push(rg.g > 0.45 ? 15.0 : 14.0, rg.g > 0.45 ? 0.25 : 0.30, wf * wv, t); } // букова шума, борови игли
float hy = vWPos.y + (nz.r - 0.5) * 24.0 + (nf.g - 0.5) * 34.0, stp = nW.y + (nz.r - 0.5) * 0.14 + (nz.a - 0.5) * 0.06, dry1 = 1.0 - clamp(vSplat.x * 1.6 + vSplat.y * 1.6, 0.0, 1.0);
float wA = smoothstep(78.0, 128.0, hy) * smoothstep(0.98, 0.9, nW.y + (nf.r - 0.5) * 0.12) * dry1; wA = max(wA, smoothstep(128.0, 165.0, hy) * smoothstep(0.42, 0.62, nz.g) * dry1) * 0.92; push(9.0, 0.085, wA, vec4(mix(vec3(1.0), tn * 2.4, 0.4), 1.2));
float wC = smoothstep(0.88, 0.8, stp) * smoothstep(0.62, 0.76, stp) * smoothstep(0.38, 0.6, nz.g + 0.12) * smoothstep(24.0, 90.0, hy); wC = max(wC, smoothstep(150.0, 190.0, hy) * smoothstep(0.56, 0.66, nz.r * 0.6 + nf.r * 0.4) * dry1);
float riv = smoothstep(0.05, 0.5, vSplat.y) * smoothstep(1.0, 2.2, vWPos.y), bed = riv * smoothstep(4.0, 12.0, vWPos.y); wC = max(wC, bed); push(bed > 0.01 ? 19.0 : 8.0, bed > 0.01 ? 0.26 : 0.17, wC, vec4(vec3(bed > 0.01 ? 0.9 : 1.0), 1.2));
float wS = smoothstep(0.3, 0.7, vSplat.y + (nz.g - 0.5) * 0.5) * (1.0 - smoothstep(4.0, 10.0, vWPos.y)); push(3.0, 0.2, wS, vec4(1.0));
float wM = smoothstep(0.06, 0.3, vSplat.y + (nz.a - 0.5) * 0.16) * smoothstep(0.95, 0.55, vSplat.y) * smoothstep(1.0, 2.2, vWPos.y) * (1.0 - smoothstep(5.0, 12.0, vWPos.y)); push(13.0, 0.24, wM, vec4(1.0)); // тиня край реките
float wD = wD0, rim = smoothstep(0.03, 0.3, wD) * (1.0 - smoothstep(0.4, 0.85, wD)); { vec4 t = vec4(vec3(1.02 + (nz.r - 0.5) * 1.1 + (nf.g - 0.5) * 0.9) * vec3(1.02, 1.0, 1.0), 0.8); push(1.0, 0.27, wD, t); push(12.0, 0.24, wD * smoothstep(0.5, 0.72, rg.r), t); }
for (int i = 0; i < 4; i++) { vec4 Q = i == 0 ? Q3 : i == 1 ? Q2 : i == 2 ? Q1 : Q0, t = i == 0 ? T3 : i == 1 ? T2 : i == 2 ? T1 : T0; if (Q.z > 0.01) { int l = int(Q.x + 0.5); Sur q = AT(l, Q.y); q.c *= t.rgb * pow(max(dot(q.c, vec3(0.333)) / LUM[l], 0.05), -EASE[l]); q.n *= t.w; A = mx(A, q, hw(A.h, q.h, Q.z)); } }
A.c *= 1.0 - 0.20 * rim - 0.30 * wD * (1.0 - wear) * smoothstep(0.50, 0.60, nz.r * 0.6 + nz.a * 0.4); // влажна пръст по ръба на тревата и на петна, където не се стъпва
{ float k = wear * wD * (1.0 - far * 0.35); if (k > 0.01) { float l = dot(A.c, vec3(0.3, 0.6, 0.1)); k *= mix(0.88, smoothstep(0.86, 0.42, A.h), 0.55); A.c = mix(A.c, mix(0.135, l, 0.42) * (1.0 + (nz.g - 0.5) * 1.1 + (nf.r - 0.5) * 0.6) * vec3(1.36, 1.0, 0.60), k * 0.85); A.n *= 1.0 - 0.6 * k; A.a = mix(A.a, 1.0, k * 0.6); } } // утъпкано: прах пълни ниското, по-едрите камъчета остават
if (gk > 0.0) A.c = mix(A.c, gF, gk * 0.6 * wF * (1.0 - max(wD, max(wS, max(wA, wC))))); // и в гората под дърветата има трева
if (sw > 0.01) { Sur q = rd(pf, rt * p * ps, rt * dx * ps, rt * dy * ps); q.n = transpose(rt) * q.n;
  if (city) { float w = clamp(sw * 1.3 - 0.15 + (nz.r - 0.5) * 0.5, 0.0, 1.0); q.c *= vec3(1.03, 0.97, 0.88) * (0.82 + 0.35 * nz.g); q.n *= 1.15; A = mx(A, q, hw(A.h, q.h, w)); }
  else { float k = smoothstep(0.0, 0.3, sw); vec3 gc = A.c; A = mx(A, q, k * 0.85); A.c = mix(gc, sw > 0.8 ? q.c : mix(gc, q.c, 0.45), k); } }
float wR0 = 1.0 - smoothstep(0.7, 0.82, stp); gNW = nW + vec3(A.n.x, 0.0, A.n.y) * nearK * 0.95;
#ifdef ULTRA
{ float k = (1.0 - smoothstep(3.0, 11.0, dist)) * uHas[1] * wD * (1.0 - wear * 0.6); if (k > 0.01) { vec4 d = textureGrad(uHM, vec3(p * 1.73, 1.0), dx * 1.73, dy * 1.73); gNW.xz += (d.rg * 2.0 - 1.0) * 0.26 * k; A.c *= 1.0 + (d.a - 0.45) * 0.2 * k; } } // зърно отблизо, само по пръстта: в тревата беше шум
#endif
gNW.xz += (vec2(nz.r, nf.r) - 0.5) * vec2(nz.g, nf.g) * 0.55 * smoothstep(60.0, 260.0, dist) * (1.0 - wR0); // едри гънки: далечните поляни не са равна боя
float wood = leafy * smoothstep(30.0, 60.0, vWPos.y); if (wood > 0.01) A.c = mix(A.c, vec3(0.040, 0.062, 0.026) * (0.55 + 1.1 * nf.g), wood * smoothstep(90.0, 260.0, dist) * 0.72); // като в world-terrain.js: отдалеч склонът се слива в гора
float wR = 1.0 - smoothstep(0.7 - wood * 0.17, 0.82 - wood * 0.17, stp);
if (wR > 0.01) {
  vec3 an = abs(nW); int mn = an.x < an.y ? (an.x < an.z ? 0 : 2) : (an.y < an.z ? 1 : 2); Sur R = Sur(vec3(0.0), vec2(0.0), 0.0, 0.0, 0.0); vec3 rn = vec3(0.0); float W = 0.0; // двете най-важни от трите проекции: нищо не се разтяга, а се чете с една трета по-малко
  float ss = (1.0 - rg.g) * smoothstep(-300.0, -620.0, vWPos.z + (nf.r - 0.5) * 300.0) * smoothstep(0.42, 0.6, nz.b * 0.4 + nf.g * 0.6) * (1.0 - far * 0.35) * 0.85, ms = smoothstep(0.35, 0.7, rg.b + (nz.g - 0.5) * 0.8) * (1.0 - smoothstep(110.0, 160.0, vWPos.y));
  int alt = ss > ms * 0.8 ? 16 : 17; float wa = clamp(abs(ss - ms * 0.8) * 1.6, 0.0, 1.0) * (alt == 17 ? 0.75 : 1.0), big = smoothstep(60.0, 260.0, dist), nr = 1.0 - smoothstep(9.0, 26.0, dist), ts = nr > 0.5 ? 2.3 : big > 0.5 ? 0.083 : 0.27, sc = alt == 16 ? 1.3 : 2.6; const mat2 m1 = mat2(0.921, 0.389, -0.389, 0.921);
  vec3 P = vWPos + (nf.rgb - 0.5) * 9.0; // леко изкривяване: редовете камък не вървят по конец
  for (int i = 0; i < 2; i++) { int ax = i == 0 ? (mn == 0 ? 1 : 0) : (mn == 2 ? 1 : 2); float w = pow(max((ax == 0 ? an.x : ax == 1 ? an.y : an.z) - 0.18, 0.0), 4.0) + 1e-5; vec2 q = (ax == 0 ? P.zy : ax == 1 ? P.xz : P.xy) * 0.085, qa = (ax == 0 ? Px.zy : ax == 1 ? Px.xz : Px.xy) * 0.085, qb = (ax == 0 ? Py.zy : ax == 1 ? Py.xz : Py.xy) * 0.085;
    Sur s = rd(2, q, qa, qb), t = rd(2, m1 * q * ts + 0.4, m1 * qa * ts, m1 * qb * ts); t.n = transpose(m1) * t.n; s = mx(s, t, (0.45 + 0.25 * big) * abs(big * 2.0 - 1.0) * abs(nr * 2.0 - 1.0)); // отдалеч вторият прочит е по-едър, отблизо по-дребен
    #ifdef ULTRA
    if (nr > 0.0) { Sur v = rd(2, m1 * q * 4.3, m1 * qa * 4.3, m1 * qb * 4.3); s.c *= mix(vec3(1.0), clamp(v.c * 4.6, 0.45, 1.8), 0.6 * nr); s.n += transpose(m1) * v.n * 0.8 * nr; s.h = mix(s.h, v.h, 0.35 * nr); } // отблизо скалата има и дребни пукнатини
    #endif
    if (wa > 0.02) { Sur m = rd(alt, q * sc, qa * sc, qb * sc); s = mx(s, m, hw(s.h, m.h, wa)); }
    w *= 0.4 + s.h; W += w; R.c += s.c * w; R.r += s.r * w; R.h += s.h * w; R.a += s.a * w; rn += (ax == 0 ? vec3(0.0, s.n.y, s.n.x) : ax == 1 ? vec3(s.n.x, 0.0, s.n.y) : vec3(s.n, 0.0)) * w; }
  R.c /= W; R.r /= W; R.h /= W; R.a /= W; rn *= 1.5 / W;
  R.c *= mix(vec3(1.14, 1.03, 0.86), vec3(0.97, 0.99, 1.02), smoothstep(45.0, 140.0, vWPos.y)) * (0.78 + 0.44 * nf.g) * (0.7 + 0.55 * R.h);
  R.c = mix(R.c, R.c * vec3(0.66, 0.82, 0.42), smoothstep(0.5, 0.75, stp) * 0.6 * (1.0 - smoothstep(130.0, 165.0, vWPos.y))); wR = hw(A.h, R.h, wR); A = mx(A, R, wR); gNW = mix(gNW, nW + rn * 1.1 * (1.0 - smoothstep(120.0, 420.0, dist)), wR);
}
{ // влага: край морето приливът, край реките брегът; водата пълни ниското и заглажда
  float wet = smoothstep(0.75, 0.1, vWPos.y + (nz.g - 0.5) * 0.4) * wS; wet = max(wet, smoothstep(0.2, 0.62, vSplat.y + (nz.g - 0.5) * 0.3) * smoothstep(1.0, 2.0, vWPos.y) * (1.0 - smoothstep(0.9, 0.7, nW.y))); wet = max(wet, wM * 0.75);
  if (wet > 0.0) { float pool = smoothstep(0.55, 0.15, A.h + (1.0 - wet) * 0.8); A.c *= mix(1.0, 0.52, wet); A.r = mix(A.r, mix(0.42, 0.07, pool), wet); gNW = mix(gNW, nW, wet * (0.25 + 0.7 * pool)); A.a = mix(A.a, 1.0, pool); } }
float wN = smoothstep(182.0, 226.0, vWPos.y + (nz.r - 0.5) * 40.0 + (nz.a - 0.5) * 22.0 + (nf.r - 0.5) * 44.0 + (nW.y - 0.8) * 46.0 - nW.z * 46.0) * smoothstep(0.5, 0.74, stp); // снежната линия е като в world-terrain.js
if (wN > 0.01) { Sur q = AT(4, 0.13); q.c *= 0.88; float t = mix(wN, hw(A.h, q.h, wN), 0.5); A = mx(A, q, t); gNW = mix(gNW, nW + vec3(q.n.x, 0.0, q.n.y) * 0.8, t); }
{ float otDry = clamp(1.0 - max(max(wD, wS * 1.4), max(max(wR, wN), max(wA * 0.7, wC))), 0.0, 1.0), otFree = 1.0 - max(wN, step(0.6, vSplat.y) * step(vWPos.y, 1.0)), lf = leafy; ${otTop('A.c')} }
if (vWPos.y < 0.12) A.c *= mix(1.0, 0.6, smoothstep(0.12, -0.35, vWPos.y));
float cl = smoothstep(0.5, 0.72, texture2D(uNoise, vWPos.xz * 0.0011 + vec2(uTime * 0.0034, uTime * 0.0015)).r) * (1.0 - uNight);
gR = clamp(mix(A.r, 0.92, far * 0.6), 0.05, 1.0); gA = mix(A.a, 1.0, far * 0.6); A.c = max(mix(vec3(dot(A.c, vec3(0.3, 0.55, 0.15))), A.c, 1.08 - 0.28 * uNight), 0.0); diffuseColor.rgb = A.c * (1.0 - (0.38 + 0.12 * otK) * cl);`;

/** Земя за високо/ултра. Геометрията, цветът по области и маските идват от world-terrain.js. */
export function groundHD(T, noiseTex, quality) {
  const m = atmo(new THREE.MeshStandardMaterial({ color: 0xffffff }), (s) => {
    bind(s, T, 'ground'); s.uniforms.uGrassR = U.uGrassR; s.uniforms.uNoise = { value: noiseTex }; Object.assign(s.uniforms, otgoreUniforms(noiseTex, 8)); s.uniforms.uReg = { value: regionMap() }; s.uniforms.uMapB = { value: new THREE.Vector4(-WORLD_W / 2, -WORLD_D / 2, WORLD_W, WORLD_D) }; s.uniforms.uMorph = m.userData.morph;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aMorph; attribute vec4 aTint; attribute vec4 aSplat; varying vec4 vTint; varying vec4 vSplat; varying vec3 vN; uniform vec3 uCam; uniform vec2 uMorph;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; { vec2 wp = (modelMatrix * vec4(position, 1.0)).xz; float r = uMorph.x * exp2(floor(aTint.a * 255.0 / 40.0 + 0.2));
        float k = clamp((distance(wp, uCam.xz) / r - 0.68) / 0.27, 0.0, 1.0); transformed.y = mix(position.y, aMorph, k); }
        vTint = aTint; { float L = floor(aTint.a * 255.0 / 40.0 + 0.2); vTint.a = (aTint.a * 255.0 - L * 40.0) / 15.0; } vSplat = aSplat; vN = normal;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;').replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(objectNormal, 0.0)).xyz);');
    s.fragmentShader = LIGHT(s.fragmentShader.replace('#include <dithering_pars_fragment>', '#define GAIN 1.08\n#define KC\n#define GRASS_K 0.94\nuniform vec4 uGrassR;\n' + COMMON(FALL.ground.length, 10, FALL.ground) + G_PARS + OT_PARS).replace('#include <map_fragment>', G_MAP)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(gNW), 0.0)).xyz);'));
  }, 'terrHD' + quality);
  m.userData.morph = { value: new THREE.Vector2(100, 0) }; m.defines = { ...m.defines, ...(quality === 'ultra' ? { ULTRA: 1 } : {}) }; return m;
}

// ---------- градежи и скали
/** Вариант на градежа 0..3 по област: 0 чисто, 1 друг майстор, 2 мъх и старост. Стените и кулите на един град са от един камък. */
const VAR = [[0.45, 0.85], [0.5, 0.92], [0.4, 0.85], [0.2, 0.55], [0.5, 0.95], [0.2, 0.55], [0.15, 0.45], [0.2, 0.55]];
export function buildVariant(piece, x, z) { const f = Math.abs(/^stone$|wall|tower|gate|palisade/.test(piece.t) ? [...String(piece.poi)].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) * 0.6180339 % 1 : (Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1)), v = VAR[regionIndexAt(x, z)] || VAR[0]; return f < v[0] ? 0 : f < v[1] ? 1 : 2; }
/** Към върховете: вариант, случайност на зида и височина над основата му (за калта и мъха). Само за високо/ултра; на по-ниско се маха и не заема памет.
 * geo.userData.vr: [[първи връх, вариант, y на основата], …]. */
export function tagVariants(geo, on) {
  const ranges = geo.userData.vr; if (!ranges || on === !!geo.attributes.aBase) return; if (!on) { geo.dispose(); geo.deleteAttribute('aBase'); return; }
  const P = geo.attributes.position, n = P.count, d = new Uint8Array(n * 4);
  ranges.forEach(([a, v, y0], i) => { const b = ranges[i + 1]?.[0] ?? n, h = (Math.abs(Math.sin(a * 0.37 + y0 * 12.9)) * 9973 % 1) * 255; for (let k = a; k < b; k++) { d[k * 4] = v; d[k * 4 + 1] = h; d[k * 4 + 2] = Math.min(255, Math.max(0, P.getY(k) - y0) * 10); } });
  geo.setAttribute('aBase', new THREE.BufferAttribute(d, 4, true));
}

// снимките са по-тъмни от обикновените слоеве: изравняване на средния цвят (plaster … pinebark), за да не потъмнява при смяната
const BG = [[1.15, 1.18, 1.26], [1, 1, 1], [0.92, 0.88, 0.9], [1.85, 1.85, 1.9], [1.62, 1.54, 1.44], [1, 1, 1], [1.1, 1.1, 1.1], [1, 1, 1], [1.12, 1.16, 1.25], [1.15, 1.2, 1.24], [1.55, 1.6, 1.7], [1, 1, 1], [1.42, 1.44, 1.46], [1.1, 1.1, 1.1], [1.5, 1.42, 1.36], [1, 1, 1], [1.25, 1.25, 1.25], [1.25, 1.25, 1.25], [1.05, 1.05, 1.05], [1.15, 1.18, 1.25], [1.5, 1.5, 1.6], [0.95, 0.92, 0.95], [1.2, 1.18, 1.15], [1.95, 1.95, 1.9], [1.6, 1.5, 1.45], [1.45, 1.45, 1.5], [1.3, 1.3, 1.3], [1.5, 1.45, 1.4]];
const B_PARS = /* glsl */`varying vec3 vC; varying vec2 vT; varying vec3 vL; varying vec3 vO; varying vec3 vNO; varying vec4 vVr; vec3 gN = vec3(0.0); float gR = 0.9, gM = 0.0, gA = 1.0;
int pick(int l, int v){ if (v == 0) return l; if (l == 0) return v == 1 ? 16 : 17; if (l == 1) return 18; if (l == 2) return 21; if (l == 3) return 23; if (l == 4) return v == 1 ? 4 : 24; if (l == 5) return 22; if (l == 8) return v == 1 ? 19 : 20; return l; }
float deep(int l){ // дълбочина на релефа в метри
  return l == 1 || l == 18 ? 0.05 : l == 8 || l == 19 || l == 20 ? 0.045 : l == 2 || l == 21 ? 0.055 : l == 4 || l == 24 ? 0.07 : l == 5 || l == 22 ? 0.07 : l == 3 || l == 23 ? 0.014 : l == 0 || l == 16 ? 0.02 : l == 17 ? 0.03 : l == 14 || l == 27 ? 0.03 : l == 7 ? 0.006 : 0.0; }`;
const B_MAP = /* glsl */`float layF = floor(vL.x + 0.5); int lay = int(layF); float bd = distance(vWPos, cameraPosition); bool tri = lay == 10 || lay == 11; Sur S; vec2 vT2 = vT; vec2 dux = dFdx(vT), duy = dFdy(vT); vec3 q3 = vO * vL.z, qx = dFdx(q3), qy = dFdy(q3);
vec3 e1 = dFdx(vWPos), e2 = dFdy(vWPos), Nf = normalize(cross(e1, e2)); float det = dux.x * duy.y - dux.y * duy.x; bool okT = abs(det) > 1e-12; vec3 tgU = vec3(0.0), btU = vec3(0.0); if (okT) { tgU = (e1 * duy.y - e2 * dux.y) / det; btU = (e2 * dux.x - e1 * duy.x) / det; }
if (tri) {
  vec3 Nt = normalize(vNO), w = pow(abs(Nt), vec3(5.0)); w /= w.x + w.y + w.z; S = Sur(vec3(0.0), vec2(0.0), 0.0, 0.0, 0.0); float W = 0.0; int alt = lay; float wa = 0.0;
  if (lay == 10) { float f = fract(vVr.y * 7.3 + 0.13); alt = f < 0.5 ? 25 : 26; wa = f < 0.2 ? 0.0 : f < 0.5 ? 0.9 : smoothstep(-0.2, 0.9, Nt.y) * 0.95; } // сив напукан варовик или мъх отгоре
  for (int i = 0; i < 3; i++) { float k = i == 0 ? w.x : i == 1 ? w.y : w.z; if (k > 0.06) { vec2 u = i == 0 ? q3.zy : i == 1 ? q3.xz : q3.xy, a = i == 0 ? qx.zy : i == 1 ? qx.xz : qx.xy, b = i == 0 ? qy.zy : i == 1 ? qy.xz : qy.xy;
    Sur s = rd(lay, u, a, b); if (wa > 0.02) { float sc = alt == 26 ? 1.7 : 1.0; Sur m = rd(alt, u * sc, a * sc, b * sc); s = mx(s, m, hw(s.h, m.h, wa)); }
    k *= 0.35 + s.h; W += k; S.c += s.c * k; S.r += s.r * k; S.a += s.a * k; S.h += s.h * k; gN += (i == 0 ? vec3(0.0, s.n.y, s.n.x) : i == 1 ? vec3(s.n.x, 0.0, s.n.y) : vec3(s.n, 0.0)) * k; } }
  S.c /= W; S.r /= W; S.a /= W; S.h /= W; gN /= W; if (lay == 10) S.c = mix(S.c, S.c * vec3(0.72, 0.86, 0.5), smoothstep(0.55, 0.95, Nt.y) * 0.45);
} else {
  int l2 = pick(lay, int(vVr.x + 0.5)); if (lay == 14) l2 = fract(vVr.y * 5.1) < 0.35 ? 27 : 14; if (l2 == 2 || l2 == 21) { vT2 = vT * 0.62; dux *= 0.62; duy *= 0.62; tgU /= 0.62; btU /= 0.62; } vec2 u = vT2; // керемидите в истински размер
  #ifdef ULTRA
  { float D = deep(l2) * (1.0 - smoothstep(10.0, 22.0, bd)); if (D > 0.0005 && okT && uHas[l2] >= 1.0) { // паралакс
    vec3 V = (cameraPosition - vWPos) / bd; float vn = max(abs(dot(V, Nf)), 0.28); vec2 o = -vec2(dot(V, tgU) / max(dot(tgU, tgU), 1e-6), dot(V, btU) / max(dot(btU, btU), 1e-6)) / vn * D; float t = 0.0, h0 = 1.0, h = 1.0, live = 1.0;
    for (int i = 0; i < 10; i++) { float q = textureGrad(uHM, vec3(u + o * t, float(l2)), dux, duy).a; h = mix(h, q, live); live *= step(q, 0.9999 - t); h0 = mix(h0, h, live); t += 0.1 * live; } // винаги 10 стъпки, без прекъсване
    float a = max(h - (1.0 - t), 0.0), b = max((1.1 - t) - h0, 0.0); u += o * (t - 0.1 * clamp(a / max(a + b, 1e-3), 0.0, 1.0)); } }
  #endif
  S = rd(l2, u, dux, duy); float kr = uHas[l2]; bool stone = l2 == 1 || l2 == 18 || l2 == 8 || l2 == 19 || l2 == 20, roof = l2 == 2 || l2 == 21 || l2 == 5 || l2 == 22;
  S.n *= stone ? 1.7 : roof ? 1.8 : 1.3; if (stone || roof || l2 == 4 || l2 == 24) S.c *= mix(1.0, 0.58 + 0.78 * S.h, kr); // изпъкналото е светло, фугите тъмни: релефът се чете и отдалеч
  if (l2 != 7 && l2 != 13 && l2 != 9) { float hs = vVr.y; S.c *= mix(vec3(1.0), vec3(1.10, 1.0, 0.88) * (0.86 + 0.3 * fract(hs * 7.7)), fract(hs * 3.3) * 0.8 * kr); } // всеки зид с малко друг цвят
  if (vVr.w > 0.5 && l2 != 7 && l2 != 13 && l2 != 9 && !roof) { // кал и мъх в основата
    float ns = textureLod(uHM, vec3(vWPos.xz * 0.11 + vWPos.y * 0.07, 15.0), 3.0).a * 0.6 + textureLod(uHM, vec3((vWPos.xz + vWPos.yy) * 0.031, 15.0), 4.0).a * 0.4, dm = smoothstep(1.5, 0.05, vVr.z + (ns - 0.5) * 2.2 + (S.h - 0.5) * 0.7) * kr;
    vec3 mud = vec3(0.115, 0.080, 0.050), moss = vec3(0.075, 0.095, 0.030); float mo = smoothstep(0.45, 0.6, ns + (vVr.x - 1.0) * 0.12); S.c = mix(S.c, mix(mud, moss, mo) * (0.6 + 0.8 * S.h), dm * (0.42 + 0.3 * mo)); S.r = mix(S.r, 0.95, dm); }
  #ifdef ULTRA
  { float k = (1.0 - smoothstep(2.5, 9.0, bd)) * uHas[15]; if (k > 0.0 && lay != 7 && lay != 13 && lay != 6) { vec4 d = textureGrad(uHM, vec3(vT * 4.7, 15.0), dux * 4.7, duy * 4.7); S.n += (d.rg * 2.0 - 1.0) * 0.3 * k; S.c *= 1.0 + (d.a - 0.45) * 0.22 * k; } }
  #endif
}
if (lay == 9) { S.c = mix(vec3(0.66, 0.64, 0.59), S.c * (1.0 + 0.25 * (1.0 - uHas[9])), mix(0.42, 0.85, uHas[9])); if (dot(vC, vec3(0.333)) < 0.2) { gM = 0.85; S.r = 0.5; S.c = vec3(0.75); } } // мрамор; тъмното е ковано желязо
vec3 bC = S.c * vC; if (lay >= 1 && lay <= 4) { float bl = dot(bC, vec3(0.3, 0.55, 0.15)); bC = mix(vec3(bl) * vec3(1.06, 1.0, 0.92), bC, 0.76); } bC = max(mix(vec3(dot(bC, vec3(0.3, 0.55, 0.15))), bC, 1.1) * vec3(1.03, 1.0, 0.96), 0.0);
float bL = dot(S.c, vec3(0.333)); bC *= 0.88 + 0.24 * (0.5 + 0.5 * sin(vWPos.x * 0.31 + vWPos.y * 0.9 + sin(vWPos.z * 0.27) * 2.0));
float lampM = lay == 13 ? step(0.8, vL.y) : 0.0; diffuseColor.rgb = mix(bC, vec3(0.035, 0.032, 0.03), lampM * (1.0 - uNight)); gR = clamp(mix(S.r, 0.16, lampM), 0.05, 1.0); gA = S.a;`;

/** Градежи и скали за високо/ултра: същите атрибути като в world-mats.js. */
export function buildHD(T, quality, defines = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff }); m.defines = { ...m.defines, ...defines, ...(quality === 'ultra' ? { ULTRA: 1 } : {}) };
  return atmo(m, (s) => {
    bind(s, T, 'build');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aCol, aLay; varying vec3 vC; varying vec2 vT; varying vec3 vL; varying vec3 vO; varying vec3 vNO; varying vec4 vVr; uniform float uTime; attribute vec4 aBase;
      #ifdef SHAKE
      attribute vec2 aInst;
      #endif`).replace('#include <begin_vertex>', `vec3 transformed = position; vC = aCol.rgb * aCol.rgb * 2.0; vT = uv; vL = vec3(aLay.x, aLay.y / 255.0, aLay.w / 200.0); vO = position; vNO = normal; vVr = vec4(floor(aBase.x * 255.0 + 0.5), aBase.y, aBase.z * 25.5, 1.0);
      #ifdef SHAKE
        float sh = uTime - aInst.x; if (sh >= 0.0 && sh < 0.6) transformed.xz += sin(sh * 48.0) * exp(-sh * 7.0) * 0.07;
        vC *= 0.84 + 0.3 * aInst.y; vO += aInst.y * 7.0; vVr = vec4(0.0, aInst.y, 9.0, 0.0);
        #ifdef USE_INSTANCING
          vL.z *= clamp(length(instanceMatrix[0].xyz), 0.6, 6.0);
        #endif
      #endif
      #ifdef FLAG
        if (aLay.z > 0.5) { float w = uv.x; vec4 q = modelMatrix * vec4(position, 1.0); transformed.y += sin(uTime * 3.1 - w * 5.0 + q.x) * 0.16 * w; transformed.x += cos(uTime * 2.3 - w * 4.0 + q.z) * 0.12 * w; }
      #endif`);
    s.fragmentShader = LIGHT(s.fragmentShader.replace('#include <dithering_pars_fragment>', `#define GAIN 1.10\n#define KC * GC[l]\nconst vec3 GC[28] = vec3[28](${BG.map((v) => `vec3(${v.map((x) => x.toFixed(2)).join(', ')})`).join(', ')});\n` + COMMON(FALL.build.length, 16, FALL.build) + B_PARS).replace('#include <map_fragment>', B_MAP)
      .replace('#include <normal_fragment_maps>', /* glsl */`{ float nk = 1.0 - smoothstep(60.0, 160.0, bd); if (nk > 0.0) { if (tri) normal = normalize(normal + mat3(viewMatrix) * gN * 1.0 * nk); else if (okT) normal = normalize(normal + mat3(viewMatrix) * (normalize(tgU) * S.n.x + normalize(btU) * S.n.y) * nk); } }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`{ float em = vL.y; vec3 eC = S.c * vC;
        if (lay == 10 && em > 0.005 && em < 0.6) totalEmissiveRadiance += vec3(3.2, 0.62, 0.08) * smoothstep(0.17, 0.02, bL) * em * (0.75 + 0.35 * sin(uTime * 1.3 + vWPos.y * 1.5 + vWPos.x)) * mix(0.8, 1.6, uNight);
        else totalEmissiveRadiance += eC * em * mix(mix(0.5, 0.0, lampM), 2.2, uNight); }`));
  }, 'buildHD' + quality + JSON.stringify(m.defines));
}
