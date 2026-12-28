import * as THREE from '../vendor/three-bundle.js';
import {
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  ShaderPass,
  OutputPass
} from '../vendor/three-bundle.js';
import {
  BIOMES,
  SPAWN_POINT,
  OVUM_CENTER,
  OVUM_RADIUS,
  sampleWorldSDF,
  sampleBiomeAtmosphere,
  generateLabyrinthFeatures
} from './labyrinth.js';
import { createProceduralTextures, CinematicFluidShader } from './shaders.js';
import { createLabyrinthWorld } from './world.js';
import { createProtagonist, createRivalSwarm } from './protagonist.js';
import { createOvumSystem } from './ovum.js';
import { createTimelapseController } from './timelapse.js';
import { LifeAudioEngine } from './audio.js';

/**
 * LIFE — Main Simulation Engine, Post-Processing Pipeline, Input Rig & Game State Machine
 * Deployed at https://jackdestmanalive.com/life/
 */

// ---------------------------------------------------------------------------
// DOM References
// ---------------------------------------------------------------------------

const canvas = document.getElementById('life-canvas');
const titleOverlay = document.getElementById('title-overlay');
const btnBegin = document.getElementById('btn-begin');
const hudRoot = document.getElementById('hud-root');
const biomeRomanEl = document.getElementById('biome-roman');
const biomeNameEl = document.getElementById('biome-name');
const biomeBanner = document.getElementById('biome-banner');
const biomeBannerRoman = document.getElementById('biome-banner-roman');
const biomeBannerTitle = document.getElementById('biome-banner-title');
const biomeBannerSub = document.getElementById('biome-banner-sub');
const vitalityFill = document.getElementById('vitality-fill');
const essenceCountEl = document.getElementById('essence-count');
const warmthDot = document.getElementById('warmth-dot');
const whisperPrompt = document.getElementById('whisper-prompt');
const btnPulse = document.getElementById('btn-pulse');
const btnMute = document.getElementById('btn-mute');
const btnHelp = document.getElementById('btn-help');
const helpModal = document.getElementById('help-modal');
const btnHelpClose = document.getElementById('btn-help-close');
const fuseRingWrap = document.getElementById('fuse-ring-wrap');
const fuseRingProgress = document.getElementById('fuse-ring-progress');
const steerCursor = document.getElementById('steer-cursor');
const creditsOverlay = document.getElementById('credits-overlay');
const creditsKicker = document.getElementById('credits-kicker');
const creditsTitle = document.getElementById('credits-title');
const creditsBody = document.getElementById('credits-body');
const welcomeOverlay = document.getElementById('welcome-overlay');
const statTimeEl = document.getElementById('stat-time');
const statDistEl = document.getElementById('stat-dist');
const statEssenceEl = document.getElementById('stat-essence');
const btnLiveAgain = document.getElementById('btn-live-again');
const mobileControls = document.getElementById('mobile-controls');
const touchSteerZone = document.getElementById('touch-steer-zone');
const touchSurgeBtn = document.getElementById('touch-surge-btn');

// ---------------------------------------------------------------------------
// Renderer & Cinematic Post-Processing Pipeline (Three.js r188 WebGL2)
// ---------------------------------------------------------------------------

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
  alpha: false
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, 640);
camera.position.set(0, 3.5, 29);

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.34, // crisp Lumen-like luminous glow without blinding washout
  0.46, // controlled halo radius
  0.86  // high threshold: only emissive orbs, sperm core, Egg & sparks bloom
);
composer.addPass(bloomPass);

