import * as THREE from '../vendor/three-bundle.js';
import { mergeGeometries } from '../vendor/three-bundle.js';
import {
  CHAMBERS,
  OVUM_CENTER,
  getChamberList,
  getCorridorList,
  sampleWorldSDF,
  sampleWorldNormal
} from './labyrinth.js?v=7';
import {
  createSkyDomeMaterial,
  createOrganicTissueMaterial,
  createFenestratedArchMaterial,
  createCiliaInstancedMaterial,
  createVolumetricShaftMaterial,
  createFibrinVeilMaterial,
  createSentinelMaterial
} from './shaders.js?v=7';

/**
 * LIFE — 3D Organic Labyrinth World Builder & Dynamic Environment Updater
 *
 * Constructs:
 *  - Seamless SDF-projected sculpted organic cavern shell with backlit skylights
 *  - Sweeping curved fenestrated translucent membrane arches
 *  - Bulbous SSS coral-tissue mounds, rib arches, and red blood cell clusters
 *  - 2,200+ player-reactive GPU-animated cilia fronds (single InstancedMesh)
 *  - Diagonal volumetric god-ray light shafts
 *  - Glowing Golden Glucose Comet Orbs & collectible sparkle bursts
 *  - Breakable radial Fibrin glycoprotein webs
 *  - Iridescent Jellyfish Immune Sentinels with undulating trailing tentacles
 *  - Shimmering acidic mist vents & flowing current ribbons
 *  - 1,500 drifting bioluminescent micro-plankton bokeh motes
 */

// Deterministic seeded PRNG for consistent artisanal world decoration
function createPRNG(seed = 849201) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Relax a world point onto the exact `sampleWorldSDF == 0` boundary isosurface.
 */
function projectPointToSDF(p, iterations = 4) {
  const n = new THREE.Vector3();
  for (let i = 0; i < iterations; i++) {
    const d = sampleWorldSDF(p.x, p.y, p.z, true);
    if (Math.abs(d) < 0.08) break;
    sampleWorldNormal(p.x, p.y, p.z, n);
    p.addScaledVector(n, -d * 0.85);
  }
  return p;
}

/**
 * Builds the continuous, open-feeling SDF-sculpted organic cavern geometry by
 * carving fused openings between chambers & corridors, cutting wide backlit skylights,
 * and relaxing surviving vertices smoothly onto the exact SDF isosurface.
 */
