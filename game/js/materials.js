import * as THREE from '../vendor/three.module.min.js';

/**
 * Inject a silky Nintendo/Pixar sunlit velvet Fresnel rim-glow onto any MeshStandardMaterial.
 * Gives characters, Titan's fur, and marble monuments warm sculptural life!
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
 * Inject Kena-style backlit Subsurface Scattering (SSS) translucency onto foliage materials!
 * Sunlight transmits warmly through leafy crowns, ferns, and shrubs so greenery vibrates with life.
 */
export function applyFoliageSSS(mat, sssHex = '#c8f856', rimHex = '#f4ff9c', sssStrength = 0.36) {
  const sssCol = new THREE.Color(sssHex);
  const rimCol = new THREE.Color(rimHex);
  const sunDir = new THREE.Vector3(-0.62, 0.72, 0.34).normalize();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSssCol = { value: sssCol };
    shader.uniforms.uRimCol = { value: rimCol };
    shader.uniforms.uSunDirW = { value: sunDir };
    shader.uniforms.uSssStr = { value: sssStrength };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vFoliageWorldPos;
        varying vec3 vFoliageWorldNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 fWp = modelMatrix * vec4(transformed, 1.0);
        vFoliageWorldPos = fWp.xyz;
        vFoliageWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSssCol;
        uniform vec3 uRimCol;
        uniform vec3 uSunDirW;
        uniform float uSssStr;
        varying vec3 vFoliageWorldPos;
        varying vec3 vFoliageWorldNorm;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 fN = normalize(vFoliageWorldNorm);
        vec3 fV = normalize(cameraPosition - vFoliageWorldPos);
        float backLight = pow(clamp(dot(fV, -uSunDirW + fN * 0.42), 0.0, 1.0), 2.6);
        float topSun = smoothstep(-0.2, 0.9, dot(fN, uSunDirW));
        float rimF = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.3);
        gl_FragColor.rgb += uSssCol * (backLight * 0.85 + topSun * 0.22) * uSssStr;
        gl_FragColor.rgb += uRimCol * rimF * (0.24 + topSun * 0.16);
        #include <dithering_fragment>`
      );
  };
  return mat;
}

/**
 * Single-pass Chromatic Specular Light Refraction shader (prismatic cyan-ivory-gold Fresnel
 * caustics + twin sun glints) for observatory glass, crystal gems, and lenses — zero double-pass stall!
 */
export function applyRefractiveGlass(mat, tintStrength = 0.58) {
  const sunDir = new THREE.Vector3(-0.62, 0.72, 0.34).normalize();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRefrSun = { value: sunDir };
    shader.uniforms.uRefrStr = { value: tintStrength };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRefrWPos;
        varying vec3 vRefrWNorm;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 rWp = modelMatrix * vec4(transformed, 1.0);
        vRefrWPos = rWp.xyz;
        vRefrWNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRefrSun;
        uniform float uRefrStr;
        varying vec3 vRefrWPos;
        varying vec3 vRefrWNorm;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 rN = normalize(vRefrWNorm);
        vec3 rV = normalize(cameraPosition - vRefrWPos);
        float ndv = clamp(dot(rN, rV), 0.0, 1.0);
        // Chromatic Fresnel dispersion: cyan-blue -> pearl -> warm gold along grazing rim!
        float fR = pow(1.0 - ndv, 2.2);
        float fG = pow(1.0 - ndv, 2.7);
        float fB = pow(1.0 - ndv, 3.3);
        vec3 prism = vec3(fR * 1.05, fG * 0.96, fB * 1.18) * vec3(1.0, 0.94, 0.98);
        vec3 halfV = normalize(uRefrSun + rV);
        float glint = pow(clamp(dot(rN, halfV), 0.0, 1.0), 48.0);
        gl_FragColor.rgb += prism * uRefrStr + vec3(1.0, 0.97, 0.88) * glint * 0.85;
        #include <dithering_fragment>`
      );
  };
  return mat;
}

