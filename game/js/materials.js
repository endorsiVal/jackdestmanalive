import * as THREE from '../vendor/three.module.min.js';

/**
 * Inject a silky Nintendo/Pixar sunlit velvet Fresnel rim-glow onto any MeshStandardMaterial.
 * Gives characters, Titan's fur, bubbly trees, and marble monuments warm sculptural life!
 */
export function applyVelvetRim(mat, rimHex = '#fff1cc', strength = 0.28, power = 2.6) {
  const rimCol = new THREE.Color(rimHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uVelvetRimColor = { value: rimCol };
    shader.uniforms.uVelvetRimStrength = { value: strength };
    shader.uniforms.uVelvetRimPower = { value: power };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uVelvetRimColor;
        uniform float uVelvetRimStrength;
        uniform float uVelvetRimPower;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 vRimN = normalize(normal);
        vec3 vRimV = normalize(vViewPosition);
        float vRimF = pow(1.0 - clamp(dot(vRimN, vRimV), 0.0, 1.0), uVelvetRimPower);
        gl_FragColor.rgb += uVelvetRimColor * vRimF * uVelvetRimStrength;
        #include <dithering_fragment>`
      );
  };
  return mat;
}

/**
 * Load all V5 1024px high-resolution impasto textures & construct silky bubbly PBR materials.
 */
