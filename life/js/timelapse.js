import * as THREE from '../vendor/three-bundle.js';
import { createEmbryoSkinMaterial } from './shaders.js?v=9';
import { buildSculptedEmbryoGeometry, buildSculptedBabyGeometry } from './sculpt.js?v=9';

/**
 * LIFE — Act V: Interactive Vibrant 3D Timelapse, Birth & First-Person Finale
 *
 * Snappy, vibrant, lively ~25s interactive sequence with 5 distinct tactile micro-interactions:
 *   00.0–05.6s : Day 1      — Pronuclei Dance & Rapid Tap-to-Split Mitosis (1->2->4->16->32)
 *   05.6–11.4s : Week 6     — Luminous Translucent Embryo & Rhythm Heartbeat Pulse (3 beats)
 *   11.4–16.4s : Week 28    — Lively Curled 3D Baby & Elastic Swipe-to-Kick Womb Wave
 *   16.4–20.6s : Week 40    — Vibrant Aurora Birth Passage & Hold-to-Push Warp Surge
 *   20.6–23.0s : Moment Zero— Double-Blink Eyelid Reveal -> 0.001x Bullet-Time Cry/Shit/Piss POV!
 */

// ---------------------------------------------------------------------------
// Custom Iridescent Soap-Bubble Fresnel Membrane Shell (Mitosis / Zona)
// ---------------------------------------------------------------------------

function createCrystalShellMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uPulse: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 p = position * (1.0 + uPulse * 0.08 + sin(position.y * 2.2 + uTime * 3.0) * 0.018);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uPulse;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 2.2) * smoothstep(0.0, 0.22, ndv);
        float irid = 0.5 + 0.5 * sin(uTime * 1.8 + ndv * 7.5 + vWorldPos.y * 0.7);
        vec3 colA = vec3(0.45, 0.94, 0.98);
        vec3 colB = vec3(1.00, 0.68, 0.84);
        vec3 colC = vec3(1.00, 0.86, 0.48);
        vec3 col = mix(mix(colA, colB, irid), colC, pow(1.0 - ndv, 1.6) * 0.55 + uPulse * 0.45);
        float alpha = (0.05 + fresnel * (0.58 + uPulse * 0.28)) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

/**
 * Custom Vibrant Opalescent Blastomere Cell Shader with warm luminous nucleus & iridescent rim!
 */
function createBlastomereMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uBurst: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uBurst;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(0.42, 0.75, 0.52));
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 2.2);
        float diff = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);

        float coreGlow = pow(ndv, 2.8);
        float shift = 0.5 + 0.5 * sin(uTime * 2.2 + vWorldPos.x * 0.8 + vWorldPos.y * 0.6);
        vec3 outerShell = mix(vec3(0.84, 0.44, 0.58), vec3(0.54, 0.68, 0.90), shift * 0.35);
        vec3 innerNucleus = vec3(1.00, 0.82, 0.38);
        vec3 rimTint = mix(vec3(0.56, 0.96, 0.98), vec3(1.0, 0.86, 0.56), shift);
        vec3 col = outerShell * (0.34 + diff * 0.68) + innerNucleus * coreGlow * (0.64 + uBurst * 0.45);
        col += rimTint * fresnel * (0.68 + uBurst * 0.42);
        gl_FragColor = vec4(col, clamp((0.86 + fresnel * 0.14) * uOpacity, 0.0, 1.0));
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 1. Stage 1: Vibrant Pronuclei Dance & Live Tap-to-Split Mitosis (1->32 Cells)
// ---------------------------------------------------------------------------

function buildCellularStage(textures) {
  const group = new THREE.Group();

  const shellMat = createCrystalShellMaterial();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(4.85, 42, 32), shellMat);
  group.add(shell);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: new THREE.Color('#ff9d66'),
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  halo.scale.set(15.2, 15.2, 1);
  group.add(halo);

  // Expanding mitosis shockwave ring + radial sparkles popping on every tap!
  const splitRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#7cf6ff'),
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const splitRing = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.48, 48), splitRingMat);
  splitRing.visible = false;
  group.add(splitRing);

  const sparkCount = 42;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkDirs = Array.from({ length: sparkCount }, () => {
    const a = Math.random() * Math.PI * 2;
    const u = Math.random() * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - u * u));
    return new THREE.Vector3(Math.cos(a) * r, u, Math.sin(a) * r);
  });
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 1.05,
    map: textures.cellSpark,
    color: '#ffe89c',
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const sparkPts = new THREE.Points(sparkGeo, sparkMat);
  group.add(sparkPts);

  // Two lively spiraling Pronuclei (paternal electric aqua-pearl & maternal warm coral-gold)
  const pronucleusGroup = new THREE.Group();
  const patMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.92, 28, 22),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#66f7f2'), transparent: true, opacity: 0.96 })
  );
  const patGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: textures.cellSpark, color: '#48f0ec', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  patGlow.scale.set(4.5, 4.5, 1);
  patMesh.add(patGlow);

  const matMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.06, 28, 22),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffbe66'), transparent: true, opacity: 0.96 })
  );
  const matGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: textures.cellSpark, color: '#ff8e52', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  matGlow.scale.set(4.8, 4.8, 1);
  matMesh.add(matGlow);

  pronucleusGroup.add(patMesh, matMesh);
  group.add(pronucleusGroup);

  // 32 vibrant opalescent blastomeres driven live by user taps (1->2->4->16->32)!
  const cellMat = createBlastomereMaterial();
  const cellGeo = new THREE.SphereGeometry(1.0, 26, 20);
  const cells = [];
  const blastocystTargets = [];
  const morulaTargets = [];

  for (let i = 0; i < 32; i++) {
    const m = new THREE.Mesh(cellGeo, cellMat);
    m.visible = false;
    group.add(m);
    cells.push(m);

    if (i < 26) {
      const y = 1 - (i / 25) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = i * 2.399963;
      blastocystTargets.push(new THREE.Vector3(Math.cos(th) * r * 3.15, y * 3.15, Math.sin(th) * r * 3.15));
    } else {
      const k = i - 26;
      const a = (k / 6) * Math.PI * 2;
      blastocystTargets.push(new THREE.Vector3(Math.cos(a) * 0.88, 1.25 + (k % 2) * 0.42, Math.sin(a) * 0.88));
    }

    const layer = i < 4 ? 0.72 : (i < 16 ? 1.56 : 2.18);
    const y2 = 1 - ((i + 0.5) / 32) * 2;
    const r2 = Math.sqrt(Math.max(0, 1 - y2 * y2));
    const th2 = i * 2.399963 + 0.5;
    morulaTargets.push(new THREE.Vector3(Math.cos(th2) * r2 * layer, y2 * layer, Math.sin(th2) * r2 * layer));
  }

  const targets2 = [new THREE.Vector3(-1.32, 0.14, 0), new THREE.Vector3(1.32, -0.14, 0)];
  const targets4 = [
    new THREE.Vector3(-1.14, 0.90, 0.62),
    new THREE.Vector3(1.14, 0.90, -0.62),
    new THREE.Vector3(-0.74, -1.04, -0.88),
    new THREE.Vector3(0.74, -1.04, 0.88)
  ];

  // Smooth spring-interpolated division stage (0 -> 4)
  let smoothLevel = 0;

  function update(t, time, splitLevel, burstPulse, camera) {
    if (t > 6.4) {
      group.visible = false;
      return;
    }
    group.visible = true;
    smoothLevel += (splitLevel - smoothLevel) * 0.18;

    group.rotation.y = time * (0.36 + burstPulse * 0.75);
    group.rotation.z = Math.sin(time * 0.75) * 0.14;

    const fadeOut = 1.0 - THREE.MathUtils.smoothstep(t, 4.3, 6.1);
    shellMat.uniforms.uTime.value = time;
    shellMat.uniforms.uOpacity.value = fadeOut;
    shellMat.uniforms.uPulse.value = burstPulse;
    cellMat.uniforms.uTime.value = time;
    cellMat.uniforms.uOpacity.value = fadeOut;
    cellMat.uniforms.uBurst.value = burstPulse;
    halo.material.opacity = (0.34 + burstPulse * 0.34) * fadeOut;

    // Pop mitosis burst ring + sparkles on each tap!
    if (burstPulse > 0.01) {
      const bp = 1.0 - burstPulse;
      splitRing.visible = true;
      splitRing.scale.setScalar(1.1 + bp * 5.2);
      splitRingMat.opacity = Math.sin(bp * Math.PI) * 0.72 * fadeOut;
      splitRingMat.color.set(splitLevel % 2 === 1 ? '#72f8ff' : '#ffd872');
      if (camera) splitRing.lookAt(camera.position);

      sparkMat.opacity = Math.sin(bp * Math.PI) * 0.9 * fadeOut;
      const arr = sparkGeo.attributes.position.array;
      for (let i = 0; i < sparkCount; i++) {
        const d = sparkDirs[i];
        const dist = 0.8 + bp * 5.6;
        arr[i * 3] = d.x * dist;
        arr[i * 3 + 1] = d.y * dist;
        arr[i * 3 + 2] = d.z * dist;
      }
      sparkGeo.attributes.position.needsUpdate = true;
    } else {
      splitRing.visible = false;
      sparkMat.opacity = 0;
    }

    // Fast energetic pronuclei spiral fusion (0.0 -> 1.7s)!
    if (t < 1.68 && splitLevel === 0) {
      pronucleusGroup.visible = true;
      const fuse = THREE.MathUtils.smoothstep(t, 0.08, 1.55);
      const rad = THREE.MathUtils.lerp(2.75, 0.0, Math.pow(fuse, 1.35));
      const ang = t * (4.2 + fuse * 7.5);
      patMesh.position.set(Math.cos(ang) * rad, Math.sin(ang * 0.8) * rad * 0.38, Math.sin(ang) * rad);
      matMesh.position.set(-Math.cos(ang) * rad, -Math.sin(ang * 0.8) * rad * 0.38, -Math.sin(ang) * rad);

      const postFuse = THREE.MathUtils.smoothstep(t, 1.30, 1.68);
      patMesh.visible = postFuse < 0.85;
      matMesh.visible = postFuse < 0.85;

      for (let i = 0; i < 32; i++) cells[i].visible = i === 0 && postFuse > 0.1;
      if (cells[0].visible) {
        cells[0].position.set(0, 0, 0);
        const s = THREE.MathUtils.lerp(1.3, 2.25, postFuse);
        cells[0].scale.set(s, s, s);
      }
      return;
    }

    pronucleusGroup.visible = false;
    const bounce = 1.0 + Math.sin(burstPulse * Math.PI) * 0.24;

    if (smoothLevel < 0.08) {
      // Waiting for Tap 1 — lively breathing single zygote!
      for (let i = 0; i < 32; i++) cells[i].visible = i === 0;
      const pulse = 2.18 + Math.sin(time * 4.4) * 0.12;
      cells[0].position.set(0, Math.sin(time * 2.4) * 0.12, 0);
      cells[0].scale.set(pulse * (1 + Math.sin(time * 4.4) * 0.04), pulse, pulse);
    } else if (smoothLevel < 1.15) {
      // Tap 1: 1 -> 2 joyful cells!
      const p = THREE.MathUtils.clamp(smoothLevel, 0, 1);
      for (let i = 0; i < 32; i++) cells[i].visible = i < 2;
      for (let i = 0; i < 2; i++) {
        cells[i].position.copy(targets2[i]).multiplyScalar(p);
        const r = THREE.MathUtils.lerp(2.2, 1.62, p) * bounce;
        cells[i].scale.set(r, r * (1.0 + Math.sin(time * 4 + i) * 0.05), r);
      }
    } else if (smoothLevel < 2.15) {
      // Tap 2: 2 -> 4 tumbling cells!
      const p = THREE.MathUtils.clamp(smoothLevel - 1.0, 0, 1);
      for (let i = 0; i < 32; i++) cells[i].visible = i < 4;
      for (let i = 0; i < 4; i++) {
        cells[i].position.lerpVectors(targets2[i % 2], targets4[i], p);
        cells[i].scale.setScalar(THREE.MathUtils.lerp(1.58, 1.32, p) * bounce);
      }
    } else if (smoothLevel < 3.15) {
      // Tap 3: 4 -> 16 iridescent morula berry!
      const p = THREE.MathUtils.clamp(smoothLevel - 2.0, 0, 1);
      for (let i = 0; i < 32; i++) {
        cells[i].visible = i < 16;
        if (i < 16) {
          cells[i].position.lerpVectors(targets4[i % 4], morulaTargets[i], p);
          cells[i].scale.setScalar(THREE.MathUtils.lerp(1.26, 0.94, p) * bounce);
        }
      }
    } else {
      // Tap 4: 16 -> 32 radiant expanding Blastocyst supernova!
      const p = THREE.MathUtils.clamp(smoothLevel - 3.0, 0, 1);
      for (let i = 0; i < 32; i++) {
        cells[i].visible = true;
        cells[i].position.lerpVectors(morulaTargets[i], blastocystTargets[i], p);
        const r = THREE.MathUtils.lerp(0.92, i < 26 ? 0.72 : 0.80, p) * bounce * (0.68 + 0.32 * fadeOut);
        cells[i].scale.setScalar(r);
      }
    }
  }

  return { group, update, reset: () => { smoothLevel = 0; } };
}

// ---------------------------------------------------------------------------
// Braided Double-Helix Umbilical Cord Builder (never crosses face!)
// ---------------------------------------------------------------------------

function buildBraidedUmbilicalCord(basePoints, radius = 0.16) {
  const group = new THREE.Group();
  const baseCurve = new THREE.CatmullRomCurve3(basePoints);
  const steps = 68;
  const frames = baseCurve.computeFrenetFrames(steps, false);

  const cordMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(0.45, 0.75, 0.5));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);
        float diff = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
        float pulse = pow(0.5 + 0.5 * sin(vUv.x * 16.0 + uTime * 5.2), 3.6);
        vec3 col = mix(vec3(0.62, 0.28, 0.38), vec3(1.0, 0.78, 0.60), diff * 0.68 + fresnel * 0.35);
        col += vec3(1.0, 0.84, 0.44) * pulse * 0.68;
        float fadeEnd = 1.0 - smoothstep(0.42, 0.92, vUv.x);
        gl_FragColor = vec4(col, (0.64 + fresnel * 0.34) * fadeEnd * uOpacity);
      }
    `
  });

  const outerGeo = new THREE.TubeGeometry(baseCurve, 64, radius, 12, false);
  const outerMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: 0.24 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float fadeEnd = 1.0 - smoothstep(0.42, 0.92, vUv.x);
        gl_FragColor = vec4(0.96, 0.74, 0.68, uOpacity * fadeEnd);
      }
    `
  });
  group.add(new THREE.Mesh(outerGeo, outerMat));

  const p = new THREE.Vector3();
  for (let strand = 0; strand < 2; strand++) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      baseCurve.getPointAt(t, p);
      const ang = t * Math.PI * 16 + strand * Math.PI;
      const off = radius * 0.52;
      const vx = p.x + (frames.normals[i].x * Math.cos(ang) + frames.binormals[i].x * Math.sin(ang)) * off;
      const vy = p.y + (frames.normals[i].y * Math.cos(ang) + frames.binormals[i].y * Math.sin(ang)) * off;
      const vz = p.z + (frames.normals[i].z * Math.cos(ang) + frames.binormals[i].z * Math.sin(ang)) * off;
      pts.push(new THREE.Vector3(vx, vy, vz));
    }
    const strandCurve = new THREE.CatmullRomCurve3(pts);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(strandCurve, 68, radius * 0.38, 8, false), cordMat));
  }

  return { group, cordMat, outerMat };
}

// ---------------------------------------------------------------------------
// 2. Stage 2: Luminous Week 6 Embryo + Interactive Ruby-Gold Heartbeat Wave
// ---------------------------------------------------------------------------

function buildEmbryoStage(skinMat, textures) {
  const group = new THREE.Group();
  group.visible = false;

  const meshHolder = new THREE.Group();
  group.add(meshHolder);

  const cord = buildBraidedUmbilicalCord([
    new THREE.Vector3(0.0, -0.75, 0.72),
    new THREE.Vector3(0.95, -1.65, 1.85),
    new THREE.Vector3(2.95, -2.55, 2.75),
    new THREE.Vector3(6.2, -3.5, 3.1),
    new THREE.Vector3(11.5, -4.6, 2.4),
    new THREE.Vector3(16.5, -5.8, 1.0)
  ], 0.15);
  group.add(cord.group);

  const heartPosLocal = new THREE.Vector3(0.0, 0.16, 0.36);
  const heartGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: new THREE.Color('#ff4f5e'),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  heartGlow.position.set(0.0, 0.16, 0.96);
  heartGlow.scale.set(3.2, 3.2, 1);
  group.add(heartGlow);

  // Expanding ruby-gold concentric heartbeat wave ring firing on every beat tap!
  const heartRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ff6e7c'),
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const heartRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.15, 48), heartRingMat);
  heartRing.position.set(0.0, 0.16, 0.88);
  heartRing.visible = false;
  group.add(heartRing);

  let built = false;
  function ensureBuilt() {
    if (built) return;
    built = true;
    const geo = buildSculptedEmbryoGeometry();
    const mesh = new THREE.Mesh(geo, skinMat);
    meshHolder.add(mesh);
  }

  return { group, ensureBuilt, meshHolder, heartGlow, heartRing, heartPosLocal, cord };
}