const fluidPostPass = new ShaderPass(CinematicFluidShader);
fluidPostPass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
composer.addPass(fluidPostPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

// ---------------------------------------------------------------------------
// Shared Shader Uniforms & Procedural World Initialization
// ---------------------------------------------------------------------------

const sharedUniforms = {
  uTime: { value: 0 },
  uHeartbeat: { value: 0 },
  uPlayerPos: { value: SPAWN_POINT.clone() },
  uPlayerGlow: { value: 0 },
  uPulseOrigin: { value: SPAWN_POINT.clone() },
  uPulseRadius: { value: 0 },
  uPulseStrength: { value: 0 },
  uFogColor: { value: BIOMES[0].fogColor.clone() },
  uFogDensity: { value: BIOMES[0].fogDensity },
  uTissueBase: { value: BIOMES[0].tissueBase.clone() },
  uTissueMid: { value: BIOMES[0].tissueMid.clone() },
  uTissueSSS: { value: BIOMES[0].tissueSSS.clone() },
  uKeyColor: { value: BIOMES[0].keyColor.clone() },
  uRimColor: { value: BIOMES[0].rimColor.clone() },
  uCausticColor: { value: BIOMES[0].causticColor.clone() },
  uCiliaBase: { value: BIOMES[0].ciliaBase.clone() },
  uCiliaTip: { value: BIOMES[0].ciliaTip.clone() },
  uSunDir: { value: new THREE.Vector3(0.12, 0.44, -0.89).normalize() }
};

const textures = createProceduralTextures();
const features = generateLabyrinthFeatures();
const world = createLabyrinthWorld(scene, sharedUniforms, textures, features);
const protagonist = createProtagonist(scene, sharedUniforms, textures);
const rivalSwarm = createRivalSwarm(scene, sharedUniforms);
const ovum = createOvumSystem(scene, sharedUniforms, textures);
const timelapse = createTimelapseController(scene, textures);
const audio = new LifeAudioEngine();

// ---------------------------------------------------------------------------
// Game State & Atmosphere Blending
// ---------------------------------------------------------------------------

const gameState = {
  mode: 'title', // 'title' | 'intro' | 'playing' | 'fertilizing' | 'timelapse' | 'welcome'
  paused: false,
  introTimer: 0,
  playElapsed: 0,
  lastBiomeId: -1,
  bannerTimer: 0,
  whisperText: '',
  whisperTimer: 0,
  bestDistToEgg: 999,
  stagnantTimer: 0,
  hintedPulse: false,
  autoPulsedBiome1: false,
  pulseWaveActive: false,
  pulseWaveRadius: 0,
  pulseWaveStrength: 0,
  prevTimelapseSec: 0,
  conceptionDurationSec: 0
};

const blendedAtmo = {
  fogColor: BIOMES[0].fogColor.clone(),
  skyZenith: BIOMES[0].skyZenith.clone(),
  skyHorizon: BIOMES[0].skyHorizon.clone(),
  skyGlow: BIOMES[0].skyGlow.clone(),
  tissueBase: BIOMES[0].tissueBase.clone(),
  tissueMid: BIOMES[0].tissueMid.clone(),
  tissueSSS: BIOMES[0].tissueSSS.clone(),
  ambientColor: BIOMES[0].ambientColor.clone(),
  keyColor: BIOMES[0].keyColor.clone(),
  rimColor: BIOMES[0].rimColor.clone(),
  causticColor: BIOMES[0].causticColor.clone(),
  ciliaBase: BIOMES[0].ciliaBase.clone(),
  ciliaTip: BIOMES[0].ciliaTip.clone(),
  fogDensity: BIOMES[0].fogDensity,
  heartbeatGain: BIOMES[0].heartbeatGain,
  dominantBiome: 0
};

// ---------------------------------------------------------------------------
// Unified Multi-Modal Input Controller (Keyboard + Mouse + Touch + Gamepad)
// ---------------------------------------------------------------------------

const keys = new Set();
const inputState = {
  mouseNormX: 0,
  mouseNormY: 0,
  mouseActive: false,
  mouseLastMoved: 0,
  mouseLeftDown: false,
  touchSteerX: 0,
  touchSteerY: 0,
  touchActive: false,
  touchSurge: false,
  steerX: 0,
  steerY: 0,
  throttle: 0,
  surge: false
};

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    if (gameState.mode === 'playing' || gameState.mode === 'fertilizing') e.preventDefault();
  }
  keys.add(code);

  if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
    if (gameState.mode === 'playing' && !gameState.paused) {
      fireChemotaxisPulse();
    }
  } else if (code === 'KeyM') {
    toggleMuteUI();
  } else if (code === 'Escape' || code === 'KeyP') {
    if (gameState.mode === 'playing') {
      toggleHelpModal();
    }
  } else if (code === 'Enter' && gameState.mode === 'title') {
    startJourney();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('mousemove', (e) => {
  const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
  const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
  inputState.mouseNormX = THREE.MathUtils.clamp(nx, -1, 1);
  inputState.mouseNormY = THREE.MathUtils.clamp(ny, -1, 1);
  inputState.mouseActive = true;
  inputState.mouseLastMoved = performance.now();

  if (steerCursor && gameState.mode === 'playing' && !gameState.paused) {
    steerCursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    steerCursor.classList.add('is-visible');
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (gameState.mode !== 'playing' && gameState.mode !== 'fertilizing') return;
  audio.unlock();
  if (e.button === 0) {
    inputState.mouseLeftDown = true;
  } else if (e.button === 2 && gameState.mode === 'playing') {
    fireChemotaxisPulse();
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) inputState.mouseLeftDown = false;
});

canvas.addEventListener('contextmenu', (e) => {
  if (gameState.mode === 'playing' || gameState.mode === 'fertilizing') {
    e.preventDefault();
  }
});

// Touch Controls for Mobile & Tablet
let steerTouchId = null;
let steerOriginX = 0;
let steerOriginY = 0;

if (touchSteerZone) {
  touchSteerZone.addEventListener('touchstart', (e) => {
    if (gameState.mode !== 'playing' && gameState.mode !== 'fertilizing') return;
    audio.unlock();
    const t = e.changedTouches[0];
    steerTouchId = t.identifier;
    steerOriginX = t.clientX;
    steerOriginY = t.clientY;
    inputState.touchActive = true;
  }, { passive: true });

  touchSteerZone.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === steerTouchId) {
        const dx = (t.clientX - steerOriginX) / 68;
        const dy = -(t.clientY - steerOriginY) / 68;
        inputState.touchSteerX = THREE.MathUtils.clamp(dx, -1, 1);
        inputState.touchSteerY = THREE.MathUtils.clamp(dy, -1, 1);
      }
    }
  }, { passive: true });

  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === steerTouchId) {
        steerTouchId = null;
        inputState.touchActive = false;
        inputState.touchSteerX = 0;
        inputState.touchSteerY = 0;
      }
    }
  };
  touchSteerZone.addEventListener('touchend', endTouch, { passive: true });
  touchSteerZone.addEventListener('touchcancel', endTouch, { passive: true });
}

if (touchSurgeBtn) {
  touchSurgeBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    audio.unlock();
    inputState.touchSurge = true;
    touchSurgeBtn.classList.add('is-active');
  }, { passive: false });
  const stopSurge = () => {
    inputState.touchSurge = false;
    touchSurgeBtn.classList.remove('is-active');
  };
  touchSurgeBtn.addEventListener('touchend', stopSurge);
  touchSurgeBtn.addEventListener('touchcancel', stopSurge);
}

