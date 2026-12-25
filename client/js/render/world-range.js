// Далечните планини отвъд картата: Осогово и Беласица на запад, Пирин, Славянка и Южните Родопи на юг, Карпатите на север. Само за окото, едно извикване.
import * as THREE from 'three';
import { fbm } from '../../shared/noise.js';
import { U, ATMO_GLSL } from './world-atmo.js';

// [точки (x,z), ширина, най-голяма височина по точки, семе]
const RANGES = [
  [[[-3050, -1100], [-3120, -300], [-3080, 500], [-2950, 1300], [-2700, 1960]], 620, [130, 280, 430, 540, 480], 3],
  [[[-2700, 1960], [-1700, 2130], [-600, 2160], [500, 2180], [1500, 2200]], 640, [490, 540, 410, 270, 80], 9],
  [[[-2700, -2500], [-1400, -2720], [0, -2800], [1300, -2750]], 700, [330, 460, 400, 120], 17]];
const STEP = 42, ROWS = 14;

export function createRange({ scene, noiseTex }) {
  const pos = [], idx = [];
  for (const [P, w, H, seed] of RANGES) {
    const L = []; for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP); for (let k = 0; k < n; k++) L.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, H[i] + (H[i + 1] - H[i]) * k / n]); }
    const base = pos.length / 3, N = L.length;
    for (let i = 0; i < N; i++) { const p = L[Math.max(0, i - 6)], q = L[Math.min(N - 1, i + 6)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, end = Math.min(1, i / 9, (N - 1 - i) / 9);
      for (let j = 0; j < ROWS; j++) { const t = j / (ROWS - 1) * 2 - 1, x = L[i][0] + nx * t * w / 2, z = L[i][1] + nz * t * w / 2, wx = fbm(x / 260 + seed, z / 260, 3) * 90, env = Math.pow(Math.max(0, 1 - Math.abs(t) ** 1.7), 1.15);
        const rid = 1 - Math.abs(fbm((x + wx) / 235 + seed * 7, (z - wx) / 235, 4)) * 2.1, big = 0.72 + fbm(x / 620, z / 620 + seed, 2) * 0.75; pos.push(x, -24 + (L[i][2] + 24) * env * Math.max(0.12, big * (0.45 + 0.62 * rid)) * end, z); } }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < ROWS - 1; j++) { const a = base + i * ROWS + j, b = a + ROWS; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uNoise: { value: noiseTex } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`precision highp float; varying vec3 vP; varying vec3 vN; uniform sampler2D uNoise; uniform vec3 uLightDir, uLightCol, uAmb; ${ATMO_GLSL}
    void main(){
      vec4 a = texture2D(uNoise, vP.xz * 0.0021), b = texture2D(uNoise, vP.xz * 0.0093 + vP.y * 0.004); vec3 n = normalize(normalize(vN) + vec3(b.r - 0.5, 0.0, b.g - 0.5) * 0.9); float y = vP.y + (a.r - 0.5) * 70.0 + (b.r - 0.5) * 40.0;
      vec3 c = mix(vec3(0.030, 0.052, 0.024), vec3(0.105, 0.11, 0.055), smoothstep(150.0, 230.0, y)); c = mix(c, vec3(0.20, 0.19, 0.175) * (0.7 + 0.6 * b.b), smoothstep(0.82, 0.66, n.y) * smoothstep(110.0, 230.0, y)); c = mix(c, vec3(0.74, 0.79, 0.86), smoothstep(300.0, 390.0, y - n.z * 26.0) * smoothstep(0.62, 0.84, n.y));
      vec3 l = uLightCol * max(dot(n, uLightDir), 0.0) + uAmb * (0.6 + 0.4 * n.y);
      gl_FragColor = vec4(atmoFog(c * l, vP, cameraPosition), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'range'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.add(mesh); return mesh;
}
