import * as THREE from '../vendor/three-bundle.js';
import {
  SPAWN_POINT,
  OVUM_CENTER,
  OVUM_RADIUS,
  getChamberList,
  getCorridorList,
  sampleWorldSDF,
  sampleWorldNormal,
  sampleFlowCurrent,
  buildChemotaxisPath
} from './labyrinth.js';
import {
  createProtagonistHeadMaterial,
  createFlagellumMaterial,
  createRivalSwarmMaterial
} from './shaders.js';

/**
 * LIFE — Opalescent Protagonist Spermatozoon, Fluid Swimming Physics,
 * Bioluminescent Wake Ribbon, Chemotaxis Guidance Trail & 260-Sperm GPU Rival Swarm
 */

// ---------------------------------------------------------------------------
// 1. Sculpted Anatomical Spermatozoon Geometry Helpers
// ---------------------------------------------------------------------------

function createSpermHeadGeometry() {
  // Smooth anatomical human spermatozoon teardrop profile (front at -Z, neck at +Z)
  const pts = [];
  const segs = 22;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 = nose tip, 1 = neck base
    const z = -0.88 + t * 1.55;
    // Rounded ovoid front tapering gently into neck
    const r = Math.sin(Math.pow(t, 0.72) * Math.PI) * 0.48;
    pts.push(new THREE.Vector2(Math.max(0.002, r), z));
  }
  const geo = new THREE.LatheGeometry(pts, 28);
  // Rotate so Lathe Y axis aligns with -Z/+Z forward axis and flatten subtly top-to-bottom
  geo.rotateX(Math.PI * 0.5);
  geo.scale(1.0, 0.76, 1.0);
  geo.computeVertexNormals();
  return geo;
}

function createMidpieceHelixGeometry() {
  // Helical mitochondrial sheath wrapping behind head (z = 0.55 .. 1.35)
  const curvePts = [];
  const turns = 3.2;
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * Math.PI * 2 * turns;
    const rad = THREE.MathUtils.lerp(0.18, 0.085, t);
    curvePts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.85, 0.56 + t * 0.82));
  }
  const curve = new THREE.CatmullRomCurve3(curvePts);
  return new THREE.TubeGeometry(curve, 44, 0.055, 7, false);
}

/**
 * Dynamic tapered tubular flagellum updated in real time from traveling propulsion waves
 */
function createDynamicFlagellum(flagellumMat) {
  const segs = 26;
  const radial = 6;
  const vertCount = (segs + 1) * (radial + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = j / radial;
      if (i < segs && j < radial) {
        const a = idx;
        const b = idx + radial + 1;
        const c = b + 1;
        const d = a + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, flagellumMat);
  mesh.frustumCulled = false;

  const spineX = new Float32Array(segs + 1);
  const spineY = new Float32Array(segs + 1);
  const spineZ = new Float32Array(segs + 1);

  function updateWave(phase, ampScale, turnYaw, turnPitch) {
    const length = 5.4;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const env = Math.pow(t, 1.35);
      // Traveling propulsion wave down the flagellum + inertial curve from steering
      const w = phase - t * 8.2;
      spineX[i] = Math.sin(w) * 0.72 * env * ampScale - turnYaw * t * t * 1.85;
      spineY[i] = Math.cos(w * 0.92 + 0.6) * 0.34 * env * ampScale + turnPitch * t * t * 1.45;
      spineZ[i] = 1.28 + t * length;
    }

    const posAttr = geo.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const rad = Math.max(0.014, 0.115 * Math.pow(1.0 - t, 0.82));
      const cx = spineX[i];
      const cy = spineY[i];
      const cz = spineZ[i];
      for (let j = 0; j <= radial; j++) {
        const ang = (j / radial) * Math.PI * 2;
        const idx = (i * (radial + 1) + j) * 3;
        arr[idx] = cx + Math.cos(ang) * rad;
        arr[idx + 1] = cy + Math.sin(ang) * rad;
        arr[idx + 2] = cz;
      }
    }
    posAttr.needsUpdate = true;
  }

  return { mesh, updateWave };
}

/**
 * Ethereal Translucent Bioluminescent Wake Ribbon trailing behind the player (Become Screenshot #1!)
 */
