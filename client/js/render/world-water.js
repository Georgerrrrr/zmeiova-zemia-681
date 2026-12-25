// Вода: Черно море с прибой и пяна, реки по течението, езера. Един шейдър, без отражателни проходи.
import * as THREE from 'three';
import { heightRaw, RIVER_PATHS, LAKES, FORDS } from '../../shared/world.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { noise2, clamp } from '../../shared/noise.js';
import { U, ATMO_GLSL } from './world-atmo.js';

const SX0 = 1150, SZ0 = -WORLD_D / 2, SW = 2600 - SX0, SD = WORLD_D; // областта на морската карта на дълбочините
/** Карта на релефа около брега, 5 м на пиксел: дълбочина и прибой. */
function shoreMap() {
  const w = Math.round(SW / 5), h = Math.round(SD / 5), d = new Uint8Array(w * h * 4);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const x = SX0 + (i + 0.5) / w * SW, z = SZ0 + (j + 0.5) / h * SD; const y = x > WORLD_W / 2 - 4 ? -20 : heightRaw(x, z); d[k] = clamp((y + 3) / 4 * 255, 0, 255); d[k + 1] = clamp((y + 24) / 28 * 255, 0, 255); d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const VERT = /* glsl */`
varying vec3 vP; varying vec4 vR; varying float vSea;
uniform float uTime; uniform vec2 uCell;
#ifdef RIVER
attribute vec4 aFlow; attribute float aEdge;
#endif
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  #ifdef RIVER
    vR = aFlow; vSea = aEdge;
  #else
    w.xz = floor(cameraPosition.xz / 8.0) * 8.0 + position.xz; vR = vec4(0.0); vSea = 1.0;
    float near = 1.0 - smoothstep(60.0, 260.0, distance(w.xz, cameraPosition.xz));
    w.y = near * (sin(w.x * 0.11 + uTime * 0.9) * 0.09 + sin(w.z * 0.17 - uTime * 0.7 + w.x * 0.05) * 0.08) - 0.02;
  #endif
  vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */`
precision highp float; varying vec3 vP; varying vec4 vR; varying float vSea;
uniform sampler2D uNoise, uShore; uniform vec4 uSB; uniform vec3 uLightDir, uLightCol, uAmb; uniform float uClear;
${ATMO_GLSL}
void main(){
  vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; float t = uTime;
  #ifdef RIVER
    vec2 fl = vR.xy; float edge = vSea; float spd = vR.z; vec2 fp = vec2(vR.w, edge * 4.0);
    // две фази на течението, за да не се разтяга шарката
    vec2 q = vP.xz * 0.09; float p0 = fract(t * 0.23), p1 = fract(t * 0.23 + 0.5), bl = abs(p0 * 2.0 - 1.0);
    vec4 n0 = texture2D(uNoise, q - fl * p0 * spd * 0.42), n1 = texture2D(uNoise, q - fl * p1 * spd * 0.42 + 0.37);
    vec4 nn = mix(n0, n1, bl); vec2 rip = (nn.rg - 0.5) + (texture2D(uNoise, q * 2.7 - fl * t * 0.11 * spd).gr - 0.5) * 0.6;
    float depth = (1.0 - edge * edge) * 2.4;
    float foam = smoothstep(0.80, 0.97, edge + (nn.b - 0.45) * 0.22) * 0.75 + smoothstep(0.62, 0.8, nn.g + max(spd - 1.3, 0.0) * 0.18) * smoothstep(1.4, 2.6, spd) * 0.7;
    vec3 deep = mix(vec3(0.02, 0.11, 0.12), vec3(0.015, 0.09, 0.15), uClear), shal = vec3(0.12, 0.3, 0.24);
    float alpha = clamp(0.35 + depth * 0.45, 0.0, 0.94) * smoothstep(1.0, 0.93, edge);
  #else
    vec2 su = (vP.xz - uSB.xy) / uSB.zw; vec4 s = texture2D(uShore, clamp(su, 0.0, 1.0));
    float hs = s.r * 4.0 - 3.0, hd = s.g * 28.0 - 24.0; float depth = max(0.0, vP.y - (hs > -2.95 ? hs : hd));
    if (hs > 0.55) discard;
    vec2 q = vP.xz; float fd = smoothstep(500.0, 60.0, dist);
    vec4 a = texture2D(uNoise, q * 0.013 + vec2(t * 0.006, t * 0.004)), b = texture2D(uNoise, q * 0.047 + vec2(-t * 0.011, t * 0.009)), c = texture2D(uNoise, q * 0.16 + vec2(t * 0.02, -t * 0.025));
    vec2 rip = (a.rg - 0.5) * 0.7 + (b.gr - 0.5) * 0.8 * (0.35 + 0.65 * fd) + (c.rg - 0.5) * 0.5 * fd;
    // прибой: вълни, които се разбиват успоредно на брега
    float band = depth * 3.1 + a.r * 2.6 + t * 0.55, w = fract(band);
    float surf = smoothstep(0.62, 0.98, w) * smoothstep(1.0, 0.97, w) * smoothstep(1.35, 0.25, depth) * smoothstep(0.3, 0.55, b.b + 0.12);
    float foam = surf * 0.95 + smoothstep(0.34 + (b.g - 0.5) * 0.34 + sin(t * 0.8 + a.g * 9.0) * 0.09, 0.04, depth);
    foam += smoothstep(0.70, 0.80, b.r * 0.55 + a.g * 0.5) * 0.35 * fd * smoothstep(1.5, 5.0, depth);
    vec3 deep = vec3(0.012, 0.10, 0.19), shal = vec3(0.10, 0.42, 0.42);
    float alpha = clamp(0.18 + depth * 0.75, 0.0, 0.97);
  #endif
  vec3 N = normalize(vec3(rip.x * 0.55, 1.0, rip.y * 0.55));
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0); fres = min(fres, 0.72);
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02; vec3 sky = skyBase(normalize(R));
  vec3 light = uLightCol * max(uLightDir.y, 0.05) + uAmb;
  vec3 body = mix(shal, deep, 1.0 - exp(-depth * 0.75)) * light * 0.85;
  body += shal * uLightCol * pow(max(dot(-V, uLightDir) * 0.5 + 0.5, 0.0), 3.0) * 0.10 * (0.5 + rip.x);
  vec3 col = mix(body, sky, fres);
  vec3 Hh = normalize(uLightDir + V); float sp = pow(max(dot(N, Hh), 0.0), 240.0) * 2.2 + pow(max(dot(N, Hh), 0.0), 40.0) * 0.12; col += uLightCol * sp * smoothstep(-0.02, 0.1, uLightDir.y);
  foam = clamp(foam, 0.0, 1.0); col = mix(col, vec3(0.93, 0.97, 0.98) * light * 0.62, foam); alpha = max(alpha, foam * 0.92);
  alpha = max(alpha, fres * 0.9 * step(0.02, depth)); 
  #ifdef RIVER
    alpha *= smoothstep(1.0, 0.94, edge);
  #endif
  col = atmoFog(col, vP, cameraPosition);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function mat(noise, shore, river) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, defines: river ? { RIVER: 1 } : {}, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    uniforms: { ...U, uNoise: { value: noise }, uShore: { value: shore }, uSB: { value: new THREE.Vector4(SX0, SZ0, SW, SD) }, uClear: { value: 0.5 }, uCell: { value: new THREE.Vector2() } } });
}
/** Концентрична мрежа за морето: гъста до камерата, до 5 км навън. */
function seaGeo() {
  const rings = [0, 8, 16, 24, 34, 46, 60, 78, 100, 130, 170, 230, 320, 460, 700, 1100, 1800, 5000], n = 40, p = [], ix = [];
  for (const r of rings) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
function riverGeo() {
  const pos = [], fl = [], ed = [], ix = []; const E = [-1, -0.82, -0.4, 0, 0.4, 0.82, 1], M = E.length;
  for (const r of RIVER_PATHS) {
    const n = r.p.length, b0 = pos.length / 3; let len = 0;
    for (let i = 0; i < n; i++) {
      const a = r.p[Math.max(0, i - 1)], b = r.p[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
      const drop = (r.w[Math.max(0, i - 1)] - r.w[Math.min(n - 1, i + 1)]) / l; if (i) len += 6;
      for (const e of E) { const o = e * r.hw[i] * 0.985; pos.push(r.p[i][0] - tz * o, r.w[i], r.p[i][1] + tx * o); fl.push(tx, tz, 0.7 + Math.min(3, drop * 14), len); ed.push(Math.abs(e)); }
      if (i < n - 1) for (let k = 0; k < M - 1; k++) { const q = b0 + i * M + k; ix.push(q, q + 1, q + M, q + 1, q + M + 1, q + M); }
    }
  }
  for (const l of LAKES) {
    const c = pos.length / 3, n = 40, R = [0, 0.35, 0.65, 0.86, 1];
    for (const r of R) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, s = Math.sin(a), co = Math.cos(a); let q = 1; for (let k = 0; k < 4; k++) q = 1 / (1 + 0.13 * noise2((l.x + s * l.rx * q) / 9 + l.rx, (l.z + co * l.rz * q) / 9)); pos.push(l.x + s * l.rx * r * q, l.level, l.z + co * l.rz * r * q); fl.push(0.25, 0.1, 0.35, 0); ed.push(r); }
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = c + j * (n + 1) + i, b = a + 1, d = a + n + 1; ix.push(a, d, b, b, d, d + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(fl, 4)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(ed, 1)); g.setIndex(ix); return g;
}
export function createWater({ scene, noiseTex }) {
  const shore = shoreMap(), ms = mat(noiseTex, shore, false), mr = mat(noiseTex, shore, true);
  const sea = new THREE.Mesh(seaGeo(), ms), riv = new THREE.Mesh(riverGeo(), mr); sea.frustumCulled = riv.frustumCulled = false; sea.renderOrder = 2; riv.renderOrder = 3; sea.name = 'sea'; riv.name = 'rivers'; scene.add(sea, riv);
  mr.side = THREE.DoubleSide;
  return { update(cam) { sea.visible = cam.x > 250; } };
}
