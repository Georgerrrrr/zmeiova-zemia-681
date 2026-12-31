// Растителност и ресурси: модели наблизо (InstancedMesh), импостори до хоризонта (едно рисуване), трева и цветя по области.
import * as THREE from 'three';
import { fishSpotGeo, fishSpotMat } from './world-fish.js';
import { podkovaAt, innAt, skinAt, RESOURCE_NODES, NODE_TYPES, nodesNear, heightAt, heightRaw, forestAt, regionIndexAt, boundaryDist, colliderAt, inBounds, isSea, riverDist, roadDist, seaDist, waterAt, poiAt, POIS } from '../../shared/world.js';
import { rng, hash2, noise2, clamp } from '../../shared/noise.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { U, ATMO_GLSL } from './world-atmo.js';
import { LEAF, TREE, paintTrees } from './world-tex.js';
import { GB, Leaf, treeGeos } from './world-geo.js';
export { Leaf };
import { leafMaterial } from './world-mats.js';
import { groundAt, macro } from './world-terrain.js';

const TAU = Math.PI * 2, TREES = ['tree_oak', 'tree_beech', 'tree_birch', 'tree_pine', 'tree_spruce', 'tree_dead'];

const BROWN = [0.92, 0.86, 0.78];
/** Кръстосани карти: храсти, билки, тръстика. */
function cross(cell, w, h, n, seed, k = 1, y = 0) { const L = new Leaf(), R = rng(seed); for (let i = 0; i < n; i++) { const a = i / n * Math.PI + R() * 0.3, s = Math.sin(a), c = Math.cos(a), o = [(R() - 0.5) * w * 0.25, (R() - 0.5) * w * 0.25]; L.card(cell, [o[0], y + h / 2, o[1]], [c * w, 0, s * w], [(R() - 0.5) * 0.1 * h, h, (R() - 0.5) * 0.1 * h], (x, yy, z) => [x * 0.8, 0.9, z * 0.8], (x, yy) => k * (0.68 + 0.42 * clamp(yy / h, 0, 1)), (x, yy) => clamp(yy / h, 0, 1) * 0.5); } return L.build(); }
function branchGeo() { const L = new Leaf(TREE); L.limb([[-0.95, 0.07, -0.1, 0.08], [-0.2, 0.1, 0.06, 0.075], [0.5, 0.08, -0.02, 0.055], [1.05, 0.14, 0.12, 0.02]], 5, 'bark_oak', { tint: BROWN }); L.limb([[0.1, 0.1, 0, 0.05], [0.4, 0.2, 0.32, 0.035], [0.72, 0.22, 0.62, 0.012]], 4, 'bark_oak', { tint: BROWN }); L.limb([[-0.4, 0.1, 0, 0.045], [-0.55, 0.16, -0.4, 0.015]], 4, 'bark_oak', { tint: BROWN }); L.card('beech', [0.85, 0.2, 0.42], [0.7, 0.05, 0.1], [0, 0.12, 0.6], () => [0, 1, 0], 1, 0); L.card('beech', [-0.55, 0.16, -0.45], [0.5, 0, 0.1], [0, 0.1, 0.5], () => [0, 1, 0], 0.9, 0); return L.build(); }
/** Нацепени трупи, подредени до пъна. */
function logsGeo() { const L = new Leaf(TREE), one = (x, y, z, a, l, r) => { const s = Math.sin(a) * l / 2, c = Math.cos(a) * l / 2; L.limb([[x - s, y, z - c, r], [x + s, y, z + c, r * 0.94]], 8, 'bark_oak', { tint: BROWN, vs: 0.6 }); for (const [k, e] of [[-1, r], [1, r * 0.94]]) L.disc([x + s * k, y, z + c * k], [s * k, 0, c * k], e, 8, 'bark_oak', [1.95, 1.62, 1.15]); }; one(-0.34, 0.17, 0, 0.05, 1.5, 0.18); one(0.05, 0.17, 0.04, -0.04, 1.4, 0.18); one(0.42, 0.16, -0.03, 0.09, 1.55, 0.17); one(-0.14, 0.47, 0.02, 0.02, 1.45, 0.17); one(0.24, 0.46, 0, -0.07, 1.4, 0.16); one(0.05, 0.75, 0.03, 0.05, 1.3, 0.15); return L.build(); }
function stumpGeo() { const L = new Leaf(TREE); L.limb([[0, -0.6, 0, 0.62], [0, 0.03, 0, 0.5], [0, 0.55, 0, 0.42]], 10, 'bark_oak', { tint: BROWN, roots: 0.55 }); L.disc([0, 0.55, 0], [0, 1, 0], 0.42, 10, 'bark_oak', [1.95, 1.62, 1.15]); return L.build(); }
/** Дъното на всеки камък в строителя: по осем посоки, на половин радиус, най-ниската стена над точката. По тях камъкът се вкопава. */
function under(g) {
  const P = g.p, out = []; for (const [a, b] of g.sh) {
    let cx = 0, cz = 0; for (let i = a; i < b; i++) { cx += P[i * 3] / (b - a); cz += P[i * 3 + 2] / (b - a); } const rm = new Array(8).fill(0), sec = (x, z) => Math.floor((Math.atan2(x, z) / TAU + 0.5) * 7.999); for (let i = a; i < b; i++) { const x = P[i * 3] - cx, z = P[i * 3 + 2] - cz, k = sec(x, z); rm[k] = Math.max(rm[k], Math.hypot(x, z)); }
    for (let k = 0; k < 8; k++) { const t = ((k + 0.5) / 8 - 0.5) * TAU, x = cx + Math.sin(t) * rm[k] * 0.55, z = cz + Math.cos(t) * rm[k] * 0.55; let lo = 1e9; for (let i = a * 3; i < b * 3; i += 9) { const ux = P[i + 3] - P[i], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vz = P[i + 8] - P[i + 2], D = ux * vz - uz * vx; if (Math.abs(D) < 1e-9) continue; const qx = x - P[i], qz = z - P[i + 2], u = (qx * vz - qz * vx) / D, v = (ux * qz - uz * qx) / D; if (u >= 0 && v >= 0 && u + v <= 1) lo = Math.min(lo, P[i + 1] + u * (P[i + 4] - P[i + 1]) + v * (P[i + 7] - P[i + 1])); } if (lo < 1e8) out.push([x, lo, z]); }
  } return out;
}
/** Чували с жито, подпрени един до друг. */
/** Старият ковчег в пещерата: дъски, железен обков и отворен капак. */
function pouchGeo() { const g = new GB(); g.mat('cloth', '#8a5a34', 0, 0.8).lathe([[0.2, 0], [0.34, 0.12], [0.3, 0.32], [0.1, 0.46], [0.16, 0.58]], 9); g.mat('cloth', '#c8a060', 0, 1).cyl(0.13, 0.13, 0.06, 8, 0, 0.42, 0); return g.build(); }
function chestGeo() { const g = new GB(); g.mat('planks', '#a87a4c', 0, 0.9).box(1.25, 0.5, 0.75, 0, 0.27, 0); for (const x of [-0.48, 0, 0.48]) g.mat('marble', '#4a4a50', 0, 0.8).box(0.1, 0.54, 0.79, x, 0.27, 0); g.mat('marble', '#ffd24a', 0.45, 0.8).box(1.1, 0.06, 0.6, 0, 0.53, 0); g.push(0, 0.54, -0.36, 0, -0.9); g.mat('planks', '#b98a58', 0, 0.9).box(1.27, 0.16, 0.76, 0, 0.08, 0.38); for (const x of [-0.48, 0.48]) g.mat('marble', '#4a4a50', 0, 0.8).box(0.1, 0.2, 0.8, x, 0.08, 0.38); g.pop(); return g.build(); }
function sacksGeo() { const g = new GB(), R = rng(31); for (const [x, z, y, s, c, t] of [[-0.36, 0, 0, 1, '#f0dcb4', 0.1], [0.34, 0.06, 0, 1.06, '#e2caa0', -0.12], [0.02, 0.5, 0, 0.94, '#f4e2bc', 0.05], [0.95, 0.35, -0.05, 0.9, '#e8d2a8', 0]]) { g.mat('marble', c, 0, 0.9); g.push(x, y, z, t * 6, t); g.lathe([[0.02, 0], [0.27 * s, 0.03], [0.33 * s, 0.22], [0.31 * s, 0.5], [0.22 * s, 0.72], [0.09 * s, 0.82], [0.08 * s, 0.87], [0.17 * s, 0.98], [0.02, 0.95]], 9); g.mat('bark', '#8a6a44', 0, 1); g.cyl(0.105 * s, 0.105 * s, 0.05, 8, 0, 0.82, 0, { uv: 1, cap: false }); g.pop(); } return g.build(); }
function rockGeo(kind, seed) {
  const g = new GB(), R = rng(seed);
  if (kind === 'pebble') { g.mat('rockface', '#b8b2a6', 0, 0.7); g.rock(0.42, 0.26, 0.36, R, { y: 0.08, det: 0 }); g.rock(0.2, 0.13, 0.17, R, { x: 0.52, z: 0.2, y: 0.04, det: 0 }); return g.build(); }
  if (kind === 'crag') { g.mat('rockface', '#c2bdb4', 0, 0.12); g.rock(1.25, 1.05, 1.0, R, { y: 0.25, det: 1, wob: 0.42, ao: 0.7, root: 0.8 }); g.rock(0.7, 0.85, 0.75, R, { x: 0.8, y: 0.05, z: 0.3, det: 1, wob: 0.4, ao: 0.7, root: 0.8 }); g.rock(0.6, 0.6, 0.7, R, { x: -0.85, y: 0, z: 0.4, det: 0, wob: 0.4, ao: 0.7, root: 0.8 }); const rim = under(g), o = g.build(); o.userData.rim = rim; return o; }
  if (kind === 'flint') { g.mat('rockface', '#dcd4c8', 0.06, 0.5); for (const [x, z, s] of [[0, 0, 0.31], [0.4, 0.14, 0.21], [-0.26, 0.32, 0.18], [0.08, -0.36, 0.15]]) g.rock(s * 1.3, s * 0.85, s, R, { x, z, y: s * 0.55, det: 0, wob: 0.5, root: 1 }); const rim = under(g), o = g.build(); o.userData.rim = rim; return o; }
  if (kind === 'salt') { g.mat('marble', '#ffffff', 0.04, 0.5); for (let i = 0; i < 7; i++) { const a = R() * TAU, q = R() * 0.55, s = 0.14 + R() * 0.2; g.rock(s, s * 0.9, s, R, { x: Math.sin(a) * q, z: Math.cos(a) * q, y: s * 0.4, det: 0, wob: 0.2 }); } return g.build(); }
  g.mat('rockface', kind === 'obsidian_vein' ? '#6d6670' : '#cfc8bd', 0, 0.22); g.rock(1.15, 0.95, 1.0, R, { y: 0.4, root: 1 }); g.rock(0.62, 0.5, 0.7, R, { x: 0.95, y: 0.2, z: 0.3, root: 1 }); g.rock(0.5, 0.42, 0.45, R, { x: -0.85, y: 0.15, z: 0.5, root: 1 });
  const ore = { copper_vein: ['#c07a52', '#6f9a80'], iron_vein: ['#a85a46', '#8d6e66'], silver_vein: ['#f2f6ff', '#c8d8f0'], obsidian_vein: ['#4a1a6a', '#ff5a2a'] }[kind];
  const rim = under(g);
  if (ore) for (let i = 0; i < 15; i++) { const a = R() * TAU, e = R() * 1.15 + 0.12, d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], s = 0.13 + R() * 0.14; g.mat(kind === 'copper_vein' || kind === 'iron_vein' ? 'rockface' : 'marble', ore[i % 3 === 0 ? 1 : 0], kind === 'obsidian_vein' ? (i % 3 === 0 ? 0.8 : 0.12) : kind === 'silver_vein' ? 0.12 : 0.05, 0.5); g.push(d[0] * 1.02, 0.4 + d[1] * 0.82, d[2] * 0.9, a, 1.57 - e); if (kind === 'obsidian_vein') g.cyl(s * 0.8, 0.01, s * 5, 5, 0, -0.1, 0, { flat: true, cap: false }); else g.rock(s * 1.2, s, s * 1.2, R, { det: 0, wob: 0.35, ao: 0.9 }); g.pop(); }
  const o = g.build(); o.userData.rim = rim; return o; // камъкът без кристалите: по него се вкопава
}

