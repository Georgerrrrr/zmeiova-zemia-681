// Обща атмосфера: час от денонощието, цвят на небето, мъгла с дълбочина и вмъкването ѝ в материалите.
import * as THREE from 'three';

/** Споделени uniform-и: един обект за всички материали на света. */
export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) }, uLightDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) }, uLightCol: { value: new THREE.Color() },
  uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector4(0.0009, 1.35, 0.012, 0.94) }, // плътност, степен, спад с височината, таван
  uNight: { value: 0 }, uWind: { value: 1 }, uCloud: { value: 0.45 }, uFocus: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uSnow: { value: 0 },
};
export const ATMO_GLSL = /* glsl */`
uniform float uTime; uniform vec3 uSunDir, uSunCol, uSkyTop, uSkyHor, uGlow; uniform vec4 uFog; uniform float uNight;
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.0);
  vec3 c = mix(uSkyHor, uSkyTop, 1.0 - pow(1.0 - min(h * 1.25, 1.0), 2.6));
  float s = max(dot(d, uSunDir), 0.0);
  float low = 1.0 - smoothstep(0.0, 0.55, h);
  c += uGlow * (pow(s, 5.0) * 0.55 * low + pow(s, 40.0) * 0.5);
  return c;
}
vec3 atmoFog(vec3 col, vec3 wp, vec3 cam){
  vec3 v = wp - cam; float dist = length(v); vec3 d = v / max(dist, 1e-3);
  float hf = exp(-max(max(wp.y, 0.0) * 0.6 + cam.y * 0.4 - 12.0, 0.0) * uFog.z);
  float f = min(1.0 - exp(-pow(dist * uFog.x * mix(0.45, 1.0, hf), uFog.y)), uFog.w);
  vec3 fc = skyBase(normalize(vec3(d.x, abs(d.y) * 0.35 + 0.015, d.z)));
  return mix(col, fc, f);
}`;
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
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\n' + ATMO_GLSL)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = atmoFog(gl_FragColor.rgb, vWPos, cameraPosition);');
    patch?.(s);
  };
  mat.customProgramCacheKey = () => 'w681' + (key || '');
  return mat;
}

// ---------- денонощие: ключови цветове (sRGB) по час 0..1
const C = (h) => new THREE.Color(h);
const KEYS = [
  // t, небе горе, хоризонт, сияние около слънцето, светлина, сила, небесна светлина, земна светлина, сила, мъгла×
  [0.00, '#0a1430', '#1f3357', '#1a2a4a', '#9fbcff', 1.15, '#5f7fc0', '#26314a', 1.15, 1.1],
  [0.20, '#0e1a3a', '#2c3f66', '#40405a', '#9fbcff', 0.95, '#6480bb', '#2a3248', 1.15, 1.3],
  [0.245, '#33548f', '#e8a07c', '#ff8a4a', '#ff9d5c', 0.8, '#8fa0d0', '#6a5650', 1.35, 1.75],
  [0.29, '#4b86c8', '#f6d3a4', '#ffb060', '#ffc98a', 2.7, '#a8c4ea', '#8a7a58', 1.6, 1.45],
  [0.38, '#2f78cf', '#c3dff0', '#ffe2b0', '#ffe8c4', 3.5, '#b4d4f6', '#8f8a5c', 1.75, 1.0],
  [0.50, '#246cc8', '#bcdcf2', '#fff0d0', '#fff3dc', 3.9, '#b8d8fa', '#93905f', 1.8, 0.85],
  [0.64, '#2e74c8', '#cfe0e8', '#ffe0a8', '#ffe6bc', 3.5, '#b4d2f4', '#968a5c', 1.75, 1.0],
  [0.715, '#3f6fb8', '#f7c88c', '#ffa048', '#ffb468', 2.7, '#a6b8e2', '#8f7048', 1.55, 1.35],
  [0.755, '#364a8c', '#ee8a62', '#ff6a30', '#ff7a40', 0.95, '#8c8fc8', '#6c4c4c', 1.35, 1.6],
  [0.80, '#141f45', '#45456e', '#54405c', '#9fb4f0', 0.8, '#6a80bc', '#2c3048', 1.15, 1.35],
  [1.00, '#0a1430', '#1f3357', '#1a2a4a', '#9fbcff', 1.15, '#5f7fc0', '#26314a', 1.15, 1.1],
].map((k) => [k[0], C(k[1]), C(k[2]), C(k[3]), C(k[4]), k[5], C(k[6]), C(k[7]), k[8], k[9]]);
export const DAY = { top: C(0), hor: C(0), glow: C(0), light: C(0), li: 1, hemi: C(0), gnd: C(0), hi: 1, fog: 1, sun: new THREE.Vector3(), moon: false, night: 0 };
export function dayAt(f) {
  let i = 1; while (KEYS[i][0] < f) i++;
  const a = KEYS[i - 1], b = KEYS[i], t = (f - a[0]) / (b[0] - a[0]), D = DAY, L = (p, q) => p + (q - p) * t;
  D.top.lerpColors(a[1], b[1], t); D.hor.lerpColors(a[2], b[2], t); D.glow.lerpColors(a[3], b[3], t); D.light.lerpColors(a[4], b[4], t); D.li = L(a[5], b[5]);
  D.hemi.lerpColors(a[6], b[6], t); D.gnd.lerpColors(a[7], b[7], t); D.hi = L(a[8], b[8]); D.fog = L(a[9], b[9]);
  const g = (f - 0.25) * Math.PI * 2; D.sun.set(Math.cos(g), Math.sin(g) * 0.95, 0.5).normalize(); // изгрев от изток, пладне от юг
  const e = D.sun.y, w = 0.055; D.night = THREE.MathUtils.smoothstep(-e, -0.05, 0.14);
  D.moon = e < 0; D.li *= Math.min(1, Math.abs(e) / w); // слънцето и луната се сменят под хоризонта, без скок
  return D;
}
