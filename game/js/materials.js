import * as THREE from '../vendor/three.module.min.js';

/**
 * Load all V3 authentic impasto wallpaper textures & construct cohesive PBR + painterly materials.
 * Zero transmission double-pass stalls — silky 60 FPS across desktop, software WebGL, and mobile.
 */
export async function createMaterialLibrary(renderer) {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const loadTex = (path, { repeat = [1, 1], srgb = true, wrap = THREE.RepeatWrapping } = {}) =>
    new Promise((resolve) => {
      loader.load(
        `${path}?v=3`,
        (tex) => {
          tex.wrapS = wrap;
          tex.wrapT = wrap;
          tex.repeat.set(repeat[0], repeat[1]);
          tex.anisotropy = maxAniso;
          tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });

  const [
    skyTex,
    marbleTex,
    marbleFlutedTex,
    marbleNormalTex,
    impastoNormalTex,
    mosaicTex,
    crimsonTex,
    limestoneTex,
    aaryaJacketTex,
    aaryaYokeTex,
    aaryaPantsTex,
    aaryaPortraitTex,
    titanPortraitTex,
    capitolFrescoTex
  ] = await Promise.all([
    loadTex('./textures/sky-fresco.webp', { wrap: THREE.ClampToEdgeWrapping }),
    loadTex('./textures/marble-travertine.webp', { repeat: [2, 2] }),
    loadTex('./textures/marble-fluted.webp', { repeat: [2, 1] }),
    loadTex('./textures/marble-normal.webp', { repeat: [2, 2], srgb: false }),
    loadTex('./textures/impasto-normal.webp', { repeat: [6, 6], srgb: false }),
    loadTex('./textures/mosaic-floor.webp', { repeat: [3, 3] }),
    loadTex('./textures/crimson-drapery.webp', { repeat: [2, 2] }),
    loadTex('./textures/limestone-crag.webp', { repeat: [2, 2] }),
    loadTex('./textures/aarya-jacket.webp', { repeat: [2, 2] }),
    loadTex('./textures/aarya-yoke.webp', { repeat: [2, 1] }),
    loadTex('./textures/aarya-pants.webp', { repeat: [2, 2] }),
    loadTex('./textures/aarya-portrait.webp', { wrap: THREE.ClampToEdgeWrapping }),
    loadTex('./textures/titan-portrait.webp', { wrap: THREE.ClampToEdgeWrapping }),
    loadTex('./textures/capitol-fresco.webp', { wrap: THREE.ClampToEdgeWrapping })
  ]);

  if (skyTex) {
    skyTex.wrapS = THREE.RepeatWrapping;
    skyTex.wrapT = THREE.ClampToEdgeWrapping;
  }

  const roadTex = marbleTex ? marbleTex.clone() : null;
  if (roadTex) { roadTex.needsUpdate = true; roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping; }
  const plazaTex = mosaicTex ? mosaicTex.clone() : null;
  if (plazaTex) { plazaTex.needsUpdate = true; plazaTex.wrapS = plazaTex.wrapT = THREE.RepeatWrapping; }
  const rockTex = limestoneTex ? limestoneTex.clone() : null;
  if (rockTex) { rockTex.needsUpdate = true; rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping; }

  const sharedUniforms = {
    uTime: { value: 0 },
    uRimColor: { value: new THREE.Color('#7ec8ff') },
    uRimGold: { value: new THREE.Color('#ffd98a') },
    uRimStrength: { value: 0.72 }
  };

  // --- Custom Painterly Super Mario Galaxy × Impasto Fresco Planet Terrain Material ---
  const planetTerrain = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    normalMap: impastoNormalTex || undefined,
    normalScale: new THREE.Vector2(0.42, 0.42)
  });

  planetTerrain.onBeforeCompile = (shader) => {
    shader.uniforms.uRoadTex = { value: roadTex };
    shader.uniforms.uPlazaTex = { value: plazaTex };
    shader.uniforms.uRockTex = { value: rockTex };
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uRimColor = sharedUniforms.uRimColor;
    shader.uniforms.uRimGold = sharedUniforms.uRimGold;
    shader.uniforms.uRimStrength = sharedUniforms.uRimStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aMasks;
        attribute vec3 aLocalDir;
        varying vec4 vMasks;
        varying vec3 vLocalDir;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vMasks = aMasks;
        vLocalDir = aLocalDir;
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vWorldPos = wp.xyz;
        vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uRoadTex;
        uniform sampler2D uPlazaTex;
        uniform sampler2D uRockTex;
        uniform float uTime;
        uniform vec3 uRimColor;
        uniform vec3 uRimGold;
        uniform float uRimStrength;
        varying vec4 vMasks;
        varying vec3 vLocalDir;
        varying vec3 vWorldPos;
        varying vec3 vWorldNorm;

        vec3 triplanarSample(sampler2D tex, vec3 p, float scale) {
          vec3 w = abs(p);
          w = pow(w, vec3(4.0));
          w /= (w.x + w.y + w.z + 1e-5);
          vec3 tx = texture2D(tex, p.yz * scale).rgb;
          vec3 ty = texture2D(tex, p.xz * scale).rgb;
          vec3 tz = texture2D(tex, p.xy * scale).rgb;
          return tx * w.x + ty * w.y + tz * w.z;
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 nDir = normalize(vLocalDir);

        // 1. Lush luminous Super-Mario-Galaxy meets Tuscan-fresco velvet meadow grass!
        float brush1 = sin(nDir.x * 24.0 + nDir.y * 17.0) * cos(nDir.z * 21.0 - nDir.x * 13.0);
        float brush2 = sin(nDir.y * 42.0 - nDir.z * 34.0 + brush1 * 1.2);
        float hillDapple = smoothstep(-0.55, 0.72, sin(nDir.x * 6.0 + nDir.z * 5.0) * cos(nDir.y * 5.8));

        vec3 grassDeep   = vec3(0.18, 0.45, 0.14);
        vec3 grassMid    = vec3(0.32, 0.62, 0.19);
        vec3 grassBright = vec3(0.54, 0.74, 0.23);
        vec3 grassWarm   = vec3(0.70, 0.74, 0.28);

        vec3 meadow = mix(grassDeep, grassMid, smoothstep(-0.75, 0.45, brush1));
        meadow = mix(meadow, grassBright, hillDapple * 0.68 + brush2 * 0.12);
        meadow = mix(meadow, grassWarm, smoothstep(0.55, 0.95, hillDapple) * 0.30);

        // Soft painterly wildflower meadow blush (Mario Galaxy yellow/lavender meadow patches)
        float flowerPatch = vMasks.w;
        float fleck = smoothstep(0.38, 0.82, sin(nDir.x * 92.0 + nDir.z * 76.0) * cos(nDir.y * 86.0 - nDir.x * 62.0));
        vec3 flowerTint = mix(vec3(0.96, 0.84, 0.30), vec3(0.78, 0.56, 0.88), step(0.0, sin(nDir.x * 16.0 - nDir.z * 19.0)));
        meadow = mix(meadow, flowerTint, flowerPatch * fleck * 0.44);

        // 2. Pale sunlit Texas karst limestone earth around Climbing Gym
        vec3 cragCol = triplanarSample(uRockTex, nDir, 4.0) * vec3(1.06, 1.03, 0.96);
        vec3 baseTerrain = mix(meadow, cragCol, vMasks.z * 0.82);

        // 3. Bright sunlit Roman ivory-travertine cobbled pathways connecting monuments
        vec3 roadTexCol = triplanarSample(uRoadTex, nDir, 5.2);
        float cobbleGrid = abs(sin(nDir.x * 84.0 + nDir.z * 68.0)) * abs(cos(nDir.y * 78.0 - nDir.z * 62.0));
        vec3 roadCol = mix(roadTexCol, vec3(0.96, 0.91, 0.80), 0.24) * mix(0.88, 1.08, smoothstep(0.05, 0.32, cobbleGrid));
        float roadEdge = smoothstep(0.14, 0.40, vMasks.y) * (1.0 - smoothstep(0.58, 0.86, vMasks.y));
        baseTerrain = mix(baseTerrain, roadCol * 0.86, roadEdge * 0.48);
        baseTerrain = mix(baseTerrain, roadCol, smoothstep(0.34, 0.72, vMasks.y));

        // 4. Classical Travertine & Verde-Antique Mosaic Plazas with gilded brass perimeter ring
        vec3 plazaTexCol = triplanarSample(uPlazaTex, nDir, 5.6);
        float plazaMask = vMasks.x;
        float goldRing = smoothstep(0.54, 0.66, plazaMask) * (1.0 - smoothstep(0.68, 0.78, plazaMask));
        baseTerrain = mix(baseTerrain, plazaTexCol, smoothstep(0.46, 0.70, plazaMask));
        baseTerrain = mix(baseTerrain, vec3(0.88, 0.72, 0.36), goldRing * 0.86);

        diffuseColor.rgb *= baseTerrain;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDirW = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(normalize(vWorldNorm), viewDirW), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.8);
        float sunSide = smoothstep(-0.35, 0.85, dot(normalize(vWorldNorm), normalize(vec3(-0.72, 0.62, 0.32))));
        vec3 rimHue = mix(uRimColor, uRimGold, sunSide * 0.56);
        gl_FragColor.rgb += rimHue * fresnel * uRimStrength * 0.38;
        #include <dithering_fragment>`
      );
  };

  // --- Luminous Sunlit Greco-Roman Architectural & Character Materials ---
  const marble = new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.36, 0.36),
    color: new THREE.Color('#fffaf0'),
    roughness: 0.58,
    metalness: 0.03
  });

  const marbleBright = new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.28, 0.28),
    color: new THREE.Color('#fffdf8'),
    roughness: 0.48,
    metalness: 0.03
  });

  const marbleFluted = new THREE.MeshStandardMaterial({
    map: marbleFlutedTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.52, 0.52),
    color: new THREE.Color('#fff9ed'),
    roughness: 0.54,
    metalness: 0.04
  });

  const marbleDark = new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: new THREE.Color('#e6d9c2'),
    roughness: 0.68,
    metalness: 0.03
  });

  const mosaic = new THREE.MeshStandardMaterial({
    map: mosaicTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.22, 0.22),
    color: new THREE.Color('#fffcf5'),
    roughness: 0.40,
    metalness: 0.06
  });

  const crimsonDrapery = new THREE.MeshStandardMaterial({
    map: crimsonTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.52, 0.52),
    color: new THREE.Color('#e24b30'),
    roughness: 0.72,
    metalness: 0.05,
    side: THREE.DoubleSide
  });

  const goldLeaf = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#edc874'),
    roughness: 0.26,
    metalness: 0.76,
    emissive: new THREE.Color('#6a4510'),
    emissiveIntensity: 0.16
  });

  const antiqueBronze = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9e7844'),
    roughness: 0.36,
    metalness: 0.66
  });

  const terracotta = new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.40, 0.40),
    color: new THREE.Color('#cc623d'),
    roughness: 0.74,
    metalness: 0.03
  });

  const limestone = new THREE.MeshStandardMaterial({
    map: limestoneTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: new THREE.Color('#f4ede0'),
    roughness: 0.88,
    metalness: 0.02
  });

  const deepSlate = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#233f59'),
    roughness: 0.44,
    metalness: 0.20
  });

  // Fast single-pass luminous azure observatory dome glass (NO transmission double-render stall!)
  const observatoryGlass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7ec8f6'),
    roughness: 0.14,
    metalness: 0.36,
    transparent: true,
    opacity: 0.74,
    emissive: new THREE.Color('#2e76b8'),
    emissiveIntensity: 0.34
  });

  const windowGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffebc0'),
    emissive: new THREE.Color('#ffc466'),
    emissiveIntensity: 0.52,
    roughness: 0.22,
    metalness: 0.10
  });

  const oliveFoliage = new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.40, 0.40),
    color: new THREE.Color('#6a8f42'),
    roughness: 0.82,
    metalness: 0.02
  });

  const oliveHighlight = new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.36, 0.36),
    color: new THREE.Color('#86a94e'),
    roughness: 0.80,
    metalness: 0.02
  });

  const cypressFoliage = new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: new THREE.Color('#2f6435'),
    roughness: 0.84,
    metalness: 0.02
  });

  const woodBark = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7a5738'),
    roughness: 0.90,
    metalness: 0.0
  });

  // Aarya's real wallpaper outfit swatches (brightened cleanly so two-tone contrast pops!)
  const aaryaJacket = new THREE.MeshStandardMaterial({
    map: aaryaJacketTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.42, 0.42),
    color: new THREE.Color('#f4ede2'),
    roughness: 0.86,
    metalness: 0.02
  });

  const aaryaYoke = new THREE.MeshStandardMaterial({
    map: aaryaYokeTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.42, 0.42),
    color: new THREE.Color('#47433f'),
    roughness: 0.86,
    metalness: 0.04
  });

  const aaryaPants = new THREE.MeshStandardMaterial({
    map: aaryaPantsTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.36, 0.36),
    color: new THREE.Color('#5a7098'),
    roughness: 0.78,
    metalness: 0.04
  });

  const aaryaPortraitFrame = new THREE.MeshStandardMaterial({
    map: aaryaPortraitTex,
    roughness: 0.42,
    metalness: 0.04
  });

  const titanPortraitFrame = new THREE.MeshStandardMaterial({
    map: titanPortraitTex,
    roughness: 0.42,
    metalness: 0.04
  });

  const capitolTapestry = new THREE.MeshStandardMaterial({
    map: capitolFrescoTex,
    roughness: 0.48,
    metalness: 0.04
  });

  const painterlyCloud = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff8eb'),
    emissive: new THREE.Color('#f8dca6'),
    emissiveIntensity: 0.22,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88
  });

  return {
    textures: {
      skyTex,
      marbleTex,
      impastoNormalTex,
      aaryaPortraitTex,
      titanPortraitTex,
      capitolFrescoTex
    },
    sharedUniforms,
    planetTerrain,
    marble,
    marbleBright,
    marbleFluted,
    marbleDark,
    mosaic,
    crimsonDrapery,
    goldLeaf,
    antiqueBronze,
    terracotta,
    limestone,
    deepSlate,
    observatoryGlass,
    windowGlow,
    oliveFoliage,
    oliveHighlight,
    cypressFoliage,
    woodBark,
    aaryaJacket,
    aaryaYoke,
    aaryaPants,
    aaryaPortraitFrame,
    titanPortraitFrame,
    capitolTapestry,
    painterlyCloud
  };
}
