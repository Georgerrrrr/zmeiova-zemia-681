// Пост-обработка само за „високо": контактно засенчване по дълбочината и слънчеви лъчи, на половин резолюция. Преди сиянието (bloom).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */`uniform sampler2D tD; uniform vec4 uCamP; // near, far, tan(fov/2)*aspect, tan(fov/2)
  float lin(float d){ return uCamP.x * uCamP.y / (uCamP.y - d * (uCamP.y - uCamP.x)); }
  vec3 pos(vec2 u, float z){ return vec3((u * 2.0 - 1.0) * uCamP.zw * z, -z); }`;
/** Само „ултра“: светлината се събира по пътя на погледа през истинската карта на сенките, затова лъчите минават между дърветата и къщите от всяка посока. */
const VOL = /* glsl */`
#ifdef VOLUME
  uniform highp sampler2DShadow tS; uniform mat4 uVolM, uCamW; uniform vec4 uVolL, uVolA; uniform vec3 uMistV; // посока към светлината и сила; време, стъпки
  float puff(vec3 p){ return 0.5 + 0.25 * sin(p.x * 0.17 + uVolA.x * 0.21 + 1.7 * sin(p.z * 0.11)) + 0.25 * sin(p.z * 0.23 - uVolA.x * 0.16 + p.y * 0.4 + 1.3 * sin(p.x * 0.07)); }
  float shafts(vec2 u, float z, float n){
    vec3 far = pos(u, 1.0), dir = mat3(uCamW) * far, o = uCamW[3].xyz; float len = length(far), end = min(z, 72.0 / len), sum = 0.0, all = 1e-4, d0 = 0.0, st = end * len / float(STEPS);
    float c = dot(dir / len, uVolL.xyz), ph = 0.22 + 0.78 * pow(max(0.5 + 0.5 * c, 0.0), 6.0);
    for (int i = 0; i < STEPS; i++) {
      vec3 p = o + dir * end * (float(i) + n) / float(STEPS); vec4 s = uVolM * vec4(p, 1.0); float e = max(abs(s.x - 0.5), abs(s.y - 0.5)) * 2.0, v = 1.0;
      if (e < 0.97 && s.z < 1.0) v = mix(texture(tS, vec3(s.xy, s.z - 0.0012)), 1.0, smoothstep(0.85, 0.97, e));
      float dn = (0.55 + 0.9 * puff(p)) * (0.0085 + 0.016 * uMistV.x * exp(-max(p.y - uMistV.y, 0.0) * 0.16)); float g = dn * st * exp(-d0); sum += v * g; all += g; d0 += dn * st;
    }
    float lit = sum / all; return all * lit * mix(1.0, lit, uVolA.y) * ph * uVolL.w;
  }
#endif`;
const HALF = /* glsl */`precision highp float; varying vec2 vU; uniform vec2 uPx; uniform vec4 uSun; ${DEPTH} ${VOL}
  void main(){
    float z = lin(texture2D(tD, vU).r), ao = 1.0, ray = 0.0; float n = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (z < 80.0) {
      vec3 P = pos(vU, z); vec2 ex = vec2(uPx.x, 0.0), ey = vec2(0.0, uPx.y);
      vec3 r = pos(vU + ex, lin(texture2D(tD, vU + ex).r)) - P, l = P - pos(vU - ex, lin(texture2D(tD, vU - ex).r)), t = pos(vU + ey, lin(texture2D(tD, vU + ey).r)) - P, b = P - pos(vU - ey, lin(texture2D(tD, vU - ey).r));
      vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b)); float occ = 0.0, R = 0.75 + z * 0.012, a = n * 6.283; vec2 sc = R / (z * uCamP.zw * 2.0); sc *= min(1.0, 0.12 / max(sc.x, sc.y));
      for (int i = 0; i < 10; i++) { a += 2.39996; float q = sqrt((float(i) + 0.3 + n * 0.6) / 10.0); vec2 u = vU + vec2(cos(a), sin(a)) * q * sc; vec3 v = pos(u, lin(texture2D(tD, u).r)) - P; float d2 = dot(v, v); occ += max(dot(v, N) - 0.02 - z * 0.0016, 0.0) / (d2 + 0.03) * smoothstep(R * R * 2.2, R * R * 0.3, d2) * R; }
      ao = mix(clamp(1.0 - occ * 0.17, 0.25, 1.0), 1.0, smoothstep(35.0, 80.0, z));
    }
    if (uSun.z > 0.001) { vec2 dv = (uSun.xy - vU) * 0.92 / 14.0, u = vU + dv * n; float w = 1.0, W = 0.0; for (int i = 0; i < 14; i++) { ray += step(2600.0, lin(texture2D(tD, clamp(u, 0.0, 1.0)).r)) * w; W += w; w *= 0.93; u += dv; } vec2 k = (vU - uSun.xy) * vec2(uSun.w, 1.0); ray = ray / W * exp(-dot(k, k) * 2.6) * uSun.z; }
    #ifdef VOLUME
    ray = ray * 0.55 + (uVolL.w > 0.001 ? shafts(vU, z, n) : 0.0);
    #endif
    ray = min(ray, 1.0);
    float dz = clamp(z / 120.0, 0.0, 1.0) * 255.0; gl_FragColor = vec4(ao, ray, floor(dz) / 255.0, fract(dz));
  }`;