function sampleUnifiedInput() {
  let sx = 0;
  let sy = 0;
  let throttle = 0;
  let surge = inputState.mouseLeftDown || inputState.touchSurge || keys.has('Space');

  // Keyboard directional steering (takes clean priority when pressed!)
  const keyLeft = keys.has('KeyA') || keys.has('ArrowLeft');
  const keyRight = keys.has('KeyD') || keys.has('ArrowRight');
  const keyUp = keys.has('KeyW') || keys.has('ArrowUp');
  const keyDown = keys.has('KeyS') || keys.has('ArrowDown');
  const keyPitchUp = keys.has('KeyR') || keys.has('PageUp');
  const keyPitchDown = keys.has('KeyF') || keys.has('PageDown');

  if (keyLeft) sx -= 1;
  if (keyRight) sx += 1;
  if (keyUp) throttle += 1;
  if (keyDown) throttle -= 1;
  if (keyPitchUp) sy += 1;
  if (keyPitchDown) sy -= 1;

  // Gamepad support
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad) continue;
    if (Math.abs(pad.axes[0]) > 0.14) sx = pad.axes[0];
    if (Math.abs(pad.axes[1]) > 0.14) sy = -pad.axes[1];
    if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) surge = true;
    if (pad.buttons[2]?.pressed || pad.buttons[4]?.pressed) fireChemotaxisPulse();
    break;
  }

  // Smooth Mouse Steering (with comfortable center deadzone so resting mouse stays calm!)
  const usingKbSteer = keyLeft || keyRight || keyPitchUp || keyPitchDown;
  if (!usingKbSteer && !inputState.touchActive && inputState.mouseActive) {
    const idleMs = performance.now() - inputState.mouseLastMoved;
    if (idleMs < 9000) {
      const dead = 0.08;
      const mx = Math.abs(inputState.mouseNormX) > dead
        ? (inputState.mouseNormX - Math.sign(inputState.mouseNormX) * dead) / (1 - dead)
        : 0;
      const my = Math.abs(inputState.mouseNormY) > dead
        ? (inputState.mouseNormY - Math.sign(inputState.mouseNormY) * dead) / (1 - dead)
        : 0;
      // Soft nonlinear response curve for silky precision near center & agile wide turns
      sx = Math.sign(mx) * Math.pow(Math.abs(mx), 1.35) * 0.92;
      sy = Math.sign(my) * Math.pow(Math.abs(my), 1.35) * 0.85;
      if (throttle === 0 && (Math.abs(mx) > 0.02 || Math.abs(my) > 0.02)) {
        throttle = 0.55;
      }
    }
  }

  if (inputState.touchActive) {
    sx = inputState.touchSteerX;
    sy = inputState.touchSteerY;
    throttle = 0.72;
  }

  inputState.steerX = THREE.MathUtils.clamp(sx, -1, 1);
  inputState.steerY = THREE.MathUtils.clamp(sy, -1, 1);
  inputState.throttle = THREE.MathUtils.clamp(throttle, -1, 1);
  inputState.surge = surge;
  return inputState;
}

// ---------------------------------------------------------------------------
// UI Helpers & Gameplay Actions
// ---------------------------------------------------------------------------

function showWhisper(text, duration = 4.2) {
  if (!whisperPrompt) return;
  gameState.whisperText = text;
  gameState.whisperTimer = duration;
  whisperPrompt.textContent = text;
  whisperPrompt.classList.add('is-visible');
}

function showBiomeBanner(biome) {
  if (!biomeBanner) return;
  biomeBannerRoman.textContent = biome.roman;
  biomeBannerTitle.textContent = biome.name;
  biomeBannerSub.textContent = biome.whisper;
  biomeBanner.classList.add('is-visible');
  gameState.bannerTimer = 4.5;
}

function fireChemotaxisPulse() {
  if (!protagonist.triggerPulse()) return;
  gameState.pulseWaveActive = true;
  gameState.pulseWaveRadius = 0.5;
  gameState.pulseWaveStrength = 1.0;
  sharedUniforms.uPulseOrigin.value.copy(protagonist.state.pos);
  const distNorm = protagonist.state.pos.distanceTo(OVUM_CENTER) / 410;
  audio.playChemotaxisPulse(distNorm);
  if (btnPulse) {
    btnPulse.classList.add('is-pulsing');
    setTimeout(() => btnPulse.classList.remove('is-pulsing'), 700);
  }
}

function toggleMuteUI() {
  const muted = audio.toggleMute();
  if (btnMute) {
    btnMute.setAttribute('aria-pressed', String(muted));
    btnMute.classList.toggle('is-muted', muted);
    btnMute.title = muted ? 'Unmute audio (M)' : 'Mute audio (M)';
  }
}

function toggleHelpModal(forceState) {
  const next = forceState !== undefined ? forceState : !gameState.paused;
  gameState.paused = next;
  if (helpModal) {
    helpModal.classList.toggle('is-visible', next);
    helpModal.setAttribute('aria-hidden', String(!next));
  }
  if (steerCursor && next) steerCursor.classList.remove('is-visible');
}

