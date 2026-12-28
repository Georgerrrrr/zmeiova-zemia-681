// Пост-обработка само за „високо": контактно засенчване по дълбочината и слънчеви лъчи, на половин резолюция. Преди сиянието (bloom).
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */`uniform sampler2D tD; uniform vec4 uCamP; // near, far, tan(fov/2)*aspect, tan(fov/2)
  float lin(float d){ return uCamP.x * uCamP.y / (uCamP.y - d * (uCamP.y - uCamP.x)); }
  vec3 pos(vec2 u, float z){ return vec3((u * 2.0 - 1.0) * uCamP.zw * z, -z); }`;
const HALF = /* glsl */`precision highp float; varying vec2 vU; uniform vec2 uPx; uniform vec4 uSun; ${DEPTH}
  void main(){
    float z = lin(texture2D(tD, vU).r), ao = 1.0, ray = 0.0; float n = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (z < 80.0) {
      vec3 P = pos(vU, z); vec2 ex = vec2(uPx.x, 0.0), ey = vec2(0.0, uPx.y);
      vec3 r = pos(vU + ex, lin(texture2D(tD, vU + ex).r)) - P, l = P - pos(vU - ex, lin(texture2D(tD, vU - ex).r)), t = pos(vU + ey, lin(texture2D(tD, vU + ey).r)) - P, b = P - pos(vU - ey, lin(texture2D(tD, vU - ey).r));
      vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b)); float occ = 0.0, R = 0.75 + z * 0.012, a = n * 6.283; vec2 sc = R / (z * uCamP.zw * 2.0); sc *= min(1.0, 0.12 / max(sc.x, sc.y));
      for (int i = 0; i < 10; i++) { a += 2.39996; float q = sqrt((float(i) + 0.3 + n * 0.6) / 10.0); vec2 u = vU + vec2(cos(a), sin(a)) * q * sc; vec3 v = pos(u, lin(texture2D(tD, u).r)) - P; float d2 = dot(v, v); occ += max(dot(v, N) - 0.02 - z * 0.0016, 0.0) / (d2 + 0.03) * smoothstep(R * R * 2.2, R * R * 0.3, d2) * R; }
      ao = mix(clamp(1.0 - occ * 0.17, 0.25, 1.0), 1.0, smoothstep(35.0, 80.0, z));
    }
    if (uSun.z > 0.001) { vec2 dv = (uSun.xy - vU) * 0.92 / 14.0, u = vU + dv * n; float w = 1.0, W = 0.0; for (int i = 0; i < 14; i++) { ray += step(2600.0, lin(texture2D(tD, clamp(u, 0.0, 1.0)).r)) * w; W += w; w *= 0.93; u += dv; } vec2 k = (vU - uSun.xy) * vec2(uSun.w, 1.0); ray = ray / W * exp(-dot(k, k) * 2.6); }
    float dz = clamp(z / 120.0, 0.0, 1.0) * 255.0; gl_FragColor = vec4(ao, ray, floor(dz) / 255.0, fract(dz));
  }`;
const COMP = /* glsl */`precision highp float; varying vec2 vU; uniform sampler2D tC, tH; uniform vec2 uPx; uniform vec4 uSun; uniform vec3 uRay; ${DEPTH}
  void main(){
    vec4 c = texture2D(tC, vU); if (!(dot(c.rgb, vec3(1.0)) < 6e4)) c.rgb = vec3(0.0); // NaN или безкрайност: иначе сиянието я разлива по целия кадър
    float mx = max(c.r, max(c.g, c.b)); if (mx > 2.5) { // самотна свръхярка точка (ръб на листо при MSAA) се заменя със съседите си, иначе сиянието я раздува в бяло кълбо, което мига при движение; слънцето и огньовете са по-широки
      vec3 av = vec3(0.0); float nb = 0.0; for (int i = 0; i < 4; i++) { vec2 o = i < 2 ? vec2(float(i) * 2.0 - 1.0, 0.0) : vec2(0.0, float(i) * 2.0 - 5.0); vec3 q = texture2D(tC, vU + o * uPx * 1.5).rgb; if (!(dot(q, vec3(1.0)) < 6e4)) q = vec3(0.0); q = min(q, vec3(9.0)); av += q * 0.25; nb = max(nb, max(q.r, max(q.g, q.b))); }
      if (mx > nb * 4.0) c.rgb = av; else c.rgb *= min(1.0, 9.0 / mx); }
    float z = min(lin(texture2D(tD, vU).r), 120.0), a = 0.0, r = 0.0, W = 0.0;
    for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) { vec4 h = texture2D(tH, vU + (vec2(float(i), float(j)) - 0.5) * uPx); float hz = (h.b + h.a / 255.0) * 120.0, w = 1.0 / (0.02 + abs(hz - z) / (0.25 + z * 0.03)); a += h.r * w; r += h.g; W += w; }
    a /= W; r /= 16.0; float l = dot(c.rgb, vec3(0.3, 0.5, 0.2)); a = mix(a, 1.0, smoothstep(0.8, 2.5, l));
    c.rgb *= mix(vec3(a), vec3(1.0), (1.0 - a) * vec3(0.16, 0.08, 0.0)); c.rgb += uRay * r * uSun.z; gl_FragColor = c;
  }`;

/** Pass за EffectComposer. Очаква readBuffer с depthTexture. U: uniform-ите от world-atmo.js. */
export class WorldPost extends Pass {
  constructor(camera, U) {
    super(); this.camera = camera; this.U = U; this.half = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const sh = { tD: { value: null }, uCamP: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector4() } }; this.sh = sh;
    const mk = (fragmentShader, more) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...sh, ...more }, depthTest: false, depthWrite: false, toneMapped: false }));
    this.a = mk(HALF, {}); this.c = { tC: { value: null }, tH: { value: this.half.texture }, uRay: { value: new THREE.Color() } }; this.b = mk(COMP, this.c); this.v = new THREE.Vector3(); this.d = new THREE.Vector3();
  }
  setSize(w, h) { const x = Math.max(1, w >> 1), y = Math.max(1, h >> 1); this.half.setSize(x, y); this.sh.uPx.value.set(1 / x, 1 / y); }
  render(renderer, write, read) {
    const c = this.camera, t = Math.tan(c.fov * Math.PI / 360), s = this.sh, S = this.U.uSunDir.value; s.tD.value = read.depthTexture; s.uCamP.value.set(c.near, c.far, t * c.aspect, t);
    this.v.copy(S).multiplyScalar(1000).add(c.position).project(c); const front = c.getWorldDirection(this.d).dot(S), up = THREE.MathUtils.smoothstep(S.y, -0.06, 0.05) * (1 - 0.75 * THREE.MathUtils.smoothstep(S.y, 0.2, 0.7)); // лъчите са най-силни сутрин и привечер
    s.uSun.value.set(this.v.x * 0.5 + 0.5, this.v.y * 0.5 + 0.5, THREE.MathUtils.smoothstep(front, 0.25, 0.7) * up, c.aspect); this.c.uRay.value.copy(this.U.uGlow.value).multiplyScalar(0.42); this.c.tC.value = read.texture;
    renderer.setRenderTarget(this.half); this.a.render(renderer); renderer.setRenderTarget(this.renderToScreen ? null : write); this.b.render(renderer);
  }
  dispose() { this.half.dispose(); this.a.material.dispose(); this.a.dispose(); this.b.material.dispose(); this.b.dispose(); }
}
