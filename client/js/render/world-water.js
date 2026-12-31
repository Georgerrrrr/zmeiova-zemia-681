// Вода: Черно море с прибой и пяна, реки по течението, езера. Един шейдър, без отражателни проходи.
import * as THREE from 'three';
import { heightAt, heightRaw, seaDist, waterAt, RIVER_PATHS, LAKES } from '../../shared/world.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { noise2, clamp } from '../../shared/noise.js';
import { U, ATMO_GLSL } from './world-atmo.js';

const SX0 = 1950, SZ0 = -WORLD_D / 2, SW = WORLD_W / 2 + 200 - SX0, SD = WORLD_D; // областта на морската карта на дълбочините
/** Карта на релефа около брега, 5 м на пиксел: дълбочина и прибой. */
function shoreMap() {
  const w = Math.round(SW / 7), h = Math.round(SD / 7), d = new Uint8Array(w * h * 4);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const x = SX0 + (i + 0.5) / w * SW, z = SZ0 + (j + 0.5) / h * SD; const y = x > WORLD_W / 2 - 4 ? -20 : seaDist(x, z) > 48 || waterAt(x, z) > 0.3 ? 9 : heightRaw(x, z); d[k] = clamp((y + 3) / 4 * 255, 0, 255); d[k + 1] = clamp((y + 24) / 28 * 255, 0, 255); d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const VERT = /* glsl */`
varying vec3 vP; varying vec4 vR; varying float vSea;
uniform float uTime; uniform vec2 uCell; uniform vec4 uSea;
#ifdef RIVER
attribute vec4 aFlow; attribute float aEdge;
#endif
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  #ifdef RIVER
    vR = aFlow; vSea = aEdge; if (uSea.x > 0.5 && (abs(aFlow.z - 0.35) < 0.001 || abs(aFlow.z - 2.6) < 0.0001) && abs(w.y - uSea.y) < 6.0) w.y = max(w.y, uSea.y); // отдолу езерото е равно до брега, без преливника
  #else
    w.xz = floor(cameraPosition.xz / 8.0) * 8.0 + position.xz; vR = vec4(0.0); vSea = 1.0;
    float near = 1.0 - smoothstep(60.0, 260.0, distance(w.xz, cameraPosition.xz));
    w.y = near * (sin(w.x * 0.11 + uTime * 0.9) * 0.09 + sin(w.z * 0.17 - uTime * 0.7 + w.x * 0.05) * 0.08) - 0.02;
  #endif
  vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = /* glsl */`
precision highp float; varying vec3 vP; varying vec4 vR; varying float vSea;
uniform sampler2D uNoise, uShore; uniform vec4 uSB; uniform vec3 uLightDir, uLightCol, uAmb; uniform vec3 uAbove; uniform float uClear; uniform sampler2D uRefl; uniform mat4 uReflM; uniform vec4 uReflP;
${ATMO_GLSL}
void main(){
  vec3 V = cameraPosition - vP; float dist = length(V); V /= dist; float t = uTime;
  if (uSea.x > 0.5) { // повърхността отдолу: светъл прозорец към небето, а извън него водата се оглежда сама в себе си
    #ifdef RIVER
      if (vSea > 0.995 || abs(vP.y - uSea.y) > 2.5 || abs(normalize(cross(dFdx(vP), dFdy(vP))).y) < 0.94) discard; // чужди води зад склона не се виждат
    #else
      { vec4 s = texture2D(uShore, clamp((vP.xz - uSB.xy) / uSB.zw, 0.0, 1.0)); if (s.r * 4.0 - 3.0 > 0.3) discard; }
    #endif
    vec2 w = (texture2D(uNoise, vP.xz * 0.05 + vec2(t * 0.012, t * 0.009)).rg - 0.5) * 0.9 + (texture2D(uNoise, vP.xz * 0.17 - vec2(t * 0.02, -t * 0.016)).gr - 0.5) * 0.75;
    vec3 n = normalize(vec3(w.x * 0.62, -1.0, w.y * 0.62)); float c = max(dot(V, n), 0.0), win = smoothstep(0.60, 0.74, c); vec3 up = refract(-V, n, 1.33); if (dot(up, up) < 0.01) up = vec3(0.0, 1.0, 0.0);
    vec3 sky = uAbove * (0.9 + 0.35 * up.y) + uLightCol * (pow(max(dot(normalize(up), uLightDir), 0.0), 90.0) * 2.6 + pow(max(dot(normalize(up), uLightDir), 0.0), 9.0) * 0.5);
    vec3 inn = seaBack(reflect(-V, n)) * 1.15 + uAbove * 0.10 * smoothstep(0.25, 0.75, length(w));
    vec3 col = mix(inn, sky, win) + uAbove * pow(max(1.0 - abs(w.x - w.y) * 3.2, 0.0), 9.0) * 0.30;
    gl_FragColor = vec4(seaFog(col, vP + vec3(0.0, 1.0, 0.0), -V, dist), mix(1.0, 0.86, win));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  #ifdef RIVER
    vec2 fl = vR.xy; float edge = vSea; float spd = vR.z; vec2 fp = vec2(vR.w, edge * 4.0);
    // две фази на течението, за да не се разтяга шарката
    vec2 q = vP.xz * 0.09; float p0 = fract(t * 0.23), p1 = fract(t * 0.23 + 0.5), bl = abs(p0 * 2.0 - 1.0);
    vec4 n0 = texture2D(uNoise, q - fl * p0 * spd * 0.42), n1 = texture2D(uNoise, q - fl * p1 * spd * 0.42 + 0.37);
    vec4 nn = mix(n0, n1, bl); vec2 rip = (nn.rg - 0.5) + (texture2D(uNoise, q * 2.7 - fl * t * 0.11 * spd).gr - 0.5) * 0.6;
    float depth = (1.0 - edge * edge) * 2.4;
    vec3 gN = normalize(cross(dFdx(vP), dFdy(vP))); if (gN.y < 0.0) gN = -gN; float steep = smoothstep(0.05, 0.28, length(gN.xz)); // поток по склон: бързеи между камъни, а не гладка лента
    float rag = steep * (nn.a * 0.5 + nn.b * 0.3 - 0.36);
    float foam = smoothstep(0.80, 0.97, edge + (nn.b - 0.45) * 0.22) * 0.75 + smoothstep(0.62, 0.8, nn.g + max(spd - 1.3, 0.0) * 0.18) * smoothstep(1.4, 2.6, spd) * 0.7;
    foam = foam * smoothstep(0.15, 0.9, spd) + smoothstep(0.955, 0.985, edge + (nn.b - 0.5) * 0.05) * 0.3 * (1.0 - smoothstep(0.15, 0.9, spd)); // езерата са тихи: само тънка мокра ивица
    foam = foam * (1.0 - steep * 0.55) + steep * smoothstep(0.56, 0.78, nn.g * 0.6 + nn.r * 0.45) * 0.75;
    vec3 deep = mix(vec3(0.022, 0.07, 0.062), vec3(0.012, 0.06, 0.085), uClear), shal = vec3(0.10, 0.19, 0.13);
    float alpha = min(0.20 + 0.76 * (1.0 - exp(-depth * 0.62)), 0.94) * smoothstep(1.0, 0.93, edge); // плиткото е прозрачно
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
    vec3 deep = vec3(0.010, 0.066, 0.115), shal = vec3(0.09, 0.30, 0.29);
    float alpha = min(0.12 + 0.86 * (1.0 - exp(-depth * 0.58)), 0.97);
  #endif
  vec3 N = normalize(vec3(rip.x * 0.5, 1.0, rip.y * 0.5)); float nd = smoothstep(420.0, 40.0, dist); N = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.35 + 0.65 * nd));
  #ifdef RIVER
    N = normalize(N + vec3(gN.x, 0.0, gN.z) * 1.2 + vec3(rip.x, 0.0, rip.y) * steep * 0.9);
  #endif
  float fres = 0.025 + 0.975 * pow(1.0 - max(dot(N, V), 0.0), 5.0); fres = min(fres, 0.86);
  vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02; R = normalize(R); vec3 sky = skyBase(R);
  { // отражение на облаците и на далечните брегове
    vec2 u = R.xz / (R.y + 0.13); float cn = texture2D(uNoise, u * 0.121 + vec2(uTime * 0.0011, uTime * 0.0005)).r * 0.62 + texture2D(uNoise, u * 0.33 + 0.3).g * 0.38; sky = mix(sky, uSkyHor * 0.5 + uLightCol * 0.36, smoothstep(0.54, 0.68, cn) * smoothstep(0.03, 0.3, R.y) * 0.6);
    #ifdef RIVER
      sky = mix(sky, uSkyHor * 0.42 * vec3(0.75, 0.95, 0.7), smoothstep(0.30, 0.04, R.y + (nn.r - 0.5) * 0.1) * 0.6); sky *= 1.0 - steep * 0.62; // по склона се оглеждат бреговете, не небето
    #endif
  }
  #ifdef FINE
  { // отдалеч водата не е равна лента: ветрецът я набръчква на тъмни и светли ивици
    float k = smoothstep(50.0, 260.0, dist), w = texture2D(uNoise, vP.xz * vec2(0.0052, 0.0075) + vec2(t * 0.0012, t * 0.0007)).g * 0.62 + texture2D(uNoise, vP.xz * vec2(0.021, 0.031) - vec2(t * 0.0021, 0.0)).r * 0.38, r = smoothstep(0.40, 0.62, w);
    sky = mix(sky, sky * mix(0.72, 1.12, r), k); fres = mix(fres, fres * mix(1.0, 0.72, r), k * 0.8);
  }
  #endif
  if (uReflP.x > 0.5 && abs(vP.y - uReflP.y) < 0.35) { vec4 q4 = uReflM * vec4(vP.x, uReflP.y, vP.z, 1.0); vec2 uv = q4.xy / q4.w + N.xz * vec2(0.05, 0.09); vec4 rf = texture2D(uRefl, clamp(uv, 0.002, 0.998)); sky = mix(sky, rf.rgb, rf.a * 0.95); }
  vec3 light = uLightCol * max(uLightDir.y, 0.05) + uAmb;
  vec3 body = mix(shal, deep, 1.0 - exp(-depth * 0.85)) * light * 0.8;
  body += shal * uLightCol * pow(max(dot(-V, uLightDir) * 0.5 + 0.5, 0.0), 3.0) * 0.12 * (0.5 + rip.x);
  { // светли мрежи по плиткото дъно
    vec2 cq = vP.xz * 0.23; float k = 1.0 - abs(texture2D(uNoise, cq + uTime * 0.012).b - texture2D(uNoise, cq * 1.13 - uTime * 0.010).b) * 2.2; body += uLightCol * vec3(0.5, 0.75, 0.6) * pow(clamp(k, 0.0, 1.0), 10.0) * 0.13 * smoothstep(0.05, 0.3, depth) * smoothstep(1.8, 0.4, depth) * nd; }
  vec3 col = mix(body, sky, fres);
  vec3 Hh = normalize(uLightDir + V); vec3 Ng = normalize(N + vec3(rip.y, 0.0, rip.x) * 0.12); float sp = pow(max(dot(Ng, Hh), 0.0), 420.0) * 3.2 + pow(max(dot(N, Hh), 0.0), 50.0) * 0.14; col += uLightCol * sp * smoothstep(-0.02, 0.1, uLightDir.y) * mix(1.0, 0.22, smoothstep(0.40, 0.85, V.y)); // гледано отвисоко отблясъкът не крие дъното
  float ft = texture2D(uNoise, vP.xz * 0.31 + uTime * 0.02).b * 0.6 + texture2D(uNoise, vP.xz * 0.77 - uTime * 0.015).g * 0.5; foam = clamp(foam, 0.0, 1.0); foam *= smoothstep(0.15, 0.75, ft + foam * 0.65); // пяната е на мехури, не плътна боя
  col = mix(col, vec3(0.88, 0.93, 0.95) * light * 0.62, foam); alpha = max(alpha, foam * 0.92);
  alpha = max(alpha, fres * 0.92 * step(0.02, depth));
  #ifdef RIVER
    alpha *= smoothstep(1.0, 0.94, edge + max(0.0, rag));
  #endif
  col = atmoFog(col, vP, cameraPosition);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** Цветът на небето над водата: под нея общите цветове на небето стават водни. */
export const ABOVE = { value: new THREE.Color(0.5, 0.7, 0.9) };
function mat(noise, shore, river, refl) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, defines: river ? { RIVER: 1 } : {}, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    uniforms: { ...U, uNoise: { value: noise }, uShore: { value: shore }, uSB: { value: new THREE.Vector4(SX0, SZ0, SW, SD) }, ...refl, uAbove: ABOVE, uClear: { value: 0.5 }, uCell: { value: new THREE.Vector2() } } });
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
    const c = pos.length / 3, n = 40, R = [0, 0.3, 0.5, 0.66, 0.8, 0.9, 1]; // където брегът пропада, водата прелива на водоскок, вместо да виси
    for (const r of R) for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, s = Math.sin(a), co = Math.cos(a); let q = 1; for (let k = 0; k < 4; k++) q = 1 / (1 + 0.13 * noise2((l.x + s * l.rx * q) / 9 + l.rx, (l.z + co * l.rz * q) / 9)); let top = -1e9; for (let t = r; t <= 1.21; t += 0.05) top = Math.max(top, heightAt(l.x + s * l.rx * t * q, l.z + co * l.rz * t * q)); const y = Math.min(l.level, top + 0.1), sp = l.level - y > 0.25; pos.push(l.x + s * l.rx * r * q, y, l.z + co * l.rz * r * q); if (sp) fl.push(s, co, 2.6, r * 9); else fl.push(0.25, 0.1, 0.35, 0); ed.push(r); }
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const a = c + j * (n + 1) + i, b = a + 1, d = a + n + 1; ix.push(a, d, b, b, d, d + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(fl, 4)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(ed, 1)); g.setIndex(ix); return g;
}
/** Истинско отражение (само на високо): огледална камера към водата до героя, без трева и дребни неща, на четвърт резолюция. */
export function createWater({ scene, view = scene, noiseTex, renderer }) {
  const refl = { uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflP: { value: new THREE.Vector4() } }, shore = shoreMap(), ms = mat(noiseTex, shore, false, refl), mr = mat(noiseTex, shore, true, refl);
  const sea = new THREE.Mesh(seaGeo(), ms), riv = new THREE.Mesh(riverGeo(), mr); sea.frustumCulled = riv.frustumCulled = false; sea.renderOrder = 2; riv.renderOrder = 3; sea.name = 'sea'; riv.name = 'rivers'; scene.add(sea, riv);
  mr.side = ms.side = THREE.DoubleSide; // вижда се и отдолу
  let rt = null, on = false; const mc = new THREE.PerspectiveCamera(), tgt = new THREE.Vector3(), dir = new THREE.Vector3(), plane = new THREE.Plane(), q4 = new THREE.Vector4(), clip = new THREE.Vector4(), hidden = [];
  /** Височината на най-близката гладка вода пред камерата, или null. */
  function level(cam) { cam.getWorldDirection(dir); const l = Math.hypot(dir.x, dir.z) || 1; for (const d of [4, 10, 18, 30, 46, 70, 100]) { const w = waterAt(cam.position.x + dir.x / l * d, cam.position.z + dir.z / l * d); if (w > -1e3) return w; } return null; }
  return {
    setQuality(q) { on = q === 'high'; for (const m of [ms, mr]) if (!!m.defines.FINE !== on) { if (on) m.defines.FINE = 1; else delete m.defines.FINE; m.needsUpdate = true; } if (on && !rt) { rt = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType }); refl.uRefl.value = rt.texture; } else if (!on && rt) { rt.dispose(); rt = null; refl.uRefl.value = null; } refl.uReflP.value.x = 0; },
    update(camera) {
      sea.visible = camera.position.x > 250; if (!on) return; const y = level(camera); refl.uReflP.value.set(y === null ? 0 : 1, y ?? 0, 0, 0); if (y === null || camera.position.y < y + 0.05) { refl.uReflP.value.x = 0; return; }
      mc.fov = camera.fov; mc.aspect = camera.aspect; mc.near = 0.3; mc.far = 900; mc.updateProjectionMatrix(); mc.position.copy(camera.position); mc.position.y = 2 * y - mc.position.y; camera.getWorldDirection(dir); tgt.copy(mc.position).add(dir.setY(-dir.y)); mc.up.set(0, 1, 0); mc.lookAt(tgt); mc.updateMatrixWorld();
      refl.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
      // наклонена близка равнина: под водата не се рисува
      plane.normal.set(0, 1, 0); plane.constant = -y - 0.02; plane.applyMatrix4(mc.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = mc.projectionMatrix, e = P.elements; q4.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q4)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
      hidden.length = 0; for (const o of view.children) if (o.visible && (SKIP.has(o.name) || /:d$/.test(o.name) || o.name.startsWith('x_') || o.name.startsWith('herb'))) { hidden.push(o); o.visible = false; }
      const old = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate, ca = renderer.getClearAlpha(); renderer.shadowMap.autoUpdate = false; renderer.setClearAlpha(0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(view, mc); renderer.setRenderTarget(old); renderer.setClearAlpha(ca); renderer.shadowMap.autoUpdate = au; for (const o of hidden) o.visible = true;
    },
  };
}
const SKIP = new Set(['vyatar-prah', 'vyatar-vitla', 'vyatar-ptitsi', 'vyatar-reki', 'nachalo-glow', 'nachalo-pool', 'patyat', 'nachalo-streli', 'sea', 'rivers', 'grass', 'motes', 'birds', 'mushroom', 'branch', 'flint', 'fish_spot', 'sky']);