// ---------- импостори: всяко дърво се снима от няколко страни (цвят и нормали) и до хоризонта е само плоскост със собствено осветление
const VIEWS_N = { low: 2, medium: 4, high: 4 }, TILE = { low: 256, medium: 256, high: 384 }, BUSH = ['x_shrub', 'bush_berry', 'x_klek'];
function createImpostors(renderer, atlas) {
  const mk = () => { const t = new THREE.WebGLRenderTarget(4, 4, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); t.texture.anisotropy = 2; return t; }, rt = mk(), rn = mk();
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: atlas }, uN: { value: 0 } }, vertexShader: 'attribute vec4 aCol; varying vec2 vU; varying vec3 vC; varying vec3 vN; varying vec3 vP; void main(){ vP = (modelViewMatrix * vec4(position, 1.0)).xyz; vU = uv; vC = aCol.rgb * aCol.rgb * 2.0; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform float uN; varying vec2 vU; varying vec3 vC; varying vec3 vN; varying vec3 vP; void main(){ vec4 t = texture2D(map, vU); if (vU.y > 0.25) t.a *= smoothstep(0.12, 0.38, abs(normalize(cross(dFdx(vP), dFdy(vP))).z)); if (t.a < 0.4) discard; gl_FragColor = uN > 0.5 ? vec4(normalize(vN) * 0.5 + 0.5, 1.0) : vec4(sqrt(clamp(t.rgb * vC, 0.0, 1.0)), 1.0); }' });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), m), cam = new THREE.OrthographicCamera(), cc = new THREE.Color(), bg = new THREE.Color(), size = Array.from({ length: 9 }, () => new THREE.Vector2(1, 1)); mesh.frustumCulled = false; scene.add(mesh);
  // фон с цвета на листата и прозрачност 0 (clear не става: умножава цвета по алфата и прави черен контур в mip нивата)
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { c: { value: bg } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.5, 1.0); }', fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 0.0); }' })); fill.frustumCulled = false; fill.renderOrder = -1; scene.add(fill);
  const BG = ['#4a5530', '#465a30', '#66733c', '#45543a', '#34463a', '#7a7468', '#465a30', '#465530', '#45543a'], rows = { value: 2 }, views = { value: 4 };
  /** geos: първо дърветата (по N изгледа на половин кръг, другата половина е огледална), после храстите по веднъж. */
  function bake(geos, C, N, trees) {
    const old = renderer.getRenderTarget(), ac = renderer.autoClear, ca = renderer.getClearAlpha(), sh = renderer.shadowMap.enabled, tm = renderer.toneMapping; renderer.getClearColor(cc); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = false; renderer.autoClear = false;
    views.value = N; rows.value = Math.ceil((trees * N + geos.length - trees) / 4); for (const [t, isN] of [[rt, 0], [rn, 1]]) { t.setSize(C * 4, C * rows.value); t.scissorTest = true; m.uniforms.uN.value = isN;
      geos.forEach((g, i) => { const p = g.attributes.position, n = i < trees ? N : 1; let w = 0; for (let k = 0; k < p.count; k++) w = Math.max(w, p.getX(k) ** 2 + p.getZ(k) ** 2); const h = g.boundingBox.max.y * 1.07, q = Math.max(Math.sqrt(w) * 2.1, h); size[i].set(q, q); mesh.geometry = g; cam.left = -q / 2; cam.right = q / 2; cam.bottom = -0.1; cam.top = q - 0.1; cam.near = 0.1; cam.far = 200; cam.position.set(0, q * 0.22, 60); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
        for (let v = 0; v < n; v++) { const T = i < trees ? i * N + v : trees * N + i - trees; mesh.rotation.y = -v * Math.PI / N; t.viewport.set((T % 4) * C, (T >> 2) * C, C, C); t.scissor.copy(t.viewport); renderer.setRenderTarget(t); if (isN) bg.setRGB(0.5, 0.75, 0.78); else bg.setStyle(BG[i], THREE.LinearSRGBColorSpace); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); } }); }
    renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.setClearColor(cc, ca); renderer.toneMapping = tm; renderer.shadowMap.enabled = sh;
  }
  return { map: rt.texture, nor: rn.texture, size, rows, views, bake };
}
// iP: място и мащаб по височина; iD: вид + съотношение на ширината, оттенък, праг (0 = отсечено), завъртане
const IMP_V = /* glsl */`attribute vec4 iP; attribute vec4 iD; uniform vec4 uNear; uniform vec2 uSz[9]; uniform float uRows, uViews, uUp; varying vec2 vU; varying vec3 vW; varying vec4 vTi; varying vec3 vR; varying float vFd; varying float vX; varying float vY; varying vec3 vM; uniform float uTime;
void main(){ vec3 b = iP.xyz; float d = distance(b.xz, uNear.xz), ty = floor(iD.x), ra = fract(iD.x) * 2.0; vec2 sz = uSz[int(ty + 0.5)] * iP.w * uUp * vec2(ra, 1.0), to = normalize(cameraPosition.xz - b.xz); vec3 r = vec3(to.y, 0.0, -to.x); vR = vec3(to.x, 0.0, to.y);
  // изгледът, снет най-близо до посоката на камерата; между два изгледа се прелива, вместо да прескача
  float tile = 6.0 * uViews + ty - 6.0, t2 = tile, f1 = 1.0, f2 = 1.0; vM = vec3(0.0); if (ty < 5.5) { float a = (atan(to.x, to.y) - iD.w) / 3.14159265 * uViews + 4.0 * uViews, j = floor(a), k = a - j, M = 2.0 * uViews; k = smoothstep(0.3, 0.7, k); if (k > 0.5) { j += 1.0; k = 1.0 - k; a = -1.0; } else a = 1.0;
    float j1 = mod(j, M), j2 = mod(j + a, M); f1 = j1 > uViews - 0.5 ? -1.0 : 1.0; f2 = j2 > uViews - 0.5 ? -1.0 : 1.0; tile = ty * uViews + mod(j1, uViews); t2 = ty * uViews + mod(j2, uViews); vM.z = k; }
  vFd = smoothstep(uNear.w - 14.0, uNear.w - 7.0, d) * step(0.5, iD.z); vec2 q = position.xy; vec3 w = b + (r * q.x * sz.x + vec3(0.0, (q.y - 0.012) * sz.y, 0.0)) * step(0.004, vFd);
  vec2 g = vec2(4.0, uRows), e = vec2(q.x, q.y * 0.985 + 0.0075); vU = (vec2(e.x * 0.985 * f1 + 0.5, e.y) + vec2(mod(tile, 4.0), floor(tile / 4.0 + 0.01))) / g; vM.xy = (vec2(e.x * 0.985 * f2 + 0.5, e.y) + vec2(mod(t2, 4.0), floor(t2 / 4.0 + 0.01))) / g;
  vW = w; vY = q.y; vX = q.x; vTi = vec4(vec3(0.86) + vec3(0.30, 0.24, 0.16) * iD.y, f1); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;
const IMP_F = /* glsl */`precision highp float; uniform sampler2D map, uNor, uNoise; uniform vec3 uLightDir, uLightCol, uAmb; varying vec2 vU; varying vec3 vW; varying vec4 vTi; varying vec3 vR; varying float vFd; varying float vX; varying float vY; varying vec3 vM; ${ATMO_GLSL}
void main(){ vec4 t = texture2D(map, vU); vec3 k = texture2D(uNor, vU).rgb * 2.0 - 1.0; k.x *= vTi.w; vec2 dx = dFdx(vM.xy), dy = dFdy(vM.xy);
  #ifndef LOWQ
  if (vM.z > 0.01) { t = mix(t, textureGrad(map, vM.xy, dx, dy), vM.z); }
  #endif
  float dist = distance(vW, cameraPosition), al = t.a * (1.0 + min(dist, 900.0) * 0.0011); if (vY > 0.962 || abs(vX) > 0.483) al = 0.0; /* по-дребните mip нива не бива да хващат съседната снимка */
  #ifdef ALPHA_TO_COVERAGE
    al = clamp((al - 0.45) / max(fwidth(al), 0.12) + 0.5, 0.0, 1.0) * vFd; if (al < 0.05) discard;
  #else
    if (al < 0.45 || vFd < 0.5) discard; al = 1.0;
  #endif
  vec3 c = t.rgb * t.rgb * vTi.rgb, n = normalize(vec3(vR.z, 0.0, -vR.x) * k.x + vec3(0.0, k.y, 0.0) + vR * k.z);
  float nl = max(dot(n, uLightDir), 0.0) * (1.0 - 0.6 * smoothstep(0.0, 0.03, t.r - t.g)) + 0.05, b = max(dot(normalize(vW - cameraPosition), uLightDir), 0.0); vec3 l = uLightCol * (nl * mix(0.56, 0.88, vY) + 0.05 + vec3(0.62, 0.62, 0.3) * b * b * b * (0.4 + 0.6 * vY)) + uAmb * (0.62 + 0.30 * n.y) * mix(0.8, 1.0, vY);
  c *= 1.0 - 0.46 * smoothstep(0.5, 0.72, texture2D(uNoise, vW.xz * 0.0011 + vec2(uTime * 0.0034, uTime * 0.0015)).r) * (1.0 - uNight) * smoothstep(45.0, 130.0, dist); // сянката на облака е същата като по земята
  gl_FragColor = vec4(atmoFog(c * l, vW, cameraPosition), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- трева и цветя
/** Радиус на ниската трева около нещата, които се взимат от земята. */
const LOW = { flint: 1.1, branch: 1.2, mushroom: 0.9, herb_sage: 0.8, herb_edelweiss: 0.9, herb_rose: 0.9, bush_berry: 0.9, salt: 1, supply: 1.4, kovcheg: 1.4, torbichka: 1, rock: 1.3, copper_vein: 1.3, iron_vein: 1.3, silver_vein: 1.3, obsidian_vein: 1.3 };
/** Радиус на сянката на короната при мащаб 1. Под нея високото не расте: ниска рядка трева, шума и гола пръст край ствола. */
const CROWN = { tree_oak: 4.9, tree_beech: 4.4, tree_birch: 2.7, tree_pine: 3.6, tree_spruce: 4.1, tree_dead: 0.9 };
const FLOW = [ // по област: [вид, тежест, мин. размер, макс.]; 'grass'/'tall' се оцветяват като земята
  [['grass', 8, 0.5, 0.85], ['tall', 2, 0.7, 1.1], ['daisy', 0.7, 0.4, 0.55], ['poppy', 0.5, 0.5, 0.65], ['yellow', 0.6, 0.4, 0.55], ['blue', 0.4, 0.45, 0.6]],
  [['grass', 6, 0.45, 0.75], ['tall', 4, 0.7, 1.1], ['yellow', 0.6, 0.4, 0.5], ['heather', 0.3, 0.4, 0.5]],
  [['grass', 5, 0.5, 0.85], ['tall', 5, 0.8, 1.25], ['poppy', 1.2, 0.5, 0.7], ['blue', 0.4, 0.45, 0.6], ['yellow', 0.4, 0.45, 0.6]],
  [['grass', 8, 0.5, 0.85], ['fern', 1.2, 0.7, 1.2], ['blue', 0.5, 0.4, 0.55], ['daisy', 0.6, 0.4, 0.5]],
  [['grass', 5, 0.45, 0.8], ['tall', 4, 0.7, 1.15], ['poppy', 0.7, 0.5, 0.65], ['sage', 0.7, 0.45, 0.6], ['lavender', 0.35, 0.5, 0.7]],
  [['grass', 6, 0.5, 0.85], ['fern', 2.6, 0.8, 1.4], ['heather', 0.6, 0.45, 0.6]], [['grass', 7, 0.5, 0.8], ['fern', 1.4, 0.7, 1.2], ['heather', 0.8, 0.45, 0.6], ['blue', 0.4, 0.4, 0.5]], [['grass', 8, 0.4, 0.7], ['heather', 0.8, 0.4, 0.55], ['yellow', 0.6, 0.4, 0.5], ['daisy', 0.6, 0.35, 0.5]], [['grass', 1, 0.4, 0.6]],
  [['grass', 6, 0.5, 0.9], ['tall', 5, 0.8, 1.3], ['poppy', 1.1, 0.5, 0.7], ['daisy', 0.7, 0.4, 0.55], ['yellow', 0.5, 0.4, 0.55], ['blue', 0.6, 0.45, 0.6]]];
const FIELD = { 1: 'wheat', 3: 'lavender', 4: 'poppy', 5: 'rose' };

/** Моделите: дърветата и храстите са в world-geo.js, тук са билките, камъните и дребното. */
function makeGeos(q) {
  return {
    ...treeGeos(q),
    branch: branchGeo(), mushroom: cross('mushroom', 0.55, 0.5, 3, 2), herb_sage: cross('sage', 0.75, 0.75, 4, 3), herb_edelweiss: cross('edelweiss', 0.6, 0.55, 4, 4), reed: cross('reed', 1.9, 2.5, 4, 6), fish_spot: fishSpotGeo(), supply: sacksGeo(), kovcheg: chestGeo(), torbichka: pouchGeo(), stump: stumpGeo(), logs: logsGeo(),
    x_pebble: rockGeo('pebble', 11), x_crag: rockGeo('crag', 12),
    rock: rockGeo('rock', 4), flint: rockGeo('flint', 5), salt: rockGeo('salt', 6), copper_vein: rockGeo('copper_vein', 7), iron_vein: rockGeo('iron_vein', 8), silver_vein: rockGeo('silver_vein', 9), obsidian_vein: rockGeo('obsidian_vein', 10),
  };
}
/** Падане: тръгва бавно, удря земята, подскача два пъти и ляга по склона. */
export const FALL_HIT = 1.35, FALL_LIE = 3.2;
const HEIGHTS = { tree_oak: 9.5, tree_beech: 12, tree_birch: 10, tree_pine: 12.5, tree_spruce: 14.5, tree_dead: 7 };
function fallAngle(t, end) { if (t < FALL_HIT) { const k = t / FALL_HIT; return end * k * k * k; } const u = t - FALL_HIT; return end - (u < 0.42 ? 0.075 * Math.sin(u / 0.42 * Math.PI) : u < 0.66 ? 0.022 * Math.sin((u - 0.42) / 0.24 * Math.PI) : 0); }
const logYaw = (n) => (n.id * 2.399) % 6.283;
export function createFlora({ scene, renderer, atlas, noiseTex, quality }) {
  const rad = { tree: 80, small: 60, grass: 40 }; let G = {}, rockMat = null, leafMat = null, treeMat = null, grassMat = null, farMat = null, texOk = false; const fishMat = fishSpotMat();
  const treeTex = new THREE.DataTexture(new Uint8Array(4), 1, 1); treeTex.colorSpace = THREE.SRGBColorSpace; treeTex.magFilter = THREE.LinearFilter; treeTex.minFilter = THREE.LinearMipmapLinearFilter; treeTex.generateMipmaps = true; treeTex.needsUpdate = true; const treeMats = {}, uFade = { value: new THREE.Vector4(0, 0, 0, 0) };
  const onTree = (t) => t.startsWith('tree_') || ['bush_berry', 'herb_rose', 'x_klek', 'x_shrub', 'branch', 'stump', 'logs'].includes(t);
  const isRock = new Set(['rock', 'flint', 'salt', 'copper_vein', 'iron_vein', 'silver_vein', 'obsidian_vein', 'supply', 'kovcheg', 'torbichka', 'x_pebble', 'x_crag']), M = {};
  const mk = (t, cap) => { const g = G[t], m = new THREE.InstancedMesh(g, isRock.has(t) ? rockMat : t === 'fish_spot' ? fishMat : onTree(t) ? treeMat : leafMat, cap), a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); g.setAttribute('aInst', a); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = t.startsWith('tree') || (isRock.has(t) && t !== 'x_pebble') || t === 'x_klek' || t === 'x_shrub' || t.includes('bush') || t === 'herb_rose'; m.name = t; if (t === 'fish_spot') m.renderOrder = 4; /* над водата */ if (M[t]) { scene.remove(M[t]); M[t].dispose(); } scene.add(m); return M[t] = m; };

  // ---- декоративни дървета там, където не се стига: извън границата и по урвите
  const masa = [], decor = [], beyond = [], DC = 32, dgrid = new Map();
  { const R = rng(77), kinds = [0, 0, 0, 1, 0, 0, 3, 4, 0, 0];
    for (let z = -WORLD_D / 2 + 20; z < WORLD_D / 2 - 20; z += 9.5) for (let x = -WORLD_W / 2 + 20; x < WORLD_W / 2 - 20; x += 9.5) {
      const px = x + R() * 8.5, pz = z + R() * 8.5, u = R(), v = R(), s = R(); if (isSea(px, pz)) continue; const b = boundaryDist(px, pz); if (b < -520 || b > 0 && b < 4) continue;
      const f = forestAt(px, pz); if (b > 4 && f > 0.4 && (u > f * 0.62 || s < 0.7) && riverDist(px, pz) > 4 && roadDist(px, pz) > 4 && !poiAt(px, pz)) { const y = heightRaw(px, pz), t = y > 84 ? 4 : v < 0.7 ? kinds[regionIndexAt(px, pz)] : 1; masa.push({ id: -1, type: TREES[t], x: px + 3, y: y - 0.4, z: pz + 3, rot: s * TAU, scale: 0.72 + 0.42 * u }); } if (u > (b < 0 ? f * 0.27 + 0.01 : f * 0.62)) { if (b < -150 && u < f * 0.27 + 0.01 + 0.16 * clamp(noise2(px / 95, pz / 95) * 2.2 - 0.25, 0, 1) && riverDist(px, pz) > 3) { const y = heightRaw(px, pz), k = kinds[regionIndexAt(px, pz)]; if (y < 110) beyond.push({ id: -1, type: TREES[v < 0.5 ? k : v < 0.8 ? 2 : 1], x: px, y, z: pz, rot: s * TAU, scale: 0.6 + s * 0.6 }); } continue; } /* горички по отсрещния бряг: само плоски, само на високо */ const y = heightRaw(px, pz); if (y > 150) continue;
      if (b >= 0) { const dx = (heightRaw(px + 3, pz) - heightRaw(px - 3, pz)) / 6, dz = (heightRaw(px, pz + 3) - heightRaw(px, pz - 3)) / 6, g = dx * dx + dz * dz; if (g < 1.5 || g > 4 || riverDist(px, pz) < 2 || roadDist(px, pz) < 3 || poiAt(px, pz)) continue; } else if (riverDist(px, pz) < 2) continue;
      const r = regionIndexAt(px, pz), t = y > 84 ? 4 : v < 0.65 ? kinds[r] : v < 0.85 ? (r === 7 ? 3 : r === 6 ? 4 : 2) : 1, n = { id: -1, type: TREES[t], x: px, y, z: pz, rot: s * TAU, scale: 0.8 + s * 0.5 }; decor.push(n); const k = Math.floor(px / DC) * 4096 + Math.floor(pz / DC); let c = dgrid.get(k); if (!c) dgrid.set(k, c = []); c.push(n);
    } }
  // ---- само за окото: камъчета, клек, храсти и канари по стръмното (без колизия, затова малки или на непроходими места)
  const CL = 16, cl = new Map(), bank = (x, z) => { const r = riverDist(x, z); return (r > 1.5 && r < 15 && noise2(x / 31 + 7, z / 31) > -0.15 ? 0.17 * (1 - r / 15) : 0) + 0.11 * clamp(noise2(x / 53, z / 53 + 3) * 4 - 0.9, 0, 1); }; // върбалак край реките и храсталаци по поляните
  function clutter(i, j, far = false) { // far: само каквото се вижда отдалеч, без да минава през запомненото
    const key = i * 4096 + j; let o = far ? null : cl.get(key); if (o) return o; o = []; if (!far) { if (cl.size > 2400) cl.clear(); cl.set(key, o); } const rich = quality === 'high', R = rng((hash2(i, j, 21) * 4294967296) >>> 0), x0 = i * CL, z0 = j * CL;
    for (let n = 0; n < 9; n++) { const x = x0 + R() * CL, z = z0 + R() * CL, u = R(), v = R(), w = R(); if (far && v > 0.36) continue; if (isSea(x, z) || Math.abs(x) > WORLD_W / 2 - 8 || Math.abs(z) > WORLD_D / 2 - 8) continue; const y = skinAt(x, z), P = poiAt(x, z); if (y === null || P && P.kind !== 'landmark' && P.kind !== 'altar') continue; if (waterAt(x, z) > y - 0.05 || roadDist(x, z) < 0.4) continue;
      const dx = ((skinAt(x + 1.5, z) ?? y) - (skinAt(x - 1.5, z) ?? y)) / 3, dz = ((skinAt(x, z + 1.5) ?? y) - (skinAt(x, z - 1.5) ?? y)) / 3, g = Math.hypot(dx, dz), mt = clamp((y - 45) / 90, 0, 1), rg = regionIndexAt(x, z), nn = noise2(x / 23, z / 23) * 0.5 + 0.5; let type = null, s = 1;
      if (g > 1.0 && n < 5 && !P) { if (g < 2.2 && u < 0.24 + mt * 0.1) { type = 'x_crag'; s = 1 + w * w * 3.2; } }
      else if (g > 0.95) continue;
      else if (u < 0.05 + mt * 0.34 * nn + (riverDist(x, z) < 4 ? 0.3 : 0) + (roadDist(x, z) < 3 ? 0.12 : 0)) { type = 'x_pebble'; s = 0.5 + w * w * 1.3; }
      else if (P) continue;
      else if (y > 100 && y < 205 && nn > 0.5 && v < 0.3 && rg !== 0) { type = 'x_klek'; s = 0.7 + w * 0.7; }
      else if (y < 118 && v < 0.05 + forestAt(x, z) * (podkovaAt(x, z) ? 0.75 : 0.13) + (rich ? bank(x, z) : 0)) { type = 'x_shrub'; s = 0.6 + w * (rich ? 0.6 + w * 0.7 : 0.6); }
      if (type) o.push({ id: -1, type, x, y: y - (type === 'x_crag' ? s * 0.25 : type === 'x_pebble' ? 0.05 * s : 0.05 + s * g * 0.55), z, rot: v * TAU * 7 % TAU, scale: s }); }
    return o;
  }
  const clutterNear = (x, z, r, out) => { for (let i = Math.floor((x - r) / CL); i <= Math.floor((x + r) / CL); i++) for (let j = Math.floor((z - r) / CL); j <= Math.floor((z + r) / CL); j++) if (Math.hypot((i + 0.5) * CL - x, (j + 0.5) * CL - z) < r + 8) for (const n of clutter(i, j)) out.push(n); return out; };
  const decorNear = (x, z, r, out) => { for (let i = Math.floor((x - r) / DC); i <= Math.floor((x + r) / DC); i++) for (let j = Math.floor((z - r) / DC); j <= Math.floor((z + r) / DC); j++) { const c = dgrid.get(i * 4096 + j); if (c) for (const n of c) if ((n.x - x) ** 2 + (n.z - z) ** 2 < r * r) out.push(n); } return out; };

  // ---- импостори
  /** Същите размери, оттенък и завъртане като на близкия модел: преливането не сменя дървото. */
  const wide = (n, tree) => 0.86 + 0.34 * (tree ? hash2(n.x * 10 | 0, n.z * 10 | 0, 6) : 0.4), tall = (n, tree) => (tree ? 0.86 + 0.3 * hash2(n.x * 10 | 0, n.z * 10 | 0, 2) : 0.92 + 0.16 * hash2(n.x * 10 | 0, n.z * 10 | 0, 2));
  const putImp = (P, D, k, n, ty, tree) => { const h = tall(n, tree); P[k] = n.x; P[k + 1] = n.y; P[k + 2] = n.z; P[k + 3] = n.scale * h; D[k] = ty + wide(n, tree) / h / 2; D[k + 1] = hash2(n.x * 10 | 0, n.z * 10 | 0, 1); D[k + 2] = 1; D[k + 3] = n.rot; };
  const imp = createImpostors(renderer, treeTex), slot = new Map(), all = RESOURCE_NODES.filter((n) => n.type.startsWith('tree_')).concat(decor), solid = all.length; all.push(...beyond);
  const iP = new Float32Array(all.length * 4), iD = new Float32Array(all.length * 4); all.forEach((n, i) => { putImp(iP, iD, i * 4, n, TREES.indexOf(n.type), true); if (n.id >= 0) slot.set(n.id, i); });
  const ig = new THREE.InstancedBufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); ig.setIndex([0, 1, 2, 0, 2, 3]); ig.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 4)); const dAttr = new THREE.InstancedBufferAttribute(iD, 4); ig.setAttribute('iD', dAttr); const impCount = (q) => (q === 'high' ? all.length : solid); /* гората по скалите без колизия е последна в списъка */ ig.instanceCount = impCount(quality);
  const im = new THREE.ShaderMaterial({ vertexShader: IMP_V, fragmentShader: IMP_F, side: THREE.DoubleSide, uniforms: { ...U, map: { value: imp.map }, uNor: { value: imp.nor }, uNear: { value: new THREE.Vector4(0, 0, 0, 0) }, uSz: { value: imp.size }, uRows: imp.rows, uViews: imp.views, uUp: { value: 1 }, uNoise: { value: noiseTex } } }), iMesh = new THREE.Mesh(ig, im); iMesh.frustumCulled = false; iMesh.name = 'impostors'; scene.add(iMesh);

  // гората отвисоко: още дървета между истинските, за да е гъста маса. Само за летящия; при слизане се прибират в земята, преди да стигнеш до тях
  { const R = rng(78); for (let i = masa.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [masa[i], masa[j]] = [masa[j], masa[i]]; } }
  const gP = new Float32Array(masa.length * 4), gD = new Float32Array(masa.length * 4); masa.forEach((n, i) => putImp(gP, gD, i * 4, n, TREES.indexOf(n.type), true)); const masaN = masa.length, masaCount = (q) => Math.min(masaN, { low: 45000, medium: 80000, high: 200000 }[q]); masa.length = 0;
  const gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', ig.attributes.position); gg.setIndex(ig.index); gg.setAttribute('iP', new THREE.InstancedBufferAttribute(gP, 4)); gg.setAttribute('iD', new THREE.InstancedBufferAttribute(gD, 4)); gg.instanceCount = masaCount(quality);
  const gNear = { value: new THREE.Vector4() }, gUp = { value: 0 }, gMat = im.clone(); Object.assign(gMat.uniforms, im.uniforms, { uNear: gNear, uUp: gUp }); const gMesh = new THREE.Mesh(gg, gMat); gMesh.frustumCulled = false; gMesh.visible = false; gMesh.name = 'gora-otgore'; scene.add(gMesh);

  // храстите продължават и отвъд моделите: едно рисуване, списъкът се преправя на части, докато героят върви
  const BR = 640, BCAP = 7000, bP = new Float32Array(BCAP * 4), bD = new Float32Array(BCAP * 4), bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', ig.attributes.position); bg.setIndex(ig.index); bg.setAttribute('iP', new THREE.InstancedBufferAttribute(bP, 4)); bg.setAttribute('iD', new THREE.InstancedBufferAttribute(bD, 4)); bg.instanceCount = 0;
  const bNear = { value: new THREE.Vector4() }, bMat = im.clone(); Object.assign(bMat.uniforms, im.uniforms, { uNear: bNear }); const bMesh = new THREE.Mesh(bg, bMat); bMesh.frustumCulled = false; bMesh.name = 'far-bushes'; bMesh.visible = false; scene.add(bMesh);
  const berries = RESOURCE_NODES.filter((n) => n.type === 'bush_berry'); let bx = 1e9, bz = 1e9, bWork = null, tP = null, tD = null;
  function farBushes(x, z, all_) {
    if (quality !== 'high') { bMesh.visible = false; bWork = null; bx = 1e9; return; }
    if (!bWork && Math.hypot(x - bx, z - bz) > 70) { bx = x; bz = z; tP ??= new Float32Array(BCAP * 4); tD ??= new Float32Array(BCAP * 4); const r = Math.ceil(BR / CL), c = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j) * CL; if (d < BR && d > rad.small - 90) c.push([d, Math.floor(x / CL) + i, Math.floor(z / CL) + j]); } c.sort((a, b) => a[0] - b[0]); bWork = { c, k: 0, n: 0 }; }
    if (!bWork) return; const W = bWork, t0 = performance.now(), put = (n, ty) => { if (W.n < BCAP) putImp(tP, tD, W.n++ * 4, n, ty, false); };
    while (W.k < W.c.length) { const c = W.c[W.k++]; for (const n of clutter(c[1], c[2], true)) if (n.type === 'x_shrub') put(n, 6); else if (n.type === 'x_klek') put(n, 8); if (!(W.k & 7) && performance.now() - t0 > (all_ ? 400 : 0.7)) break; }
    if (W.k < W.c.length) return; for (const n of berries) if (Math.abs(n.x - bx) < BR && Math.abs(n.z - bz) < BR && !dead_.has(n.id)) put(n, 7);
    bP.set(tP); bD.set(tD); for (const a of ['iP', 'iD']) { const A = bg.attributes[a]; A.clearUpdateRanges(); A.addUpdateRange(0, W.n * 4); A.needsUpdate = true; } bg.instanceCount = W.n; bMesh.visible = W.n > 0; bWork = null;
  }
  const tw = (t) => t.startsWith('tree_');
  // ---- близки модели
  const dead_ = new Set(), shakes = new Map(), falls = new Map(), mat = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(); let cx = 1e9, cz = 1e9, dirty = true; const bins = {};
  const nY = new THREE.Vector3(), rp = new THREE.Vector3(), rq = new THREE.Quaternion();
  /** Камък по склон: накланя се по терена и потъва толкова, че да не виси откъм ниското. */
  function seat(n) {
    const e = 1.1 * n.scale + 0.4, dx = (heightAt(n.x + e, n.z) - heightAt(n.x - e, n.z)) / (2 * e), dz = (heightAt(n.x, n.z + e) - heightAt(n.x, n.z - e)) / (2 * e), g = Math.hypot(dx, dz), t = Math.min(1, g / 0.35);
    nY.set(-dx * t, 1, -dz * t).normalize(); const o = new THREE.Quaternion().setFromUnitVectors(Y, nY); const d = Math.min(0.62, Math.max(0, g - 0.25) * 0.55); let e_ = 0;
    const rim = G[n.type].userData.rim; if (rim) { rq.setFromAxisAngle(Y, n.rot).premultiply(o); let h = -9; for (const c of rim) { rp.set(...c).multiplyScalar(n.scale).applyQuaternion(rq); h = Math.max(h, n.y - (0.12 + nY.y * d) * n.scale + rp.y - heightAt(n.x + rp.x - nY.x * d * n.scale, n.z + rp.z - nY.z * d * n.scale)); } e_ = Math.min(0.45 * n.scale, Math.max(0, h + 0.1)); } // още надолу, ако някой край пак виси
    return { x: o.x, y: o.y, z: o.z, w: o.w, d, e: e_, nx: nY.x, ny: nY.y, nz: nY.z };
  }
  function refill(x, z) {
    for (const t in M) (bins[t] ??= []).length = 0; const R = rad.tree, r2 = rad.small ** 2, L = clutterNear(x, z, rad.clutter, decorNear(x, z, R, nodesNear(x, z, R)));
    for (const n of L) { const tree = n.type.startsWith('tree_'); if (n.id >= 0 && dead_.has(n.id)) { if (tree) { bins.stump.push(n); if (falls.has(n.id)) bins[n.type].push(n); else bins.logs.push(n); } continue; } if (!tree && n.type !== 'x_crag' && n.type !== 'fish_spot' && (n.x - x) ** 2 + (n.z - z) ** 2 > r2) continue; bins[n.type]?.push(n); }
    for (const t in bins) { let m = M[t]; const b = bins[t]; if (b.length > m.instanceMatrix.count) m = mk(t, Math.ceil(b.length * 1.4)); const inst = m.geometry.attributes.aInst;
      for (let i = 0; i < b.length; i++) { const n = b[i], f = t !== 'stump' && t !== 'logs' && falls.get(n.id), age = f ? U.uTime.value - f.t : 0, thin = f ? Math.max(0.04, 1 - Math.max(0, age - FALL_LIE) / 0.45) : 1; q.setFromAxisAngle(Y, n.rot); if (f) { ax.set(Math.cos(f.a), 0, -Math.sin(f.a)); q.premultiply(q2.setFromAxisAngle(ax, fallAngle(age, f.end))); } if (t === 'logs') q.setFromAxisAngle(Y, logYaw(n)); const st = isRock.has(t) ? n.seat ??= seat(n) : null; if (st) q.premultiply(q2.set(st.x, st.y, st.z, st.w));
        const sc = n.scale; p.set(n.x, n.y - (st ? 0.12 * sc : 0), n.z); if (t === 'logs') { const a = logYaw(n), x = n.x + Math.cos(a) * 1.35, z = n.z - Math.sin(a) * 1.35; p.set(x, heightAt(x, z) - 0.03, z); } if (st) { const d = st.d * sc; p.x -= st.nx * d; p.y -= st.ny * d + st.e; p.z -= st.nz * d; } { const w_ = sc * wide(n, tw(t)); s.set(w_, sc * tall(n, tw(t)), w_); if (t === 'logs') s.setScalar(0.85 + sc * 0.15); else if (f) { s.x *= thin; s.z *= thin; } } m.setMatrixAt(i, mat.compose(p, q, s)); inst.array[i * 3] = shakes.get(n.id) ?? -99; inst.array[i * 3 + 1] = hash2(n.x * 10 | 0, n.z * 10 | 0, 1); inst.array[i * 3 + 2] = tw(t) || t === 'stump' || t === 'logs' ? 1 : 0; }
      m.count = b.length; m.visible = b.length > 0; m.instanceMatrix.needsUpdate = true; inst.needsUpdate = true; }
    cx = x; cz = z; dirty = false;
  }

  // ---- трева
  /** 0 = ниска поляна, 1 = петно с висока трева (около една пета от поляните), с плавен преход. */
  const lush = (x, z) => { const t = clamp((noise2(x / 38 + 11.3, z / 38 - 4.7) * 0.8 + noise2(x / 12, z / 12 + 31) * 0.2 - 0.13) / 0.2, 0, 1); return t * t * (3 - 2 * t); };
  /** Два пръстена: гъстите стръкове около героя и отвъд тях (far) по-едри и редки туфи, за да не е далечната поляна гола. */
  function makeGrass(far) {
  const GT = far ? 24 : 12; let grass = null, mat = null; const tiles = new Map(), free = []; let per = 0, R0 = 0; // GT: м на плочка, R0: докъде стига
  const cellId = Object.fromEntries(Object.keys(LEAF).map((k) => [k, LEAF[k]]));
  function mkGrass() {
    if (grass) { scene.remove(grass); grass.geometry.dispose(); grass = null; } tiles.clear(); free.length = 0; if (!far) U.uGrassR.value.z = 0; per = PER[quality][far ? 1 : 0]; R0 = far ? rad.meadow : rad.grass; mat = far ? farMat : grassMat; if (!per) return;
    const n = Math.ceil(Math.PI * (R0 + GT * 1.3) ** 2 / (GT * GT)) + 8, cap = n * per, g = new THREE.InstancedBufferGeometry(), P = [], N = [], T = [], I = [], B = [];
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + 0.3, c = Math.cos(a) * 0.7, s_ = Math.sin(a) * 0.7, b = P.length / 3; P.push(-c, -0.14, -s_, c, -0.14, s_, c * 1.1, 0.95, s_ * 1.1, -c * 1.1, 0.95, -s_ * 1.1); T.push(0, 0, 1, 0, 1, 1, 0, 1); N.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); I.push(b, b + 1, b + 2, b, b + 2, b + 3); for (let q = 0; q < 4; q++) B.push(0, 0, 0, 0); }
    { const R = rng(681), m = far ? 7 : quality === 'high' ? 15 : 10, wide = far ? 1.7 : 1; for (let i = 0; i < m; i++) { const a = i * 2.39996, r = 0.62 * Math.sqrt((i + 0.5) / m), x = (Math.cos(a) * r + (R() - 0.5) * 0.16) * wide, z = (Math.sin(a) * r + (R() - 0.5) * 0.16) * wide, t = [R() * TAU, 0.56 + R() * 0.5, 0.35 + R() * 0.55, 1 + i / m], b = P.length / 3; for (const [s, h] of [[-1, 0], [1, 0], [-1, 0.5], [1, 0.5], [0, 1]]) { P.push(x, h, z); N.push(0, 1, 0); T.push(s, h); B.push(...t); } I.push(b, b + 1, b + 3, b, b + 3, b + 2, b + 2, b + 3, b + 4); } } // туфа трева: истински извити стръкове; картите отгоре са за цветя, жито и папрат
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I);
    for (const a of ['iPos', 'iCol', 'iCell']) { const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(a, b); } g.instanceCount = cap; for (let i = n - 1; i >= 0; i--) free.push(i);
    grass = new THREE.Mesh(g, mat); grass.frustumCulled = false; grass.receiveShadow = true; grass.name = 'grass'; grass.userData.far = far; scene.add(grass); mat.userData.rad ??= { value: new THREE.Vector4() }; mat.userData.rad.value.set(R0 * (far ? 0.72 : 0.55), R0, far ? rad.grass * 0.55 : -2, far ? rad.grass * 0.95 : -1); if (!far) U.uGrassR.value.set(R0 * 0.45, R0 * 0.95, 1, 0);
  }
  const tc = [0, 0, 0];
  function fillTile(ti, tj, sl) {
    const A = grass.geometry.attributes, P = A.iPos.array, C = A.iCol.array, D = A.iCell.array, b = sl * per, x0 = ti * GT, z0 = tj * GT, R = rng((hash2(ti, tj, 4) * 4294967296) >>> 0), s0 = R(), s1 = R(), near_ = nodesNear(x0 + GT / 2, z0 + GT / 2, GT * 0.72 + 7), low = near_.filter((q) => LOW[q.type]), crowns = decorNear(x0 + GT / 2, z0 + GT / 2, GT * 0.72 + 7, near_.filter((q) => CROWN[q.type])); let n = 0; // равномерно разпръскване: без струпвания и голи дупки
    for (let i = 0; i < per; i++) {
      const x = x0 + (s0 + i * 0.7548777 + R() * 0.02) % 1 * GT, z = z0 + (s1 + i * 0.5698403 + R() * 0.02) % 1 * GT, u = R(), v = R(), w = R(); if (!inBounds(x, z)) continue; const y = skinAt(x, z); if (y === null || y < 0.5 || y > 196 + u * 22 || waterAt(x, z) > y - 0.1) continue;
      if (innAt(x, z, -0.35)) continue; const g = groundAt(x, z, y); if (g.city && colliderAt(x, z, 0.25)) continue; if (g.dirt > 0.3 + u * 0.3 || g.sand > 0.35 + u * 0.4) continue;
      const e = 1.1, dx = (skinAt(x + e, z) ?? y) - y, dz = (skinAt(x, z + e) ?? y) - y; if (dx * dx + dz * dz > 0.85) continue; if (y > 150) { const ny = 1 / Math.sqrt(1 + (dx * dx + dz * dz) / 1.21); if (y + (ny - 0.8) * 46 + dz / 1.1 * ny * 46 > 172 + u * 20) continue; } // върху снега няма трева
      let kind, lo = 0.8, hi = 1.1, tall = 1, edge = 1; const r = regionIndexAt(x, z);
      if (g.f === 2) continue; if (g.f && (g.f !== 4 || u < 0.6)) { kind = FIELD[g.f]; if (g.f === 3 || g.f === 5) { if (Math.abs(((x * 0.39 + z * 0.92) / 1.5) % 1) > 0.45) continue; lo = 0.7; hi = 0.95; } }
      else { const patch = noise2(x / 13, z / 13); if (patch < -0.55 + v * 0.2) continue; tall = lush(x, z); edge = 0.62 + 0.38 * clamp((patch + 0.4) / 0.3, 0, 1) * clamp(1 - g.dirt / 0.45, 0, 1); /* към голото и към пътя се снишава, без стена от стръкове */ const F = FLOW[r]; let t = 0; for (const f of F) t += f[1] * (f[0] === 'grass' || f[0] === 'tall' ? 1 : Math.max(0, noise2(x / 17 + f[1] * 91, z / 17)) * 2.4); let k = v * t; for (const f of F) { k -= f[1] * (f[0] === 'grass' || f[0] === 'tall' ? 1 : Math.max(0, noise2(x / 17 + f[1] * 91, z / 17)) * 2.4); kind = f[0]; lo = f[2]; hi = f[3]; if (k <= 0) break; } if (g.forest > 0.5 && kind !== 'fern' && u < g.forest * 0.55) continue; }
      if (kind === 'tall' && tall < 0.5) { kind = 'grass'; lo = 0.5; hi = 0.85; }
      const short = kind === 'grass' || kind === 'tall' ? (0.66 + 0.44 * tall) * edge : 1;
      let sh = 0; // засенчване 0..1, с накъсан край
      if (crowns.length) { let open = 1; const rag = noise2(x / 1.9, z / 1.9) * 0.16; for (const q of crowns) { const cr = CROWN[q.type] * q.scale, d = Math.hypot(x - q.x, z - q.z); if (d > cr * 1.3) continue; const t = clamp((1.12 + rag - d / cr) / 0.55, 0, 1); open *= 1 - t * t * (3 - 2 * t); if (d < 0.6 * q.scale + 0.2) open = 0; } sh = 1 - open; }
      if (sh > 0.05) { const h1 = hash2(i + ti * 131, tj * 977 + 13, 9), h2_ = hash2(i + tj * 197, ti * 613 + 7, 11); if (h1 < sh * 0.3) continue; if (kind !== 'grass' && kind !== 'fern' && h2_ < sh * 1.2) { kind = 'grass'; lo = 0.42; hi = 0.7; } }
      const c = cellId[kind], tint = kind === 'grass' || kind === 'tall', k = (b + n) * 4; P[k] = x; P[k + 1] = y; P[k + 2] = z; P[k + 3] = (g.city ? 0.5 : 1) * (lo + (hi - lo) * w) * (y > 112 ? 0.8 : 1) * (0.58 + 0.42 * (noise2(x / 9, z / 9) * 0.5 + 0.5)) * short * (1 - sh * (kind === 'fern' ? 0.25 : 0.38));
      const cv = noise2(x / 2.7 + 5, z / 2.7), j = 0.94 + u * 0.12 + cv * 0.09; tc[0] = g.c[0] ** 2; tc[1] = g.c[1] ** 2; tc[2] = g.c[2] ** 2; macro(tc, x, z); C[k] = Math.sqrt(tc[0]) * j * (1 + cv * 0.06); C[k + 1] = Math.sqrt(tc[1]) * j; C[k + 2] = Math.sqrt(tc[2]) * j * (1 - cv * 0.05); /* цветът на земята отдолу, с разлика от туфа до туфа */ const sl = Math.sqrt(dx * dx + dz * dz) / e; if (y > 120 && sl > 0.42 && u > 0.3) continue; const al = tint ? clamp((y - 60) / 45, 0, 1) * clamp(1.25 - 1.7 * sl, 0.1, 1) : 0; /* по стръмното туфите са тесни: широките биха висели */ C[k + 3] = tint ? Math.min(0.48, Math.max(0.1 + 0.38 * al, (1.55 / Math.min(1, 0.72 + 0.28 * short) - 1) / 5.2)) : 1; /* ниските снопове остават широки, за да не се вижда пръст */ if (al) { P[k + 3] *= 1 - 0.34 * al; for (let q = 0; q < 3; q++) C[k + q] *= 1 + al * 0.18; } /* високо: нисък широк чим с цвета на земята */ if (tint) { D[k] = dx / e; D[k + 1] = dz / e; } /* стръковете стъпват по наклона */ else { D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; D[k + 3] = c[3]; } n++;
    }
    if (low.length) for (let k = b * 4; k < (b + n) * 4; k += 4) for (const q of low) { const r = LOW[q.type] * q.scale, d2 = (P[k] - q.x) ** 2 + (P[k + 2] - q.z) ** 2; if (d2 < (r + 1.1) ** 2) { const t = Math.max(0, Math.sqrt(d2) - r) / 1.1; P[k + 3] *= 0.26 + 0.74 * t * t * (3 - 2 * t); } } // край предмета за събиране тревата е отъпкана
    for (let k = (b + n) * 4; k < (b + per) * 4; k += 4) P[k + 3] = 0;
    for (const a of ['iPos', 'iCol', 'iCell']) { A[a].addUpdateRange(b * 4, per * 4); A[a].needsUpdate = true; }
  }
  const want = [];
  function updGrass(x, z, all_) {
    if (!grass) return; for (const a of ['iPos', 'iCol', 'iCell']) if (!grass.geometry.attributes[a].needsUpdate) grass.geometry.attributes[a].clearUpdateRanges?.();
    const ci = Math.floor(x / GT), cj = Math.floor(z / GT), n = Math.ceil(R0 / GT) + 1, lim = R0 + GT * 0.72;
    const hole = far ? rad.grass * 0.5 - GT * 0.72 : -1;
    for (const [k, t] of tiles) if (Math.hypot((t.i + 0.5) * GT - x, (t.j + 0.5) * GT - z) > lim + GT * 0.35) { free.push(t.s); tiles.delete(k); const P = grass.geometry.attributes.iPos; for (let i = 0; i < per; i++) P.array[(t.s * per + i) * 4 + 3] = 0; P.addUpdateRange(t.s * per * 4, per * 4); P.needsUpdate = true; }
    want.length = 0; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot((ci + i + 0.5) * GT - x, (cj + j + 0.5) * GT - z); if (d < lim && d > hole && !tiles.has((ci + i) * 65536 + cj + j)) want.push([d, ci + i, cj + j]); }
    if (!want.length) return; want.sort((a, b) => a[0] - b[0]); const t0 = performance.now(); for (const [, i, j] of want) { if (!free.length) break; const sl = free.pop(); tiles.set(i * 65536 + j, { i, j, s: sl }); fillTile(i, j, sl); if (!all_ && performance.now() - t0 > (far ? 1.2 : 2.5)) break; }
  }
  return { mk: mkGrass, upd: updGrass };
  }
  const PER = { low: [0, 0], medium: [180, 0], high: [320, 420] }, lawn = makeGrass(false), meadow = makeGrass(true), mkAll = () => { lawn.mk(); meadow.mk(); };

  const sph = new THREE.Sphere(), hit = new THREE.Vector3();
  /** Ново качество: материали от world.js, модели и импостори според нивото. */
  let view = 1;
  /** Далечината: тревата расте с целия множител, моделите с част от него, защото отвъд тях има плоски дървета. */
  function reach(qq) {
    Object.assign(rad, { low: { tree: 46, small: 40, grass: 0, clutter: 34 }, medium: { tree: 72, small: 60, grass: 36, clutter: 62 }, high: { tree: 78, small: 80, grass: 42, clutter: 92 } }[qq]); const m = 1 + (view - 1) * 0.6; rad.tree *= m; rad.small *= m; rad.clutter *= m; rad.grass *= view; rad.meadow = rad.grass * 3.1;
  }
  function setQuality(qq, mats) {
    reach(qq);
    ({ rock: rockMat, leaf: leafMat, grass: grassMat, meadow: farMat } = mats); quality = qq; treeMat = treeMats[qq] ??= leafMaterial(treeTex, qq, { TREE: 1 }); treeMat.userData.fade = uFade; gg.instanceCount = masaCount(qq); for (const m of [im, bMat, gMat]) { m.alphaToCoverage = qq !== 'low'; m.defines = qq === 'low' ? { LOWQ: 1 } : {}; m.needsUpdate = true; } cl.clear(); ig.instanceCount = impCount(qq); for (const t in M) M[t].geometry.dispose(); GB.fine = qq !== 'low'; G = makeGeos(qq); for (const t in G) mk(t, t.startsWith('tree') ? 96 : 32); if (texOk) bake();
    mkAll(); dirty = true;
  }
  const bake = () => { // атласът за дърветата се сглобява от картинката с листа, после дърветата се снимат за далечината
    const im_ = atlas.image; if (!im_ || im_.width < 64) return; texOk = true; const S = quality === 'high' ? 2048 : 1024;
    if (treeTex.userData.src !== im_ || treeTex.image.width !== S) { treeTex.dispose(); treeTex.image = { data: paintTrees(im_, S), width: S, height: S }; treeTex.userData.src = im_; } treeTex.anisotropy = atlas.anisotropy; treeTex.needsUpdate = true;
    imp.bake([...TREES, ...(quality === 'high' ? BUSH : [])].map((t) => { G[t].computeBoundingBox(); return G[t]; }), TILE[quality], VIEWS_N[quality], TREES.length); };
  return {
    setQuality, bake, setView(v) { if (v === view) return; view = v; reach(quality); mkAll(); dirty = true; },
    update(cam, focus, first) {
      { const h = cam.y - heightAt(cam.x, cam.z), k = clamp((h - 34) / 40, 0, 1); gUp.value = k * k * (3 - 2 * k); gMesh.visible = k > 0; if (k) gNear.value.set(cam.x, 0, cam.z, 190 * (1 - clamp((h - 55) / 60, 0, 1))); }
      const t = U.uTime.value; for (const [id, f] of falls) { dirty = true; if (t - f.t > FALL_LIE + 0.45 || t < f.t) falls.delete(id); } for (const [id, h] of shakes) if (t - h > 2) shakes.delete(id);
      const mv = Math.hypot(focus.x - cx, focus.z - cz); if (mv > 5 * Math.max(1, view) || dirty) refill(focus.x, focus.z); { const lo = quality === 'low', st = lo ? -4 : 5 * Math.max(1, view) + 1, a = rad.tree - st, b = Math.min(rad.small, rad.clutter) - st, X = lo ? cx : focus.x, Z = lo ? cz : focus.z; im.uniforms.uNear.value.set(X, 0, Z, lo ? rad.tree + 10 : a); bNear.value.set(X, 0, Z, b); uFade.value.set(X, Z, b, a); } /* на ниско няма преливане: рязка смяна на самата граница */ lawn.upd(focus.x, focus.z, first || mv > 60); meadow.upd(focus.x, focus.z, first || mv > 200); farBushes(focus.x, focus.z, first || mv > 200);
    },
    setAlive(id, alive) { const n = RESOURCE_NODES[id]; if (!n) return; if (alive) { dead_.delete(id); falls.delete(id); } else if (!dead_.has(id)) { dead_.add(id); if (n.type.startsWith('tree_') && Math.hypot(n.x - cx, n.z - cz) < rad.tree) { const a = Math.atan2(n.x - U.uFocus.value.x, n.z - U.uFocus.value.z) + 0.3, L = 7 * n.scale; falls.set(id, { t: U.uTime.value, a, end: Math.PI / 2 - Math.max(-0.5, Math.min(0.6, Math.atan2(heightAt(n.x + Math.sin(a) * L, n.z + Math.cos(a) * L) - n.y + 0.25, L))) }); } } const i = slot.get(id); if (i !== undefined) { iD[i * 4 + 2] = alive ? 1 : 0; dAttr.needsUpdate = true; } dirty = true; },
    /** Накъде пада дървото и колко е високо: за листата и прахта. */
    fallOf(id) { const f = falls.get(id), n = RESOURCE_NODES[id]; return f && { x: n.x, y: n.y, z: n.z, a: f.a, up: Math.PI / 2 - f.end, h: (HEIGHTS[n.type] || 9) * n.scale, needles: n.type === 'tree_pine' || n.type === 'tree_spruce', bare: n.type === 'tree_dead' }; },
    hit(id) { shakes.set(id, U.uTime.value); dirty = true; },
    pick(ray, max) { // груба сфера/капсула около всеки възел
      const o = ray.ray.origin, d = ray.ray.direction; let best = null, bd = max; for (const n of nodesNear(o.x + d.x * max * 0.5, o.z + d.z * max * 0.5, max * 0.6 + 2)) { if (dead_.has(n.id)) continue; const T = NODE_TYPES[n.type], tree = n.type.startsWith('tree_'), h = tree ? 5 * n.scale : T.radius ? 1.6 * n.scale : 0.8; for (let y = 0.4; y <= h; y += 1.1) { sph.center.set(n.x, n.y + y, n.z); sph.radius = tree ? 0.75 : Math.max(0.6, T.radius * n.scale * 1.05); if (ray.ray.intersectSphere(sph, hit)) { const q_ = hit.distanceTo(o); if (q_ < bd) { bd = q_; best = n; } break; } } } return best;
    },
    stats: () => ({ impostors: all.length, decor: decor.length, beyond: beyond.length, bushes: bg.instanceCount, tris: Object.fromEntries(TREES.map((t) => [t, G[t].index.count / 3])) }),
  };
}