function formatDuration(sec) {
  const total = Math.max(1, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function startJourney() {
  if (gameState.mode !== 'title') return;
  audio.unlock();
  gameState.mode = 'intro';
  gameState.introTimer = 0;
  gameState.playElapsed = 0;
  gameState.bestDistToEgg = SPAWN_POINT.distanceTo(OVUM_CENTER);
  gameState.stagnantTimer = 0;
  titleOverlay.classList.add('is-hidden');
  hudRoot.classList.add('is-visible');
  if ('ontouchstart' in window && mobileControls) {
    mobileControls.classList.add('is-visible');
  }
  showBiomeBanner(BIOMES[0]);
  showWhisper('Move mouse or WASD to steer · Hold Click or Space to surge', 7.5);
}

function restartJourney() {
  audio.unlock();
  world.reset();

  timelapse.stop();
  protagonist.reset();
  ovum.reset();

  fluidPostPass.uniforms.uEyelidOpen.value = 1.0;
  fluidPostPass.uniforms.uBlurAmount.value = 0.0;
  fluidPostPass.uniforms.uWhiteFlash.value = 0.0;
  fluidPostPass.uniforms.uWarmth.value = 0.0;
  fluidPostPass.uniforms.uGodRayStrength.value = 0.28;

  welcomeOverlay.classList.remove('is-visible');
  creditsOverlay.classList.remove('is-visible');
  fuseRingWrap.classList.remove('is-visible');
  hudRoot.classList.add('is-visible');

  gameState.mode = 'intro';
  gameState.introTimer = 0;
  gameState.playElapsed = 0;
  gameState.lastBiomeId = -1;
  gameState.bestDistToEgg = SPAWN_POINT.distanceTo(OVUM_CENTER);
  gameState.stagnantTimer = 0;
  gameState.autoPulsedBiome1 = false;
  gameState.prevTimelapseSec = 0;
  essenceCountEl.textContent = '0';
  showBiomeBanner(BIOMES[0]);
  showWhisper('Move mouse or WASD to steer · Hold Click or Space to surge', 6.5);
}

if (btnBegin) btnBegin.addEventListener('click', startJourney);
if (btnPulse) btnPulse.addEventListener('click', () => { audio.unlock(); fireChemotaxisPulse(); });
if (btnMute) btnMute.addEventListener('click', () => { audio.unlock(); toggleMuteUI(); });
if (btnHelp) btnHelp.addEventListener('click', () => toggleHelpModal());
if (btnHelpClose) btnHelpClose.addEventListener('click', () => toggleHelpModal(false));
if (btnLiveAgain) btnLiveAgain.addEventListener('click', restartJourney);

// ---------------------------------------------------------------------------
// Smooth 3rd-Person Camera Rig with SDF Wall Avoidance
// ---------------------------------------------------------------------------

const camPosSmooth = camera.position.clone();
const camLookSmooth = new THREE.Vector3(0, 1, -20);
const desiredCamPos = new THREE.Vector3();
const desiredCamLook = new THREE.Vector3();
const sunProjVec = new THREE.Vector3();
const wallCheckNorm = new THREE.Vector3();

function updateGameplayCamera(dt, time, forwardVec, surgeBlend, introAlpha = 1.0) {
  const p = protagonist.state.pos;
  const distBack = 7.4 + surgeBlend * 1.4;
  const lift = 2.05;

  desiredCamPos.copy(p)
    .addScaledVector(forwardVec, -distBack)
    .add(new THREE.Vector3(0, lift, 0));

  // Keep camera smoothly inside the sculpted organic cavern walls (zero wall clipping!)
  const dCam = sampleWorldSDF(desiredCamPos.x, desiredCamPos.y, desiredCamPos.z, true);
  if (dCam > -1.8) {
    const dirToCam = desiredCamPos.clone().sub(p);
    const len = dirToCam.length();
    if (len > 0.1) {
      dirToCam.divideScalar(len);
      // Slide camera gracefully closer to player along sightline until comfortably inside SDF
      for (let step = 0; step < 5; step++) {
        desiredCamPos.addScaledVector(dirToCam, -1.1);
        if (sampleWorldSDF(desiredCamPos.x, desiredCamPos.y, desiredCamPos.z, true) < -1.8) break;
      }
    }
    const dStill = sampleWorldSDF(desiredCamPos.x, desiredCamPos.y, desiredCamPos.z, true);
    if (dStill > -1.4) {
      sampleWorldSDF(desiredCamPos.x, desiredCamPos.y, desiredCamPos.z, true);
      wallCheckNorm.set(
        sampleWorldSDF(desiredCamPos.x + 0.5, desiredCamPos.y, desiredCamPos.z) - sampleWorldSDF(desiredCamPos.x - 0.5, desiredCamPos.y, desiredCamPos.z),
        sampleWorldSDF(desiredCamPos.x, desiredCamPos.y + 0.5, desiredCamPos.z) - sampleWorldSDF(desiredCamPos.x, desiredCamPos.y - 0.5, desiredCamPos.z),
        sampleWorldSDF(desiredCamPos.x, desiredCamPos.y, desiredCamPos.z + 0.5) - sampleWorldSDF(desiredCamPos.x, desiredCamPos.y, desiredCamPos.z - 0.5)
      ).normalize();
      desiredCamPos.addScaledVector(wallCheckNorm, -(dStill + 1.5));
    }
  }

  desiredCamLook.copy(p).addScaledVector(forwardVec, 11.5);
  desiredCamLook.y += 0.35;

  const smoothRate = introAlpha < 1.0 ? 2.4 : 6.2;
  camPosSmooth.lerp(desiredCamPos, Math.min(1, dt * smoothRate));
  camLookSmooth.lerp(desiredCamLook, Math.min(1, dt * (smoothRate + 1.8)));

  camera.position.copy(camPosSmooth);
  camera.lookAt(camLookSmooth);

  // Subtle exhilaration FOV shift during Surge
  const targetFov = 61 + surgeBlend * 10.5;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 5.0));
    camera.updateProjectionMatrix();
  }
}

