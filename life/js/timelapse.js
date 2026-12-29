import * as THREE from '../vendor/three-bundle.js';
import { createEmbryoSkinMaterial } from './shaders.js?v=7';
import { buildSculptedEmbryoGeometry, buildSculptedBabyGeometry } from './sculpt.js?v=7';

/**
 * LIFE — Act V: Real-Time 3D Timelapse & End-Credit Finale
 *
 * Seamless 74-second real-time 3D sequence:
 *   00-08s : Day 1      — Pronuclei Spiral Fusion & Zygote
 *   08-19s : Days 2-6   — Animated 3D Cleavage Mitosis (1->2->4->8->16->32 Blastocyst)
 *   19-32s : Week 6     — Seamless SDF-Sculpted Translucent Embryo with Glowing Beating Heart
 *   32-48s : Weeks 20-36— Seamless SDF-Sculpted Curled 3D Baby with Braided Helical Umbilical Cord
 *   48-57s : Week 40    — First-Person Ribbed Organic Birth Passage into Circular Golden Dawn
 *   57-74s : Moment Zero— Opening Your Eyes for the First Time into Warm Morning Sunlight
 */

// ---------------------------------------------------------------------------
// Custom Opalescent Fresnel Membrane Shell (for Mitosis / Zona Pellucida)
// ---------------------------------------------------------------------------

function createCrystalShellMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 }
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
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        // Silky soft glass Fresnel rim that fades smoothly to zero right at the outer silhouette!
        float fresnel = pow(1.0 - ndv, 2.4) * smoothstep(0.0, 0.24, ndv);
        vec3 col = mix(vec3(0.95, 0.78, 0.56), vec3(0.86, 0.96, 0.98), 0.4 + 0.35 * sin(uTime + ndv * 5.0));
        float alpha = (0.04 + fresnel * 0.52) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

/**
 * Custom Translucent Blastomere Cell Shader with warm glowing internal nucleus!
 */
function createBlastomereMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 }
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
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(0.45, 0.72, 0.52));
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 2.4);
        float diff = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);

        // Glowing warm golden internal nucleus visible right at cell center!
        float coreGlow = pow(ndv, 3.2);
        vec3 outerShell = vec3(0.66, 0.44, 0.46);
        vec3 innerNucleus = vec3(0.98, 0.76, 0.42);
        vec3 col = outerShell * (0.28 + diff * 0.65) + innerNucleus * coreGlow * 0.52;
        col += vec3(1.0, 0.86, 0.68) * fresnel * 0.58;
        gl_FragColor = vec4(col, clamp((0.84 + fresnel * 0.16) * uOpacity, 0.0, 1.0));
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 1. Stage 1 & 2: Pronuclei Fusion & Animated 3D Cleavage Mitosis (1->32 Cells)
// ---------------------------------------------------------------------------

