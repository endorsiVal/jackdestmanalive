import * as THREE from '../vendor/three-bundle.js';
import { createEmbryoSkinMaterial } from './shaders.js';
import { buildSculptedEmbryoGeometry, buildSculptedBabyGeometry } from './sculpt.js';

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

  let built = false;
  function ensureBuilt() {
    if (built) return;
    built = true;
    const geo = buildSculptedBabyGeometry();
    const mesh = new THREE.Mesh(geo, skinMat);
    meshHolder.add(mesh);
  }

  return { group, ensureBuilt, meshHolder, cord, warmAura };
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
// 5. Stage 6: Moment Zero — Opening Your Eyes into Calibrated Warm Morning Light!
// ---------------------------------------------------------------------------

function createSmoothBustSilhouetteGeometry() {
  // Smooth 48-step SplineCurve head-neck-shoulder bust extending smoothly below viewport bottom
  const ctrl = [
    new THREE.Vector2(0.01, 2.58),
    new THREE.Vector2(0.85, 2.48),
    new THREE.Vector2(1.58, 2.12),
    new THREE.Vector2(2.04, 1.48),
    new THREE.Vector2(2.10, 0.72),
    new THREE.Vector2(1.86, -0.10),
    new THREE.Vector2(1.28, -0.92),
    new THREE.Vector2(0.96, -1.62),
    new THREE.Vector2(1.52, -2.35),
    new THREE.Vector2(3.25, -3.15),
    new THREE.Vector2(4.65, -4.45),
    new THREE.Vector2(5.25, -7.20),
    new THREE.Vector2(5.40, -11.50)
  ];
  const splinePts = new THREE.SplineCurve(ctrl).getPoints(48);
  const geo = new THREE.LatheGeometry(splinePts, 48);
  geo.scale(1.0, 1.0, 0.82);
  geo.computeVertexNormals();
  return geo;
}

