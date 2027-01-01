// Обща атмосфера: час от денонощието, цвят на небето, мъгла с дълбочина и вмъкването ѝ в материалите.
import * as THREE from 'three';

// Тонална крива за всички нива: AgX с по-плътен контраст, леко хладни сенки и топли светлини. Без изгорели бели петна.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */`
vec3 CustomToneMapping( vec3 color ) {
  const mat3 IN = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 OUT = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  color = IN * max(color * toneMappingExposure, vec3(0.0));
  color = clamp((log2(max(color, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 x2 = color * color, x4 = x2 * x2;
  color = 15.5 * x4 * x2 - 40.14 * x4 * color + 31.96 * x4 - 6.868 * x2 * color + 0.4298 * x2 + 0.1191 * color - 0.00232;
  color = pow(max(color, vec3(0.0)), vec3(1.22, 1.2, 1.18)); float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = l + (color - l) * 1.24; color *= mix(vec3(0.97, 1.0, 1.05), vec3(1.025, 1.0, 0.965), smoothstep(0.1, 0.75, l));
  color = OUT * color; return clamp(pow(max(color, vec3(0.0)), vec3(2.2)), 0.0, 1.0);
}`);

/** Споделени uniform-и: един обект за всички материали на света. */
export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) }, uLightDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uLightCol: { value: new THREE.Color() },
  uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector4(0.0009, 1.35, 0.012, 0.94) }, // плътност, степен, спад с височината, таван
  uNight: { value: 0 }, uWind: { value: 1 }, uCloud: { value: 0.45 }, uFocus: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uSnow: { value: 0 },
  uSea: { value: new THREE.Vector4(0, 0, 0, 1) }, uSeaCol: { value: new THREE.Color(0.02, 0.2, 0.24) }, // под вода: 0/1, ниво на повърхността, сила на каустиката, гъстота; цвят на водата
  uCave: { value: null }, uCaveB: { value: new THREE.Vector4() }, uCaveF: { value: new THREE.Vector4() }, // пещерата: карта на светлината | начало, 1/размер (z = 0: няма) | героят с огънче
  uInnA: { value: new THREE.Vector4(0, 0, 1, 0) }, uInnB: { value: new THREE.Vector4() }, uInnC: { value: new THREE.Vector4(3.2, 2, 0, 0) }, uInnP0: { value: new THREE.Vector3() }, uInnP1: { value: new THREE.Vector3() }, uInnP2: { value: new THREE.Vector3() }, // близкият хан: x, z, cos, sin | полуширини, под, героят вътре | стена, било | огнище, тезгях, трапеза
  uGrassR: { value: new THREE.Vector4(1e6, 2e6, 0, 0) }, // къде свършва тревата: начало и край на прехода, сила; отвъд него земята поема цвета и шарката ѝ
  uPat: { value: new THREE.Vector4(0, 99, 3.4, 0) }, // ударите на Ребрата (world-patyat.js): сила 0..1, секунди от началото на удара, колко трае светлото, брой минати заслони
  uMist: { value: new THREE.Vector4(0, 0, 0.12, 0) }, // мъгла в ниското: гъстота, ниво на долината, спад, движение
};
export const ATMO_GLSL = /* glsl */`
uniform float uTime; uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyHor, uGlow; uniform vec4 uFog, uMist, uSea; uniform vec3 uSeaCol; uniform float uNight;
/** Светла мрежа от пречупени лъчи, без текстура. */
float caustic(vec2 p){
  p = mod(p * 1.15, 6.28318) - 250.0; vec2 i = p; float c = 1.0;
  for (int n = 0; n < 4; n++) { float t = uTime * 0.55 * (1.0 - 3.5 / float(n + 1)); i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.005 + 1e-4), p.y / (cos(i.y + t) / 0.005 + 1e-4))); }
  c = 1.17 - pow(c / 4.0, 1.4); return min(pow(abs(c), 5.0) * 1.5, 2.2);
}
vec3 seaBack(vec3 d){ return uSeaCol * mix(0.42, 1.75, smoothstep(-0.7, 0.9, d.y)); }
/** Под водата: червеното гасне първо, далечното потъва в синьозелено. */
vec3 seaFog(vec3 col, vec3 wp, vec3 d, float dist){
  float dep = uSea.y - wp.y;
  if (uSea.z > 0.0 && dep > 0.0 && dist < 34.0) col *= 1.0 + caustic(wp.xz * 0.95 + wp.y * 0.4) * uSea.z * smoothstep(0.0, 0.5, dep) * exp(-dep * 0.09) * smoothstep(34.0, 14.0, dist);
  return col * exp(-dist * uSea.w * vec3(0.075, 0.030, 0.033)) + seaBack(d) * (1.0 - exp(-dist * uSea.w * 0.046));
}
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.0);
  vec3 c = mix(uSkyHor, uSkyTop, 1.0 - pow(1.0 - min(h * 1.15, 1.0), 3.2));
  float s = max(dot(d, uSunDir), 0.0);
  float low = 1.0 - smoothstep(0.0, 0.6, h);
  c += uGlow * (pow(s, 5.0) * 0.17 * low + pow(s, 40.0) * 0.14 + pow(s, 420.0) * 0.4);
  return c;
}
vec3 atmoFog(vec3 col, vec3 wp, vec3 cam){
  vec3 v = wp - cam; float dist = length(v); vec3 d = v / max(dist, 1e-3); if (uSea.x > 0.5) return seaFog(col, wp, d, dist);
  float hf = exp(-max(max(wp.y, 0.0) * 0.6 + cam.y * 0.4 - 12.0, 0.0) * uFog.z);
  float o = pow(dist * uFog.x * mix(0.5, 1.0, hf), uFog.y);
  vec3 f = min(1.0 - exp(-o * vec3(0.78, 1.0, 1.3)), uFog.w); f = mix(f, vec3(1.0), smoothstep(2500.0, 3900.0, dist) * (1.0 - smoothstep(30.0, 130.0, wp.y))); // равнината се стопява в небето, планините остават силует
  // синьото се разсейва първо: далечните планини синеят
  vec3 fc = skyBase(normalize(vec3(d.x, abs(d.y) * 0.35 + 0.02, d.z)));
  col = mix(col, fc * vec3(0.9, 0.95, 1.0), f);
  if (uMist.x > 0.0) { // пластове мъгла в долините, с аналитичен интеграл по височина
    float a = max((cam.y - uMist.y) * uMist.z, -1.0), b = max((wp.y - uMist.y) * uMist.z, -1.0), dh = b - a;
    float dens = abs(dh) > 0.01 ? (exp(-a) - exp(-b)) / dh : exp(-a);
    float m = 1.0 - exp(-max(dist - 60.0, 0.0) * smoothstep(60.0, 260.0, dist) * max(dens, 0.0) * uMist.x);
    col = mix(col, mix(uSkyHor, fc, 0.6) * 1.04, m * 0.5);
  }
  return col;
}`;
/** Вътре в хана небето не свети: стаята се осветява от огнището, свещите и прозорците, еднакво на всички нива. */
const INN_GLSL = /* glsl */`
uniform vec4 uInnA, uInnB, uInnC; uniform vec3 uInnP0, uInnP1, uInnP2;
bool innIn(vec3 p){ vec2 e = p.xz - uInnA.xy, l = abs(vec2(e.x * uInnA.z - e.y * uInnA.w, e.x * uInnA.w + e.y * uInnA.z)); float y = p.y - uInnB.z; return l.x < uInnB.x && l.y < uInnB.y && y > -0.3 && y < uInnC.x + uInnC.y * (1.0 - l.x / (uInnB.x + 0.32)); }`;
const INN_LIGHT = /* glsl */`
vec3 innLamp(vec3 p, vec3 n, vec3 q, float k){ vec3 d = q - p; float l = length(d); return vec3(max(dot(n, d) / max(l, 0.05) * 0.62 + 0.38, 0.0) / (1.0 + l * l * k)); }
vec3 innLight(vec3 p, vec3 n){
  float day = 1.0 - uNight, f = 0.92 + 0.06 * sin(uTime * 9.0) + 0.05 * sin(uTime * 21.0 + 1.0);
  return mix(vec3(0.27, 0.185, 0.125), vec3(0.66, 0.585, 0.475), day) * (0.86 + 0.14 * n.y)
    + vec3(1.0, 0.47, 0.17) * INN_H * f * innLamp(p, n, uInnP0, 0.22) + vec3(1.0, 0.63, 0.31) * 0.62 * innLamp(p, n, uInnP1, 0.42) + vec3(1.0, 0.63, 0.31) * 0.75 * innLamp(p, n, uInnP2, 0.5);
}`;
/** Под скалата небето не свети: светлината е от картата на пещерата (render/world-cave.js) и малко топло огънче при героя. */
const CAVE_LIGHT = /* glsl */`{ vec2 cq = (vWPos.xz - uCaveB.xy) * uCaveB.zw; if (uCaveB.z > 0.0 && cq.x > 0.004 && cq.y > 0.004 && cq.x < 0.996 && cq.y < 0.996) {
  vec4 cL = texture2D(uCave, vec2(cq.x * 0.5, cq.y)), cM = texture2D(uCave, vec2(0.5 + cq.x * 0.5, cq.y)); float ck = cM.g * (1.0 - smoothstep(0.35, 0.85, vWPos.y - cM.r)) * (1.0 - cL.a);
  if (ck > 0.002) { vec3 cn = inverseTransformDirection(normal, viewMatrix), cf = uCaveF.xyz - vWPos; float cd = length(cf), cy = max(vWPos.y - cM.b, 0.0);
    vec3 cl = vec3(0.030, 0.040, 0.058) * (1.0 + 0.5 * cn.y) + cL.rgb * (0.29 + 0.11 * cn.y) * mix(1.0, 0.34, smoothstep(1.0, 11.0, cy)) + vec3(1.0, 0.62, 0.32) * uCaveF.w * 0.42 * (0.45 + 0.55 * max(dot(cn, cf / max(cd, 0.1)), 0.0)) / (1.0 + cd * cd * 0.045);
    outgoingLight = mix(outgoingLight, diffuseColor.rgb * cl * 1.5 + totalEmissiveRadiance * mix(2.8, 0.8, uNight), ck); } } }
  #include <opaque_fragment>`;
