// Небе: купол с градиент, слънце, луна, звезди и рисувани облаци.
import * as THREE from 'three';
import { U, ATMO_GLSL } from './world-atmo.js';

export function createSky({ scene, noiseTex }) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { ...U, uNoise: { value: noiseTex } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.99999; }`,
    fragmentShader: /* glsl */`precision highp float; varying vec3 vD; uniform sampler2D uNoise; uniform float uCloud; uniform vec3 uLightCol, uAmb; ${ATMO_GLSL}
    float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main(){
      vec3 d = normalize(vD); vec3 c = skyBase(d); float s = dot(d, uSunDir), h = d.y;
      if (uNight > 0.01 && h > 0.0) { // звезди и Млечен път
        vec3 q = d * 190.0, id = floor(q), f = fract(q) - 0.5; float r = hash(id); float tw = 0.65 + 0.35 * sin(uTime * (1.5 + r * 3.0) + r * 60.0);
        float st = step(0.985, r) * smoothstep(0.32 * fract(r * 91.0) + 0.08, 0.0, length(f)) * tw; float mw = exp(-pow(abs(dot(d, normalize(vec3(0.5, 0.35, -0.8)))) * 3.6, 2.0));
        c += (st * mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), fract(r * 37.0)) * 1.5 + mw * (0.05 + 0.10 * texture2D(uNoise, d.xz * 0.9 + d.y).r) * vec3(0.55, 0.6, 0.95)) * uNight * smoothstep(0.02, 0.25, h);
        float ms = dot(d, -uSunDir); vec3 mu = normalize(cross(-uSunDir, vec3(0.0, 1.0, 0.0))); float md = smoothstep(0.99905, 0.9992, ms);
        float cr = texture2D(uNoise, vec2(dot(d, mu), d.y) * 9.0).r; c = mix(c, vec3(0.95, 0.97, 1.0) * (0.85 + 0.55 * cr), md * uNight); c += vec3(0.35, 0.45, 0.75) * (pow(max(ms, 0.0), 500.0) * 0.5 + pow(max(ms, 0.0), 24.0) * 0.16) * uNight;
      }
      float disc = smoothstep(0.99958, 0.9998, s) * smoothstep(-0.05, 0.02, h); c += uSunCol * disc * 3.2;
      if (h > 0.004) {
        vec2 u = d.xz / (h + 0.13); float fade = smoothstep(0.004, 0.14, h); vec2 wind = vec2(uTime * 0.0011, uTime * 0.0005);
        // перести облаци високо
        float ci = smoothstep(0.42, 0.85, texture2D(uNoise, u * vec2(0.045, 0.15) + wind * 0.5 + 0.4).g * 0.7 + texture2D(uNoise, u * vec2(0.13, 0.35) + wind).r * 0.3) * 0.34 * fade; c = mix(c, mix(uSkyHor, uLightCol * 0.55 + uSkyHor * 0.5, 0.5) + uGlow * 0.12 * pow(max(s, 0.0), 6.0), ci);
        // купести облаци: няколко среза през пласта дават обем и плоска основа
        float a = 0.0; vec3 cc = vec3(0.0); vec2 sd = normalize(uSunDir.xz * (1.0 - 1.4 * uNight) + 1e-4); float th = 0.655 - uCloud * 0.30, jit = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))));
        for (int i = 0; i < STEPS; i++) {
          float t = (float(i) + (STEPS > 1 ? jit : 0.4)) / float(STEPS); vec2 p1 = u * (0.085 + 0.007 * t) + wind;
          float n = texture2D(uNoise, p1).r * 0.60 + texture2D(uNoise, p1 * 2.7 + 0.3).g * 0.27 + texture2D(uNoise, p1 * 7.7 - wind * 2.0).g * 0.16 - 0.015;
          float cut = th + 0.17 * t * t + 0.05 * (1.0 - smoothstep(0.0, 0.12, t)), dn = smoothstep(cut, cut + 0.06, n); if (dn < 0.01) continue;
          float n2 = texture2D(uNoise, p1 + sd * 0.016).r * 0.60 + texture2D(uNoise, (p1 + sd * 0.016) * 2.7 + 0.3).g * 0.27 + 0.065;
          float lit = clamp(0.36 + t * 0.5 + (n - n2) * 6.5, 0.0, 1.15);
          vec3 sh = mix(uSkyHor * 0.50 + uSkyTop * 0.22, uSkyHor * 0.34 + uLightCol * 0.52 + 0.02, lit) + uGlow * pow(max(s, 0.0), 10.0) * (0.25 + 0.75 * (1.0 - dn)) * 0.34;
          float o = dn * (1.0 - a) * DENS; cc += sh * o; a += o;
        }
        if (a > 0.002) { cc /= a; c = mix(c, mix(cc, uSkyHor, 0.55 * (1.0 - fade) + 0.1), min(a * 1.06, 1.0) * fade * 0.96); }
      }
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  m.defines = { STEPS: 4, DENS: '0.62' }; const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky'; scene.add(mesh);
  return { mesh, setQuality: (q) => { const [n, d] = { low: [1, '0.95'], medium: [4, '0.62'], high: [8, '0.42'], ultra: [18, '0.24'] }[q]; m.defines = { STEPS: n, DENS: d }; m.needsUpdate = true; } };
}