// ---------------------------------------------------------------------------
// 3. Stage 3: Lively Personified Curled 3D Baby + Swipe-to-Kick Starlight Wave!
// ---------------------------------------------------------------------------

function buildFetusStage(skinMat, textures) {
  const group = new THREE.Group();
  group.visible = false;

  const meshHolder = new THREE.Group();
  group.add(meshHolder);

  const cord = buildBraidedUmbilicalCord([
    new THREE.Vector3(0.0, -0.78, 1.15),
    new THREE.Vector3(0.55, -1.55, 2.55),
    new THREE.Vector3(1.85, -2.45, 4.15),
    new THREE.Vector3(3.6, -3.8, 6.2),
    new THREE.Vector3(5.8, -5.6, 9.0),
    new THREE.Vector3(8.5, -7.8, 12.5)
  ], 0.20);
  group.add(cord.group);

  const warmAura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: new THREE.Color('#ffad68'),
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  warmAura.scale.set(14.5, 14.5, 1);
  group.add(warmAura);

  // Dual vibrant concentric womb shockwave rings (golden-peach + electric aqua!)
  const kickRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffe088'),
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const kickRing = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.52, 48), kickRingMat);
  kickRing.visible = false;
  group.add(kickRing);

  const kickRing2Mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#7cf6f2'),
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const kickRing2 = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.24, 48), kickRing2Mat);
  kickRing2.visible = false;
  group.add(kickRing2);

  // 48 sparkling joy-motes bursting outward on kick!
  const joyCount = 48;
  const joyPos = new Float32Array(joyCount * 3);
  const joyDirs = Array.from({ length: joyCount }, () => {
    const a = Math.random() * Math.PI * 2;
    const u = Math.random() * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - u * u));
    return new THREE.Vector3(Math.cos(a) * r, u, Math.sin(a) * r);
  });
  const joyGeo = new THREE.BufferGeometry();
  joyGeo.setAttribute('position', new THREE.BufferAttribute(joyPos, 3));
  const joyMat = new THREE.PointsMaterial({
    size: 1.15,
    map: textures.cellSpark,
    color: '#ffe49e',
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const joyPts = new THREE.Points(joyGeo, joyMat);
  group.add(joyPts);

  let built = false;
  function ensureBuilt() {
    if (built) return;
    built = true;
    const geo = buildSculptedBabyGeometry();
    const mesh = new THREE.Mesh(geo, skinMat);
    meshHolder.add(mesh);
  }

  return { group, ensureBuilt, meshHolder, cord, warmAura, kickRing, kickRing2, joyPts, joyGeo, joyMat, joyDirs };
}

// ---------------------------------------------------------------------------
// 4. Stage 4: Vibrant Aurora Ribbed Birth Passage (Reacts Live to Hold-to-Push!)
// ---------------------------------------------------------------------------

function buildBirthPassage(textures) {
  const group = new THREE.Group();
  group.visible = false;

  const tunnelGeo = new THREE.CylinderGeometry(8.2, 5.2, 84, 40, 48, true);
  tunnelGeo.rotateX(Math.PI * 0.5);
  const tunnelMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      varying vec2 vUv;
      varying vec3 vPos;
      varying vec3 vNorm;
      void main() {
        vUv = uv;
        vec3 p = position;
        float ang = atan(p.y, p.x);
        float speed = 2.6 + uProgress * 4.5;
        float rib = sin(ang * 7.0 + sin(p.z * 0.18 + uTime * speed * 0.7) * 0.9) * 0.76;
        float ring = sin(p.z * 0.44 + uTime * speed * 1.45) * 0.60;
        float scaleR = 1.0 + (rib + ring) * (0.11 + uProgress * 0.04);
        p.x *= scaleR;
        p.y *= scaleR;
        vPos = p;
        vNorm = normalize(vec3(-p.x, -p.y, 0.25));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      varying vec2 vUv;
      varying vec3 vPos;
      varying vec3 vNorm;
      void main() {
        float depth = smoothstep(26.0, -40.0, vPos.z);
        float ang = atan(vPos.y, vPos.x);
        float fold = 0.5 + 0.5 * sin(ang * 7.0 + sin(vPos.z * 0.18 + uTime * 2.4) * 0.85);
        float ripple = 0.5 + 0.5 * sin(vPos.z * 0.65 + uTime * (4.5 + uProgress * 6.0));
        float aurora = pow(0.5 + 0.5 * sin(ang * 3.0 - vPos.z * 0.14 + uTime * 2.2), 3.0);

        vec3 deepPlum    = vec3(0.16, 0.04, 0.14);
        vec3 vibrantRose = vec3(0.76, 0.22, 0.36);
        vec3 cyanRibbon  = vec3(0.32, 0.86, 0.92);
        vec3 amberGlow   = vec3(1.00, 0.68, 0.32);
        vec3 dawnCore    = vec3(1.14, 0.98, 0.78);

        vec3 wall = mix(deepPlum, vibrantRose, 0.36 + fold * 0.48 + ripple * 0.20);
        wall += cyanRibbon * aurora * (0.22 + uProgress * 0.32) * (1.0 - depth * 0.5);
        wall = mix(wall, amberGlow, smoothstep(0.24, 0.80, depth) * (0.60 + fold * 0.40));
        wall = mix(wall, dawnCore, smoothstep(0.74, 1.0, depth));
        gl_FragColor = vec4(wall, 1.0);
      }
    `
  });
  const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
  tunnelMesh.position.z = -18;
  group.add(tunnelMesh);

  const portalMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        if (r > 1.0) discard;
        float glow = pow(1.0 - r, 1.65);
        vec3 col = mix(vec3(1.0, 0.68, 0.40), vec3(1.16, 1.06, 0.90), glow);
        gl_FragColor = vec4(col, smoothstep(1.0, 0.0, r));
      }
    `
  });
  const dawnDisc = new THREE.Mesh(new THREE.CircleGeometry(14, 48), portalMat);
  dawnDisc.position.set(0, 0, -58);
  group.add(dawnDisc);

  // 220 vibrant rushing star-streaks accelerating as you Hold to Push!
  const pCount = 220;
  const pPos = new Float32Array(pCount * 3);
  const pCol = new Float32Array(pCount * 3);
  const streakPalette = [
    new THREE.Color('#ffe088'),
    new THREE.Color('#78f6ff'),
    new THREE.Color('#ff96b8'),
    new THREE.Color('#fff5d8')
  ];
  for (let i = 0; i < pCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 1.4 + Math.random() * 4.6;
    pPos[i * 3] = Math.cos(a) * rad;
    pPos[i * 3 + 1] = Math.sin(a) * rad;
    pPos[i * 3 + 2] = 14 - Math.random() * 68;
    const c = streakPalette[i % streakPalette.length];
    pCol[i * 3] = c.r;
    pCol[i * 3 + 1] = c.g;
    pCol[i * 3 + 2] = c.b;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const streamPts = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      size: 1.15,
      map: textures.cellSpark,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  group.add(streamPts);

  return { group, tunnelMat, dawnDisc, streamPts, pGeo };
}

// ---------------------------------------------------------------------------
// 5. Stage 6: Moment Zero — Sunlit First-Person Delivery Room (Doctor, Mom & Dad)
//    + 0.001x Bullet-Time Choice & First-Person POV Cry / Shit / Piss Spectacle!
// ---------------------------------------------------------------------------

/**
 * Velvety warm sunlit studio material (zero shadow artifacts, calibrated below bloom threshold!)
 */
function createDeliveryStudioMaterial(baseHex, shadeHex, rimHex = '#ffe0b0', spec = 0.22, opacity = 1.0) {
  return new THREE.ShaderMaterial({
    transparent: opacity < 0.999,
    depthWrite: opacity >= 0.999,
    uniforms: {
      uBase: { value: new THREE.Color(baseHex) },
      uShade: { value: new THREE.Color(shadeHex) },
      uRim: { value: new THREE.Color(rimHex) },
      uSpec: { value: spec },
      uOpacity: { value: opacity }
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 localPos = vec4(position, 1.0);
        vec3 localNorm = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          localNorm = mat3(instanceMatrix) * localNorm;
        #endif
        vec4 wp = modelMatrix * localPos;
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * localNorm);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uBase;
      uniform vec3 uShade;
      uniform vec3 uRim;
      uniform float uSpec;
      uniform float uOpacity;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L1 = normalize(vec3(0.28, 0.72, 0.64));
        vec3 L2 = normalize(vec3(-0.55, 0.35, 0.76));
        float d1 = clamp((dot(N, L1) + 0.35) / 1.35, 0.0, 1.0);
        float d2 = clamp(dot(N, L2), 0.0, 1.0) * 0.35;
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 2.5);
        vec3 H = normalize(L1 + V);
        float sp = pow(max(dot(N, H), 0.0), 26.0) * uSpec;

        vec3 col = mix(uShade, uBase, clamp(d1 * 0.85 + d2 + 0.14, 0.0, 1.0));
        col += uRim * fresnel * 0.36;
        col += vec3(0.95, 0.90, 0.82) * sp;
        gl_FragColor = vec4(col, uOpacity);
      }
    `
  });
}

/**
 * Builds an organic multi-lobe 3D splatter decal group attached directly to a character!
 */
function createSplatDecalCluster(mat, baseRadius = 0.24, count = 4) {
  const g = new THREE.Group();
  g.visible = false;
  g.scale.setScalar(0.001);
  const sph = new THREE.SphereGeometry(1, 14, 10);
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(sph, mat);
    const r = i === 0 ? baseRadius : baseRadius * (0.34 + ((i * 37) % 10) * 0.045);
    const ang = (i / Math.max(1, count - 1)) * Math.PI * 2 + i * 0.7;
    const dist = i === 0 ? 0 : baseRadius * (0.68 + (i % 2) * 0.35);
    m.scale.set(r * (1.0 + (i % 2) * 0.25), r * (0.9 + ((i + 1) % 2) * 0.28), r * 0.36);
    m.position.set(Math.cos(ang) * dist, Math.sin(ang) * dist, 0.02);
    g.add(m);
  }
  return g;
}

/**
 * Articulated Expressive 3D Character Builder (Doctor, Mom, or Dad) leaning over your crib!
 */
function buildDeliveryCharacter({ role, skinBase, skinShade, outfitBase, outfitShade, hairHex, hairShade }) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = createDeliveryStudioMaterial(skinBase, skinShade, '#ffd7ad', 0.18);
  const outfitMat = createDeliveryStudioMaterial(outfitBase, outfitShade, '#f5e4d0', 0.10);
  const hairMat = createDeliveryStudioMaterial(hairHex, hairShade, '#f2d4b0', 0.24);
  const whiteMat = createDeliveryStudioMaterial('#dde4e8', '#8a99a4', '#ffffff', 0.14);
  const scleraMat = createDeliveryStudioMaterial('#e8ecf0', '#a6b2bd', '#ffffff', 0.20);
  const irisMat = createDeliveryStudioMaterial(role === 'doctor' ? '#2c5a66' : (role === 'mom' ? '#4a3022' : '#2e4666'), '#121820', '#8ec4d4', 0.45);
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#111015' });
  const blushMat = createDeliveryStudioMaterial('#dc7870', '#a84a48', '#ffb0a0', 0.05, 0.42);
  const mouthInnerMat = new THREE.MeshBasicMaterial({ color: '#45161b' });
  const teethMat = createDeliveryStudioMaterial('#eeeae0', '#c4bbb0', '#ffffff', 0.18);
  const metalMat = createDeliveryStudioMaterial('#b8c4cc', '#505b64', '#ffffff', 0.65);

  // Impact mark materials (attached right onto head & torso!)
  const tearMarkMat = createDeliveryStudioMaterial('#9ef2ff', '#4aa8c8', '#ffffff', 0.85, 0.82);
  const shitMarkMat = createDeliveryStudioMaterial('#5a3d16', '#2a1a07', '#9c7838', 0.52);
  const pissMarkMat = createDeliveryStudioMaterial('#e8b824', '#a8780a', '#fff29c', 0.78, 0.74);

  // 1. Torso & Natural Shoulders
  const torsoGeo = new THREE.CylinderGeometry(1.12, 1.62, 3.6, 26, 4);
  torsoGeo.scale(1.12, 1.0, 0.66);
  const torso = new THREE.Mesh(torsoGeo, outfitMat);
  torso.position.set(0, -0.35, 0);
  bodyPivot.add(torso);

  // Smooth rounded shoulders tucked naturally into torso
  const shoulderGeo = new THREE.SphereGeometry(0.66, 20, 14);
  shoulderGeo.scale(1.06, 0.78, 0.78);
  const shL = new THREE.Mesh(shoulderGeo, outfitMat);
  shL.position.set(-1.12, 0.88, 0.04);
  const shR = new THREE.Mesh(shoulderGeo, outfitMat);
  shR.position.set(1.12, 0.88, 0.04);
  bodyPivot.add(shL, shR);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 0.92, 18), skinMat);
  neck.position.set(0, 1.48, 0.08);
  bodyPivot.add(neck);

  // Role-specific outfit details
  if (role === 'doctor') {
    // Sleek sculpted white doctor lab-coat shoulder panels & V-neck lapels hugging teal scrubs!
    const lapelCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.52, 1.24, 0.42),
      new THREE.Vector3(-0.88, 0.62, 0.74),
      new THREE.Vector3(-0.98, -0.35, 0.86),
      new THREE.Vector3(-1.05, -1.45, 0.90)
    ]);
    const lapelCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.52, 1.24, 0.42),
      new THREE.Vector3(0.88, 0.62, 0.74),
      new THREE.Vector3(0.98, -0.35, 0.86),
      new THREE.Vector3(1.05, -1.45, 0.90)
    ]);
    const lapL = new THREE.Mesh(new THREE.TubeGeometry(lapelCurveL, 20, 0.28, 10, false), whiteMat);
    const lapR = new THREE.Mesh(new THREE.TubeGeometry(lapelCurveR, 20, 0.28, 10, false), whiteMat);
    bodyPivot.add(lapL, lapR);

    // Metallic Stethoscope looping cleanly around neck!
    const stethCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.56, 1.30, 0.36),
      new THREE.Vector3(-0.68, 0.52, 0.88),
      new THREE.Vector3(0.0, 0.04, 1.02),
      new THREE.Vector3(0.68, 0.52, 0.88),
      new THREE.Vector3(0.56, 1.30, 0.36)
    ]);
    const stethTube = new THREE.Mesh(new THREE.TubeGeometry(stethCurve, 28, 0.058, 8, false), createDeliveryStudioMaterial('#262d36', '#10141a', '#788898', 0.35));
    bodyPivot.add(stethTube);
    const chestPiece = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 18), metalMat);
    chestPiece.rotation.x = Math.PI * 0.5;
    chestPiece.position.set(0.0, -0.18, 1.04);
    bodyPivot.add(chestPiece);
  } else if (role === 'dad') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.09, 10, 22), outfitMat);
    collar.rotation.x = Math.PI * 0.44;
    collar.position.set(0, 1.18, 0.18);
    bodyPivot.add(collar);
  } else if (role === 'mom') {
    const shawl = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.14, 10, 24), createDeliveryStudioMaterial('#d89aa4', '#8e5562', '#ffdfe6', 0.12));
    shawl.rotation.x = Math.PI * 0.42;
    shawl.position.set(0, 1.12, 0.24);
    bodyPivot.add(shawl);
  }

  // 2. Articulated Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 2.38, 0.16);
  bodyPivot.add(headPivot);

  const headGeo = new THREE.SphereGeometry(1.06, 30, 24);
  headGeo.scale(0.92, 1.06, 0.94);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headPivot.add(headMesh);

  // Subtle sculpted nose & ears & rosy cheeks
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), skinMat);
  nose.scale.set(0.85, 1.15, 1.05);
  nose.position.set(0, -0.06, 0.96);
  headPivot.add(nose);

  const earGeo = new THREE.SphereGeometry(0.22, 12, 10);
  earGeo.scale(0.55, 1.05, 0.72);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.95, 0.0, 0.02);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.95, 0.0, 0.02);
  headPivot.add(earL, earR);

  const cheekGeo = new THREE.SphereGeometry(0.22, 12, 10);
  cheekGeo.scale(1.15, 0.75, 0.35);
  const cheekL = new THREE.Mesh(cheekGeo, blushMat);
  cheekL.position.set(-0.56, -0.20, 0.84);
  const cheekR = new THREE.Mesh(cheekGeo, blushMat);
  cheekR.position.set(0.56, -0.20, 0.84);
  headPivot.add(cheekL, cheekR);

  // Expressive Eyes (sclera + iris + pupil + glint dot)
  function buildEye(side) {
    const eg = new THREE.Group();
    eg.position.set(side * 0.37, 0.14, 0.84);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), scleraMat);
    sclera.scale.set(1.05, 0.88, 0.65);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), irisMat);
    iris.position.set(0, -0.01, 0.09);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), pupilMat);
    pupil.position.set(0, -0.01, 0.155);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    glint.position.set(0.036, 0.036, 0.185);
    eg.add(sclera, iris, pupil, glint);
    return eg;
  }
  const eyeL = buildEye(-1);
  const eyeR = buildEye(1);
  headPivot.add(eyeL, eyeR);

  // Articulated Eyebrows
  const browGeo = new THREE.CapsuleGeometry(0.042, 0.28, 4, 8);
  browGeo.rotateZ(Math.PI * 0.5);
  const browL = new THREE.Mesh(browGeo, hairMat);
  browL.position.set(-0.37, 0.42, 0.89);
  const browR = new THREE.Mesh(browGeo, hairMat);
  browR.position.set(0.37, 0.42, 0.89);
  headPivot.add(browL, browR);

  // Articulated Mouths (warm smile / wide shock "O" / joyful open laugh)
  const smileCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.32, -0.34, 0.86),
    new THREE.Vector3(0.0, -0.52, 0.94),
    new THREE.Vector3(0.32, -0.34, 0.86)
  );
  const smileMesh = new THREE.Mesh(
    new THREE.TubeGeometry(smileCurve, 14, 0.042, 8, false),
    createDeliveryStudioMaterial('#a84d4b', '#6d2a2d', '#f2a498', 0.12)
  );
  headPivot.add(smileMesh);

  const shockMouth = new THREE.Group();
  shockMouth.position.set(0, -0.44, 0.90);
  shockMouth.visible = false;
  const oRing = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), mouthInnerMat);
  oRing.scale.set(0.88, 1.12, 0.42);
  shockMouth.add(oRing);
  headPivot.add(shockMouth);

  const laughMouth = new THREE.Group();
  laughMouth.position.set(0, -0.42, 0.90);
  laughMouth.visible = false;
  const laughOpen = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), mouthInnerMat);
  laughOpen.scale.set(1.22, 0.72, 0.40);
  const laughTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.06), teethMat);
  laughTeeth.position.set(0, 0.08, 0.07);
  laughMouth.add(laughOpen, laughTeeth);
  headPivot.add(laughMouth);

  // Hair / Doctor Surgical Cap & Glasses (seated cleanly ABOVE brows & eyes!)
  if (role === 'doctor') {
    const capMat = createDeliveryStudioMaterial('#2c8d8a', '#154e50', '#96e8e0', 0.16);
    const capGeo = new THREE.SphereGeometry(1.10, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.36);
    capGeo.scale(0.95, 1.05, 0.98);
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(0, 0.22, -0.06);
    cap.rotation.x = -0.22;
    headPivot.add(cap);
    const capBand = new THREE.Mesh(new THREE.TorusGeometry(0.87, 0.085, 10, 32), createDeliveryStudioMaterial('#34a6a2', '#1c6365', '#b8f5ee', 0.14));
    capBand.rotation.x = Math.PI * 0.5 - 0.22;
    capBand.position.set(0, 0.66, -0.04);
    headPivot.add(capBand);

    // Round wire-frame glasses framing Doctor's expressive eyes cleanly!
    const glasses = new THREE.Group();
    glasses.position.set(0, 0.14, 1.00);
    const rimGeo = new THREE.TorusGeometry(0.26, 0.025, 10, 24);
    const lensGeo = new THREE.CircleGeometry(0.25, 22);
    const lensMat = new THREE.MeshBasicMaterial({ color: '#d8f4ff', transparent: true, opacity: 0.18, side: THREE.DoubleSide });
    const gL = new THREE.Mesh(rimGeo, metalMat);
    gL.position.x = -0.37;
    const gR = new THREE.Mesh(rimGeo, metalMat);
    gR.position.x = 0.37;
    const lL = new THREE.Mesh(lensGeo, lensMat);
    lL.position.set(-0.37, 0, 0.005);
    const lR = new THREE.Mesh(lensGeo, lensMat);
    lR.position.set(0.37, 0, 0.005);
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8), metalMat);
    bridge.rotation.z = Math.PI * 0.5;
    glasses.add(gL, gR, lL, lR, bridge);
    headPivot.add(glasses);
  } else if (role === 'mom') {
    // Warm flowing sculpted chestnut hair framing face cleanly above brows!
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.12, 24, 18), hairMat);
    crown.scale.set(0.98, 1.04, 1.0);
    crown.position.set(0, 0.28, -0.22);
    const sideL = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 14), hairMat);
    sideL.scale.set(0.72, 1.85, 0.85);
    sideL.position.set(-0.92, -0.22, -0.10);
    const sideR = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 14), hairMat);
    sideR.scale.set(0.72, 1.85, 0.85);
    sideR.position.set(0.92, -0.22, -0.10);
    const bangs = new THREE.Mesh(new THREE.SphereGeometry(0.84, 18, 14), hairMat);
    bangs.scale.set(1.04, 0.44, 0.68);
    bangs.position.set(0.14, 0.92, 0.30);
    bangs.rotation.z = -0.16;
    headPivot.add(crown, sideL, sideR, bangs);
  } else if (role === 'dad') {
    // Sculpted neat short hair seated cleanly above forehead & brows!
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.08, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.38), hairMat);
    crown.scale.set(0.96, 1.04, 0.98);
    crown.position.set(0, 0.24, -0.12);
    crown.rotation.x = -0.24;
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), hairMat);
    quiff.scale.set(1.22, 0.48, 0.78);
    quiff.position.set(-0.14, 0.96, 0.24);
    quiff.rotation.z = 0.14;
    headPivot.add(crown, quiff);
  }

  // 3. Articulated Arms & Hands (Doctor wears pale-blue nitrile gloves!)
  const handMat = role === 'doctor'
    ? createDeliveryStudioMaterial('#7cc4dc', '#3d7994', '#d4f6ff', 0.34)
    : skinMat;

  function buildArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.24, 0.76, 0.20);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.15, 6, 12), outfitMat);
    upper.position.set(0, -0.62, 0.30);
    upper.rotation.x = -0.58;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.92, 6, 12), role === 'doctor' ? whiteMat : skinMat);
    fore.position.set(-side * 0.12, -1.08, 1.04);
    fore.rotation.x = -1.15;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 12), handMat);
    hand.scale.set(0.95, 0.68, 1.15);
    hand.position.set(-side * 0.18, -1.12, 1.66);
    pivot.add(upper, fore, hand);
    return pivot;
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);
  bodyPivot.add(armL, armR);

  // 4. Per-Character Impact Decals (Cry tears, Shit splats, Piss wet splash marks!)
  const tearMarks = [];
  const tearCoords = [
    { parent: headPivot, p: [-0.36, 0.08, 1.04], r: 0.085 },
    { parent: headPivot, p: [0.38, 0.14, 1.04], r: 0.075 },
    { parent: headPivot, p: [-0.14, -0.18, 0.98], r: 0.07 },
    { parent: headPivot, p: [0.50, -0.12, 0.92], r: 0.08 }
  ];
  tearCoords.forEach((tc) => {
    const c = createSplatDecalCluster(tearMarkMat, tc.r, 2);
    c.position.set(...tc.p);
    tc.parent.add(c);
    tearMarks.push(c);
  });

  const shitSplats = [];
  const shitCoords = [
    { parent: headPivot, p: [0.24, 0.14, 1.04], r: 0.34, delay: 0.38 },
    { parent: headPivot, p: [-0.36, 0.10, 1.04], r: 0.28, delay: 0.56 },
    { parent: headPivot, p: [-0.26, -0.24, 0.96], r: 0.27, delay: 1.24 },
    { parent: bodyPivot, p: [0.05, 0.42, 1.05], r: 0.48, delay: 0.44 },
    { parent: bodyPivot, p: [-0.62, -0.18, 0.97], r: 0.38, delay: 1.32 },
    { parent: bodyPivot, p: [0.58, -0.05, 0.97], r: 0.36, delay: 2.08 },
    { parent: bodyPivot, p: [-0.14, -0.78, 1.02], r: 0.40, delay: 2.18 }
  ];
  shitCoords.forEach((sc) => {
    const c = createSplatDecalCluster(shitMarkMat, sc.r, 5);
    c.position.set(...sc.p);
    c.userData.delay = sc.delay;
    c.userData.baseY = sc.p[1];
    sc.parent.add(c);
    shitSplats.push(c);
  });

  const pissMarks = [];
  const pissCoords = [
    { parent: headPivot, p: [-0.28, 0.16, 1.04], r: 0.24, delay: 0.0 },
    { parent: headPivot, p: [0.32, 0.06, 1.02], r: 0.25, delay: 0.22 },
    { parent: headPivot, p: [-0.04, -0.26, 0.98], r: 0.21, delay: 0.42 },
    { parent: bodyPivot, p: [0.02, 0.48, 1.06], r: 0.44, delay: 0.10 },
    { parent: bodyPivot, p: [0.44, -0.12, 0.99], r: 0.34, delay: 0.34 },
    { parent: bodyPivot, p: [-0.46, -0.34, 0.99], r: 0.32, delay: 0.52 }
  ];
  pissCoords.forEach((pc) => {
    const c = createSplatDecalCluster(pissMarkMat, pc.r, 4);
    c.position.set(...pc.p);
    c.userData.delay = pc.delay;
    c.userData.baseY = pc.p[1];
    pc.parent.add(c);
    pissMarks.push(c);
  });

  let currentExpr = 'smile';

  function setExpression(expr, blinkAmt = 0) {
    currentExpr = expr;
    smileMesh.visible = expr === 'smile';
    shockMouth.visible = expr === 'shock';
    laughMouth.visible = expr === 'laugh';
    const blinkScale = Math.max(0.08, 1.0 - blinkAmt * 0.92);
    if (expr === 'shock') {
      eyeL.scale.set(1.24, 1.40 * blinkScale, 1.0);
      eyeR.scale.set(1.24, 1.40 * blinkScale, 1.0);
      browL.position.y = 0.57;
      browR.position.y = 0.57;
      browL.rotation.z = 0.24;
      browR.rotation.z = -0.24;
    } else if (expr === 'laugh') {
      eyeL.scale.set(1.14, 0.46 * blinkScale, 1.0);
      eyeR.scale.set(1.14, 0.46 * blinkScale, 1.0);
      browL.position.y = 0.50;
      browR.position.y = 0.50;
      browL.rotation.z = -0.14;
      browR.rotation.z = 0.14;
    } else {
      eyeL.scale.set(1.0, 1.0 * blinkScale, 1.0);
      eyeR.scale.set(1.0, 1.0 * blinkScale, 1.0);
      browL.position.y = 0.44;
      browR.position.y = 0.44;
      browL.rotation.z = 0.04;
      browR.rotation.z = -0.04;
    }
  }

  function setBlink(blinkAmt) {
    setExpression(currentExpr, blinkAmt);
  }

  function resetEffects() {
    setExpression('smile', 0);
    bodyPivot.position.set(0, 0, 0);
    bodyPivot.rotation.set(0, 0, 0);
    headPivot.rotation.set(0.24, 0, 0); // leaning forward gently looking down at you!
    armL.rotation.set(0, 0, 0);
    armR.rotation.set(0, 0, 0);
    [...tearMarks, ...shitSplats, ...pissMarks].forEach((m) => {
      m.visible = false;
      m.scale.setScalar(0.001);
      if (m.userData.baseY !== undefined) {
        m.position.y = m.userData.baseY;
      }
    });
  }
  resetEffects();

  return {
    root,
    bodyPivot,
    headPivot,
    armL,
    armR,
    tearMarks,
    shitSplats,
    pissMarks,
    setExpression,
    setBlink,
    resetEffects
  };
}

/**
 * First-Person POV Stylized Newborn Body resting on a warm hospital receiving blanket!
 * Positioned below the POV sightline so looking straight ahead frames Doctor/Mom/Dad cleanly,
 * while pitching down reveals your own chubby baby belly, kicking legs, fists, and eruption origin!
 */
function buildFirstPersonBabyBody() {
  const root = new THREE.Group();
  root.position.set(0, -1.36, -1.78);

  const skinMat = createDeliveryStudioMaterial('#f0bda0', '#b87c60', '#ffe6c8', 0.22);
  const blushMat = createDeliveryStudioMaterial('#e48e82', '#a85250', '#ffc4b8', 0.08, 0.45);
  const blanketMat = createDeliveryStudioMaterial('#ebe6dc', '#a9a29a', '#ffffff', 0.08);
  const stripePinkMat = createDeliveryStudioMaterial('#d99aa4', '#945d68', '#ffe4e8', 0.06);
  const stripeBlueMat = createDeliveryStudioMaterial('#8fb6cc', '#52788e', '#daf2ff', 0.06);
  const diaperMat = createDeliveryStudioMaterial('#f4f2ee', '#b2bcc4', '#ffffff', 0.12);

  // Soft sunlit hospital receiving blanket & bassinet towel beneath you
  const blanketGroup = new THREE.Group();
  blanketGroup.position.set(0, -0.44, -0.62);
  const blanketMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 3.0), blanketMat);
  blanketGroup.add(blanketMesh);
  const st1 = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.23, 0.14), stripePinkMat);
  st1.position.set(0, 0.005, -0.82);
  const st2 = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.23, 0.14), stripeBlueMat);
  st2.position.set(0, 0.005, -0.58);
  const st3 = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.23, 0.14), stripeBlueMat);
  st3.position.set(0, 0.005, 0.64);
  blanketGroup.add(st1, st2, st3);
  root.add(blanketGroup);

  // Plump newborn chest & breathing/straining round tummy
  const bellyGroup = new THREE.Group();
  bellyGroup.position.set(0, 0.02, -0.18);
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.56, 22, 16), skinMat);
  chest.scale.set(1.12, 0.72, 1.05);
  chest.position.set(0, 0.02, 0.36);
  const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.64, 26, 20), skinMat);
  tummy.scale.set(1.12, 0.78, 1.18);
  tummy.position.set(0, 0.06, -0.14);
  const navel = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), blushMat);
  navel.scale.set(1.0, 0.45, 1.0);
  navel.position.set(0, 0.54, -0.20);
  bellyGroup.add(chest, tummy, navel);
  root.add(bellyGroup);

  // Pelvis / lower newborn hips (open hospital cloth fold around hips so eruption origin is crystal clear!)
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.02, -0.78);
  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.52, 22, 16), skinMat);
  hips.scale.set(1.16, 0.74, 0.92);
  pelvisGroup.add(hips);

  // Soft tucked hospital cloth wrap flanking the hips (leaves front-bottom eruption zone visibly open!)
  const wrapL = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), diaperMat);
  wrapL.scale.set(0.75, 0.56, 1.15);
  wrapL.position.set(-0.56, -0.10, 0.05);
  const wrapR = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), diaperMat);
  wrapR.scale.set(0.75, 0.56, 1.15);
  wrapR.position.set(0.56, -0.10, 0.05);
  pelvisGroup.add(wrapL, wrapR);
  root.add(pelvisGroup);

  // Cute Articulated Chubby Newborn Legs & Wiggling Feet!
  function buildBabyLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.44, 0.02, -0.86);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.52, 8, 14), skinMat);
    thigh.rotation.x = Math.PI * 0.44;
    thigh.rotation.z = -side * 0.34;
    thigh.position.set(side * 0.16, 0.08, -0.34);
    pivot.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 12), skinMat);
    knee.position.set(side * 0.32, 0.18, -0.66);
    pivot.add(knee);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.48, 8, 14), skinMat);
    calf.rotation.x = Math.PI * 0.54;
    calf.rotation.z = side * 0.18;
    calf.position.set(side * 0.28, 0.12, -1.04);
    pivot.add(calf);

    const footGroup = new THREE.Group();
    footGroup.position.set(side * 0.22, 0.14, -1.36);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 12), skinMat);
    foot.scale.set(0.88, 1.18, 0.72);
    foot.rotation.x = -0.35;
    footGroup.add(foot);
    const heelBlush = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), blushMat);
    heelBlush.position.set(0, -0.05, 0.08);
    footGroup.add(heelBlush);
    for (let t = 0; t < 5; t++) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.044 - t * 0.004, 8, 6), skinMat);
      const tx = side * (-0.09 + t * 0.045);
      toe.position.set(tx, 0.17 - t * 0.008, -0.02);
      footGroup.add(toe);
    }
    pivot.add(footGroup);
    return { pivot, footGroup };
  }

  const legL = buildBabyLeg(-1);
  const legR = buildBabyLeg(1);
  root.add(legL.pivot, legR.pivot);

  // Cute Chubby Newborn Fists peeking at the left & right edges when straining or kicking!
  function buildBabyArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.72, 0.04, 0.08);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.44, 6, 12), skinMat);
    fore.rotation.x = Math.PI * 0.42;
    fore.rotation.z = side * 0.36;
    fore.position.set(side * 0.16, 0.10, -0.22);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skinMat);
    fist.scale.set(1.0, 0.92, 1.05);
    fist.position.set(side * 0.24, 0.22, -0.50);
    pivot.add(fore, fist);
    return pivot;
  }
  const armL = buildBabyArm(-1);
  const armR = buildBabyArm(1);
  root.add(armL, armR);

  // Subtle glistening anticipation droplet right between the baby's hips!
  const glintOriginMat = createDeliveryStudioMaterial('#ffdf46', '#c48a10', '#ffffff', 0.95, 0.0);
  const glintOrigin = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), glintOriginMat);
  glintOrigin.position.set(0, 0.22, -1.08);
  glintOrigin.visible = false;
  root.add(glintOrigin);

  // World-space eruption origin point cleanly visible right between the spread kicking legs!
  const launchOrigin = new THREE.Vector3(0, -1.14, -2.86);

  function update(sceneTime, mode, at) {
    // Gentle natural breathing on chest & belly
    const breath = Math.sin(sceneTime * 2.2) * 0.035;
    bellyGroup.scale.set(1.0 + breath * 0.6, 1.0 + breath * 1.4, 1.0 + breath * 0.5);
    glintOrigin.visible = false;

    if (mode === 'shit') {
      const strain = THREE.MathUtils.smoothstep(at, 0.08, 0.68) * (1.0 - THREE.MathUtils.smoothstep(at, 0.72, 1.05));
      const blast1 = Math.exp(-Math.pow((at - 0.80) * 4.5, 2.0));
      const blast2 = Math.exp(-Math.pow((at - 1.85) * 4.5, 2.0));
      const blast3 = Math.exp(-Math.pow((at - 2.90) * 4.5, 2.0));
      const blast = Math.min(1.2, blast1 + blast2 * 0.85 + blast3 * 0.72);
      const tremble = Math.sin(at * 52.0) * (strain * 0.035 + blast * 0.04);

      bellyGroup.scale.set(
        1.0 + strain * 0.18 - blast * 0.10 + tremble,
        1.0 + strain * 0.28 - blast * 0.14,
        1.0 + strain * 0.10
      );

      // Legs pull up and spread wide so the fluid explosion from the baby body is 100% clear!
      const spread = THREE.MathUtils.smoothstep(at, 0.10, 0.62) * (1.0 - THREE.MathUtils.smoothstep(at, 4.8, 6.4));
      const kick = Math.sin(at * 11.0) * 0.12 * spread + blast * 0.28;
      legL.pivot.rotation.set(0.34 * spread + kick, 0.48 * spread, -0.20 * spread);
      legR.pivot.rotation.set(0.34 * spread + kick * 0.9, -0.48 * spread, 0.20 * spread);
      legL.footGroup.rotation.x = Math.sin(at * 14.0) * 0.24 * spread;
      legR.footGroup.rotation.x = Math.cos(at * 14.0) * 0.24 * spread;

      // Tiny newborn fists curl up and quiver during strain!
      armL.rotation.set(0.32 * strain + blast * 0.25, 0.18 * strain, -0.16 * strain + tremble * 2.0);
      armR.rotation.set(0.32 * strain + blast * 0.25, -0.18 * strain, 0.16 * strain - tremble * 2.0);
    } else if (mode === 'piss') {
      const arch = THREE.MathUtils.smoothstep(at, 0.10, 0.60) * (1.0 - THREE.MathUtils.smoothstep(at, 6.2, 7.3));
      const wiggle = Math.sin(at * 7.5) * 0.14 * arch;
      bellyGroup.scale.set(1.0 + arch * 0.06, 1.0 + arch * 0.10 + Math.sin(at * 4.0) * 0.02, 1.0);

      // Happy wiggling newborn legs opening wide for the golden fountain!
      legL.pivot.rotation.set(0.26 * arch + wiggle, 0.46 * arch, -0.16 * arch);
      legR.pivot.rotation.set(0.26 * arch - wiggle, -0.46 * arch, 0.16 * arch);
      legL.footGroup.rotation.x = Math.sin(at * 9.0) * 0.28 * arch;
      legR.footGroup.rotation.x = Math.cos(at * 9.0) * 0.28 * arch;

      armL.rotation.set(0.18 * arch, 0.12 * arch, -0.08 * arch);
      armR.rotation.set(0.18 * arch, -0.12 * arch, 0.08 * arch);

      // Glistening golden swell right as the fountain initiates from the baby body!
      const preGlow = THREE.MathUtils.smoothstep(at, 0.36, 0.68) * (1.0 - THREE.MathUtils.smoothstep(at, 6.5, 7.0));
      if (preGlow > 0.02) {
        glintOrigin.visible = true;
        glintOriginMat.uniforms.uOpacity.value = preGlow * 0.92;
        glintOrigin.scale.setScalar(0.55 + preGlow * 0.85 + Math.sin(at * 22.0) * 0.12);
      }
    } else {
      // Relaxed idle crib kicking
      const w = Math.sin(sceneTime * 1.9) * 0.06;
      legL.pivot.rotation.set(0.06 + w, 0.12, 0);
      legR.pivot.rotation.set(0.06 - w, -0.12, 0);
      legL.footGroup.rotation.x = w * 1.5;
      legR.footGroup.rotation.x = -w * 1.5;
      armL.rotation.set(0, 0, 0);
      armR.rotation.set(0, 0, 0);
    }
  }

  return { root, launchOrigin, update };
}

function buildMorningFirstSightStage(textures) {
  const group = new THREE.Group();
  group.visible = false;

  // 1. Warm Sunlit Delivery Room Dome (radiant, never washes out!)
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 warmWall    = vec3(0.24, 0.19, 0.19);
        vec3 hospitalSky = vec3(0.18, 0.31, 0.44);
        vec3 peachDawn   = vec3(0.60, 0.41, 0.27);
        vec3 sunCore     = vec3(0.78, 0.62, 0.40);

        float upMix = smoothstep(-0.22, 0.62, d.y);
        vec3 col = mix(warmWall, hospitalSky, upMix);

        vec3 sunDir = normalize(vec3(0.46, 0.42, -0.78));
        float sunDot = max(dot(d, sunDir), 0.0);
        col = mix(col, peachDawn, pow(sunDot, 2.4) * 0.48);
        col += sunCore * pow(sunDot, 10.0) * 0.22;

        float veil = sin(d.x * 7.0 + uTime * 0.18) * cos(d.y * 5.0 - uTime * 0.14) * 0.022;
        col += vec3(0.84, 0.68, 0.48) * max(0.0, veil);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(90, 32, 24), domeMat));

  // Delicate diagonal morning sunbeam shafts streaming softly from upper right
  const beamGeo = new THREE.CylinderGeometry(2.0, 8.2, 44, 20, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffd496'),
    transparent: true,
    opacity: 0.026,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.position.set(4.5 + i * 3.8, 6.2, -22 - i * 2.4);
    b.rotation.set(0.28, 0.1, -0.48);
    group.add(b);
  }

  // Overhead Delivery Room Surgical Lamp Halo
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0, 4.75, -10.8);
  lampGroup.rotation.x = 0.44;
  const housingMat = createDeliveryStudioMaterial('#bcc8d2', '#52606c', '#eef6ff', 0.42);
  const lampDish = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 1.40, 0.40, 32), housingMat);
  lampGroup.add(lampDish);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#f4e0b8' });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), bulbMat);
    bulb.rotation.x = Math.PI * 0.5;
    bulb.position.set(Math.cos(a) * 1.08, -0.21, Math.sin(a) * 1.08);
    lampGroup.add(bulb);
  }
  const lampHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: '#ffdca0',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  lampHalo.scale.set(6.4, 6.4, 1);
  lampHalo.position.set(0, -0.35, 0.35);
  lampGroup.add(lampHalo);
  group.add(lampGroup);

  // 2. First-Person POV Newborn Body directly beneath camera (revealed when looking down!)
  const babyBody = buildFirstPersonBabyBody();
  group.add(babyBody.root);

  // 3. The Three Articulated Characters Leaning Tenderly Over Your Newborn Crib!
  const doctor = buildDeliveryCharacter({
    role: 'doctor',
    skinBase: '#e4b391',
    skinShade: '#9c684b',
    outfitBase: '#2d8e8c',
    outfitShade: '#154e52',
    hairHex: '#3e3530',
    hairShade: '#1f1a18'
  });
  doctor.root.position.set(0.0, -1.25, -9.8);
  doctor.root.rotation.set(0.18, 0.0, 0.0);
  group.add(doctor.root);

  const mom = buildDeliveryCharacter({
    role: 'mom',
    skinBase: '#e8b698',
    skinShade: '#a46e54',
    outfitBase: '#c87e8c',
    outfitShade: '#763e4d',
    hairHex: '#6a3822',
    hairShade: '#34190d'
  });
  mom.root.position.set(-3.75, -1.42, -10.4);
  mom.root.rotation.set(0.16, 0.36, -0.10);
  group.add(mom.root);

  const dad = buildDeliveryCharacter({
    role: 'dad',
    skinBase: '#dda884',
    skinShade: '#925e42',
    outfitBase: '#3f5a78',
    outfitShade: '#1e3046',
    hairHex: '#2f221b',
    hairShade: '#160f0b'
  });
  dad.root.position.set(3.75, -1.36, -10.5);
  dad.root.rotation.set(0.16, -0.36, 0.10);
  group.add(dad.root);

  // 4. Floating Morning Dust Motes (freeze in mid-air at 0.001x!)
  const moteCount = 240;
  const pos = new Float32Array(moteCount * 3);
  const col = new Float32Array(moteCount * 3);
  const seeds = new Float32Array(moteCount);
  const palette = [
    new THREE.Color('#ffdf9e'),
    new THREE.Color('#ffb870'),
    new THREE.Color('#f7c6b8'),
    new THREE.Color('#fff2d4')
  ];
  for (let i = 0; i < moteCount; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 24;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
    pos[i * 3 + 2] = -4.5 - Math.random() * 18;
    const c = palette[i % palette.length];
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
    seeds[i] = Math.random() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const motePoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      size: 0.72,
      map: textures.bokehRing,
      vertexColors: true,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  group.add(motePoints);

  // 5. FIRST-PERSON POV VFX SYSTEMS (Pre-allocated for silky 60fps fluid physics!)
  const vfxGroup = new THREE.Group();
  group.add(vfxGroup);
  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();

  // 5A. CRY VFX — Expanding 3D Acoustic Shockwave Rings + 160 Glistening Teardrops!
  const cryGroup = new THREE.Group();
  cryGroup.visible = false;
  vfxGroup.add(cryGroup);

  const cryRings = [];
  const cryRingGeo = new THREE.TorusGeometry(1.0, 0.055, 12, 48);
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? '#a4f4ff' : '#fff2d8',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const m = new THREE.Mesh(cryRingGeo, mat);
    cryGroup.add(m);
    cryRings.push(m);
  }

  const tearCount = 160;
  const tearInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    createDeliveryStudioMaterial('#a8f4ff', '#4cb6d8', '#ffffff', 0.9, 0.84),
    tearCount
  );
  tearInst.frustumCulled = false;
  cryGroup.add(tearInst);
  const tearData = Array.from({ length: tearCount }, (_, i) => ({
    delay: (i % 3) * 1.25 + 0.38 + (i / tearCount) * 0.68,
    side: i % 2 === 0 ? -1 : 1,
    tx: (Math.random() - 0.5) * 9.5,
    ty: -1.1 + Math.random() * 4.4,
    tz: -9.5 - Math.random() * 1.6,
    lift: 0.7 + Math.random() * 1.6,
    size: 0.65 + Math.random() * 0.85
  }));

  // 5B. SHIT VFX — Realistic Fluid Pressurized Slurry Jet + 280 Velocity-Stretched Globs
  //                + Origin Eruption Mist Plume + 110 Impact Splash Droplets + Comic Steam!
  const shitGroup = new THREE.Group();
  shitGroup.visible = false;
  vfxGroup.add(shitGroup);

  const shitFluidMat = createDeliveryStudioMaterial('#644318', '#2a1805', '#b58d3e', 0.68);
  const shitDarkMat = createDeliveryStudioMaterial('#4a2f0e', '#1e1104', '#94702c', 0.72);
  const shitMistMat = createDeliveryStudioMaterial('#75511e', '#362209', '#b89448', 0.32, 0.68);

  // Continuous pressurized liquid-slurry core jet launching directly from baby body!
  const shitJetSegs = 68;
  const shitJetInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 12, 10), shitFluidMat, shitJetSegs);
  shitJetInst.frustumCulled = false;
  shitGroup.add(shitJetInst);

  // 280 High-Velocity Ballistic Fluid Globs & Droplet Streaks (velocity-aligned!)
  const globCount = 280;
  const globInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.145, 1), shitDarkMat, globCount);
  globInst.frustumCulled = false;
  shitGroup.add(globInst);

  const globData = Array.from({ length: globCount }, (_, i) => {
    const wave = i % 3;
    const baseDelay = wave === 0 ? 0.72 : (wave === 1 ? 1.78 : 2.84);
    const targetPick = i % 5;
    let tx, ty, tz;
    if (targetPick <= 2) {
      // Doctor (center — prime direct hit!)
      tx = (Math.random() - 0.5) * 3.1;
      ty = -0.75 + Math.random() * 2.85;
      tz = -9.15;
    } else if (targetPick === 3) {
      // Mom (left)
      tx = -3.75 + (Math.random() - 0.5) * 2.5;
      ty = -0.75 + Math.random() * 2.55;
      tz = -9.85;
    } else {
      // Dad (right)
      tx = 3.75 + (Math.random() - 0.5) * 2.5;
      ty = -0.70 + Math.random() * 2.55;
      tz = -9.90;
    }
    return {
      delay: baseDelay + Math.random() * 0.65,
      dur: 0.48 + Math.random() * 0.26,
      spreadX: (Math.random() - 0.5) * 0.30,
      spreadY: (Math.random() - 0.5) * 0.16,
      tx,
      ty,
      tz,
      lift: 1.95 + Math.random() * 2.1,
      size: 0.55 + Math.random() * 1.25,
      stretch: 1.45 + Math.random() * 1.5
    };
  });

  // 48 Explosive Origin Muzzle Plume Puffs bursting right out of the baby's body!
  const plumeCount = 48;
  const plumeInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), shitMistMat, plumeCount);
  plumeInst.frustumCulled = false;
  shitGroup.add(plumeInst);
  const plumeSeeds = Array.from({ length: plumeCount }, (_, i) => ({
    wave: i % 3,
    delay: (i % 3 === 0 ? 0.70 : (i % 3 === 1 ? 1.76 : 2.82)) + Math.random() * 0.32,
    vx: (Math.random() - 0.5) * 2.0,
    vy: 0.72 + Math.random() * 2.1,
    vz: -1.7 - Math.random() * 3.0,
    size: 0.62 + Math.random() * 1.15
  }));

  // 110 Wet Impact Splash Droplets exploding off Doctor, Mom & Dad on hit!
  const shitSplashCount = 110;
  const shitSplashInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 8, 6), shitFluidMat, shitSplashCount);
  shitSplashInst.frustumCulled = false;
  shitGroup.add(shitSplashInst);
  const shitSplashSeeds = Array.from({ length: shitSplashCount }, (_, i) => {
    const pick = i % 4;
    const bx = pick <= 1 ? (Math.random() - 0.5) * 1.8 : (pick === 2 ? -3.75 : 3.75);
    const by = 0.25 + (Math.random() - 0.5) * 1.6;
    const bz = pick <= 1 ? -9.1 : -9.7;
    const wave = i % 3;
    const startT = (wave === 0 ? 1.22 : (wave === 1 ? 2.28 : 3.34)) + Math.random() * 0.36;
    return {
      startT,
      bx,
      by,
      bz,
      vx: (Math.random() - 0.5) * 4.4,
      vy: 0.5 + Math.random() * 2.9,
      vz: 0.6 + Math.random() * 2.4,
      size: 0.52 + Math.random() * 0.98
    };
  });

  // Rising greenish-amber comic stink wisps drifting off the splattered trio!
  const steamCount = 30;
  const steamPos = new Float32Array(steamCount * 3);
  const steamSeeds = Array.from({ length: steamCount }, (_, i) => ({
    baseX: i % 3 === 0 ? (Math.random() - 0.5) * 2.2 : (i % 3 === 1 ? -3.75 + (Math.random() - 0.5) * 1.6 : 3.75 + (Math.random() - 0.5) * 1.6),
    baseY: -0.4 + Math.random() * 1.8,
    baseZ: -9.1,
    phase: Math.random() * Math.PI * 2
  }));
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamMat = new THREE.PointsMaterial({
    size: 1.95,
    map: textures.softGlow,
    color: '#9db448',
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  const steamPts = new THREE.Points(steamGeo, steamMat);
  shitGroup.add(steamPts);

  // 5C. PISS VFX — Continuous Velocity-Aligned Pressurized Golden Fluid Fountain from Baby Body
  //                + Origin Sparkling Mist + 200 Impact Splash Droplets!
  const pissGroup = new THREE.Group();
  pissGroup.visible = false;
  vfxGroup.add(pissGroup);

  const streamSegs = 84;
  const streamMat = createDeliveryStudioMaterial('#fad032', '#bc860d', '#fff8bc', 0.95, 0.92);
  const streamInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.135, 12, 10), streamMat, streamSegs);
  streamInst.frustumCulled = false;
  pissGroup.add(streamInst);

  // 42 fine pressurized mist droplets sparkling directly off the baby body origin!
  const pissOriginCount = 42;
  const pissOriginInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.06, 8, 6),
    createDeliveryStudioMaterial('#ffe872', '#d49a16', '#ffffff', 0.96, 0.86),
    pissOriginCount
  );
  pissOriginInst.frustumCulled = false;
  pissGroup.add(pissOriginInst);
  const pissOriginSeeds = Array.from({ length: pissOriginCount }, () => ({
    vx: (Math.random() - 0.5) * 1.25,
    vy: 0.48 + Math.random() * 1.5,
    vz: -0.95 - Math.random() * 1.9,
    phase: Math.random(),
    size: 0.55 + Math.random() * 0.95
  }));

  const splashCount = 200;
  const splashInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    createDeliveryStudioMaterial('#ffe45e', '#c89212', '#ffffd4', 0.96, 0.90),
    splashCount
  );
  splashInst.frustumCulled = false;
  pissGroup.add(splashInst);
  const splashSeeds = Array.from({ length: splashCount }, () => ({
    vx: (Math.random() - 0.5) * 4.4,
    vy: 0.5 + Math.random() * 3.2,
    vz: 0.5 + Math.random() * 2.4,
    phase: Math.random(),
    size: 0.55 + Math.random() * 0.95
  }));

  function resetActionVFX() {
    cryGroup.visible = false;
    shitGroup.visible = false;
    pissGroup.visible = false;
    doctor.resetEffects();
    mom.resetEffects();
    dad.resetEffects();
  }

  function animateSplatScale(marks, elapsedSinceStart, dripSpeed = 0.035) {
    for (const m of marks) {
      const localT = elapsedSinceStart - (m.userData.delay || 0);
      if (localT > 0) {
        m.visible = true;
        const pop = Math.min(1.0, localT / 0.14);
        const overshoot = pop < 1.0 ? 1.0 + Math.sin(pop * Math.PI) * 0.28 : 1.0;
        const sc = Math.max(0.01, pop * overshoot);
        const dripStretch = 1.0 + Math.min(0.32, localT * dripSpeed * 2.5);
        m.scale.set(sc, sc * dripStretch, sc);
        if (m.userData.baseY !== undefined) {
          m.position.y = m.userData.baseY - Math.min(0.24, localT * dripSpeed);
        }
      } else {
        m.visible = false;
      }
    }
  }

  // Helper: natural periodic blinking (frozen automatically at 0.001x!)
  function computeBlink(t, period, offset) {
    const cyc = (t + offset) % period;
    return cyc < 0.14 ? Math.sin((cyc / 0.14) * Math.PI) : 0;
  }

  function update(sceneTime, sceneDt, actionState) {
    domeMat.uniforms.uTime.value = sceneTime;

    // Dust motes drift using sceneDt — literally HANGS FROZEN IN MID-AIR during 0.001x bullet time!
    const arr = moteGeo.attributes.position.array;
    const step = sceneDt * 60;
    for (let i = 0; i < moteCount; i++) {
      arr[i * 3] += Math.sin(sceneTime * 0.35 + seeds[i]) * 0.0045 * step;
      arr[i * 3 + 1] += (0.0055 + Math.cos(sceneTime * 0.3 + seeds[i]) * 0.003) * step;
      if (arr[i * 3 + 1] > 10) arr[i * 3 + 1] = -9;
    }
    moteGeo.attributes.position.needsUpdate = true;

    const act = actionState?.action || null;
    const at = actionState?.timer || 0;

    // Update the First-Person POV Newborn Baby Body!
    babyBody.update(sceneTime, act, at);

    const blinkDoc = computeBlink(sceneTime, 3.4, 0.4);
    const blinkMom = computeBlink(sceneTime, 2.9, 1.3);
    const blinkDad = computeBlink(sceneTime, 4.1, 2.1);

    const breathDoc = Math.sin(sceneTime * 1.45) * 0.08;
    const breathMom = Math.sin(sceneTime * 1.32 + 0.9) * 0.09;
    const breathDad = Math.cos(sceneTime * 1.24 + 0.4) * 0.09;

    if (!act) {
      cryGroup.visible = false;
      shitGroup.visible = false;
      pissGroup.visible = false;

      doctor.setExpression('smile', blinkDoc);
      doctor.bodyPivot.position.set(0, breathDoc, 0);
      doctor.bodyPivot.rotation.set(0.06, Math.sin(sceneTime * 0.45) * 0.04, 0);
      doctor.headPivot.rotation.set(0.24 + Math.sin(sceneTime * 0.6) * 0.03, Math.sin(sceneTime * 0.5) * 0.06, Math.sin(sceneTime * 0.4) * 0.04);
      doctor.armL.rotation.set(-0.22, 0, 0.14);
      doctor.armR.rotation.set(-0.22, 0, -0.14);

      mom.setExpression('smile', blinkMom);
      mom.bodyPivot.position.set(0, breathMom, 0);
      mom.bodyPivot.rotation.set(0.05, 0, -0.04);
      mom.headPivot.rotation.set(0.22, 0.06, -0.08 + Math.sin(sceneTime * 0.55) * 0.04);
      mom.armL.rotation.set(-0.18, 0, 0.12);
      mom.armR.rotation.set(-0.32 + Math.sin(sceneTime * 2.2) * 0.06, 0, -0.22);

      dad.setExpression('smile', blinkDad);
      dad.bodyPivot.position.set(0, breathDad, 0);
      dad.bodyPivot.rotation.set(0.05, 0, 0.04);
      dad.headPivot.rotation.set(0.22, -0.06, 0.08 + Math.cos(sceneTime * 0.5) * 0.04);
      dad.armL.rotation.set(-0.32 + Math.cos(sceneTime * 2.0) * 0.06, 0, 0.22);
      dad.armR.rotation.set(-0.18, 0, -0.12);
      return;
    }

    const origin = babyBody.launchOrigin;

    // =======================================================================
    // FIRST-PERSON POV ACTION 1: CRY (Sonic Shockwaves + Teardrop Spray!)
    // =======================================================================
    if (act === 'cry') {
      cryGroup.visible = true;
      shitGroup.visible = false;
      pissGroup.visible = false;

      for (let i = 0; i < cryRings.length; i++) {
        const ringStart = 0.36 + i * 0.64;
        const p = (at - ringStart) / 1.4;
        const r = cryRings[i];
        if (p > 0 && p < 1) {
          r.visible = true;
          r.position.set(0, -0.12 + p * 0.55, THREE.MathUtils.lerp(-1.4, -13.5, p));
          r.scale.setScalar(0.32 + p * 8.2);
          r.material.opacity = Math.sin(p * Math.PI) * 0.62;
        } else {
          r.visible = false;
        }
      }

      for (let i = 0; i < tearCount; i++) {
        const td = tearData[i];
        const p = (at - td.delay) / 0.82;
        if (p > 0 && p < 1.1) {
          const pc = Math.min(1, p);
          const x = THREE.MathUtils.lerp(td.side * 0.42, td.tx, pc);
          const y = THREE.MathUtils.lerp(-0.08, td.ty, pc) + Math.sin(pc * Math.PI) * td.lift;
          const z = THREE.MathUtils.lerp(-1.3, td.tz, pc);
          dummy.position.set(x, y, z);
          const sc = td.size * (1.0 - Math.max(0, p - 0.85) * 3.0);
          dummy.scale.set(sc * 0.75, sc * 1.15, sc * 1.4);
          dummy.quaternion.identity();
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        tearInst.setMatrixAt(i, dummy.matrix);
      }
      tearInst.instanceMatrix.needsUpdate = true;

      if (at > 0.95) {
        animateSplatScale(doctor.tearMarks, at - 0.95, 0.02);
        animateSplatScale(mom.tearMarks, at - 1.22, 0.02);
        animateSplatScale(dad.tearMarks, at - 1.32, 0.02);
      }

      const startle = Math.sin(Math.min(1, Math.max(0, (at - 0.36) / 1.05)) * Math.PI);
      const joy = THREE.MathUtils.smoothstep(at, 1.25, 2.15);
      const bounce = Math.abs(Math.sin(at * 5.2)) * joy * 0.24;

      doctor.setExpression(at < 1.25 ? (at > 0.38 ? 'shock' : 'smile') : 'laugh', blinkDoc);
      doctor.bodyPivot.position.set(0, bounce, -startle * 0.65);
      doctor.bodyPivot.rotation.set(-startle * 0.16, Math.sin(at * 3.2) * 0.08 * joy, 0);
      doctor.headPivot.rotation.set(0.16 - startle * 0.18 + Math.sin(at * 6.0) * 0.08 * joy, 0, Math.sin(at * 3.0) * 0.10 * joy);
      doctor.armL.rotation.set(-0.45 - joy * 0.75, 0, 0.35 + joy * 0.25);
      doctor.armR.rotation.set(-0.45 - joy * 0.75, 0, -0.35 - joy * 0.25);

      mom.setExpression(at > 0.65 ? 'laugh' : 'smile', blinkMom);
      mom.bodyPivot.position.set(-startle * 0.3, bounce * 0.85, -startle * 0.45);
      mom.headPivot.rotation.set(0.15 + Math.sin(at * 5.4) * 0.07 * joy, 0.12, -0.10);
      mom.armL.rotation.set(-0.6 - joy * 0.6, 0, 0.3);
      mom.armR.rotation.set(-0.8 - joy * 0.5, 0, -0.35);

      dad.setExpression(at > 0.7 ? 'laugh' : 'smile', blinkDad);
      dad.bodyPivot.position.set(startle * 0.3, bounce * 0.9, -startle * 0.5);
      dad.headPivot.rotation.set(0.14 + Math.cos(at * 5.0) * 0.07 * joy, -0.12, 0.10);
      dad.armL.rotation.set(-0.8 - joy * 0.55, 0, 0.35);
      dad.armR.rotation.set(-0.6 - joy * 0.65, 0, -0.3);
      return;
    }

    // =======================================================================
    // FIRST-PERSON POV ACTION 2: SHIT
    //   1. Look down at baby body (0.0 -> 1.48s)
    //   2. Explosive pressurized fluid slurry + globs + mist erupt FROM baby body (0.72s -> 4.65s!)
    //   3. Camera rides the ballistic eruption up onto Doctor, Mom & Dad (1.48s -> 2.25s)!
    // =======================================================================
    if (act === 'shit') {
      cryGroup.visible = false;
      shitGroup.visible = true;
      pissGroup.visible = false;

      // Three vigorous overlapping explosive waves sweeping Doctor -> Dad -> Mom!
      const w1 = THREE.MathUtils.smoothstep(at, 0.70, 0.84) * (1.0 - THREE.MathUtils.smoothstep(at, 1.56, 1.82));
      const w2 = THREE.MathUtils.smoothstep(at, 1.76, 1.90) * (1.0 - THREE.MathUtils.smoothstep(at, 2.66, 2.90));
      const w3 = THREE.MathUtils.smoothstep(at, 2.82, 2.98) * (1.0 - THREE.MathUtils.smoothstep(at, 4.15, 4.75));
      const jetPressure = Math.max(w1, w2 * 0.98, w3 * 0.92);

      let jTx = Math.sin(at * 5.2) * 0.65;
      let jTy = 0.65 + Math.sin(at * 4.4) * 0.35;
      let jTz = -9.15;
      if (at >= 1.72 && at < 2.80) {
        const s = THREE.MathUtils.smoothstep(at, 1.72, 2.22);
        jTx = THREE.MathUtils.lerp(0.0, 3.45, s);
        jTy = 0.55;
        jTz = -9.75;
      } else if (at >= 2.80) {
        const s = THREE.MathUtils.smoothstep(at, 2.80, 3.35);
        jTx = THREE.MathUtils.lerp(3.45, -3.45, s);
        jTy = 0.45;
        jTz = -9.75;
      }
      const waveStart = at < 1.72 ? 0.70 : (at < 2.80 ? 1.76 : 2.82);
      const jetTip = THREE.MathUtils.clamp((at - waveStart) / 0.34, 0, 1);
      const jetLift = 2.75;

      // 1. Continuous pressurized liquid-slurry core jet launching directly from baby's body!
      for (let i = 0; i < shitJetSegs; i++) {
        const u = i / (shitJetSegs - 1);
        if (jetPressure > 0.02 && u <= jetTip) {
          const x = THREE.MathUtils.lerp(origin.x, jTx, u);
          const y = THREE.MathUtils.lerp(origin.y, jTy, u) + Math.sin(u * Math.PI) * jetLift;
          const z = THREE.MathUtils.lerp(origin.z, jTz, u);
          const turb = Math.sin(u * 26.0 - at * 42.0) * 0.095 * u;
          const turbY = Math.cos(u * 20.0 - at * 36.0) * 0.075 * u;
          dummy.position.set(x + turb, y + turbY, z);

          dirVec.set(jTx - origin.x, (jTy - origin.y) + Math.cos(u * Math.PI) * Math.PI * jetLift, jTz - origin.z).normalize();
          dummy.quaternion.setFromUnitVectors(upVec, dirVec);

          const pulse = 1.0 + Math.sin(u * 18.0 - at * 38.0) * 0.24;
          const r = (0.56 + u * 0.78) * (0.48 + jetPressure * 0.80) * pulse;
          dummy.scale.set(r, r * 2.25, r);
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        shitJetInst.setMatrixAt(i, dummy.matrix);
      }
      shitJetInst.instanceMatrix.needsUpdate = true;

      // 2. 280 Velocity-Stretched Ballistic Fluid Globs rocketing from the baby's body!
      for (let i = 0; i < globCount; i++) {
        const g = globData[i];
        const p = (at - g.delay) / g.dur;
        if (p > 0 && p < 1.08) {
          const pc = Math.min(1, p);
          const ox = origin.x + g.spreadX;
          const oy = origin.y + g.spreadY;
          const oz = origin.z;
          const x = THREE.MathUtils.lerp(ox, g.tx, pc);
          const y = THREE.MathUtils.lerp(oy, g.ty, pc) + Math.sin(pc * Math.PI) * g.lift;
          const z = THREE.MathUtils.lerp(oz, g.tz, pc);
          dummy.position.set(x, y, z);

          dirVec.set(g.tx - ox, (g.ty - oy) + Math.cos(pc * Math.PI) * Math.PI * g.lift, g.tz - oz).normalize();
          dummy.quaternion.setFromUnitVectors(upVec, dirVec);

          const sc = g.size * (p > 1.0 ? Math.max(0.01, 1.0 - (p - 1.0) * 12) : 1.0);
          if (p > 0.92) {
            dummy.scale.set(sc * 1.65, sc * 0.55, sc * 1.65);
          } else {
            dummy.scale.set(sc * 0.90, sc * g.stretch, sc * 0.90);
          }
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        globInst.setMatrixAt(i, dummy.matrix);
      }
      globInst.instanceMatrix.needsUpdate = true;

      // 3. 48 Explosive Origin Muzzle Plume Puffs right at the baby's body!
      for (let i = 0; i < plumeCount; i++) {
        const pl = plumeSeeds[i];
        const p = (at - pl.delay) / 0.68;
        if (p > 0 && p < 1.0) {
          dummy.position.set(
            origin.x + pl.vx * p,
            origin.y + pl.vy * p - 0.65 * p * p,
            origin.z + pl.vz * p
          );
          const sc = pl.size * Math.sin(p * Math.PI) * (0.70 + p * 1.2);
          dummy.scale.setScalar(Math.max(0.01, sc));
          dummy.quaternion.identity();
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        plumeInst.setMatrixAt(i, dummy.matrix);
      }
      plumeInst.instanceMatrix.needsUpdate = true;

      // 4. 110 Wet Impact Splash Droplets exploding off Doctor, Mom & Dad!
      for (let i = 0; i < shitSplashCount; i++) {
        const sp = shitSplashSeeds[i];
        const p = (at - sp.startT) / 0.72;
        if (p > 0 && p < 1.0) {
          dummy.position.set(
            sp.bx + sp.vx * p,
            sp.by + sp.vy * p - 3.4 * p * p,
            sp.bz + sp.vz * p
          );
          const sc = sp.size * (1.0 - p);
          dummy.scale.set(sc * 0.88, sc * 1.38, sc * 0.88);
          dummy.quaternion.identity();
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        shitSplashInst.setMatrixAt(i, dummy.matrix);
      }
      shitSplashInst.instanceMatrix.needsUpdate = true;

      // 5. Sticky, Wet Dripping 3D Organic Splats pop onto Doctor, Mom & Dad!
      animateSplatScale(doctor.shitSplats, at - 0.86, 0.042);
      animateSplatScale(dad.shitSplats, at - 1.85, 0.038);
      animateSplatScale(mom.shitSplats, at - 2.35, 0.038);

      // 6. Rising green-amber comic stink wisps drifting off the splattered trio!
      steamMat.opacity = THREE.MathUtils.smoothstep(at, 1.75, 2.85) * 0.45;
      const stArr = steamGeo.attributes.position.array;
      for (let i = 0; i < steamCount; i++) {
        const s = steamSeeds[i];
        const rise = ((at * 0.85 + s.phase) % 2.4);
        stArr[i * 3] = s.baseX + Math.sin(at * 2.2 + s.phase) * 0.35;
        stArr[i * 3 + 1] = s.baseY + rise * 1.15;
        stArr[i * 3 + 2] = s.baseZ;
      }
      steamGeo.attributes.position.needsUpdate = true;

      // 7. Expressive Character Reactions (synced to wave impacts!)
      const hitDoc = THREE.MathUtils.smoothstep(at, 1.18, 1.54);
      const lookDownDoc = THREE.MathUtils.smoothstep(at, 3.2, 4.1);
      doctor.setExpression(at > 1.18 ? 'shock' : 'smile', blinkDoc);
      doctor.bodyPivot.position.set(0, -hitDoc * 0.18, -hitDoc * 0.85);
      doctor.bodyPivot.rotation.set(-hitDoc * 0.14 + lookDownDoc * 0.12, 0, Math.sin(at * 18) * 0.025 * Math.max(0, 1 - (at - 1.2) * 1.5) * hitDoc);
      doctor.headPivot.rotation.set(0.18 - hitDoc * 0.22 + lookDownDoc * 0.48, Math.sin(at * 2.0) * 0.08 * lookDownDoc, 0);
      doctor.armL.rotation.set(-0.2 - hitDoc * 0.9, 0, 0.45 * hitDoc);
      doctor.armR.rotation.set(-0.2 - hitDoc * 1.15 - lookDownDoc * 0.35, 0, -0.25 * hitDoc);

      const hitDad = THREE.MathUtils.smoothstep(at, 2.05, 2.48);
      dad.setExpression(at > 1.75 ? 'shock' : 'smile', blinkDad);
      dad.bodyPivot.position.set(hitDad * 0.95, 0.12 * hitDad, -hitDad * 1.65);
      dad.bodyPivot.rotation.set(-hitDad * 0.24, -hitDad * 0.18, hitDad * 0.14);
      dad.headPivot.rotation.set(0.05 - hitDad * 0.18, -0.15, 0.12);
      dad.armL.rotation.set(-1.55 * hitDad, 0, 0.42 * hitDad);
      dad.armR.rotation.set(-1.55 * hitDad, 0, -0.42 * hitDad);

      const hitMom = THREE.MathUtils.smoothstep(at, 2.45, 2.85);
      const momLaugh = THREE.MathUtils.smoothstep(at, 3.65, 4.35);
      mom.setExpression(at > 3.65 ? 'laugh' : (at > 1.65 ? 'shock' : 'smile'), blinkMom);
      mom.bodyPivot.position.set(-hitMom * 0.55, Math.abs(Math.sin(at * 9.5)) * 0.16 * momLaugh, -hitMom * 0.75);
      mom.bodyPivot.rotation.set(-hitMom * 0.12, hitMom * 0.12, -hitMom * 0.10);
      mom.headPivot.rotation.set(0.18 + Math.sin(at * 9.5) * 0.08 * momLaugh, 0.16, -0.10);
      mom.armL.rotation.set(-1.25 * hitMom, 0, 0.22);
      mom.armR.rotation.set(-1.38 * hitMom, 0, -0.52);
      return;
    }

    // =======================================================================
    // FIRST-PERSON POV ACTION 3: PISS
    //   1. Look down at baby body (0.0 -> 1.42s)
    //   2. Pressurized continuous golden fountain launches FROM baby body (0.68s+)
    //   3. Camera rides the golden parabolic arc up & sweeps Doctor -> Dad -> Mom!
    // =======================================================================
    if (act === 'piss') {
      cryGroup.visible = false;
      shitGroup.visible = false;
      pissGroup.visible = true;

      const streamActive = at >= 0.66 && at <= 7.05;
      const rampIn = THREE.MathUtils.smoothstep(at, 0.66, 0.96);
      const rampOut = 1.0 - THREE.MathUtils.smoothstep(at, 6.20, 7.05);
      const pressure = streamActive ? rampIn * rampOut : 0.0;

      // Sweeping aim: Doctor (0.66-3.25s) -> Dad (3.25-4.75s) -> Mom (4.75-6.6s)
      let targetX = 0.0;
      let targetY = 0.64;
      let targetZ = -9.15;
      if (at < 3.25) {
        targetX = Math.sin(at * 4.2) * 0.55;
        targetY = 0.54 + Math.sin(at * 3.6) * 0.45;
        targetZ = -9.10;
      } else if (at < 4.75) {
        const s = THREE.MathUtils.smoothstep(at, 3.25, 3.80);
        targetX = THREE.MathUtils.lerp(0.0, 3.65, s) + Math.sin(at * 4.8) * 0.35;
        targetY = 0.68 + Math.cos(at * 4.2) * 0.35;
        targetZ = THREE.MathUtils.lerp(-9.10, -9.85, s);
      } else {
        const s = THREE.MathUtils.smoothstep(at, 4.75, 5.35);
        targetX = THREE.MathUtils.lerp(3.65, -3.65, s) + Math.sin(at * 4.6) * 0.35;
        targetY = 0.60 + Math.sin(at * 3.9) * 0.38;
        targetZ = -9.75;
      }

      const arcLift = 1.85 + pressure * 2.25;
      const tipProgress = THREE.MathUtils.clamp((at - 0.66) / 0.38, 0, 1);

      // 1. Velocity-aligned continuous gleaming golden liquid stream from baby body!
      for (let i = 0; i < streamSegs; i++) {
        const u = i / (streamSegs - 1);
        if (pressure > 0.01 && u <= tipProgress) {
          const x = THREE.MathUtils.lerp(origin.x, targetX, u);
          const y = THREE.MathUtils.lerp(origin.y + 0.02, targetY, u) + Math.sin(u * Math.PI) * arcLift;
          const z = THREE.MathUtils.lerp(origin.z, targetZ, u);
          const wob = Math.sin(u * 26.0 - at * 38.0) * 0.048 * u;
          dummy.position.set(x + wob, y + wob * 0.55, z);

          dirVec.set(targetX - origin.x, (targetY - origin.y) + Math.cos(u * Math.PI) * Math.PI * arcLift, targetZ - origin.z).normalize();
          dummy.quaternion.setFromUnitVectors(upVec, dirVec);

          const thick = (0.48 + u * 0.40 + Math.sin(u * 20.0 - at * 32.0) * 0.07) * (0.38 + pressure * 0.80);
          dummy.scale.set(thick, thick * 2.45, thick);
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        streamInst.setMatrixAt(i, dummy.matrix);
      }
      streamInst.instanceMatrix.needsUpdate = true;

      // 2. Sparkling pressurized micro-spray mist right off the baby body origin!
      for (let i = 0; i < pissOriginCount; i++) {
        const sp = pissOriginSeeds[i];
        if (pressure > 0.05) {
          const age = (at * 3.1 + sp.phase) % 1.0;
          dummy.position.set(
            origin.x + sp.vx * age * 0.58,
            origin.y + 0.05 + sp.vy * age * 0.65 - 1.2 * age * age,
            origin.z + sp.vz * age * 0.68
          );
          const sc = sp.size * (1.0 - age) * pressure;
          dummy.scale.setScalar(Math.max(0.01, sc));
          dummy.quaternion.identity();
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        pissOriginInst.setMatrixAt(i, dummy.matrix);
      }
      pissOriginInst.instanceMatrix.needsUpdate = true;

      // 3. 200 Golden impact splash droplets spraying dynamically off whoever is getting hit!
      for (let i = 0; i < splashCount; i++) {
        const sp = splashSeeds[i];
        if (pressure > 0.06 && tipProgress >= 0.90) {
          const age = ((at * 2.5 + sp.phase) % 1.0);
          dummy.position.set(
            targetX + sp.vx * age * 0.88,
            targetY + sp.vy * age * 0.68 - 2.8 * age * age,
            targetZ + sp.vz * age * 0.78
          );
          const sc = sp.size * (1.0 - age) * (0.55 + pressure * 0.75);
          dummy.scale.setScalar(Math.max(0.01, sc));
          dummy.quaternion.identity();
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;

      // 4. Wet gleaming golden puddles & dripping marks as arc sweeps Doctor -> Dad -> Mom!
      animateSplatScale(doctor.pissMarks, at - 1.12, 0.055);
      animateSplatScale(dad.pissMarks, at - 3.55, 0.055);
      animateSplatScale(mom.pissMarks, at - 5.10, 0.055);

      // 5. Expressive Evasive Reactions!
      const docHit = THREE.MathUtils.smoothstep(at, 1.08, 1.48);
      doctor.setExpression(at > 1.08 ? 'shock' : 'smile', blinkDoc);
      doctor.bodyPivot.position.set(-docHit * 0.75, -docHit * 0.42, -docHit * 0.95);
      doctor.bodyPivot.rotation.set(-docHit * 0.16, docHit * 0.28, docHit * 0.18);
      doctor.headPivot.rotation.set(0.06 - docHit * 0.22, docHit * 0.24, docHit * 0.16);
      doctor.armL.rotation.set(-1.62 * docHit, 0.2, 0.42 * docHit);
      doctor.armR.rotation.set(-1.62 * docHit, -0.2, -0.42 * docHit);

      const dadHit = THREE.MathUtils.smoothstep(at, 3.35, 3.82);
      dad.setExpression(at > 3.35 ? 'shock' : 'smile', blinkDad);
      dad.bodyPivot.position.set(dadHit * 1.15, -dadHit * 0.22, -dadHit * 1.55);
      dad.bodyPivot.rotation.set(-dadHit * 0.24, -dadHit * 0.26, -dadHit * 0.20);
      dad.headPivot.rotation.set(0.02 - dadHit * 0.22, -0.28 * dadHit, -0.15 * dadHit);
      dad.armL.rotation.set(-1.55 * dadHit, 0, 0.48 * dadHit);
      dad.armR.rotation.set(-1.45 * dadHit, 0, -0.35 * dadHit);

      const momHit = THREE.MathUtils.smoothstep(at, 4.85, 5.30);
      const momGiggle = THREE.MathUtils.smoothstep(at, 5.95, 6.65);
      mom.setExpression(at > 5.95 ? 'laugh' : (at > 4.85 ? 'shock' : (at > 1.45 ? 'laugh' : 'smile')), blinkMom);
      mom.bodyPivot.position.set(-momHit * 1.0, -momHit * 0.35 + Math.abs(Math.sin(at * 8.5)) * 0.14 * momGiggle, -momHit * 1.1);
      mom.bodyPivot.rotation.set(-momHit * 0.16, momHit * 0.24, momHit * 0.18);
      mom.headPivot.rotation.set(0.10, 0.26 * momHit, 0.15 * momHit);
      mom.armL.rotation.set(-1.48 * momHit, 0, 0.40 * momHit);
      mom.armR.rotation.set(-1.58 * momHit, 0, -0.45 * momHit);
    }
  }

  return { group, babyBody, update, resetActionVFX };
}

// ---------------------------------------------------------------------------
// 6. Vibrant Stage-Shifting Aurora Sanctuary Backdrop (Stages 1–3)
// ---------------------------------------------------------------------------

function buildAmnioticBackdrop(textures) {
  const group = new THREE.Group();

  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uStage: { value: 0 },
      uEnergy: { value: 0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStage;
      uniform float uEnergy;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float elev = d.y * 0.5 + 0.5;
        float ribbon = pow(0.5 + 0.5 * sin(d.x * 5.0 + d.y * 3.5 + uTime * 0.85), 2.5);
        float swirl  = 0.5 + 0.5 * cos(d.z * 4.2 - d.x * 3.0 + uTime * 0.6);

        // Stage 0 (Day 1): Cosmic Indigo + Iridescent Aqua + Rose Gold
        vec3 s0Low  = vec3(0.06, 0.04, 0.14);
        vec3 s0High = vec3(0.18, 0.08, 0.24);
        vec3 s0Aur  = mix(vec3(0.16, 0.66, 0.74), vec3(0.92, 0.52, 0.66), swirl);

        // Stage 1 (Week 6): Velvety Plum + Ruby-Rose + Violet Heartlight
        vec3 s1Low  = vec3(0.12, 0.03, 0.09);
        vec3 s1High = vec3(0.38, 0.09, 0.18);
        vec3 s1Aur  = mix(vec3(0.92, 0.28, 0.42), vec3(0.68, 0.34, 0.82), swirl);

        // Stage 2 (Week 28): Warm Sunset Peach + Golden Amber + Soft Lavender
        vec3 s2Low  = vec3(0.15, 0.06, 0.09);
        vec3 s2High = vec3(0.42, 0.18, 0.16);
        vec3 s2Aur  = mix(vec3(0.98, 0.68, 0.34), vec3(0.84, 0.46, 0.68), swirl);

        float t01 = clamp(uStage, 0.0, 1.0);
        float t12 = clamp(uStage - 1.0, 0.0, 1.0);

        vec3 lowCol  = mix(mix(s0Low, s1Low, t01), s2Low, t12);
        vec3 highCol = mix(mix(s0High, s1High, t01), s2High, t12);
        vec3 aurCol  = mix(mix(s0Aur, s1Aur, t01), s2Aur, t12);

        vec3 col = mix(lowCol, highCol, smoothstep(0.12, 0.82, elev));
        col += aurCol * ribbon * (0.28 + uEnergy * 0.28);

        float sun = pow(max(dot(d, normalize(vec3(0.32, 0.65, -0.58))), 0.0), 3.0);
        col += vec3(1.0, 0.78, 0.46) * sun * (0.26 + uEnergy * 0.24);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(95, 28, 20), domeMat));

  const count = 420;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const pal = [
    new THREE.Color('#ffe28a'),
    new THREE.Color('#7af6ff'),
    new THREE.Color('#ff9cc4'),
    new THREE.Color('#c6a0ff')
  ];
  for (let i = 0; i < count; i++) {
    const r = 6.5 + Math.random() * 25;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
    pos[i * 3 + 1] = Math.cos(ph) * r;
    pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    const c = pal[i % pal.length];
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.58,
      map: textures.bokehRing,
      vertexColors: true,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  group.add(pts);

  return { group, domeMat, pts };
}

// ---------------------------------------------------------------------------
// Snappy Curated Act V Timeline (~23s) & 5 Distinct Micro-Interaction Gates
// ---------------------------------------------------------------------------

export const TIMELAPSE_CHAPTERS = [
  { start: 0.2,  end: 5.1,  kicker: 'Day 1',      title: 'Spark of Life',   credit: 'Tap rapidly to multiply from one cell to thirty-two.' },
  { start: 5.6,  end: 10.9, kicker: 'Week 6',     title: 'First Heartbeat', credit: 'Catch the ruby pulse to awaken your rhythm.' },
  { start: 11.4, end: 15.9, kicker: 'Week 28',    title: 'Growing Strong',  credit: 'Swipe across to kick the warm starlit womb.' },
  { start: 16.4, end: 20.3, kicker: 'Week 40',    title: 'Into the Light',  credit: 'Hold to surge through the aurora toward sunrise.' },
  { start: 20.7, end: 22.8, kicker: 'Moment Zero',title: 'First Sight',     credit: 'Blink twice to meet the world waiting for you.' }
];

export const INTERACTIVE_GATES = [
  { id: 'divide',    time: 1.80, kicker: 'Day 1 · Tap ×4' },
  { id: 'heartbeat', time: 7.40, kicker: 'Week 6 · Rhythm ×3' },
  { id: 'kick',      time: 13.00, kicker: 'Week 28 · Swipe' },
  { id: 'birth',     time: 17.20, kicker: 'Week 40 · Hold to Push' },
  { id: 'eyes',      time: 21.60, kicker: 'Moment Zero · Blink ×2' }
];

export const ACTION_CAPTIONS = {
  cry: {
    kicker: 'First Act · Cry',
    title: 'Healthy Lungs',
    credit: 'A mighty first wail shatters the morning air. The doctor wipes mist from his glasses as your parents beam.'
  },
  shit: {
    kicker: 'First Act · Shit',
    title: 'Direct Hit',
    credit: 'You glance down, summon every ounce of newborn force, and unleash an explosive salute across the delivery room!'
  },
  piss: {
    kicker: 'First Act · Piss',
    title: 'Golden Dominance',
    credit: 'A pressurized golden arc launches straight into the morning air, sweeping Doctor, Dad, and Mom alike!'
  }
};

const CHOICE_TRIGGER_TIME = 23.0;

// ---------------------------------------------------------------------------
// Public Master Timelapse Controller
// ---------------------------------------------------------------------------

export function createTimelapseController(scene, textures) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  const embryoSkinMat = createEmbryoSkinMaterial();
  const fetusSkinMat = createEmbryoSkinMaterial();

  const backdrop = buildAmnioticBackdrop(textures);
  const cellular = buildCellularStage(textures);
  const embryo = buildEmbryoStage(embryoSkinMat, textures);
  const fetus = buildFetusStage(fetusSkinMat, textures);
  const birth = buildBirthPassage(textures);
  const morning = buildMorningFirstSightStage(textures);

  root.add(backdrop.group, cellular.group, embryo.group, fetus.group, birth.group, morning.group);

  let active = false;
  let elapsed = 0;
  let deliverySceneTime = 0;
  let birthTriggered = false;
  let eyesOpenedNotified = false;

  // Interactive 5-Mechanic Gate State
  const triggeredGates = new Set();
  let pendingGate = null;
  let gateFlash = 0;
  let backdropEnergy = 0;

  // Gate 0: Rapid Tap-to-Split (0..4)
  let splitCount = 0;
  let splitBurst = 0;

  // Gate 1: Rhythm Heartbeat (0..3)
  let beatCount = 0;
  let rhythmPhase = 0;
  let heartBoost = 0;
  let heartRingPulse = 0;
  let lastBeatQuality = '';
  let beatQualityTimer = 0;

  // Gate 2: Elastic Swipe-to-Kick (0..1 -> BOING!)
  let kickCoil = 0;
  let kickPulse = 0;

  // Gate 3: Hold-to-Push Warp Surge (0..1)
  let pushHeld = false;
  let pushCharge = 0;

  // Gate 4: Double-Blink Eyelid Reveal (0..2)
  let blinkCount = 0;
  let eyelidSmooth = 0.14;

  // Bullet-time 0.001x & First-Person POV Choice state
  // 'none' | 'slowing' | 'choosing' | 'acting' | 'done'
  let choicePhase = 'none';
  let slowTimer = 0;
  let timeScale = 1.0;
  let slowIntensity = 0.0;
  let selectedAction = null;
  let actionTimer = 0;
  let bulletTimeNotified = false;

  const worldHeartPos = new THREE.Vector3();

  function resetMechanics() {
    triggeredGates.clear();
    pendingGate = null;
    gateFlash = 0;
    backdropEnergy = 0;

    splitCount = 0;
    splitBurst = 0;
    cellular.reset();

    beatCount = 0;
    rhythmPhase = 0;
    heartBoost = 0;
    heartRingPulse = 0;
    lastBeatQuality = '';
    beatQualityTimer = 0;

    kickCoil = 0;
    kickPulse = 0;

    pushHeld = false;
    pushCharge = 0;

    blinkCount = 0;
    eyelidSmooth = 0.14;
  }

  function start() {
    embryo.ensureBuilt();
    fetus.ensureBuilt();

    active = true;
    elapsed = 0;
    deliverySceneTime = 0;
    birthTriggered = false;
    eyesOpenedNotified = false;

    resetMechanics();

    choicePhase = 'none';
    slowTimer = 0;
    timeScale = 1.0;
    slowIntensity = 0.0;
    selectedAction = null;
    actionTimer = 0;
    bulletTimeNotified = false;
    morning.resetActionVFX();

    root.visible = true;
    backdrop.group.visible = true;
    cellular.group.visible = true;
    embryo.group.visible = false;
    fetus.group.visible = false;
    birth.group.visible = false;
    morning.group.visible = false;
  }

  function stop() {
    active = false;
    pendingGate = null;
    pushHeld = false;
    root.visible = false;
  }

  // --- Mechanic 1: Tap-to-Split Mitosis (4 rapid taps: 1->2->4->16->32) ---
  function tapDivide() {
    if (!active || !pendingGate || pendingGate.id !== 'divide') return null;
    splitCount = Math.min(4, splitCount + 1);
    splitBurst = 1.0;
    backdropEnergy = 1.0;
    gateFlash = splitCount >= 4 ? 0.36 : 0.16;
    const completed = splitCount >= 4;
    if (completed) {
      triggeredGates.add('divide');
      pendingGate = null;
      elapsed = Math.max(elapsed, 2.25);
    }
    return { step: splitCount, total: 4, completed };
  }

  // --- Mechanic 2: Rhythm Heartbeat Pulse (3 rhythmic beats) ---
  function tapHeartbeat() {
    if (!active || !pendingGate || pendingGate.id !== 'heartbeat') return null;
    const distFromSweet = Math.abs(rhythmPhase - 0.52);
    const isPure = distFromSweet < 0.28;
    beatCount = Math.min(3, beatCount + 1);
    heartBoost = isPure ? 1.45 : 1.05;
    heartRingPulse = 1.0;
    backdropEnergy = isPure ? 1.0 : 0.72;
    gateFlash = isPure ? 0.22 : 0.10;
    lastBeatQuality = isPure ? 'Pure Beat!' : 'Warm Pulse!';
    beatQualityTimer = 0.85;
    const completed = beatCount >= 3;
    if (completed) {
      triggeredGates.add('heartbeat');
      pendingGate = null;
      elapsed = Math.max(elapsed, 7.85);
    }
    return { step: beatCount, total: 3, isPure, completed };
  }

  // --- Mechanic 3: Elastic Swipe-to-Kick ---
  function setSwipeProgress(p) {
    if (!active || !pendingGate || pendingGate.id !== 'kick') return null;
    kickCoil = THREE.MathUtils.clamp(p, 0, 1);
    backdropEnergy = Math.max(backdropEnergy, kickCoil * 0.65);
    if (kickCoil >= 0.78) {
      return triggerKick();
    }
    return { coiled: kickCoil, completed: false };
  }

  function triggerKick() {
    if (!active || !pendingGate || pendingGate.id !== 'kick') return null;
    kickCoil = 0;
    kickPulse = 1.0;
    backdropEnergy = 1.0;
    gateFlash = 0.28;
    triggeredGates.add('kick');
    pendingGate = null;
    elapsed = Math.max(elapsed, 13.35);
    return { completed: true };
  }

  // --- Mechanic 4: Hold-to-Push Warp Surge ---
  function setPushHeld(held) {
    pushHeld = Boolean(held);
  }

  // --- Mechanic 5: Double-Blink Eyelid Reveal ---
  function tapBlinkOpen() {
    if (!active || !pendingGate || pendingGate.id !== 'eyes') return null;
    blinkCount = Math.min(2, blinkCount + 1);
    gateFlash = blinkCount >= 2 ? 0.24 : 0.10;
    const completed = blinkCount >= 2;
    if (completed) {
      triggeredGates.add('eyes');
      pendingGate = null;
      elapsed = Math.max(elapsed, 21.85);
    }
    return { step: blinkCount, total: 2, completed };
  }

  // Unified accessibility / diagnostic helper to advance the active gate
  function triggerPhaseGate() {
    if (!active || !pendingGate) return null;
    const id = pendingGate.id;
    if (id === 'divide') return { id, ...tapDivide() };
    if (id === 'heartbeat') return { id, ...tapHeartbeat() };
    if (id === 'kick') return { id, ...triggerKick() };
    if (id === 'birth') {
      pushCharge = 1.0;
      pushHeld = false;
      gateFlash = 0.35;
      triggeredGates.add('birth');
      pendingGate = null;
      elapsed = Math.max(elapsed, 18.85);
      return { id, completed: true };
    }
    if (id === 'eyes') return { id, ...tapBlinkOpen() };
    return null;
  }

  function enterBulletTimeChoice(instant = false) {
    if (!active) start();
    INTERACTIVE_GATES.forEach((g) => triggeredGates.add(g.id));
    pendingGate = null;
    splitCount = 4;
    beatCount = 3;
    pushCharge = 1;
    blinkCount = 2;
    eyelidSmooth = 1.0;
    birthTriggered = true;
    eyesOpenedNotified = false;
    elapsed = CHOICE_TRIGGER_TIME;
    selectedAction = null;
    actionTimer = 0;
    morning.resetActionVFX();
    if (instant) {
      choicePhase = 'choosing';
      slowTimer = 1.0;
      timeScale = 0.001;
      slowIntensity = 1.0;
      bulletTimeNotified = true;
    } else {
      choicePhase = 'slowing';
      slowTimer = 0;
      timeScale = 1.0;
      slowIntensity = 0.0;
      bulletTimeNotified = false;
    }
  }

  function selectBirthAction(kind) {
    if (!active) start();
    if (kind !== 'cry' && kind !== 'shit' && kind !== 'piss') return false;
    INTERACTIVE_GATES.forEach((g) => triggeredGates.add(g.id));
    pendingGate = null;
    splitCount = 4;
    beatCount = 3;
    pushCharge = 1;
    blinkCount = 2;
    eyelidSmooth = 1.0;
    birthTriggered = true;
    eyesOpenedNotified = false;
    elapsed = CHOICE_TRIGGER_TIME;
    morning.resetActionVFX();
    selectedAction = kind;
    actionTimer = 0;
    choicePhase = 'acting';
    return true;
  }

  function update(dt, time, camera, callbacks) {
    if (!active) return null;

    // Decay transient energetic impulses
    gateFlash = Math.max(0, gateFlash - dt * 1.45);
    backdropEnergy = Math.max(0, backdropEnergy - dt * 1.15);
    splitBurst = Math.max(0, splitBurst - dt * 1.65);
    heartBoost = Math.max(0, heartBoost - dt * 1.35);
    heartRingPulse = Math.max(0, heartRingPulse - dt * 1.55);
    kickPulse = Math.max(0, kickPulse - dt * 0.95);
    beatQualityTimer = Math.max(0, beatQualityTimer - dt);

    // Advance rhythm pulse oscillator for Stage 2 (~1.15s calm catchy cycle)
    rhythmPhase = (rhythmPhase + dt * 0.88) % 1.0;

    // Check active interactive gate
    if (choicePhase === 'none') {
      let blockedGate = null;
      for (const gate of INTERACTIVE_GATES) {
        if (!triggeredGates.has(gate.id) && elapsed >= gate.time - 0.02) {
          blockedGate = gate;
          elapsed = gate.time;
          break;
        }
      }
      pendingGate = blockedGate;

      // Hold-to-Push live warp charge in Gate 3!
      if (pendingGate && pendingGate.id === 'birth') {
        if (pushHeld) {
          pushCharge = Math.min(1.0, pushCharge + dt / 1.35);
          backdropEnergy = Math.max(backdropEnergy, pushCharge);
          if (pushCharge >= 1.0) {
            pushHeld = false;
            gateFlash = 0.36;
            triggeredGates.add('birth');
            pendingGate = null;
            elapsed = Math.max(elapsed, 18.85);
            callbacks.onPushComplete?.();
          }
        } else {
          pushCharge = Math.max(0.0, pushCharge - dt * 0.42);
        }
      } else if (!pendingGate) {
        elapsed += dt;
      }
    }

    // Trigger 0.001x Bullet-Time right after your newborn eyes blink open!
    if (elapsed >= CHOICE_TRIGGER_TIME && choicePhase === 'none') {
      choicePhase = 'slowing';
      slowTimer = 0;
      if (!bulletTimeNotified) {
        bulletTimeNotified = true;
        callbacks.onEnterBulletTime?.();
      }
    }

    // Time-dilation controller: 1.0 -> 0.001x while choosing, snaps back to 1.0x on action!
    if (choicePhase === 'slowing') {
      slowTimer += dt / 0.50;
      const p = THREE.MathUtils.clamp(slowTimer, 0, 1);
      timeScale = Math.max(0.001, Math.pow(0.001, p));
      slowIntensity = THREE.MathUtils.smoothstep(p, 0.0, 1.0);
      if (p >= 1.0) {
        choicePhase = 'choosing';
        timeScale = 0.001;
        slowIntensity = 1.0;
      }
    } else if (choicePhase === 'choosing') {
      timeScale = 0.001;
      slowIntensity = 1.0;
    } else if (choicePhase === 'acting') {
      actionTimer += dt;
      const snap = THREE.MathUtils.clamp(actionTimer / 0.18, 0, 1);
      timeScale = THREE.MathUtils.lerp(0.001, 1.0, snap);
      slowIntensity = 1.0 - snap;
      const doneAt = selectedAction === 'cry' ? 6.6 : 8.2;
      if (!eyesOpenedNotified && actionTimer >= doneAt) {
        eyesOpenedNotified = true;
        choicePhase = 'done';
        callbacks.onWelcomeToWorld?.(selectedAction);
      }
    } else if (choicePhase === 'done') {
      actionTimer += dt;
      timeScale = 1.0;
      slowIntensity = 0.0;
    } else {
      timeScale = 1.0;
      slowIntensity = 0.0;
    }

    const t = elapsed;
    const visualTime = time;

    let whiteFlash = gateFlash;
    let eyelidOpen = 1.0;
    let blurAmount = 0.0;
    let warmth = 0.0;
    let birthSkyGlow = 0.0;

    // Radiant Zinc Spark fade-in (0 -> 0.9s)
    if (t < 0.95) {
      whiteFlash = Math.max(whiteFlash, 1.0 - THREE.MathUtils.smoothstep(t, 0.0, 0.90));
    }

    // Lively heartbeat waveform
    const bpm = t < 11.4 ? 132 : (t < 16.4 ? 122 : 96);
    const beatCycle = (visualTime * (bpm / 60)) % 1.0;
    const lub = Math.exp(-Math.pow((beatCycle - 0.14) * 14.0, 2.0));
    const dub = Math.exp(-Math.pow((beatCycle - 0.34) * 16.0, 2.0)) * 0.65;
    const heartPulse = Math.min(1.0, lub + dub);

    // -----------------------------------------------------------------------
    // Stage 1: Day 1 — Spiraling Pronuclei & Rapid Tap-to-Split Mitosis (0–6.2s)
    // -----------------------------------------------------------------------
    const effectiveSplit = triggeredGates.has('divide') ? 4 : splitCount;
    cellular.update(t, visualTime, effectiveSplit, splitBurst, camera);
    if (pendingGate && pendingGate.id === 'divide') {
      cellular.group.scale.setScalar(1.0 + Math.sin(visualTime * 4.2) * 0.035 + splitBurst * 0.09);
    } else {
      cellular.group.scale.setScalar(1.0);
    }

    // -----------------------------------------------------------------------
    // Stage 2: Week 6 — Translucent Embryo & Rhythm Heartbeat (5.2–12.0s)
    // -----------------------------------------------------------------------
    if (t >= 5.1 && t <= 12.1) {
      embryo.group.visible = true;
      const emIn = THREE.MathUtils.smoothstep(t, 5.2, 6.7);
      const emOut = 1.0 - THREE.MathUtils.smoothstep(t, 10.6, 12.0);
      const emAlpha = emIn * emOut;

      embryoSkinMat.uniforms.uTime.value = visualTime;
      embryoSkinMat.uniforms.uOpacity.value = emAlpha;
      embryoSkinMat.uniforms.uMaturity.value = THREE.MathUtils.smoothstep(t, 5.6, 11.2) * 0.42;
      embryo.cord.cordMat.uniforms.uTime.value = visualTime;
      embryo.cord.cordMat.uniforms.uOpacity.value = emAlpha;
      embryo.cord.outerMat.uniforms.uOpacity.value = 0.24 * emAlpha;

      const growth = THREE.MathUtils.lerp(0.80, 1.18, THREE.MathUtils.smoothstep(t, 5.4, 11.4));
      embryo.group.scale.setScalar(growth);
      embryo.group.position.y = Math.sin(visualTime * 1.1) * 0.24 + heartBoost * 0.14;
      embryo.group.rotation.y = 0.42 + Math.sin(visualTime * 0.45) * 0.36;
      const beatPop = 1.0 + heartBoost * 0.085;
      embryo.meshHolder.scale.setScalar(beatPop);

      const waitingHeart = pendingGate && pendingGate.id === 'heartbeat';
      const beatLevel = triggeredGates.has('heartbeat') ? 1.0 : (0.28 + beatCount * 0.24);
      const rhythmGlow = waitingHeart ? Math.exp(-Math.pow((rhythmPhase - 0.52) * 4.5, 2.0)) : heartPulse;
      const hGlow = (0.34 * beatLevel + rhythmGlow * 0.85 + heartBoost * 1.1) * emAlpha;
      embryo.heartGlow.scale.setScalar(2.4 + rhythmGlow * 1.55 + heartBoost * 1.85);
      embryo.heartGlow.material.opacity = Math.min(1.0, hGlow * 0.72);

      // Expanding ruby-gold concentric heartbeat wave ring on every rhythm tap!
      if (heartRingPulse > 0.01) {
        const hp = 1.0 - heartRingPulse;
        embryo.heartRing.visible = true;
        embryo.heartRing.scale.setScalar(0.9 + hp * 5.8);
        embryo.heartRing.material.opacity = Math.sin(hp * Math.PI) * 0.82 * emAlpha;
        embryo.heartRing.lookAt(camera.position);
      } else {
        embryo.heartRing.visible = false;
      }

      worldHeartPos.copy(embryo.heartPosLocal);
      embryo.group.localToWorld(worldHeartPos);
      embryoSkinMat.uniforms.uHeartPos.value.copy(worldHeartPos);
      embryoSkinMat.uniforms.uHeartGlow.value = hGlow;
    } else {
      embryo.group.visible = false;
    }

    // -----------------------------------------------------------------------
    // Stage 3: Week 28 — Lively Personified 3D Baby & Swipe-to-Kick (10.8–16.8s)
    // -----------------------------------------------------------------------
    if (t >= 10.7 && t <= 16.9) {
      fetus.group.visible = true;
      const fIn = THREE.MathUtils.smoothstep(t, 10.8, 12.2);
      const fOut = 1.0 - THREE.MathUtils.smoothstep(t, 15.6, 16.8);
      const fAlpha = fIn * fOut;

      fetusSkinMat.uniforms.uTime.value = visualTime;
      fetusSkinMat.uniforms.uOpacity.value = fAlpha;
      fetusSkinMat.uniforms.uMaturity.value = THREE.MathUtils.lerp(0.50, 1.0, THREE.MathUtils.smoothstep(t, 11.0, 15.5));
      fetus.cord.cordMat.uniforms.uTime.value = visualTime;
      fetus.cord.cordMat.uniforms.uOpacity.value = fAlpha;
      fetus.cord.outerMat.uniforms.uOpacity.value = 0.25 * fAlpha;
      fetus.warmAura.material.opacity = (0.28 + kickCoil * 0.22 + kickPulse * 0.34) * fAlpha;

      const growth = THREE.MathUtils.lerp(0.86, 1.18, THREE.MathUtils.smoothstep(t, 11.0, 15.8));
      fetus.group.scale.setScalar(growth);
      const kickArc = Math.sin(kickPulse * Math.PI);
      // Coils tighter as player drags the Swipe-to-Kick track, then explodes outward with BOING!
      fetus.group.position.y = Math.sin(visualTime * 0.9) * 0.22 - kickCoil * 0.25 + kickArc * 0.62;
      fetus.group.rotation.z = Math.sin(visualTime * 0.5) * 0.06 - kickCoil * 0.24 + kickArc * 0.38;
      fetus.group.rotation.x = kickCoil * 0.22 - kickArc * 0.30;

      const breathS = 1.0 + Math.sin(visualTime * 1.6) * 0.018 - kickCoil * 0.06 + kickArc * 0.11;
      fetus.meshHolder.scale.set(breathS, 1.0 - kickCoil * 0.07 + kickArc * 0.09, breathS);

      // Dual golden + aqua concentric shockwave rings + 48 starlight joy-motes!
      if (kickPulse > 0.01) {
        const kp = 1.0 - kickPulse;
        fetus.kickRing.visible = true;
        fetus.kickRing.scale.setScalar(1.1 + kp * 6.4);
        fetus.kickRing.material.opacity = Math.sin(kp * Math.PI) * 0.78 * fAlpha;
        fetus.kickRing.lookAt(camera.position);

        fetus.kickRing2.visible = true;
        const kp2 = Math.max(0, kp - 0.12) / 0.88;
        fetus.kickRing2.scale.setScalar(0.9 + kp2 * 5.6);
        fetus.kickRing2.material.opacity = Math.sin(kp2 * Math.PI) * 0.66 * fAlpha;
        fetus.kickRing2.lookAt(camera.position);

        fetus.joyMat.opacity = Math.sin(kp * Math.PI) * 0.95 * fAlpha;
        const jArr = fetus.joyGeo.attributes.position.array;
        for (let i = 0; i < fetus.joyDirs.length; i++) {
          const d = fetus.joyDirs[i];
          const dist = 0.9 + kp * 6.8;
          jArr[i * 3] = d.x * dist;
          jArr[i * 3 + 1] = d.y * dist;
          jArr[i * 3 + 2] = d.z * dist;
        }
        fetus.joyGeo.attributes.position.needsUpdate = true;
      } else {
        fetus.kickRing.visible = false;
        fetus.kickRing2.visible = false;
        fetus.joyMat.opacity = 0;
      }

      worldHeartPos.set(0.0, 0.2, 0.4);
      fetus.group.localToWorld(worldHeartPos);
      fetusSkinMat.uniforms.uHeartPos.value.copy(worldHeartPos);
      fetusSkinMat.uniforms.uHeartGlow.value = (0.22 + heartPulse * 0.36 + kickCoil * 0.32 + kickArc * 0.55) * fAlpha;
    } else {
      fetus.group.visible = false;
    }

    // -----------------------------------------------------------------------
    // Backdrop & Dynamic Cinema Camera (Stages 1–3: 0–16.4s)
    // -----------------------------------------------------------------------
    if (t < 16.4) {
      backdrop.group.visible = true;
      birth.group.visible = false;
      morning.group.visible = false;
      backdrop.domeMat.uniforms.uTime.value = visualTime;
      const stageBlend = t < 5.6
        ? 0.0
        : (t < 11.4 ? THREE.MathUtils.smoothstep(t, 5.2, 7.0) : 1.0 + THREE.MathUtils.smoothstep(t, 10.8, 12.6));
      backdrop.domeMat.uniforms.uStage.value = stageBlend;
      backdrop.domeMat.uniforms.uEnergy.value = backdropEnergy;
      backdrop.pts.rotation.y = visualTime * (0.06 + backdropEnergy * 0.14);

      const camAngle = t < 11.0
        ? -0.22 + visualTime * 0.12
        : 0.92 + Math.sin(visualTime * 0.32) * 0.65;
      const camDist = t < 5.6
        ? 10.4 - splitBurst * 0.45
        : (t < 11.4 ? 9.8 - heartBoost * 0.35 : 10.4 - kickCoil * 0.55 + Math.sin(kickPulse * Math.PI) * 0.45);
      const camY = 0.60 + Math.sin(visualTime * 0.42) * 0.85;
      camera.position.set(Math.sin(camAngle) * camDist, camY, Math.cos(camAngle) * camDist);
      camera.lookAt(0, 0.15, 0);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 46 + backdropEnergy * 2.5, Math.min(1, dt * 4));
      camera.updateProjectionMatrix();
    } else if (t < 20.6) {
      // ---------------------------------------------------------------------
      // Stage 4: Week 40 — VIBRANT AURORA BIRTH PASSAGE + HOLD-TO-PUSH WARP!
      // ---------------------------------------------------------------------
      backdrop.group.visible = false;
      morning.group.visible = false;
      birth.group.visible = true;

      const baseBp = THREE.MathUtils.clamp((t - 16.4) / 4.2, 0, 1);
      const bp = pendingGate && pendingGate.id === 'birth'
        ? THREE.MathUtils.lerp(0.18, 0.68, pushCharge)
        : Math.max(baseBp, pushCharge * 0.68);
      birth.tunnelMat.uniforms.uTime.value = visualTime;
      birth.tunnelMat.uniforms.uProgress.value = bp;

      const streamSpeed = 16 + bp * 42 + (pushHeld ? 24 : 0);
      const arr = birth.pGeo.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 2] += dt * streamSpeed;
        if (arr[i + 2] > 18) arr[i + 2] -= 68;
      }
      birth.pGeo.attributes.position.needsUpdate = true;

      const zTravel = THREE.MathUtils.lerp(14.0, -34.0, Math.pow(bp, 1.25));
      const shake = pushHeld ? 0.12 * pushCharge : 0;
      camera.position.set(
        Math.sin(visualTime * 2.4) * 0.32 * (1 - bp) + Math.sin(visualTime * 32) * shake,
        Math.cos(visualTime * 2.1) * 0.26 * (1 - bp) + Math.cos(visualTime * 28) * shake,
        zTravel
      );
      camera.lookAt(0, 0, -60);
      const targetFov = THREE.MathUtils.lerp(52, 74, bp) + (pushHeld ? 3.5 : 0);
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();

      blurAmount = bp * 0.24;
      warmth = bp * 0.34;
      whiteFlash = Math.max(whiteFlash, THREE.MathUtils.smoothstep(bp, 0.78, 0.99));
      birthSkyGlow = THREE.MathUtils.smoothstep(bp, 0.62, 1.0);

      if (!birthTriggered && bp > 0.76) {
        birthTriggered = true;
        callbacks.onBirthMoment?.();
      }
    } else {
      // ---------------------------------------------------------------------
      // Stage 5: MOMENT ZERO — DOUBLE-BLINK REVEAL -> 0.001x CHOICE -> POV FINALE!
      // ---------------------------------------------------------------------
      backdrop.group.visible = false;
      birth.group.visible = false;
      morning.group.visible = true;

      const sceneDt = dt * timeScale;
      deliverySceneTime += sceneDt;
      morning.update(
        deliverySceneTime,
        sceneDt,
        choicePhase === 'acting' || choicePhase === 'done'
          ? { action: selectedAction, timer: actionTimer }
          : null
      );

      const mt = t - 20.6;

      // Dynamic First-Person Newborn POV Camera Choreography (with Look-Down-First for Shit & Piss!)
      let camX = Math.sin(deliverySceneTime * 0.42) * 0.14;
      let camY = Math.cos(deliverySceneTime * 0.34) * 0.09;
      let camZ = 0;
      let lookX = Math.sin(deliverySceneTime * 0.25) * 0.22;
      let lookY = 0.42 + Math.cos(deliverySceneTime * 0.3) * 0.08;
      let lookZ = -10.5;
      let targetFov = 54;
      let activeDownBlend = 0;

      if (choicePhase === 'slowing' || choicePhase === 'choosing') {
        targetFov = 52;
      } else if (choicePhase === 'acting' || choicePhase === 'done') {
        if (selectedAction === 'cry') {
          const inhale = THREE.MathUtils.smoothstep(actionTimer, 0.0, 0.34) * (1.0 - THREE.MathUtils.smoothstep(actionTimer, 0.34, 0.50));
          const wailPulse = actionTimer > 0.36 && actionTimer < 4.6 ? Math.pow(Math.abs(Math.sin((actionTimer - 0.36) * 2.3)), 1.5) : 0;
          camX += Math.sin(actionTimer * 36.0) * 0.08 * wailPulse;
          camY += Math.cos(actionTimer * 29.0) * 0.07 * wailPulse;
          targetFov = 54 - inhale * 4.5 + wailPulse * 5.2;
          warmth = 0.18 + wailPulse * 0.22;
        } else if (selectedAction === 'shit') {
          // 1) Look DOWN straight at baby belly & spread kicking legs (0.0 -> 1.48s)
          // 2) Watch explosive fluid eruption launch FROM between baby legs (0.72 -> 1.48s)
          // 3) Sweep UP following the ballistic stream onto Doctor, Dad & Mom (1.48 -> 2.24s)!
          const lookDownIn = THREE.MathUtils.smoothstep(actionTimer, 0.02, 0.46);
          const lookUpOut = THREE.MathUtils.smoothstep(actionTimer, 1.48, 2.24);
          const downBlend = lookDownIn * (1.0 - lookUpOut);
          activeDownBlend = downBlend;

          const strain = actionTimer > 0.20 && actionTimer < 0.74 ? THREE.MathUtils.smoothstep(actionTimer, 0.20, 0.70) : 0;
          const k1 = Math.exp(-Math.pow((actionTimer - 0.76) * 6.0, 2.0));
          const k2 = Math.exp(-Math.pow((actionTimer - 1.82) * 6.0, 2.0));
          const k3 = Math.exp(-Math.pow((actionTimer - 2.88) * 6.0, 2.0));
          const recoil = k1 + k2 * 0.85 + k3 * 0.72;

          camX += Math.sin(actionTimer * 44.0) * (strain * 0.045 + recoil * 0.14);
          camY += downBlend * 0.34 + Math.cos(actionTimer * 38.0) * (strain * 0.045 + recoil * 0.11);
          camZ += -downBlend * 0.16 + recoil * 0.30;

          lookY = THREE.MathUtils.lerp(0.42, -1.48, downBlend) + recoil * 0.16;
          lookZ = THREE.MathUtils.lerp(-10.5, -2.95, downBlend);
          targetFov = 54 + downBlend * 5.0 - strain * 3.5 + recoil * 6.0;
        } else if (selectedAction === 'piss') {
          // 1) Look DOWN straight at baby body & wiggling legs (0.0 -> 1.42s)
          // 2) Watch continuous golden stream launch FROM baby body (0.68 -> 1.42s)
          // 3) Sweep UP riding the golden arc onto Doctor -> Dad -> Mom (1.42 -> 6.8s)!
          const lookDownIn = THREE.MathUtils.smoothstep(actionTimer, 0.02, 0.44);
          const lookUpOut = THREE.MathUtils.smoothstep(actionTimer, 1.42, 2.18);
          const downBlend = lookDownIn * (1.0 - lookUpOut);
          activeDownBlend = downBlend;

          const aimX = actionTimer < 3.25
            ? 0
            : (actionTimer < 4.75
              ? THREE.MathUtils.lerp(0, 1.45, THREE.MathUtils.smoothstep(actionTimer, 3.25, 3.80))
              : THREE.MathUtils.lerp(1.45, -1.45, THREE.MathUtils.smoothstep(actionTimer, 4.75, 5.35)));
          const activeUpStream = (actionTimer > 1.65 && actionTimer < 6.9) ? 1.0 : 0.0;

          camY += downBlend * 0.32;
          camZ += -downBlend * 0.14;
          lookX += aimX * activeUpStream * (1.0 - downBlend);
          lookY = THREE.MathUtils.lerp(0.42 + activeUpStream * 0.24, -1.46, downBlend);
          lookZ = THREE.MathUtils.lerp(-10.5, -2.92, downBlend);
          targetFov = 54 + downBlend * 4.5 + activeUpStream * 3.0;
        }
      }

      // Portrait-mobile framing compensation so Doctor, Mom & Dad all fit cleanly on narrow phones!
      if (camera.aspect < 0.85) {
        const portraitFactor = THREE.MathUtils.clamp((0.85 - camera.aspect) / 0.40, 0, 1);
        camZ += portraitFactor * 2.8 * (1.0 - activeDownBlend * 0.72);
        targetFov += portraitFactor * 16.0 * (1.0 - activeDownBlend * 0.55);
      }

      camera.position.set(camX, camY, camZ);
      camera.lookAt(lookX, lookY, lookZ);
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6.5));
      camera.updateProjectionMatrix();

      whiteFlash = Math.max(whiteFlash, 1.0 - THREE.MathUtils.smoothstep(mt, 0.0, 0.95));
      warmth = Math.max(warmth, THREE.MathUtils.lerp(0.28, 0.08, THREE.MathUtils.smoothstep(mt, 1.0, 2.4)));
      birthSkyGlow = 1.0;

      // Interactive Double-Blink Eyelid Reveal!
      let targetLid = 1.0;
      if (mt < 0.65) {
        targetLid = THREE.MathUtils.smoothstep(mt, 0.0, 0.65) * 0.14;
      } else if (!triggeredGates.has('eyes')) {
        const flutter = Math.sin(visualTime * 3.0) * 0.04;
        targetLid = blinkCount === 0 ? 0.16 + flutter : 0.58 + flutter;
      } else {
        targetLid = THREE.MathUtils.lerp(0.58, 1.0, THREE.MathUtils.smoothstep(mt, 1.25, 2.0));
      }
      eyelidSmooth = THREE.MathUtils.lerp(eyelidSmooth, targetLid, Math.min(1, dt * 10.0));
      eyelidOpen = THREE.MathUtils.clamp(eyelidSmooth, 0.02, 1.0);

      // Crisp focus snaps cleanly right after 2nd blink before 0.001x bullet time!
      blurAmount = !triggeredGates.has('eyes')
        ? (blinkCount === 0 ? 0.42 : 0.18)
        : THREE.MathUtils.lerp(0.18, 0.0, THREE.MathUtils.smoothstep(mt, 1.25, 2.15));
    }

    // Active poetic caption (or First-Act caption during Cry / Shit / Piss!)
    let activeChapter = null;
    if ((choicePhase === 'acting' || choicePhase === 'done') && selectedAction && ACTION_CAPTIONS[selectedAction]) {
      const cap = ACTION_CAPTIONS[selectedAction];
      const capStart = selectedAction === 'cry' ? 0.55 : 1.75;
      const capEnd = selectedAction === 'cry' ? 5.9 : 7.4;
      const op = THREE.MathUtils.smoothstep(actionTimer, capStart, capStart + 0.65) *
        (1.0 - THREE.MathUtils.smoothstep(actionTimer, capEnd - 0.65, capEnd));
      activeChapter = { ...cap, opacity: op };
    } else if (choicePhase === 'none') {
      for (const ch of TIMELAPSE_CHAPTERS) {
        if (t >= ch.start && t <= ch.end) {
          const fadeIn = THREE.MathUtils.smoothstep(t, ch.start, ch.start + 0.65);
          const fadeOut = 1.0 - THREE.MathUtils.smoothstep(t, ch.end - 0.65, ch.end);
          activeChapter = { ...ch, opacity: fadeIn * fadeOut };
          break;
        }
      }
    }

    return {
      elapsed: t,
      heartPulse,
      whiteFlash,
      eyelidOpen,
      blurAmount,
      warmth,
      birthSkyGlow,
      activeChapter,
      pendingGate,
      gateState: {
        splitCount,
        splitTarget: 4,
        beatCount,
        beatTarget: 3,
        rhythmPhase,
        lastBeatQuality: beatQualityTimer > 0 ? lastBeatQuality : '',
        kickCoil,
        pushCharge,
        pushHeld,
        blinkCount,
        blinkTarget: 2
      },
      choicePhase,
      timeScale,
      slowIntensity,
      selectedAction,
      actionTimer
    };
  }

  return {
    root,
    start,
    stop,
    tapDivide,
    tapHeartbeat,
    setSwipeProgress,
    triggerKick,
    setPushHeld,
    tapBlinkOpen,
    triggerPhaseGate,
    enterBulletTimeChoice,
    selectBirthAction,
    rewindToChoice: () => enterBulletTimeChoice(true),
    getElapsed: () => elapsed,
    getChoicePhase: () => choicePhase,
    getSelectedAction: () => selectedAction,
    getTimeScale: () => timeScale,
    getPendingGate: () => pendingGate,
    isActive: () => active,
    seekTo(sec) {
      if (!active) start();
      resetMechanics();
      elapsed = Math.max(0, sec);
      for (const g of INTERACTIVE_GATES) {
        if (g.time < elapsed - 0.05) triggeredGates.add(g.id);
      }
      if (triggeredGates.has('divide')) splitCount = 4;
      if (triggeredGates.has('heartbeat')) beatCount = 3;
      if (triggeredGates.has('birth')) pushCharge = 1.0;
      if (triggeredGates.has('eyes')) {
        blinkCount = 2;
        eyelidSmooth = 1.0;
      }
      pendingGate = null;
      if (elapsed >= 19.6) birthTriggered = true;
      if (elapsed < CHOICE_TRIGGER_TIME) {
        choicePhase = 'none';
        timeScale = 1.0;
        slowIntensity = 0.0;
        selectedAction = null;
        actionTimer = 0;
        bulletTimeNotified = false;
        eyesOpenedNotified = false;
        morning.resetActionVFX();
      }
    },
    update
  };
}