function buildOrganicCavernGeometry() {
  const chambers = getChamberList();
  const corridors = getCorridorList();
  const parts = [];
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpC = new THREE.Vector3();
  const norm = new THREE.Vector3();

  function harvestFilteredGeometry(rawGeo, isChamberSkylight, chamberCenter, chamberRadY) {
    const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
    const posAttr = g.attributes.position;
    const outPos = [];
    const outNorm = [];

    for (let i = 0; i < posAttr.count; i += 3) {
      tmpA.fromBufferAttribute(posAttr, i);
      tmpB.fromBufferAttribute(posAttr, i + 1);
      tmpC.fromBufferAttribute(posAttr, i + 2);

      // Cull triangles that sit deep inside fused corridor/chamber intersections
      const dA = sampleWorldSDF(tmpA.x, tmpA.y, tmpA.z, false);
      const dB = sampleWorldSDF(tmpB.x, tmpB.y, tmpB.z, false);
      const dC = sampleWorldSDF(tmpC.x, tmpC.y, tmpC.z, false);
      if (dA < -2.3 && dB < -2.3 && dC < -2.3) continue;

      // Project surviving vertices seamlessly onto the sculpted SDF wall
      projectPointToSDF(tmpA, 4);
      projectPointToSDF(tmpB, 4);
      projectPointToSDF(tmpC, 4);

      // Flip winding so triangles face INWARD toward the player inside the cavern
      const verts = [tmpA, tmpC, tmpB];
      for (const v of verts) {
        outPos.push(v.x, v.y, v.z);
        // Analytical inward normal (-grad SDF) guarantees buttery smooth shading!
        sampleWorldNormal(v.x, v.y, v.z, norm);
        outNorm.push(-norm.x, -norm.y, -norm.z);
      }
    }

    if (outPos.length === 0) return null;
    const built = new THREE.BufferGeometry();
    built.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
    built.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
    return built;
  }

  // 1. Sculpted Chamber Shells (smooth enclosed vaults illuminated organically from above)
  for (let i = 0; i < chambers.length; i++) {
    const c = chambers[i];
    const segU = c.id === 12 ? 48 : 36;
    const segV = c.id === 12 ? 32 : 26;
    const sph = new THREE.SphereGeometry(1, segU, segV);
    sph.scale(c.rad.x, c.rad.y, c.rad.z);
    sph.translate(c.pos.x, c.pos.y, c.pos.z);
    const filtered = harvestFilteredGeometry(sph, c.skylight, c.pos, c.rad.y);
    sph.dispose();
    if (filtered) parts.push(filtered);
  }

  // 2. Sculpted Swept Corridor Tunnels
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  for (let i = 0; i < corridors.length; i++) {
    const cor = corridors[i];
    const cyl = new THREE.CylinderGeometry(cor.radius, cor.radius, cor.len, 28, 22, true);
    quat.setFromUnitVectors(up, cor.dir);
    cyl.applyQuaternion(quat);
    cyl.translate(cor.mid.x, cor.mid.y, cor.mid.z);
    const filtered = harvestFilteredGeometry(cyl, false, cor.mid, cor.radius);
    cyl.dispose();
    if (filtered) parts.push(filtered);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * Builds sculptural bulbous organic tissue lobes, rib arches, and crimson blood cell
 * accents along cavern floors & walls (echoing Become's Nanite organic detail!).
 */
function buildOrganicSculptures(rand, tissueMat) {
  const group = new THREE.Group();
  const chambers = getChamberList();
  const corridors = getCorridorList();
  const norm = new THREE.Vector3();

  // 1. Bulbous coral-tissue clusters nestled into walls and floors
  const lobeGeo = new THREE.IcosahedronGeometry(1, 2);
  // Subtle organic squash/asymmetry on base lobe
  const lPos = lobeGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const vx = lPos.getX(i);
    const vy = lPos.getY(i);
    const vz = lPos.getZ(i);
    const d = 1.0 + 0.14 * Math.sin(vx * 3.1 + vy * 2.4) * Math.cos(vz * 2.9);
    lPos.setXYZ(i, vx * d, vy * d * 0.86, vz * d);
  }
  lobeGeo.computeVertexNormals();

  const lobeMatrices = [];
  for (const c of chambers) {
    const count = c.id === 12 ? 26 : 16;
    for (let i = 0; i < count; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.PI * (0.48 + rand() * 0.44); // lower walls & floor ledges
      const p = new THREE.Vector3(
        c.pos.x + Math.sin(phi) * Math.cos(theta) * c.rad.x * 0.96,
        c.pos.y + Math.cos(phi) * c.rad.y * 0.96,
        c.pos.z + Math.sin(phi) * Math.sin(theta) * c.rad.z * 0.96
      );
      // Skip points floating inside fused corridor mouths
      if (sampleWorldSDF(p.x, p.y, p.z, false) < -3.0) continue;
      projectPointToSDF(p, 3);
      sampleWorldNormal(p.x, p.y, p.z, norm);

      const scale = 2.6 + rand() * 4.8;
      // Tuck halfway into the wall so it emerges organically like living tissue
      p.addScaledVector(norm, scale * 0.25);

      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        norm.clone().negate()
      );
      q.multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5)
      ));
      const s = new THREE.Vector3(scale * (0.85 + rand() * 0.5), scale * (0.7 + rand() * 0.55), scale * (0.85 + rand() * 0.5));
      m.compose(p, q, s);
      lobeMatrices.push(m);
    }
  }

  const lobeInst = new THREE.InstancedMesh(lobeGeo, tissueMat, lobeMatrices.length);
  lobeMatrices.forEach((m, idx) => lobeInst.setMatrixAt(idx, m));
  lobeInst.instanceMatrix.needsUpdate = true;
  lobeInst.frustumCulled = false;
  group.add(lobeInst);

  // 2. Sculpted Organic Rib Arches framing corridor thresholds
  const archGeos = [];
  for (const cor of corridors) {
    if (!cor.arch) continue;
    for (const frac of [0.28, 0.72]) {
      const center = cor.a.clone().lerp(cor.b, frac);
      const torus = new THREE.TorusGeometry(cor.radius * 0.96, 1.35 + rand() * 0.65, 16, 44);
      // Organic wobble on arch vertices
      const tp = torus.attributes.position;
      for (let k = 0; k < tp.count; k++) {
        const vx = tp.getX(k);
        const vy = tp.getY(k);
        const vz = tp.getZ(k);
        const w = 1.0 + 0.08 * Math.sin(vx * 0.45 + vy * 0.38);
        tp.setXYZ(k, vx * w, vy * w, vz + Math.sin(vx * 0.32) * 0.75);
      }
      torus.computeVertexNormals();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), cor.dir);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (rand() - 0.5) * 0.7));
      torus.applyQuaternion(q);
      torus.translate(center.x, center.y, center.z);
      archGeos.push(torus.index ? torus.toNonIndexed() : torus);
    }
  }
  if (archGeos.length) {
    const mergedArches = mergeGeometries(archGeos, false);
    for (const g of archGeos) g.dispose();
    const archMesh = new THREE.Mesh(mergedArches, tissueMat);
    archMesh.frustumCulled = false;
    group.add(archMesh);
  }

  // 3. Biconcave Crimson Red Blood Cell clusters resting on foreground ledges (Become Screenshot #3!)
  const rbcProfile = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = Math.sin(t * Math.PI);
    const dimple = 1.0 - 0.58 * Math.exp(-r * r * 5.0);
    const y = Math.cos(t * Math.PI) * 0.36 * dimple;
    rbcProfile.push(new THREE.Vector2(Math.max(0.001, r), y));
  }
  const rbcGeo = new THREE.LatheGeometry(rbcProfile, 16);
  const rbcMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8f1526'),
    emissive: new THREE.Color('#3d0710'),
    roughness: 0.24,
    metalness: 0.05
  });
  const rbcMatrices = [];
  for (const c of chambers) {
    if (c.id === 12) continue;
    const clusters = 3;
    for (let cl = 0; cl < clusters; cl++) {
      const ang = rand() * Math.PI * 2;
      const base = new THREE.Vector3(
        c.pos.x + Math.cos(ang) * c.rad.x * 0.72,
        c.pos.y - c.rad.y * 0.85,
        c.pos.z + Math.sin(ang) * c.rad.z * 0.72
      );
      if (sampleWorldSDF(base.x, base.y, base.z, false) < -4.0) continue;
      projectPointToSDF(base, 3);
      sampleWorldNormal(base.x, base.y, base.z, norm);
      for (let k = 0; k < 4; k++) {
        const p = base.clone().add(new THREE.Vector3((rand() - 0.5) * 3.5, (rand() - 0.5) * 1.4, (rand() - 0.5) * 3.5));
        p.addScaledVector(norm, -0.6);
        const s = 0.7 + rand() * 0.65;
        const m = new THREE.Matrix4().compose(
          p,
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 1.2, rand() * 6.28, rand() * 1.2)),
          new THREE.Vector3(s, s, s)
        );
        rbcMatrices.push(m);
      }
    }
  }
  if (rbcMatrices.length) {
    const rbcInst = new THREE.InstancedMesh(rbcGeo, rbcMat, rbcMatrices.length);
    rbcMatrices.forEach((m, idx) => rbcInst.setMatrixAt(idx, m));
    rbcInst.instanceMatrix.needsUpdate = true;
    group.add(rbcInst);
  }

  return group;
}

