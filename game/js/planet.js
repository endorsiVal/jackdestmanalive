import * as THREE from '../vendor/three.module.min.js';
import {
  PLANET_RADIUS,
  LANDMARKS,
  ROAD_SEGMENTS,
  FLOWER_GARDENS,
  getTerrainInfo,
  getFlowerGardenInfo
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
 * Soft radial starlight sprite texture (zero pixelated squares!).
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
 * Soft arched 3-blade velvety grass tuft geometry.
 */
function createGrassTuftGeometry() {
  const positions = [];
  const normals = [];
  for (let b = 0; b < 3; b++) {
    const angle = (b / 3) * Math.PI * 2 + 0.35;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const lean = 0.13;
    const w = 0.064;
    const h = 0.24 + (b % 2) * 0.04;
    const tx = -sinA * w;
    const tz = cosA * w;

    const bx0 = -tx, bz0 = -tz;
    const bx1 = tx, bz1 = tz;
    const mx0 = cosA * lean * 0.42 - tx * 0.58;
    const mz0 = sinA * lean * 0.42 - tz * 0.58;
    const mx1 = cosA * lean * 0.42 + tx * 0.58;
    const mz1 = sinA * lean * 0.42 + tz * 0.58;
    const my = h * 0.56;
    const tipX = cosA * lean * 1.15;
    const tipZ = sinA * lean * 1.15;

    positions.push(bx0, 0, bz0, bx1, 0, bz1, mx1, my, mz1);
    positions.push(bx0, 0, bz0, mx1, my, mz1, mx0, my, mz0);
    positions.push(mx0, my, mz0, mx1, my, mz1, tipX, h, tipZ);
    for (let k = 0; k < 9; k++) normals.push(cosA * 0.25, 0.94, sinA * 0.25);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

/**
 * Plump, bubbly 5-petal Super Mario Galaxy blossom rosette (strict CCW +Y winding!).
 */
function createFlowerRosetteGeometry() {
  const positions = [];
  const normals = [];
  const petals = 5;
  const rInner = 0.028;
  const rOuter = 0.195;
  const yCup = 0.068;

  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const aL = a0 - 0.42;
    const aR = a0 + 0.42;
    const tipX = Math.cos(a0) * rOuter;
    const tipZ = Math.sin(a0) * rOuter;
    const lx = Math.cos(aL) * (rOuter * 0.68);
    const lz = Math.sin(aL) * (rOuter * 0.68);
    const rx = Math.cos(aR) * (rOuter * 0.68);
    const rz = Math.sin(aR) * (rOuter * 0.68);
    const cx = Math.cos(a0) * rInner;
    const cz = Math.sin(a0) * rInner;

    positions.push(cx, 0.015, cz, tipX, yCup, tipZ, lx, yCup * 0.78, lz);
    positions.push(cx, 0.015, cz, rx, yCup * 0.78, rz, tipX, yCup, tipZ);
    for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

/**
 * Silky bubbly teardrop foliage profile for whimsical Nintendo-style Tuscan cypress trees!
 */
function createBubblyCypressTierGeo(radius, height) {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(radius * 0.85, height * 0.12),
    new THREE.Vector2(radius, height * 0.34),
    new THREE.Vector2(radius * 0.84, height * 0.62),
    new THREE.Vector2(radius * 0.48, height * 0.86),
    new THREE.Vector2(radius * 0.14, height * 0.97),
    new THREE.Vector2(0.005, height)
  ];
  return new THREE.LatheGeometry(pts, 20);
}

/**
 * Build silky high-subdivision (detail=38 -> ~28,880 smooth triangles) icosahedral planetoid!
 */
export function buildPlanetCore(mats) {
  const group = new THREE.Group();
  group.name = 'PlanetCore';

  const geo = new THREE.IcosahedronGeometry(PLANET_RADIUS, 38);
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
 * Luminous Super Mario Galaxy atmospheric Fresnel scattering halo hugging the planet limb.
 */
export function buildAtmosphereHalo() {
  const uniforms = {
    uRimColor: { value: new THREE.Color('#6ec8ff') },
    uSunColor: { value: new THREE.Color('#ffe09a') },
    uSunDir: { value: new THREE.Vector3(-0.62, 0.56, -0.55).normalize() },
    uStrength: { value: 0.78 }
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
        float glow = pow(1.0 - rim, 3.1) * smoothstep(0.0, 0.54, rim) * 2.4;
        float sunBias = smoothstep(-0.3, 0.9, dot(normalize(vNormalW), uSunDir));
        vec3 col = mix(uRimColor, uSunColor, sunBias * 0.58);
        gl_FragColor = vec4(col * glow * uStrength, glow * 0.72 * uStrength);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(PLANET_RADIUS * 1.15, 56, 36), mat);
  mesh.name = 'AtmosphereHalo';
  return { mesh, uniforms };
}

/**
 * Painterly impasto sky dome, radiant golden sun corona, twinkling circular stars,
 * silky pillowy orbiting clouds (SphereGeometry 22x16), and floating marble islets.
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

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(230, 56, 36), skyMat);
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
  sunSprite.scale.set(58, 58, 1);
  group.add(sunSprite);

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
    const r = 170 + rand() * 30;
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
  group.add(new THREE.Points(starGeo, starMat));

  // Silky High-Res Pillowy Orbiting Clouds (ZERO faceted icosahedra!)
  const orbitRing = new THREE.Group();
  const puffGeo = new THREE.SphereGeometry(1, 22, 16);

  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    const dist = 56 + rand() * 32;
    const yOff = -14 + rand() * 36;
    const cloud = new THREE.Group();
    const numPuffs = 4 + Math.floor(rand() * 3);
    for (let p = 0; p < numPuffs; p++) {
      const m = new THREE.Mesh(puffGeo, mats.painterlyCloud);
      const centerBias = 1.0 - Math.abs((p / (numPuffs - 1)) - 0.5) * 0.7;
      const sx = (2.4 + rand() * 2.2) * centerBias;
      const sy = (1.3 + rand() * 1.1) * centerBias;
      const sz = (2.0 + rand() * 1.8) * centerBias;
      m.scale.set(sx, sy, sz);
      m.position.set((p - (numPuffs - 1) * 0.5) * 2.2, (rand() - 0.35) * 0.85 * centerBias, (rand() - 0.5) * 1.0);
      cloud.add(m);
    }
    cloud.position.set(Math.cos(angle) * dist, yOff, Math.sin(angle) * dist);
    cloud.lookAt(0, yOff, 0);
    cloud.userData = { baseY: yOff, phase: rand() * Math.PI * 2, amp: 0.65 + rand() * 0.65 };
    orbitRing.add(cloud);
  }

  // 4 Miniature Floating Classical Marble Arch Islets
  const isletAngles = [0.48, 2.05, 3.72, 5.25];
  for (let i = 0; i < isletAngles.length; i++) {
    const a = isletAngles[i];
    const dist = 42 + (i % 2) * 10;
    const y = 6 + (i % 2 === 0 ? 5 : -8);
    const islet = new THREE.Group();

    const rockBottom = new THREE.Mesh(new THREE.ConeGeometry(2.35, 2.8, 18), mats.limestone);
    rockBottom.rotation.x = Math.PI;
    rockBottom.position.y = -1.4;
    islet.add(rockBottom);

    const turfCap = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.18, 0.56, 24), mats.oliveHighlight);
    turfCap.position.y = 0.22;
    islet.add(turfCap);

    for (const cx of [-0.92, 0.92]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 2.25, 16), mats.marbleFluted);
      col.position.set(cx, 1.54, 0);
      islet.add(col);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.22, 16), mats.goldLeaf);
      cap.position.set(cx, 2.72, 0);
      islet.add(cap);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.28, 0.60), mats.marbleBright);
    lintel.position.set(0, 2.96, 0);
    islet.add(lintel);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.goldLeaf);
    finial.position.set(0, 3.56, 0);
    islet.add(finial);

    islet.position.set(Math.cos(a) * dist, y, Math.sin(a) * dist);
    islet.lookAt(0, y, 0);
    islet.userData = { baseY: y, phase: i * 1.57, finial };
    orbitRing.add(islet);
  }

  group.add(orbitRing);

  // Soft Golden Sun-Motes
  const moteCount = 64;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = rand() * Math.PI * 2;
    const rad = 5.5 + rand() * 14.5;
    const x = Math.cos(a) * rad;
    const y = PLANET_RADIUS + 0.8 + rand() * 7.8;
    const z = Math.sin(a) * rad - 2.5;
    motePos[i * 3 + 0] = x;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = z;
    moteSeeds[i * 3 + 0] = rand() * Math.PI * 2;
    moteSeeds[i * 3 + 1] = 0.26 + rand() * 0.48;
    moteSeeds[i * 3 + 2] = x;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    map: moteGlowTex,
    color: 0xffe6a6,
    size: 0.60,
    transparent: true,
    alphaTest: 0.01,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  group.add(new THREE.Points(moteGeo, moteMat));

  // 2 Graceful Celestial Shooting Comets streaking softly across the upper sky dome!
  const comets = [];
  const cometGeo = new THREE.ConeGeometry(0.32, 9.5, 8, 1, true);
  cometGeo.rotateZ(-Math.PI / 2);
  for (let i = 0; i < 2; i++) {
    const cMat = new THREE.MeshBasicMaterial({
      color: i === 0 ? '#fff2be' : '#d2ecff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const comet = new THREE.Mesh(cometGeo, cMat);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 8),
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    head.position.x = 4.6;
    comet.add(head);
    group.add(comet);
    comets.push({
      mesh: comet,
      mat: cMat,
      headMat: head.material,
      period: i === 0 ? 11.5 : 16.0,
      offset: i === 0 ? 2.2 : 8.8,
      baseY: i === 0 ? 48 : 38,
      zDepth: i === 0 ? -105 : -122,
      tilt: i === 0 ? -0.24 : -0.32
    });
  }

  return {
    group,
    skyUniforms,
    sunSpriteMat,
    starMat,
    orbitRing,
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
        if (arr[i * 3 + 1] > PLANET_RADIUS + 8.8) {
          arr[i * 3 + 1] = PLANET_RADIUS + 0.8;
        }
      }
      moteGeo.attributes.position.needsUpdate = true;

      for (const c of comets) {
        const cycle = ((t + c.offset) % c.period) / c.period;
        if (cycle < 0.16) {
          const u = cycle / 0.16;
          const ease = u * u * (3 - 2 * u);
          const alpha = Math.sin(u * Math.PI) * 0.78;
          c.mesh.visible = true;
          c.mesh.position.set(-72 + ease * 144, c.baseY - ease * 32, c.zDepth);
          c.mesh.rotation.set(0, 0, c.tilt);
          c.mat.opacity = alpha * 0.65;
          c.headMat.opacity = alpha;
        } else {
          c.mesh.visible = false;
        }
      }
    }
  };
}

/**
 * Populate the planetoid with velvety swaying grass tufts, dense iconic Super Mario Galaxy
 * circular flower gardens, silky bubbly Cypress & Olive trees, and warm marble road lanterns!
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

  // --- 1. GPU-Instanced Velvety 3-Blade Swaying Grass Tufts (1,650 sunlit emerald blades!) ---
  const grassBladeGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color('#2f781a'),
    emissiveIntensity: 0.42,
    roughness: 0.72,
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
        float sway = sin(uTime * 2.2 + instanceMatrix[3][0] * 1.4 + instanceMatrix[3][2] * 1.2) * 0.06;
        transformed.x += sway * (position.y * 2.4);`
      );
  };

  const grassDirs = [];
  let attempts = 0;
  while (grassDirs.length < 1650 && attempts < 14000) {
    attempts++;
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(s * Math.cos(theta), u, s * Math.sin(theta));
    const info = getTerrainInfo(dir);
    if (info.plazaMask > 0.12 || info.roadMask > 0.16 || info.cragMask > 0.42) continue;
    grassDirs.push({ dir, info });
  }

  const grassInst = new THREE.InstancedMesh(grassBladeGeo, grassMat, grassDirs.length);
  grassInst.receiveShadow = true;
  const grassPalette = ['#5ec832', '#78d63e', '#52b62c', '#8ce24c', '#9ee858'];
  grassDirs.forEach(({ dir, info }, i) => {
    const r = PLANET_RADIUS + info.height - 0.02;
    dummy.position.copy(dir).multiplyScalar(r);
    dummy.quaternion.setFromUnitVectors(upVec, dir);
    dummy.rotateY(rand() * Math.PI * 2);
    const sc = 0.78 + rand() * 0.56;
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.40), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    color.set(grassPalette[i % grassPalette.length]);
    grassInst.setColorAt(i, color);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // --- 2. Dense Iconic Super Mario Galaxy Circular Floral Gardens (~1,050 plump 5-petal blooms!) ---
  const flowerGeo = createFlowerRosetteGeometry();
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.02,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#382a10'),
    emissiveIntensity: 0.24
  });
  flowerMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = mats.sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float fSway = sin(uTime * 2.1 + instanceMatrix[3][0] * 1.2 + instanceMatrix[3][2] * 1.1) * 0.028;
        transformed.x += fSway;
        transformed.y += abs(fSway) * 0.35;`
      );
  };

  const flowerSpots = [];

  // Sample densely INSIDE each of our 6 curated Mario-Galaxy circular floral gardens!
  for (const garden of FLOWER_GARDENS) {
    // Tangent frame at garden center
    const gUp = garden.dir;
    const gRef = Math.abs(gUp.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const gT1 = new THREE.Vector3().crossVectors(gUp, gRef).normalize();
    const gT2 = new THREE.Vector3().crossVectors(gUp, gT1).normalize();

    let placed = 0;
    let tries = 0;
    while (placed < 145 && tries < 750) {
      tries++;
      const rr = Math.sqrt(rand()) * garden.radius * 0.96;
      const ang = rand() * Math.PI * 2;
      const dir = gUp.clone()
        .multiplyScalar(Math.cos(rr))
        .addScaledVector(gT1, Math.sin(rr) * Math.cos(ang))
        .addScaledVector(gT2, Math.sin(rr) * Math.sin(ang))
        .normalize();

      const info = getTerrainInfo(dir);
      if (info.plazaMask > 0.06 || info.roadMask > 0.10 || info.cragMask > 0.30) continue;

      const t = rr / garden.radius; // 0 = center -> 1 = rim
      let hex;
      if (garden.palette === 'gold-purple') {
        // Goldenrod yellow heart ringed by vibrant purple-violet Mario Galaxy border!
        hex = t > 0.64
          ? (rand() < 0.65 ? '#a85ef0' : '#c788ff')
          : (rand() < 0.75 ? '#ffe640' : '#ffcc29');
      } else {
        // Lavender-purple heart ringed by crisp ivory-white daisy border!
        hex = t > 0.64
          ? (rand() < 0.80 ? '#fffdf5' : '#fff0c4')
          : (rand() < 0.65 ? '#a464e8' : '#c692ff');
      }
      flowerSpots.push({ dir, info, hex, scale: 0.94 + rand() * 0.66 });
      placed++;
    }
  }

  // Plus ~180 cheerful wildflower accent blooms scattered organically across open emerald meadows
  attempts = 0;
  let scatter = 0;
  const accentHexes = ['#ffe44a', '#fffaf0', '#b876f2', '#f46a5a'];
  while (scatter < 180 && attempts < 3000) {
    attempts++;
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(s * Math.cos(theta), u, s * Math.sin(theta));
    const info = getTerrainInfo(dir);
    if (info.plazaMask > 0.10 || info.roadMask > 0.14 || info.cragMask > 0.35 || info.flowerMask > 0.2) continue;
    flowerSpots.push({ dir, info, hex: accentHexes[scatter % accentHexes.length], scale: 0.96 + rand() * 0.62 });
    scatter++;
  }

  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerSpots.length);
  flowerSpots.forEach(({ dir, info, hex, scale }, i) => {
    const r = PLANET_RADIUS + info.height + 0.045;
    dummy.position.copy(dir).multiplyScalar(r);
    dummy.quaternion.setFromUnitVectors(upVec, dir);
    dummy.rotateY(rand() * Math.PI * 2);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
    color.set(hex);
    flowerInst.setColorAt(i, color);
  });
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  group.add(flowerInst);

  // --- 3. Silky Bubbly Nintendo-Style Cypress & Pillowy Olive Trees (34 trees!) ---
  const cypressGeo1 = createBubblyCypressTierGeo(0.56, 1.38);
  const cypressGeo2 = createBubblyCypressTierGeo(0.45, 1.28);
  const cypressGeo3 = createBubblyCypressTierGeo(0.32, 1.05);
  const smoothCanopyGeo = new THREE.SphereGeometry(1, 20, 14);

  function createCypressTree(scale) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 1.0, 14), mats.woodBark);
    trunk.position.y = 0.38;
    trunk.castShadow = true;
    tree.add(trunk);

    const t1 = new THREE.Mesh(cypressGeo1, mats.cypressFoliage);
    t1.position.y = 0.68;
    t1.castShadow = true;
    t1.receiveShadow = true;
    tree.add(t1);

    const t2 = new THREE.Mesh(cypressGeo2, mats.oliveFoliage);
    t2.position.y = 1.54;
    t2.castShadow = true;
    t2.receiveShadow = true;
    tree.add(t2);

    const t3 = new THREE.Mesh(cypressGeo3, mats.oliveHighlight);
    t3.position.y = 2.32;
    t3.castShadow = true;
    tree.add(t3);

    tree.scale.setScalar(scale);
    return tree;
  }

  function createOliveTree(scale) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, 1.35, 14), mats.woodBark);
    trunk.position.y = 0.52;
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    tree.add(trunk);

    // Silky overlapping bubbly foliage clouds!
    const puffs = [
      [0, 1.66, 0, 0.88, 0.64, 0.88, mats.oliveFoliage],
      [-0.54, 1.48, 0.26, 0.64, 0.50, 0.64, mats.oliveFoliage],
      [0.52, 1.52, -0.22, 0.66, 0.52, 0.66, mats.oliveFoliage],
      [0.06, 2.02, 0.12, 0.66, 0.48, 0.66, mats.oliveHighlight],
      [-0.24, 1.82, -0.32, 0.52, 0.42, 0.52, mats.oliveHighlight]
    ];
    for (const [x, y, z, sx, sy, sz, mat] of puffs) {
      const leaf = new THREE.Mesh(smoothCanopyGeo, mat);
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
  while (placedTrees.length < 34 && attempts < 3600) {
    attempts++;
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(s * Math.cos(theta), u, s * Math.sin(theta));
    const info = getTerrainInfo(dir);
    if (info.plazaMask > 0.03 || info.roadMask > 0.08 || info.cragMask > 0.40 || info.flowerMask > 0.25) continue;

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
      ? createCypressTree(0.80 + rand() * 0.40)
      : createOliveTree(0.78 + rand() * 0.34);
    tree.position.copy(dir).multiplyScalar(r);
    tree.quaternion.setFromUnitVectors(upVec, dir);
    tree.rotateY(rand() * Math.PI * 2);
    group.add(tree);

    propColliders.push({ dir, angle: 0.50 / PLANET_RADIUS });
  }

  // --- 4. Smooth Classical Marble & Bronze Road Lanterns ---
  ROAD_SEGMENTS.forEach((seg, idx) => {
    const mid = seg.a.clone().add(seg.b).normalize();
    const roadTangent = seg.b.clone().sub(seg.a).normalize();
    const side = new THREE.Vector3().crossVectors(mid, roadTangent).normalize();
    const offsetSign = idx % 2 === 0 ? 1 : -1;
    const lampDir = mid.clone().addScaledVector(side, offsetSign * 0.095).normalize();
    const info = getTerrainInfo(lampDir);
    if (info.plazaMask > 0.05) return;

    for (const lm of LANDMARKS) {
      if (lampDir.dot(lm.dir) > 0.93 || lampDir.dot(lm.triggerDir) > 0.95) return;
    }

    const lamp = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.42, 16), mats.marbleBright);
    plinth.position.y = 0.12;
    plinth.castShadow = true;
    lamp.add(plinth);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.10, 1.80, 14), mats.antiqueBronze);
    post.position.y = 1.20;
    post.castShadow = true;
    lamp.add(post);

    const cageCap = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.22, 16), mats.goldLeaf);
    cageCap.position.y = 2.45;
    lamp.add(cageCap);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), mats.windowGlow);
    orb.position.y = 2.20;
    lamp.add(orb);
    lanternOrbs.push(orb);

    const r = PLANET_RADIUS + info.height - 0.08;
    lamp.position.copy(lampDir).multiplyScalar(r);
    lamp.quaternion.setFromUnitVectors(upVec, lampDir);
    group.add(lamp);
    propColliders.push({ dir: lampDir, angle: 0.34 / PLANET_RADIUS });
  });

  // --- 5. Smooth Classical Sculpted Urns ---
  const urnPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.20, 0.02),
    new THREE.Vector2(0.14, 0.12),
    new THREE.Vector2(0.32, 0.36),
    new THREE.Vector2(0.35, 0.50),
    new THREE.Vector2(0.26, 0.54)
  ];
  const urnBowlGeo = new THREE.LatheGeometry(urnPts, 20);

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
    if (info.plazaMask > 0.15 || info.roadMask > 0.18 || info.flowerMask > 0.2) continue;

    const urn = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.62, 16), mats.marble);
    base.position.y = 0.25;
    base.castShadow = true;
    urn.add(base);
    const bowl = new THREE.Mesh(urnBowlGeo, mats.marbleBright);
    bowl.position.y = 0.56;
    bowl.castShadow = true;
    urn.add(bowl);
    const bush = new THREE.Mesh(smoothCanopyGeo, mats.oliveHighlight);
    bush.position.y = 1.24;
    bush.scale.set(0.36, 0.30, 0.36);
    urn.add(bush);

    const r = PLANET_RADIUS + info.height - 0.1;
    urn.position.copy(dir).multiplyScalar(r);
    urn.quaternion.setFromUnitVectors(upVec, dir);
    group.add(urn);
    propColliders.push({ dir, angle: 0.46 / PLANET_RADIUS });
  }

  return { group, propColliders, lanternOrbs };
}
