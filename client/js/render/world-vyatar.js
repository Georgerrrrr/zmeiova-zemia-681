// Как се виждат теченията (docs/ЕЗДА.md), само за който язди: прашинки и листа, които се вият нагоре в топлите стълбове, птици над тях
// и тънки светли нишки по въздушните реки. Четири рисувания; местата и часът са от shared/vyatar.js. Нищо твърдо.
import * as THREE from 'three';
import { STULBOVE, REKI, sreda, sluntse } from '../../shared/vyatar.js';
import { rng } from '../../shared/noise.js';
import { baseQuality, isHigh } from '../core/quality.js';
import { state } from '../core/state.js';
import { U, ATMO_GLSL } from './world-atmo.js';

const K = 4, FAR_S = 620, FAR_R = 460, CAP = 300, END = `
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
const COMMON = `uniform float uTime, uShow, uNight; uniform vec3 uCam, uLightCol, uAmb; uniform vec4 uS[${K}], uT[${K}];`; // uS: x, y, z, r; uT: h, сила, фаза, вид

export function createVyatar({ scene, quality }) {
  const uS = Array.from({ length: K }, () => new THREE.Vector4()), uT = Array.from({ length: K }, () => new THREE.Vector4()), uni = { ...U, uShow: { value: 0 }, uS: { value: uS }, uT: { value: uT } }, blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const add = (g, m, name, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.name = name; o.renderOrder = order; scene.add(o); return o; };

  // ---------- прашинки и листа: всичко се смята във върховете
  const PM = new THREE.ShaderMaterial({ ...blend, uniforms: uni, side: THREE.DoubleSide, vertexShader: `${COMMON} attribute vec4 aS; attribute vec2 aK; varying vec2 vU; varying vec4 vC; varying float vL;
    void main(){ int i = int(aK.x + 0.5); vec4 S = uS[i], T = uT[i]; vU = position.xy; vL = aK.y; float life = fract(aS.x + uTime * (0.026 + aS.y * 0.02) * 165.0 / max(T.x, 1.0)), h = life * T.x * 0.94;
      float r = S.w * (0.46 + 0.22 * (aS.z - 0.5)) * (0.7 + 0.5 * life) + sin(uTime * 0.7 + aS.w * 40.0) * 1.3, a = floor(aS.w * 3.0) * 2.094 + (fract(aS.w * 3.0) - 0.5) * (0.5 + 1.1 * aS.z * aS.z) + uTime * 0.42 + life * 9.5;
      vec3 w = S.xyz + vec3(cos(a) * r, h + 1.5 + sin(uTime * 0.9 + aS.y * 30.0) * 0.8, sin(a) * r); float d = distance(w, uCam);
      float s = vL > 0.5 ? 0.24 + aS.y * 0.2 : 0.10 + aS.y * 0.10; s = max(s, d * (vL > 0.5 ? 0.0032 : 0.0028) * (0.6 + 0.8 * aS.y)); float al = T.y * uShow * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.72, life) * smoothstep(${FAR_S}.0, 260.0, d) * smoothstep(3.0, 11.0, d);
      vec4 p = viewMatrix * vec4(w, 1.0); vec2 q = position.xy; if (vL > 0.5) { float t = uTime * (1.4 + aS.x * 2.0) + aS.w * 50.0; q.y *= 0.25 + 0.75 * abs(sin(t)); q = mat2(cos(t * 0.6), sin(t * 0.6), -sin(t * 0.6), cos(t * 0.6)) * q; }
      p.xy += q * s; gl_Position = al < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * p;
      vec3 lit = uAmb * 1.1 + uLightCol * 0.75, leaf = mix(mix(vec3(0.42, 0.36, 0.09), vec3(0.55, 0.24, 0.06), aS.z), vec3(0.24, 0.33, 0.09), step(0.72, aS.x)), dust = vec3(1.25, 1.12, 0.82), ember = vec3(1.7, 0.62, 0.16) * (0.5 + 0.5 * sin(uTime * 3.0 + aS.w * 60.0));
      vC = vec4(vL > 0.5 ? leaf * lit : mix(dust * lit, ember * (1.0 - life) + dust * lit * 0.8, uNight * T.w), al * (vL > 0.5 ? 0.95 : 0.7)); }`,
  fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vL; void main(){ float a = vL > 0.5 ? smoothstep(1.0, 0.8, length(vec2(vU.x, vU.y * (1.5 + vU.x * 0.7)))) : exp(-dot(vU, vU) * 3.4) - 0.034; a *= vC.a; if (a < 0.006) discard; gl_FragColor = vec4(vC.rgb, 1.0);${END.replace('}', '  gl_FragColor = vec4(gl_FragColor.rgb * a, a);\n    }')}` });
  let dust = null; function mkDust(q) {
    if (dust) { scene.remove(dust); dust.geometry.dispose(); } const n = q === 'low' ? 70 : q === 'medium' ? 130 : 230, R = rng(6841), g = new THREE.InstancedBufferGeometry(), S = [], A = []; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < K; i++) for (let k = 0; k < n; k++) { S.push(R(), R(), R(), R()); A.push(i, k % 4 === 0 ? 1 : 0); } g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(A), 2)); g.instanceCount = n * K; dust = add(g, PM, 'vyatar-prah', 8);
  }

  // ---------- меки витла в стълба: три ленти въздух, по които светлината се качва
  const NV = 56, hp = [], hk = [], hi = []; for (let i = 0; i < K; i++) for (let k = 0; k < 3; k++) for (let j = 0; j <= NV; j++) { const q = hp.length / 3; for (const e of [-1, 1]) { hp.push(j / NV, e, k); hk.push(i); } if (j < NV) hi.push(q, q + 1, q + 3, q, q + 3, q + 2); }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setAttribute('aI', new THREE.Float32BufferAttribute(hk, 1)); hg.setIndex(hi);
  const vitla = add(hg, new THREE.ShaderMaterial({ ...blend, uniforms: uni, side: THREE.DoubleSide, vertexShader: `${COMMON} attribute float aI; varying float vE, vA; varying vec3 vC;
    vec3 at(float l, float k, vec4 S, vec4 T){ float r = S.w * (0.7 + 0.5 * l) * (0.30 + 0.11 * k + 0.09 * sin(l * 11.0 + k * 2.6 + T.z + uTime * 0.31)), a = k * (2.0 + 0.3 * k) + T.z + uTime * 0.42 + l * (9.5 - k * 1.6) + 0.35 * sin(l * 7.0 + k * 4.0 - uTime * 0.2); return S.xyz + vec3(cos(a) * r, l * T.x * 0.94 + 1.5, sin(a) * r); }
    void main(){ int i = int(aI + 0.5); vec4 S = uS[i], T = uT[i]; float l = position.x, k = position.z; vec3 w = at(l, k, S, T), g = normalize(at(l + 0.01, k, S, T) - w); float d = distance(w, uCam), t = fract(l * 2.3 - uTime * 0.075 + k * 0.37), run = smoothstep(0.0, 0.6, t) * smoothstep(1.0, 0.75, t);
      w += normalize(cross(g, normalize(uCam - w) + 1e-4)) * position.y * (1.1 + d * 0.0075) * (0.4 + 0.6 * run); vE = position.y; vA = T.y * uShow * run * smoothstep(0.0, 0.1, l) * smoothstep(1.0, 0.65, l) * smoothstep(${FAR_S}.0, 300.0, d) * smoothstep(8.0, 40.0, d) * mix(0.17, 0.09, uNight);
      vC = (uAmb * 1.5 + uLightCol * 0.8) * vec3(1.12, 1.04, 0.86); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
  fragmentShader: `varying float vE, vA; varying vec3 vC; void main(){ float e = 1.0 - vE * vE, a = vA * e * e; if (a < 0.005) discard; gl_FragColor = vec4(vC, 1.0);${END.replace('}', '  gl_FragColor = vec4(gl_FragColor.rgb * a, a);\n    }')}` }), 'vyatar-vitla', 8);

  // ---------- птици: реят се в кръг горе в стълба; личат отдалеч и показват къде носи нагоре
  const bp = [], bi = [], bs = [], bk = [], R = rng(6842); for (let i = 0; i < K; i++) for (let b = 0; b < 5; b++) { const q = bp.length / 3, S = [R(), R(), b / 5 + R() * 0.12, R()]; for (const v of [[0, 0, 0.6], [0, 0, -0.55], [-0.62, 0, -0.02], [-1.45, 0, -0.32], [0.62, 0, -0.02], [1.45, 0, -0.32], [-0.2, 0, -0.85], [0.2, 0, -0.85]]) { bp.push(...v); bs.push(...S); bk.push(i); } bi.push(q, q + 1, q + 2, q + 2, q + 1, q + 3, q, q + 4, q + 1, q + 4, q + 5, q + 1, q + 1, q + 7, q + 6); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('aS', new THREE.Float32BufferAttribute(bs, 4)); bg.setAttribute('aI', new THREE.Float32BufferAttribute(bk, 1)); bg.setIndex(bi);
  const birds = add(bg, new THREE.ShaderMaterial({ uniforms: uni, side: THREE.DoubleSide, vertexShader: `${COMMON} attribute vec4 aS; attribute float aI; varying vec3 vW; varying float vX;
    void main(){ int i = int(aI + 0.5); vec4 S = uS[i], T = uT[i]; float r = S.w * (0.42 + aS.x * 0.5), a = uTime * (9.0 / r) + aS.z * 6.283, on = T.y * uShow * (1.0 - smoothstep(0.35, 0.6, uNight)); vec3 c = S.xyz + vec3(cos(a) * r, T.x * (0.52 + aS.y * 0.36) + sin(uTime * 0.21 + aS.w * 20.0) * 7.0, sin(a) * r);
      vec2 f = vec2(-sin(a), cos(a)), sd = vec2(f.y, -f.x); vec3 p = position * (1.0 + aS.w * 0.5) * smoothstep(0.02, 0.5, on); float d = distance(c, uCam); p *= 1.0 + smoothstep(120.0, 600.0, d) * 1.1; p *= smoothstep(4.0, 12.0, d);
      float fl = sin(uTime * 6.0 + aS.z * 20.0) * smoothstep(0.75, 0.95, sin(uTime * 0.5 + aS.x * 20.0)), bank = p.x * 0.34; p.y += abs(p.x) * (0.14 + fl * 0.5) + bank; vW = c + vec3(sd.x * p.x + f.x * p.z, p.y, sd.y * p.x + f.y * p.z); vX = abs(position.x); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
  fragmentShader: `precision highp float; varying vec3 vW; varying float vX; uniform vec3 uAmb, uLightCol; ${ATMO_GLSL} void main(){ vec3 c = mix(vec3(0.85, 0.8, 0.72), vec3(0.16), smoothstep(0.7, 0.95, vX)) * (uAmb + uLightCol * 0.4); gl_FragColor = vec4(atmoFog(c, vW, cameraPosition), 1.0);${END}` }), 'vyatar-ptitsi', 0);

  // ---------- нишки по реките: лентите се преправят на 60 м път, а светлината тече по тях сама
  const TH = 9, vcap = CAP * TH * 2, P = new Float32Array(vcap * 3), D = new Float32Array(vcap * 3), S = new Float32Array(vcap * 4), rg = new THREE.BufferGeometry(); const at = (n, a, k) => { const A = new THREE.BufferAttribute(a, k); A.setUsage(THREE.DynamicDrawUsage); rg.setAttribute(n, A); return A; };
  const AP = at('position', P, 3), AD = at('aD', D, 3), AS = at('aS', S, 4), idx = new Uint16Array(CAP * TH * 6), IX = new THREE.BufferAttribute(idx, 1); IX.setUsage(THREE.DynamicDrawUsage); rg.setIndex(IX); rg.setDrawRange(0, 0);
  const lines = add(rg, new THREE.ShaderMaterial({ ...blend, uniforms: uni, side: THREE.DoubleSide, vertexShader: `uniform float uTime, uShow, uNight; uniform vec3 uCam, uLightCol, uAmb; attribute vec3 aD; attribute vec4 aS; varying float vE, vA; varying vec3 vC;
    void main(){ float s = aS.x, k = aS.y, r = aS.z, a = k * 2.399 + sin(s * 0.013 + k * 1.7) * 1.1 + s * 0.006, q = r * (0.18 + 0.52 * fract(k * 0.618)) * (0.85 + 0.25 * sin(s * 0.021 + k * 3.0 + uTime * 0.3)); vec3 sd = normalize(vec3(aD.z, 0.0, -aD.x) + 1e-5), T = normalize(aD), up = cross(T, sd);
      vec3 w = position + sd * cos(a) * q + up * sin(a) * q * 0.7; float d = distance(w, uCam), t = fract(s / 104.0 - uTime * (0.2 + 0.05 * fract(k * 0.37)) + k * 0.413), run = smoothstep(0.3, 0.78, t) * smoothstep(1.0, 0.84, t); run *= 0.55 + 0.45 * sin(s * 0.017 + k * 5.0);
      vec3 v = normalize(cross(T, normalize(uCam - w) + 1e-4)); vE = aS.w; w += v * aS.w * (0.07 + d * 0.0026) * (0.35 + 0.65 * run); vA = uShow * run * smoothstep(${FAR_R}.0, 210.0, d) * smoothstep(6.0, 34.0, d) * mix(0.40, 0.26, uNight);
      vC = (uAmb * 1.5 + uLightCol * 0.75 + vec3(0.05, 0.07, 0.09)) * vec3(1.02, 1.08, 1.1); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
  fragmentShader: `varying float vE, vA; varying vec3 vC; void main(){ float e = 1.0 - vE * vE, a = vA * e * e; if (a < 0.005) discard; gl_FragColor = vec4(vC, 1.0);${END.replace('}', '  gl_FragColor = vec4(gl_FragColor.rgb * a, a);\n    }')}` }), 'vyatar-reki', 8);
  let lx = 1e9, lz = 1e9, thr = TH;
  function weave(x, z) {
    lx = x; lz = z; let n = 0, m = 0, used = 0; const F = FAR_R + 70;
    for (const R of REKI) for (let i = 0, N = R.p.length, M = (R.loop ? N : N - 1) * 2, open = false; i <= M; i++) { // през 11 м, загладено между точките
      const p = R.p[(i >> 1) % N], b = R.p[((i >> 1) + 1) % N], h = i & 1 && b ? 1 : 0, ok = (p[0] - x) ** 2 + (p[2] - z) ** 2 < F * F && used < CAP; if (!ok) { open = false; continue; } used++; const L = h * 22 / 8;
      const q = h ? [0, 1, 2].map((c) => (p[c] + b[c]) / 2 + (p[c + 3] - b[c + 3]) * L) : p, t = h ? [3, 4, 5].map((c) => p[c] + b[c]) : [p[3], p[4], p[5]], pw = h ? (p[6] + b[6]) / 2 : p[6];
      for (let k = 0; k < thr; k++) for (const e of [-1, 1]) { const n3 = n * 3, n4 = n * 4; P[n3] = q[0]; P[n3 + 1] = q[1]; P[n3 + 2] = q[2]; D[n3] = t[0]; D[n3 + 1] = t[1]; D[n3 + 2] = t[2]; S[n4] = i * 11; S[n4 + 1] = k; S[n4 + 2] = R.r * pw; S[n4 + 3] = e; n++; }
      if (open) for (let k = 0; k < thr; k++) { const v = n - thr * 2 + k * 2, a = v - thr * 2, w = m; idx[w] = a; idx[w + 1] = a + 1; idx[w + 2] = v + 1; idx[w + 3] = a; idx[w + 4] = v + 1; idx[w + 5] = v; m += 6; } open = true;
    }
    for (const [A, k] of [[AP, 3], [AD, 3], [AS, 4]]) { A.clearUpdateRanges(); A.addUpdateRange(0, n * k); A.needsUpdate = true; } IX.clearUpdateRanges(); IX.addUpdateRange(0, m); IX.needsUpdate = true; rg.setDrawRange(0, m);
  }

  // ---------- кои четири стълба се виждат: мястото се сменя само когато е угаснало, за да не скача
  const slots = Array(K).fill(null), pow = new Float32Array(K); let pick = 0;
  function setQuality(q) { const b = baseQuality(q); mkDust(isHigh(q) ? 'high' : b); thr = b === 'low' ? 4 : b === 'medium' ? 6 : TH; lx = 1e9; } setQuality(quality);
  return {
    setQuality, proba: false,
    update(dt, foc, timeMs) {
      const on = this.proba || state.me?.yz > 0, s = uni.uShow; s.value += ((on ? 1 : 0) - s.value) * Math.min(1, dt * 1.6); if (!on && s.value < 0.01) { s.value = 0; dust.visible = vitla.visible = birds.visible = lines.visible = false; return; }
      if ((pick -= dt) <= 0) { pick = 0.4; const near = STULBOVE.map((q) => [q, Math.hypot(q.x - foc.x, q.z - foc.z)]).filter((q) => q[1] < FAR_S).sort((a, b) => a[1] - b[1]).slice(0, K).map((q) => q[0]); for (let i = 0; i < K; i++) if (slots[i] && !near.includes(slots[i]) && pow[i] < 0.02) slots[i] = null; for (const q of near) if (!slots.includes(q)) { const i = slots.indexOf(null); if (i >= 0) { slots[i] = q; pow[i] = 0; } } this.near = near; }
      const sun = sluntse(timeMs); let any = false; for (let i = 0; i < K; i++) { const q = slots[i]; if (!q) { uT[i].y = 0; continue; } const to = this.near.includes(q) ? (q.day ? sun : 1) : 0; pow[i] += (to - pow[i]) * Math.min(1, dt * 1.2); const [x, z] = sreda(q, timeMs); uS[i].set(x, q.y, z, q.r); uT[i].set(q.h, pow[i], q.ph, q.day ? 0 : 1); any ||= pow[i] > 0.01; }
      dust.visible = vitla.visible = any; birds.visible = any && U.uNight.value < 0.6; if (Math.hypot(foc.x - lx, foc.z - lz) > 60) weave(foc.x, foc.z); lines.visible = rg.drawRange.count > 0;
    },
  };
}