// ---------------------------------------------------------------------------
// Resize Handling
// ---------------------------------------------------------------------------

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
  fluidPostPass.uniforms.uResolution.value.set(w, h);
});

// ---------------------------------------------------------------------------
// Master 60 FPS Animation Loop
// ---------------------------------------------------------------------------

let lastTime = performance.now();
let simTime = 0;

function tick(now) {
  requestAnimationFrame(tick);

  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));

  if (gameState.paused) {
    composer.render();
    return;
  }

  simTime += dt;
  sharedUniforms.uTime.value = simTime;

  // Rhythmic maternal heartbeat waveform (smooth lub-dub @ 68 BPM during labyrinth journey)
  const hbPhase = (simTime * (68 / 60)) % 1.0;
  const lub = Math.exp(-Math.pow((hbPhase - 0.12) * 14.0, 2.0));
  const dub = Math.exp(-Math.pow((hbPhase - 0.32) * 16.0, 2.0)) * 0.6;
  const hbVal = Math.min(1.0, lub + dub);
  sharedUniforms.uHeartbeat.value = hbVal;

  // Expanding Chemotaxis Sonar Wave Uniform Update
  if (gameState.pulseWaveActive) {
    gameState.pulseWaveRadius += dt * 44.0;
    gameState.pulseWaveStrength = Math.max(0, 1.0 - gameState.pulseWaveRadius / 135.0);
    sharedUniforms.uPulseRadius.value = gameState.pulseWaveRadius;
    sharedUniforms.uPulseStrength.value = gameState.pulseWaveStrength;
    if (gameState.pulseWaveStrength <= 0.001) {
      gameState.pulseWaveActive = false;
    }
  }

  // Banner & Whisper Prompt Timers
  if (gameState.bannerTimer > 0) {
    gameState.bannerTimer -= dt;
    if (gameState.bannerTimer <= 0 && biomeBanner) {
      biomeBanner.classList.remove('is-visible');
    }
  }
  if (gameState.whisperTimer > 0) {
    gameState.whisperTimer -= dt;
    if (gameState.whisperTimer <= 0 && whisperPrompt) {
      whisperPrompt.classList.remove('is-visible');
    }
  }

  // =========================================================================
  // MODE 1: TITLE SCREEN — Living Ethereal Opening Vista
  // =========================================================================
  if (gameState.mode === 'title') {
    const orbit = Math.sin(simTime * 0.22) * 6.5;
    camera.position.set(orbit, 2.5 + Math.cos(simTime * 0.18) * 2.0, 24.5);
    camera.lookAt(0, 1.5, -55);
    camPosSmooth.copy(camera.position);
    camLookSmooth.set(0, 1.5, -55);

    sampleBiomeAtmosphere(SPAWN_POINT, blendedAtmo);
    applyAtmosphereUniforms(blendedAtmo, dt);

    protagonist.root.position.set(Math.sin(simTime * 0.6) * 1.4, -0.8 + Math.cos(simTime * 0.8) * 0.6, 13.0);
    protagonist.root.rotation.set(0.05, Math.sin(simTime * 0.4) * 0.18, 0);
    protagonist.state.pos.copy(protagonist.root.position);
    sharedUniforms.uPlayerPos.value.copy(protagonist.state.pos);
    sharedUniforms.uPlayerGlow.value = 0.45;
    protagonist.wake.update(dt, protagonist.root.position.clone().add(new THREE.Vector3(0, 0, 1.35)), new THREE.Vector3(1, 0, 0), 0.35);

    world.update(dt, simTime, camera.position, protagonist.state.pos, protagonist.state.vel, false, {});
    rivalSwarm.update(dt, simTime, protagonist.state.pos);
    updateSunScreenProjection();
    fluidPostPass.uniforms.uTime.value = simTime;
    fluidPostPass.uniforms.uGodRayStrength.value = 0.16;
    composer.render();
    return;
  }

  // =========================================================================
  // MODE 2 & 3: INTRO SWOOP + OPEN LABYRINTH PLAY + OVUM FERTILIZATION
  // =========================================================================
  if (gameState.mode === 'intro' || gameState.mode === 'playing' || gameState.mode === 'fertilizing') {
    const input = sampleUnifiedInput();

    if (gameState.mode === 'intro') {
      gameState.introTimer += dt;
      if (gameState.introTimer >= 1.65) {
        gameState.mode = 'playing';
      }
    }

    if (gameState.mode === 'playing') {
      gameState.playElapsed += dt;
    }

    const worldStatus = world.update(
      dt,
      simTime,
      camera.position,
      protagonist.state.pos,
      protagonist.state.vel,
      protagonist.state.surgeBlend > 0.25,
      {
        onCollectGlucose: () => {
          protagonist.addEssence();
          audio.playGlucoseChime();
          if (essenceCountEl) essenceCountEl.textContent = String(protagonist.state.essenceCount);
        },
        onSentinelGraze: (pushDir) => {
          if (protagonist.applySentinelGraze(pushDir)) {
            audio.playSentinelGraze();
            showWhisper('Glide quietly past the immune sentinels', 3.4);
          }
        },
        onVeilBreak: (isFinal) => {
          audio.playVeilBreak(isFinal);
          if (isFinal) {
            showWhisper('The Sanctuary of the Ovum opens before you.', 4.6);
          }
        },
        onVeilResist: (pushNorm) => {
          protagonist.applyVeilResistance(pushNorm);
          if (gameState.whisperTimer <= 0.2) {
            showWhisper('Hold Click or Space to surge through the veil', 3.2);
          }
        }
      }
    );

    if (worldStatus.nearVeil && gameState.whisperTimer <= 0.1 && gameState.mode === 'playing') {
      showWhisper('Surge through the glowing membrane veil', 2.8);
    }

    const nav = protagonist.update(dt, simTime, input, worldStatus.inAcid);
    rivalSwarm.update(dt, simTime, protagonist.state.pos);

    sharedUniforms.uPlayerPos.value.copy(protagonist.state.pos);
    sharedUniforms.uPlayerGlow.value = protagonist.state.surgeBlend;

    // Smooth biome atmosphere interpolation
    sampleBiomeAtmosphere(protagonist.state.pos, blendedAtmo);
    applyAtmosphereUniforms(blendedAtmo, dt);

    if (blendedAtmo.dominantBiome !== gameState.lastBiomeId && gameState.mode === 'playing') {
      const prev = gameState.lastBiomeId;
      gameState.lastBiomeId = blendedAtmo.dominantBiome;
      const b = BIOMES[blendedAtmo.dominantBiome];
      if (biomeRomanEl) biomeRomanEl.textContent = b.roman;
      if (biomeNameEl) biomeNameEl.textContent = b.name;
      if (prev !== -1) {
        showBiomeBanner(b);
      }
      // Subtle introductory chemotaxis shimmer when entering the branching Cathedrals
      if (blendedAtmo.dominantBiome === 1 && !gameState.autoPulsedBiome1) {
        gameState.autoPulsedBiome1 = true;
        fireChemotaxisPulse();
      }
    }

    // Gentle non-intrusive pulse suggestion if player wanders deeply without moving closer
    if (gameState.mode === 'playing') {
      const dEgg = nav.distToEgg;
      if (dEgg < gameState.bestDistToEgg - 6.0) {
        gameState.bestDistToEgg = dEgg;
        gameState.stagnantTimer = 0;
      } else {
        gameState.stagnantTimer += dt;
        if (gameState.stagnantTimer > 18.0 && !gameState.hintedPulse) {
          gameState.hintedPulse = true;
          showWhisper('Press E or Right-Click to sense the Egg’s call', 5.2);
        }
      }
    }

    // Update Ovum Sanctuary & Fertilization Finale
    const ovumState = ovum.update(dt, simTime, protagonist, input, {
      onDock: () => {
        gameState.mode = 'fertilizing';
        gameState.conceptionDurationSec = gameState.playElapsed;
        if (steerCursor) steerCursor.classList.remove('is-visible');
        if (fuseRingWrap) fuseRingWrap.classList.add('is-visible');
        showWhisper('Hold Click or Space to fuse with the Egg', 6.0);
      },
      onFertilizeProgress: (prog) => {
        if (fuseRingProgress) {
          const circumference = 2 * Math.PI * 52;
          fuseRingProgress.style.strokeDashoffset = String(circumference * (1 - prog));
        }
      },
      onConception: () => {
        audio.playZincSpark();
        if (fuseRingWrap) fuseRingWrap.classList.remove('is-visible');
        if (whisperPrompt) whisperPrompt.classList.remove('is-visible');
        if (hudRoot) hudRoot.classList.remove('is-visible');
        if (mobileControls) mobileControls.classList.remove('is-visible');
      },
      onStartTimelapse: () => {
        enterTimelapseMode();
      }
    });

    // Camera choreography: fluid 3rd-person during labyrinth -> intimate orbit during fertilization!
    if (gameState.mode === 'fertilizing') {
      const orbitAng = simTime * 0.42;
      const side = new THREE.Vector3(-ovumState.contactDir.z, 0.28, ovumState.contactDir.x).normalize();
      const targetCam = protagonist.state.pos.clone()
        .addScaledVector(ovumState.contactDir, 9.5 - ovumState.fertilizeProgress * 2.2)
        .addScaledVector(side, Math.sin(orbitAng) * 5.2 + 3.2);
      camera.position.lerp(targetCam, Math.min(1, dt * 3.0));
      const lookMid = protagonist.state.pos.clone().lerp(OVUM_CENTER, 0.48);
      camera.lookAt(lookMid);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 52 + ovumState.sparkTimer * 8, Math.min(1, dt * 3.0));
      camera.updateProjectionMatrix();
    } else {
      updateGameplayCamera(
        dt,
        simTime,
        nav.forward,
        protagonist.state.surgeBlend,
        gameState.mode === 'intro' ? gameState.introTimer / 1.65 : 1.0
      );
    }

    // Update minimal fluid HUD indicators
    if (vitalityFill) {
      vitalityFill.style.transform = `scaleX(${Math.max(0.03, protagonist.state.vitality).toFixed(3)})`;
      vitalityFill.classList.toggle('is-surging', protagonist.state.surgeBlend > 0.25);
    }
    if (warmthDot) {
      const proximity = THREE.MathUtils.clamp(1.0 - (nav.distToEgg || 400) / 380, 0.08, 1.0);
      const scale = 0.75 + proximity * 0.65 + hbVal * 0.28 * proximity;
      warmthDot.style.transform = `scale(${scale.toFixed(3)})`;
      warmthDot.style.opacity = String((0.35 + proximity * 0.65).toFixed(2));
    }

    // Generative Audio Update
    const speedNorm = THREE.MathUtils.clamp(protagonist.state.vel.length() / 20.0, 0, 1);
    audio.updateGameplay(
      speedNorm,
      protagonist.state.surgeBlend,
      blendedAtmo.heartbeatGain,
      hbPhase,
      ovumState.phase === 'docked' ? ovumState.fertilizeProgress : 0
    );

    // Post-processing parameters
    updateSunScreenProjection();
    fluidPostPass.uniforms.uTime.value = simTime;
    fluidPostPass.uniforms.uSurge.value = protagonist.state.surgeBlend;
    fluidPostPass.uniforms.uGodRayStrength.value = 0.14 + blendedAtmo.heartbeatGain * 0.10;
    fluidPostPass.uniforms.uWhiteFlash.value = ovumState.whiteFlash;
    fluidPostPass.uniforms.uEyelidOpen.value = 1.0;
    fluidPostPass.uniforms.uBlurAmount.value = 0.0;
    fluidPostPass.uniforms.uWarmth.value = ovumState.fertilizeProgress * 0.25;

    composer.render();
    return;
  }

  // =========================================================================
  // MODE 4 & 5: ACT V — REAL-TIME 3D BABY TIMELAPSE, BIRTH & OPENING EYES!
  // =========================================================================
  if (gameState.mode === 'timelapse' || gameState.mode === 'welcome') {
    const res = timelapse.update(dt, simTime, camera, {
      onBirthMoment: () => {
        audio.playBirthOpen();
      },
      onWelcomeToWorld: () => {
        gameState.mode = 'welcome';
        if (statTimeEl) statTimeEl.textContent = formatDuration(gameState.conceptionDurationSec || gameState.playElapsed);
        if (statDistEl) statDistEl.textContent = `${Math.max(410, Math.round(protagonist.state.distanceSwum))} μm`;
        if (statEssenceEl) statEssenceEl.textContent = String(protagonist.state.essenceCount);
        if (creditsOverlay) creditsOverlay.classList.remove('is-visible');
        if (welcomeOverlay) welcomeOverlay.classList.add('is-visible');
      }
    });

    if (res) {
      audio.updateTimelapse(res.elapsed, gameState.prevTimelapseSec);
      gameState.prevTimelapseSec = res.elapsed;

      world.skyDome.visible = false;
      fluidPostPass.uniforms.uTime.value = simTime;
      fluidPostPass.uniforms.uSurge.value = 0.0;
      fluidPostPass.uniforms.uGodRayStrength.value = res.elapsed > 57 ? 0.22 : 0.12;
      fluidPostPass.uniforms.uSunScreenPos.value.set(0.54, 0.62);
      fluidPostPass.uniforms.uWhiteFlash.value = res.whiteFlash;
      fluidPostPass.uniforms.uEyelidOpen.value = res.eyelidOpen;
      fluidPostPass.uniforms.uBlurAmount.value = res.blurAmount;
      fluidPostPass.uniforms.uWarmth.value = res.warmth;

      // Update poetic end-credit chapter overlay
      if (creditsOverlay && gameState.mode === 'timelapse') {
        if (res.activeChapter && res.activeChapter.opacity > 0.02) {
          creditsKicker.textContent = res.activeChapter.kicker;
          creditsTitle.textContent = res.activeChapter.title;
          creditsBody.textContent = res.activeChapter.credit;
          creditsOverlay.style.opacity = res.activeChapter.opacity.toFixed(3);
          creditsOverlay.classList.add('is-visible');
        } else {
          creditsOverlay.style.opacity = '0';
        }
      }
    }

    composer.render();
  }
}