/**
 * Bake a lightweight GPU PMREM sunlit cerulean-gold sky & emerald bounce environment map
 * so metals, marble sheen, climbing holds, glass, and crystals reflect real light cleanly!
 */
function buildAtmosphericEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(20, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 zenith = vec3(0.14, 0.42, 0.86);
        vec3 horizon = vec3(0.98, 0.86, 0.64);
        vec3 ground = vec3(0.24, 0.56, 0.22);
        vec3 col = y >= 0.0
          ? mix(horizon, zenith, pow(y, 0.58))
          : mix(horizon * 0.85, ground, pow(-y, 0.52));
        // Radiant golden sun disc + soft atmospheric bloom
        vec3 sunDir = normalize(vec3(-0.62, 0.54, 0.36));
        float sd = clamp(dot(normalize(vDir), sunDir), 0.0, 1.0);
        col += vec3(1.8, 1.55, 1.1) * pow(sd, 18.0);
        col += vec3(0.55, 0.46, 0.30) * pow(sd, 3.0);
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const envRT = pmrem.fromScene(envScene, 0.035);
  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();
  return envRT.texture;
}

/**
 * Load all V6 1024px high-resolution botanical, impasto & stone PBR textures with 16x anisotropic
 * trilinear filtering, PMREM light reflections, foliage SSS, and chromatic glass refraction.
 */