function buildMorningFirstSightStage(textures) {
  const group = new THREE.Group();
  group.visible = false;

  // Carefully calibrated linear cinema morning sky & warm sunlit room canopy (NEVER pure white washout!)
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
        vec3 warmWall   = vec3(0.28, 0.19, 0.16);
        vec3 morningSky = vec3(0.22, 0.40, 0.60);
        vec3 peachDawn  = vec3(0.72, 0.44, 0.27);
        vec3 sunCore    = vec3(0.96, 0.72, 0.42);

        float upMix = smoothstep(-0.25, 0.58, d.y);
        vec3 col = mix(warmWall, morningSky, upMix);

        vec3 sunDir = normalize(vec3(0.32, 0.34, -0.88));
        float sunDot = max(dot(d, sunDir), 0.0);
        col = mix(col, peachDawn, pow(sunDot, 2.4) * 0.60);
        col += sunCore * pow(sunDot, 10.0) * 0.34;

        float veil = sin(d.x * 7.0 + uTime * 0.18) * cos(d.y * 5.0 - uTime * 0.14) * 0.035;
        col += vec3(0.92, 0.74, 0.50) * max(0.0, veil);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(new THREE.SphereGeometry(90, 32, 24), domeMat));

  // Delicate diagonal morning sunbeam shafts streaming softly from upper right
  const beamGeo = new THREE.CylinderGeometry(2.4, 9.5, 44, 20, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffd696'),
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(beamGeo, beamMat);
    b.position.set(3.2 + i * 3.2, 5.5, -18 - i * 2.2);
    b.rotation.set(0.28, 0.1, -0.48);
    group.add(b);
  }

  // Two smooth sculptural backlit loving silhouettes leaning tenderly over your cradle!
  const silMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 }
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
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);
        vec3 inner = vec3(0.11, 0.075, 0.068);
        vec3 rim = vec3(0.98, 0.72, 0.44);
        vec3 col = mix(inner, rim, fresnel * 0.90);
        gl_FragColor = vec4(col, 0.90);
      }
    `
  });

  const bustGeo = createSmoothBustSilhouetteGeometry();
  const parentLeft = new THREE.Mesh(bustGeo, silMat);
  parentLeft.position.set(-5.8, -0.2, -13.4);
  parentLeft.rotation.z = -0.26;
  group.add(parentLeft);

  const parentRight = new THREE.Mesh(bustGeo, silMat);
  parentRight.scale.setScalar(0.93);
  parentRight.position.set(6.0, 0.05, -13.8);
  parentRight.rotation.z = 0.28;
  group.add(parentRight);

  // Shimmering floating golden morning dust & soft bokeh orbs!
  const moteCount = 260;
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
    pos[i * 3] = (Math.random() - 0.5) * 30;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 22;
    pos[i * 3 + 2] = -6 - Math.random() * 24;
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
      size: 1.35,
      map: textures.bokehRing,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  group.add(motePoints);

  function update(time) {
    domeMat.uniforms.uTime.value = time;
    parentLeft.rotation.z = -0.26 + Math.sin(time * 0.45) * 0.032;
    parentLeft.position.y = 0.1 + Math.sin(time * 0.6) * 0.14;
    parentRight.rotation.z = 0.28 + Math.cos(time * 0.42) * 0.032;
    parentRight.position.y = 0.35 + Math.cos(time * 0.55) * 0.14;

    const arr = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i++) {
      arr[i * 3] += Math.sin(time * 0.35 + seeds[i]) * 0.004;
      arr[i * 3 + 1] += 0.005 + Math.cos(time * 0.3 + seeds[i]) * 0.003;
      if (arr[i * 3 + 1] > 12) arr[i * 3 + 1] = -11;
    }
    moteGeo.attributes.position.needsUpdate = true;
  }

  return { group, update };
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
// Curated Poetic End Credits Timeline
// ---------------------------------------------------------------------------

export const TIMELAPSE_CHAPTERS = [
  { start: 0.6,  end: 7.4,  kicker: 'Day 1',      title: 'One Cell',        credit: 'Two halves become a single spark.' },
  { start: 8.2,  end: 18.4, kicker: 'Days 2 — 6', title: 'Mitosis',         credit: 'One becomes two. Four. Thirty-two.' },
  { start: 19.5, end: 31.2, kicker: 'Week 6',     title: 'First Heartbeat', credit: 'A rhythm awakens inside translucent light.' },
  { start: 32.5, end: 40.5, kicker: 'Week 20',    title: 'Becoming',        credit: 'Fingers curl. Dreaming begins.' },
  { start: 41.2, end: 47.6, kicker: 'Week 36',    title: 'Almost Here',     credit: 'A simulation of your beginning · jackdestmanalive.com' },
  { start: 48.5, end: 55.8, kicker: 'Week 40',    title: 'First Breath',    credit: 'Into the light.' }
];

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
  let birthTriggered = false;
  let eyesOpenedNotified = false;
  const worldHeartPos = new THREE.Vector3();

  function start() {
    // Lazily build seamless SDF Marching-Tetrahedra sculptures once when Act V begins!
    embryo.ensureBuilt();
    fetus.ensureBuilt();

    active = true;
    elapsed = 0;
    birthTriggered = false;
    eyesOpenedNotified = false;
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
    root.visible = false;
  }

  function update(dt, time, camera, callbacks) {
    if (!active) return null;
    elapsed += dt;
    const t = elapsed;

    let whiteFlash = 0.0;
    let eyelidOpen = 1.0;
    let blurAmount = 0.0;
    let warmth = 0.0;
    let birthSkyGlow = 0.0;

    // Gentle fade-in from the Zinc Spark white-gold flash (0 -> 1.5s)
    if (t < 1.5) {
      whiteFlash = 1.0 - THREE.MathUtils.smoothstep(t, 0.0, 1.45);
    }

    // Embryonic / Fetal heartbeat pulse curve (lub-dub!)
    const bpm = t < 32 ? 136 : (t < 48 ? 124 : 92);
    const beatCycle = (t * (bpm / 60)) % 1.0;
    const lub = Math.exp(-Math.pow((beatCycle - 0.14) * 14.0, 2.0));
    const dub = Math.exp(-Math.pow((beatCycle - 0.34) * 16.0, 2.0)) * 0.65;
    const heartPulse = Math.min(1.0, lub + dub);

    // Stage 1 & 2: Cellular Fusion & Mitosis (0s - 21s)
    cellular.update(t, time);

    // Stage 3: Seamless SDF-Sculpted Embryo & First Heartbeat (18.5s - 34.5s)
    if (t >= 18.2 && t <= 35.0) {
      embryo.group.visible = true;
      const emIn = THREE.MathUtils.smoothstep(t, 18.4, 21.2);
      const emOut = 1.0 - THREE.MathUtils.smoothstep(t, 31.6, 34.5);
      const emAlpha = emIn * emOut;

      embryoSkinMat.uniforms.uTime.value = time;
      embryoSkinMat.uniforms.uOpacity.value = emAlpha;
      embryoSkinMat.uniforms.uMaturity.value = THREE.MathUtils.smoothstep(t, 20.0, 32.0) * 0.35;
      embryo.cord.cordMat.uniforms.uTime.value = time;
      embryo.cord.cordMat.uniforms.uOpacity.value = emAlpha;
      embryo.cord.outerMat.uniforms.uOpacity.value = 0.22 * emAlpha;

      const growth = THREE.MathUtils.lerp(0.74, 1.15, THREE.MathUtils.smoothstep(t, 18.5, 33.0));
      embryo.group.scale.setScalar(growth);
      embryo.group.position.y = Math.sin(t * 0.8) * 0.22;
      embryo.group.rotation.y = 0.45 + Math.sin(t * 0.32) * 0.35;

      // Soft warm glowing heartbeat illuminating the translucent chest from inside!
      const heartStart = THREE.MathUtils.smoothstep(t, 19.8, 22.0);
      const hGlow = (0.38 + heartPulse * 0.95) * heartStart * emAlpha;
      embryo.heartGlow.scale.setScalar(2.1 + heartPulse * 1.45);
      embryo.heartGlow.material.opacity = hGlow * 0.62;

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

      fetusSkinMat.uniforms.uTime.value = time;
      fetusSkinMat.uniforms.uOpacity.value = fAlpha;
      fetusSkinMat.uniforms.uMaturity.value = THREE.MathUtils.lerp(0.45, 1.0, THREE.MathUtils.smoothstep(t, 32.0, 44.0));
      fetus.cord.cordMat.uniforms.uTime.value = time;
      fetus.cord.cordMat.uniforms.uOpacity.value = fAlpha;
      fetus.cord.outerMat.uniforms.uOpacity.value = 0.24 * fAlpha;
      fetus.warmAura.material.opacity = 0.22 * fAlpha;

      const growth = THREE.MathUtils.lerp(0.82, 1.16, THREE.MathUtils.smoothstep(t, 31.5, 46.5));
      fetus.group.scale.setScalar(growth);
      fetus.group.position.y = Math.sin(t * 0.65) * 0.20;
      fetus.group.rotation.z = Math.sin(t * 0.4) * 0.05;
      // Gentle living breathing swell
      const breathS = 1.0 + Math.sin(t * 1.2) * 0.012;
      fetus.meshHolder.scale.set(breathS, 1.0, breathS);

      worldHeartPos.set(0.0, 0.2, 0.4);
      fetus.group.localToWorld(worldHeartPos);
      fetusSkinMat.uniforms.uHeartPos.value.copy(worldHeartPos);
      fetusSkinMat.uniforms.uHeartGlow.value = (0.16 + heartPulse * 0.34) * fAlpha;
    } else {
      fetus.group.visible = false;
    }

    // Amniotic Backdrop & Reverent Profile-Showcasing Cinema Camera (0s - 48.2s)
    if (t < 48.2) {
      backdrop.group.visible = true;
      birth.group.visible = false;
      morning.group.visible = false;
      backdrop.domeMat.uniforms.uTime.value = time;
      backdrop.domeMat.uniforms.uWarmth.value = THREE.MathUtils.smoothstep(t, 18.0, 44.0);
      backdrop.pts.rotation.y = t * 0.04;

      // Graceful three-quarter profile orbit showcasing the baby's peaceful sleeping profile, tucked hands & curled back!
      const camAngle = t < 31.5
        ? -0.25 + t * 0.06
        : 0.95 + Math.sin((t - 31.5) * 0.14) * 0.72; // Sweeps tenderly across the sleeping 3/4 profile!
      const camDist = t < 19.0
        ? THREE.MathUtils.lerp(11.4, 10.0, THREE.MathUtils.smoothstep(t, 0, 18))
        : THREE.MathUtils.lerp(10.0, 10.8, THREE.MathUtils.smoothstep(t, 20, 44));
      const camY = 0.65 + Math.sin(t * 0.22) * 0.95;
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
      birth.tunnelMat.uniforms.uTime.value = time;
      birth.tunnelMat.uniforms.uProgress.value = bp;

      // Stream motes forward past the camera for vivid sense of motion!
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
      whiteFlash = THREE.MathUtils.smoothstep(bp, 0.78, 0.99);
      birthSkyGlow = THREE.MathUtils.smoothstep(bp, 0.65, 1.0);

      if (!birthTriggered && bp > 0.78) {
        birthTriggered = true;
        callbacks.onBirthMoment?.();
      }
    } else {
      // Stage 6: MOMENT ZERO — OPENING YOUR EYES FOR THE FIRST TIME!
      backdrop.group.visible = false;
      birth.group.visible = false;
      morning.group.visible = true;
      morning.update(time);

      const mt = t - 57.0;
      camera.position.set(Math.sin(time * 0.28) * 0.14, Math.cos(time * 0.22) * 0.1, 0);
      camera.lookAt(Math.sin(time * 0.16) * 0.35, 0.45 + Math.cos(time * 0.2) * 0.12, -14);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 54, Math.min(1, dt * 2.5));
      camera.updateProjectionMatrix();

      whiteFlash = 1.0 - THREE.MathUtils.smoothstep(mt, 0.0, 1.35);
      warmth = THREE.MathUtils.lerp(0.45, 0.14, THREE.MathUtils.smoothstep(mt, 2.0, 14.0));
      birthSkyGlow = 1.0;

      // Authentic Newborn Blinking & Slow Opening!
      if (mt < 1.6) {
        eyelidOpen = 0.0;
      } else if (mt < 3.4) {
        eyelidOpen = THREE.MathUtils.smoothstep(mt, 1.6, 3.4) * 0.38;
      } else if (mt < 4.3) {
        eyelidOpen = THREE.MathUtils.lerp(0.38, 0.07, THREE.MathUtils.smoothstep(mt, 3.4, 4.3));
      } else if (mt < 7.0) {
        eyelidOpen = THREE.MathUtils.lerp(0.07, 0.80, THREE.MathUtils.smoothstep(mt, 4.3, 7.0));
      } else if (mt < 7.8) {
        eyelidOpen = THREE.MathUtils.lerp(0.80, 0.24, THREE.MathUtils.smoothstep(mt, 7.0, 7.8));
      } else {
        eyelidOpen = THREE.MathUtils.lerp(0.24, 1.0, THREE.MathUtils.smoothstep(mt, 7.8, 10.8));
      }

      // Authentic newborn optical bokeh gently pulling into warm golden clarity!
      blurAmount = THREE.MathUtils.lerp(0.88, 0.02, THREE.MathUtils.smoothstep(mt, 4.0, 13.8));

      if (!eyesOpenedNotified && mt >= 13.2) {
        eyesOpenedNotified = true;
        callbacks.onWelcomeToWorld?.();
      }
    }

    let activeChapter = null;
    for (const ch of TIMELAPSE_CHAPTERS) {
      if (t >= ch.start && t <= ch.end) {
        const fadeIn = THREE.MathUtils.smoothstep(t, ch.start, ch.start + 1.1);
        const fadeOut = 1.0 - THREE.MathUtils.smoothstep(t, ch.end - 1.1, ch.end);
        activeChapter = { ...ch, opacity: fadeIn * fadeOut };
        break;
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
      activeChapter
    };
  }

  return {
    root,
    start,
    stop,
    getElapsed: () => elapsed,
    isActive: () => active,
    seekTo(sec) {
      if (!active) start();
      elapsed = Math.max(0, sec);
      if (elapsed >= 55) birthTriggered = true;
    },
    update
  };
}