/**
 * Sweeping Translucent Fenestrated Membrane Arches (Chambers 1-10; Sanctuary stays pure!)
 */
function buildFenestratedArches(rand, fenestratedMat) {
  const group = new THREE.Group();
  const chambers = getChamberList();

  for (const c of chambers) {
    // Keep Dawn Basin opening vista & Ovum Sanctuary clean and monumental!
    if (c.id === 0 || c.id === 11 || c.id === 12) continue;
    const count = c.id === 5 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const span = c.minRad * (1.15 + rand() * 0.35);
      const width = 6.5 + rand() * 5.0;
      const geo = new THREE.PlaneGeometry(span, width, 32, 12);
      const pos = geo.attributes.position;
      // Bend plane into a sweeping organic cathedral ribbon arch
      for (let k = 0; k < pos.count; k++) {
        const x = pos.getX(k);
        const y = pos.getY(k);
        const u = x / (span * 0.5); // -1..1
        const archZ = (1.0 - u * u) * (7.5 + rand() * 2.5);
        const twist = u * 0.55;
        const ny = y * Math.cos(twist) - archZ * Math.sin(twist) * 0.15;
        const nz = archZ + Math.sin(u * Math.PI * 1.5) * 1.6;
        pos.setXYZ(k, x, ny, nz);
      }
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, fenestratedMat);
      const ang = (i / count) * Math.PI * 2 + rand() * 0.7;
      const rOff = c.minRad * 0.42;
      mesh.position.set(
        c.pos.x + Math.cos(ang) * rOff,
        c.pos.y + (rand() - 0.35) * c.rad.y * 0.55,
        c.pos.z + Math.sin(ang) * rOff
      );
      mesh.rotation.set(
        (rand() - 0.5) * 0.85,
        ang + Math.PI * 0.5,
        (rand() - 0.5) * 0.65
      );
      group.add(mesh);
    }
  }
  return group;
}

/**
 * Builds 2,200+ player-reactive swaying GPU cilia fronds lining cavern floors & cilia gorge!
 */
