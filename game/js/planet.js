import * as THREE from '../vendor/three.module.min.js';
import {
  PLANET_RADIUS,
  LANDMARKS,
  ROAD_SEGMENTS,
  getTerrainInfo
} from './data.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Create a soft radial starlight sprite texture (zero pixelated hard squares!).
 */
function createStarGlowTexture(withRays = false) {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;

  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.24, 'rgba(255, 248, 224, 0.85)');
  grad.addColorStop(0.55, 'rgba(255, 228, 160, 0.28)');
  grad.addColorStop(1.0, 'rgba(255, 220, 140, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (withRays) {
    ctx.strokeStyle = 'rgba(255, 252, 236, 0.55)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cx, 6);
    ctx.lineTo(cx, size - 6);
    ctx.moveTo(6, cx);
    ctx.lineTo(size - 6, cx);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build a soft, arched 3-blade grass tuft BufferGeometry (replaces spiky 4-sided cones!).
 */
function createGrassTuftGeometry() {
  const positions = [];
  const normals = [];
  const blades = 3;
  for (let b = 0; b < blades; b++) {
    const angle = (b / blades) * Math.PI * 2 + 0.35;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const lean = 0.14;
    const w = 0.068;
    const h = 0.28 + (b % 2) * 0.05;

    // Blade tangent vector perpendicular to radial lean
    const tx = -sinA * w;
    const tz = cosA * w;

    // Lower quad (base to mid) + upper triangle (mid to arched tip)
    const bx0 = -tx, bz0 = -tz;
    const bx1 = tx, bz1 = tz;
    const mx0 = cosA * lean * 0.42 - tx * 0.58;
    const mz0 = sinA * lean * 0.42 - tz * 0.58;
    const mx1 = cosA * lean * 0.42 + tx * 0.58;
    const mz1 = sinA * lean * 0.42 + tz * 0.58;
    const my = h * 0.56;
    const tipX = cosA * lean * 1.18;
    const tipZ = sinA * lean * 1.18;
    const tipY = h;

    // Tri 1
    positions.push(bx0, 0, bz0, bx1, 0, bz1, mx1, my, mz1);
    // Tri 2
    positions.push(bx0, 0, bz0, mx1, my, mz1, mx0, my, mz0);
    // Tri 3 (tip)
    positions.push(mx0, my, mz0, mx1, my, mz1, tipX, tipY, tipZ);

    // Upward-tilted soft normals so grass blades glow warmly in sunlight
    for (let k = 0; k < 9; k++) {
      normals.push(cosA * 0.25, 0.94, sinA * 0.25);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

/**
 * Build a delicate 5-petal wildflower blossom rosette (replaces chunky pebbles!).
 */
function createFlowerRosetteGeometry() {
  const positions = [];
  const normals = [];
  const petals = 5;
  const rInner = 0.032;
  const rOuter = 0.145;
  const yCup = 0.048;

  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const aL = a0 - 0.34;
    const aR = a0 + 0.34;
    const tipX = Math.cos(a0) * rOuter;
    const tipZ = Math.sin(a0) * rOuter;
    const lx = Math.cos(aL) * (rOuter * 0.58);
    const lz = Math.sin(aL) * (rOuter * 0.58);
    const rx = Math.cos(aR) * (rOuter * 0.58);
    const rz = Math.sin(aR) * (rOuter * 0.58);
    const cx = Math.cos(a0) * rInner;
    const cz = Math.sin(a0) * rInner;

    // Two gentle upward-cupped triangles per petal (strict CCW winding viewed from +Y!)
    positions.push(cx, 0.01, cz, tipX, yCup, tipZ, lx, yCup * 0.72, lz);
    positions.push(cx, 0.01, cz, rx, yCup * 0.72, rz, tipX, yCup, tipZ);
    for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

/**
 * Build the sculpted spherical planetoid mesh with uniform icosahedral triangulation.
 */
export function buildPlanetCore(mats) {
  const group = new THREE.Group();
  group.name = 'PlanetCore';

  const geo = new THREE.IcosahedronGeometry(PLANET_RADIUS, 36);
  const pos = geo.attributes.position;
  const count = pos.count;

  const masks = new Float32Array(count * 4);
  const localDirs = new Float32Array(count * 3);
  const v = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    const info = getTerrainInfo(dir);
    const r = PLANET_RADIUS + info.height;
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r);

    masks[i * 4 + 0] = info.plazaMask;
    masks[i * 4 + 1] = info.roadMask;
    masks[i * 4 + 2] = info.cragMask;
    masks[i * 4 + 3] = info.flowerMask;

    localDirs[i * 3 + 0] = dir.x;
    localDirs[i * 3 + 1] = dir.y;
    localDirs[i * 3 + 2] = dir.z;
  }

  geo.setAttribute('aMasks', new THREE.BufferAttribute(masks, 4));
  geo.setAttribute('aLocalDir', new THREE.BufferAttribute(localDirs, 3));
  geo.computeVertexNormals();

  const planetMesh = new THREE.Mesh(geo, mats.planetTerrain);
  planetMesh.receiveShadow = true;
  planetMesh.castShadow = false;
  planetMesh.name = 'PlanetSurface';
  group.add(planetMesh);

  return { group, planetMesh };
}

/**
 * Luminous Super Mario Galaxy atmospheric Fresnel scattering shell hugging the planet rim.
 */
export function buildAtmosphereHalo() {
  const uniforms = {
    uRimColor: { value: new THREE.Color('#6ec8ff') },
    uSunColor: { value: new THREE.Color('#ffe09a') },
    uSunDir: { value: new THREE.Vector3(-0.62, 0.56, -0.55).normalize() },
    uStrength: { value: 0.72 }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uRimColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uStrength;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float rim = clamp(dot(viewDir, -vNormalW), 0.0, 1.0);
        float glow = pow(1.0 - rim, 3.2) * smoothstep(0.0, 0.52, rim) * 2.3;
        float sunBias = smoothstep(-0.3, 0.9, dot(normalize(vNormalW), uSunDir));
        vec3 col = mix(uRimColor, uSunColor, sunBias * 0.58);
        gl_FragColor = vec4(col * glow * uStrength, glow * 0.68 * uStrength);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS * 1.15, 48, 32), mat);
  mesh.name = 'AtmosphereHalo';
  return { mesh, uniforms };
}

/**
 * Painterly equirectangular sky dome, radiant golden sun corona, soft circular twinkling
 * stars & golden dust motes (ZERO hard squares!), orbiting clouds & floating marble islets.
 */
export function buildCelestialBackdrop(mats) {
  const group = new THREE.Group();
  group.name = 'CelestialBackdrop';

  const skyUniforms = {
    uMap: { value: mats.textures.skyTex },
    uTint: { value: new THREE.Color('#ffffff') },
    uExposure: { value: 1.04 }
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform float uExposure;
      varying vec2 vUv;
      void main() {
        vec3 c = texture2D(uMap, vUv).rgb;
        gl_FragColor = vec4(c * uTint * uExposure, 1.0);
      }
    `
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(220, 48, 32), skyMat);
  skyDome.rotation.y = Math.PI * 0.76;
  group.add(skyDome);

  // Radiant golden sun glow sprite cresting behind upper-left horizon
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = 256;
  sunCanvas.height = 256;
  const sctx = sunCanvas.getContext('2d');
  const grad = sctx.createRadialGradient(128, 128, 4, 128, 128, 126);
  grad.addColorStop(0.0, 'rgba(255, 253, 240, 0.96)');
  grad.addColorStop(0.16, 'rgba(255, 240, 192, 0.85)');
  grad.addColorStop(0.40, 'rgba(255, 210, 124, 0.36)');
  grad.addColorStop(0.72, 'rgba(255, 184, 96, 0.10)');
  grad.addColorStop(1.0, 'rgba(255, 184, 96, 0.0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);

  const sunTex = new THREE.CanvasTexture(sunCanvas);
  sunTex.colorSpace = THREE.SRGBColorSpace;
  const sunSpriteMat = new THREE.SpriteMaterial({
    map: sunTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.88
  });
  const sunSprite = new THREE.Sprite(sunSpriteMat);
  sunSprite.position.set(-48, 34, -84);
  sunSprite.scale.set(56, 56, 1);
  group.add(sunSprite);

  // Soft circular 4-point star sprite texture -> ZERO pixelated squares!
  const starGlowTex = createStarGlowTexture(true);
  const moteGlowTex = createStarGlowTexture(false);

  const rand = mulberry32(9001);
  const starCount = 480;
  const starPos = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const palette = [
    new THREE.Color('#fff6e0'),
    new THREE.Color('#ffe2a8'),
    new THREE.Color('#cde9ff')
  ];
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(THREE.MathUtils.lerp(-0.15, 0.98, rand()));
    const r = 165 + rand() * 30;
    starPos[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const col = palette[i % palette.length];
    starColors[i * 3 + 0] = col.r;
    starColors[i * 3 + 1] = col.g;
    starColors[i * 3 + 2] = col.b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    map: starGlowTex,
    size: 3.6,
    vertexColors: true,
    transparent: true,
    alphaTest: 0.01,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  // Orbiting Painterly Cumulus Cloud Ring & Floating Classical Ruin Islets
  const orbitRing = new THREE.Group();
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);

  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const dist = 54 + rand() * 30;
    const yOff = -16 + rand() * 38;
    const cloud = new THREE.Group();
    const numPuffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < numPuffs; p++) {
      const m = new THREE.Mesh(puffGeo, mats.painterlyCloud);
      const sx = 3.0 + rand() * 3.6;
      const sy = 1.2 + rand() * 1.2;
      const sz = 2.2 + rand() * 2.8;
      m.scale.set(sx, sy, sz);
      m.position.set((p - numPuffs * 0.5) * 2.6, (rand() - 0.5) * 0.9, (rand() - 0.5) * 1.4);
      cloud.add(m);
    }
    cloud.position.set(Math.cos(angle) * dist, yOff, Math.sin(angle) * dist);
    cloud.lookAt(0, yOff, 0);
    cloud.userData = { baseY: yOff, phase: rand() * Math.PI * 2, amp: 0.65 + rand() * 0.65 };
    orbitRing.add(cloud);
  }

  // 4 Miniature Floating Classical Marble Arch Islets orbiting in distant Mario Galaxy sky
  const isletAngles = [0.48, 2.05, 3.72, 5.25];
  for (let i = 0; i < isletAngles.length; i++) {
    const a = isletAngles[i];
    const dist = 39 + (i % 2) * 10;
    const y = 5 + (i % 2 === 0 ? 5 : -8);
    const islet = new THREE.Group();

    const rockBottom = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.8, 7), mats.limestone);
    rockBottom.rotation.x = Math.PI;
    rockBottom.position.y = -1.4;
    islet.add(rockBottom);

    const turfCap = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.1, 0.52, 9), mats.oliveHighlight);
    turfCap.position.y = 0.2;
    islet.add(turfCap);

    for (const cx of [-0.9, 0.9]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 2.2, 10), mats.marbleFluted);
      col.position.set(cx, 1.5, 0);
      islet.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.20, 0.58), mats.marbleBright);
      cap.position.set(cx, 2.68, 0);
      islet.add(cap);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.30, 0.62), mats.marbleBright);
    lintel.position.set(0, 2.94, 0);
    islet.add(lintel);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.goldLeaf);
    finial.position.set(0, 3.55, 0);
    islet.add(finial);

    islet.position.set(Math.cos(a) * dist, y, Math.sin(a) * dist);
    islet.lookAt(0, y, 0);
    islet.userData = { baseY: y, phase: i * 1.57, finial };
    orbitRing.add(islet);
  }

  group.add(orbitRing);

  // Soft Luminous Golden Sun-Motes (drifting delicately around crown, kept clear of lens!)
  const moteCount = 68;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    // Ring around the crown so motes never fly straight into the camera lens!
    const a = rand() * Math.PI * 2;
    const rad = 4.5 + rand() * 14.0;
    const x = Math.cos(a) * rad;
    const y = PLANET_RADIUS + 0.8 + rand() * 7.2;
    const z = Math.sin(a) * rad - 2.5;
    motePos[i * 3 + 0] = x;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = z;
    moteSeeds[i * 3 + 0] = rand() * Math.PI * 2;
    moteSeeds[i * 3 + 1] = 0.28 + rand() * 0.52;
    moteSeeds[i * 3 + 2] = x;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    map: moteGlowTex,
    color: 0xffe49e,
    size: 0.62,
    transparent: true,
    alphaTest: 0.01,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  return {
    group,
    skyUniforms,
    sunSpriteMat,
    starMat,
    orbitRing,
    motes,
    update(t, dt) {
      orbitRing.rotation.y += dt * 0.014;
      for (const child of orbitRing.children) {
        if (child.userData.baseY !== undefined) {
          child.position.y = child.userData.baseY + Math.sin(t * 0.55 + child.userData.phase) * (child.userData.amp || 0.72);
        }
        if (child.userData.finial) {
          child.userData.finial.rotation.y = t * 1.1 + child.userData.phase;
        }
      }
      const arr = moteGeo.attributes.position.array;
      for (let i = 0; i < moteCount; i++) {
        const ph = moteSeeds[i * 3 + 0];
        const sp = moteSeeds[i * 3 + 1];
        arr[i * 3 + 0] = moteSeeds[i * 3 + 2] + Math.sin(t * sp + ph) * 1.1;
        arr[i * 3 + 1] += dt * (0.14 + sp * 0.10);
        if (arr[i * 3 + 1] > PLANET_RADIUS + 8.5) {
          arr[i * 3 + 1] = PLANET_RADIUS + 0.8;
        }
      }
      moteGeo.attributes.position.needsUpdate = true;
    }
  };
}

/**
 * Populate the planetoid with velvety 3-blade swaying meadow grass tufts, 5-petal wildflower
 * rosettes, Mediterranean Cypress & Olive groves, and cleanly placed marble road lanterns.
 */
export function buildPlanetFloraAndProps(mats) {
  const group = new THREE.Group();
  group.name = 'PlanetFloraAndProps';
  const rand = mulberry32(2026);
  const propColliders = [];
  const lanternOrbs = [];

  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();

  // --- 1. GPU-Instanced Velvety 3-Blade Arched Grass Tufts (2,400 organic tufts!) ---
  const grassBladeGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide
  });

  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mats.sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float sway = sin(uTime * 2.2 + instanceMatrix[3][0] * 1.4 + instanceMatrix[3][2] * 1.2) * 0.065;
        transformed.x += sway * (position.y * 2.4);`
      );
  };

  const grassDirs = [];
  let attempts = 0;
  while (grassDirs.length < 2400 && attempts < 16000) {
    attempts++;
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(s * Math.cos(theta), u, s * Math.sin(theta));
    const info = getTerrainInfo(dir);
    if (info.plazaMask > 0.14 || info.roadMask > 0.18 || info.cragMask > 0.42) continue;
    grassDirs.push({ dir, info });
  }

  const grassInst = new THREE.InstancedMesh(grassBladeGeo, grassMat, grassDirs.length);
  grassInst.receiveShadow = true;
  // Warm sunlit painterly emerald-olive grass shades matching the terrain shader seamlessly!
  const grassPalette = ['#5ca634', '#72b63d', '#4c942a', '#86be45', '#96c24a'];
  grassDirs.forEach(({ dir, info }, i) => {
    const r = PLANET_RADIUS + info.height - 0.02;
    dummy.position.copy(dir).multiplyScalar(r);
    dummy.quaternion.setFromUnitVectors(upVec, dir);
    dummy.rotateY(rand() * Math.PI * 2);
    const sc = 0.78 + rand() * 0.65;
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.45), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    color.set(grassPalette[i % grassPalette.length]);
    grassInst.setColorAt(i, color);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // --- 2. GPU-Instanced 5-Petal Mario-Galaxy Blooming Wildflower Rosettes (780 blooms!) ---
  const flowerGeo = createFlowerRosetteGeometry();
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.02,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#281c08'),
    emissiveIntensity: 0.14
  });

  const flowerSpots = [];
  attempts = 0;
  while (flowerSpots.length < 780 && attempts < 18000) {
    attempts++;
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(s * Math.cos(theta), u, s * Math.sin(theta));
    const info = getTerrainInfo(dir);
    if (info.plazaMask > 0.10 || info.roadMask > 0.14 || info.cragMask > 0.35) continue;
    if (info.flowerMask < 0.14 && rand() > 0.09) continue;
    flowerSpots.push({ dir, info });
  }

  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerSpots.length);
  const flowerPalette = ['#ffe44d', '#fffaf0', '#c78cff', '#f05a4d', '#ffbe42'];
  flowerSpots.forEach(({ dir, info }, i) => {
    const r = PLANET_RADIUS + info.height + 0.05;
    dummy.position.copy(dir).multiplyScalar(r);
    dummy.quaternion.setFromUnitVectors(upVec, dir);
    dummy.rotateY(rand() * Math.PI * 2);
    const sc = 1.05 + rand() * 0.85;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
    const regionHash = Math.sin(dir.x * 7.5 + dir.z * 6.2) * Math.cos(dir.y * 7.0);
    const cIdx = regionHash > 0.25 ? 0 : regionHash > -0.05 ? 2 : regionHash > -0.35 ? 1 : 3;
    color.set(flowerPalette[(cIdx + (rand() < 0.2 ? 4 : 0)) % flowerPalette.length]);
    flowerInst.setColorAt(i, color);
  });
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  group.add(flowerInst);

  // --- 3. Sculpted Tuscan Cypress & Sunlit Two-Tone Olive Trees (34 balanced trees) ---
  function createCypressTree(scale) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 1.0, 7), mats.woodBark);
    trunk.position.y = 0.35;
    trunk.castShadow = true;
    tree.add(trunk);

    const tiers = [
      { y: 1.25, r: 0.54, h: 1.50, m: mats.cypressFoliage },
      { y: 2.12, r: 0.42, h: 1.40, m: mats.cypressFoliage },
      { y: 2.90, r: 0.27, h: 1.12, m: mats.oliveFoliage }
    ];
    for (const tier of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), tier.m);
      cone.position.y = tier.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      tree.add(cone);
    }
    tree.scale.setScalar(scale);
    return tree;
  }

  function createOliveTree(scale) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.23, 1.32, 7), mats.woodBark);
    trunk.position.y = 0.50;
    trunk.rotation.z = 0.11;
    trunk.castShadow = true;
    tree.add(trunk);

    const puffs = [
      [0, 1.62, 0, 0.86, 0.60, 0.86, mats.oliveFoliage],
      [-0.52, 1.46, 0.24, 0.60, 0.46, 0.60, mats.oliveFoliage],
      [0.50, 1.50, -0.20, 0.64, 0.48, 0.64, mats.oliveFoliage],
      [0.08, 1.94, 0.14, 0.62, 0.44, 0.62, mats.oliveHighlight]
    ];
    for (const [x, y, z, sx, sy, sz, mat] of puffs) {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), mat);
      leaf.position.set(x, y, z);
      leaf.scale.set(sx, sy, sz);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      tree.add(leaf);
    }
    tree.scale.setScalar(scale);
    return tree;
  }

  const placedTrees = [];
  attempts = 0;
  while (placedTrees.length < 34 && attempts < 3200) {
    attempts++;
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(s * Math.cos(theta), u, s * Math.sin(theta));
    const info = getTerrainInfo(dir);
    if (info.plazaMask > 0.03 || info.roadMask > 0.08 || info.cragMask > 0.40) continue;

    let blocksApproach = false;
    for (const lm of LANDMARKS) {
      if (dir.dot(lm.triggerDir) > 0.945) { blocksApproach = true; break; }
    }
    if (blocksApproach) continue;

    let tooClose = false;
    for (const prev of placedTrees) {
      if (dir.dot(prev) > 0.968) { tooClose = true; break; }
    }
    if (tooClose) continue;
    placedTrees.push(dir);

    const r = PLANET_RADIUS + info.height - 0.14;
    const tree = rand() < 0.52
      ? createCypressTree(0.78 + rand() * 0.40)
      : createOliveTree(0.76 + rand() * 0.34);
    tree.position.copy(dir).multiplyScalar(r);
    tree.quaternion.setFromUnitVectors(upVec, dir);
    tree.rotateY(rand() * Math.PI * 2);
    group.add(tree);

    propColliders.push({ dir, angle: 0.50 / PLANET_RADIUS });
  }

  // --- 4. Classical Ivory Marble & Bronze Road Lanterns (strictly clear of monument plazas!) ---
  ROAD_SEGMENTS.forEach((seg, idx) => {
    const mid = seg.a.clone().add(seg.b).normalize();
    const roadTangent = seg.b.clone().sub(seg.a).normalize();
    const side = new THREE.Vector3().crossVectors(mid, roadTangent).normalize();
    const offsetSign = idx % 2 === 0 ? 1 : -1;
    const lampDir = mid.clone().addScaledVector(side, offsetSign * 0.095).normalize();
    const info = getTerrainInfo(lampDir);
    if (info.plazaMask > 0.05) return;

    // Never photobomb near any landmark entrance pad!
    for (const lm of LANDMARKS) {
      if (lampDir.dot(lm.dir) > 0.93 || lampDir.dot(lm.triggerDir) > 0.95) return;
    }

    const lamp = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.42, 8), mats.marbleBright);
    plinth.position.y = 0.12;
    plinth.castShadow = true;
    lamp.add(plinth);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.10, 1.80, 8), mats.antiqueBronze);
    post.position.y = 1.20;
    post.castShadow = true;
    lamp.add(post);

    const cageCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 6), mats.goldLeaf);
    cageCap.position.y = 2.45;
    lamp.add(cageCap);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), mats.windowGlow);
    orb.position.y = 2.20;
    lamp.add(orb);
    lanternOrbs.push(orb);

    const r = PLANET_RADIUS + info.height - 0.08;
    lamp.position.copy(lampDir).multiplyScalar(r);
    lamp.quaternion.setFromUnitVectors(upVec, lampDir);
    group.add(lamp);
    propColliders.push({ dir: lampDir, angle: 0.34 / PLANET_RADIUS });
  });

  // --- 5. Classical Marble Urns Framing Scenic Hilltops ---
  const scenicUrns = [
    [66, -34], [64, 38], [16, -82], [10, 82], [-56, -15], [-56, 130]
  ];
  for (const [lat, lon] of scenicUrns) {
    const phi = THREE.MathUtils.degToRad(lat);
    const lam = THREE.MathUtils.degToRad(lon);
    const dir = new THREE.Vector3(
      Math.cos(phi) * Math.sin(lam),
      Math.sin(phi),
      Math.cos(phi) * Math.cos(lam)
    ).normalize();
    const info = getTerrainInfo(dir);
    if (info.plazaMask > 0.15 || info.roadMask > 0.18) continue;

    const urn = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.66, 0.68), mats.marble);
    base.position.y = 0.25;
    base.castShadow = true;
    urn.add(base);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.48, 12), mats.marbleBright);
    bowl.position.y = 0.80;
    bowl.castShadow = true;
    urn.add(bowl);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 1), mats.oliveHighlight);
    bush.position.y = 1.22;
    bush.scale.set(1.0, 0.82, 1.0);
    urn.add(bush);

    const r = PLANET_RADIUS + info.height - 0.1;
    urn.position.copy(dir).multiplyScalar(r);
    urn.quaternion.setFromUnitVectors(upVec, dir);
    group.add(urn);
    propColliders.push({ dir, angle: 0.46 / PLANET_RADIUS });
  }

  return { group, propColliders, lanternOrbs };
}