const COMP = /* glsl */`precision highp float; varying vec2 vU; uniform sampler2D tC, tH; uniform vec2 uPx; uniform vec4 uSun; uniform vec3 uRay; ${DEPTH}
  void main(){
    vec4 c = texture2D(tC, vU); if (!(dot(c.rgb, vec3(1.0)) < 6e4)) c.rgb = vec3(0.0); // NaN или безкрайност: иначе сиянието я разлива по целия кадър
    float mx = max(c.r, max(c.g, c.b)); if (mx > 2.5) { // самотна свръхярка точка (ръб на листо при MSAA) се заменя със съседите си, иначе сиянието я раздува в бяло кълбо, което мига при движение; слънцето и огньовете са по-широки
      vec3 av = vec3(0.0); float nb = 0.0; for (int i = 0; i < 4; i++) { vec2 o = i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0); vec3 q = texture2D(tC, vU + o * uPx * 1.5).rgb; if (!(dot(q, vec3(1.0)) < 6e4)) q = vec3(0.0); q = min(q, vec3(9.0)); av += q * 0.25; nb = max(nb, max(q.r, max(q.g, q.b))); }
      if (mx > nb * 4.0) c.rgb = av; else c.rgb *= min(1.0, 9.0 / mx); }
    float z = min(lin(texture2D(tD, vU).r), 120.0), a = 0.0, r = 0.0, W = 0.0;
    for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) { vec4 h = texture2D(tH, vU + (vec2(float(i), float(j)) - 0.5) * uPx); float hz = (h.b + h.a / 255.0) * 120.0, w = 1.0 / (0.02 + abs(hz - z) / (0.25 + z * 0.03)); a += h.r * w; r += h.g * w; W += w; }
    a /= W; r /= W; float l = dot(c.rgb, vec3(0.3, 0.5, 0.2)); a = mix(a, 1.0, smoothstep(0.8, 2.5, l));
    c.rgb *= mix(vec3(a), vec3(1.0), (1.0 - a) * vec3(0.16, 0.08, 0.0)); c.rgb += uRay * r / (1.0 + 2.2 * l); /* светлото не се изсветлява още: срещу слънцето силуетите и небето остават четливи */ gl_FragColor = vec4(c.rgb, 1.0); /* листата носят частична прозрачност: без единицата ръбовете се смесват с предишния кадър и светят */
  }`;

/** Pass за EffectComposer. Очаква readBuffer с depthTexture. U: uniform-ите от world-atmo.js. */
export class WorldPost extends Pass {
  /** volume(): THREE.DirectionalLightShadow за обемната светлина или null в подземие; липсва ли, остават само лъчите около слънцето. */
  constructor(camera, U, volume = null, STEPS = 20) {
    super(); this.volume = volume; this.camera = camera; this.U = U; this.half = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const sh = { tD: { value: null }, uCamP: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector4() } }; this.sh = sh;
    const mk = (fragmentShader, more) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...sh, ...more }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }));
    this.w = volume && { tS: { value: null }, uVolM: { value: new THREE.Matrix4() }, uCamW: { value: camera.matrixWorld }, uVolL: { value: new THREE.Vector4() }, uVolA: { value: new THREE.Vector4() }, uMistV: { value: new THREE.Vector3() } };
    this.a = mk(HALF, this.w || {}); if (volume) this.a.material.defines = { VOLUME: 1, STEPS }; this.c = { tC: { value: null }, tH: { value: this.half.texture }, uRay: { value: new THREE.Color() } }; this.b = mk(COMP, this.c); this.v = new THREE.Vector3(); this.d = new THREE.Vector3();
  }
  setSize(w, h) { const x = Math.max(1, w >> 1), y = Math.max(1, h >> 1); this.half.setSize(x, y); this.sh.uPx.value.set(1 / x, 1 / y); }
  render(renderer, write, read) {
    const c = this.camera, t = Math.tan(c.fov * Math.PI / 360), s = this.sh, S = this.U.uSunDir.value; s.tD.value = read.depthTexture; s.uCamP.value.set(c.near, c.far, t * c.aspect, t);
    this.v.copy(S).multiplyScalar(1000).add(c.position).project(c); const front = c.getWorldDirection(this.d).dot(S), up = THREE.MathUtils.smoothstep(S.y, -0.06, 0.05) * (1 - 0.75 * THREE.MathUtils.smoothstep(S.y, 0.2, 0.7)); // лъчите са най-силни сутрин и привечер
    s.uSun.value.set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5, THREE.MathUtils.smoothstep(front, 0.25, 0.7) * up, c.aspect); this.c.uRay.value.copy(this.U.uGlow.value).multiplyScalar(0.24); this.c.tC.value = read.texture;
    if (this.w) {
      const w = this.w, sh = this.volume(), L = this.U.uLightDir.value, night = this.U.uNight.value; w.uVolL.value.set(L.x, L.y, L.z, sh ? THREE.MathUtils.smoothstep(L.y, 0.02, 0.14) * (2.1 - 1.75 * THREE.MathUtils.smoothstep(L.y, 0.25, 0.7)) : 0);
      if (sh) { w.tS.value = sh.map.depthTexture; w.uVolM.value.copy(sh.matrix); } w.uVolA.value.x = this.U.uTime.value % 3600; w.uVolA.value.y = 0.8; const m = this.U.uMist.value; w.uMistV.value.set(Math.min(1, m.x * 60), m.y, 0);
      this.c.uRay.value.copy(this.U.uGlow.value).lerp(this.U.uLightCol.value, 0.5).multiplyScalar(0.3 - 0.05 * night);
    }
    renderer.setRenderTarget(this.half); this.a.render(renderer); renderer.setRenderTarget(this.renderToScreen ? null : write); this.b.render(renderer);
  }
  dispose() { this.half.dispose(); this.a.material.dispose(); this.a.dispose(); this.b.material.dispose(); this.b.dispose(); }
}
