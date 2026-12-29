import * as THREE from '../vendor/three-bundle.js';

/**
 * LIFE — Cutting-Edge Procedural Organic Texture Synthesizer & GLSL Shader Library
 *
 * Implements real-time Barré-Brisebois subsurface scattering (SSS), world-space
 * cellular organic relief, fluid caustics, player-reactive GPU cilia, GPU instanced
 * rival swarm waves, radial fibrin veils, the Zinc Spark Zona Pellucida, translucent
 * embryonic SSS with internal heartbeat glow, and the cinematic newborn eyelid-opening
 * post-processing shader.
 */

// ---------------------------------------------------------------------------
// 1. Procedural High-Resolution Offscreen Textures (zero external assets)
// ---------------------------------------------------------------------------

export function createProceduralTextures() {
  return {
    softGlow: makeSoftGlowTexture(128),
    bokehRing: makeBokehRingTexture(128),
    fenestratedMask: makeFenestratedMembraneTexture(512),
    cellSpark: makeCellSparkTexture(128)
  };
}

function makeSoftGlowTexture(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 248, 232, 0.85)');
  g.addColorStop(0.55, 'rgba(255, 210, 165, 0.28)');
  g.addColorStop(1.0, 'rgba(255, 180, 120, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBokehRingTexture(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0.0, 'rgba(255, 250, 240, 0.35)');
  g.addColorStop(0.65, 'rgba(255, 244, 224, 0.42)');
  g.addColorStop(0.84, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(0.94, 'rgba(255, 230, 195, 0.35)');
  g.addColorStop(1.0, 'rgba(255, 220, 180, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCellSparkTexture(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.16, 'rgba(255, 242, 200, 0.95)');
  g.addColorStop(0.45, 'rgba(255, 195, 110, 0.38)');
  g.addColorStop(1.0, 'rgba(255, 150, 70, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // Delicate 4-point optical diffraction flare
  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(Math.PI * 0.5);
    const lg = ctx.createLinearGradient(-half, 0, half, 0);
    lg.addColorStop(0, 'rgba(255,240,210,0)');
    lg.addColorStop(0.5, 'rgba(255,252,240,0.65)');
    lg.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(-half, -1.6, size, 3.2);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an organic perforated ("fenestrated") translucent tissue lace alpha/thickness map
 * inspired by Become's sweeping curved perforated arches.
 */
function makeFenestratedMembraneTexture(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');

  // Solid base white (opaque tissue)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Sculpted organic elliptical fenestrations (smooth stretched biological holes)
  const holes = [
    [0.24, 0.28, 0.11, 0.16, 0.3],
    [0.54, 0.22, 0.13, 0.09, -0.25],
    [0.78, 0.34, 0.09, 0.15, 0.45],
    [0.36, 0.58, 0.14, 0.10, -0.35],
    [0.68, 0.62, 0.12, 0.16, 0.2],
    [0.18, 0.72, 0.08, 0.11, -0.4],
    [0.84, 0.76, 0.09, 0.08, 0.5],
    [0.50, 0.84, 0.11, 0.07, 0.1],
    [0.48, 0.42, 0.06, 0.08, 0.6],
    [0.14, 0.48, 0.06, 0.09, -0.2]
  ];

  for (const [hx, hy, rx, ry, rot] of holes) {
    ctx.save();
    ctx.translate(hx * size, hy * size);
    ctx.rotate(rot);
    // Soft feathered rim for glowing subsurface edge transition
    const grd = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * size * 0.45, 0, 0, Math.max(rx, ry) * size * 1.15);
    grd.addColorStop(0.0, 'rgba(0,0,0,1)');
    grd.addColorStop(0.68, 'rgba(0,0,0,0.96)');
    grd.addColorStop(0.88, 'rgba(80,80,80,0.35)');
    grd.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, ry) * size * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// ---------------------------------------------------------------------------
// Shared GLSL Organic Noise & Caustics Chunk
// ---------------------------------------------------------------------------

const GLSL_NOISE_CHUNK = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3D(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
      mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
      mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise3D(p);
    p = p * 2.03 + vec3(17.1, 31.7, 11.3);
    a *= 0.5;
  }
  return v;
}

// Organic cellular Voronoi-like ridge pattern (fast 3D harmonic approximation)
float cellularCaustic(vec3 p, float t) {
  vec3 q = p * 0.24 + vec3(0.0, t * 0.18, -t * 0.14);
  float a = sin(q.x + sin(q.z * 1.3 + t * 0.4)) * cos(q.y + cos(q.x * 1.2 - t * 0.3));
  float b = sin(q.z * 1.4 - cos(q.y * 1.1 + t * 0.35)) * cos(q.x * 1.3 + sin(q.z * 0.9));
  float c = 1.0 - abs(a + b) * 0.5;
  return pow(clamp(c, 0.0, 1.0), 4.0);
}
`;

// ---------------------------------------------------------------------------
// 2. Luminous Atmospheric Sky Backdrop Dome (Open-Feeling Ethereal Horizon)
// ---------------------------------------------------------------------------

export function createSkyDomeMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color('#13222e') },
      uHorizon: { value: new THREE.Color('#e87846') },
      uGlow: { value: new THREE.Color('#ffcf78') },
      uSunDir: { value: new THREE.Vector3(0.0, 0.25, -1.0).normalize() },
      uBirthGlow: { value: 0 }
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
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform vec3 uSunDir;
      uniform float uBirthGlow;
      varying vec3 vDir;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 base = mix(uZenith * 0.65, uHorizon, smoothstep(0.15, 0.72, elev));
        base = mix(base, uZenith, smoothstep(0.70, 0.98, elev));

        // Radiant directional backlit golden portal ahead (calibrated to avoid white blowout)
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 3.0) * 0.36 + pow(sunDot, 16.0) * 0.58;

        // Soft organic atmospheric nebula currents drifting overhead
        float neb = fbm3(d * 3.4 + vec3(uTime * 0.03, -uTime * 0.02, uTime * 0.025));
        vec3 col = base * 0.72 + uGlow * halo + uHorizon * neb * 0.14;

        // Birth radiance override (warm pure sunlit morning white-gold)
        col = mix(col, vec3(0.96, 0.89, 0.80), clamp(uBirthGlow, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 3. Organic Subsurface-Scattered Cavern Tissue Material (Lumen-Inspired!)
// ---------------------------------------------------------------------------

export function createOrganicTissueMaterial(sharedUniforms, options = {}) {
  const isSculpture = !!options.isSculpture;
  return new THREE.ShaderMaterial({
    side: options.side ?? THREE.FrontSide,
    transparent: !!options.transparent,
    depthWrite: options.depthWrite ?? true,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uHeartbeat: sharedUniforms.uHeartbeat,
      uPlayerPos: sharedUniforms.uPlayerPos,
      uPlayerGlow: sharedUniforms.uPlayerGlow,
      uPulseOrigin: sharedUniforms.uPulseOrigin,
      uPulseRadius: sharedUniforms.uPulseRadius,
      uPulseStrength: sharedUniforms.uPulseStrength,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uTissueBase: sharedUniforms.uTissueBase,
      uTissueMid: sharedUniforms.uTissueMid,
      uTissueSSS: sharedUniforms.uTissueSSS,
      uKeyColor: sharedUniforms.uKeyColor,
      uRimColor: sharedUniforms.uRimColor,
      uCausticColor: sharedUniforms.uCausticColor,
      uSunDir: sharedUniforms.uSunDir,
      uTintShift: { value: options.tintShift ?? 0.0 },
      uOpacity: { value: options.opacity ?? 1.0 },
      uIsSculpture: { value: isSculpture ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeartbeat;
      uniform float uIsSculpture;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vElev;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 wn = normalize(mat3(modelMatrix) * normal);

        // Subtle living anatomical respiration & heartbeat pulsation
        float breath = sin(uTime * 0.85 + wp.z * 0.045 + wp.x * 0.05) * 0.18;
        float pulse = uHeartbeat * 0.12;
        wp.xyz += wn * (breath + pulse) * (uIsSculpture > 0.5 ? 0.45 : 0.65);

        vWorldPos = wp.xyz;
        vWorldNormal = wn;
        vElev = wn.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeartbeat;
      uniform vec3 uPlayerPos;
      uniform float uPlayerGlow;
      uniform vec3 uPulseOrigin;
      uniform float uPulseRadius;
      uniform float uPulseStrength;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uTissueBase;
      uniform vec3 uTissueMid;
      uniform vec3 uTissueSSS;
      uniform vec3 uKeyColor;
      uniform vec3 uRimColor;
      uniform vec3 uCausticColor;
      uniform vec3 uSunDir;
      uniform float uTintShift;
      uniform float uOpacity;
      uniform float uIsSculpture;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vElev;

      ${GLSL_NOISE_CHUNK}

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // World-space multi-scale organic cellular + striated micro-relief (zero UV seams!)
        float macroN = fbm3(vWorldPos * 0.068);
        float microN = noise3D(vWorldPos * 0.46 + vec3(0.0, uTime * 0.03, 0.0));
        float vein = smoothstep(0.46, 0.54, abs(fbm3(vWorldPos * 0.16) - 0.5) * 2.0);
        float striation = sin(vWorldPos.y * 0.48 + macroN * 4.6 + vWorldPos.z * 0.09) * 0.5 + 0.5;

        // Perturb normal for crisp tactile organic micro-bump detail
        vec3 bump = vec3(
          noise3D(vWorldPos * 0.38 + vec3(1.7, 0.0, 0.0)) - 0.5,
          noise3D(vWorldPos * 0.38 + vec3(0.0, 2.3, 0.0)) - 0.5,
          noise3D(vWorldPos * 0.38 + vec3(0.0, 0.0, 3.1)) - 0.5
        );
        N = normalize(N + bump * 0.28);

        // Crevice ambient occlusion keeps deep tissue rich and sculptural
        float ao = mix(0.42, 1.0, smoothstep(0.18, 0.85, macroN * 0.65 + striation * 0.35));
        vec3 albedo = mix(uTissueBase, uTissueMid, smoothstep(0.24, 0.78, macroN * 0.6 + striation * 0.4));
        albedo = mix(albedo, uTissueSSS * 0.62, clamp(uTintShift * 0.42 + (1.0 - vein) * 0.16, 0.0, 0.65));

        // Directional & wrap diffuse lighting with crisp shadow contrast
        float NdotL = dot(N, L);
        float wrapDiff = clamp((NdotL + 0.32) / 1.32, 0.0, 1.0);
        float hemiUp = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

        // Barré-Brisebois fast subsurface translucency (thin lobes glow warm coral/amber!)
        vec3 sssHalf = normalize(L + N * 0.42);
        float backScatter = pow(clamp(dot(V, -sssHalf), 0.0, 1.0), 3.0);
        float thickness = mix(0.22, 0.92, smoothstep(0.2, 0.88, macroN));
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        vec3 sss = uTissueSSS * (backScatter * 0.42 + fresnel * 0.28) * thickness * (0.85 + uHeartbeat * 0.18);

        // Soft warm backlit canopy glow overhead (smooth organic skylight translucency, zero jagged edges!)
        float ceilingGlow = smoothstep(0.48, 0.94, -N.y) * smoothstep(0.25, 0.82, macroN) * (1.0 - uIsSculpture);
        sss += uKeyColor * ceilingGlow * 0.34;

        // Wet biological clearcoat specular gleam
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 54.0) * (0.35 + microN * 0.35);

        // Delicate animated underwater caustics dancing across upward-facing ridges
        float caust = cellularCaustic(vWorldPos, uTime) * smoothstep(-0.15, 0.72, N.y) * 0.22;

        // Dynamic local bioluminescence from the player sperm (illuminates nearby walls in crisp seafoam-cyan!)
        vec3 toPlayer = uPlayerPos - vWorldPos;
        float pDist = length(toPlayer);
        vec3 pDir = toPlayer / max(pDist, 0.001);
        float pAtten = 1.0 / (1.0 + pDist * pDist * 0.014);
        float pWrap = clamp((dot(N, pDir) + 0.35) / 1.35, 0.0, 1.0);
        vec3 pH = normalize(pDir + V);
        float pSpec = pow(max(dot(N, pH), 0.0), 32.0) * 0.42;
        vec3 playerLight = (uRimColor * pWrap * 0.58 + vec3(0.58, 0.96, 0.96) * pSpec) * pAtten * (0.9 + uPlayerGlow * 0.85);

        // Expanding Chemotaxis Sonar Wave ring lighting up cavern architecture cleanly!
        float pulseDist = abs(length(vWorldPos - uPulseOrigin) - uPulseRadius);
        float pulseRing = smoothstep(4.5, 0.0, pulseDist) * uPulseStrength;
        vec3 pulseGlow = vec3(1.0, 0.78, 0.38) * pulseRing * (0.38 + fresnel * 0.55);

        // Rich velvety bounce lighting
        vec3 bounce = mix(uTissueBase * 0.35, uKeyColor * 0.22, hemiUp);

        vec3 col = albedo * (bounce + uKeyColor * wrapDiff * 0.62) * ao;
        col += sss;
        col += uKeyColor * spec * 0.38;
        col += uCausticColor * caust;
        col += playerLight;
        col += pulseGlow;

        // Deep velvety atmospheric perspective mist warming subtly toward distant sunlit portal
        float distCam = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(distCam * uFogDensity, 1.55));
        vec3 mistCol = mix(uFogColor, uKeyColor * 0.36, clamp(pow(max(dot(-V, L), 0.0), 3.0) * 0.55, 0.0, 0.55));
        col = mix(col, mistCol, clamp(fogFactor, 0.0, 0.92));

        gl_FragColor = vec4(col, uOpacity);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 4. Translucent Fenestrated Membrane Arch Material (Become Screenshot #4!)
// ---------------------------------------------------------------------------

export function createFenestratedArchMaterial(sharedUniforms, fenestratedTex) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uMask: { value: fenestratedTex },
      uPlayerPos: sharedUniforms.uPlayerPos,
      uPlayerGlow: sharedUniforms.uPlayerGlow,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uKeyColor: sharedUniforms.uKeyColor,
      uTissueSSS: sharedUniforms.uTissueSSS,
      uSunDir: sharedUniforms.uSunDir
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos += normal * sin(uTime * 1.1 + position.x * 0.25 + position.y * 0.25) * 0.18;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask;
      uniform vec3 uPlayerPos;
      uniform float uPlayerGlow;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uKeyColor;
      uniform vec3 uTissueSSS;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        float m = texture2D(uMask, vUv * vec2(1.2, 1.0)).r;
        float edgeFade = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x) *
                         smoothstep(0.0, 0.26, vUv.y) * smoothstep(1.0, 0.74, vUv.y);
        float alpha = smoothstep(0.18, 0.76, m) * edgeFade;
        if (alpha < 0.02) discard;

        vec3 N = normalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float NdotL = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
        float backLight = pow(clamp(dot(V, -L), 0.0, 1.0), 2.2);
        float holeRim = smoothstep(0.18, 0.55, m) * (1.0 - smoothstep(0.55, 0.90, m));

        // Rich backlit fleshy rose-coral & warm amber membrane (no flat putty-grey!)
        vec3 darkSide = vec3(0.24, 0.08, 0.09);
        vec3 litSide  = vec3(0.68, 0.28, 0.22);
        vec3 col = mix(darkSide, litSide, NdotL * 0.72 + fresnel * 0.28);
        col += uTissueSSS * (backLight * 0.42 + holeRim * 0.55);
        col += uKeyColor * fresnel * 0.26;

        float pDist = length(uPlayerPos - vWorldPos);
        float pAtten = 1.0 / (1.0 + pDist * pDist * 0.016);
        col += vec3(0.28, 0.82, 0.86) * pAtten * (0.45 + uPlayerGlow * 0.6);

        float distCam = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(distCam * uFogDensity, 1.5));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.92));

        gl_FragColor = vec4(col, alpha * 0.68);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 5. GPU-Animated Player-Reactive Swaying Cilia Forest (InstancedMesh)
// ---------------------------------------------------------------------------

export function createCiliaInstancedMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uPlayerPos: sharedUniforms.uPlayerPos,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uCiliaBase: sharedUniforms.uCiliaBase,
      uCiliaTip: sharedUniforms.uCiliaTip,
      uKeyColor: sharedUniforms.uKeyColor
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPlayerPos;
      attribute float aPhase;
      varying float vTip;
      varying vec3 vWorldPos;

      void main() {
        vTip = clamp(position.y, 0.0, 1.0);
        vec3 pos = position;

        vec4 rootW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);

        // Silky graceful fluid wave bending smoothly along the slender filament
        float bendFactor = vTip * vTip;
        float swayA = sin(uTime * 1.85 + aPhase + rootW.z * 0.14 + rootW.x * 0.08);
        float swayB = cos(uTime * 1.35 + aPhase * 1.3 - rootW.y * 0.12);
        pos.x += swayA * 0.62 * bendFactor;
        pos.z += swayB * 0.52 * bendFactor;

        vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);

        // Physically part cilia smoothly away from the player sperm!
        vec3 away = wp.xyz - uPlayerPos;
        float d = length(away);
        if (d < 8.5 && d > 0.01) {
          float push = (1.0 - d / 8.5);
          wp.xyz += (away / d) * push * push * 2.6 * bendFactor;
        }

        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uCiliaBase;
      uniform vec3 uCiliaTip;
      uniform vec3 uKeyColor;
      uniform vec3 uPlayerPos;
      varying float vTip;
      varying vec3 vWorldPos;

      void main() {
        float distCam = length(cameraPosition - vWorldPos);
        // Smooth near-camera clip fade so foreground cilia NEVER poke starkly into the camera lens!
        float nearFade = smoothstep(4.2, 10.5, distCam);
        if (nearFade < 0.04) discard;

        vec3 col = mix(uCiliaBase, uCiliaTip, smoothstep(0.18, 0.94, vTip));
        col += uKeyColor * pow(vTip, 2.8) * 0.24;

        float pDist = length(uPlayerPos - vWorldPos);
        float pGlow = 1.0 / (1.0 + pDist * pDist * 0.028);
        col += vec3(0.32, 0.85, 0.88) * pGlow * vTip * 0.55;

        float fogF = 1.0 - exp(-pow(distCam * uFogDensity, 1.6));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.94));
        float alpha = nearFade * (1.0 - smoothstep(0.84, 1.0, vTip) * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 6. Volumetric God-Ray Light Shafts (Delicate Silky Sunbeams)
// ---------------------------------------------------------------------------

export function createVolumetricShaftMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uColor: sharedUniforms.uKeyColor,
      uIntensity: { value: 0.075 }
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
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float edge = pow(abs(dot(normalize(vNormalW), V)), 2.2);
        float vFade = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.70, vUv.y);
        float streak = 0.72 + 0.28 * sin(vUv.x * 18.84 + uTime * 0.45 + vUv.y * 4.0);
        float distFade = smoothstep(8.0, 28.0, length(cameraPosition - vWorldPos));
        float alpha = edge * vFade * streak * distFade * uIntensity;
        gl_FragColor = vec4(uColor * 0.95, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 7. Protagonist Opalescent Spermatozoon Head & Helical Midpiece Shaders
// ---------------------------------------------------------------------------

export function createProtagonistHeadMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSurge: { value: 0 },
      uVitality: { value: 1 },
      uKeyColor: sharedUniforms.uKeyColor,
      uHitFlash: { value: 0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSurge;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec3 p = position * (1.0 + sin(uTime * 4.2 + position.z * 3.0) * 0.015);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSurge;
      uniform float uVitality;
      uniform vec3 uKeyColor;
      uniform float uHitFlash;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - NdotV, 2.4);

        // Crisp sculptural teal-mint translucency with unmistakable silhouette contrast!
        vec3 deepTeal  = vec3(0.08, 0.36, 0.42);
        vec3 brightMint = vec3(0.28, 0.86, 0.84);
        vec3 surgeGold = vec3(0.95, 0.78, 0.36);

        vec3 baseCol = mix(deepTeal, mix(brightMint, surgeGold, uSurge * 0.62), 0.32 + 0.68 * NdotV);

        // Subtle glowing DNA nucleus inside translucent head
        float nucleus = smoothstep(0.52, 0.05, length(vLocalPos * vec3(1.35, 1.45, 0.9)));
        vec3 innerLight = mix(vec3(0.45, 0.96, 0.94), vec3(1.0, 0.90, 0.56), uSurge * 0.75) * nucleus * (0.42 + uVitality * 0.28);

        // Delicate opalescent Fresnel edge sheen
        vec3 rimCol = mix(vec3(0.48, 0.98, 0.95), vec3(1.0, 0.88, 0.55), uSurge * 0.65);
        vec3 col = baseCol + innerLight + rimCol * fresnel * (0.68 + uSurge * 0.52);

        // Subtle warm bounce from cavern sunlight
        col += uKeyColor * (0.12 + fresnel * 0.16);

        // Crisp wet biological specular highlight
        vec3 L = normalize(vec3(0.3, 0.8, 0.4));
        vec3 H = normalize(L + V);
        col += vec3(0.95, 1.0, 1.0) * pow(max(dot(N, H), 0.0), 56.0) * 0.52;

        // Soft coral warning flash if grazed by an immune sentinel
        col = mix(col, vec3(1.0, 0.36, 0.32), uHitFlash);

        gl_FragColor = vec4(col, 0.95);
      }
    `
  });
}