export async function createMaterialLibrary(renderer) {
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const envMap = buildAtmosphericEnvMap(renderer);

  const loadTex = (path, { repeat = [1, 1], srgb = true, wrap = THREE.RepeatWrapping } = {}) =>
    new Promise((resolve) => {
      loader.load(
        `${path}?v=7`,
        (tex) => {
          tex.wrapS = wrap;
          tex.wrapT = wrap;
          tex.repeat.set(repeat[0], repeat[1]);
          tex.anisotropy = maxAniso;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = true;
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
    foliageCanopyTex,
    mossyBoulderTex,
    woodTimberTex,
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
    loadTex('./textures/foliage-canopy.webp', { repeat: [2, 2] }),
    loadTex('./textures/mossy-boulder.webp', { repeat: [2, 2] }),
    loadTex('./textures/wood-timber.webp', { repeat: [2, 2] }),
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

  const cloneWrap = (tex) => {
    if (!tex) return null;
    const c = tex.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.anisotropy = maxAniso;
    c.minFilter = THREE.LinearMipmapLinearFilter;
    c.needsUpdate = true;
    return c;
  };

  const grassTex = cloneWrap(meadowVelvetTex);
  const roadTex = cloneWrap(marbleTex);
  const plazaTex = cloneWrap(mosaicTex);
  const rockTex = cloneWrap(limestoneTex);

  const sharedUniforms = {
    uTime: { value: 0 },
    uRimColor: { value: new THREE.Color('#5ec4ff') },
    uRimGold: { value: new THREE.Color('#ffe296') },
    uRimStrength: { value: 0.88 }
  };

  // --- High-Resolution Anti-Aliased (fwidth) Mario Galaxy × Kena Planet Terrain Shader ---
  const planetTerrain = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.80,
    metalness: 0.02,
    envMapIntensity: 0.48,
    normalMap: impastoNormalTex || undefined,
    normalScale: new THREE.Vector2(0.42, 0.42)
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

        // 1. Vibrant 1024px Mario Galaxy × Kena clover-star velvet emerald meadow!
        vec3 grassTexCol = triplanarSample(uGrassTex, nDir, 2.55);
        float hillDapple = smoothstep(-0.55, 0.72, sin(nDir.x * 6.2 + nDir.z * 5.2) * cos(nDir.y * 5.6));
        float sunDapple = smoothstep(-0.2, 0.85, sin(nDir.x * 16.0 - nDir.z * 14.0) * cos(nDir.y * 15.0));
        vec3 meadow = grassTexCol * mix(vec3(0.84, 0.94, 0.80), vec3(1.18, 1.16, 0.88), hillDapple);
        meadow *= mix(vec3(0.95, 0.98, 0.96), vec3(1.09, 1.07, 0.94), sunDapple * 0.65);

        // Rich velvety mossy soil cushion directly under circular Mario-Galaxy floral beds
        meadow = mix(meadow, meadow * vec3(0.84, 1.06, 0.78), vMasks.w * 0.48);

        // 2. Pale sunlit Austin karst limestone soil around Climbing Gym
        vec3 cragCol = triplanarSample(uRockTex, nDir, 4.2) * vec3(1.08, 1.04, 0.96);
        vec3 baseTerrain = mix(meadow, cragCol, vMasks.z * 0.80);

        // 3. Analytical fwidth()-AA Sunlit Roman Cobblestone Pathways with warm earthy moss verge!
        vec3 roadTexCol = triplanarSample(uRoadTex, nDir, 5.4);
        float cobbleRaw = abs(sin(nDir.x * 84.0 + nDir.z * 68.0)) * abs(cos(nDir.y * 78.0 - nDir.z * 62.0));
        float cobbleFw = max(fwidth(cobbleRaw), 0.02);
        float cobbleAA = smoothstep(0.14 - cobbleFw, 0.24 + cobbleFw, cobbleRaw);
        vec3 roadCol = mix(roadTexCol, vec3(0.98, 0.93, 0.82), 0.26) * mix(0.88, 1.08, cobbleAA);
        float roadFw = max(fwidth(vMasks.y), 0.018);
        float roadMossVerge = smoothstep(0.16 - roadFw, 0.36 + roadFw, vMasks.y) * (1.0 - smoothstep(0.46 - roadFw, 0.68 + roadFw, vMasks.y));
        baseTerrain = mix(baseTerrain, vec3(0.46, 0.38, 0.26), roadMossVerge * 0.38);
        baseTerrain = mix(baseTerrain, roadCol, smoothstep(0.36 - roadFw, 0.64 + roadFw, vMasks.y));

        // 4. Classical Travertine & Verde-Antique Mosaic Plazas with razor-sharp fwidth() gilded brass ring!
        vec3 plazaTexCol = triplanarSample(uPlazaTex, nDir, 5.6);
        float plazaMask = vMasks.x;
        float plazaFw = max(fwidth(plazaMask), 0.015);
        float goldRing = smoothstep(0.54 - plazaFw, 0.62 + plazaFw, plazaMask) * (1.0 - smoothstep(0.68 - plazaFw, 0.76 + plazaFw, plazaMask));
        baseTerrain = mix(baseTerrain, plazaTexCol, smoothstep(0.48 - plazaFw, 0.68 + plazaFw, plazaMask));
        baseTerrain = mix(baseTerrain, vec3(0.96, 0.78, 0.38), goldRing * 0.92);

        diffuseColor.rgb *= baseTerrain;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDirW = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(normalize(vWorldNorm), viewDirW), 0.0, 1.0);
        // Tighter, more luminous Rayleigh atmospheric limb glow matching photo-2.jpg!
        float fresnel = pow(1.0 - ndotv, 2.35);
        float sunSide = smoothstep(-0.35, 0.88, dot(normalize(vWorldNorm), normalize(vec3(-0.68, 0.64, 0.34))));
        vec3 rimHue = mix(uRimColor, uRimGold, sunSide * 0.54);
        gl_FragColor.rgb += rimHue * fresnel * uRimStrength * 0.56;
        #include <dithering_fragment>`
      );
  };

  // --- Bubbly Velvet-Rim Classical Architectural Materials ---
  const marble = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.34, 0.34),
    color: new THREE.Color('#fffcf4'),
    roughness: 0.48,
    metalness: 0.04,
    envMapIntensity: 0.65
  }), '#fff5dc', 0.25, 2.5);

  const marbleBright = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: new THREE.Color('#fffffb'),
    roughness: 0.40,
    metalness: 0.04,
    envMapIntensity: 0.72
  }), '#fff9ea', 0.27, 2.4);

  const marbleFluted = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: marbleFlutedTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.48, 0.48),
    color: new THREE.Color('#fffaf0'),
    roughness: 0.46,
    metalness: 0.04,
    envMapIntensity: 0.68
  }), '#fff2d0', 0.25, 2.5);

  const marbleDark = new THREE.MeshStandardMaterial({
    map: marbleTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.34, 0.34),
    color: new THREE.Color('#e6d9c2'),
    roughness: 0.56,
    metalness: 0.04,
    envMapIntensity: 0.55
  });

  const mosaic = new THREE.MeshStandardMaterial({
    map: mosaicTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.22, 0.22),
    color: new THREE.Color('#ffffff'),
    roughness: 0.42,
    metalness: 0.06,
    envMapIntensity: 0.72
  });

  const crimsonDrapery = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: crimsonTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.42, 0.42),
    color: new THREE.Color('#d83420'),
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide
  }), '#ffaa78', 0.32, 2.4);

  const goldLeaf = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f6cc68'),
    emissive: new THREE.Color('#9a6212'),
    emissiveIntensity: 0.26,
    roughness: 0.20,
    metalness: 0.88,
    envMapIntensity: 1.55
  });

  const antiqueBronze = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9a6d3b'),
    roughness: 0.34,
    metalness: 0.78,
    envMapIntensity: 1.25
  });

  const terracotta = applyVelvetRim(new THREE.MeshStandardMaterial({
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: new THREE.Color('#d86c42'),
    roughness: 0.68,
    metalness: 0.04
  }), '#ffd6a8', 0.24, 2.5);

  const terracottaShingles = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: roofShinglesTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: new THREE.Color('#fff2e4'),
    roughness: 0.56,
    metalness: 0.05,
    envMapIntensity: 0.62
  }), '#ffdca8', 0.28, 2.4);

  const limestone = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: limestoneTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.58, 0.58),
    color: new THREE.Color('#fcf6ec'),
    roughness: 0.78,
    metalness: 0.02
  }), '#fff0d0', 0.22, 2.7);

  // Kena-inspired weathered blue-grey granite with velvety emerald moss pockets!
  const mossyBoulder = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: mossyBoulderTex,
    normalMap: marbleNormalTex,
    normalScale: new THREE.Vector2(0.62, 0.62),
    color: new THREE.Color('#f4f7f6'),
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.55
  }), '#b4ecc4', 0.24, 2.5);

  const deepSlate = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#203954'),
    roughness: 0.42,
    metalness: 0.36,
    envMapIntensity: 1.1
  });

  // Single-pass Chromatic Refractive Glass (Research Lab Dome & Optical Elements!)
  const observatoryGlass = applyRefractiveGlass(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#74c8f6'),
    emissive: new THREE.Color('#1c5d92'),
    emissiveIntensity: 0.36,
    roughness: 0.08,
    metalness: 0.22,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 1.85
  }), 0.64);

  // Jewel-like Chromatic Refracting Crystal (Research Lab Core, Vault Gem, Islet Finials)
  const crystalRefraction = applyRefractiveGlass(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff0b4'),
    emissive: new THREE.Color('#eba028'),
    emissiveIntensity: 0.62,
    roughness: 0.08,
    metalness: 0.48,
    envMapIntensity: 2.0
  }), 0.72);

  const windowGlow = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff2cc'),
    emissive: new THREE.Color('#ffca64'),
    emissiveIntensity: 0.64,
    roughness: 0.16,
    metalness: 0.08,
    envMapIntensity: 1.2
  });

  // --- Kena-Grade 1024px Leaf-Textured Foliage with Backlit Subsurface Scattering! ---
  const oliveFoliage = applyFoliageSSS(new THREE.MeshStandardMaterial({
    map: foliageCanopyTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: new THREE.Color('#b8f27c'),
    roughness: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.52
  }), '#c4f84e', '#ecff92', 0.36);

  const oliveHighlight = applyFoliageSSS(new THREE.MeshStandardMaterial({
    map: foliageCanopyTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: new THREE.Color('#dcff8c'),
    roughness: 0.62,
    metalness: 0.02,
    envMapIntensity: 0.56
  }), '#e4ff6c', '#fbffba', 0.40);

  const cypressFoliage = applyFoliageSSS(new THREE.MeshStandardMaterial({
    map: foliageCanopyTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.46, 0.46),
    color: new THREE.Color('#6ad868'),
    roughness: 0.70,
    metalness: 0.02,
    envMapIntensity: 0.48
  }), '#8ef058', '#d2ff8c', 0.34);

  // Signature Kena warm autumn coral-amber accent canopy (echoing photo-1.jpg!)
  const autumnFoliage = applyFoliageSSS(new THREE.MeshStandardMaterial({
    map: foliageCanopyTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.42, 0.42),
    color: new THREE.Color('#ff9d5c'),
    roughness: 0.64,
    metalness: 0.02,
    envMapIntensity: 0.56
  }), '#ffb44c', '#ffe296', 0.42);

  // Sunlit forest-floor broad-leaf fern rosettes with strong backlit glow!
  const fernFoliage = applyFoliageSSS(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4ec234'),
    emissive: new THREE.Color('#225c14'),
    emissiveIntensity: 0.30,
    roughness: 0.60,
    metalness: 0.02,
    side: THREE.DoubleSide
  }), '#d2ff56', '#f2ff9e', 0.46);

  const woodBark = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: woodTimberTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.46, 0.46),
    color: new THREE.Color('#f0dec8'),
    roughness: 0.84,
    metalness: 0.02
  }), '#ffe6bc', 0.16, 2.8);

  // --- Ultra-Crisp 1024px Character Fabrics ---
  const aaryaJacket = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: aaryaJacketTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.42, 0.42),
    color: new THREE.Color('#faf3e8'),
    roughness: 0.80,
    metalness: 0.02
  }), '#fff2d4', 0.34, 2.2);

  const aaryaYoke = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: aaryaYokeTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.40, 0.40),
    color: new THREE.Color('#4c4744'),
    roughness: 0.80,
    metalness: 0.04
  }), '#ddd0be', 0.30, 2.3);

  const aaryaPants = applyVelvetRim(new THREE.MeshStandardMaterial({
    map: aaryaPantsTex,
    normalMap: impastoNormalTex,
    normalScale: new THREE.Vector2(0.36, 0.36),
    color: new THREE.Color('#5c78a8'),
    roughness: 0.74,
    metalness: 0.04
  }), '#b0d0fa', 0.28, 2.4);

  const aaryaPortraitFrame = new THREE.MeshStandardMaterial({
    map: aaryaPortraitTex,
    roughness: 0.36,
    metalness: 0.04,
    envMapIntensity: 0.65
  });

  const titanPortraitFrame = new THREE.MeshStandardMaterial({
    map: titanPortraitTex,
    roughness: 0.36,
    metalness: 0.04,
    envMapIntensity: 0.65
  });

  const capitolTapestry = new THREE.MeshStandardMaterial({
    map: capitolFrescoTex,
    roughness: 0.44,
    metalness: 0.04,
    envMapIntensity: 0.60
  });

  const painterlyCloud = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fffdf6'),
    emissive: new THREE.Color('#fff0cc'),
    emissiveIntensity: 0.36,
    roughness: 0.92,
    metalness: 0.0
  }), '#ffffff', 0.34, 2.0);

  return {
    envMap,
    textures: {
      skyTex,
      marbleTex,
      impastoNormalTex,
      foliageCanopyTex,
      mossyBoulderTex,
      woodTimberTex,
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
    mossyBoulder,
    deepSlate,
    observatoryGlass,
    crystalRefraction,
    windowGlow,
    oliveFoliage,
    oliveHighlight,
    cypressFoliage,
    autumnFoliage,
    fernFoliage,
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
