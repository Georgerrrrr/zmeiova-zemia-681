// Пътят на яйцето (docs/ПЪТЯТ-НА-ЯЙЦЕТО.md): горещите люспи, ударите на Ребрата с мъглата по косата и двете стари огнища.
// Местата и ритъмът са от shared/nachalo.js, стъпката е me.put от сървъра (CONTRACT §30): вижда ги само този играч. Твърди неща няма.
import * as THREE from 'three';
import { heightAt } from '../../shared/world.js';
import { LYUSPI, SARTSE, OGNISHTA, TOPLO, sartse } from '../../shared/nachalo.js';
import { spineZ } from '../../shared/rebra.js';
import { rng, noise2 } from '../../shared/noise.js';
import { GB } from './world-geo.js';
import { U } from './world-atmo.js';
import { tagVariants } from './hd-mats.js';
import { isHigh, baseQuality } from '../core/quality.js';
import { UDAR, X0, GAP } from './world-udar.js';
import { state } from '../core/state.js';
import { BLEND, HALO, POOL, LIGHT, glowMesh, poolMesh } from './world-nachalo.js';

const TAU = Math.PI * 2;

/** Люспа: голяма, извита, забита в земята; ръбът ѝ още е нажежен. */
function plate(g, s, hot, n) {
  const rows = []; for (let j = 0; j <= n; j++) { const v = j / n, w = 0.36 * Math.sin(Math.min(1, v * 1.25 + 0.12) * Math.PI * 0.5) * Math.sqrt(Math.max(0, 1 - (Math.max(0, v - 0.45) / 0.56) ** 2.4)), row = []; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, e = Math.max(Math.abs(u) ** 3, v ** 6), ridge = 0.05 * Math.exp(-u * u * 26); g.mat('marble', e > 0.55 ? '#ff7a2c' : e > 0.25 ? '#a5301a' : '#5d1713', Math.min(1, e * 1.1 * hot), 1.4); row.push(g.vert(u * w * s, v * 0.95 * s, (0.2 * v * v - 0.12 * u * u * w / 0.36 + ridge) * s, u * 0.5, -0.2, 0.85, u + 0.5, v)); } rows.push(row); }
  for (let j = 1; j <= n; j++) for (let i = 0; i < n; i++) { const a = rows[j - 1][i], b = rows[j - 1][i + 1], c = rows[j][i + 1], d = rows[j][i]; g.i.push(a, b, c, a, c, d, a, c, b, a, d, c); }
}
function lyuspaGeo(P, k, low) {
  const g = new GB(), R = rng(6820 + k), y0 = heightAt(P.x, P.z), H = (x, z) => heightAt(P.x + x, P.z + z) - y0; g.push(0, -0.12, 0, 0.6 + k * 1.9, 0.42, 0.16); plate(g, 1.15, 1, low ? 6 : 12); g.pop();
  for (let i = 0; i < 4; i++) { const a = R() * TAU, r = 0.7 + R() * 0.7, x = Math.sin(a) * r, z = Math.cos(a) * r; g.push(x, H(x, z) + 0.03, z, R() * 6, 1.35 + R() * 0.2, 0); plate(g, 0.28 + R() * 0.16, 0.7, low ? 3 : 5); g.pop(); }
  for (let i = 0; i < (low ? 12 : 30); i++) { const a = R() * TAU, r = 0.25 + R() * 1.0, x = Math.sin(a) * r, z = Math.cos(a) * r, h = R() < 0.6, s = 0.025 + R() * 0.035; g.mat('rockface', h ? '#ff7a30' : '#241d1a', h ? 0.9 : 0, 1).rock(s * 1.3, s, s, R, { x, z, y: H(x, z) + 0.03, det: 0 }); }
  for (let i = 0; i < (low ? 26 : 80); i++) { // опърлени стръкове, навън от люспата; върховете на най-близките тлеят
    const a = R() * TAU, r = 0.75 + R() * 1.6, x = Math.sin(a) * r, z = Math.cos(a) * r, y = H(x, z), h = 0.12 + R() * 0.3, l = 0.1 + R() * 0.24, w = 0.014, ox = Math.sin(a) * l, oz = Math.cos(a) * l, c = Math.cos(a) * w, s = -Math.sin(a) * w; g.mat('dirt', r > 1.7 ? '#6a5a34' : '#1d1613', 0, 1); const A = [x - c, y, z - s], B = [x + c, y, z + s], M = [x + ox * 0.4, y + h * 0.7, z + oz * 0.4], T = [x + ox, y + h, z + oz]; g.tri(A, B, M).tri(B, A, M); if (r < 1.3) g.mat('rockface', '#ff8a3a', 0.8, 1); g.tri([M[0] - c, M[1], M[2] - s], [M[0] + c, M[1], M[2] + s], T).tri([M[0] + c, M[1], M[2] + s], [M[0] - c, M[1], M[2] - s], T); }
  return g.build();
}
/** Старо огнище: полузарити камъни, изстинала пепел и овъглени цепеници. lit добавя жаравата. */
function ognishteGeo(P, k, low, lit) {
  const g = new GB(), R = rng(6830 + k), y0 = heightAt(P.x, P.z), H = (x, z) => heightAt(P.x + x, P.z + z) - y0;
  for (let i = 0; i < 11; i++) { if (i === 4 && !k || i === 7) continue; const a = (i + R() * 0.5) / 11 * TAU, r = 0.92 + R() * 0.16, s = 0.17 + R() * 0.12, x = Math.sin(a) * r, z = Math.cos(a) * r; g.mat('rockface', R() < 0.5 ? '#7f776f' : '#988f86', 0, 0.6).rock(s * 1.25, s * 0.8, s, R, { x, z, y: H(x, z) + 0.03, det: low ? 0 : 1 }); }
  { const n = low ? 10 : 18, rows = [0, 0.35, 0.65, 0.9].map((r, j) => { const row = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, e = noise2(x * 5 + k * 9, z * 5), hot = lit && j < 3 ? Math.max(0, e + 0.25) : 0; g.mat('marble', hot > 0.3 ? '#ff7428' : j < 2 ? '#a2a2a6' : '#4e4a48', Math.min(0.9, hot), 1); row.push(g.vert(x, H(x, z) + [0.1, 0.09, 0.06, 0.015][j] + e * 0.015, z, 0, 1, 0, x, z)); } return row; }); for (let j = 1; j < 4; j++) for (let i = 0; i < n; i++) g.i.push(rows[j - 1][i], rows[j][i], rows[j][i + 1], rows[j - 1][i], rows[j][i + 1], rows[j - 1][i + 1]); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R() * 0.6, x = Math.sin(a) * 0.72, z = Math.cos(a) * 0.72; g.mat('bark', '#2a2321', 0, 0.6).beam([x, H(x, z) + 0.08, z], [-x * 0.15, 0.3 + R() * 0.1, -z * 0.15], 0.075, 0.05, low ? 5 : 7); if (lit) g.mat('rockface', '#ff7428', 0.95, 1).rock(0.07, 0.06, 0.07, R, { x: -x * 0.12, z: -z * 0.12, y: 0.28, det: 0 }); }
  return g.build();
}
/** Изгорената земя под нещо горещо: тъмно петно по терена с тлеещ ръб. */
function burn(P, s, noiseTex) {
  const N = 12, p = [], q = [], ix = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = j / N * 2 - 1; p.push(P.x + u * s, heightAt(P.x + u * s, P.z + v * s) + 0.03, P.z + v * s); q.push(u, v); if (i < N && j < N) { const a = j * (N + 1) + i, d = a + N + 1; ix.push(a, d, d + 1, a, d + 1, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, uNoise: { value: noiseTex } }, vertexShader: 'attribute vec2 aQ; varying vec2 vQ; void main(){ vQ = aQ; vec4 e = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * e; e.xyz *= 1.0 - min(0.25 / length(e.xyz), 0.2); vec4 n = projectionMatrix * e; gl_Position.z = n.z / n.w * gl_Position.w; }',
    fragmentShader: `precision highp float; varying vec2 vQ; uniform sampler2D uNoise; uniform float uTime; void main(){ float n = texture2D(uNoise, vQ * 0.31).r, f = texture2D(uNoise, vQ * 1.1 + 0.3).g, r = length(vQ) + (n - 0.5) * 0.7 + (f - 0.5) * 0.25, a = 1.0 - smoothstep(0.55, 0.86, r); if (a < 0.01) discard;
      float e = smoothstep(0.10, 0.0, abs(r - 0.66)) * smoothstep(0.42, 0.62, f) * (0.6 + 0.4 * sin(uTime * 1.6 + n * 30.0)) ; gl_FragColor = vec4(vec3(0.012, 0.010, 0.009) * a + vec3(1.0, 0.24, 0.04) * e * 0.9, a * 0.86); }` })); m.renderOrder = 1; return m;
}
/** Заслоните при ребрата: следващият вика, сегашният пази. */
function shelters(noiseTex) {
  const N = 8, p = [], q = [], ix = []; SARTSE.stops.forEach((s, k) => { const o = p.length / 3, r = s.r * 1.5; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = j / N * 2 - 1, x = s.x + u * r, z = s.z + v * r; p.push(x, Math.max(0.1, heightAt(x, z)) + 0.42, z); q.push(u * 1.5, v * 1.5, k); if (i < N && j < N) { const a = o + j * (N + 1) + i, d = a + N + 1; ix.push(a, d, d + 1, a, d + 1, a + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, uNoise: { value: noiseTex } }, vertexShader: 'attribute vec3 aQ; varying vec3 vQ; void main(){ vQ = aQ; vec4 e = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * e; e.xyz *= 1.0 - min(0.5 / length(e.xyz), 0.2); vec4 n = projectionMatrix * e; gl_Position.z = n.z / n.w * gl_Position.w; }',
    fragmentShader: `precision highp float; varying vec3 vQ; uniform sampler2D uNoise; uniform float uTime; uniform vec4 uPat; ${LIGHT} void main(){ float d = vQ.z - uPat.w, next = 1.0 - step(0.5, abs(d - 1.0)), cur = 1.0 - step(0.5, abs(d)), r = length(vQ.xy), n = texture2D(uNoise, vQ.xy * 0.22 + uTime * 0.012).r; if (next + cur < 0.5) discard;
      float m = texture2D(uNoise, vQ.xy * 0.6 - uTime * 0.008 + vQ.z).g, e = r + (n - 0.5) * 1.1 + (m - 0.5) * 0.5, a = smoothstep(1.15, 0.1, e) * smoothstep(1.45, 1.0, r) * (0.35 + 0.65 * smoothstep(0.35, 0.65, m)) * 0.7 * (next * (0.75 + 0.25 * sin(uTime * 4.0)) + cur * 0.35) * uPat.x; if (a < 0.004) discard; light(mix(vec3(0.16, 0.8, 0.66), vec3(1.0, 0.6, 0.22), next), a, 0.5); }` })); m.renderOrder = 7; return m;
}
/** Мъглата по косата: в тъмното лежи върху пътя и вятърът я гони назад към брега; при удар се разтваря настрани. */
function fog(noiseTex, n) {
  const R = rng(6821), A = []; for (let i = 0; i < n; i++) { const x = X0 - 4 + (i + R()) / n * (GAP * 4 + 14); A.push(x, Math.max(0, heightAt(x, spineZ(x))) + 0.6, spineZ(x) + (R() - 0.5) * 5, 3.6 + R() * 2.4); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...U, uNoise: { value: noiseTex } }, vertexShader: `attribute vec4 iA; varying vec3 vQ; varying float vA; uniform float uTime; ${UDAR} void main(){ float h = fract(iA.x * 0.37), l = udar(iA.x), side = h > 0.5 ? 1.0 : -1.0; vec3 w = iA.xyz; w.x -= fract(uTime * 0.09 + h * 7.0) * 7.0 - 3.5; w.z += side * l * 6.0; float d = distance(cameraPosition, w), f = fract(uTime * 0.09 + h * 7.0); vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - w)); w += r * position.x * iA.w + vec3(0.0, (position.y - 0.2) * iA.w * 0.62, 0.0);
      vQ = vec3(position.xy, h); vA = uPat.x * mix(0.62, 0.06, l) * smoothstep(3.0, 9.0, d) * smoothstep(0.0, 0.2, f) * smoothstep(1.0, 0.8, f); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `precision highp float; varying vec3 vQ; varying float vA; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uSkyHor, uAmb; void main(){ vec2 q = vec2(vQ.x, vQ.y * 2.0 - 1.0); float n = texture2D(uNoise, vQ.xy * vec2(0.24, 0.16) + vec2(uTime * 0.03 + vQ.z, vQ.z)).r, a = smoothstep(1.0, 0.15, length(q)) * smoothstep(0.22, 0.68, n) * smoothstep(0.0, 0.3, vQ.y) * vA; if (a < 0.004) discard; gl_FragColor = vec4(uSkyHor * 0.75 + uAmb * 0.35, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor = vec4(gl_FragColor.rgb * a, a); }` })); m.frustumCulled = false; m.renderOrder = 8; return m;
}

export function createPatyat({ scene, noiseTex, towns }) {
  const root = new THREE.Group(); root.name = 'patyat'; scene.add(root); let q = 'medium', mat = null, key = '', parts = [];
  const clear = () => { for (const o of parts) { root.remove(o); o.geometry.dispose(); if (o.material !== mat && !o.userData.town) o.material.dispose(); } parts = []; towns.addFx('patyat', { x: 0, z: 0, r: 1, fires: [], smokes: [] }); };
  const put = (o) => { o.matrixAutoUpdate = false; o.updateMatrix(); root.add(o); parts.push(o); return o; };
  const solid = (g, P) => { const m = new THREE.Mesh(g, mat); m.userData.town = true; m.position.set(P.x, heightAt(P.x, P.z), P.z); m.castShadow = m.receiveShadow = true; tagVariants(g, isHigh(q)); return put(m); };
  const warm = (P, h, s, a, r) => { const y = heightAt(P.x, P.z), c = new THREE.Color('#ff8a34'), L = (x, k) => [P.x, y + h, P.z, x, c.r * k, c.g * k, c.b * k]; put(glowMesh(noiseTex, [[...L(s, a), HALO]])); put(poolMesh([[...L(r, a * 0.6), POOL]])); };
  function build(p, low, on) {
    const fires = [], smokes = []; let at = null;
    if (p.k === 'lyuspi' && LYUSPI[p.n]) { const P = LYUSPI[p.n], y = heightAt(P.x, P.z); at = P; solid(lyuspaGeo(P, p.n, low), P); put(burn(P, 2.7, noiseTex)); warm(P, 0.8, 4.5, 0.62, 4.5); smokes.push([P.x, y + 0.7, P.z, 0.42], [P.x + 0.3, y + 0.4, P.z - 0.2, 0.3]); fires.push([P.x + 0.5, y + 0.02, P.z + 0.35, 0.2, 9, false], [P.x - 0.55, y + 0.02, P.z + 0.1, 0.16, 9, false]); }
    if (p.k === 'toplo') OGNISHTA.forEach((P, i) => { const y = heightAt(P.x, P.z), lit = i < p.n, next = i === p.n; if (next || !at) at = P; solid(ognishteGeo(P, i, low, lit), P); if (lit) { warm(P, 0.8, 6, 0.55, 7.5); for (const [a, r, s] of [[0.4, 0.12, 0.95], [2.4, 0.3, 0.7], [4.5, 0.32, 0.62]]) fires.push([P.x + Math.sin(a) * r, y + 0.1, P.z + Math.cos(a) * r, s, 99, false]); smokes.push([P.x, y + 1.6, P.z, 0.8]); } else { smokes.push([P.x, y + 0.3, P.z, next ? 0.42 : 0.25]); if (next) warm(P, 0.35, 2.2, on ? 0.7 : 0.3, on ? 5 : 2.4); if (next && on) fires.push([P.x, y + 0.12, P.z, 0.32, 14, false], [P.x + 0.3, y + 0.08, P.z - 0.2, 0.22, 14, false]); } });
    if (p.k === 'sartse') { put(shelters(noiseTex)); put(fog(noiseTex, low ? 12 : 26)); }
    if (at) towns.addFx('patyat', { x: at.x, z: at.z, r: 40, fires, smokes });
  }
  return {
    setQuality(nq, m) { if (baseQuality(nq) !== baseQuality(q)) { if (parts.length) clear(); key = ''; } q = nq; mat = m; for (const o of parts) if (o.userData.town) { o.material = m; tagVariants(o.geometry, isHigh(q)); } },
    update(foc, dt) {
      const me = state.me, p = me?.put && !me.dungeon && (me.put.k === 'lyuspi' || me.put.k === 'sartse' || me.put.k === 'toplo') ? me.put : null, P = U.uPat.value, beat = p?.k === 'sartse', now = p ? state.serverTime() : 0;
      const on = p?.k === 'toplo' && p.h != null && now - p.h > TOPLO.stop * 0.25, k = p ? p.k + (p.n | 0) + (on ? '+' : '') : ''; // малко след като спре, първите пламъчета тръгват
      if (k !== key) { const same = beat && key.startsWith('sartse'); key = k; if (!same) { if (parts.length) clear(); if (p) build(p, baseQuality(q) === 'low', on); } }
      P.x += ((beat ? 1 : 0) - P.x) * Math.min(1, dt * 2.5); if (P.x < 0.003 && !beat) P.x = 0;
      if (beat) { const s = sartse(now); P.y = s.lit ? (SARTSE.lit - s.left) / 1000 : 99; P.z = SARTSE.lit / 1000; P.w = p.n | 0; } root.visible = !!p;
    },
  };
}
