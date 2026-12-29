// Сцената зад героя: вечер в степта, стан с юрти и огън, каменен кръг под нозете му.
// Далечината се рисува веднъж в текстура (юрти, трева, планини) и после е една плоскост на кадър; живи са само плочата, тревата край нея, пламъкът и искрите.
import * as THREE from 'three';
import '../render/world-atmo.js'; // тоналната крива на играта

const EYE = [0, 1.32, 4.9], BACK = 30, BW = 2048, BH = 1024, FOV = 40; // откъде и колко широко е снета далечината
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const NOISE = /* glsl */`
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.03 + 7.1; a *= 0.5; } return s; }`;
const TONE = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const HAZE = [0.42, 0.25, 0.22]; // цветът на далечния въздух

// ---------- далечината ----------
function skyMesh() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: { uT: { value: Math.tan(FOV * Math.PI / 360) } },
    vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: /* glsl */`varying vec2 v; uniform float uT; ${NOISE}
float ridge(float x, float s, float seed){ float y = 0.0, a = 0.55; for (int i = 0; i < 5; i++) { y += a * (1.0 - abs(2.0 * n2(vec2(x * s, seed)) - 1.0)); s *= 2.1; a *= 0.46; } return y; }
void main(){
  vec2 p = v * vec2(uT * 2.0, uT); p.y += 0.055; float y = p.y; vec2 sun = vec2(0.10, 0.10); float d = length((p - sun) * vec2(1.0, 1.35));
  vec3 c = mix(vec3(0.70, 0.33, 0.16), vec3(0.27, 0.19, 0.31), smoothstep(0.0, 0.15, y)); c = mix(c, vec3(0.050, 0.070, 0.175), smoothstep(0.08, 0.34, y));
  c += vec3(1.0, 0.46, 0.16) * exp(-d * 7.0) * 0.85 + vec3(1.0, 0.62, 0.3) * exp(-d * 24.0) * 1.1;
  vec2 q = vec2(p.x * 2.6 + 3.0, y * 13.0); float w = fb(q * 0.8 + fb(q * 1.4) * 1.3), cl = smoothstep(0.50, 0.78, w) * smoothstep(0.02, 0.10, y);
  vec3 lit = mix(vec3(0.20, 0.17, 0.28), vec3(1.05, 0.50, 0.27), exp(-d * 4.2)); c = mix(c, lit * (0.75 + 0.6 * fb(q * 2.2 + 4.0)), cl * 0.78);
  float st = step(0.9965, h2(floor(p * 420.0))) * smoothstep(0.20, 0.34, y) * (1.0 - cl); c += vec3(0.7, 0.8, 1.0) * st * 0.55 * h2(floor(p * 420.0) + 3.0);
  vec3 hz = vec3(${HAZE.join()});
  float a1 = ridge(p.x + 5.0, 1.7, 2.7) * 0.262 - 0.020, a2 = ridge(p.x + 9.0, 2.6, 8.3) * 0.140 - 0.014, a3 = ridge(p.x + 2.0, 4.0, 5.1) * 0.052 - 0.004, e = 0.0011;
  float snow = smoothstep(0.35, 0.62, fb(vec2(p.x * 40.0, y * 60.0))) * smoothstep(0.10, 0.17, y);
  vec3 m1 = mix(mix(vec3(0.20, 0.17, 0.27), vec3(0.52, 0.40, 0.44), snow * 0.7), hz * 1.15 + vec3(0.35, 0.13, 0.02) * exp(-d * 6.0), 0.60 * smoothstep(0.19, 0.0, y) + 0.12);
  vec3 m2 = mix(vec3(0.115, 0.095, 0.14), hz, 0.62 * smoothstep(0.11, 0.0, y) + 0.10), m3 = mix(vec3(0.075, 0.066, 0.065), hz * 0.8, 0.45 * smoothstep(0.03, 0.0, y));
  c = mix(c, m1, smoothstep(e, -e, y - a1)); c = mix(c, m2, smoothstep(e, -e, y - a2)); c = mix(c, m3, smoothstep(e, -e, y - a3));
  gl_FragColor = vec4(c, 1.0);
}` })); m.frustumCulled = false; m.renderOrder = -10; return m;
}
/** Общ материал на стана: слънце отзад, небе отгоре, огън отблизо и въздух в далечината; без сенки на светлини, снимката е една. */
const campMat = (body, o = {}) => new THREE.ShaderMaterial({ side: o.side ?? THREE.FrontSide, vertexColors: !!o.vc, uniforms: { uFire: { value: new THREE.Vector3(...FIRE) } },
  vertexShader: `varying vec3 vP, vN, vL, vC; varying vec2 vU; void main(){ vL = position; vU = uv; vC = ${o.vc ? 'color' : 'vec3(1.0)'}; mat4 m = modelMatrix; ${o.inst ? 'm = modelMatrix * instanceMatrix; vC = instanceColor;' : ''} vec4 w = m * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`varying vec3 vP, vN, vL, vC; varying vec2 vU; uniform vec3 uFire; ${NOISE}
void main(){ vec3 n = normalize(vN), c = vec3(0.5), e = vec3(0.0); if (!gl_FrontFacing) n = -n; ${body}
  vec3 S = normalize(vec3(0.55, 0.20, -0.80)), F = uFire - vP; float fd = length(F); F /= fd; float s = max(0.0, dot(n, S)), ao = 0.55 + 0.45 * n.y;
  vec3 l = vec3(0.13, 0.135, 0.20) * (0.55 + 0.45 * n.y) + vec3(0.10, 0.065, 0.05) + vec3(1.5, 0.74, 0.36) * s ${o.thin ? '* 0.55 + vec3(0.42, 0.20, 0.08)' : ''} + vec3(3.0, 1.18, 0.34) * max(0.0, ${o.thin ? '0.7' : 'dot(n, F) * 0.85 + 0.15'}) / (0.8 + fd * fd * 0.42);
  c = c * l + e; float k = 1.0 - exp(-max(0.0, 4.9 - vP.z - 9.0) * 0.024); gl_FragColor = vec4(mix(c, vec3(${HAZE.join()}) * 0.92, k), 1.0); }` });
const FIRE = [-1.72, 0.42, -4.6];
function yurt(r, tint) {
  const g = new THREE.Group(), felt = campMat(`float a = atan(vL.x, vL.z); vec3 w = vec3(${tint}); float f = fb(vec2(a * 9.0, vL.y * 9.0)), seam = smoothstep(0.04, 0.0, abs(fract(a * 1.9) - 0.5) * 0.52) * 0.22;
    c = w * (0.66 + 0.5 * f) * (1.0 - seam) * (0.72 + 0.28 * smoothstep(0.0, 0.5, vL.y)); float b = vL.y; float band = step(1.02, b) * step(b, 1.22) + step(0.10, b) * step(b, 0.20); float z = abs(fract(a * 7.0) - 0.5) * 2.0; float pat = step(z * 0.17, abs(b - 1.12) * 1.0 + 0.02);
    c = mix(c, mix(vec3(0.42, 0.055, 0.04), vec3(0.62, 0.47, 0.27), pat * step(1.02, b)), band); c = mix(c, c * 0.5, smoothstep(0.035, 0.0, abs(fract(b * 1.55 + 0.1) - 0.5)) * step(1.25, b) * 0.6);`);
  const wall = 1.28, top = 2.35, P = [[r * 1.0, 0], [r * 1.02, 0.6], [r * 1.0, wall], [r * 1.07, wall - 0.02], [r * 0.78, 1.72], [r * 0.45, 2.1], [r * 0.2, top], [r * 0.17, top + 0.09], [0, top + 0.12]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(P, 48), felt));
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.18, 0.1), campMat('vec2 u = vU; float f = step(0.12, u.x) * step(u.x, 0.88) * step(u.y, 0.92); c = vec3(0.20, 0.10, 0.05) * (0.7 + 0.6 * n2(vec2(u.x * 60.0, u.y * 4.0))); float g = smoothstep(0.75, 0.0, length((u - vec2(0.5, 0.32)) * vec2(1.25, 0.9))); e = vec3(1.25, 0.42, 0.085) * g * g * f; c *= 1.0 - f * 0.75;')); door.position.set(0, 0.59, r * 1.0); g.add(door);
  return g;
}
const bend = (geo, k, seed) => { const p = geo.attributes.position, R = rng(seed), o = [R() * 9, R() * 9]; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 5 + o[0]) * Math.cos(y * 3.1 + o[1]) + 0.6 * Math.sin(z * 7 + y * 4.3); p.setXYZ(i, x * (1 + k * n) + 0.05 * k * y, y, z * (1 + k * Math.cos(y * 4 + o[0]))); } geo.computeVertexNormals(); return geo; };
/** Трева на туфи: един чертеж за всички стръкове. where() връща [x, z] или null. */
function grass(n, where, hgt, mat, seed = 5) {
  const b = new THREE.BufferGeometry(), w = 0.011; b.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.8, 0.45, 0.05, w * 0.8, 0.45, 0.05, 0, 1, 0.24], 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.7, 0.7, 0, 0.7, 0.7, 0, 0.7, 0.7, 0, 0.7, 0.7, 0, 0.7, 0.7], 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.45, 1, 0.45, 0.5, 1], 2)); b.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const R = rng(seed), M = new THREE.InstancedMesh(b, mat, n), o = new THREE.Object3D(), c = new THREE.Color(); let i = 0;
  for (let k = 0; k < n * 4 && i < n; k++) { const p = where(R); if (!p) continue; const s = hgt * (0.45 + R() * 0.8) * (p[2] ?? 1), wd = p[3] ?? 1; o.position.set(p[0], 0, p[1]); o.rotation.set((R() - 0.5) * 0.5, R() * 6.28, (R() - 0.5) * 0.5); o.scale.set(wd, s, s); o.updateMatrix(); M.setMatrixAt(i, o.matrix); const t = R(); c.setRGB(0.13 + 0.17 * t, 0.145 + 0.085 * t, 0.05 + 0.035 * t); M.setColorAt(i++, c); }
  M.count = i; M.frustumCulled = false; return M;
}
const BLADE = 'c = vC * (0.35 + 1.15 * vU.y);';
function bake(r) {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, BW / BH, 0.1, 400); cam.position.set(...EYE); cam.lookAt(EYE[0], EYE[1] - 0.055 * 10, EYE[2] - 10); s.add(skyMesh());
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), campMat('vec2 q = vP.xz; float a = fb(q * 0.9), b = fb(q * 5.5), t = smoothstep(0.35, 0.65, fb(q * 0.35 + 3.0)); c = mix(vec3(0.115, 0.115, 0.045), vec3(0.24, 0.185, 0.085), t) * (0.45 + a * 0.6 + b * 0.55); float path = smoothstep(1.3, 0.3, abs(q.x + 0.25 * sin(q.y * 0.6)) - 0.15 + a * 0.6); c = mix(c, vec3(0.20, 0.145, 0.10) * (0.55 + 0.8 * b), path * 0.75); n = normalize(vec3(b - 0.5, 1.6, fb(q * 5.5 + 9.0) - 0.5));')); ground.rotation.x = -Math.PI / 2; s.add(ground);
  for (const [x, z, R, ry, t] of [[-5.3, -11.0, 2.0, 0.52, '0.66, 0.58, 0.45'], [4.9, -13.5, 2.15, -0.42, '0.60, 0.53, 0.43'], [-9.6, -16, 2.2, 0.8, '0.56, 0.50, 0.42'], [-3.4, -26, 2.1, 0.2, '0.60, 0.52, 0.42'], [9.6, -19, 2.3, -0.7, '0.58, 0.50, 0.40'], [-9.4, -33, 2.1, 0.3, '0.58, 0.50, 0.40'], [6.6, -31, 2.1, -0.3, '0.58, 0.50, 0.40']]) { const y = yurt(R, t); y.position.set(x, 0, z); y.rotation.y = ry; s.add(y); }
  // изправени камъни с врязани знаци
  const rock = campMat('float f = fb(vL.xy * 5.0 + vL.z * 3.0), m = fb(vL.xy * 14.0 + 2.0); c = mix(vec3(0.25, 0.215, 0.18), vec3(0.13, 0.15, 0.06), smoothstep(0.52, 0.7, f) * 0.8) * (0.5 + 0.75 * m); n = normalize(n + 0.5 * vec3(m - 0.5, 0.0, f - 0.5));');
  for (const [x, z, h, w, a] of [[-2.55, -3.2, 1.9, 0.62, 0.1], [2.45, -3.5, 2.15, 0.6, -0.08], [-3.75, -1.4, 1.35, 0.6, 0.05], [3.8, -1.7, 1.55, 0.62, -0.12], [1.45, -6.2, 1.1, 0.5, 0.12]]) { const g = bend(new THREE.CylinderGeometry(w * 0.33, w * 0.55, h, 11, 9), 0.13, x * 91 + 7 | 0); const m = new THREE.Mesh(g, rock); m.position.set(x, h / 2 - 0.06, z); m.rotation.set(0, x, a); m.scale.z = 0.62; s.add(m); }
  // тугове: прът с конска опашка и ален плат
  for (const [x, z, h] of [[1.95, -5.6, 3.0], [-2.75, -7.4, 3.1], [6.6, -9.6, 3.3]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, h, 8), campMat('c = vec3(0.20, 0.12, 0.065);')), ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 10), campMat('c = vec3(0.95, 0.60, 0.20);')), tail = new THREE.Mesh(bend(new THREE.ConeGeometry(0.15, 0.95, 14, 8, true), 0.12, 3), campMat('c = vec3(0.16, 0.10, 0.075) * (0.4 + 1.1 * n2(vec2(atan(vL.x, vL.z) * 14.0, vL.y * 3.0)));', { side: THREE.DoubleSide })), cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.15, 14, 8), campMat('vec2 u = vU; float b = step(0.08, u.x) * step(u.x, 0.92) * step(0.06, u.y); c = mix(vec3(0.62, 0.43, 0.16), vec3(0.33, 0.034, 0.032), b); vec2 q = (u - vec2(0.5, 0.56)) * vec2(1.0, 2.2); float y = min(abs(length(q) - 0.0), 1.0); float ipsilon = step(abs(q.x), 0.035) * step(-0.36, q.y) * step(q.y, 0.05) + step(abs(abs(q.x) - q.y * 0.75), 0.045) * step(0.0, q.y) * step(q.y, 0.36) + step(abs(abs(q.x) - 0.36), 0.03) * step(abs(q.y), 0.36); c = mix(c, vec3(0.80, 0.60, 0.26), clamp(ipsilon, 0.0, 1.0)); if (u.y < 0.10 && abs(fract(u.x * 5.0) - 0.5) * 0.2 > u.y) discard; c *= 0.8 + 0.4 * n2(u * 60.0);', { side: THREE.DoubleSide }));
    const p = cloth.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * Math.sin(p.getX(i) * 14 + p.getY(i) * 2.2)); cloth.geometry.computeVertexNormals();
    pole.position.set(x, h / 2, z); ball.position.set(x, h + 0.05, z); tail.position.set(x, h - 0.5, z); cloth.position.set(x + 0.29, h - 1.15, z); cloth.rotation.y = 0.15; s.add(pole, ball, tail, cloth);
  }
  // огнище: камъни и цепеници; пламъкът е жив
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283, m = new THREE.Mesh(bend(new THREE.IcosahedronGeometry(0.115, 1), 0.2, i), rock); m.position.set(FIRE[0] + Math.sin(a) * 0.46, 0.05, FIRE[2] + Math.cos(a) * 0.40); m.scale.set(1.15, 0.8, 1); s.add(m); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + 0.3, m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.62, 8), campMat('c = vec3(0.12, 0.065, 0.035); e = vec3(1.6, 0.42, 0.06) * smoothstep(0.45, 0.8, fb(vL.xy * vec2(20.0, 6.0))) * smoothstep(0.1, -0.05, vP.y - 0.25);')); m.position.set(FIRE[0] + Math.sin(a) * 0.14, 0.2, FIRE[2] + Math.cos(a) * 0.14); m.rotation.set(Math.cos(a) * -0.75, 0, Math.sin(a) * 0.75); s.add(m); }
  s.add(grass(26000, (R) => { const z = 2.4 - R() ** 1.9 * 34, x = (R() - 0.5) * (9 + (4.9 - z) * 1.05), pth = Math.abs(x + 0.25 * Math.sin(-z * 0.6)); if (pth < 0.75 && R() > 0.15) return null; if (Math.hypot(x, z) < 1.35 || Math.hypot(x - FIRE[0], z - FIRE[2]) < 0.8) return null; return [x, z, 1 + (R() < 0.05 ? 0.9 : 0), 1 + Math.max(0, -z) * 0.13]; }, 0.24, campMat(BLADE, { inst: true, thin: true, side: THREE.DoubleSide })));
  const rt = new THREE.WebGLRenderTarget(BW, BH, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.LinearSRGBColorSpace });
  const tm = r.toneMapping, old = r.getRenderTarget(); r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(rt); r.clear(); r.render(s, cam); r.setRenderTarget(old); r.toneMapping = tm;
  s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); o.dispose?.(); }); return rt;
}

// ---------- живата част ----------
export function createStage(r, scene) {
  const rt = bake(r), G = new THREE.Group(), all = [], add = (g, m, order) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.frustumCulled = false; G.add(o); all.push(o); return o; }; scene.add(G);
  const uBlur = { value: 0.8 }, uTime = { value: 0 }, uNear = { value: 0 }, uPx = { value: 1 }, blend = { transparent: true, depthWrite: false };
  const D = EYE[2] + BACK, hh = D * Math.tan(FOV * Math.PI / 360), pitch = Math.atan(0.055);
  const back = add(new THREE.PlaneGeometry(hh * 2 * BW / BH, hh * 2), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { t: { value: rt.texture }, uBlur, uNear }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`varying vec2 v; uniform sampler2D t; uniform float uBlur, uNear;
void main(){ vec2 px = vec2(${1 / BW}, ${1 / BH}) * exp2(uBlur); vec3 c = texture2D(t, v, uBlur).rgb * 2.0; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472 + 0.4; c += texture2D(t, v + vec2(cos(a), sin(a)) * px * 1.15, uBlur).rgb; } gl_FragColor = vec4(c / 8.0 * (0.80 - 0.18 * uNear) * mix(1.0, smoothstep(1.05, 0.25, length((v - 0.5) * vec2(1.5, 1.15))), 0.55), 1.0); ${TONE} }` }), -9);
  back.position.set(EYE[0], EYE[1] - Math.sin(pitch) * D, EYE[2] - Math.cos(pitch) * D); back.rotation.x = -pitch;
  // каменната плоча: пръстени, слънчев кръст и знакът на рода Дуло, осветени от залеза и огъня
  const slab = add(new THREE.CylinderGeometry(1.10, 1.17, 0.13, 72, 1), new THREE.ShaderMaterial({ uniforms: {}, vertexShader: 'varying vec3 p, n; void main(){ p = vec3(position.x * 1.29, position.y, position.z * 1.29); n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`varying vec3 p, n; ${NOISE}
float cut(vec2 q){ float r = length(q), a = atan(q.x, q.y), g = 0.0, w = 0.012; g = max(g, smoothstep(w, 0.0, abs(r - 1.28))); g = max(g, smoothstep(w, 0.0, abs(r - 1.02))); g = max(g, smoothstep(w * 0.8, 0.0, abs(r - 0.42)));
  float k = abs(fract(a * 24.0 / 6.28318) - 0.5) * 2.0, z = 1.05 + 0.20 * k; g = max(g, smoothstep(w * 1.3, 0.0, abs(r - z) * 0.55) * step(1.03, r) * step(r, 1.27));
  float s = cos(a * 7.0), st = 0.60 + 0.32 * smoothstep(-0.2, 1.0, s) ; g = max(g, smoothstep(w, 0.0, abs(r - st) * 0.5) * step(0.44, r) * step(r, 1.0)); return g; }
void main(){ vec3 N = normalize(n); float top = step(0.5, N.y); vec2 q = p.xz; float f = fb(q * 3.2 + 2.0), m = fb(q * 17.0), a = atan(q.x, q.y); float g = cut(q) * top, e = 0.006;
  vec2 gr = vec2(cut(q + vec2(e, 0.0)) - g, cut(q + vec2(0.0, e)) - g); float crack = smoothstep(0.018, 0.0, abs(fb(q * 2.1 + 11.0) - 0.5)) * 0.55;
  vec3 c = vec3(0.30, 0.265, 0.235) * (0.55 + 0.45 * f + 0.45 * m); c = mix(c, vec3(0.145, 0.15, 0.07), smoothstep(0.56, 0.72, f) * 0.6 * smoothstep(0.5, 1.4, length(q))); c *= 1.0 - g * 0.55; c *= 1.0 - crack * top;
  N = normalize(N + top * vec3(gr.x * 0.9 + (m - 0.5) * 0.5, 0.0, gr.y * 0.9 + (fb(q * 17.0 + 5.0) - 0.5) * 0.5));
  vec3 L1 = normalize(vec3(0.55, 0.30, -0.80)), L2 = normalize(vec3(-0.5, 0.42, 0.65)), H = normalize(L1 + normalize(vec3(0.0, 0.5, 1.0)));
  vec3 l = vec3(0.12, 0.125, 0.19) + vec3(1.2, 0.56, 0.27) * max(0.0, dot(N, L1)) + vec3(0.62, 0.50, 0.38) * max(0.0, dot(N, L2)) + vec3(1.0, 0.40, 0.12) * 0.10 * top * smoothstep(1.5, -1.5, q.x + q.y);
  c = c * l + vec3(1.0, 0.55, 0.28) * pow(max(0.0, dot(N, H)), 26.0) * 0.16 * top;
  float sh = 1.0 - 0.88 * exp(-dot(q * vec2(1.0, 1.2), q * vec2(1.0, 1.2)) * 6.5); vec2 far = q - vec2(-0.40, 0.52); sh *= 1.0 - 0.45 * exp(-dot(far, far) * 5.0); if (top > 0.5) c *= sh; else c *= 0.45 + 3.0 * (p.y + 0.065);
  gl_FragColor = vec4(c, 1.0); ${TONE} }` }), -6); slab.position.y = -0.065;
  const skirt = add(new THREE.PlaneGeometry(5, 5), new THREE.ShaderMaterial({ ...blend, vertexShader: 'varying vec2 v; void main(){ v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 v; void main(){ float r = length(v) * 2.5; gl_FragColor = vec4(0.012, 0.010, 0.008, 0.72 * smoothstep(1.60, 1.10, r)); ${TONE} }` }), -8); skirt.rotation.x = -Math.PI / 2; skirt.position.y = -0.128;
  const tuft = grass(1500, (R) => { const a = R() * 6.283, d = 1.15 + R() ** 2.2 * 0.55; return [Math.sin(a) * d, Math.cos(a) * d, 1 - (d - 1.15) * 0.5]; }, 0.17, campMat(BLADE.replace('c =', 'c = 0.8 *'), { inst: true, thin: true, side: THREE.DoubleSide }), 11); tuft.material.fragmentShader = tuft.material.fragmentShader.replace(/\}\s*$/, `${TONE} }`); tuft.position.y = -0.13; tuft.renderOrder = -5; G.add(tuft); all.push(tuft);
  // пламъкът и искрите висят на плоскостта на далечината (същото място, гледано от EYE), за да не се делят от снетото огнище, щом камерата тръгне
  const fk = D / ((EYE[2] - FIRE[2]) * Math.cos(pitch) + (EYE[1] - FIRE[1]) * Math.sin(pitch)), hearth = new THREE.Group(); hearth.scale.setScalar(fk * 0.995); hearth.position.set(...EYE).multiplyScalar(1 - fk * 0.995); G.add(hearth);
  const flame = add(new THREE.PlaneGeometry(1.25, 1.7), new THREE.ShaderMaterial({ ...blend, blending: THREE.AdditiveBlending, uniforms: { uTime, uNear }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`varying vec2 v; uniform float uTime, uNear; ${NOISE}
void main(){ vec2 p = (v - vec2(0.5, 0.20)) * vec2(1.25, 1.7); float t = uTime, w = (fb(vec2(p.x * 5.0, p.y * 3.4 - t * 2.1)) - 0.47) * (0.25 + p.y * 1.5); float x = p.x + w * 0.75, h = 0.70 + 0.16 * n2(vec2(t * 2.3, 1.0)), y = p.y / h; float b = 0.25 * (1.0 - y) * smoothstep(-0.10, 0.10, y) + 0.02; float f = smoothstep(b * (1.0 + 1.6 * uNear), b * 0.15 * (1.0 - uNear), abs(x)) * step(-0.12, y) * smoothstep(1.0, 0.55, y + 0.35 * fb(vec2(p.x * 9.0, p.y * 6.0 - t * 3.0)));
  vec3 c = mix(vec3(1.3, 0.28, 0.03), vec3(2.4, 1.35, 0.42), f * smoothstep(0.9, 0.1, y)) * f * (1.0 - smoothstep(0.15, 0.75, uNear)); float g = exp(-dot(p - vec2(0.0, 0.18), p - vec2(0.0, 0.18)) * 7.0) * smoothstep(0.60, 0.15, abs(p.x)) * smoothstep(-0.34, 0.05, p.y) * smoothstep(1.3, 0.7, p.y); c += vec3(0.9, 0.30, 0.06) * g * (0.34 + 0.08 * n2(vec2(t * 5.0, 4.0))) * (1.0 + 1.7 * uNear * (0.85 + 0.3 * n2(vec2(t * 3.0, 9.0)))); gl_FragColor = vec4(c, 1.0); ${TONE} }` }), -4); flame.position.set(FIRE[0], 0.66, FIRE[2] + 0.1); hearth.add(flame);
  // искри и светулки
  const specks = (n, spark, k, to) => {
    const R = rng(spark ? 3 : 8), pp = new Float32Array(n * 3), ps = new Float32Array(n * 2), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { pp.set(spark ? [FIRE[0] + (R() - 0.5) * 0.4, 0.4, FIRE[2] + 0.2] : [(R() - 0.5) * 6, R() * 2.6, -4.6 + R() * 3.6], i * 3); ps.set([R(), 0.6 + R() * 0.8], i * 2); }
    g.setAttribute('position', new THREE.BufferAttribute(pp, 3)); g.setAttribute('s', new THREE.BufferAttribute(ps, 2));
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ ...blend, blending: THREE.AdditiveBlending, uniforms: { uTime, uPx, uK: { value: k * (spark ? 0.020 : 0.017) } }, vertexShader: `attribute vec2 s; uniform float uTime, uPx, uK; varying float a; varying vec3 c; void main(){ vec3 p = position; ${spark
      ? 'float t = fract(uTime * 0.16 * s.y + s.x); p += vec3(sin(t * 9.0 + s.x * 40.0) * 0.22 * t + t * 0.5, t * 2.7, t * 0.7); a = (1.0 - t) * smoothstep(0.0, 0.05, t); c = vec3(1.9, 0.62, 0.14);'
      : 'float t = uTime * 0.12 * s.y + s.x * 50.0; p += vec3(sin(t) * 0.35, sin(t * 1.7) * 0.16, cos(t * 0.8) * 0.3); a = 0.16 + 0.16 * sin(uTime * 0.9 * s.y + s.x * 60.0); c = vec3(1.0, 0.68, 0.34);'} vec4 m = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = uPx * uK * s.y / max(0.5, -m.z); }`,
    fragmentShader: `varying float a; varying vec3 c; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * a * smoothstep(1.0, 0.0, d), 1.0); ${TONE} }` })); o.frustumCulled = false; o.renderOrder = 5; to.add(o); all.push(o);
  };
  specks(30, true, fk, hearth); specks(22, false, 1, G);
  return {
    /** near 0..1: колко е близо камерата до лицето (далечината се размива като при портрет). */
    update(t, near, cam, px) { uTime.value = t; uNear.value = near; uBlur.value = 0.35 + near * 3.0; uPx.value = px / Math.tan(cam.fov * Math.PI / 360) / 2; tuft.visible = skirt.visible = slab.visible = near < 0.8; },
    dispose() { scene.remove(G); for (const o of all) { o.geometry.dispose(); o.material.dispose(); o.dispose?.(); } rt.dispose(); },
  };
}