export function createFlagellumMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSurge: { value: 0 },
      uVitality: { value: 1 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSurge;
      uniform float uVitality;
      varying vec2 vUv;
      void main() {
        float along = 1.0 - vUv.x;
        float energyWave = 0.65 + 0.35 * sin(vUv.x * 16.0 - uTime * (8.0 + uSurge * 12.0));
        vec3 col = mix(vec3(0.18, 0.82, 0.86), vec3(1.0, 0.82, 0.42), uSurge * 0.72 + (1.0 - vUv.x) * 0.18);
        float alpha = pow(along, 0.9) * (0.58 + uSurge * 0.32) * energyWave * (0.55 + uVitality * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 8. GPU-Animated Instanced Rival Swarm Shader (260+ Swimmers, 1 Draw Call!)
// ---------------------------------------------------------------------------

export function createRivalSwarmMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFogColor: sharedUniforms.uFogColor,
      uFogDensity: sharedUniforms.uFogDensity,
      uKeyColor: sharedUniforms.uKeyColor
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float aPhase;
      attribute float aSpeed;
      attribute vec3 aTint;
      varying vec3 vTint;
      varying float vTailFrac;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      void main() {
        vTint = aTint;
        // Geometry built with head at z=0..-0.65, tail extending along +z from 0 to +3.6
        float tailT = clamp(position.z / 3.6, 0.0, 1.0);
        vTailFrac = tailT;

        vec3 p = position;
        // Traveling sinusoidal flagellum whip computed completely on GPU!
        float amp = tailT * tailT * 0.58;
        float phase = uTime * (8.5 + aSpeed * 4.5) + aPhase - tailT * 7.2;
        p.x += sin(phase) * amp;
        p.y += cos(phase * 0.85 + 0.7) * amp * 0.42;

        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uKeyColor;
      varying vec3 vTint;
      varying float vTailFrac;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.0);
        vec3 col = mix(vTint, vec3(0.95, 1.0, 1.0), fresnel * 0.65) + uKeyColor * 0.25;
        float alpha = mix(0.86, 0.14, vTailFrac);

        float distCam = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-pow(distCam * uFogDensity * 1.08, 1.6));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.92));
        alpha *= (1.0 - clamp(fogF * 0.85, 0.0, 0.85));

        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 9. Breakable Radial Fibrin Web Veil Shader (Become Screenshot #6!)
// ---------------------------------------------------------------------------

export function createFibrinVeilMaterial(sharedUniforms, isFinalVeil = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uBreak: { value: 0 },
      uIsFinal: { value: isFinalVeil ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uBreak;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float r = length(uv - 0.5) * 2.0;
        // Billow gently in current, bulge outward as player tears through!
        p.z += sin(uTime * 1.6 + r * 5.0) * 0.55 + uBreak * (1.0 - r * 0.5) * 6.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBreak;
      uniform float uIsFinal;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        // Radial branching glycoprotein fibrin strands + concentric cross-links
        float spoke = abs(sin(ang * 9.0 + sin(r * 6.0 + uTime * 0.5) * 0.65));
        float fineSpoke = abs(sin(ang * 21.0 - r * 4.0));
        float ring = abs(sin(r * 13.0 - uTime * 0.7 + sin(ang * 5.0) * 0.5));

        float web = smoothstep(0.18, 0.02, spoke) * 0.95 +
                    smoothstep(0.12, 0.01, fineSpoke) * 0.45 +
                    smoothstep(0.14, 0.02, ring) * 0.58;

        // Soft translucent membrane gossamer between strands
        float gossamer = (1.0 - r) * 0.24;

        // Expanding central aperture when player surges through!
        float hole = smoothstep(uBreak * 1.25 - 0.14, uBreak * 1.25 + 0.12, r);
        float alpha = clamp((web * 0.78 + gossamer) * (1.0 - smoothstep(0.75, 1.0, r)) * hole, 0.0, 0.92);
        if (alpha < 0.02) discard;

        // Magenta-rose crimson web (or shimmering golden-pearl for the Final Sanctuary Veil!)
        vec3 strandCol = uIsFinal > 0.5
          ? mix(vec3(0.95, 0.68, 0.55), vec3(1.0, 0.94, 0.74), web)
          : mix(vec3(0.32, 0.05, 0.16), vec3(0.96, 0.34, 0.54), web);

        // Glowing hot edge along the expanding tear!
        float tearRim = smoothstep(0.18, 0.0, abs(r - uBreak * 1.25)) * step(0.01, uBreak);
        strandCol += vec3(1.0, 0.88, 0.62) * tearRim * 1.8;

        gl_FragColor = vec4(strandCol, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 10. Iridescent Jellyfish Immune Sentinel Shader (Become Screenshot #5!)
// ---------------------------------------------------------------------------

export function createSentinelMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uAlert: { value: 0 },
      uPhase: { value: 0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        float t = uTime * 2.2 + uPhase;
        // Rhythmic jellyfish bell contraction pulse
        float pulse = sin(t - position.y * 1.4);
        vec3 p = position;
        float skirt = smoothstep(0.4, -0.8, position.y);
        p.x *= 1.0 + pulse * 0.14 * skirt;
        p.z *= 1.0 + pulse * 0.14 * skirt;
        p.y += cos(t) * 0.08;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlert;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocal;

      void main() {
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);

        // Pale opalescent mint-white drifting into tense coral-rose when alerted
        vec3 calm = mix(vec3(0.42, 0.82, 0.88), vec3(0.92, 0.99, 1.0), fresnel);
        vec3 warn = mix(vec3(0.95, 0.34, 0.45), vec3(1.0, 0.82, 0.65), fresnel);
        vec3 col = mix(calm, warn, uAlert);

        // Translucent internal glowing filament ribs
        float ribs = pow(abs(sin(atan(vLocal.z, vLocal.x) * 6.0)), 6.0);
        col += vec3(0.65, 1.0, 0.96) * ribs * 0.42;

        float alpha = clamp(0.24 + fresnel * 0.68 + ribs * 0.18, 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 11. The Ovum (Egg): Swirling Golden Ooplasm Core & Zona Pellucida Zinc Spark
// ---------------------------------------------------------------------------

export function createOvumCoreMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uHeartbeat: sharedUniforms.uHeartbeat,
      uFertilize: { value: 0 },
      uSpark: { value: 0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeartbeat;
      varying vec3 vLocal;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vLocal = position;
        float swell = 1.0 + sin(uTime * 1.4 + position.y * 0.5) * 0.012 + uHeartbeat * 0.02;
        vec4 wp = modelMatrix * vec4(position * swell, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeartbeat;
      uniform float uFertilize;
      uniform float uSpark;
      varying vec3 vLocal;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NdotV = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - NdotV, 2.2);

        // Swirling warm golden-peach cosmic cellular cytoplasm
        vec3 q = normalize(vLocal) * 3.8 + vec3(uTime * 0.14, -uTime * 0.11, uTime * 0.09);
        float swirl = fbm3(q + vec3(fbm3(q * 1.3)));
        float caust = cellularCaustic(vLocal * 1.4, uTime * 1.1);

        vec3 deepAmber = vec3(0.58, 0.22, 0.12);
        vec3 warmGold = vec3(0.92, 0.58, 0.24);
        vec3 ivoryCore = vec3(1.0, 0.90, 0.70);

        vec3 col = mix(deepAmber, warmGold, smoothstep(0.2, 0.82, swirl));
        col = mix(col, ivoryCore, pow(NdotV, 2.1) * 0.42 + caust * 0.24);
        col += vec3(0.95, 0.72, 0.42) * fresnel * (0.48 + uHeartbeat * 0.28);

        // Rising luminous glow during fertilization & explosive Zinc Spark!
        col += vec3(1.0, 0.92, 0.72) * (uFertilize * 0.48 + uSpark * 2.0);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

export function createZonaPellucidaMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uImpactDir: { value: new THREE.Vector3(0, 0, 1) },
      uFertilize: { value: 0 },
      uSparkWave: { value: -1 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uImpactDir;
      uniform float uFertilize;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        // Gentle elastic dimple where the player sperm presses into the Zona Pellucida!
        float align = max(dot(vLocalDir, normalize(uImpactDir)), 0.0);
        float dimple = pow(align, 14.0) * uFertilize * 1.15;
        vec3 p = position - vLocalDir * dimple;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uImpactDir;
      uniform float uFertilize;
      uniform float uSparkWave;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocalDir;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);

        // Micro-cellular glycoprotein crystal lattice shimmer
        float micro = fbm3(vLocalDir * 11.0 + vec3(uTime * 0.12));

        // Opalescent pearl-rose-gold crystal membrane
        vec3 irid = vec3(
          0.90 + 0.08 * sin(fresnel * 7.0 + uTime),
          0.74 + 0.14 * sin(fresnel * 7.0 + 1.9 + uTime * 0.8),
          0.62 + 0.22 * cos(fresnel * 6.0 - uTime * 0.7)
        );
        vec3 col = irid * (0.42 + fresnel * 0.85) + vec3(0.95, 0.82, 0.62) * micro * 0.22;

        // Contact penetration bioluminescent ring during hold-to-fuse
        float angDist = acos(clamp(dot(normalize(vLocalDir), normalize(uImpactDir)), -1.0, 1.0)) / 3.14159;
        float contactRing = smoothstep(0.18, 0.0, abs(angDist - uFertilize * 0.35)) * uFertilize;
        float contactCore = smoothstep(0.22, 0.0, angDist) * uFertilize;
        col += vec3(0.68, 0.98, 0.96) * contactCore * 1.15 + vec3(1.0, 0.86, 0.54) * contactRing * 1.45;

        // THE ZINC SPARK — incandescent golden-white wave sweeping across entire egg upon conception!
        float sparkBand = 0.0;
        if (uSparkWave >= 0.0) {
          sparkBand = smoothstep(0.16, 0.0, abs(angDist - uSparkWave)) * (1.0 - smoothstep(0.85, 1.35, uSparkWave));
          col += vec3(1.3, 1.12, 0.78) * sparkBand * 2.4;
        }

        float alpha = clamp(0.14 + fresnel * 0.64 + contactRing * 0.48 + sparkBand * 0.75, 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 12. Translucent Embryo & Fetus Subsurface Skin Shader (Act V Timelapse)
// ---------------------------------------------------------------------------

export function createEmbryoSkinMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uMaturity: { value: 0.0 },
      uHeartPos: { value: new THREE.Vector3(0, 0, 0) },
      uHeartGlow: { value: 0.0 },
      uLightDir: { value: new THREE.Vector3(0.45, 0.75, 0.5).normalize() }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uMaturity;
      uniform vec3 uHeartPos;
      uniform float uHeartGlow;
      uniform vec3 uLightDir;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      ${GLSL_NOISE_CHUNK}

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);

        float NdotV = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - NdotV, 2.6);
        float wrapDiff = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);

        float micro = fbm3(vWorldPos * 1.9) * 0.12;

        // Warm sculpted ivory-rose embryo maturing into rich velvety peach-rose baby skin
        vec3 embryoTone = vec3(0.76, 0.52, 0.48);
        vec3 babyTone   = vec3(0.80, 0.56, 0.47);
        vec3 base = mix(embryoTone, babyTone, uMaturity) + vec3(micro * 0.25, micro * 0.1, micro * 0.08);

        // Warm rosy subsurface scattering on backlit ears, fingers, and silhouette rims!
        vec3 sssHalf = normalize(L + N * 0.45);
        float backSSS = pow(clamp(dot(V, -sssHalf), 0.0, 1.0), 2.8);
        vec3 sssColor = mix(vec3(0.95, 0.44, 0.34), vec3(0.95, 0.54, 0.40), uMaturity);
        vec3 sss = sssColor * (backSSS * 0.46 + fresnel * 0.36);

        // Internal warm crimson-gold heartbeat glow shining outward from inside the chest!
        float hDist = length(vWorldPos - uHeartPos);
        float heartTrans = exp(-hDist * 0.55) * uHeartGlow;
        vec3 heartLight = vec3(1.0, 0.28, 0.20) * heartTrans * 0.95;

        // Soft velvety golden rim light
        vec3 rim = vec3(0.98, 0.80, 0.62) * fresnel * 0.42;
        vec3 col = base * (0.24 + wrapDiff * 0.74) + sss + rim + heartLight;

        float alpha = clamp(mix(0.80 + fresnel * 0.20, 0.99, uMaturity) * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// 13. Master Cinematic Post-Processing ShaderPass
//     - Radial Volumetric God-Rays
//     - Surge Optical Chromatic Dispersion
//     - Dreamy Newborn Vision Bokeh Blur
//     - Authentic Organic Binocular Eyelid-Opening Aperture!
//     - Subtle Organic Photographic Grain & Filmic Vignette
// ---------------------------------------------------------------------------

export const CinematicFluidShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.58) },
    uGodRayStrength: { value: 0.16 },
    uSurge: { value: 0 },
    uBlurAmount: { value: 0 },
    uEyelidOpen: { value: 1.0 },
    uWhiteFlash: { value: 0.0 },
    uWarmth: { value: 0.0 },
    uTimeSlow: { value: 0.0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform vec2 uSunScreenPos;
    uniform float uGodRayStrength;
    uniform float uSurge;
    uniform float uBlurAmount;
    uniform float uEyelidOpen;
    uniform float uWhiteFlash;
    uniform float uWarmth;
    uniform float uTimeSlow;
    varying vec2 vUv;

    float rand2(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      float r2 = dot(centered, centered);

      // 1. Subtle liquid chromatic dispersion (heightened during Surge and 0.001x bullet time!)
      float ca = (0.0012 + uSurge * 0.0038 + uBlurAmount * 0.003 + uTimeSlow * 0.0046) * (0.4 + r2 * 2.2);
      vec2 caDir = centered * ca;

      vec3 col;
      if (uBlurAmount > 0.01) {
        // Dreamy 12-tap Golden-Angle Optical Bokeh Blur (authentic newborn eyes focusing!)
        vec3 acc = vec3(0.0);
        float wSum = 0.0;
        float aspect = uResolution.x / max(uResolution.y, 1.0);
        float radius = uBlurAmount * 0.036;
        for (int i = 0; i < 12; i++) {
          float fi = float(i);
          float ang = fi * 2.399963 + uTime * 0.15;
          float rad = sqrt((fi + 0.5) / 12.0) * radius;
          vec2 off = vec2(cos(ang) / aspect, sin(ang)) * rad;
          vec3 s = vec3(
            texture2D(tDiffuse, clamp(uv + off + caDir, 0.001, 0.999)).r,
            texture2D(tDiffuse, clamp(uv + off, 0.001, 0.999)).g,
            texture2D(tDiffuse, clamp(uv + off - caDir, 0.001, 0.999)).b
          );
          float lum = dot(s, vec3(0.299, 0.587, 0.114));
          float w = 1.0 + smoothstep(0.65, 1.25, lum) * 1.3;
          acc += s * w;
          wSum += w;
        }
        col = acc / wSum;
      } else {
        col = vec3(
          texture2D(tDiffuse, clamp(uv + caDir, 0.001, 0.999)).r,
          texture2D(tDiffuse, uv).g,
          texture2D(tDiffuse, clamp(uv - caDir, 0.001, 0.999)).b
        );
      }

      // 2. Calibrated Screen-space Volumetric Radial God-Rays (high threshold prevents white washout!)
      if (uGodRayStrength > 0.005) {
        vec2 delta = (uv - uSunScreenPos) * 0.052;
        vec2 sampleUv = uv;
        vec3 rays = vec3(0.0);
        float decay = 1.0;
        for (int i = 0; i < 8; i++) {
          sampleUv -= delta;
          vec3 s = texture2D(tDiffuse, clamp(sampleUv, 0.001, 0.999)).rgb;
          float bright = smoothstep(0.85, 1.65, dot(s, vec3(0.32, 0.52, 0.16)));
          rays += s * bright * decay;
          decay *= 0.82;
        }
        col += rays * (uGodRayStrength * 0.036);
      }

      // 3. Subtle morning warmth grade during opening-eyes reveal
      if (uWarmth > 0.001) {
        col = mix(col, col * vec3(1.06, 1.01, 0.94) + vec3(0.03, 0.02, 0.008), uWarmth);
      }

      // 3b. Bullet-time 0.001x suspended-moment cinema grade (cool-silver outer halo + crisp focus center)
      if (uTimeSlow > 0.001) {
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        float edgeMask = smoothstep(0.14, 0.68, length(centered));
        vec3 coolTint = vec3(lum) * vec3(0.92, 0.98, 1.08);
        col = mix(col, coolTint, uTimeSlow * (0.24 + edgeMask * 0.42));
        // Subtle suspended time-ring shimmer near periphery
        float ring = exp(-pow((length(centered) - 0.44) * 14.0, 2.0)) * 0.09;
        col += vec3(0.75, 0.90, 1.0) * ring * uTimeSlow;
      }

      // 4. Cinematic micro-lens vignette framing the cavern shadows richly
      float vig = smoothstep(1.02, 0.24, length(centered * vec2(1.12, 1.0)));
      col *= mix(0.64 - uTimeSlow * 0.14, 1.0, vig);

      // 5. Zinc Spark / Birth luminous white-gold crescendo flash
      if (uWhiteFlash > 0.001) {
        col = mix(col, vec3(1.0, 0.96, 0.88), clamp(uWhiteFlash, 0.0, 1.0));
      }

      // 6. Authentic Organic Eyelid Opening Shader (Moment Zero: First Sight!)
      if (uEyelidOpen < 0.995) {
        // Curved organic almond-shaped eyelid aperture with soft blurred lash edges
        float xNorm = (uv.x - 0.5) * 2.0;
        float arch = max(0.0, 1.0 - xNorm * xNorm * 0.58);
        float openHeight = pow(clamp(uEyelidOpen, 0.0, 1.0), 1.35) * 0.62 * arch;
        float dy = abs(uv.y - 0.5);
        float feather = mix(0.035, 0.14, clamp(uEyelidOpen, 0.0, 1.0));
        float mask = 1.0 - smoothstep(max(0.0, openHeight - feather), openHeight + feather, dy);

        // Warm translucent peach-rose darkness of bright sunlight glowing through closed eyelids!
        float centerWarmth = exp(-r2 * 3.2);
        vec3 lidColor = mix(vec3(0.11, 0.035, 0.03), vec3(0.54, 0.21, 0.14), centerWarmth * (0.65 + uWarmth * 0.45));
        // Delicate golden tear-glisten rim right along the parting eyelid margin
        float lashGlow = smoothstep(feather * 1.4, 0.0, abs(dy - openHeight)) * smoothstep(0.01, 0.2, uEyelidOpen) * (1.0 - uEyelidOpen);
        col = mix(lidColor, col, mask) + vec3(1.0, 0.82, 0.58) * lashGlow * 0.22;
      }

      // 7. Ultra-fine photographic film grain (eliminates dark banding, adds tactile cinema depth)
      float grain = (rand2(uv * uResolution + fract(uTime) * 100.0) - 0.5) * 0.018;
      col += grain;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `
};
