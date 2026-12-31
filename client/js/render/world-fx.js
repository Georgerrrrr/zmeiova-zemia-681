// Ефекти на средата: гранична мъгла, сняг, светулки, прашинки, птици.
import * as THREE from 'three';
import { boundaryDist, heightAt, waterAt, regionAt, heightRaw, innAt } from '../../shared/world.js';
import { WORLD_W, WORLD_D } from '../../shared/constants.js';
import { rng } from '../../shared/noise.js';
import { U, ATMO_GLSL } from './world-atmo.js';

/** Стена от мъгла по границата: контур boundaryDist = 0, проследен с „marching squares". */
function borderMist(noiseTex) {
  const C = 16, p = [], u = [], ix = [], f = (x, z) => boundaryDist(x, z), X = WORLD_W / 2, Z = WORLD_D / 2;
  let row = null; for (let z = -Z; z <= Z; z += C) { const cur = []; for (let x = -X; x <= X; x += C) cur.push(f(x, z)); if (row) for (let i = 0; i + 1 < cur.length; i++) {
    const a = row[i], b = row[i + 1], c = cur[i + 1], d = cur[i], x = -X + i * C, z0 = z - C, P = []; if ((a > 0) === (b > 0) && (b > 0) === (c > 0) && (c > 0) === (d > 0)) continue; const e = (v, w) => v / (v - w);
    if ((a > 0) !== (b > 0)) P.push([x + C * e(a, b), z0]); if ((b > 0) !== (c > 0)) P.push([x + C, z0 + C * e(b, c)]); if ((d > 0) !== (c > 0)) P.push([x + C * e(d, c), z]); if ((a > 0) !== (d > 0)) P.push([x, z0 + C * e(a, d)]);
    for (let k = 0; k + 1 < P.length; k += 2) { const [A, B] = [P[k], P[k + 1]], q = p.length / 3; for (const [v, h] of [[A, 0], [B, 0], [B, 1], [A, 1]]) { p.push(v[0], Math.max(heightRaw(v[0], v[1]), 0) - 2 + h * 22, v[1]); u.push(h); } ix.push(q, q + 1, q + 2, q, q + 2, q + 3); }
  } row = cur; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(u, 1)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uNoise: { value: noiseTex } },
    vertexShader: 'attribute float aH; varying float vH; varying vec3 vW; void main(){ vH = aH; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; uniform sampler2D uNoise; varying float vH; varying vec3 vW; ${ATMO_GLSL}
      void main(){ float d = distance(vW, cameraPosition); float near = smoothstep(120.0, 30.0, d) * smoothstep(0.5, 6.0, d); if (near < 0.01) discard; vec2 q = vec2(vW.x + vW.z, vW.y * 2.2 + (vW.x - vW.z) * 0.9) * 0.009; float n = texture2D(uNoise, q + vec2(uTime * 0.008, -uTime * 0.004)).r * 0.6 + texture2D(uNoise, q * 2.7 - vec2(uTime * 0.012, 0.0)).g * 0.4;
        float a = smoothstep(0.0, 0.12, vH) * smoothstep(1.0, 0.15, vH + (n - 0.5) * 1.1) * near * smoothstep(0.2, 0.62, n) * 0.5 * smoothstep(0.08, 0.8, abs(dot(normalize(cross(dFdx(vW), dFdy(vW))), normalize(vW - cameraPosition)))); gl_FragColor = vec4(skyBase(normalize(vec3(vW.x - cameraPosition.x, d * 0.06, vW.z - cameraPosition.z))) * 1.04, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.renderOrder = 5; m.frustumCulled = false; m.name = 'border-mist'; return m;
}
export function createFx({ scene, noiseTex, quality }) {
  const mist = borderMist(noiseTex); scene.add(mist);
  const R = rng(3), N = 700, a = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) a[i] = R();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 4));
  const uni = { ...U, uMix: { value: new THREE.Vector3(0, 0, 0) }, uPx: { value: 700 } }; // сняг, светулки, прашинки
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uni,
    vertexShader: `attribute vec4 aS; uniform float uTime, uPx, uNight; uniform vec3 uMix, uCam, uFocus, uLightCol, uAmb; varying vec4 vC;
      void main(){ vec3 B = vec3(44.0, 20.0, 44.0), q = aS.xyz * B, c; float k = aS.w, s; vec3 w;
        if (k < uMix.x) { q += vec3(uTime * 1.6 + sin(uTime + k * 40.0) * 0.8, -uTime * (2.0 + k * 1.5), uTime * 0.7); s = 0.10; c = (uAmb + uLightCol) * 1.1; vC = vec4(c, 0.9); }
        else if (k < uMix.x + uMix.y) { q += vec3(sin(uTime * 0.5 + aS.x * 30.0), sin(uTime * 0.7 + aS.z * 20.0), cos(uTime * 0.43 + aS.y * 30.0)) * 1.6; B.y = 5.0; s = 0.11; float b = pow(max(sin(uTime * 1.4 + aS.x * 60.0), 0.0), 2.0); vC = vec4(vec3(0.75, 1.0, 0.25) * 2.2, b); }
        else if (k < uMix.x + uMix.y + uMix.z) { q += vec3(uTime * 0.5 + sin(uTime * 0.6 + aS.y * 20.0) * 1.2, sin(uTime * 0.8 + aS.x * 20.0) * 0.6 - uTime * 0.05, uTime * 0.3); B.y = 9.0; s = 0.03; vC = vec4((uLightCol + uAmb) * vec3(1.2, 1.15, 0.9), 0.55); }
        else { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); return; }
        vec3 o = vec3(uCam.x, B.y > 15.0 ? uCam.y : uFocus.y + B.y * 0.5 - 0.3, uCam.z); w = o + mod(q - o, B) - B * 0.5; vec4 p = viewMatrix * vec4(w, 1.0); vC.a *= smoothstep(22.0, 14.0, -p.z) * smoothstep(0.4, 1.5, -p.z); gl_Position = projectionMatrix * p; gl_PointSize = clamp(uPx * s / -p.z, 1.0, 26.0); }`,
    fragmentShader: `varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d) * vC.a; if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); pts.frustumCulled = false; pts.renderOrder = 7; pts.name = 'motes'; scene.add(pts);
  // птици: щъркели и орли, кръжащи високо
  const bp = [], bi = [], bd = []; for (let k = 0; k < 9; k++) { const q = bp.length / 3, S = [R(), R(), R(), R()]; for (const v of [[0, 0, 0.55], [0, 0, -0.5], [-0.6, 0, -0.05], [-1.35, 0, -0.35], [0.6, 0, -0.05], [1.35, 0, -0.35], [0, 0, 0.15]]) { bp.push(...v); bd.push(...S); } bi.push(q, q + 1, q + 2, q + 2, q + 1, q + 3, q, q + 4, q + 1, q + 4, q + 5, q + 1); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('aS', new THREE.Float32BufferAttribute(bd, 4)); bg.setIndex(bi);
  const birds = new THREE.Mesh(bg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `attribute vec4 aS; uniform float uTime; uniform vec3 uFocus; varying vec3 vW; varying float vX; void main(){ float r = 22.0 + aS.x * 50.0, sp = (0.10 + aS.y * 0.09) * (aS.w > 0.5 ? 1.0 : -1.0), a = uTime * sp + aS.z * 6.283; vec2 cell = floor(uFocus.xz / 260.0 + aS.xy) * 260.0 + 130.0 - aS.xy * 260.0; vec3 c = vec3(cell.x, max(uFocus.y, 4.0) + 30.0 + aS.w * 26.0, cell.y) + vec3(cos(a) * r, sin(uTime * 0.3 + aS.x * 9.0) * 3.0, sin(a) * r);
      float d = sp > 0.0 ? 1.0 : -1.0; vec2 f = vec2(-sin(a), cos(a)) * d, sd = vec2(f.y, -f.x); vec3 p = position * (1.1 + aS.y * 0.7); float fl = sin(uTime * 5.0 + aS.z * 20.0) * smoothstep(0.0, 0.5, sin(uTime * 0.4 + aS.x * 20.0)); p.y += abs(p.x) * (0.18 + fl * 0.45); vW = c + vec3(sd.x * p.x + f.x * p.z, p.y, sd.y * p.x + f.y * p.z); vX = abs(position.x); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: `precision highp float; varying vec3 vW; varying float vX; uniform vec3 uAmb, uLightCol; ${ATMO_GLSL} void main(){ vec3 c = mix(vec3(0.75), vec3(0.04), smoothstep(0.75, 0.95, vX)) * (uAmb + uLightCol * 0.4); gl_FragColor = vec4(atmoFog(c, vW, cameraPosition), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); birds.frustumCulled = false; birds.name = 'birds'; scene.add(birds);
  let amount = 1; const tgt = new THREE.Vector3(); const setQuality = (q) => { amount = { low: 0.35, medium: 0.7, high: 1 }[q]; }; setQuality(quality);
  return { setQuality, update(dt, focus, renderer, under) {
    pts.visible = mist.visible = !under; if (under) { birds.visible = false; return; }
    const y = focus.y, r = regionAt(focus.x, focus.z), n = U.uNight.value, snow = THREE.MathUtils.smoothstep(y, 190, 212); tgt.set(snow * 0.9, (1 - snow) * n * (r === 'sea' ? 0 : 0.3), (1 - snow) * (1 - n) * 0.28).multiplyScalar(amount); const inn = innAt(focus.x, focus.z); if (inn) tgt.set(0, 0, 0.05 * amount); { const h = y - heightAt(focus.x, focus.z); if (h > 12) tgt.multiplyScalar(Math.max(0, 1 - (h - 12) / 25)); } uni.uMix.value.lerp(tgt, Math.min(1, dt * (inn ? 5 : 1))); // под покрив не вали, остават няколко прашинки
    uni.uPx.value = renderer.domElement.height * 0.87; birds.visible = n < 0.6;
  } };
}