function enterTimelapseMode() {
  gameState.mode = 'timelapse';
  gameState.prevTimelapseSec = 0;
  world.setVisible(false);
  world.skyDome.visible = false;
  rivalSwarm.inst.visible = false;
  protagonist.setVisible(false);
  ovum.group.visible = false;
  if (hudRoot) hudRoot.classList.remove('is-visible');
  if (fuseRingWrap) fuseRingWrap.classList.remove('is-visible');
  if (steerCursor) steerCursor.classList.remove('is-visible');
  timelapse.start();
}

function applyAtmosphereUniforms(atmo, dt) {
  const k = Math.min(1, dt * 2.2);
  sharedUniforms.uFogColor.value.lerp(atmo.fogColor, k);
  sharedUniforms.uFogDensity.value = THREE.MathUtils.lerp(sharedUniforms.uFogDensity.value, atmo.fogDensity, k);
  sharedUniforms.uTissueBase.value.lerp(atmo.tissueBase, k);
  sharedUniforms.uTissueMid.value.lerp(atmo.tissueMid, k);
  sharedUniforms.uTissueSSS.value.lerp(atmo.tissueSSS, k);
  sharedUniforms.uKeyColor.value.lerp(atmo.keyColor, k);
  sharedUniforms.uRimColor.value.lerp(atmo.rimColor, k);
  sharedUniforms.uCausticColor.value.lerp(atmo.causticColor, k);
  sharedUniforms.uCiliaBase.value.lerp(atmo.ciliaBase, k);
  sharedUniforms.uCiliaTip.value.lerp(atmo.ciliaTip, k);

  world.skyMat.uniforms.uZenith.value.lerp(atmo.skyZenith, k);
  world.skyMat.uniforms.uHorizon.value.lerp(atmo.skyHorizon, k);
  world.skyMat.uniforms.uGlow.value.lerp(atmo.skyGlow, k);
  world.hemiLight.color.lerp(atmo.keyColor, k);
  world.hemiLight.groundColor.lerp(atmo.tissueBase, k);
}