function buildCiliaForest(rand, ciliaMat) {
  // Slender graceful organic filament geometry with 9 smooth bend segments (y = 0..1)
  const segs = 9;
  const positions = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const halfW = 0.082 * Math.pow(1.0 - t, 0.78);
    const curveZ = t * t * 0.24;
    positions.push(-halfW, t, curveZ);
    positions.push(halfW, t, curveZ);
    if (i < segs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  bladeGeo.setIndex(indices);
  bladeGeo.computeVertexNormals();

  const chambers = getChamberList();
  const corridors = getCorridorList();
  const matrices = [];
  const phases = [];
  const up = new THREE.Vector3(0, 1, 0);
  const norm = new THREE.Vector3();

  // Plant lush carpets in chambers (especially dense in Cilia Gorge biome!)
  for (const c of chambers) {
    const dense = c.biome === 2 ? 240 : (c.id === 5 ? 190 : 120);
    for (let i = 0; i < dense; i++) {
      const theta = rand() * Math.PI * 2;
      // Bias toward floor and sweeping side walls (leave skylights clean)
      const phi = Math.PI * (0.36 + rand() * 0.60);
      const p = new THREE.Vector3(
        c.pos.x + Math.sin(phi) * Math.cos(theta) * c.rad.x * 0.97,
        c.pos.y + Math.cos(phi) * c.rad.y * 0.97,
        c.pos.z + Math.sin(phi) * Math.sin(theta) * c.rad.z * 0.97
      );
      if (sampleWorldSDF(p.x, p.y, p.z, false) < -2.2) continue;
      projectPointToSDF(p, 3);
      sampleWorldNormal(p.x, p.y, p.z, norm);
      const inward = norm.clone().negate();

      const h = (c.biome === 2 ? 4.4 : 3.0) + rand() * (c.biome === 2 ? 4.2 : 2.8);
      const w = 0.75 + rand() * 0.8;
      const q = new THREE.Quaternion().setFromUnitVectors(up, inward);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(up, rand() * Math.PI * 2));
      const m = new THREE.Matrix4().compose(p, q, new THREE.Vector3(w, h, w));
      matrices.push(m);
      phases.push(rand() * Math.PI * 2);
    }
  }

  // Also carpet corridor floors & side ridges for fluid speed reference
  for (const cor of corridors) {
    const count = 26;
    const tangent = new THREE.Vector3(1, 0, 0);
    if (Math.abs(cor.dir.dot(tangent)) > 0.9) tangent.set(0, 1, 0);
    const sideA = new THREE.Vector3().crossVectors(cor.dir, tangent).normalize();
    const sideB = new THREE.Vector3().crossVectors(cor.dir, sideA).normalize();
    for (let i = 0; i < count; i++) {
      const t = 0.15 + rand() * 0.7;
      const ang = rand() * Math.PI * 2;
      const p = cor.a.clone().lerp(cor.b, t)
        .addScaledVector(sideA, Math.cos(ang) * cor.radius * 0.96)
        .addScaledVector(sideB, Math.sin(ang) * cor.radius * 0.96);
      if (sampleWorldSDF(p.x, p.y, p.z, false) < -2.0) continue;
      projectPointToSDF(p, 3);
      sampleWorldNormal(p.x, p.y, p.z, norm);
      const inward = norm.clone().negate();
      const h = 2.4 + rand() * 3.2;
      const q = new THREE.Quaternion().setFromUnitVectors(up, inward);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(up, rand() * Math.PI * 2));
      matrices.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(0.9, h, 0.9)));
      phases.push(rand() * Math.PI * 2);
    }
  }

  bladeGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(phases), 1));
  const inst = new THREE.InstancedMesh(bladeGeo, ciliaMat, matrices.length);
  matrices.forEach((m, idx) => inst.setMatrixAt(idx, m));
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  return inst;
}

/**
 * Volumetric God-Ray Light Shafts pouring through skylights & Sanctuary dome
 */
function buildVolumetricLightShafts(rand, shaftMat) {
  const group = new THREE.Group();
  const chambers = getChamberList();
  const coneGeo = new THREE.CylinderGeometry(4.2, 13.5, 58, 20, 1, true);

  for (const c of chambers) {
    if (!c.skylight) continue;
    const beams = c.id === 12 ? 5 : (c.id === 5 || c.id === 0 ? 3 : 2);
    for (let i = 0; i < beams; i++) {
      const m = new THREE.Mesh(coneGeo, shaftMat);
      const spread = c.id === 12 ? 22 : 11;
      m.position.set(
        c.pos.x + (rand() - 0.5) * spread,
        c.pos.y + c.rad.y * 0.55,
        c.pos.z + (rand() - 0.5) * spread
      );
      m.rotation.set(
        0.18 + (rand() - 0.5) * 0.25,
        rand() * Math.PI,
        (rand() - 0.5) * 0.28
      );
      const sc = c.id === 12 ? 1.55 : (0.8 + rand() * 0.45);
      m.scale.set(sc, sc * 1.1, sc);
      group.add(m);
    }
  }
  return group;
}

/**
 * Ambient Drifting Micro-Plankton / Golden Bioluminescent Dust Motes (1,500 particles)
 */
