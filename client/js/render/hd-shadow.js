// Каскадни сенки за „високо" (2) и „ултра" (3): близката карта е остра, далечната стига градовете. Важи за всички материали на three, без те да се пипат:
// каскадите са насочени светлини без цвят, а шейдърът избира картата по мястото на точката.
import * as THREE from 'three';

const C = THREE.ShaderChunk, OLD = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
if (!C.lights_fragment_begin.includes(OLD)) console.warn('[сенки] непознат three: каскадите са изключени');
else {
  C.lights_fragment_begin = C.lights_fragment_begin.replace(OLD, /* glsl */`#if defined( RE_Direct ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  getDirectionalLightInfo( directionalLights[ 0 ], directLight ); if ( receiveShadow ) directLight.color *= cascadeShadow();
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#elif ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`);
  const one = (i) => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
  const edge = (i) => `max( abs( vDirectionalShadowCoord[ ${i} ].x - 0.5 ), abs( vDirectionalShadowCoord[ ${i} ].y - 0.5 ) ) * 2.0`;
  C.shadowmap_pars_fragment += /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
float cascadeShadow() {
  float e = ${edge(0)}, s = 1.0, k = smoothstep( 0.84, 0.98, e ); if ( k < 1.0 ) s = ${one(0)}; if ( k <= 0.0 ) return s;
  float e1 = ${edge(1)}, k1 = smoothstep( 0.84, 0.98, e1 ), s1 = 1.0; if ( k1 < 1.0 ) s1 = ${one(1)};
  #if NUM_DIR_LIGHT_SHADOWS > 2
    if ( k1 > 0.0 ) { float s2 = mix( ${one(2)}, 1.0, smoothstep( 0.8, 0.98, ${edge(2)} ) ); s1 = mix( s1, s2, k1 ); }
  #else
    s1 = mix( s1, 1.0, k1 );
  #endif
  return mix( s, s1, k );
}
#endif`;
}
/** [резолюция, полуширина в метри, отместване по нормалата, на колко кадъра се рисува] */
const CASCADES = { high: [[2048, 20, 0.022, 1], [2048, 78, 0.07, 1]], ultra: [[3072, 18, 0.014, 1], [3072, 76, 0.05, 1], [2048, 270, 0.24, 5]] };

export function createCascades(scene, sun) {
  const lights = [sun], right = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), last = []; let set = null, tick = 0;
  for (let i = 0; i < 2; i++) { const l = new THREE.DirectionalLight(0x000000, 0); l.visible = false; l.name = 'каскада'; scene.add(l, l.target); lights.push(l); }
  return {
    /** Средната каскада (76 м) за обемната светлина; null, ако нивото няма такава. */
    volume: () => (set?.length > 2 && lights[1].shadow.map?.depthTexture ? lights[1].shadow : null),
    /** Връща true, ако нивото ползва каскади; иначе слънцето остава с една обикновена карта. */
    setQuality(q) {
      set = CASCADES[q] || null; tick = 0; lights.forEach((l, i) => {
        const c = set?.[i], s = l.shadow; if (i) { l.visible = l.castShadow = !!c; } s.autoUpdate = true; if (!c) { if (i) { s.map?.dispose(); s.map = null; } return; }
        s.map?.dispose(); s.map = null; s.mapSize.set(c[0], c[0]); const k = s.camera, far = c[1] > 200 ? 900 : 420; k.left = k.bottom = -c[1]; k.right = k.top = c[1]; k.near = 1; k.far = far; k.updateProjectionMatrix();
        s.bias = -(0.012 + c[1] / c[0] * 0.9) / far; s.normalBias = c[2]; s.radius = [1.6, 1.9, 1.6][i]; s.autoUpdate = c[3] === 1; s.needsUpdate = true; }); return !!set;
    },
    /** Каскадите следват героя, закачени за текселите си, за да не трептят. */
    update(focus, L) {
      if (!set) return false; right.crossVectors(Y, L).normalize(); up.crossVectors(L, right); tick++;
      set.forEach(([size, ext, , every], i) => { const l = lights[i], p = l.target.position; if (every > 1) { if (tick % every && last[i] && last[i].distanceToSquared(focus) < 400) return; l.shadow.needsUpdate = true; (last[i] ??= new THREE.Vector3()).copy(focus); }
        const s = ext * 2 / size, a = focus.dot(right), b = focus.dot(up); p.copy(focus).addScaledVector(right, Math.round(a / s) * s - a).addScaledVector(up, Math.round(b / s) * s - b); l.position.copy(p).addScaledVector(L, ext > 200 ? 450 : 200); l.target.updateMatrixWorld(); l.updateMatrixWorld(); }); return true;
    },
  };
}