function updateSunScreenProjection() {
  sunProjVec.copy(OVUM_CENTER).project(camera);
  if (sunProjVec.z < 1.0) {
    fluidPostPass.uniforms.uSunScreenPos.value.set(
      THREE.MathUtils.clamp(sunProjVec.x * 0.5 + 0.5, 0.1, 0.9),
      THREE.MathUtils.clamp(sunProjVec.y * 0.5 + 0.5, 0.1, 0.9)
    );
  } else {
    fluidPostPass.uniforms.uSunScreenPos.value.set(0.5, 0.62);
  }
}

// ---------------------------------------------------------------------------
// Clean Diagnostic & End-to-End Verification API (zero gameplay impact)
// ---------------------------------------------------------------------------

window.__LIFE__ = {
  getState: () => ({
    mode: gameState.mode,
    biome: BIOMES[blendedAtmo.dominantBiome]?.name,
    pos: protagonist.state.pos.toArray().map((n) => Number(n.toFixed(2))),
    distToEgg: Number(Math.max(0, protagonist.state.pos.distanceTo(OVUM_CENTER) - OVUM_RADIUS).toFixed(2)),
    vitality: Number(protagonist.state.vitality.toFixed(2)),
    essence: protagonist.state.essenceCount,
    playElapsed: Number(gameState.playElapsed.toFixed(2)),
    timelapseElapsed: Number(timelapse.getElapsed().toFixed(2)),
    eyelidOpen: Number(fluidPostPass.uniforms.uEyelidOpen.value.toFixed(2)),
    blurAmount: Number(fluidPostPass.uniforms.uBlurAmount.value.toFixed(2)),
    ovumPhase: ovum.state.phase
  }),
  start: () => startJourney(),
  pulse: () => fireChemotaxisPulse(),
  teleportTo: (x, y, z, yaw = 0, showBanner = true) => {
    protagonist.state.pos.set(x, y, z);
    protagonist.state.yaw = yaw;
    protagonist.state.pitch = 0;
    protagonist.state.vel.set(0, 0, -6);
    protagonist.root.position.set(x, y, z);
    protagonist.wake.reset(protagonist.state.pos);
    camPosSmooth.set(x, y + 2.5, z + 9);
    camLookSmooth.set(x, y, z - 12);
    sampleBiomeAtmosphere(protagonist.state.pos, blendedAtmo);
    applyAtmosphereUniforms(blendedAtmo, 1.0);
    const b = BIOMES[blendedAtmo.dominantBiome];
    gameState.lastBiomeId = b.id;
    if (biomeRomanEl) biomeRomanEl.textContent = b.roman;
    if (biomeNameEl) biomeNameEl.textContent = b.name;
    if (showBanner) {
      showBiomeBanner(b);
    } else if (biomeBanner) {
      biomeBanner.classList.remove('is-visible');
      gameState.bannerTimer = 0;
    }
  },
  teleportNearOvum: () => {
    if (gameState.mode === 'title') startJourney();
    gameState.mode = 'playing';
    titleOverlay.classList.add('is-hidden');
    hudRoot.classList.add('is-visible');
    window.__LIFE__.teleportTo(0, 14, -356, 0, true);
  },
  dockOvum: () => {
    if (gameState.mode === 'title') startJourney();
    gameState.mode = 'playing';
    titleOverlay.classList.add('is-hidden');
    window.__LIFE__.teleportTo(0, 14, -375.5, 0, false);
  },
  seekTimelapse: (sec) => {
    titleOverlay.classList.add('is-hidden');
    if (gameState.mode !== 'timelapse' && gameState.mode !== 'welcome') {
      gameState.conceptionDurationSec = gameState.playElapsed || 248;
      enterTimelapseMode();
    }
    timelapse.seekTo(sec);
    gameState.prevTimelapseSec = Math.max(0, sec - 0.05);
    if (sec < 70) {
      gameState.mode = 'timelapse';
      welcomeOverlay.classList.remove('is-visible');
    }
  },
  restart: () => restartJourney()
};

