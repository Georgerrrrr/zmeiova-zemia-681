// Местата за активните поръки: дискретни, едва забележими искрици и слаб пръстен НАД тревата (така ги иска собственикът). Един батч, едно рисуване, до 40 места.
import * as THREE from 'three';
import { nodesNear, NODE_TYPES } from '../../shared/world.js';
import { U } from './world-atmo.js';

const MAX = 40, FAR = 62, SPARKS = 4;
const VERT = /* glsl */`attribute vec3 aQ; attribute vec4 iP; attribute vec2 iK; uniform float uTime; uniform vec4 uSea; varying vec2 vU; varying float vK, vA;
void main(){ vec3 b = iP.xyz; vec3 to = cameraPosition - b; float d = length(to), k = aQ.x, h = iP.w, ph = iK.x * 6.2832; vec3 r = normalize(vec3(to.z, 0.0, -to.x)), up = vec3(0.0, 1.0, 0.0), w; vec2 q = position.xy; vK = k; vU = q;
  float far = 1.0 + max(d - 10.0, 0.0) * 0.062, show = smoothstep(${FAR.toFixed(1)}, ${(FAR - 9).toFixed(1)}, d) * iK.y, pulse = 0.86 + 0.14 * sin(uTime * 2.4 + ph);
  if (k < 0.5) { w = b + r * q.x * 0.26 * far + up * ((q.y * 0.5 + 0.5) * (h + 1.7 + 0.45 * far)); vA = pulse * smoothstep(1.6, 4.5, d); }               // стълб
  else if (k < 1.5) { vec3 f = normalize(to); w = b + up * h + f * min(0.9, d * 0.3) + (r * q.x + normalize(cross(f, r)) * q.y) * 0.20 * (1.0 + max(d - 10.0, 0.0) * 0.04) * pulse; vA = 0.42 * mix(0.6, 1.0, smoothstep(2.0, 9.0, d)); } // ореол, малко пред предмета, за да не го крие тревата
  else if (k < 2.5) { float g = 0.75 + 0.12 * sin(uTime * 2.0 + ph); w = b + vec3(q.x * g, 0.12, q.y * g); vA = 0.32; }                                     // пръстен по земята
  else { float s = aQ.y, t = fract(uTime * (0.22 + 0.12 * fract(s * 7.3)) + s * 1.618 + iK.x), a = s * 2.4 + ph + t * 2.2, rr = 0.42 * (1.0 - t * 0.55) + 0.1; w = b + vec3(sin(a) * rr, 0.15 + t * (h + 1.5), cos(a) * rr) + (r * q.x + up * q.y) * 0.045 * far * (1.0 - t * 0.5); vA = 0.5 * sin(t * 3.1416) * (0.75 + 0.25 * sin(uTime * 9.0 + s * 5.0)); } // искри
  vA *= show; vec4 p = projectionMatrix * viewMatrix * vec4(w, 1.0); if (vA < 0.004) p = vec4(2.0, 2.0, 2.0, 1.0); gl_Position = p; }`;