/** Вмъква атмосферата в стандартен материал. patch(shader) прави останалото. */
export function atmo(mat, patch, key) {
  mat.fog = false;
  mat.onBeforeCompile = (s) => {
    for (const k in U) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <fog_vertex>', `
      { vec4 wpA = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wpA = instanceMatrix * wpA;
      #endif
      vWPos = (modelMatrix * wpA).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; uniform highp sampler2D uCave; uniform vec4 uCaveB, uCaveF;\n' + ATMO_GLSL)
      .replace('#include <opaque_fragment>', CAVE_LIGHT + '\n gl_FragColor.rgb = atmoFog(gl_FragColor.rgb, vWPos, cameraPosition);');
    patch?.(s);
    if (mat.defines?.FLAG !== undefined) { // градежите: светлината в хана и черупката му, която не закрива стаята
      s.vertexShader = s.vertexShader.replace('varying vec3 vWPos;', 'varying vec3 vWPos;\n' + INN_GLSL).replace('if (aLay.z > 0.5)', 'if (aLay.z > 0.5 && aLay.z < 1.5)')
        .replace('vWPos = (modelMatrix * wpA).xyz; }', 'vWPos = (modelMatrix * wpA).xyz; if (aLay.z > 1.5 && uInnB.w > 0.5 && distance(vWPos.xz, uInnA.xy) < 14.0 && !innIn(cameraPosition)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }');
      s.fragmentShader = s.fragmentShader.replace('varying vec3 vWPos;', 'varying vec3 vWPos;\n' + INN_GLSL).replace('void main() {', (mat.defines.LOWQ ? '#define INN_H 1.7' : '#define INN_H 1.05') + INN_LIGHT + '\nvoid main() {')
        .replace('#include <opaque_fragment>', `if (uInnB.x > 0.0 && innIn(vWPos)) {
          outgoingLight = diffuseColor.rgb * innLight(vWPos, inverseTransformDirection(normal, viewMatrix)) + totalEmissiveRadiance;
          #ifndef LOWQ
            outgoingLight += reflectedLight.directDiffuse + reflectedLight.directSpecular * 0.6;
          #endif
          if (vL.y > 0.8 && floor(vL.x + 0.5) == 13.0) outgoingLight = mix(vec3(1.5, 1.22, 0.78), vec3(0.055, 0.075, 0.14), uNight) * (0.8 + 0.2 * vC.g);
        }
        #include <opaque_fragment>`);
    }
  };
  mat.customProgramCacheKey = () => 'w681' + (key || '');
  return mat;
}

// ---------- денонощие: ключови цветове (sRGB) по час 0..1
const C = (h) => new THREE.Color(h);
const KEYS = [
  // t, небе горе, хоризонт, сияние около слънцето, светлина, сила, небесна светлина, земна светлина, сила, мъгла×
  [0.00, '#0a1122', '#1f2a3b', '#18222f', '#b6c8ec', 1.15, '#8094b8', '#2c3650', 1.25, 1.1],
  [0.20, '#111a2e', '#2f3b50', '#3a3a4a', '#b6c8ec', 0.95, '#8296b8', '#30384e', 1.25, 1.3],
  [0.245, '#33507f', '#d99a7c', '#ff8a4a', '#ff9450', 1.0, '#8b9cc8', '#64524a', 1.15, 1.6],
  [0.29, '#4a7db8', '#e6c9a0', '#ffb060', '#ffcb92', 3.5, '#9cb8e0', '#7a6a4c', 1.25, 1.3],
  [0.38, '#3472bc', '#b4cfe2', '#ffdca0', '#ffe0b4', 4.7, '#a4c4ea', '#77704c', 1.3, 1.0],
  [0.50, '#2a68b6', '#aecbe2', '#fff0d0', '#fff0d6', 5.2, '#a8c8ee', '#78724e', 1.35, 0.85],
  [0.64, '#336cb2', '#c0d2dc', '#ffd898', '#ffdcac', 4.6, '#a4c0e6', '#7a6e4a', 1.3, 1.0],
  [0.715, '#4168a6', '#e6b880', '#ffa048', '#ffb470', 3.4, '#94a6d2', '#725a3c', 1.2, 1.35],
  [0.755, '#364a84', '#dc8260', '#ff6a30', '#ff7038', 1.2, '#8488bc', '#5c4244', 1.15, 1.6],
  [0.80, '#18213a', '#434458', '#4c3c4c', '#b0c0e6', 0.85, '#8290b4', '#32384e', 1.2, 1.35],
  [1.00, '#0a1122', '#1f2a3b', '#18222f', '#b6c8ec', 1.15, '#8094b8', '#2c3650', 1.25, 1.1],
].map((k) => [k[0], C(k[1]), C(k[2]), C(k[3]), C(k[4]), k[5], C(k[6]), C(k[7]), k[8], k[9]]);
export const DAY = { top: C(0), hor: C(0), glow: C(0), light: C(0), li: 1, hemi: C(0), gnd: C(0), hi: 1, fog: 1, sun: new THREE.Vector3(), moon: false, night: 0 };
export function dayAt(f) {
  let i = 1; while (KEYS[i][0] < f) i++;
  const a = KEYS[i - 1], b = KEYS[i], t = (f - a[0]) / (b[0] - a[0]), D = DAY, L = (p, q) => p + (q - p) * t;
  D.top.lerpColors(a[1], b[1], t); D.hor.lerpColors(a[2], b[2], t); D.glow.lerpColors(a[3], b[3], t); D.light.lerpColors(a[4], b[4], t); D.li = L(a[5], b[5]);
  D.hemi.lerpColors(a[6], b[6], t); D.gnd.lerpColors(a[7], b[7], t); { const g = D.hemi.r * 0.3 + D.hemi.g * 0.55 + D.hemi.b * 0.15; D.hemi.r += (g - D.hemi.r) * 0.3; D.hemi.g += (g - D.hemi.g) * 0.3; D.hemi.b += (g - D.hemi.b) * 0.3; } D.hi = L(a[8], b[8]); D.fog = L(a[9], b[9]);
  const g = (f - 0.25) * Math.PI * 2; D.sun.set(Math.cos(g), Math.sin(g) * 0.95, 0.5).normalize(); // изгрев от изток, пладне от юг
  const e = D.sun.y, w = 0.055; D.night = THREE.MathUtils.smoothstep(-e, -0.05, 0.14);
  D.moon = e < 0; D.li *= Math.min(1, Math.abs(e) / w); // слънцето и луната се сменят под хоризонта, без скок
  return D;
}