// Optional deep-link scene preview query param (for QA / direct chapter revisit)
{
  const sceneParam = new URLSearchParams(window.location.search).get('scene');
  if (sceneParam) {
    if (sceneParam === 'dawn') {
      startJourney();
      gameState.mode = 'playing';
    } else if (sceneParam === 'cathedrals') {
      startJourney();
      gameState.mode = 'playing';
      window.__LIFE__.teleportTo(2, 4, -142, 0);
    } else if (sceneParam === 'gorge') {
      startJourney();
      gameState.mode = 'playing';
      window.__LIFE__.teleportTo(-28, 8, -214, 0.2);
    } else if (sceneParam === 'ovum') {
      window.__LIFE__.teleportNearOvum();
    } else if (sceneParam === 'dock') {
      window.__LIFE__.dockOvum();
    } else if (sceneParam === 'mitosis') {
      window.__LIFE__.seekTimelapse(13.5);
    } else if (sceneParam === 'embryo') {
      window.__LIFE__.seekTimelapse(25.0);
    } else if (sceneParam === 'baby') {
      window.__LIFE__.seekTimelapse(39.0);
    } else if (sceneParam === 'birth') {
      window.__LIFE__.seekTimelapse(52.5);
    } else if (sceneParam === 'eyes') {
      window.__LIFE__.seekTimelapse(64.5);
    } else if (sceneParam === 'welcome') {
      window.__LIFE__.seekTimelapse(72.0);
    }
  }
}

requestAnimationFrame(tick);
