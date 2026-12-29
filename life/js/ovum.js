import * as THREE from '../vendor/three-bundle.js';
import { OVUM_CENTER, OVUM_RADIUS } from './labyrinth.js?v=9';
import { createOvumCoreMaterial, createZonaPellucidaMaterial } from './shaders.js?v=9';

/**
 * LIFE — The Sanctuary of the Ovum & Interactive Fertilization Finale
 *
 * Renders the colossal radiant human Ovum:
 *   - Swirling golden-amber Ooplasm core & warm maternal pronucleus
 *   - Opalescent iridescent Zona Pellucida shell with elastic contact dimple & Zinc Spark shockwave
 *   - 180 physically-parting Corona Radiata cumulus cells
 *   - 260-particle Zinc Spark radial fireworks burst at the exact moment of conception!
 */

export function createOvumSystem(scene, sharedUniforms, textures) {
  const group = new THREE.Group();
  group.position.copy(OVUM_CENTER);
  scene.add(group);

  // 1. Radiant Ooplasm Inner Core
  const coreMat = createOvumCoreMaterial(sharedUniforms);
  const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(OVUM_RADIUS * 0.89, 48, 36), coreMat);
  group.add(coreMesh);

  // 2. Opalescent Iridescent Zona Pellucida Shell
  const zonaMat = createZonaPellucidaMaterial(sharedUniforms);
  const zonaMesh = new THREE.Mesh(new THREE.SphereGeometry(OVUM_RADIUS, 54, 40), zonaMat);
  group.add(zonaMesh);

  // 3. Soft Volumetric Cathedral Back-Glow Halos behind the Egg
  const outerHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: new THREE.Color('#ffd68a'),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  outerHalo.scale.set(OVUM_RADIUS * 5.2, OVUM_RADIUS * 5.2, 1);
  group.add(outerHalo);

  const innerHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.cellSpark,
      color: new THREE.Color('#fff1c7'),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  innerHalo.scale.set(OVUM_RADIUS * 3.1, OVUM_RADIUS * 3.1, 1);
  group.add(innerHalo);

  // 4. 180 Smooth Opalescent Translucent Corona Radiata Cumulus Cells (InstancedMesh)
  const cellCount = 180;
  const cellGeo = new THREE.SphereGeometry(1.0, 18, 14);
  const cellMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 2.1);
        // Delicate translucent backlit golden-pearl living cell membrane!
        vec3 core = vec3(0.95, 0.64, 0.34);
        vec3 rim  = vec3(1.0, 0.92, 0.72);
        vec3 col = mix(core, rim, fresnel * 0.75 + pow(ndv, 3.0) * 0.25);
        float alpha = clamp(0.18 + fresnel * 0.56 + pow(ndv, 4.0) * 0.24, 0.0, 0.78);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const coronaInst = new THREE.InstancedMesh(cellGeo, cellMat, cellCount);
  group.add(coronaInst);

  let seed = 202612;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Golden-angle Fibonacci distribution around spherical corona shell
  const coronaCells = [];
  for (let i = 0; i < cellCount; i++) {
    const y = 1 - (i / (cellCount - 1)) * 2;
    const radAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * 2.399963229728653;
    const baseDir = new THREE.Vector3(Math.cos(theta) * radAtY, y, Math.sin(theta) * radAtY);
    const orbitR = OVUM_RADIUS + 1.85 + rand() * 5.2;
    coronaCells.push({
      baseDir,
      orbitR,
      pos: baseDir.clone().multiplyScalar(orbitR),
      scale: 0.46 + rand() * 0.56,
      phase: rand() * Math.PI * 2,
      orbitSpeed: (0.06 + rand() * 0.08) * (rand() > 0.5 ? 1 : -1)
    });
  }

  // 5. Zinc Spark Radial Fireworks Particle Ring (260 incandescent golden sparks!)
  const sparkCount = 260;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkCol = new Float32Array(sparkCount * 3);
  const sparkDirs = [];
  const sparkSpeeds = [];
  for (let i = 0; i < sparkCount; i++) {
    const y = 1 - (i / (sparkCount - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = i * 2.399963 + rand() * 0.4;
    sparkDirs.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
    sparkSpeeds.push(14.0 + rand() * 24.0);
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 2.8,
    map: textures.cellSpark,
    vertexColors: true,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.visible = false;
  group.add(sparkPoints);

  // Interactive Fertilization State
  const state = {
    phase: 'waiting', // 'waiting' | 'docked' | 'spark' | 'complete'
    fertilizeProgress: 0,
    sparkTimer: 0,
    contactDir: new THREE.Vector3(0, 0, 1),
    whiteFlash: 0
  };

  const dummy = new THREE.Object3D();
  const localPlayer = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  const pushVec = new THREE.Vector3();

  function reset() {
    state.phase = 'waiting';
    state.fertilizeProgress = 0;
    state.sparkTimer = 0;
    state.whiteFlash = 0;
    state.contactDir.set(0, 0, 1);
    coreMat.uniforms.uFertilize.value = 0;
    coreMat.uniforms.uSpark.value = 0;
    zonaMat.uniforms.uFertilize.value = 0;
    zonaMat.uniforms.uSparkWave.value = -1;
    sparkPoints.visible = false;
    group.visible = true;
  }

  function update(dt, time, protagonist, input, callbacks) {
    if (!group.visible) return state;

    // Gentle living rotation of the celestial Ovum
    coreMesh.rotation.y = time * 0.07;
    const hb = sharedUniforms.uHeartbeat.value;
    outerHalo.scale.setScalar(OVUM_RADIUS * (4.6 + hb * 0.38 + state.fertilizeProgress * 1.1));
    innerHalo.scale.setScalar(OVUM_RADIUS * (2.6 + hb * 0.30 + state.fertilizeProgress * 1.3));
    innerHalo.material.opacity = 0.32 + state.fertilizeProgress * 0.35 + (state.phase === 'spark' ? 0.5 : 0);

    // Compute player position in Ovum local space
    localPlayer.copy(protagonist.state.pos).sub(OVUM_CENTER);
    const dist = localPlayer.length();

    // Update 180 physically-parting Corona Radiata cells
    for (let i = 0; i < cellCount; i++) {
      const c = coronaCells[i];
      const ang = time * c.orbitSpeed;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const bx = c.baseDir.x * cosA - c.baseDir.z * sinA;
      const bz = c.baseDir.x * sinA + c.baseDir.z * cosA;
      const breath = c.orbitR + Math.sin(time * 1.3 + c.phase) * 0.65;

      tmpTarget.set(bx * breath, c.baseDir.y * breath, bz * breath);

      // Part smoothly aside like luminous lotus petals around the protagonist!
      pushVec.copy(tmpTarget).sub(localPlayer);
      const pd = pushVec.length();
      if (pd < 8.5 && pd > 0.01) {
        const pushAmt = Math.pow(1.0 - pd / 8.5, 1.5) * 5.6;
        tmpTarget.addScaledVector(pushVec.divideScalar(pd), pushAmt);
      }

      if (state.phase === 'spark') {
        tmpTarget.multiplyScalar(1.0 + state.sparkTimer * 0.38);
      }

      c.pos.lerp(tmpTarget, Math.min(1, dt * 4.5));
      dummy.position.copy(c.pos);
      const sc = c.scale * (1.0 + Math.sin(time * 2.1 + c.phase) * 0.12);
      dummy.scale.setScalar(sc);
      dummy.rotation.set(time * 0.3 + c.phase, time * 0.25, c.phase);
      dummy.updateMatrix();
      coronaInst.setMatrixAt(i, dummy.matrix);
    }
    coronaInst.instanceMatrix.needsUpdate = true;

    // Fertilization State Machine
    if (state.phase === 'waiting') {
      if (dist <= OVUM_RADIUS + 2.65) {
        state.phase = 'docked';
        state.contactDir.copy(localPlayer).normalize();
        protagonist.state.frozenForFinale = true;
        zonaMat.uniforms.uImpactDir.value.copy(state.contactDir);
        callbacks.onDock?.();
      }
    } else if (state.phase === 'docked') {
      const pressing = input.surge || input.throttle > 0.15;
      const rate = pressing ? 0.44 : -0.05;
      state.fertilizeProgress = THREE.MathUtils.clamp(state.fertilizeProgress + rate * dt, 0.02, 1.0);

      protagonist.state.surgeBlend = THREE.MathUtils.lerp(
        protagonist.state.surgeBlend,
        pressing ? 1.0 : 0.25,
        Math.min(1, dt * 6.0)
      );

      // Tenderly burrow the sperm head into the dimpling Zona Pellucida
      const burrowR = THREE.MathUtils.lerp(OVUM_RADIUS + 1.1, OVUM_RADIUS - 2.3, state.fertilizeProgress);
      protagonist.state.pos.copy(OVUM_CENTER).addScaledVector(state.contactDir, burrowR);
      protagonist.root.position.copy(protagonist.state.pos);
      // Orient sperm head facing directly inward toward Ovum center
      const lookMat = new THREE.Matrix4().lookAt(protagonist.state.pos, OVUM_CENTER, new THREE.Vector3(0, 1, 0));
      protagonist.root.quaternion.setFromRotationMatrix(lookMat);

      coreMat.uniforms.uFertilize.value = state.fertilizeProgress;
      zonaMat.uniforms.uFertilize.value = state.fertilizeProgress;
      callbacks.onFertilizeProgress?.(state.fertilizeProgress, pressing);

      if (state.fertilizeProgress >= 1.0) {
        // CONCEPTION — IGNITE THE HUMAN ZINC SPARK!
        state.phase = 'spark';
        state.sparkTimer = 0;
        sparkPoints.visible = true;
        protagonist.setVisible(false);
        callbacks.onConception?.();
      }
    } else if (state.phase === 'spark') {
      state.sparkTimer += dt;
      const t = state.sparkTimer;

      // Incandescent shockwave sweeping from contact pole to far side of the Egg!
      zonaMat.uniforms.uSparkWave.value = t * 0.72;
      coreMat.uniforms.uSpark.value = Math.sin(Math.min(1, t / 1.8) * Math.PI);

      // Animate 260 Zinc Spark golden fireworks radiating cleanly outward!
      const pArr = sparkGeo.attributes.position.array;
      const cArr = sparkGeo.attributes.color.array;
      const sparkAlpha = Math.sin(Math.min(1, t / 2.6) * Math.PI);
      sparkMat.opacity = Math.max(0, sparkAlpha);
      for (let i = 0; i < sparkCount; i++) {
        const d = sparkDirs[i];
        const r = OVUM_RADIUS + sparkSpeeds[i] * Math.pow(t, 0.75);
        pArr[i * 3] = d.x * r;
        pArr[i * 3 + 1] = d.y * r;
        pArr[i * 3 + 2] = d.z * r;
        cArr[i * 3] = 1.0;
        cArr[i * 3 + 1] = 0.92;
        cArr[i * 3 + 2] = 0.65;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      sparkGeo.attributes.color.needsUpdate = true;

      // Smooth warm white-gold crescendo flash dissolving into Act V Timelapse!
      state.whiteFlash = THREE.MathUtils.smoothstep(t, 1.55, 2.75);

      if (t >= 2.85) {
        state.phase = 'complete';
        group.visible = false;
        callbacks.onStartTimelapse?.();
      }
    }

    return state;
  }

  return {
    group,
    state,
    reset,
    update
  };
}
