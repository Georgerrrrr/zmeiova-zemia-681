// Далечните планини отвъд картата: Осогово и Беласица на запад, Пирин, Славянка и Южните Родопи на юг, Карпатите на север. Само за окото, едно извикване.
import * as THREE from 'three';
import { fbm } from '../../shared/noise.js';
import { U, ATMO_GLSL } from './world-atmo.js';

// [точки (x,z), ширина, най-голяма височина по точки, семе]
// Последните две са Карпатите и ниските хълмове на север, каквито се виждат от Онгъла.
// Стоят изцяло зад границата (BORDER в shared/world.js); tests/range.test.js го пази, ако картата пак порасне.
export const RANGES = [
  [[[-5250, -1700], [-5420, -700], [-5300, 300], [-5380, 1200], [-5280, 2200], [-5000, 3200], [-4750, 4100]], 840, [150, 330, 470, 560, 600, 640, 620], 3],
  [[[-4750, 4400], [-3300, 4420], [-1700, 4460], [-300, 4480], [900, 4150], [2100, 3650]], 860, [620, 640, 520, 400, 260, 80], 9],
  [[[-4900, -3500], [-2900, -3750], [-900, -3850], [1300, -4000]], 900, [400, 560, 480, 140], 17],
  [[[-300, -7300], [900, -7050], [2000, -7250], [2900, -7500]], 900, [300, 470, 420, 190], 23],
  [[[2500, -6950], [3700, -7150], [5000, -6900], [6200, -6700]], 1100, [90, 165, 150, 70], 29]];
const STEP = 26, ROWS = 44;
/** Планинско било: гребени на все по-дребни октави, като дребното стои само по високото, а долините остават гладки. 0..1 */
function ridge(x, z, s) {
  const wx = fbm(x / 700 + s, z / 700, 2) * 190, wz = fbm(x / 700, z / 700 + s, 2) * 190; let f = 1 / 640, a = 0.52, h = 0, w = 1;
  for (let o = 0; o < 5; o++) { let n = 1 - Math.abs(fbm((x + wx) * f + s * 7 + o * 13, (z + wz) * f - o * 5, 1)) * 2; n = Math.max(0, n); n = n ** 1.5 * w; h += n * a; w = Math.min(1, n * 1.9); f *= 2.13; a *= 0.50; } return h;
}

export function createRange({ scene, noiseTex }) {
  const pos = [], idx = [];
  for (const [P, w, H, seed] of RANGES) {
    const L = []; for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP); for (let k = 0; k < n; k++) L.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, H[i] + (H[i + 1] - H[i]) * k / n]); }
    const base = pos.length / 3, N = L.length;
    for (let i = 0; i < N; i++) { const p = L[Math.max(0, i - 16)], q = L[Math.min(N - 1, i + 16)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, end = Math.min(1, i / 20, (N - 1 - i) / 20);
      for (let j = 0; j < ROWS; j++) { const t = j / (ROWS - 1) * 2 - 1, x = L[i][0] + nx * t * w / 2, z = L[i][1] + nz * t * w / 2, env = Math.pow(Math.max(0, 1 - Math.abs(t) ** 1.9), 0.95), core = 1 - Math.abs(t);
        const h = ridge(x, z, seed), peak = 0.80 + 0.42 * fbm(L[i][0] / 520 + seed, L[i][1] / 520, 2); pos.push(x, -24 + (L[i][2] + 24) * end * env * Math.min(1.12, 0.16 + 0.50 * core * peak + 0.60 * h * (0.55 + 0.45 * core) * peak), z); } }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < ROWS - 1; j++) { const a = base + i * ROWS + j, b = a + ROWS; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  { // равнината отвъд Дунав и Онгъла: светът не свършва с плоска линия
    const X0 = -7000, Z0 = -5120, NX = 100, NZ = 34, C = 130, base = pos.length / 3; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = X0 + i * C, z = Z0 - j * C, t = Math.min(1, j / 4); pos.push(x, -3 + t * (9 + 34 * Math.max(0, fbm(x / 1100, z / 1100 + 5, 3) + 0.18) + 6 * fbm(x / 300, z / 300, 2)), z); }
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = base + j * (NX + 1) + i, b = a + NX + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uNoise: { value: noiseTex } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`precision highp float; varying vec3 vP; varying vec3 vN; uniform sampler2D uNoise; uniform vec3 uLightDir, uLightCol, uAmb; ${ATMO_GLSL}
    void main(){
      // релеф на две мащабни нива: улеи надолу по склона и дребен камък; далеч дребното изчезва, за да не трепти
      float d = distance(vP, cameraPosition), fine = 1.0 - smoothstep(900.0, 3200.0, d); vec3 n0 = normalize(vN), n = n0;
      vec4 a = texture2D(uNoise, vP.xz * 0.0011), b = texture2D(uNoise, vP.xz * 0.0052 + vP.y * 0.0011), e = texture2D(uNoise, vP.xz * 0.021 + vP.y * 0.013);
      n = normalize(n0 + vec3(b.r - 0.5, 0.0, b.g - 0.5) * 0.85 + vec3(e.g - 0.5, 0.0, e.r - 0.5) * 0.75 * fine);
      float steep = 1.0 - n0.y, y = vP.y + (a.r - 0.5) * 90.0 + (b.r - 0.5) * 46.0;
      vec3 forest = mix(vec3(0.020, 0.040, 0.020), vec3(0.040, 0.062, 0.026), b.g) * (0.75 + 0.5 * e.r), meadow = mix(vec3(0.085, 0.105, 0.045), vec3(0.130, 0.120, 0.062), a.g);
      vec3 rock = mix(vec3(0.150, 0.145, 0.145), vec3(0.265, 0.245, 0.225), b.b) * (0.72 + 0.56 * e.g);
      vec3 c = mix(forest, meadow, smoothstep(135.0, 205.0, y)); c = mix(c, rock, max(smoothstep(0.30, 0.48, steep + (b.r - 0.5) * 0.25) * smoothstep(60.0, 150.0, y), smoothstep(215.0, 300.0, y)));
      if (vP.z < -5050.0 && vP.y < 70.0) { float fz = smoothstep(0.52, 0.56, b.r * 0.6 + a.g * 0.4 + (e.g - 0.5) * 0.12); c = mix(mix(vec3(0.115, 0.150, 0.052), vec3(0.235, 0.205, 0.085), smoothstep(0.47, 0.53, a.r * 0.6 + b.g * 0.4)), vec3(0.032, 0.052, 0.022), fz); }
      float snow = smoothstep(300.0, 430.0, y - n.z * 60.0) * smoothstep(0.52, 0.34, steep + (b.g - 0.5) * 0.30 + (e.r - 0.5) * 0.22 * fine); // северните склонове го пазят по-ниско, стръмните скали го изтърсват
      c = mix(c, vec3(0.80, 0.85, 0.93), snow);
      float nl = dot(n, uLightDir), sun = max(nl, 0.0) * smoothstep(-0.10, 0.25, dot(n0, uLightDir)); vec3 l = uLightCol * sun * 1.12 + uAmb * mix(vec3(0.80, 0.92, 1.12), vec3(1.0), 0.5 + 0.5 * n.y) * (0.55 + 0.45 * n.y);
      l += uLightCol * snow * 0.10 * smoothstep(-0.4, 0.3, nl); c *= mix(0.72, 1.0, smoothstep(-24.0, 60.0, vP.y)); // снегът пропуска светлина; подножието е в сянка
      gl_FragColor = vec4(atmoFog(c * l, vP, cameraPosition), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'range'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.add(mesh); return mesh;
}