const FRAG = /* glsl */`precision highp float; varying vec2 vU; varying float vK, vA; uniform float uNight, uGain;
void main(){ float a, c = 0.0; float r = length(vU), y = vU.y * 0.5 + 0.5;
  if (vK < 0.5) { float x = abs(vU.x); float g = exp(-x * x * 9.0) * 0.45, core = exp(-x * x * 90.0); a = (g + core * 0.75) * smoothstep(0.0, 0.10, y) * pow(1.0 - y, 1.15); c = core * 0.7; }
  else if (vK < 1.5) { a = exp(-r * r * 6.0) * 0.40 * smoothstep(1.0, 0.7, r); float st = exp(-abs(vU.x) * 16.0) * exp(-abs(vU.y) * 2.6) + exp(-abs(vU.y) * 16.0) * exp(-abs(vU.x) * 2.6); a += st * 0.8 * smoothstep(1.0, 0.5, r); c = exp(-r * r * 40.0) + st * 0.4; }
  else if (vK < 2.5) { a = smoothstep(0.62, 0.82, r) * smoothstep(1.0, 0.86, r) * 0.5 + smoothstep(1.0, 0.0, r) * 0.10; }
  else { a = exp(-r * r * 7.0) * smoothstep(1.0, 0.7, r) + exp(-r * r * 40.0); c = exp(-r * r * 14.0); }
  a = clamp(a * vA, 0.0, 1.0); if (a < 0.006) discard; vec3 col = mix(vec3(1.0, 0.44, 0.07), vec3(1.0, 0.80, 0.46), clamp(c, 0.0, 1.0)) * mix(1.25, 0.8, uNight);
  gl_FragColor = vec4(col * a * uGain, a * mix(0.62, 0.25, uNight)); // наполовина покриваща: личи си и на ярка поляна
  float al = gl_FragColor.a;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.a = al; }`;

export function createBeacons({ scene }) {
  const p = [], q = [], ix = [], quad = (k, s) => { const b = p.length / 3; p.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0); for (let i = 0; i < 4; i++) q.push(k, s, 0); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  quad(2, 0); quad(1, 0); for (let i = 0; i < SPARKS; i++) quad(3, i + 1);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(ix);
  const iP = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), iK = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2); g.setAttribute('iP', iP); g.setAttribute('iK', iK); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, uGain: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true }));
  m.frustumCulled = false; m.visible = false; m.renderOrder = 8; m.name = 'x_beacons'; scene.add(m);
  let types = new Set(), key = '', cx = 1e9, cz = 1e9, dirty = false, cap = MAX; const dead = new Set();
  function refill(x, z) {
    cx = x; cz = z; dirty = false; let c = 0;
    if (types.size) { const L = []; for (const n of nodesNear(x, z, FAR + 6)) if (types.has(n.type) && !dead.has(n.id)) L.push([(n.x - x) ** 2 + (n.z - z) ** 2, n]); L.sort((a, b) => a[0] - b[0]);
      for (const [, n] of L) { if (c >= cap) break; const T = NODE_TYPES[n.type]; iP.array.set([n.x, n.y, n.z, n.type.startsWith('tree_') ? 2.2 : T.radius ? 1.5 * n.scale : n.type === 'fish_spot' ? 0.5 : n.type === 'bush_berry' || n.type === 'herb_rose' || n.type === 'reed' ? 1.25 : 0.8], c * 4); iK.array[c * 2] = (n.id * 0.618) % 1; iK.array[c * 2 + 1] = 1; c++; } }
    g.instanceCount = c; m.visible = c > 0; iP.needsUpdate = iK.needsUpdate = true;
  }
  return {
    /** set: видове възли и/или предмети. Предмет светва там, откъдето наистина се взима (шанс ≥ 0.5). */
    setWanted(set) {
      const k = set ? [...set].sort().join() : ''; if (k === key) return; key = k; types = new Set(); if (set) for (const v of set) { if (NODE_TYPES[v]) types.add(v); else for (const t in NODE_TYPES) if (NODE_TYPES[t].drops.some((d) => d.item === v && d.chance >= 0.5)) types.add(t); } dirty = true;
    },
    setAlive(id, alive) { if (alive ? dead.delete(id) : !dead.has(id) && dead.add(id)) dirty = true; },
    setQuality(q) { cap = q === 'low' ? 16 : MAX; g.setDrawRange(0, q === 'low' ? 24 : Infinity); /* 2 искри вместо 4 */ m.material.uniforms.uGain.value = q === 'high' ? 1.8 : 1; /* на високо сцената минава през HDR буфер и сиянието се смята в него */ dirty = true; },
    update(focus) { if (dirty || (types.size && Math.hypot(focus.x - cx, focus.z - cz) > 4)) refill(focus.x, focus.z); },
    stats: () => ({ shown: g.instanceCount, types: [...types] }),
  };
}