function buildCellularStage(textures) {
  const group = new THREE.Group();

  const shellMat = createCrystalShellMaterial();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(4.85, 42, 32), shellMat);
  group.add(shell);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: new THREE.Color('#e08b46'),
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  halo.scale.set(14.5, 14.5, 1);
  group.add(halo);

  // Two spiraling Pronuclei (paternal aqua-pearl & maternal warm rose-gold)
  const pronucleusGroup = new THREE.Group();
  const patMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.86, 28, 22),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#6ef0eb'), transparent: true, opacity: 0.94 })
  );
  const patGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: textures.cellSpark, color: '#55e8e2', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  patGlow.scale.set(3.8, 3.8, 1);
  patMesh.add(patGlow);

  const matMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.02, 28, 22),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#f7be72'), transparent: true, opacity: 0.94 })
  );
  const matGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: textures.cellSpark, color: '#f29c46', transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  matGlow.scale.set(4.2, 4.2, 1);
  matMesh.add(matGlow);

  pronucleusGroup.add(patMesh, matMesh);
  group.add(pronucleusGroup);

  // 32 translucent glowing blastomeres for animated 1->2->4->8->16->32 Blastocyst!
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
      blastocystTargets.push(new THREE.Vector3(Math.cos(th) * r * 3.1, y * 3.1, Math.sin(th) * r * 3.1));
    } else {
      const k = i - 26;
      const a = (k / 6) * Math.PI * 2;
      blastocystTargets.push(new THREE.Vector3(Math.cos(a) * 0.85, 1.3 + (k % 2) * 0.42, Math.sin(a) * 0.85));
    }

    const layer = i < 4 ? 0.65 : (i < 16 ? 1.52 : 2.12);
    const y2 = 1 - ((i + 0.5) / 32) * 2;
    const r2 = Math.sqrt(Math.max(0, 1 - y2 * y2));
    const th2 = i * 2.399963 + 0.5;
    morulaTargets.push(new THREE.Vector3(Math.cos(th2) * r2 * layer, y2 * layer, Math.sin(th2) * r2 * layer));
  }

  const targets2 = [new THREE.Vector3(-1.25, 0, 0), new THREE.Vector3(1.25, 0, 0)];
  const targets4 = [
    new THREE.Vector3(-1.08, 0.84, 0.60),
    new THREE.Vector3(1.08, 0.84, -0.60),
    new THREE.Vector3(-0.70, -0.98, -0.84),
    new THREE.Vector3(0.70, -0.98, 0.84)
  ];
  const targets8 = [
    new THREE.Vector3(-1.18, 1.08, 0.88), new THREE.Vector3(1.18, 1.08, 0.88),
    new THREE.Vector3(-1.18, 1.08, -0.88), new THREE.Vector3(1.18, 1.08, -0.88),
    new THREE.Vector3(-1.08, -1.08, 0.88), new THREE.Vector3(1.08, -1.08, 0.88),
    new THREE.Vector3(-1.08, -1.08, -0.88), new THREE.Vector3(1.08, -1.08, -0.88)
  ];

  function update(t, time) {
    if (t > 21.5) {
      group.visible = false;
      return;
    }
    group.visible = true;
    group.rotation.y = t * 0.22;
    group.rotation.z = Math.sin(t * 0.3) * 0.12;

    const fadeOut = 1.0 - THREE.MathUtils.smoothstep(t, 18.2, 20.8);
    shellMat.uniforms.uTime.value = time;
    shellMat.uniforms.uOpacity.value = fadeOut;
    cellMat.uniforms.uTime.value = time;
    cellMat.uniforms.uOpacity.value = fadeOut;
    halo.material.opacity = 0.32 * fadeOut;

    if (t < 7.8) {
      pronucleusGroup.visible = true;
      const fuse = THREE.MathUtils.smoothstep(t, 0.4, 6.2);
      const rad = THREE.MathUtils.lerp(2.4, 0.0, Math.pow(fuse, 1.4));
      const ang = t * (1.6 + fuse * 4.2);
      patMesh.position.set(Math.cos(ang) * rad, Math.sin(ang * 0.6) * rad * 0.35, Math.sin(ang) * rad);
      matMesh.position.set(-Math.cos(ang) * rad, -Math.sin(ang * 0.6) * rad * 0.35, -Math.sin(ang) * rad);

      const postFuse = THREE.MathUtils.smoothstep(t, 5.8, 7.2);
      patMesh.visible = postFuse < 0.8;
      matMesh.visible = postFuse < 0.8;

      cells.forEach((c, idx) => {
        c.visible = idx === 0 && postFuse > 0.1;
      });
      if (cells[0].visible) {
        cells[0].position.set(0, 0, 0);
        const s = THREE.MathUtils.lerp(1.35, 2.25, postFuse);
        cells[0].scale.set(s, s, s);
      }
      return;
    }

    pronucleusGroup.visible = false;

    if (t < 10.4) {
      const p = THREE.MathUtils.smoothstep(t, 8.0, 10.1);
      for (let i = 0; i < 32; i++) cells[i].visible = i < 2;
      const pinch = Math.sin(p * Math.PI) * 0.22;
      for (let i = 0; i < 2; i++) {
        cells[i].position.copy(targets2[i]).multiplyScalar(p);
        const r = THREE.MathUtils.lerp(2.2, 1.56, p);
        cells[i].scale.set(r * (1 + pinch), r * (1 - pinch * 0.4), r);
      }
    } else if (t < 12.8) {
      const p = THREE.MathUtils.smoothstep(t, 10.4, 12.4);
      for (let i = 0; i < 32; i++) cells[i].visible = i < 4;
      for (let i = 0; i < 4; i++) {
        cells[i].position.lerpVectors(targets2[i % 2], targets4[i], p);
        cells[i].scale.setScalar(THREE.MathUtils.lerp(1.52, 1.28, p));
      }
    } else if (t < 15.2) {
      const p = THREE.MathUtils.smoothstep(t, 12.8, 14.8);
      for (let i = 0; i < 32; i++) cells[i].visible = i < 8;
      for (let i = 0; i < 8; i++) {
        cells[i].position.lerpVectors(targets4[i % 4], targets8[i], p);
        cells[i].scale.setScalar(THREE.MathUtils.lerp(1.24, 1.02, p));
      }
    } else {
      const pMorula = THREE.MathUtils.smoothstep(t, 15.2, 16.8);
      const pBlasto = THREE.MathUtils.smoothstep(t, 16.6, 18.8);
      for (let i = 0; i < 32; i++) {
        cells[i].visible = true;
        cells[i].position.lerpVectors(targets8[i % 8], morulaTargets[i], pMorula).lerp(blastocystTargets[i], pBlasto);
        const r = THREE.MathUtils.lerp(0.92, i < 26 ? 0.66 : 0.75, pBlasto) * (0.65 + 0.35 * fadeOut);
        cells[i].scale.setScalar(r);
      }
    }
  }

  return { group, update };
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
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);
        float diff = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
        float pulse = pow(0.5 + 0.5 * sin(vUv.x * 14.0 + uTime * 4.0), 4.0);
        vec3 col = mix(vec3(0.52, 0.24, 0.26), vec3(0.95, 0.72, 0.56), diff * 0.65 + fresnel * 0.35);
        col += vec3(1.0, 0.76, 0.42) * pulse * 0.58;
        float fadeEnd = 1.0 - smoothstep(0.42, 0.92, vUv.x);
        gl_FragColor = vec4(col, (0.58 + fresnel * 0.35) * fadeEnd * uOpacity);
      }
    `
  });

  // Translucent Wharton's jelly outer sheath + two glowing braided inner spiral vessels!
  const outerGeo = new THREE.TubeGeometry(baseCurve, 64, radius, 12, false);
  const outerMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: 0.22 } },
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
        gl_FragColor = vec4(0.91, 0.70, 0.61, uOpacity * fadeEnd);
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
// 2. Stage 3: Seamless SDF-Sculpted Week 6 Embryo + Glowing Beating Heart
// ---------------------------------------------------------------------------

function buildEmbryoStage(skinMat, textures) {
  const group = new THREE.Group();
  group.visible = false;

  const meshHolder = new THREE.Group();
  group.add(meshHolder);

  // Braided umbilical stalk curving gracefully forward & downward off-screen (never blocks face or terminates mid-frame!)
  const cord = buildBraidedUmbilicalCord([
    new THREE.Vector3(0.0, -0.75, 0.72),
    new THREE.Vector3(0.95, -1.65, 1.85),
    new THREE.Vector3(2.95, -2.55, 2.75),
    new THREE.Vector3(6.2, -3.5, 3.1),
    new THREE.Vector3(11.5, -4.6, 2.4),
    new THREE.Vector3(16.5, -5.8, 1.0)
  ], 0.15);
  group.add(cord.group);

  // Softly diffusing internal Beating Heart aura (positioned deeply inside chest so SSS glows outward!)
  const heartPosLocal = new THREE.Vector3(0.0, 0.16, 0.36);
  const heartGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: new THREE.Color('#ff4d36'),
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  heartGlow.position.set(0.0, 0.16, 0.92);
  heartGlow.scale.set(2.8, 2.8, 1);
  group.add(heartGlow);

  let built = false;
  function ensureBuilt() {
    if (built) return;
    built = true;
    const geo = buildSculptedEmbryoGeometry();
    const mesh = new THREE.Mesh(geo, skinMat);
    meshHolder.add(mesh);
  }

  return { group, ensureBuilt, heartGlow, heartPosLocal, cord };
}

// ---------------------------------------------------------------------------
// 3. Stage 4: Seamless SDF-Sculpted Peaceful Curled 3D Baby (Weeks 20-36)
// ---------------------------------------------------------------------------

function buildFetusStage(skinMat, textures) {
  const group = new THREE.Group();
  group.visible = false;

  const meshHolder = new THREE.Group();
  group.add(meshHolder);

  // Braided double-helix glowing umbilical cord curving gently forward & downward off-screen (zero behind-back poke!)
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
      color: new THREE.Color('#eb9e60'),
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  warmAura.scale.set(13.5, 13.5, 1);
  group.add(warmAura);

  // Expanding golden amniotic wave ring triggered when the player kicks the womb!
  const kickRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffd992'),
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const kickRing = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.48, 48), kickRingMat);
  kickRing.visible = false;
  group.add(kickRing);

  let built = false;
  function ensureBuilt() {
    if (built) return;
    built = true;
    const geo = buildSculptedBabyGeometry();
    const mesh = new THREE.Mesh(geo, skinMat);
    meshHolder.add(mesh);
  }

  return { group, ensureBuilt, meshHolder, cord, warmAura, kickRing };
}

// ---------------------------------------------------------------------------
// 4. Stage 5: Ribbed Organic Birth Passage Tunnel (Zero Square Sprite Artifacts!)
// ---------------------------------------------------------------------------

function buildBirthPassage(textures) {
  const group = new THREE.Group();
  group.visible = false;

  // High-detail undulating ribbed crimson-rose organic tunnel receding into a circular golden dawn!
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
      varying vec2 vUv;
      varying vec3 vPos;
      varying vec3 vNorm;
      void main() {
        vUv = uv;
        vec3 p = position;
        float ang = atan(p.y, p.x);
        // Sculpted longitudinal organic folds & gentle peristaltic birth waves!
        float rib = sin(ang * 7.0 + sin(p.z * 0.18 + uTime * 1.6) * 0.8) * 0.72;
        float ring = sin(p.z * 0.42 + uTime * 3.8) * 0.55;
        float scaleR = 1.0 + (rib + ring) * 0.11;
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
        float depth = smoothstep(26.0, -40.0, vPos.z); // 0 near camera -> 1 far glowing exit
        float ang = atan(vPos.y, vPos.x);
        float fold = 0.5 + 0.5 * sin(ang * 7.0 + sin(vPos.z * 0.18 + uTime * 1.6) * 0.8);
        float ripple = 0.5 + 0.5 * sin(vPos.z * 0.65 + uTime * 4.5);

        vec3 darkBurgundy = vec3(0.14, 0.03, 0.05);
        vec3 roseTissue   = vec3(0.56, 0.16, 0.16);
        vec3 amberGlow    = vec3(0.96, 0.62, 0.34);
        vec3 dawnCore     = vec3(1.12, 0.96, 0.78);

        vec3 wall = mix(darkBurgundy, roseTissue, 0.32 + fold * 0.52 + ripple * 0.16);
        wall = mix(wall, amberGlow, smoothstep(0.28, 0.82, depth) * (0.55 + fold * 0.45));
        wall = mix(wall, dawnCore, smoothstep(0.76, 1.0, depth));
        gl_FragColor = vec4(wall, 1.0);
      }
    `
  });
  const tunnelMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
  tunnelMesh.position.z = -18;
  group.add(tunnelMesh);

  // Perfectly circular smooth shader dawn portal disc capping the far end (NO square edges!)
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
        float glow = pow(1.0 - r, 1.8);
        vec3 col = mix(vec3(0.98, 0.66, 0.36), vec3(1.15, 1.05, 0.88), glow);
        gl_FragColor = vec4(col, smoothstep(1.0, 0.0, r));
      }
    `
  });
  const dawnDisc = new THREE.Mesh(new THREE.CircleGeometry(14, 48), portalMat);
  dawnDisc.position.set(0, 0, -58);
  group.add(dawnDisc);

  // Streaming golden light motes rushing past camera toward birth!
  const pCount = 160;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const rad = 1.6 + Math.random() * 4.4;
    pPos[i * 3] = Math.cos(a) * rad;
    pPos[i * 3 + 1] = Math.sin(a) * rad;
    pPos[i * 3 + 2] = 14 - Math.random() * 68;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const streamPts = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      size: 0.95,
      map: textures.softGlow,
      color: new THREE.Color('#ffdca0'),
      transparent: true,
      opacity: 0.72,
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
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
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
    { parent: headPivot, p: [0.22, 0.12, 1.02], r: 0.30, delay: 0.92 },
    { parent: headPivot, p: [-0.40, -0.18, 0.94], r: 0.25, delay: 1.55 },
    { parent: bodyPivot, p: [0.05, 0.35, 1.04], r: 0.42, delay: 0.96 },
    { parent: bodyPivot, p: [-0.62, -0.25, 0.96], r: 0.34, delay: 1.75 },
    { parent: bodyPivot, p: [0.58, -0.10, 0.96], r: 0.32, delay: 2.30 }
  ];
  shitCoords.forEach((sc) => {
    const c = createSplatDecalCluster(shitMarkMat, sc.r, 5);
    c.position.set(...sc.p);
    c.userData.delay = sc.delay;
    sc.parent.add(c);
    shitSplats.push(c);
  });

  const pissMarks = [];
  const pissCoords = [
    { parent: headPivot, p: [-0.28, 0.14, 1.02], r: 0.20, delay: 0.0 },
    { parent: headPivot, p: [0.30, -0.10, 0.98], r: 0.22, delay: 0.22 },
    { parent: bodyPivot, p: [0.02, 0.45, 1.05], r: 0.38, delay: 0.10 },
    { parent: bodyPivot, p: [0.42, -0.15, 0.98], r: 0.30, delay: 0.35 }
  ];
  pissCoords.forEach((pc) => {
    const c = createSplatDecalCluster(pissMarkMat, pc.r, 4);
    c.position.set(...pc.p);
    c.userData.delay = pc.delay;
    pc.parent.add(c);
    pissMarks.push(c);
  });

  function setExpression(expr) {
    smileMesh.visible = expr === 'smile';
    shockMouth.visible = expr === 'shock';
    laughMouth.visible = expr === 'laugh';
    if (expr === 'shock') {
      eyeL.scale.set(1.22, 1.38, 1.0);
      eyeR.scale.set(1.22, 1.38, 1.0);
      browL.position.y = 0.56;
      browR.position.y = 0.56;
      browL.rotation.z = 0.22;
      browR.rotation.z = -0.22;
    } else if (expr === 'laugh') {
      eyeL.scale.set(1.12, 0.48, 1.0);
      eyeR.scale.set(1.12, 0.48, 1.0);
      browL.position.y = 0.50;
      browR.position.y = 0.50;
      browL.rotation.z = -0.14;
      browR.rotation.z = 0.14;
    } else {
      eyeL.scale.set(1.0, 1.0, 1.0);
      eyeR.scale.set(1.0, 1.0, 1.0);
      browL.position.y = 0.44;
      browR.position.y = 0.44;
      browL.rotation.z = 0.04;
      browR.rotation.z = -0.04;
    }
  }

  function resetEffects() {
    setExpression('smile');
    bodyPivot.position.set(0, 0, 0);
    bodyPivot.rotation.set(0, 0, 0);
    headPivot.rotation.set(0.24, 0, 0); // leaning forward gently looking down at you!
    armL.rotation.set(0, 0, 0);
    armR.rotation.set(0, 0, 0);
    [...tearMarks, ...shitSplats, ...pissMarks].forEach((m) => {
      m.visible = false;
      m.scale.setScalar(0.001);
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
    resetEffects
  };
}

function buildMorningFirstSightStage(textures) {
  const group = new THREE.Group();
  group.visible = false;

  // 1. Warm Sunlit Delivery Room Dome (never washes out!)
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
        vec3 warmWall    = vec3(0.24, 0.19, 0.18);
        vec3 hospitalSky = vec3(0.18, 0.30, 0.42);
        vec3 peachDawn   = vec3(0.58, 0.39, 0.26);
        vec3 sunCore     = vec3(0.76, 0.60, 0.38);

        float upMix = smoothstep(-0.22, 0.62, d.y);
        vec3 col = mix(warmWall, hospitalSky, upMix);

        vec3 sunDir = normalize(vec3(0.46, 0.42, -0.78));
        float sunDot = max(dot(d, sunDir), 0.0);
        col = mix(col, peachDawn, pow(sunDot, 2.4) * 0.48);
        col += sunCore * pow(sunDot, 10.0) * 0.22;

        float veil = sin(d.x * 7.0 + uTime * 0.18) * cos(d.y * 5.0 - uTime * 0.14) * 0.02;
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

  // Overhead Delivery Room Surgical Lamp Halo (crisp hospital context!)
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

  // 2. The Three Articulated Characters Leaning Tenderly Over Your Newborn Crib!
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

  // 3. Floating Morning Dust Motes (visually freeze in mid-air at 0.001x time dilation!)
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
      size: 1.15,
      map: textures.bokehRing,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  group.add(motePoints);

  // 4. FIRST-PERSON POV VFX SYSTEMS (Pre-allocated for silky 60fps!)
  const vfxGroup = new THREE.Group();
  group.add(vfxGroup);
  const dummy = new THREE.Object3D();

  // 4A. CRY VFX — Expanding 3D Acoustic Shockwave Rings + 160 Glistening Teardrops!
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
    wave: i % 3,
    delay: (i % 3) * 1.35 + 0.40 + (i / tearCount) * 0.72,
    side: i % 2 === 0 ? -1 : 1,
    tx: (Math.random() - 0.5) * 9.5,
    ty: -1.1 + Math.random() * 4.4,
    tz: -9.5 - Math.random() * 1.6,
    lift: 0.7 + Math.random() * 1.6,
    size: 0.65 + Math.random() * 0.85
  }));

  // 4B. SHIT VFX — 180 Ballistic Brown-Gold Splatter Globs + Comic Rising Steam Wisps!
  const shitGroup = new THREE.Group();
  shitGroup.visible = false;
  vfxGroup.add(shitGroup);

  const globCount = 180;
  const globInst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.18, 1),
    createDeliveryStudioMaterial('#5c3e16', '#281906', '#a8843c', 0.55),
    globCount
  );
  globInst.frustumCulled = false;
  shitGroup.add(globInst);

  // Target zones: 50% Doctor, 25% Mom, 25% Dad!
  const globData = Array.from({ length: globCount }, (_, i) => {
    const wave = i % 3;
    const baseDelay = wave === 0 ? 0.54 : (wave === 1 ? 1.34 : 2.04);
    const targetPick = i % 4;
    let tx, ty, tz;
    if (targetPick === 0 || targetPick === 1) {
      // Doctor (center)
      tx = (Math.random() - 0.5) * 2.9;
      ty = -0.85 + Math.random() * 2.65;
      tz = -9.15;
    } else if (targetPick === 2) {
      // Mom (left)
      tx = -3.75 + (Math.random() - 0.5) * 2.3;
      ty = -0.80 + Math.random() * 2.45;
      tz = -9.85;
    } else {
      // Dad (right)
      tx = 3.75 + (Math.random() - 0.5) * 2.3;
      ty = -0.75 + Math.random() * 2.45;
      tz = -9.90;
    }
    return {
      delay: baseDelay + Math.random() * 0.24,
      dur: 0.44 + Math.random() * 0.20,
      tx,
      ty,
      tz,
      lift: 1.45 + Math.random() * 1.65,
      size: 0.55 + Math.random() * 1.25,
      spin: (Math.random() - 0.5) * 10
    };
  });

  // Rising greenish-amber comic steam wisps hovering off splattered Doctor & parents!
  const steamCount = 28;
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
    size: 1.9,
    map: textures.softGlow,
    color: '#9db448',
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  const steamPts = new THREE.Points(steamGeo, steamMat);
  shitGroup.add(steamPts);

  // 4C. PISS VFX — Continuous Gleaming 3D Pressurized Parabolic Golden Arc + Splash Mist!
  const pissGroup = new THREE.Group();
  pissGroup.visible = false;
  vfxGroup.add(pissGroup);

  const streamSegs = 56;
  const streamMat = createDeliveryStudioMaterial('#f6ca2c', '#b8820c', '#fff6b2', 0.92, 0.88);
  const streamInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 12, 10), streamMat, streamSegs);
  streamInst.frustumCulled = false;
  pissGroup.add(streamInst);

  const splashCount = 170;
  const splashInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.085, 8, 6),
    createDeliveryStudioMaterial('#ffe055', '#c89212', '#ffffcc', 0.95, 0.85),
    splashCount
  );
  splashInst.frustumCulled = false;
  pissGroup.add(splashInst);
  const splashSeeds = Array.from({ length: splashCount }, () => ({
    vx: (Math.random() - 0.5) * 3.8,
    vy: 0.4 + Math.random() * 3.0,
    vz: 0.4 + Math.random() * 2.2,
    phase: Math.random(),
    size: 0.55 + Math.random() * 0.9
  }));

  function resetActionVFX() {
    cryGroup.visible = false;
    shitGroup.visible = false;
    pissGroup.visible = false;
    doctor.resetEffects();
    mom.resetEffects();
    dad.resetEffects();
  }

  function animateSplatScale(marks, elapsedSinceStart) {
    for (const m of marks) {
      const localT = elapsedSinceStart - (m.userData.delay || 0);
      if (localT > 0) {
        m.visible = true;
        const pop = Math.min(1.0, localT / 0.14);
        const overshoot = pop < 1.0 ? 1.0 + Math.sin(pop * Math.PI) * 0.25 : 1.0;
        m.scale.setScalar(Math.max(0.01, pop * overshoot));
      } else {
        m.visible = false;
      }
    }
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

    // Default loving idle breathing / gentle leaning over your crib (frozen at 0.001x!)
    const breathDoc = Math.sin(sceneTime * 1.45) * 0.08;
    const breathMom = Math.sin(sceneTime * 1.32 + 0.9) * 0.09;
    const breathDad = Math.cos(sceneTime * 1.24 + 0.4) * 0.09;

    const act = actionState?.action || null;
    const at = actionState?.timer || 0;

    if (!act) {
      cryGroup.visible = false;
      shitGroup.visible = false;
      pissGroup.visible = false;

      doctor.bodyPivot.position.set(0, breathDoc, 0);
      doctor.bodyPivot.rotation.set(0.06, Math.sin(sceneTime * 0.45) * 0.04, 0);
      doctor.headPivot.rotation.set(0.24 + Math.sin(sceneTime * 0.6) * 0.03, Math.sin(sceneTime * 0.5) * 0.06, Math.sin(sceneTime * 0.4) * 0.04);
      doctor.armL.rotation.set(-0.22, 0, 0.14);
      doctor.armR.rotation.set(-0.22, 0, -0.14);

      mom.bodyPivot.position.set(0, breathMom, 0);
      mom.bodyPivot.rotation.set(0.05, 0, -0.04);
      mom.headPivot.rotation.set(0.22, 0.06, -0.08 + Math.sin(sceneTime * 0.55) * 0.04);
      mom.armL.rotation.set(-0.18, 0, 0.12);
      mom.armR.rotation.set(-0.32, 0, -0.22);

      dad.bodyPivot.position.set(0, breathDad, 0);
      dad.bodyPivot.rotation.set(0.05, 0, 0.04);
      dad.headPivot.rotation.set(0.22, -0.06, 0.08 + Math.cos(sceneTime * 0.5) * 0.04);
      dad.armL.rotation.set(-0.32, 0, 0.22);
      dad.armR.rotation.set(-0.18, 0, -0.12);
      return;
    }

    // =======================================================================
    // FIRST-PERSON POV ACTION 1: CRY (Sonic Shockwaves + Teardrop Spray!)
    // =======================================================================
    if (act === 'cry') {
      cryGroup.visible = true;
      shitGroup.visible = false;
      pissGroup.visible = false;

      // 6 sequential acoustic shockwave rings rushing outward from your POV!
      for (let i = 0; i < cryRings.length; i++) {
        const ringStart = 0.42 + i * 0.68;
        const p = (at - ringStart) / 1.45;
        const r = cryRings[i];
        if (p > 0 && p < 1) {
          r.visible = true;
          r.position.set(0, -0.12 + p * 0.55, THREE.MathUtils.lerp(-1.4, -13.5, p));
          r.scale.setScalar(0.32 + p * 8.2);
          r.material.opacity = Math.sin(p * Math.PI) * 0.58;
        } else {
          r.visible = false;
        }
      }

      // 160 glistening teardrops spraying from your eyes across Doctor & Parents!
      for (let i = 0; i < tearCount; i++) {
        const td = tearData[i];
        const p = (at - td.delay) / 0.85;
        if (p > 0 && p < 1.1) {
          const pc = Math.min(1, p);
          const x = THREE.MathUtils.lerp(td.side * 0.42, td.tx, pc);
          const y = THREE.MathUtils.lerp(-0.08, td.ty, pc) + Math.sin(pc * Math.PI) * td.lift;
          const z = THREE.MathUtils.lerp(-1.3, td.tz, pc);
          dummy.position.set(x, y, z);
          const sc = td.size * (1.0 - Math.max(0, p - 0.85) * 3.0);
          dummy.scale.set(sc * 0.75, sc * 1.15, sc * 1.4);
          dummy.rotation.set(0, 0, 0);
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        tearInst.setMatrixAt(i, dummy.matrix);
      }
      tearInst.instanceMatrix.needsUpdate = true;

      // Sparkling tear beads on Doctor's glasses & cheeks!
      if (at > 1.05) {
        animateSplatScale(doctor.tearMarks, at - 1.05);
        animateSplatScale(mom.tearMarks, at - 1.35);
        animateSplatScale(dad.tearMarks, at - 1.45);
      }

      // Expressive Reactions: startled lean-back -> delighted beams & cheering hands!
      const startle = Math.sin(Math.min(1, Math.max(0, (at - 0.42) / 1.1)) * Math.PI);
      const joy = THREE.MathUtils.smoothstep(at, 1.35, 2.25);
      const bounce = Math.abs(Math.sin(at * 5.2)) * joy * 0.24;

      doctor.setExpression(at < 1.35 ? (at > 0.45 ? 'shock' : 'smile') : 'laugh');
      doctor.bodyPivot.position.set(0, bounce, -startle * 0.65);
      doctor.bodyPivot.rotation.set(-startle * 0.16, Math.sin(at * 3.2) * 0.08 * joy, 0);
      doctor.headPivot.rotation.set(0.16 - startle * 0.18 + Math.sin(at * 6.0) * 0.08 * joy, 0, Math.sin(at * 3.0) * 0.10 * joy);
      doctor.armL.rotation.set(-0.45 - joy * 0.75, 0, 0.35 + joy * 0.25);
      doctor.armR.rotation.set(-0.45 - joy * 0.75, 0, -0.35 - joy * 0.25);

      mom.setExpression(at > 0.7 ? 'laugh' : 'smile');
      mom.bodyPivot.position.set(-startle * 0.3, bounce * 0.85, -startle * 0.45);
      mom.headPivot.rotation.set(0.15 + Math.sin(at * 5.4) * 0.07 * joy, 0.12, -0.10);
      mom.armL.rotation.set(-0.6 - joy * 0.6, 0, 0.3);
      mom.armR.rotation.set(-0.8 - joy * 0.5, 0, -0.35);

      dad.setExpression(at > 0.75 ? 'laugh' : 'smile');
      dad.bodyPivot.position.set(startle * 0.3, bounce * 0.9, -startle * 0.5);
      dad.headPivot.rotation.set(0.14 + Math.cos(at * 5.0) * 0.07 * joy, -0.12, 0.10);
      dad.armL.rotation.set(-0.8 - joy * 0.55, 0, 0.35);
      dad.armR.rotation.set(-0.6 - joy * 0.65, 0, -0.3);
      return;
    }

    // =======================================================================
    // FIRST-PERSON POV ACTION 2: SHIT (Explosive Ballistic Splatter Volley!)
    // =======================================================================
    if (act === 'shit') {
      cryGroup.visible = false;
      shitGroup.visible = true;
      pissGroup.visible = false;

      // 180 ballistic globs rocketing out of the bottom of your POV onto Doctor, Mom & Dad!
      for (let i = 0; i < globCount; i++) {
        const g = globData[i];
        const p = (at - g.delay) / g.dur;
        if (p > 0 && p < 1.08) {
          const pc = Math.min(1, p);
          const x = THREE.MathUtils.lerp(0.0, g.tx, pc);
          const y = THREE.MathUtils.lerp(-0.98, g.ty, pc) + Math.sin(pc * Math.PI) * g.lift;
          const z = THREE.MathUtils.lerp(-1.45, g.tz, pc);
          dummy.position.set(x, y, z);
          const flatten = p > 0.92 ? 1.45 : 1.0;
          const sc = g.size * (p > 1.0 ? Math.max(0.01, 1.0 - (p - 1.0) * 12) : 1.0);
          dummy.scale.set(sc * flatten, sc * flatten, sc / flatten);
          dummy.rotation.set(at * g.spin, at * g.spin * 0.7, 0);
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        globInst.setMatrixAt(i, dummy.matrix);
      }
      globInst.instanceMatrix.needsUpdate = true;

      // Sticky 3D organic splats pop directly onto Doctor's face/coat, Mom & Dad!
      animateSplatScale(doctor.shitSplats, at);
      animateSplatScale(mom.shitSplats, at - 0.18);
      animateSplatScale(dad.shitSplats, at - 0.22);

      // Rising green-amber comic stink wisps drifting off the splattered trio!
      const steamAlpha = THREE.MathUtils.smoothstep(at, 1.25, 2.4) * 0.42;
      steamMat.opacity = steamAlpha;
      const stArr = steamGeo.attributes.position.array;
      for (let i = 0; i < steamCount; i++) {
        const s = steamSeeds[i];
        const rise = ((at * 0.85 + s.phase) % 2.4);
        stArr[i * 3] = s.baseX + Math.sin(at * 2.2 + s.phase) * 0.35;
        stArr[i * 3 + 1] = s.baseY + rise * 1.15;
        stArr[i * 3 + 2] = s.baseZ;
      }
      steamGeo.attributes.position.needsUpdate = true;

      // Expressive Reactions:
      // Doctor: freezes in wide-eyed horror -> looks down at splattered coat -> facepalm!
      const hitDoc = THREE.MathUtils.smoothstep(at, 0.88, 1.18);
      const lookDown = THREE.MathUtils.smoothstep(at, 2.4, 3.3);
      doctor.setExpression(at > 0.88 ? 'shock' : 'smile');
      doctor.bodyPivot.position.set(0, -hitDoc * 0.18, -hitDoc * 0.85);
      doctor.bodyPivot.rotation.set(-hitDoc * 0.14 + lookDown * 0.12, 0, Math.sin(at * 18) * 0.025 * Math.max(0, 1 - (at - 0.9) * 1.5) * hitDoc);
      doctor.headPivot.rotation.set(0.18 - hitDoc * 0.22 + lookDown * 0.48, Math.sin(at * 2.0) * 0.08 * lookDown, 0);
      doctor.armL.rotation.set(-0.2 - hitDoc * 0.9, 0, 0.45 * hitDoc);
      doctor.armR.rotation.set(-0.2 - hitDoc * 1.15 - lookDown * 0.35, 0, -0.25 * hitDoc);

      // Dad: jerks WAY back in stunned horror, clutching his head!
      const hitDad = THREE.MathUtils.smoothstep(at, 1.05, 1.45);
      dad.setExpression(at > 1.05 ? 'shock' : 'smile');
      dad.bodyPivot.position.set(hitDad * 0.95, 0.12 * hitDad, -hitDad * 1.65);
      dad.bodyPivot.rotation.set(-hitDad * 0.24, -hitDad * 0.18, hitDad * 0.14);
      dad.headPivot.rotation.set(0.05 - hitDad * 0.18, -0.15, 0.12);
      dad.armL.rotation.set(-1.55 * hitDad, 0, 0.42 * hitDad);
      dad.armR.rotation.set(-1.55 * hitDad, 0, -0.42 * hitDad);

      // Mom: shocked gasp -> bursts into uncontrollable laughing shakes!
      const hitMom = THREE.MathUtils.smoothstep(at, 1.02, 1.4);
      const momLaugh = THREE.MathUtils.smoothstep(at, 2.35, 3.0);
      mom.setExpression(at > 2.35 ? 'laugh' : (at > 1.02 ? 'shock' : 'smile'));
      mom.bodyPivot.position.set(-hitMom * 0.55, Math.abs(Math.sin(at * 9.5)) * 0.16 * momLaugh, -hitMom * 0.75);
      mom.bodyPivot.rotation.set(-hitMom * 0.12, hitMom * 0.12, -hitMom * 0.10);
      mom.headPivot.rotation.set(0.18 + Math.sin(at * 9.5) * 0.08 * momLaugh, 0.16, -0.10);
      mom.armL.rotation.set(-1.25 * hitMom, 0, 0.22);
      mom.armR.rotation.set(-1.38 * hitMom, 0, -0.52);
      return;
    }

    // =======================================================================
    // FIRST-PERSON POV ACTION 3: PISS (Gleaming Sweeping Pressurized Golden Arc!)
    // =======================================================================
    if (act === 'piss') {
      cryGroup.visible = false;
      shitGroup.visible = false;
      pissGroup.visible = true;

      // Sweeping aim across all three targets: Doctor (0.35-1.9s) -> Dad (1.9-3.3s) -> Mom (3.3-4.7s)!
      const streamActive = at >= 0.34 && at <= 5.25;
      const rampIn = THREE.MathUtils.smoothstep(at, 0.34, 0.62);
      const rampOut = 1.0 - THREE.MathUtils.smoothstep(at, 4.45, 5.25);
      const pressure = streamActive ? rampIn * rampOut : 0.0;

      let targetX = 0.0;
      let targetY = 0.62;
      let targetZ = -9.15;
      if (at < 1.85) {
        targetX = Math.sin(at * 4.5) * 0.55;
        targetY = 0.52 + Math.sin(at * 3.8) * 0.45;
        targetZ = -9.10;
      } else if (at < 3.25) {
        const s = THREE.MathUtils.smoothstep(at, 1.85, 2.35);
        targetX = THREE.MathUtils.lerp(0.0, 3.65, s) + Math.sin(at * 5.0) * 0.35;
        targetY = 0.68 + Math.cos(at * 4.2) * 0.35;
        targetZ = THREE.MathUtils.lerp(-9.10, -9.85, s);
      } else {
        const s = THREE.MathUtils.smoothstep(at, 3.25, 3.85);
        targetX = THREE.MathUtils.lerp(3.65, -3.65, s) + Math.sin(at * 4.8) * 0.35;
        targetY = 0.60 + Math.sin(at * 4.0) * 0.38;
        targetZ = -9.75;
      }

      const arcLift = 1.2 + pressure * 1.95;
      const tipProgress = THREE.MathUtils.clamp((at - 0.34) / 0.34, 0, 1);

      // Update continuous gleaming golden 3D fluid parabola stream!
      for (let i = 0; i < streamSegs; i++) {
        const u = i / (streamSegs - 1);
        if (pressure > 0.01 && u <= tipProgress) {
          const x = THREE.MathUtils.lerp(0.0, targetX, u);
          const y = THREE.MathUtils.lerp(-0.96, targetY, u) + Math.sin(u * Math.PI) * arcLift;
          const z = THREE.MathUtils.lerp(-1.42, targetZ, u);
          // Subtle lively fluid ripple along stream
          const wob = Math.sin(u * 22.0 - at * 34.0) * 0.055 * u;
          dummy.position.set(x + wob, y + wob * 0.6, z);
          const thick = (0.48 + (1.0 - u) * 0.38 + Math.sin(u * 18.0 - at * 28.0) * 0.08) * (0.35 + pressure * 0.72);
          dummy.scale.set(thick, thick, thick * 1.65);
          dummy.rotation.set(0, 0, 0);
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        streamInst.setMatrixAt(i, dummy.matrix);
      }
      streamInst.instanceMatrix.needsUpdate = true;

      // Golden splash droplets spraying dynamically right off whoever is getting hit!
      for (let i = 0; i < splashCount; i++) {
        const sp = splashSeeds[i];
        if (pressure > 0.06 && tipProgress >= 0.92) {
          const age = ((at * 2.4 + sp.phase) % 1.0);
          dummy.position.set(
            targetX + sp.vx * age * 0.85,
            targetY + sp.vy * age * 0.65 - 2.6 * age * age,
            targetZ + sp.vz * age * 0.75
          );
          const sc = sp.size * (1.0 - age) * (0.5 + pressure * 0.7);
          dummy.scale.setScalar(Math.max(0.01, sc));
          dummy.rotation.set(0, 0, 0);
        } else {
          dummy.position.set(0, -99, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        splashInst.setMatrixAt(i, dummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;

      // Wet golden marks appear sequentially as the arc sweeps across Doctor -> Dad -> Mom!
      animateSplatScale(doctor.pissMarks, at - 0.68);
      animateSplatScale(dad.pissMarks, at - 2.20);
      animateSplatScale(mom.pissMarks, at - 3.68);

      // Expressive Evasive Reactions!
      // Doctor throws gloved hands up defensively and ducks sideways!
      const docHit = THREE.MathUtils.smoothstep(at, 0.58, 0.95);
      doctor.setExpression(at > 0.58 ? 'shock' : 'smile');
      doctor.bodyPivot.position.set(-docHit * 0.75, -docHit * 0.42, -docHit * 0.95);
      doctor.bodyPivot.rotation.set(-docHit * 0.16, docHit * 0.28, docHit * 0.18);
      doctor.headPivot.rotation.set(0.06 - docHit * 0.22, docHit * 0.24, docHit * 0.16);
      doctor.armL.rotation.set(-1.62 * docHit, 0.2, 0.42 * docHit);
      doctor.armR.rotation.set(-1.62 * docHit, -0.2, -0.42 * docHit);

      // Dad leaps back and leans hard right when the golden arc swings at him!
      const dadHit = THREE.MathUtils.smoothstep(at, 1.95, 2.38);
      dad.setExpression(at > 1.95 ? 'shock' : 'smile');
      dad.bodyPivot.position.set(dadHit * 1.15, -dadHit * 0.22, -dadHit * 1.55);
      dad.bodyPivot.rotation.set(-dadHit * 0.24, -dadHit * 0.26, -dadHit * 0.20);
      dad.headPivot.rotation.set(0.02 - dadHit * 0.22, -0.28 * dadHit, -0.15 * dadHit);
      dad.armL.rotation.set(-1.55 * dadHit, 0, 0.48 * dadHit);
      dad.armR.rotation.set(-1.45 * dadHit, 0, -0.35 * dadHit);

      // Mom ducks left shielding her face, then laughs hysterically!
      const momHit = THREE.MathUtils.smoothstep(at, 3.35, 3.78);
      const momGiggle = THREE.MathUtils.smoothstep(at, 4.45, 5.1);
      mom.setExpression(at > 4.45 ? 'laugh' : (at > 3.35 ? 'shock' : (at > 0.85 ? 'laugh' : 'smile')));
      mom.bodyPivot.position.set(-momHit * 1.0, -momHit * 0.35 + Math.abs(Math.sin(at * 8.5)) * 0.14 * momGiggle, -momHit * 1.1);
      mom.bodyPivot.rotation.set(-momHit * 0.16, momHit * 0.24, momHit * 0.18);
      mom.headPivot.rotation.set(0.10, 0.26 * momHit, 0.15 * momHit);
      mom.armL.rotation.set(-1.48 * momHit, 0, 0.40 * momHit);
      mom.armR.rotation.set(-1.58 * momHit, 0, -0.45 * momHit);
    }
  }

  return { group, update, resetActionVFX };
}

// ---------------------------------------------------------------------------
// 6. Deep Velvety Amniotic Sanctuary Backdrop (Stages 1–4)
// ---------------------------------------------------------------------------

function buildAmnioticBackdrop(textures) {
  const group = new THREE.Group();

  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uWarmth: { value: 0 }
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
      uniform float uWarmth;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float elev = d.y * 0.5 + 0.5;
        vec3 deepWomb = vec3(0.075, 0.022, 0.032);
        vec3 warmRose = vec3(0.32, 0.095, 0.105);
        vec3 goldGlow = vec3(0.82, 0.44, 0.24);
        vec3 col = mix(deepWomb, warmRose, smoothstep(0.14, 0.78, elev));
        float sun = pow(max(dot(d, normalize(vec3(0.35, 0.65, -0.55))), 0.0), 3.2);
        col += goldGlow * sun * (0.34 + uWarmth * 0.24);
        float pulse = 0.025 * sin(uTime * 1.6 + d.y * 3.0);
        col += warmRose * pulse;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(95, 28, 20), domeMat));

  const count = 380;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 6.8 + Math.random() * 26;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
    pos[i * 3 + 1] = Math.cos(ph) * r;
    pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    const isGold = i % 3 !== 0;
    col[i * 3] = 0.96;
    col[i * 3 + 1] = isGold ? 0.74 : 0.56;
    col[i * 3 + 2] = isGold ? 0.42 : 0.52;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.92,
      map: textures.bokehRing,
      vertexColors: true,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  group.add(pts);

  return { group, domeMat, pts };
}

// ---------------------------------------------------------------------------
// Curated Poetic End Credits Timeline & Interactive Cutscene Gates
// ---------------------------------------------------------------------------

export const TIMELAPSE_CHAPTERS = [
  { start: 0.6,  end: 7.4,  kicker: 'Day 1',      title: 'One Cell',        credit: 'Two halves become a single spark.' },
  { start: 8.2,  end: 18.4, kicker: 'Days 2 — 6', title: 'Mitosis',         credit: 'One becomes two. Four. Thirty-two.' },
  { start: 19.5, end: 31.2, kicker: 'Week 6',     title: 'First Heartbeat', credit: 'A rhythm awakens inside translucent light.' },
  { start: 32.5, end: 40.5, kicker: 'Week 20',    title: 'Becoming',        credit: 'Fingers curl. Dreaming begins.' },
  { start: 41.2, end: 47.6, kicker: 'Week 36',    title: 'Almost Here',     credit: 'A simulation of your beginning · jackdestmanalive.com' },
  { start: 48.5, end: 56.2, kicker: 'Week 40',    title: 'First Breath',    credit: 'Into the light.' }
];

export const INTERACTIVE_GATES = [
  {
    id: 'divide',
    time: 5.8,
    kicker: 'Day 1 · Fertilized Zygote',
    label: 'Spark Division',
    hint: 'Click or press Space to split into two',
    sound: 'divide'
  },
  {
    id: 'heartbeat',
    time: 19.8,
    kicker: 'Week 6 · Embryo Formed',
    label: 'Ignite Heartbeat',
    hint: 'Click or press Space to awaken the first beat',
    sound: 'heartbeat'
  },
  {
    id: 'kick',
    time: 35.8,
    kicker: 'Week 28 · Growing Strong',
    label: 'Kick the Womb',
    hint: 'Click or press Space to make your presence felt',
    sound: 'kick'
  },
  {
    id: 'birth',
    time: 47.4,
    kicker: 'Week 40 · Full Term',
    label: 'Enter the Light',
    hint: 'Click or press Space to be born',
    sound: 'birth'
  },
  {
    id: 'eyes',
    time: 59.4,
    kicker: 'Moment Zero · First Sight',
    label: 'Open Your Eyes',
    hint: 'Click or press Space to meet the world',
    sound: 'eyes'
  }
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
    credit: 'An explosive newborn salute across the attending physician. Dad recoils in horror. Mom loses it laughing.'
  },
  piss: {
    kicker: 'First Act · Piss',
    title: 'Golden Dominance',
    credit: 'A pressurized golden arc sweeps the entire delivery room. The doctor takes evasive maneuvers.'
  }
};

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

  // Interactive phase-gate state
  const triggeredGates = new Set();
  let pendingGate = null;
  let gateFlash = 0;
  let heartBoost = 0;
  let kickPulse = 0;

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

  function start() {
    embryo.ensureBuilt();
    fetus.ensureBuilt();

    active = true;
    elapsed = 0;
    deliverySceneTime = 0;
    birthTriggered = false;
    eyesOpenedNotified = false;

    triggeredGates.clear();
    pendingGate = null;
    gateFlash = 0;
    heartBoost = 0;
    kickPulse = 0;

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
    root.visible = false;
  }

  function triggerPhaseGate() {
    if (!active || !pendingGate) return null;
    const gate = pendingGate;
    triggeredGates.add(gate.id);
    pendingGate = null;

    if (gate.id === 'divide') {
      gateFlash = 0.44;
      elapsed = Math.max(elapsed, 6.2);
    } else if (gate.id === 'heartbeat') {
      heartBoost = 1.25;
      gateFlash = 0.24;
      elapsed = Math.max(elapsed, 20.0);
    } else if (gate.id === 'kick') {
      kickPulse = 1.0;
      gateFlash = 0.18;
      elapsed = Math.max(elapsed, 36.0);
    } else if (gate.id === 'birth') {
      gateFlash = 0.32;
      elapsed = Math.max(elapsed, 47.7);
    } else if (gate.id === 'eyes') {
      elapsed = Math.max(elapsed, 59.5);
    }
    return gate;
  }

  function enterBulletTimeChoice(instant = false) {
    if (!active) start();
    INTERACTIVE_GATES.forEach((g) => triggeredGates.add(g.id));
    pendingGate = null;
    birthTriggered = true;
    eyesOpenedNotified = false;
    elapsed = 61.3;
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
    birthTriggered = true;
    eyesOpenedNotified = false;
    elapsed = 61.3;
    morning.resetActionVFX();
    selectedAction = kind;
    actionTimer = 0;
    choicePhase = 'acting';
    return true;
  }

  function update(dt, time, camera, callbacks) {
    if (!active) return null;

    // Decay transient phase-trigger feedback impulses
    gateFlash = Math.max(0, gateFlash - dt * 1.15);
    heartBoost = Math.max(0, heartBoost - dt * 0.95);
    kickPulse = Math.max(0, kickPulse - dt * 0.72);

    // Check if we've arrived at the next interactive cutscene phase gate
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
      if (!pendingGate) {
        elapsed += dt;
      }
    }

    // Trigger 0.001x Bullet-Time right when your newborn eyes open onto the Doctor & Parents!
    if (elapsed >= 61.3 && choicePhase === 'none') {
      choicePhase = 'slowing';
      slowTimer = 0;
      if (!bulletTimeNotified) {
        bulletTimeNotified = true;
        callbacks.onEnterBulletTime?.();
      }
    }

    // Time-dilation controller: smoothly decelerates to 0.001x, holds while choosing, snaps back to 1.0x!
    if (choicePhase === 'slowing') {
      slowTimer += dt / 0.55;
      const p = THREE.MathUtils.clamp(slowTimer, 0, 1);
      // Exponential curve from 1.0 -> 0.001x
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
      if (!eyesOpenedNotified && actionTimer >= 7.2) {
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
    const visualTime = time; // Keeps womb/cell shaders alive & breathing even while paused at a phase gate!

    let whiteFlash = gateFlash;
    let eyelidOpen = 1.0;
    let blurAmount = 0.0;
    let warmth = 0.0;
    let birthSkyGlow = 0.0;

    // Gentle fade-in from the Zinc Spark white-gold flash (0 -> 1.5s)
    if (t < 1.5) {
      whiteFlash = Math.max(whiteFlash, 1.0 - THREE.MathUtils.smoothstep(t, 0.0, 1.45));
    }

    // Embryonic / Fetal heartbeat pulse curve (lub-dub!)
    const bpm = t < 32 ? 136 : (t < 48 ? 124 : 92);
    const beatClock = pendingGate ? visualTime : t;
    const beatCycle = (beatClock * (bpm / 60)) % 1.0;
    const lub = Math.exp(-Math.pow((beatCycle - 0.14) * 14.0, 2.0));
    const dub = Math.exp(-Math.pow((beatCycle - 0.34) * 16.0, 2.0)) * 0.65;
    const heartPulse = Math.min(1.0, lub + dub);

    // Stage 1 & 2: Cellular Fusion & Mitosis (0s - 21s)
    cellular.update(t, visualTime);
    if (pendingGate && pendingGate.id === 'divide') {
      // Alive anticipatory shimmer while waiting for user to click "Spark Division"
      cellular.group.rotation.y = visualTime * 0.38;
      cellular.group.scale.setScalar(1.0 + Math.sin(visualTime * 3.6) * 0.028);
    } else {
      cellular.group.scale.setScalar(1.0);
    }

    // Stage 3: Seamless SDF-Sculpted Embryo & First Heartbeat (18.5s - 34.5s)
    if (t >= 18.2 && t <= 35.0) {
      embryo.group.visible = true;
      const emIn = THREE.MathUtils.smoothstep(t, 18.4, 21.2);
      const emOut = 1.0 - THREE.MathUtils.smoothstep(t, 31.6, 34.5);
      const emAlpha = emIn * emOut;

      embryoSkinMat.uniforms.uTime.value = visualTime;
      embryoSkinMat.uniforms.uOpacity.value = emAlpha;
      embryoSkinMat.uniforms.uMaturity.value = THREE.MathUtils.smoothstep(t, 20.0, 32.0) * 0.35;
      embryo.cord.cordMat.uniforms.uTime.value = visualTime;
      embryo.cord.cordMat.uniforms.uOpacity.value = emAlpha;
      embryo.cord.outerMat.uniforms.uOpacity.value = 0.22 * emAlpha;

      const growth = THREE.MathUtils.lerp(0.74, 1.15, THREE.MathUtils.smoothstep(t, 18.5, 33.0));
      embryo.group.scale.setScalar(growth);
      embryo.group.position.y = Math.sin(visualTime * 0.8) * 0.22;
      embryo.group.rotation.y = 0.45 + Math.sin(visualTime * 0.32) * 0.35;

      // Soft warm glowing heartbeat illuminating the translucent chest from inside!
      const waitingHeart = pendingGate && pendingGate.id === 'heartbeat';
      const heartStart = waitingHeart ? 0.24 : THREE.MathUtils.smoothstep(t, 19.6, 21.8);
      const hGlow = ((waitingHeart ? 0.18 + Math.sin(visualTime * 4.0) * 0.10 : 0.38 + heartPulse * 0.95) + heartBoost * 0.9) * heartStart * emAlpha;
      embryo.heartGlow.scale.setScalar(2.1 + (waitingHeart ? Math.sin(visualTime * 4.0) * 0.3 : heartPulse * 1.45) + heartBoost * 1.6);
      embryo.heartGlow.material.opacity = Math.min(1.0, hGlow * 0.65);

      worldHeartPos.copy(embryo.heartPosLocal);
      embryo.group.localToWorld(worldHeartPos);
      embryoSkinMat.uniforms.uHeartPos.value.copy(worldHeartPos);
      embryoSkinMat.uniforms.uHeartGlow.value = hGlow;
    } else {
      embryo.group.visible = false;
    }

    // Stage 4: Seamless SDF-Sculpted Curled 3D Baby (31.5s - 49.5s)
    if (t >= 31.4 && t <= 49.6) {
      fetus.group.visible = true;
      const fIn = THREE.MathUtils.smoothstep(t, 31.5, 34.8);
      const fOut = 1.0 - THREE.MathUtils.smoothstep(t, 47.4, 49.4);
      const fAlpha = fIn * fOut;

      fetusSkinMat.uniforms.uTime.value = visualTime;
      fetusSkinMat.uniforms.uOpacity.value = fAlpha;
      fetusSkinMat.uniforms.uMaturity.value = THREE.MathUtils.lerp(0.45, 1.0, THREE.MathUtils.smoothstep(t, 32.0, 44.0));
      fetus.cord.cordMat.uniforms.uTime.value = visualTime;
      fetus.cord.cordMat.uniforms.uOpacity.value = fAlpha;
      fetus.cord.outerMat.uniforms.uOpacity.value = 0.24 * fAlpha;
      fetus.warmAura.material.opacity = (0.22 + kickPulse * 0.24) * fAlpha;

      const growth = THREE.MathUtils.lerp(0.82, 1.16, THREE.MathUtils.smoothstep(t, 31.5, 46.5));
      fetus.group.scale.setScalar(growth);
      const kickArc = Math.sin(kickPulse * Math.PI);
      fetus.group.position.y = Math.sin(visualTime * 0.65) * 0.20 + kickArc * 0.45;
      fetus.group.rotation.z = Math.sin(visualTime * 0.4) * 0.05 + kickArc * 0.26;
      fetus.group.rotation.x = -kickArc * 0.22;

      // Living breathing + tactile kick stretch!
      const breathS = 1.0 + Math.sin(visualTime * 1.2) * 0.012 + kickArc * 0.075;
      fetus.meshHolder.scale.set(breathS, 1.0 + kickArc * 0.055, breathS);

      // Expanding golden amniotic shockwave ring on "Kick the Womb"!
      if (kickPulse > 0.01) {
        const kp = 1.0 - kickPulse;
        fetus.kickRing.visible = true;
        fetus.kickRing.scale.setScalar(1.1 + kp * 5.4);
        fetus.kickRing.material.opacity = Math.sin(kp * Math.PI) * 0.62 * fAlpha;
        fetus.kickRing.lookAt(camera.position);
      } else {
        fetus.kickRing.visible = false;
      }

      worldHeartPos.set(0.0, 0.2, 0.4);
      fetus.group.localToWorld(worldHeartPos);
      fetusSkinMat.uniforms.uHeartPos.value.copy(worldHeartPos);
      fetusSkinMat.uniforms.uHeartGlow.value = (0.16 + heartPulse * 0.34 + kickArc * 0.4) * fAlpha;
    } else {
      fetus.group.visible = false;
    }

    // Amniotic Backdrop & Reverent Profile-Showcasing Cinema Camera (0s - 48.2s)
    if (t < 48.2) {
      backdrop.group.visible = true;
      birth.group.visible = false;
      morning.group.visible = false;
      backdrop.domeMat.uniforms.uTime.value = visualTime;
      backdrop.domeMat.uniforms.uWarmth.value = THREE.MathUtils.smoothstep(t, 18.0, 44.0);
      backdrop.pts.rotation.y = visualTime * 0.04;

      const orbitT = pendingGate ? t + Math.sin(visualTime * 0.4) * 0.55 : t;
      const camAngle = t < 31.5
        ? -0.25 + orbitT * 0.06
        : 0.95 + Math.sin((orbitT - 31.5) * 0.14) * 0.72;
      const camDist = t < 19.0
        ? THREE.MathUtils.lerp(11.4, 10.0, THREE.MathUtils.smoothstep(t, 0, 18))
        : THREE.MathUtils.lerp(10.0, 10.8, THREE.MathUtils.smoothstep(t, 20, 44));
      const camY = 0.65 + Math.sin(visualTime * 0.22) * 0.95;
      camera.position.set(Math.sin(camAngle) * camDist, camY, Math.cos(camAngle) * camDist);
      camera.lookAt(0, 0.15, 0);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 46, Math.min(1, dt * 3));
      camera.updateProjectionMatrix();
    } else if (t < 57.0) {
      // Stage 5: Week 40 — FIRST-PERSON RIBBED ORGANIC BIRTH PASSAGE INTO GOLDEN DAWN!
      backdrop.group.visible = false;
      morning.group.visible = false;
      birth.group.visible = true;

      const bp = THREE.MathUtils.clamp((t - 48.2) / 8.8, 0, 1);
      birth.tunnelMat.uniforms.uTime.value = visualTime;
      birth.tunnelMat.uniforms.uProgress.value = bp;

      const arr = birth.pGeo.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 2] += dt * (18 + bp * 26);
        if (arr[i + 2] > 18) arr[i + 2] -= 68;
      }
      birth.pGeo.attributes.position.needsUpdate = true;

      const zTravel = THREE.MathUtils.lerp(14.0, -34.0, Math.pow(bp, 1.3));
      camera.position.set(Math.sin(t * 1.5) * 0.35 * (1 - bp), Math.cos(t * 1.2) * 0.28 * (1 - bp), zTravel);
      camera.lookAt(0, 0, -60);
      camera.fov = THREE.MathUtils.lerp(54, 68, bp);
      camera.updateProjectionMatrix();

      blurAmount = bp * 0.28;
      warmth = bp * 0.35;
      whiteFlash = Math.max(whiteFlash, THREE.MathUtils.smoothstep(bp, 0.78, 0.99));
      birthSkyGlow = THREE.MathUtils.smoothstep(bp, 0.65, 1.0);

      if (!birthTriggered && bp > 0.78) {
        birthTriggered = true;
        callbacks.onBirthMoment?.();
      }
    } else {
      // Stage 6: MOMENT ZERO — FIRST-PERSON DELIVERY ROOM + 0.001x CHOICE + POV ACTION!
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

      const mt = t - 57.0;

      // Dynamic First-Person Newborn POV Camera Choreography!
      let camX = Math.sin(deliverySceneTime * 0.42) * 0.14;
      let camY = Math.cos(deliverySceneTime * 0.34) * 0.09;
      let camZ = 0;
      let lookX = Math.sin(deliverySceneTime * 0.25) * 0.22;
      let lookY = 0.42 + Math.cos(deliverySceneTime * 0.3) * 0.08;
      let targetFov = 54;

      if (choicePhase === 'slowing' || choicePhase === 'choosing') {
        targetFov = 52;
      } else if (choicePhase === 'acting') {
        if (selectedAction === 'cry') {
          const inhale = THREE.MathUtils.smoothstep(actionTimer, 0.0, 0.38) * (1.0 - THREE.MathUtils.smoothstep(actionTimer, 0.38, 0.55));
          const wailPulse = actionTimer > 0.40 && actionTimer < 4.7 ? Math.pow(Math.abs(Math.sin((actionTimer - 0.4) * 2.2)), 1.5) : 0;
          camX += Math.sin(actionTimer * 36.0) * 0.08 * wailPulse;
          camY += Math.cos(actionTimer * 29.0) * 0.07 * wailPulse;
          targetFov = 54 - inhale * 4.5 + wailPulse * 5.2;
          warmth = 0.18 + wailPulse * 0.22;
        } else if (selectedAction === 'shit') {
          const strain = actionTimer < 0.52 ? THREE.MathUtils.smoothstep(actionTimer, 0.0, 0.48) : 0;
          const kick1 = Math.exp(-Math.pow((actionTimer - 0.56) * 7.0, 2.0));
          const kick2 = Math.exp(-Math.pow((actionTimer - 1.36) * 7.0, 2.0));
          const kick3 = Math.exp(-Math.pow((actionTimer - 2.06) * 7.0, 2.0));
          const recoil = kick1 + kick2 * 0.85 + kick3 * 0.75;
          camX += Math.sin(actionTimer * 44.0) * (strain * 0.05 + recoil * 0.14);
          camY += Math.cos(actionTimer * 38.0) * (strain * 0.05 + recoil * 0.12);
          camZ += recoil * 0.32;
          targetFov = 54 - strain * 5.5 + recoil * 6.5;
        } else if (selectedAction === 'piss') {
          // Smooth POV sweep following the glorious golden parabolic fountain!
          const aimX = actionTimer < 1.85 ? 0 : (actionTimer < 3.25 ? THREE.MathUtils.lerp(0, 1.4, THREE.MathUtils.smoothstep(actionTimer, 1.85, 2.35)) : THREE.MathUtils.lerp(1.4, -1.4, THREE.MathUtils.smoothstep(actionTimer, 3.25, 3.85)));
          const activeStream = actionTimer > 0.34 && actionTimer < 5.0 ? 1.0 : 0.0;
          lookX += aimX * activeStream;
          lookY += 0.35 * activeStream;
          targetFov = 54 + activeStream * 3.0;
        }
      }

      camera.position.set(camX, camY, camZ);
      camera.lookAt(lookX, lookY, -10.5);
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6.5));
      camera.updateProjectionMatrix();

      whiteFlash = Math.max(whiteFlash, 1.0 - THREE.MathUtils.smoothstep(mt, 0.0, 1.35));
      warmth = Math.max(warmth, THREE.MathUtils.lerp(0.32, 0.08, THREE.MathUtils.smoothstep(mt, 2.0, 4.2)));
      birthSkyGlow = 1.0;

      // Authentic Newborn Eyelid Fluttering -> Waiting for "Open Your Eyes" -> Crisp Focus -> 0.001x!
      if (mt < 1.2) {
        eyelidOpen = 0.0;
      } else if (mt <= 2.45) {
        const flutter = Math.sin(visualTime * 2.4) * 0.05;
        eyelidOpen = Math.max(0.04, THREE.MathUtils.smoothstep(mt, 1.2, 2.3) * 0.22 + flutter);
      } else if (mt < 3.15) {
        eyelidOpen = THREE.MathUtils.lerp(0.22, 0.80, THREE.MathUtils.smoothstep(mt, 2.45, 3.15));
      } else if (mt < 3.45) {
        eyelidOpen = THREE.MathUtils.lerp(0.80, 0.38, THREE.MathUtils.smoothstep(mt, 3.15, 3.45));
      } else {
        eyelidOpen = THREE.MathUtils.lerp(0.38, 1.0, THREE.MathUtils.smoothstep(mt, 3.45, 4.10));
      }

      // Crisp focus pulled cleanly right before 0.001x bullet-time hits at mt = 4.3s!
      blurAmount = THREE.MathUtils.lerp(0.55, 0.0, THREE.MathUtils.smoothstep(mt, 2.5, 3.65));
    }

    // Active poetic caption (or witty First-Act caption during Cry / Shit / Piss!)
    let activeChapter = null;
    if (choicePhase === 'acting' && selectedAction && ACTION_CAPTIONS[selectedAction]) {
      const cap = ACTION_CAPTIONS[selectedAction];
      const op = THREE.MathUtils.smoothstep(actionTimer, 0.65, 1.35) * (1.0 - THREE.MathUtils.smoothstep(actionTimer, 6.2, 7.0));
      activeChapter = { ...cap, opacity: op };
    } else if (choicePhase === 'none') {
      for (const ch of TIMELAPSE_CHAPTERS) {
        if (t >= ch.start && t <= ch.end) {
          const fadeIn = THREE.MathUtils.smoothstep(t, ch.start, ch.start + 1.1);
          const fadeOut = 1.0 - THREE.MathUtils.smoothstep(t, ch.end - 1.1, ch.end);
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
      elapsed = Math.max(0, sec);
      triggeredGates.clear();
      for (const g of INTERACTIVE_GATES) {
        if (g.time < elapsed - 0.05) triggeredGates.add(g.id);
      }
      pendingGate = null;
      if (elapsed >= 55) birthTriggered = true;
      if (elapsed < 61.3) {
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
