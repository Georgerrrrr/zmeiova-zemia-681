// Змейските ребра отблизо: костите над лимана, прешлените по косата, гнездото и нощната светлина, която тича по гръбнака към Каменната глава.
// Местата и размерите идват от shared/rebra.js. Един общ модел и един материал с градовете, за да е евтино и на „ниско“.
import * as THREE from 'three';
import { heightAt } from '../../shared/world.js';
import { REBRA, RIBS, FALLEN, GNEZDO, ribAt, spineZ } from '../../shared/rebra.js';
import { POIS } from '../../shared/geo.js';
import { noise2, rng } from '../../shared/noise.js';
import { GB } from './world-geo.js';
import { U } from './world-atmo.js';
import { tagVariants } from './hd-mats.js';
import { isHigh, baseQuality } from '../core/quality.js';

const IVORY = '#fff3d6', OLD = '#e6d3a8', X = REBRA.x, Z = REBRA.z;
/** Кост по точки [x, y, z, r]: сплесната тръба с напречник n. flat = колко е плоска настрани (по оста a). */
function bone(g, pts, n, flat = 0.72) {
  const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0), N = new THREE.Vector3(), rows = []; let len = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); A.copy(side).addScaledVector(T, -side.dot(T)).normalize(); B.crossVectors(T, A); if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
    const row = []; for (let k = 0; k <= n; k++) { const w = k / n * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), r = p[3] * (1 + noise2(p[0] + i * 0.7, k % n * 1.7) * 0.1); N.copy(A).multiplyScalar(c * flat).addScaledVector(B, s).normalize(); row.push(g.vert(p[0] + (A.x * c + B.x * s * flat) * r, p[1] + (A.y * c + B.y * s * flat) * r, p[2] + (A.z * c + B.z * s * flat) * r, N.x, N.y, N.z, k / n * 2, len * 0.3, p[4] ?? 1)); } rows.push(row);
  });
  for (let i = 1; i < rows.length; i++) for (let k = 0; k < n; k++) { const a = rows[i - 1][k], b = rows[i - 1][k + 1], c = rows[i][k + 1], d = rows[i][k]; g.i.push(a, b, c, a, c, d); }
}
function geo(low) {
  const g = new GB(), R = rng(6810), n = low ? 6 : 10, m = low ? 9 : 18;
  for (const b of RIBS) {
    const y0 = heightAt(b.x, b.z0) - 0.7; g.mat('marble', b.i % 3 ? IVORY : OLD, 0.05, 0.4);
    const pts = []; for (let i = 0; i <= m; i++) { const t = i / m * b.cut, [x, y, z] = ribAt(b, t); pts.push([x - X, y0 + y * (1 + 0.7 / b.h), z - Z, b.r * (i ? 1 : 1.7) * (1 - t * 0.68) * (i === 1 ? 1.2 : 1), 0.62 + 0.38 * Math.min(1, y / 2.5)]); }
    if (b.cut === 1) pts.push([pts[m][0], pts[m][1] - 0.08, pts[m][2] - b.s * 0.35, 0.02]); bone(g, pts, n);
    if (b.cut < 1) { const e = pts[m]; g.mat('marble', '#8f8466', 0, 0.6).cyl(b.r * 0.55, b.r * 0.28, 0.35, n, e[0], e[1] - 0.12, e[2], { flat: true }); } // счупеното
  }
  // прешлените: ниски, за да се върви по тях; настрани излизат израстъци
  const x0 = POIS.ongal.x;
  for (let u = 153; u < 256; u += 5.5) {
    const x = x0 + u, z = spineZ(x), y = heightAt(x, z), k = 0.7 + 0.5 * Math.sin((u - 150) / 108 * Math.PI), yaw = Math.atan2(spineZ(x + 1) - z, 1); g.push(x - X, y, z - Z, -yaw, 0, (R() - 0.5) * 0.08); g.mat('marble', R() < 0.4 ? OLD : IVORY, 0, 0.5);
    g.push(0, -0.62, 0, 0, 0, 0, 1.5 * k, 0.8, 1.55 * k).lathe([[1, 0], [1.06, 0.5], [0.92, 0.82], [0.62, 0.95], [0.001, 0.98]], low ? 8 : 14).pop();
    for (const s of [-1, 1]) bone(g, [[0, 0, s * 1.1 * k, 0.42 * k], [0.15, 0.06, s * 1.9 * k, 0.3 * k], [0.4, -0.1, s * 2.7 * k, 0.24 * k], [0.5, -0.5, s * 3.1 * k, 0.12 * k]], low ? 5 : 7); g.pop();
  }
  { // падналото ребро: горната му страна е там, където се стъпва
    const F = FALLEN, dx = F.x1 - F.x, dz = F.z1 - F.z, pts = []; g.mat('marble', IVORY, 0.05, 0.4); for (let i = -2; i <= m + 1; i++) { const t = i / m, r = F.w * 0.56 * (1 - Math.max(0, t) * 0.12); pts.push([F.x + dx * t - X, F.y0 + (F.y1 - F.y0) * t - r * 0.9, F.z + dz * t - Z, r]); } bone(g, pts, n, 0.95);
    g.mat('marble', OLD, 0, 0.4); const e = [F.x1 - X, F.y1, F.z1 - Z]; for (const s of [-1, 1]) bone(g, [[e[0] + s * 2.6, -3, e[2] - 2.6, 0.75], [e[0] + s * 1.4, 1, e[2] - 1.7, 0.55], [e[0] + s * 0.4, F.y1 - 0.7, e[2] - 0.9, 0.42]], n); // стои на две кости от дъното
    const G = GNEZDO, x = G.x - X, z = G.z - Z; for (let i = 0, c = low ? 40 : 110; i < c; i++) { const a = R() * 6.283, r = G.r * (0.82 + R() * 0.3), l = 1.1 + R() * 1.3; g.mat('logs', R() < 0.5 ? '#6e5236' : '#8c7048', 0, 0.8); g.push(x + Math.sin(a) * r, G.y - 0.55 + R() * 0.75, z + Math.cos(a) * r, a + Math.PI / 2 + (R() - 0.5) * 0.7, (R() - 0.5) * 0.3, Math.PI / 2).cyl(0.05, 0.03, l, 4, 0, -l / 2, 0, { cap: false }).pop(); }
    g.mat('logs', '#8a744c', 0, 0.5).lathe([[0.4, -0.75], [G.r * 0.8, -0.5], [G.r, -0.12], [0.001, -0.02]], low ? 9 : 16, x, G.y, z); g.mat('plaster', '#e4dcc4', 0, 0.6); for (const [a, b] of [[0.5, -0.5], [0.9, -0.1]]) g.push(x + a, G.y + 0.12, z + b, R(), 0.5).lathe([[0.001, -0.22], [0.15, -0.12], [0.18, 0.02], [0.1, 0.18], [0.001, 0.25]], 8).pop();
    g.mat('marble', '#b08a3c', 0.05, 1).cyl(0.16, 0.16, 0.04, 8, x - 0.6, G.y + 0.02, z - 0.3); // катарамата
  }
  return g.build();
}
/** Нощем прешлените светват един след друг към Главата. */
function trail() {
  const p = [], q = [], ix = []; for (let u = 153; u < 256; u += 5.5) { const x = POIS.ongal.x + u, z = spineZ(x), y = heightAt(x, z) + 0.36, b = p.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x + i * 2.4, Math.max(y, 0.12), z - j * 2.4); q.push(i, j, (u - 153) / 103); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(ix);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'attribute vec3 aQ; varying vec3 vQ; void main(){ vQ = aQ; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_Position.z -= 0.0006 * gl_Position.w; }',
    fragmentShader: `precision highp float; varying vec3 vQ; uniform float uTime, uNight; void main(){ float r = length(vQ.xy), w = fract(uTime * 0.11 - vQ.z * 0.8), k = 0.1 + 0.6 * exp(-w * 5.0) * smoothstep(0.0, 0.04, w); float a = exp(-r * r * 4.5) * smoothstep(1.0, 0.7, r) * k * uNight; if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.16, 0.78, 0.68) * a * 0.75, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
}
export function createRebra({ scene }) {
  let q = 'medium', mat = null, on = null;
  const drop = () => { if (!on) return; scene.remove(on.group); on.bones.geometry.dispose(); on.glow.geometry.dispose(); on.glow.material.dispose(); on = null; };
  function build() {
    const group = new THREE.Group(), bones = new THREE.Mesh(geo(baseQuality(q) === 'low'), mat), glow = trail(); group.name = 'rebra'; bones.position.set(X, 0, Z); bones.castShadow = bones.receiveShadow = true; tagVariants(bones.geometry, isHigh(q)); glow.renderOrder = 6;
    for (const o of [bones, glow]) { o.updateMatrix(); o.matrixAutoUpdate = false; } group.add(bones, glow); scene.add(group); return { group, bones, glow };
  }
  return {
    setQuality(nq, m) { const re = on && baseQuality(nq) !== baseQuality(q); q = nq; mat = m; if (re) drop(); if (on) { on.bones.material = m; tagVariants(on.bones.geometry, isHigh(q)); } },
    update(foc) { const d = Math.hypot(foc.x - X, foc.z - Z); if (!on && d < 700) on = build(); if (!on) return; on.group.visible = d < 820; on.glow.visible = d < 420 && U.uNight.value > 0.02; },
  };
}