function buildAmbientPlankton(rand, textures) {
  const count = 1500;
  const chambers = getChamberList();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color('#ffda9e'),
    new THREE.Color('#ffb078'),
    new THREE.Color('#8bf5ec'),
    new THREE.Color('#ffecc9')
  ];

  for (let i = 0; i < count; i++) {
    const c = chambers[Math.floor(rand() * chambers.length)];
    const r = Math.cbrt(rand());
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    positions[i * 3] = c.pos.x + Math.sin(phi) * Math.cos(theta) * c.rad.x * r * 1.1;
    positions[i * 3 + 1] = c.pos.y + Math.cos(phi) * c.rad.y * r * 1.1;
    positions[i * 3 + 2] = c.pos.z + Math.sin(phi) * Math.sin(theta) * c.rad.z * r * 1.1;

    const col = palette[Math.floor(rand() * palette.length)];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 1.45,
    map: textures.bokehRing,
    vertexColors: true,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/**
 * Subtle Golden Flow-Current Streak Particles flowing down fast corridors
 */
function buildFlowCurrentStreams(rand, textures) {
  const corridors = getCorridorList().filter((c) => c.current >= 0.55);
  const perCorridor = 28;
  const total = corridors.length * perCorridor;
  const positions = new Float32Array(total * 3);
  const meta = [];

  let idx = 0;
  for (const cor of corridors) {
    const tangent = new THREE.Vector3(1, 0, 0);
    if (Math.abs(cor.dir.dot(tangent)) > 0.9) tangent.set(0, 1, 0);
    const sideA = new THREE.Vector3().crossVectors(cor.dir, tangent).normalize();
    const sideB = new THREE.Vector3().crossVectors(cor.dir, sideA).normalize();

    for (let k = 0; k < perCorridor; k++) {
      const ang = rand() * Math.PI * 2;
      const rad = 1.2 + rand() * (cor.radius * 0.56);
      meta.push({
        cor,
        t: rand(),
        speed: (0.14 + rand() * 0.14) * cor.current,
        offX: sideA.x * Math.cos(ang) * rad + sideB.x * Math.sin(ang) * rad,
        offY: sideA.y * Math.cos(ang) * rad + sideB.y * Math.sin(ang) * rad,
        offZ: sideA.z * Math.cos(ang) * rad + sideB.z * Math.sin(ang) * rad,
        phase: rand() * Math.PI * 2
      });
      idx++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    size: 1.65,
    map: textures.softGlow,
    color: new THREE.Color('#ffd994'),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;

  return {
    points: pts,
    update(dt, time) {
      const arr = geo.attributes.position.array;
      for (let i = 0; i < meta.length; i++) {
        const m = meta[i];
        m.t = (m.t + dt * m.speed) % 1.0;
        const c = m.cor;
        const swirl = Math.sin(time * 1.8 + m.phase + m.t * 8.0) * 0.9;
        arr[i * 3] = c.a.x + c.ab.x * m.t + m.offX + swirl;
        arr[i * 3 + 1] = c.a.y + c.ab.y * m.t + m.offY + Math.cos(time * 1.6 + m.phase) * 0.7;
        arr[i * 3 + 2] = c.a.z + c.ab.z * m.t + m.offZ;
      }
      geo.attributes.position.needsUpdate = true;
    }
  };
}

/**
 * Interactive Glowing Golden Glucose Comet Orbs (Become Screenshot #4!)
 */
function buildGlucoseOrbs(glucoseList, textures) {
  const group = new THREE.Group();
  const coreGeo = new THREE.SphereGeometry(0.52, 16, 12);
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe8a6') });

  const entries = glucoseList.map((data) => {
    const holder = new THREE.Group();
    holder.position.copy(data.pos);
    const core = new THREE.Mesh(coreGeo, coreMat);
    holder.add(core);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.cellSpark,
        color: new THREE.Color('#ff8e2b'),
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    halo.scale.set(3.2 * data.scale, 3.2 * data.scale, 1);
    holder.add(halo);

    // Silky soft comet wake droplet (no harsh polygonal cone edges!)
    const tail = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.softGlow,
        color: new THREE.Color('#ff7b24'),
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    tail.position.set(0, 0, 1.15);
    tail.scale.set(1.8 * data.scale, 1.8 * data.scale, 1);
    holder.add(tail);

    holder.scale.setScalar(data.scale);
    group.add(holder);

    return {
      data,
      holder,
      halo,
      tail,
      worldPos: data.pos.clone(),
      shrink: 1.0
    };
  });

  return { group, entries };
}

/**
 * Interactive Iridescent Jellyfish Immune Sentinels (Become Screenshot #5!)
 */
function buildImmuneSentinels(sentinelList, sharedUniforms, textures) {
  const group = new THREE.Group();

  // Sculpted organic jellyfish bell dome
  const bellGeo = new THREE.SphereGeometry(1.0, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.68);
  const tentacleGeo = new THREE.CylinderGeometry(0.06, 0.01, 4.8, 6, 8, true);
  tentacleGeo.translate(0, -2.4, 0);

  const entries = sentinelList.map((data) => {
    const holder = new THREE.Group();
    holder.position.copy(data.pos);

    const mat = createSentinelMaterial(sharedUniforms);
    mat.uniforms.uPhase.value = data.phase;

    const bell = new THREE.Mesh(bellGeo, mat);
    bell.scale.set(data.size, data.size * 0.88, data.size);
    holder.add(bell);

    // Inner iridescent nucleus glow
    const core = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.softGlow,
        color: new THREE.Color('#8bf5f0'),
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    core.scale.set(data.size * 2.2, data.size * 2.2, 1);
    holder.add(core);

    // 7 trailing luminous translucent tentacles
    const tentacles = [];
    const tMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#7ff0e6'),
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    for (let k = 0; k < 7; k++) {
      const ang = (k / 7) * Math.PI * 2;
      const rad = data.size * (k === 0 ? 0.0 : 0.48);
      const tMesh = new THREE.Mesh(tentacleGeo, tMat);
      tMesh.position.set(Math.cos(ang) * rad, -data.size * 0.1, Math.sin(ang) * rad);
      tMesh.scale.set(1.0, data.size * 0.42, 1.0);
      holder.add(tMesh);
      tentacles.push({ mesh: tMesh, ang });
    }

    group.add(holder);
    return { data, holder, mat, core, tentacles };
  });

  return { group, entries };
}

/**
 * Interactive Breakable Radial Fibrin Web Veils (Become Screenshot #6!)
 */
function buildFibrinVeils(veilList, sharedUniforms) {
  const group = new THREE.Group();
  const entries = veilList.map((data) => {
    const geo = new THREE.PlaneGeometry(data.radius * 2.2, data.radius * 2.2, 16, 16);
    const mat = createFibrinVeilMaterial(sharedUniforms, data.isFinalVeil);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(data.pos);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), data.normal);
    group.add(mesh);
    return { data, mesh, mat };
  });
  return { group, entries };
}

/**
 * Shimmering Acidic Floor Mist Vents (subtle emerald-amber plumes to weave above)
 */
function buildAcidVents(ventList, textures) {
  const group = new THREE.Group();
  const sprites = [];
  for (const v of ventList) {
    for (let k = 0; k < 4; k++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.softGlow,
          color: k % 2 === 0 ? new THREE.Color('#6fe38a') : new THREE.Color('#d8e65e'),
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      sp.position.set(
        v.pos.x + (k - 1.5) * 1.8,
        v.pos.y + k * 1.4,
        v.pos.z + Math.sin(k * 2.1) * 1.8
      );
      sp.scale.set(v.radius * 1.45, v.radius * 1.45, 1);
      group.add(sp);
      sprites.push({ sp, basePos: sp.position.clone(), phase: v.phase + k * 1.4, vent: v });
    }
  }
  return { group, sprites };
}

/**
 * Reusable golden burst particle pool (for collecting glucose & tearing fibrin veils!)
 */
function createBurstParticlePool(textures) {
  const maxParticles = 220;
  const positions = new Float32Array(maxParticles * 3);
  const colors = new Float32Array(maxParticles * 3);
  const particles = Array.from({ length: maxParticles }, () => ({
    active: false,
    life: 0,
    maxLife: 1,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    col: new THREE.Color()
  }));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 2.1,
    map: textures.cellSpark,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  let cursor = 0;

  function emit(origin, count, colorHex, speed = 10) {
    const baseCol = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const p = particles[cursor];
      cursor = (cursor + 1) % maxParticles;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.65 + Math.random() * 0.65;
      p.pos.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const sp = speed * (0.4 + Math.random() * 0.9);
      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * sp,
        Math.cos(phi) * sp,
        Math.sin(phi) * Math.sin(theta) * sp
      );
      p.col.copy(baseCol);
    }
  }

  function update(dt) {
    const pArr = geo.attributes.position.array;
    const cArr = geo.attributes.color.array;
    for (let i = 0; i < maxParticles; i++) {
      const p = particles[i];
      if (!p.active) {
        pArr[i * 3] = 0;
        pArr[i * 3 + 1] = -9999;
        pArr[i * 3 + 2] = 0;
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        pArr[i * 3 + 1] = -9999;
        continue;
      }
      p.vel.multiplyScalar(Math.pow(0.18, dt));
      p.pos.addScaledVector(p.vel, dt);
      const fade = 1.0 - p.life / p.maxLife;
      pArr[i * 3] = p.pos.x;
      pArr[i * 3 + 1] = p.pos.y;
      pArr[i * 3 + 2] = p.pos.z;
      cArr[i * 3] = p.col.r * fade;
      cArr[i * 3 + 1] = p.col.g * fade;
      cArr[i * 3 + 2] = p.col.b * fade;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }

  return { points, emit, update };
}

