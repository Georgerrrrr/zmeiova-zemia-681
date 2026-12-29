// Рибният пасаж: сянка под водата, кръгове по повърхността, лъскави гърбове и по някоя риба, която се мята.
// Рисува се СЛЕД водата (renderOrder 4) и е прозрачен: нарисуван преди нея, оглеждането я покрива отгоре.
import * as THREE from 'three';
import { U, ATMO_GLSL } from './world-atmo.js';

const TAU = Math.PI * 2;
/** aK: вид (0 повърхност, 1 плуваща, 2 скачаща), номер, гръб 1..-1 (2 = перка). Носът гледа към +z, дължина 1. */
export function fishSpotGeo() {
  const p = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], k = Array.from({ length: 4 }, () => [0, 0, 0]).flat(), ix = [0, 2, 1, 0, 3, 2];
  const body = (kind, id) => {
    const R = [[0.5, 0.012, 0], [0.38, 0.09, 0.055], [0.14, 0.155, 0.095], [-0.14, 0.11, 0.06], [-0.34, 0.035, 0.018]], n = 6, b0 = p.length / 3, add = (x, y, z, t) => { p.push(x, y, z); k.push(kind, id, t); };
    for (const [z, h, w] of R) for (let i = 0; i < n; i++) { const a = i / n * TAU; add(Math.sin(a) * Math.max(w, 0.004), Math.cos(a) * h, z, Math.cos(a)); }
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = b0 + j * n + i, b = b0 + j * n + (i + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); }
    for (const f of [[[0, 0, -0.3], [0, 0.17, -0.54], [0, 0.02, -0.45]], [[0, 0, -0.3], [0, 0.02, -0.45], [0, -0.17, -0.54]], [[0, 0.13, 0.12], [0, 0.23, -0.08], [0, 0.09, -0.16]]]) { const b = p.length / 3; for (const q of f) add(...q, 2); ix.push(b, b + 1, b + 2); }
  };
  for (let i = 0; i < 6; i++) body(1, i); for (let i = 0; i < 2; i++) body(2, i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 3)); g.setIndex(ix); g.computeBoundingBox(); return g;
}
const VERT = /* glsl */`attribute vec3 aK; uniform float uTime; varying vec3 vW, vN; varying vec2 vU; varying float vK, vT, vS;
void main(){ vec3 o = instanceMatrix[3].xyz; float sc = length(instanceMatrix[0].xyz), ph = fract(o.x * 0.137 + o.z * 0.0713), d = distance(o, cameraPosition), big = 1.0 + min(max(d - 14.0, 0.0) * 0.022, 0.9); vK = aK.x; vT = aK.z; vU = position.xz; vS = ph; vN = vec3(0.0, 1.0, 0.0);
  if (abs(o.y) < 0.01) o.y += (1.0 - smoothstep(60.0, 260.0, d)) * (sin(o.x * 0.11 + uTime * 0.9) * 0.09 + sin(o.z * 0.17 - uTime * 0.7 + o.x * 0.05) * 0.08); // морето се люлее, същата вълна като във world-water.js
  vec3 w = vec3(0.0); float show = 1.0;
  if (vK < 0.5) w = o + vec3(position.x, 0.0, position.z) * 2.7 * sc + vec3(0.0, 0.03, 0.0);
  else {
    float id = aK.y, h = fract(id * 0.618 + ph), L, y, pitch = 0.0; vec2 c, f;
    if (vK < 1.5) { float dir = mod(id, 3.0) < 0.5 ? -1.0 : 1.0, a = uTime * (0.45 + 0.35 * h) * dir + id * 1.047 + ph * 6.28, r = (0.55 + 0.95 * fract(id * 0.382 + ph)) * sc; c = vec2(cos(a), sin(a)) * r; f = vec2(-sin(a), cos(a)) * dir; L = 0.62 + 0.2 * h; y = -0.03 + 0.04 * sin(uTime * 0.8 + id * 2.0); }
    else { float t = uTime / (4.2 + id * 1.3) + ph + id * 0.5, n = floor(t), u = fract(t) / 0.24, a = fract(n * 0.618 + ph) * 6.28; show = step(u, 1.0); f = vec2(sin(a), cos(a)); c = f * (u - 0.5) * 1.7 + vec2(f.y, -f.x) * (id - 0.5) * 0.9; L = 0.74; y = 3.6 * u * (1.0 - u) - 0.08; pitch = atan(3.6 * (1.0 - 2.0 * u), 1.7); }
    L *= big; vec3 q = position * L; q.x += sin(uTime * (vK > 1.5 ? 22.0 : 9.0) + id * 5.0 - position.z * 5.0) * 0.11 * L * smoothstep(0.35, -0.5, position.z);
    float cp = cos(pitch), sp = sin(pitch); vec3 F = vec3(f.x * cp, sp, f.y * cp), S = vec3(f.y, 0.0, -f.x), T = cross(F, S);
    w = o + vec3(c.x, y, c.y) + S * q.x + T * q.y + F * q.z; vN = normalize(S * sign(position.x) * 0.7 + T * (vT > 1.5 ? 0.2 : vT));
  }
  vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); if (show < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`;
const FRAG = /* glsl */`precision highp float; varying vec3 vW, vN; varying vec2 vU; varying float vK, vT, vS; uniform vec3 uLightDir, uLightCol, uAmb; ${ATMO_GLSL}
void main(){ vec3 col; float al; vec3 light = uLightCol * max(uLightDir.y, 0.12) + uAmb;
  if (vK < 0.5) { float r0 = length(vU), px = length(fwidth(vU)), ring = 0.0;
    for (int i = 0; i < 4; i++) { float fi = float(i), t = uTime * 0.34 + fi * 0.25 + vS, n = floor(t), a = t - n, k = fract(n * 0.618 + fi * 0.37 + vS) * 6.2832; vec2 c = vec2(sin(k), cos(k)) * 0.34 * step(0.5, fi); float r = length(vU - c), w = max(0.028, px * 0.9); ring = max(ring, smoothstep(w, 0.0, abs(r - 0.05 - a * 0.56)) * (1.0 - a) * smoothstep(0.0, 0.08, a)); }
    ring *= smoothstep(1.0, 0.8, r0); float shade = smoothstep(0.95, 0.15, r0) * 0.42; al = max(shade, ring * 0.62); col = mix(vec3(0.010, 0.030, 0.038), vec3(0.80, 0.88, 0.90) * 0.72, ring) * light; if (al < 0.01) discard; }
  else { if (vT < 1.5 && !gl_FrontFacing) discard; vec3 n = normalize(vN), V = normalize(cameraPosition - vW); vec3 c = vT > 1.5 ? vec3(0.16, 0.20, 0.21) : mix(vec3(0.52, 0.57, 0.57), vec3(0.12, 0.17, 0.18), smoothstep(0.0, 0.95, vT));
    float sp = pow(max(dot(n, normalize(V + uLightDir)), 0.0), 18.0); col = c * (uLightCol * (0.42 + 0.58 * max(dot(n, uLightDir), 0.0)) + uAmb) + uLightCol * sp * 0.6; al = vK > 1.5 ? 1.0 : 0.82; }
  gl_FragColor = vec4(atmoFog(col, vW, cameraPosition), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const fishSpotMat = () => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