function createWakeRibbon() {
  const trailLen = 36;
  const positions = new Float32Array(trailLen * 2 * 3);
  const uvs = new Float32Array(trailLen * 2 * 2);
  const indices = [];

  for (let i = 0; i < trailLen; i++) {
    const u = i / (trailLen - 1);
    uvs[i * 4] = u;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u;
    uvs[i * 4 + 3] = 1;
    if (i < trailLen - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uSurge: { value: 0 },
      uOpacity: { value: 1 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uSurge;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float along = pow(1.0 - vUv.x, 1.45) * smoothstep(0.0, 0.08, vUv.x);
        vec3 col = mix(vec3(0.32, 0.92, 0.96), vec3(1.0, 0.88, 0.56), uSurge * 0.65);
        float alpha = across * across * along * (0.34 + uSurge * 0.42) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const history = Array.from({ length: trailLen }, () => ({
    pos: SPAWN_POINT.clone(),
    right: new THREE.Vector3(1, 0, 0)
  }));
  let accum = 0;

  function reset(p) {
    for (const h of history) {
      h.pos.copy(p);
      h.right.set(1, 0, 0);
    }
  }

  function update(dt, tailAnchor, rightAxis, surge) {
    mat.uniforms.uSurge.value = surge;
    accum += dt;
    if (accum >= 0.018) {
      accum = 0;
      for (let i = trailLen - 1; i > 0; i--) {
        history[i].pos.copy(history[i - 1].pos);
        history[i].right.copy(history[i - 1].right);
      }
    }
    history[0].pos.copy(tailAnchor);
    history[0].right.copy(rightAxis);

    const arr = geo.attributes.position.array;
    const baseW = 0.24 + surge * 0.34;
    for (let i = 0; i < trailLen; i++) {
      const t = i / (trailLen - 1);
      const w = baseW * (1.0 - t * 0.78);
      const h = history[i];
      const idx = i * 6;
      arr[idx] = h.pos.x - h.right.x * w;
      arr[idx + 1] = h.pos.y - h.right.y * w;
      arr[idx + 2] = h.pos.z - h.right.z * w;
      arr[idx + 3] = h.pos.x + h.right.x * w;
      arr[idx + 4] = h.pos.y + h.right.y * w;
      arr[idx + 5] = h.pos.z + h.right.z * w;
    }
    geo.attributes.position.needsUpdate = true;
  }

  return { mesh, mat, reset, update };
}

// ---------------------------------------------------------------------------
// 2. Chemotaxis Golden Guidance Ribbon (Diegetic Pathfinding Toward the Egg!)
// ---------------------------------------------------------------------------

function createChemotaxisTrail(textures) {
  const count = 48;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 2.35,
    map: textures.cellSpark,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  let activeCurve = null;
  let elapsed = 999;
  const duration = 5.6;

  function trigger(startPos) {
    activeCurve = buildChemotaxisPath(startPos, 5);
    elapsed = 0;
  }

  function update(dt, time) {
    const pArr = geo.attributes.position.array;
    const cArr = geo.attributes.color.array;
    if (!activeCurve || elapsed >= duration) {
      points.visible = false;
      return;
    }
    points.visible = true;
    elapsed += dt;
    const lifeNorm = elapsed / duration;
    const fadeEnv = Math.sin(Math.min(1, lifeNorm) * Math.PI);
    const tmp = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const frac = i / count;
      // Wisps stream gracefully forward along the curve toward the Egg
      const u = (frac * 0.65 + lifeNorm * 0.72) % 1.0;
      activeCurve.getPoint(u, tmp);
      const swirl = 1.15 * Math.sin(u * Math.PI);
      const ang = time * 3.0 + i * 0.85;
      pArr[i * 3] = tmp.x + Math.cos(ang) * swirl;
      pArr[i * 3 + 1] = tmp.y + Math.sin(ang * 1.1) * swirl;
      pArr[i * 3 + 2] = tmp.z + Math.sin(ang * 0.7) * swirl * 0.4;

      const shimmer = 0.65 + 0.35 * Math.sin(time * 6.0 + i);
      const alpha = fadeEnv * shimmer * (1.0 - u * 0.35);
      cArr[i * 3] = 1.0 * alpha;
      cArr[i * 3 + 1] = 0.88 * alpha;
      cArr[i * 3 + 2] = 0.54 * alpha;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  return { points, trigger, update };
}

// ---------------------------------------------------------------------------
// 3. GPU-Instanced Rival Spermatozoa Swarm (260 Swimmers, 1 Draw Call!)
// ---------------------------------------------------------------------------

function createRivalGeometry() {
  // Single compact merged head + tapered tail mesh oriented facing -Z (tail along +Z)
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    let r;
    let z;
    if (t < 0.32) {
      const ht = t / 0.32;
      z = -0.65 + ht * 1.05;
      r = Math.sin(Math.pow(ht, 0.72) * Math.PI) * 0.34;
    } else {
      const tt = (t - 0.32) / 0.68;
      z = 0.40 + tt * 3.2;
      r = Math.max(0.015, 0.11 * (1.0 - tt * 0.88));
    }
    pts.push(new THREE.Vector2(Math.max(0.002, r), z));
  }
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateX(Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function createRivalSwarm(scene, sharedUniforms) {
  const count = 250;
  const geo = createRivalGeometry();
  const mat = createRivalSwarmMaterial(sharedUniforms);

  const phases = new Float32Array(count);
  const speeds = new Float32Array(count);
  const tints = new Float32Array(count * 3);

  const corridors = getCorridorList();
  // Weighted selection so the swarm is dense in Dawn Basin & Cathedrals,
  // thins dramatically in Cilia Gorge, and leaves ONLY YOU in the Ovum Sanctuary!
  const allowedCorridors = corridors.filter((c) => c.to <= 10);

  const palette = [
    new THREE.Color('#7be8e0'),
    new THREE.Color('#b6f5ea'),
    new THREE.Color('#97e0d0'),
    new THREE.Color('#f2e6cc'),
    new THREE.Color('#74d4e8')
  ];

  let seed = 918273;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const agents = [];
  for (let i = 0; i < count; i++) {
    // 55% in Dawn Basin / first threshold, 35% in Cathedrals, 10% in Cilia Gorge
    let cor;
    const tier = rand();
    if (tier < 0.42) {
      cor = allowedCorridors[Math.floor(rand() * 4)];
    } else if (tier < 0.85) {
      cor = allowedCorridors[Math.min(allowedCorridors.length - 1, 1 + Math.floor(rand() * 11))];
    } else {
      cor = allowedCorridors[Math.min(allowedCorridors.length - 1, 10 + Math.floor(rand() * (allowedCorridors.length - 10)))];
    }

    const col = palette[Math.floor(rand() * palette.length)];
    phases[i] = rand() * Math.PI * 2;
    speeds[i] = 0.65 + rand() * 0.85;
    tints[i * 3] = col.r;
    tints[i * 3 + 1] = col.g;
    tints[i * 3 + 2] = col.b;

    const tangent = new THREE.Vector3(1, 0, 0);
    if (Math.abs(cor.dir.dot(tangent)) > 0.9) tangent.set(0, 1, 0);
    const sideA = new THREE.Vector3().crossVectors(cor.dir, tangent).normalize();
    const sideB = new THREE.Vector3().crossVectors(cor.dir, sideA).normalize();
    const ang = rand() * Math.PI * 2;
    const rad = 1.5 + rand() * (cor.radius * 0.72);

    agents.push({
      cor,
      t: rand(),
      rate: (0.065 + rand() * 0.085) * (cor.from <= 1 ? 1.15 : 0.85),
      off: sideA.multiplyScalar(Math.cos(ang) * rad).addScaledVector(sideB, Math.sin(ang) * rad),
      wobblePhase: rand() * Math.PI * 2,
      scale: 0.72 + rand() * 0.36
    });
  }

  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
  geo.setAttribute('aSpeed', new THREE.InstancedBufferAttribute(speeds, 1));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 3));

  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;
  scene.add(inst);

  const dummy = new THREE.Object3D();
  const pos = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();

  function update(dt, time, playerPos) {
    // Smoothly fade rival swarm visibility once player approaches the final Sanctuary threshold
    const nearSanctuary = THREE.MathUtils.clamp((playerPos.z - (-335)) / 45, 0, 1);
    inst.visible = nearSanctuary > 0.02;
    if (!inst.visible) return;

    for (let i = 0; i < count; i++) {
      const a = agents[i];
      a.t += dt * a.rate;
      if (a.t > 1.0) a.t -= 1.0;

      const c = a.cor;
      const sx = Math.sin(time * 1.3 + a.wobblePhase + a.t * 6.0) * 1.5;
      const sy = Math.cos(time * 1.1 + a.wobblePhase + a.t * 5.0) * 1.1;

      pos.set(
        c.a.x + c.ab.x * a.t + a.off.x + sx,
        c.a.y + c.ab.y * a.t + a.off.y + sy,
        c.a.z + c.ab.z * a.t + a.off.z
      );

      // Gently peel aside if close to the player so player feels like the pack leader!
      const dx = pos.x - playerPos.x;
      const dy = pos.y - playerPos.y;
      const dz = pos.z - playerPos.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < 16.0 && dSq > 0.01) {
        const push = (4.0 - Math.sqrt(dSq)) * 0.45;
        pos.x += (dx / Math.sqrt(dSq)) * push;
        pos.y += (dy / Math.sqrt(dSq)) * push;
      }

      dummy.position.copy(pos);
      lookTarget.copy(pos).add(c.dir);
      // Slight lateral wiggle in heading
      lookTarget.x += Math.cos(time * 1.3 + a.wobblePhase) * 0.16;
      lookTarget.y -= Math.sin(time * 1.1 + a.wobblePhase) * 0.12;
      dummy.lookAt(lookTarget);
      // Note: geometry nose faces -Z, Object3D.lookAt points +Z at target -> rotate Y 180 deg!
      dummy.rotateY(Math.PI);
      const sc = a.scale * nearSanctuary;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  return { inst, update };
}

// ---------------------------------------------------------------------------
// 4. Master Protagonist Controller
// ---------------------------------------------------------------------------

export function createProtagonist(scene, sharedUniforms, textures) {
  const root = new THREE.Group();
  root.position.copy(SPAWN_POINT);
  scene.add(root);

  // Anatomical opalescent head
  const headMat = createProtagonistHeadMaterial(sharedUniforms);
  const headMesh = new THREE.Mesh(createSpermHeadGeometry(), headMat);
  root.add(headMesh);

  // Helical glowing mitochondrial midpiece
  const midMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#9ffaf5'),
    transparent: true,
    opacity: 0.92
  });
  const midMesh = new THREE.Mesh(createMidpieceHelixGeometry(), midMat);
  root.add(midMesh);

  // Soft opalescent aura halo sprite around protagonist head
  const auraSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: new THREE.Color('#7cf5f0'),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  auraSprite.scale.set(3.4, 3.4, 1);
  root.add(auraSprite);

  // Dynamic traveling-wave flagellum
  const flagellumMat = createFlagellumMaterial();
  const flagellum = createDynamicFlagellum(flagellumMat);
  root.add(flagellum.mesh);

  // Dynamic local light illuminating nearby organic arches & cilia
  const localLight = new THREE.PointLight('#8bf7f0', 2.4, 28, 1.6);
  localLight.position.set(0, 0.2, -0.3);
  root.add(localLight);

  // World-space silky cyan-gold wake ribbon
  const wake = createWakeRibbon();
  scene.add(wake.mesh);

  // World-space golden chemotaxis guidance ribbon
  const chemotaxis = createChemotaxisTrail(textures);
  scene.add(chemotaxis.points);

  // Physics & Navigation State
  const state = {
    pos: SPAWN_POINT.clone(),
    vel: new THREE.Vector3(0, 0, -6.0),
    yaw: 0,      // 0 = looking straight down -Z toward the Egg
    pitch: 0.03,
    roll: 0,
    yawRate: 0,
    pitchRate: 0,
    vitality: 1.0,       // 0..1 Surge ATP energy
    surgeBlend: 0.0,     // 0..1 smooth surge transition
    tailPhase: 0.0,
    hitFlash: 0.0,
    grazeCooldown: 0.0,
    pulseCooldown: 0.0,
    distanceSwum: 0.0,
    essenceCount: 0,
    speedBoostTimer: 0.0,
    frozenForFinale: false
  };

  const forward = new THREE.Vector3(0, 0, -1);
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const currentVec = new THREE.Vector3();
  const wallNorm = new THREE.Vector3();
  const tailAnchor = new THREE.Vector3();

  function reset() {
    state.pos.copy(SPAWN_POINT);
    state.vel.set(0, 0, -6.0);
    state.yaw = 0;
    state.pitch = 0.03;
    state.roll = 0;
    state.yawRate = 0;
    state.pitchRate = 0;
    state.vitality = 1.0;
    state.surgeBlend = 0;
    state.hitFlash = 0;
    state.grazeCooldown = 0;
    state.pulseCooldown = 0;
    state.distanceSwum = 0;
    state.essenceCount = 0;
    state.speedBoostTimer = 0;
    state.frozenForFinale = false;
    root.visible = true;
    wake.mesh.visible = true;
    wake.mat.uniforms.uOpacity.value = 1.0;
    root.position.copy(state.pos);
    wake.reset(state.pos);
  }

  function triggerPulse() {
    if (state.pulseCooldown > 0) return false;
    state.pulseCooldown = 3.2;
    chemotaxis.trigger(state.pos);
    return true;
  }

  function addEssence() {
    state.essenceCount++;
    state.vitality = Math.min(1.0, state.vitality + 0.34);
    state.speedBoostTimer = Math.max(state.speedBoostTimer, 2.2);
  }

  function applySentinelGraze(pushDir) {
    if (state.grazeCooldown > 0) return false;
    state.grazeCooldown = 1.35;
    state.hitFlash = 1.0;
    state.vitality = Math.max(0.18, state.vitality - 0.25);
    state.vel.addScaledVector(pushDir, 15.0);
    return true;
  }

  function applyVeilResistance(normalDir) {
    // Gentle cushion push back from unbroken fibrin veil so player feels it and presses Surge
    state.vel.addScaledVector(normalDir, 0.9);
  }

  function update(dt, time, input, inAcid) {
    state.grazeCooldown = Math.max(0, state.grazeCooldown - dt);
    state.pulseCooldown = Math.max(0, state.pulseCooldown - dt);
    state.hitFlash = Math.max(0, state.hitFlash - dt * 2.4);
    state.speedBoostTimer = Math.max(0, state.speedBoostTimer - dt);

    chemotaxis.update(dt, time);

    if (state.frozenForFinale) {
      // Gentle energetic tail wiggle during fertilization burrow!
      state.tailPhase += dt * (18.0 + state.surgeBlend * 14.0);
      flagellum.updateWave(state.tailPhase, 1.2, 0, 0);
      flagellumMat.uniforms.uTime.value = time;
      flagellumMat.uniforms.uSurge.value = state.surgeBlend;
      headMat.uniforms.uSurge.value = state.surgeBlend;
      wake.mat.uniforms.uOpacity.value = Math.max(0, wake.mat.uniforms.uOpacity.value - dt * 0.8);
      return { isSurging: state.surgeBlend > 0.2, forward, right };
    }

    // 1. Steering: buttery smooth yaw & pitch combining Keyboard + Mouse/Touch seamlessly
    const targetYawRate = -input.steerX * 1.95;
    const targetPitchRate = input.steerY * 1.48;
    state.yawRate += (targetYawRate - state.yawRate) * Math.min(1, dt * 7.5);
    state.pitchRate += (targetPitchRate - state.pitchRate) * Math.min(1, dt * 7.5);

    state.yaw += state.yawRate * dt;
    state.pitch = THREE.MathUtils.clamp(state.pitch + state.pitchRate * dt, -0.88, 0.88);
    // Soft self-leveling pitch tendency when player isn't actively pitching
    if (Math.abs(input.steerY) < 0.08) {
      state.pitch *= Math.pow(0.62, dt);
    }

    // Graceful cinema horizon banking into turns
    const targetRoll = THREE.MathUtils.clamp(-state.yawRate * 0.24, -0.34, 0.34);
    state.roll += (targetRoll - state.roll) * Math.min(1, dt * 5.5);

    // Compute local orthonormal basis from yaw & pitch
    const cosP = Math.cos(state.pitch);
    forward.set(
      -Math.sin(state.yaw) * cosP,
      Math.sin(state.pitch),
      -Math.cos(state.yaw) * cosP
    ).normalize();
    right.crossVectors(forward, up).normalize();

    // 2. Surge / ATP Energy Dynamics
    const wantsSurge = input.surge && state.vitality > 0.05;
    if (wantsSurge) {
      state.vitality = Math.max(0, state.vitality - dt * 0.28);
    } else {
      state.vitality = Math.min(1.0, state.vitality + dt * (inAcid ? 0.08 : 0.22));
    }
    const targetSurge = wantsSurge ? 1.0 : 0.0;
    state.surgeBlend += (targetSurge - state.surgeBlend) * Math.min(1, dt * 7.0);

    // 3. Swimming Thrust + Organic Biological Flow Currents
    // Natural gentle forward glide (6.5 u/s), active cruise (12.2 u/s), Surge (21.5 u/s)
    const boost = state.speedBoostTimer > 0 ? 2.8 : 0.0;
    const acidSlow = inAcid ? 0.62 : 1.0;
    let targetSpeed = 6.8;
    if (input.throttle > 0.05) targetSpeed = THREE.MathUtils.lerp(6.8, 12.6, input.throttle);
    else if (input.throttle < -0.05) targetSpeed = THREE.MathUtils.lerp(6.8, 2.2, -input.throttle);
    targetSpeed += state.surgeBlend * 9.5 + boost;
    targetSpeed *= acidSlow;

    // Sample local labyrinth fluid current
    sampleFlowCurrent(state.pos, time, currentVec);

    const desiredVel = forward.clone().multiplyScalar(targetSpeed).add(currentVec);
    state.vel.lerp(desiredVel, Math.min(1, dt * (3.8 + state.surgeBlend * 3.0)));

    // Advance position & track distance swum
    const stepX = state.vel.x * dt;
    const stepY = state.vel.y * dt;
    const stepZ = state.vel.z * dt;
    state.pos.x += stepX;
    state.pos.y += stepY;
    state.pos.z += stepZ;
    state.distanceSwum += Math.sqrt(stepX * stepX + stepY * stepY + stepZ * stepZ);

    // 4. Silky Smooth SDF Organic Wall Cushion Collision (zero snagging or clipping!)
    const margin = 2.4;
    const dWall = sampleWorldSDF(state.pos.x, state.pos.y, state.pos.z, true);
    if (dWall > -margin) {
      sampleWorldNormal(state.pos.x, state.pos.y, state.pos.z, wallNorm);
      // Push smoothly inward along -wallNorm
      const push = dWall + margin;
      state.pos.addScaledVector(wallNorm, -push * 0.92);
      // Remove outward velocity component so player glides tangentially along smooth curved tissue!
      const vOut = state.vel.dot(wallNorm);
      if (vOut > 0) {
        state.vel.addScaledVector(wallNorm, -vOut * 1.15);
      }
    }

    // 5. Update 3D Transform, Articulated Flagellum, Glowing Midpiece & Silky Wake
    root.position.copy(state.pos);
    const euler = new THREE.Euler(state.pitch, state.yaw, state.roll, 'YXZ');
    root.quaternion.setFromEuler(euler);

    const speedRatio = THREE.MathUtils.clamp(state.vel.length() / 18.0, 0.3, 1.5);
    state.tailPhase += dt * (9.5 + speedRatio * 10.5 + state.surgeBlend * 11.0);
    flagellum.updateWave(
      state.tailPhase,
      0.8 + state.surgeBlend * 0.45,
      state.yawRate * 0.45,
      state.pitchRate * 0.45
    );

    headMat.uniforms.uSurge.value = state.surgeBlend;
    headMat.uniforms.uVitality.value = state.vitality;
    headMat.uniforms.uHitFlash.value = state.hitFlash;

    flagellumMat.uniforms.uTime.value = time;
    flagellumMat.uniforms.uSurge.value = state.surgeBlend;
    flagellumMat.uniforms.uVitality.value = state.vitality;

    midMat.color.setRGB(
      THREE.MathUtils.lerp(0.55, 1.0, state.surgeBlend),
      THREE.MathUtils.lerp(0.98, 0.92, state.surgeBlend),
      THREE.MathUtils.lerp(0.96, 0.58, state.surgeBlend)
    );
    localLight.color.copy(midMat.color);
    localLight.intensity = 2.2 + state.surgeBlend * 2.4;

    auraSprite.scale.setScalar(3.3 + state.surgeBlend * 1.8 + Math.sin(time * 4.0) * 0.2);
    auraSprite.material.opacity = 0.36 + state.surgeBlend * 0.3;

    // Anchor wake ribbon right behind the helical midpiece
    tailAnchor.set(0, 0, 1.35).applyQuaternion(root.quaternion).add(state.pos);
    wake.update(dt, tailAnchor, right, state.surgeBlend);

    // Distance to Egg for proximity warmth
    const distToEgg = Math.max(0, state.pos.distanceTo(OVUM_CENTER) - OVUM_RADIUS);

    return {
      isSurging: state.surgeBlend > 0.25,
      distToEgg,
      forward,
      right
    };
  }

  return {
    root,
    state,
    wake,
    headMat,
    flagellumMat,
    reset,
    triggerPulse,
    addEssence,
    applySentinelGraze,
    applyVeilResistance,
    setVisible(v) {
      root.visible = v;
      wake.mesh.visible = v;
    },
    update
  };
}