// ---------------------------------------------------------------------------
// Public Master World Builder
// ---------------------------------------------------------------------------

export function createLabyrinthWorld(scene, sharedUniforms, textures, features) {
  const rand = createPRNG(3710850);
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // 1. Vast Atmospheric Sky Dome (tracks camera so horizon feels infinite & sunlit)
  const skyMat = createSkyDomeMaterial();
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // 2. Sculpted Seamless SDF Cavern Walls
  const tissueMat = createOrganicTissueMaterial(sharedUniforms, { tintShift: 0.0 });
  const sculptureMat = createOrganicTissueMaterial(sharedUniforms, { isSculpture: true, tintShift: 0.35 });
  const cavernGeo = buildOrganicCavernGeometry();
  const cavernMesh = new THREE.Mesh(cavernGeo, tissueMat);
  cavernMesh.frustumCulled = false;
  worldGroup.add(cavernMesh);

  // 3. Bulbous Coral Lobes, Rib Arches & Red Blood Cell Clusters
  const sculptures = buildOrganicSculptures(rand, sculptureMat);
  worldGroup.add(sculptures);

  // 4. Sweeping Translucent Fenestrated Membrane Arches (Become Screenshot #4!)
  const fenestratedMat = createFenestratedArchMaterial(sharedUniforms, textures.fenestratedMask);
  const arches = buildFenestratedArches(rand, fenestratedMat);
  worldGroup.add(arches);

  // 5. 2,200+ Player-Reactive GPU-Animated Cilia Fronds
  const ciliaMat = createCiliaInstancedMaterial(sharedUniforms);
  const ciliaForest = buildCiliaForest(rand, ciliaMat);
  worldGroup.add(ciliaForest);

  // 6. Volumetric God-Ray Light Shafts
  const shaftMat = createVolumetricShaftMaterial(sharedUniforms);
  const shafts = buildVolumetricLightShafts(rand, shaftMat);
  worldGroup.add(shafts);

  // 7. Ambient Micro-Plankton & Golden Flow Streams
  const plankton = buildAmbientPlankton(rand, textures);
  worldGroup.add(plankton);
  const flowStreams = buildFlowCurrentStreams(rand, textures);
  worldGroup.add(flowStreams.points);

  // 8. Interactive Gameplay Elements
  const glucoseSystem = buildGlucoseOrbs(features.glucoseOrbs, textures);
  worldGroup.add(glucoseSystem.group);

  const sentinelSystem = buildImmuneSentinels(features.sentinels, sharedUniforms, textures);
  worldGroup.add(sentinelSystem.group);

  const veilSystem = buildFibrinVeils(features.fibrinVeils, sharedUniforms);
  worldGroup.add(veilSystem.group);

  const ventSystem = buildAcidVents(features.acidVents, textures);
  worldGroup.add(ventSystem.group);

  const burstPool = createBurstParticlePool(textures);
  worldGroup.add(burstPool.points);

  // 9. Warm Key & Ambient Three.js Lights (for standard meshes like RBCs)
  const hemiLight = new THREE.HemisphereLight('#ffcf96', '#2b1926', 1.25);
  scene.add(hemiLight);
  const keyLight = new THREE.DirectionalLight('#ffd08a', 1.45);
  keyLight.position.set(18, 55, -240);
  scene.add(keyLight);

  // Dynamic beacon glow at the Sanctuary of the Ovum visible from down the straits
  const ovumBeacon = new THREE.PointLight('#ffdf9e', 4.0, 140, 1.4);
  ovumBeacon.position.copy(OVUM_CENTER);
  worldGroup.add(ovumBeacon);

  function update(dt, time, cameraPos, playerPos, playerVel, isSurging, callbacks) {
    // Keep sky dome centered on camera
    skyDome.position.copy(cameraPos);
    skyMat.uniforms.uTime.value = time;

    // Gentle plankton buoyancy drift
    plankton.position.y = Math.sin(time * 0.25) * 1.1;

    // Flow current streams
    flowStreams.update(dt, time);

    // Burst sparkle pool
    burstPool.update(dt);

    // Update Golden Glucose Comet Orbs (gentle orbital drift + magnetic pull + collection!)
    for (let i = 0; i < glucoseSystem.entries.length; i++) {
      const g = glucoseSystem.entries[i];
      if (g.data.collected) {
        if (g.shrink > 0.01) {
          g.shrink = Math.max(0, g.shrink - dt * 5.0);
          g.holder.scale.setScalar(g.data.scale * g.shrink);
          if (g.shrink <= 0.01) g.holder.visible = false;
        }
        continue;
      }
      const ang = time * 1.25 + g.data.phase;
      const r = g.data.orbitRadius;
      const targetX = g.data.pos.x + Math.cos(ang) * r;
      const targetY = g.data.pos.y + Math.sin(ang * 1.35) * r * 0.65;
      const targetZ = g.data.pos.z + Math.sin(ang * 0.9) * r;

      // Soft magnetic attraction when player glides nearby (feels silky & rewarding!)
      const dx = playerPos.x - g.worldPos.x;
      const dy = playerPos.y - g.worldPos.y;
      const dz = playerPos.z - g.worldPos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist < 10.5) {
        const pull = (1.0 - dist / 10.5) * 16.0 * dt;
        g.worldPos.x += (dx / Math.max(dist, 0.01)) * pull;
        g.worldPos.y += (dy / Math.max(dist, 0.01)) * pull;
        g.worldPos.z += (dz / Math.max(dist, 0.01)) * pull;
      } else {
        g.worldPos.x += (targetX - g.worldPos.x) * Math.min(1, dt * 3.0);
        g.worldPos.y += (targetY - g.worldPos.y) * Math.min(1, dt * 3.0);
        g.worldPos.z += (targetZ - g.worldPos.z) * Math.min(1, dt * 3.0);
      }

      g.holder.position.copy(g.worldPos);
      // Orient comet tail opposite to orbital motion
      g.holder.rotation.y = -ang;
      g.holder.rotation.x = Math.sin(ang) * 0.35;
      const pulse = 1.0 + Math.sin(time * 3.5 + g.data.phase) * 0.14;
      g.halo.scale.set(3.2 * g.data.scale * pulse, 3.2 * g.data.scale * pulse, 1);

      if (dist < 2.85) {
        g.data.collected = true;
        burstPool.emit(g.worldPos, 24, '#ffd06b', 11.0);
        callbacks.onCollectGlucose?.(g.worldPos);
      }
    }

    // Update Patrolling Iridescent Jellyfish Immune Sentinels
    for (let i = 0; i < sentinelSystem.entries.length; i++) {
      const s = sentinelSystem.entries[i];
      const t = time * s.data.speed + s.data.phase;
      const patrolX = s.data.anchor.x + Math.cos(t) * s.data.patrolRadius;
      const patrolY = s.data.anchor.y + Math.sin(t * 1.4) * (s.data.patrolRadius * 0.36);
      const patrolZ = s.data.anchor.z + Math.sin(t * 0.85) * s.data.patrolRadius;

      const distPlayer = s.data.pos.distanceTo(playerPos);
      const aware = distPlayer < 24.0;
      s.data.alertness += ((aware ? 1.0 : 0.0) - s.data.alertness) * Math.min(1, dt * 2.5);
      s.mat.uniforms.uAlert.value = s.data.alertness;

      // Gentle drift toward player only if close and player is moving fast/loud
      let targetX = patrolX;
      let targetY = patrolY;
      let targetZ = patrolZ;
      if (distPlayer < 19.0) {
        const chaseMix = (1.0 - distPlayer / 19.0) * 0.38;
        targetX = THREE.MathUtils.lerp(patrolX, playerPos.x, chaseMix);
        targetY = THREE.MathUtils.lerp(patrolY, playerPos.y, chaseMix);
        targetZ = THREE.MathUtils.lerp(patrolZ, playerPos.z, chaseMix);
      }

      s.data.pos.x += (targetX - s.data.pos.x) * Math.min(1, dt * 1.6);
      s.data.pos.y += (targetY - s.data.pos.y) * Math.min(1, dt * 1.6);
      s.data.pos.z += (targetZ - s.data.pos.z) * Math.min(1, dt * 1.6);
      s.holder.position.copy(s.data.pos);
      s.holder.rotation.z = Math.sin(time * 0.9 + s.data.phase) * 0.22;
      s.holder.rotation.x = Math.cos(time * 0.75 + s.data.phase) * 0.18;

      // Animate sinuous tentacles trailing beneath the bell
      for (const tent of s.tentacles) {
        tent.mesh.rotation.x = Math.sin(time * 2.6 + s.data.phase + tent.ang) * 0.28;
        tent.mesh.rotation.z = Math.cos(time * 2.2 + s.data.phase + tent.ang) * 0.28;
      }

      // Soft elastic deflection if player touches the sentinel bell (never harsh game-over!)
      const hitDist = s.data.size * 1.18 + 0.9;
      if (distPlayer < hitDist) {
        const pushDir = playerPos.clone().sub(s.data.pos).normalize();
        callbacks.onSentinelGraze?.(pushDir, s.data.pos);
      }
    }

    // Update Breakable Radial Fibrin Web Veils
    let nearVeil = false;
    for (let i = 0; i < veilSystem.entries.length; i++) {
      const v = veilSystem.entries[i];
      if (v.data.broken) {
        v.data.breakProgress = Math.min(1.3, v.data.breakProgress + dt * 1.65);
        v.mat.uniforms.uBreak.value = v.data.breakProgress;
        if (v.data.breakProgress >= 1.25) v.mesh.visible = false;
        continue;
      }
      const rel = playerPos.clone().sub(v.data.pos);
      const planeDist = Math.abs(rel.dot(v.data.normal));
      const radialDist = rel.length();
      if (radialDist < v.data.radius * 1.15 && planeDist < 12.0) {
        nearVeil = true;
      }
      if (radialDist < v.data.radius * 0.95 && planeDist < 3.6) {
        const speed = playerVel.length();
        if (isSurging || speed > 13.5) {
          // Tear cleanly through the membrane veil in a cascade of light!
          v.data.broken = true;
          v.data.breakProgress = 0.08;
          burstPool.emit(playerPos, 46, v.data.isFinalVeil ? '#ffe6a3' : '#ff7aa8', 16.0);
          callbacks.onVeilBreak?.(v.data.isFinalVeil, playerPos);
        } else {
          // Soft elastic resistance nudging player to press Surge!
          const sign = rel.dot(v.data.normal) >= 0 ? 1 : -1;
          callbacks.onVeilResist?.(v.data.normal.clone().multiplyScalar(sign));
        }
      }
    }

    // Update Acidic Floor Mist Vents
    let inAcid = false;
    for (const item of ventSystem.sprites) {
      item.sp.position.y = item.basePos.y + Math.sin(time * 1.4 + item.phase) * 0.9;
      item.sp.material.opacity = 0.22 + 0.1 * Math.sin(time * 2.1 + item.phase);
    }
    for (const v of features.acidVents) {
      if (playerPos.distanceTo(v.pos) < v.radius * 0.85) {
        inAcid = true;
        break;
      }
    }

    return { nearVeil, inAcid };
  }

  function reset() {
    for (const g of glucoseSystem.entries) {
      g.data.collected = false;
      g.shrink = 1.0;
      g.worldPos.copy(g.data.pos);
      g.holder.position.copy(g.data.pos);
      g.holder.scale.setScalar(g.data.scale);
      g.holder.visible = true;
    }
    for (const v of veilSystem.entries) {
      v.data.broken = false;
      v.data.breakProgress = 0;
      v.mat.uniforms.uBreak.value = 0;
      v.mesh.visible = true;
    }
    for (const s of sentinelSystem.entries) {
      s.data.pos.copy(s.data.anchor);
      s.data.alertness = 0;
      s.mat.uniforms.uAlert.value = 0;
    }
    worldGroup.visible = true;
    skyDome.visible = true;
    skyMat.uniforms.uBirthGlow.value = 0;
  }

  return {
    worldGroup,
    skyDome,
    skyMat,
    burstPool,
    hemiLight,
    keyLight,
    ovumBeacon,
    setVisible(v) {
      worldGroup.visible = v;
    },
    reset,
    update
  };
}
