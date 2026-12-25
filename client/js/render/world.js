// Рендер на света: терен, вода, небе, светлина, мъгла, растителност, селища. Собственик: world-smith.
import * as THREE from 'three';
import { heightAt, regionAt } from '../../shared/world.js';
import { dayFraction } from '../../shared/constants.js';
import { U, dayAt } from './world-atmo.js';
import { groundTexture, buildTexture, leafAtlas, noiseTexture } from './world-tex.js';
import { createTerrain } from './world-terrain.js';
import { createWater } from './world-water.js';
import { createSky } from './world-sky.js';
import { buildMaterial, leafMaterial } from './world-mats.js';
import { createFlora } from './world-flora.js';
import { createTowns } from './world-towns.js';
import { createFx } from './world-fx.js';

// настроение на областите: [множител на мъглата, облачност, оттенък на мъглата, сила на оттенъка]
const MOOD = {
  ludogorie: [1, 0.45, '#cfe6c8', 0.05], coast: [0.9, 0.35, '#cfeaf2', 0.1], danube: [1.15, 0.5, '#efe3b8', 0.12], balkan: [1.2, 0.6, '#bcd2dc', 0.14], thrace: [0.95, 0.3, '#f6dcae', 0.16],
  strandzha: [1.6, 0.6, '#b8d4b8', 0.24], rhodope: [1.35, 0.62, '#b4c6d8', 0.2], rila: [1.05, 0.55, '#d4e4f4', 0.16], sea: [0.85, 0.35, '#cfeaf2', 0.08] };
const SHADOW = { low: [0, 0], medium: [1024, 46], high: [2048, 68] };

export function createWorldRenderer({ scene, renderer, camera, quality = 'medium' }) {
  const noiseTex = noiseTexture(256), gtex = groundTexture(quality === 'low' ? 256 : 512);
  const sky = createSky({ scene, noiseTex }), terrain = createTerrain({ scene, tex: gtex, noiseTex, quality }), water = createWater({ scene, noiseTex });
  const atlas = leafAtlas(), btex = buildTexture(256), rockMat = buildMaterial(btex, { defines: { SHAKE: 1 } });
  const flora = createFlora({ scene, renderer, atlas, leafMat: leafMaterial(atlas), grassMat: leafMaterial(atlas, { GRASS: 1 }), rockMat, quality });
  const towns = createTowns({ scene, atlas, noiseTex, mat: buildMaterial(btex, { defines: { FLAG: 1 } }), quality });
  const fx = createFx({ scene, noiseTex, quality });
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888866, 1.5); scene.add(sun, sun.target, hemi);
  scene.fog = new THREE.FogExp2(0xbcdcf2, 0.0012);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  const mood = { fog: 1, cloud: 0.45, tint: new THREE.Color('#cfe6c8'), k: 0.05 }, tc = new THREE.Color(), right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let q = quality, region = null, first = true;
  camera.far = Math.max(camera.far, 4200); camera.updateProjectionMatrix();

  function setQuality(nq) {
    q = nq; const [size, ext] = SHADOW[q]; sun.castShadow = size > 0; renderer.shadowMap.enabled = size > 0;
    if (size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; const c = sun.shadow.camera; c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 1; c.far = 420; c.updateProjectionMatrix(); }
    terrain.setQuality(q); sky.setLow(q === 'low' ? 1 : 0);
    flora.setQuality(q);
    towns.setQuality(q);
    fx.setQuality(q);
    scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  }
  setQuality(quality);

  function light(focus, timeMs, dt) {
    const f = dayFraction(timeMs), D = dayAt(f), m = MOOD[region] || MOOD.ludogorie, k = first ? 1 : Math.min(1, dt * 0.5);
    mood.fog += (m[0] - mood.fog) * k; mood.cloud += (m[1] - mood.cloud) * k; mood.k += (m[3] - mood.k) * k; mood.tint.lerp(tc.set(m[2]), k);
    U.uSunDir.value.copy(D.sun); U.uLightDir.value.copy(D.sun).multiplyScalar(D.moon ? -1 : 1);
    U.uSkyTop.value.copy(D.top); U.uSkyHor.value.copy(D.hor); U.uGlow.value.copy(D.glow); U.uNight.value = D.night; U.uCloud.value = mood.cloud;
    const lum = D.hor.r * 0.3 + D.hor.g * 0.5 + D.hor.b * 0.2; U.uSkyHor.value.lerp(tc.copy(mood.tint).multiplyScalar(lum * 1.15), mood.k);
    U.uFog.value.set(0.00084 * D.fog * mood.fog, 1.3, 0.011, 0.95);
    U.uLightCol.value.copy(D.light).multiplyScalar(D.li / Math.PI); U.uSunCol.value.copy(D.light); U.uAmb.value.copy(D.hemi).multiplyScalar(D.hi / Math.PI);
    sun.color.copy(D.light); sun.intensity = D.li; hemi.color.copy(D.hemi); hemi.groundColor.copy(D.gnd); hemi.intensity = D.hi;
    scene.fog.color.copy(U.uSkyHor.value); scene.fog.density = U.uFog.value.x * 0.9;
    // сенките следват героя, прикрепени към текселите, за да не трептят
    const L = U.uLightDir.value, [size, ext] = SHADOW[q]; sun.target.position.copy(focus);
    if (size) { fwd.copy(L); right.crossVectors(Y, fwd).normalize(); up.crossVectors(fwd, right); const s = ext * 2 / size, a = focus.x * right.x + focus.y * right.y + focus.z * right.z, b = focus.x * up.x + focus.y * up.y + focus.z * up.z; sun.target.position.addScaledVector(right, Math.round(a / s) * s - a).addScaledVector(up, Math.round(b / s) * s - b); }
    sun.position.copy(sun.target.position).addScaledVector(L, 200); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  }
  const foc = new THREE.Vector3();
  return {
    update(dt, focus, timeMs) {
      foc.set(focus.x, focus.y ?? heightAt(focus.x, focus.z), focus.z); region = regionAt(foc.x, foc.z);
      U.uTime.value = (U.uTime.value + dt) % 36000; U.uFocus.value.copy(foc); U.uCam.value.copy(camera.position);
      light(foc, timeMs, dt); terrain.update(camera.position, q === 'low' ? 3 : 5); water.update(camera.position);
      flora.update(camera.position, foc, first);
      towns.update(camera.position, foc, first);
      fx.update(dt, foc, renderer);
      first = false;
    },
    setNodeAlive(id, alive) { flora.setAlive(id, alive); }, hitNode(id) { flora.hit(id); }, pickNode(ray, max = 30) { return flora.pick(ray, max); },
    setQuality, sun, hemi, terrain, flora, towns, uniforms: U,
  };
}