export async function createMaterialLibrary(renderer) {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const loadTex = (path, { repeat = [1, 1], srgb = true, wrap = THREE.RepeatWrapping } = {}) =>
    new Promise((resolve) => {
      loader.load(
        `${path}?v=5`,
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
    meadowVelvetTex,
    roofShinglesTex,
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
    loadTex('./textures/meadow-velvet.webp', { repeat: [4, 4] }),
    loadTex('./textures/roof-shingles.webp', { repeat: [3, 2] }),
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

  const grassTex = meadowVelvetTex ? meadowVelvetTex.clone() : null;
  if (grassTex) { grassTex.needsUpdate = true; grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; }
  const roadTex = marbleTex ? marbleTex.clone() : null;
  if (roadTex) { roadTex.needsUpdate = true; roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping; }
  const plazaTex = mosaicTex ? mosaicTex.clone() : null;
  if (plazaTex) { plazaTex.needsUpdate = true; plazaTex.wrapS = plazaTex.wrapT = THREE.RepeatWrapping; }
  const rockTex = limestoneTex ? limestoneTex.clone() : null;
  if (rockTex) { rockTex.needsUpdate = true; rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping; }

  const sharedUniforms = {
    uTime: { value: 0 },
    uRimColor: { value: new THREE.Color('#74ccff') },
    uRimGold: { value: new THREE.Color('#ffe094') },
    uRimStrength: { value: 0.78 }
  };

  // --- High-Resolution Velvety Super Mario Galaxy × Impasto Planet Terrain Shader ---
  const planetTerrain = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.02,
    normalMap: impastoNormalTex || undefined,
    normalScale: new THREE.Vector2(0.38, 0.38)
  });

  planetTerrain.onBeforeCompile = (shader) => {
    shader.uniforms.uGrassTex = { value: grassTex };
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
        uniform sampler2D uGrassTex;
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

        // 1. Lush, velvety 1024px Super Mario Galaxy clover-dappled emerald meadow!
        vec3 grassTexCol = triplanarSample(uGrassTex, nDir, 2.35);
        float hillDapple = smoothstep(-0.55, 0.72, sin(nDir.x * 5.8 + nDir.z * 4.8) * cos(nDir.y * 5.4));
        vec3 meadow = grassTexCol * mix(vec3(0.84, 0.92, 0.82), vec3(1.14, 1.12, 0.92), hillDapple);

        // Rich soft lush earth undertone directly beneath circular Mario-Galaxy floral gardens
        meadow = mix(meadow, meadow * vec3(0.88, 1.04, 0.80), vMasks.w * 0.45);

        // 2. Pale sunlit Texas karst limestone soil around Climbing Gym
        vec3 cragCol = triplanarSample(uRockTex, nDir, 4.0) * vec3(1.06, 1.03, 0.96);
        vec3 baseTerrain = mix(meadow, cragCol, vMasks.z * 0.78);

        // 3. Sunlit Roman ivory-travertine cobbled pathways connecting monuments
        vec3 roadTexCol = triplanarSample(uRoadTex, nDir, 5.2);
        float cobbleGrid = abs(sin(nDir.x * 84.0 + nDir.z * 68.0)) * abs(cos(nDir.y * 78.0 - nDir.z * 62.0));
        vec3 roadCol = mix(roadTexCol, vec3(0.97, 0.93, 0.83), 0.28) * mix(0.90, 1.08, smoothstep(0.05, 0.32, cobbleGrid));
        float roadEdge = smoothstep(0.14, 0.40, vMasks.y) * (1.0 - smoothstep(0.58, 0.86, vMasks.y));
        baseTerrain = mix(baseTerrain, roadCol * 0.86, roadEdge * 0.44);
        baseTerrain = mix(baseTerrain, roadCol, smoothstep(0.34, 0.72, vMasks.y));

        // 4. Classical Travertine & Verde-Antique Mosaic Plazas with gilded brass perimeter ring
        vec3 plazaTexCol = triplanarSample(uPlazaTex, nDir, 5.4);
        float plazaMask = vMasks.x;
        float goldRing = smoothstep(0.54, 0.66, plazaMask) * (1.0 - smoothstep(0.68, 0.78, plazaMask));
        baseTerrain = mix(baseTerrain, plazaTexCol, smoothstep(0.46, 0.70, plazaMask));
        baseTerrain = mix(baseTerrain, vec3(0.90, 0.74, 0.38), goldRing * 0.88);

        diffuseColor.rgb *= baseTerrain;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDirW = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(normalize(vWorldNorm), viewDirW), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.5);
        float sunSide = smoothstep(-0.35, 0.85, dot(normalize(vWorldNorm), normalize(vec3(-0.72, 0.62, 0.32))));
        vec3 rimHue = mix(uRimColor, uRimGold, sunSide * 0.56);
        gl_FragColor.rgb += rimHue * fresnel * uRimStrength * 0.44;
        #include <dithering_fragment>`
      );
  };

  // --- Bubbly Velvet-Rim Classical Architectural & Character Materials ---
  const marble = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.32, 0.32),
    color: new THREE.Color('#fffbf2'),
    roughness: 0.52,
    metalness: 0.03
  }), '#fff5dc', 0.24, 2.6);

  const marbleBright = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: new THREE.Color('#fffef9'),
    roughness: 0.44,
    metalness: 0.03
  }), '#fff8e8', 0.26, 2.5);

  const marbleFluted = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: marbleFlutedTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: new THREE.Color('#fffaf0'),
    roughness: 0.50,
    metalness: 0.04
  }), '#fff2d0', 0.24, 2.6);

  const marbleDark = new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.34, 0.34),
    color: new THREE.Color('#e8dcc6'),
    roughness: 0.64,
    metalness: 0.03
  });

  const mosaic = new THREE.MeshStandardMaterial({
    map: mosaicTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.20, 0.20),
    color: new THREE.Color('#fffdf7'),
    roughness: 0.36,
    metalness: 0.06
  });

  const crimsonDrapery = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: crimsonTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.48, 0.48),
    color: new THREE.Color('#ea4e34'),
    roughness: 0.66,
    metalness: 0.05,
    side: THREE.DoubleSide
  }), '#ffaa7e', 0.30, 2.4);

  const goldLeaf = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f4cf78'),
    roughness: 0.24,
    metalness: 0.74,
    emissive: new THREE.Color('#784d12'),
    emissiveIntensity: 0.18
  });

  const antiqueBronze = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a67e46'),
    roughness: 0.34,
    metalness: 0.64
  });

  const terracotta = applyVelvetRim(new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.34, 0.34),
    color: new THREE.Color('#d4663f'),
    roughness: 0.70,
    metalness: 0.03
  }), '#ffbe92', 0.24, 2.6);

  const terracottaShingles = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: roofShinglesTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.40, 0.40),
    color: new THREE.Color('#fff6ee'),
    roughness: 0.64,
    metalness: 0.04
  }), '#ffd09c', 0.28, 2.4);

  const limestone = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: limestoneTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.62, 0.62),
    color: new THREE.Color('#f7f1e5'),
    roughness: 0.84,
    metalness: 0.02
  }), '#fff3d6', 0.22, 2.6);

  const deepSlate = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#254461'),
    roughness: 0.40,
    metalness: 0.20
  });

  const observatoryGlass = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#86d4ff'),
    roughness: 0.12,
    metalness: 0.32,
    transparent: true,
    opacity: 0.76,
    emissive: new THREE.Color('#3084cc'),
    emissiveIntensity: 0.38
  }), '#d8f4ff', 0.55, 2.0);

  const windowGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff0c8'),
    emissive: new THREE.Color('#ffc96b'),
    emissiveIntensity: 0.58,
    roughness: 0.20,
    metalness: 0.08
  });

  const oliveFoliage = applyVelvetRim(new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.36, 0.36),
    color: new THREE.Color('#5a9834'),
    roughness: 0.76,
    metalness: 0.02
  }), '#d8f67c', 0.34, 2.2);

  const oliveHighlight = applyVelvetRim(new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.32, 0.32),
    color: new THREE.Color('#82bf42'),
    roughness: 0.72,
    metalness: 0.02
  }), '#f0ff9a', 0.36, 2.2);

  const cypressFoliage = applyVelvetRim(new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: new THREE.Color('#2c7432'),
    roughness: 0.78,
    metalness: 0.02
  }), '#a8eb70', 0.32, 2.3);

  const woodBark = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#805938'),
    roughness: 0.88,
    metalness: 0.0
  });

  const aaryaJacket = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: aaryaJacketTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: new THREE.Color('#f8f1e6'),
    roughness: 0.82,
    metalness: 0.02
  }), '#fff0d0', 0.32, 2.3);

  const aaryaYoke = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: aaryaYokeTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: new THREE.Color('#4a4542'),
    roughness: 0.82,
    metalness: 0.04
  }), '#d8cab8', 0.28, 2.4);

  const aaryaPants = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: aaryaPantsTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.34, 0.34),
    color: new THREE.Color('#5a74a0'),
    roughness: 0.76,
    metalness: 0.04
  }), '#a8c8f4', 0.26, 2.5);

  const aaryaPortraitFrame = new THREE.MeshStandardMaterial({
    map: aaryaPortraitTex,
    roughness: 0.40,
    metalness: 0.04
  });

  const titanPortraitFrame = new THREE.MeshStandardMaterial({
    map: titanPortraitTex,
    roughness: 0.40,
    metalness: 0.04
  });

  const capitolTapestry = new THREE.MeshStandardMaterial({
    map: capitolFrescoTex,
    roughness: 0.46,
    metalness: 0.04
  });

  const painterlyCloud = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fffdf6'),
    emissive: new THREE.Color('#fff0cc'),
    emissiveIntensity: 0.34,
    roughness: 0.92,
    metalness: 0.0
  }), '#ffffff', 0.32, 2.0);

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
    terracottaShingles,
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
