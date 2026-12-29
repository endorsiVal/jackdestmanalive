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
} from './labyrinth.js?v=9';
import { createProceduralTextures, CinematicFluidShader } from './shaders.js?v=9';
import { createLabyrinthWorld } from './world.js?v=9';
import { createProtagonist, createRivalSwarm } from './protagonist.js?v=9';
import { createOvumSystem } from './ovum.js?v=9';
import { createTimelapseController } from './timelapse.js?v=10';
import { LifeAudioEngine } from './audio.js?v=9';
import {
  buildSharePayload,
  parseSharedStatsFromUrl,
  applySharedMetaTags,
  renderShareCardCanvas,
  copyTextToClipboard,
  canvasToPngBlob
} from './share.js?v=9';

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
const joystickPad = document.getElementById('joystick-pad');
const joystickKnob = document.getElementById('joystick-knob');
const btnSurge = document.getElementById('btn-surge');
const btnSurgeLabel = document.getElementById('btn-surge-label');
const creditsOverlay = document.getElementById('credits-overlay');
const creditsKicker = document.getElementById('credits-kicker');
const creditsTitle = document.getElementById('credits-title');
const creditsBody = document.getElementById('credits-body');
const act5Dock = document.getElementById('act5-dock');
const act5Widgets = {
  divide: document.getElementById('widget-divide'),
  heartbeat: document.getElementById('widget-heartbeat'),
  kick: document.getElementById('widget-kick'),
  birth: document.getElementById('widget-birth'),
  eyes: document.getElementById('widget-eyes')
};
const btnSplitOrb = document.getElementById('btn-split-orb');
const splitRingFill = document.getElementById('split-ring-fill');
const splitCellCount = document.getElementById('split-cell-count');
const btnHbOrb = document.getElementById('btn-hb-orb');
const hbPulseRing = document.getElementById('hb-pulse-ring');
const hbFeedback = document.getElementById('hb-feedback');
const hbPips = Array.from(document.querySelectorAll('#hb-pips .act5-pip'));
const kickTrack = document.getElementById('kick-track');
const kickFill = document.getElementById('kick-fill');
const kickThumb = document.getElementById('kick-thumb');
const kickTrackLabel = document.getElementById('kick-track-label');
const btnPushOrb = document.getElementById('btn-push-orb');
const pushRingFill = document.getElementById('push-ring-fill');
const pushPct = document.getElementById('push-pct');
const btnBlinkOpen = document.getElementById('btn-blink-open');
const blinkBtnTitle = document.getElementById('blink-btn-title');
const blinkEyeIris = document.getElementById('blink-eye-iris');
const blinkPips = Array.from(document.querySelectorAll('#blink-pips .act5-pip'));
const timescalePill = document.getElementById('timescale-pill');
const timescaleValue = document.getElementById('timescale-value');
const birthChoiceOverlay = document.getElementById('birth-choice-overlay');
const choiceButtons = Array.from(document.querySelectorAll('[data-birth-action]'));
const welcomeOverlay = document.getElementById('welcome-overlay');
const statTimeEl = document.getElementById('stat-time');
const statDistEl = document.getElementById('stat-dist');
const statEssenceEl = document.getElementById('stat-essence');
const statFirstActEl = document.getElementById('stat-first-act');
const btnShareStats = document.getElementById('btn-share-stats');
const btnTryChoice = document.getElementById('btn-try-choice');
const btnLiveAgain = document.getElementById('btn-live-again');
const shareModal = document.getElementById('share-modal');
const btnShareClose = document.getElementById('btn-share-close');
const shareCardCanvas = document.getElementById('share-card-canvas');
const shareUrlInput = document.getElementById('share-url-input');
const btnCopyShareLink = document.getElementById('btn-copy-share-link');
const btnCopyEmbedCode = document.getElementById('btn-copy-embed-code');
const btnDownloadCard = document.getElementById('btn-download-card');
const btnNativeShare = document.getElementById('btn-native-share');
const shareToast = document.getElementById('share-toast');
const sharedRunOverlay = document.getElementById('shared-run-overlay');
const sharedActBadge = document.getElementById('shared-act-badge');
const sharedActDot = document.getElementById('shared-act-dot');
const sharedActLabel = document.getElementById('shared-act-label');
const sharedStatTime = document.getElementById('shared-stat-time');
const sharedStatDist = document.getElementById('shared-stat-dist');
const sharedStatEssence = document.getElementById('shared-stat-essence');
const sharedStatAct = document.getElementById('shared-stat-act');
const btnPlayShared = document.getElementById('btn-play-shared');
const btnOpenFullscreen = document.getElementById('btn-open-fullscreen');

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
// Unified Simple Input Controller (Virtual Joystick + Surge Pad + Keyboard + Gamepad)
// ---------------------------------------------------------------------------

const keys = new Set();
const inputState = {
  joyActive: false,
  joyPointerId: null,
  joyX: 0,
  joyY: 0,
  knobVisualX: 0,
  knobVisualY: 0,
  surgeBtnDown: false,
  canvasLeftDown: false,
  steerX: 0,
  steerY: 0,
  throttle: 0,
  surge: false
};

function updateJoystickFromPointer(clientX, clientY) {
  if (!joystickPad) return;
  const rect = joystickPad.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  const maxRadius = rect.width * 0.36;

  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  const clamped = Math.min(dist, maxRadius);
  const angle = Math.atan2(dy, dx);

  const normX = maxRadius > 0 ? (Math.cos(angle) * clamped) / maxRadius : 0;
  const normY = maxRadius > 0 ? -(Math.sin(angle) * clamped) / maxRadius : 0;

  inputState.joyX = THREE.MathUtils.clamp(normX, -1, 1);
  inputState.joyY = THREE.MathUtils.clamp(normY, -1, 1);
  if (joystickPad) {
    joystickPad.setAttribute(
      'aria-valuetext',
      `Horizontal ${Math.round(inputState.joyX * 100)}%, Vertical ${Math.round(inputState.joyY * 100)}%`
    );
  }
}

function resetJoystick() {
  inputState.joyActive = false;
  inputState.joyPointerId = null;
  inputState.joyX = 0;
  inputState.joyY = 0;
  if (joystickPad) {
    joystickPad.classList.remove('is-active');
    joystickPad.setAttribute('aria-valuetext', 'Centered');
  }
}

function isPlayableInputMode() {
  return gameState.mode === 'intro' || gameState.mode === 'playing' || gameState.mode === 'fertilizing';
}

if (joystickPad) {
  const startJoy = (e) => {
    if (!isPlayableInputMode()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    inputState.joyActive = true;
    inputState.joyPointerId = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    joystickPad.classList.add('is-active');
    updateJoystickFromPointer(e.clientX, e.clientY);
  };
  joystickPad.addEventListener('pointerdown', startJoy);

  window.addEventListener('pointermove', (e) => {
    if (!inputState.joyActive) return;
    const id = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    if (inputState.joyPointerId !== null && id !== inputState.joyPointerId) return;
    updateJoystickFromPointer(e.clientX, e.clientY);
  }, { passive: true });

  const endJoy = (e) => {
    if (!inputState.joyActive) return;
    const id = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    if (inputState.joyPointerId !== null && id !== inputState.joyPointerId) return;
    resetJoystick();
  };
  window.addEventListener('pointerup', endJoy);
  window.addEventListener('pointercancel', endJoy);
}

if (btnSurge) {
  let surgePointerId = null;
  btnSurge.addEventListener('pointerdown', (e) => {
    if (!isPlayableInputMode()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    surgePointerId = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    inputState.surgeBtnDown = true;
    btnSurge.classList.add('is-active');
  });

  const stopSurgeBtn = (e) => {
    if (!inputState.surgeBtnDown) return;
    const id = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    if (surgePointerId !== null && id !== surgePointerId) return;
    surgePointerId = null;
    inputState.surgeBtnDown = false;
    btnSurge.classList.remove('is-active');
  };
  window.addEventListener('pointerup', stopSurgeBtn);
  window.addEventListener('pointercancel', stopSurgeBtn);
}

const act5Input = {
  kickDragging: false,
  kickPointerId: null,
  pushPointerDown: false,
  pushPointerId: null,
  pushKeyDown: false
};

function syncPushHeld() {
  const held = act5Input.pushPointerDown || act5Input.pushKeyDown;
  timelapse.setPushHeld(held);
  if (btnPushOrb) btnPushOrb.classList.toggle('is-holding', held);
}

function resetAct5Input() {
  act5Input.kickDragging = false;
  act5Input.kickPointerId = null;
  act5Input.pushPointerDown = false;
  act5Input.pushPointerId = null;
  act5Input.pushKeyDown = false;
  timelapse.setPushHeld(false);
  if (kickTrack) kickTrack.classList.remove('is-dragging');
  if (btnPushOrb) btnPushOrb.classList.remove('is-holding');
}

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    if (isPlayableInputMode() || gameState.mode === 'timelapse') e.preventDefault();
  }
  keys.add(code);

  // Act V varied micro-interactions & 0.001x first-person choice hotkeys
  if (gameState.mode === 'timelapse') {
    const cPhase = timelapse.getChoicePhase();
    if (cPhase === 'choosing' || cPhase === 'slowing') {
      if (code === 'Digit1' || code === 'Numpad1') {
        handleBirthActionChoice('cry');
        return;
      }
      if (code === 'Digit2' || code === 'Numpad2') {
        handleBirthActionChoice('shit');
        return;
      }
      if (code === 'Digit3' || code === 'Numpad3') {
        handleBirthActionChoice('piss');
        return;
      }
    } else {
      const gate = timelapse.getPendingGate();
      if (gate) {
        if (gate.id === 'birth' && (code === 'Space' || code === 'Enter')) {
          audio.unlock();
          act5Input.pushKeyDown = true;
          syncPushHeld();
          return;
        }
        if (!e.repeat) {
          if (gate.id === 'divide' && (code === 'Space' || code === 'Enter')) {
            handleSplitTap();
            return;
          }
          if (gate.id === 'heartbeat' && (code === 'Space' || code === 'Enter')) {
            handleHeartbeatTap();
            return;
          }
          if (gate.id === 'kick' && (code === 'Space' || code === 'Enter' || code === 'ArrowRight')) {
            handleKickComplete();
            return;
          }
          if (gate.id === 'eyes' && (code === 'Space' || code === 'Enter' || code === 'ArrowUp')) {
            handleBlinkTap();
            return;
          }
        }
      }
    }
  }

  if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
    if (gameState.mode === 'playing' && !gameState.paused) {
      fireChemotaxisPulse();
    }
  } else if (code === 'KeyM') {
    toggleMuteUI();
  } else if (code === 'Escape' || code === 'KeyP') {
    if (shareModal && shareModal.classList.contains('is-visible')) {
      closeShareModal();
    } else if (gameState.mode === 'playing') {
      toggleHelpModal();
    }
  } else if (code === 'Enter' && gameState.mode === 'title') {
    if (sharedRunOverlay && sharedRunOverlay.classList.contains('is-visible')) {
      sharedRunOverlay.classList.remove('is-visible');
    }
    startJourney();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if ((e.code === 'Space' || e.code === 'Enter') && act5Input.pushKeyDown) {
    act5Input.pushKeyDown = false;
    syncPushHeld();
  }
});

window.addEventListener('blur', () => {
  keys.clear();
  resetJoystick();
  resetAct5Input();
  inputState.surgeBtnDown = false;
  inputState.canvasLeftDown = false;
  if (btnSurge) btnSurge.classList.remove('is-active');
});

// Direct canvas hold also surges/fuses cleanly; right-click pulses chemotaxis
canvas.addEventListener('pointerdown', (e) => {
  if (!isPlayableInputMode()) return;
  audio.unlock();
  if (e.button === 0) {
    inputState.canvasLeftDown = true;
  } else if (e.button === 2 && gameState.mode === 'playing') {
    fireChemotaxisPulse();
  }
});

window.addEventListener('pointerup', (e) => {
  if (e.button === 0) inputState.canvasLeftDown = false;
});

canvas.addEventListener('contextmenu', (e) => {
  if (gameState.mode === 'playing' || gameState.mode === 'fertilizing') {
    e.preventDefault();
  }
});

function applySoftCurve(val, deadzone = 0.11, exponent = 1.45) {
  const mag = Math.abs(val);
  if (mag <= deadzone) return 0;
  const scaled = (mag - deadzone) / (1 - deadzone);
  return Math.sign(val) * Math.pow(scaled, exponent);
}

function sampleUnifiedInput(dt = 0.016) {
  let rawX = 0;
  let rawY = 0;
  let throttle = 0;
  let surge = inputState.surgeBtnDown || inputState.canvasLeftDown || keys.has('Space');

  // 1. Virtual Joystick (Mouse drag or Touch drag) — calm nonlinear precision curve!
  if (inputState.joyActive) {
    rawX = applySoftCurve(inputState.joyX, 0.11, 1.45);
    rawY = applySoftCurve(inputState.joyY, 0.11, 1.45);
    const mag = Math.hypot(inputState.joyX, inputState.joyY);
    if (mag > 0.12) {
      throttle = THREE.MathUtils.lerp(0.25, 0.72, Math.min(1, mag));
    }
  }

  // 2. Keyboard Controls (identical to virtual joystick: WASD / Arrows steer up, down, left, right!)
  const keyLeft = keys.has('KeyA') || keys.has('ArrowLeft');
  const keyRight = keys.has('KeyD') || keys.has('ArrowRight');
  const keyPitchUp = keys.has('KeyW') || keys.has('ArrowUp') || keys.has('KeyR') || keys.has('KeyQ') || keys.has('PageUp');
  const keyPitchDown = keys.has('KeyS') || keys.has('ArrowDown') || keys.has('KeyF') || keys.has('KeyZ') || keys.has('PageDown');

  let kbX = 0;
  let kbY = 0;
  if (keyLeft) kbX -= 0.78;
  if (keyRight) kbX += 0.78;
  if (keyPitchUp) kbY += 0.78;
  if (keyPitchDown) kbY -= 0.78;

  if (!inputState.joyActive && (kbX !== 0 || kbY !== 0)) {
    rawX = kbX;
    rawY = kbY;
    const kbMag = Math.min(1, Math.hypot(kbX, kbY));
    throttle = Math.max(throttle, THREE.MathUtils.lerp(0.25, 0.72, kbMag));
  }

  // 3. Gamepad support
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad) continue;
    const gx = applySoftCurve(pad.axes[0] || 0, 0.16, 1.45);
    const gy = applySoftCurve(-(pad.axes[1] || 0), 0.16, 1.45);
    if (gx !== 0 || gy !== 0) {
      rawX = gx;
      rawY = gy;
      throttle = Math.max(throttle, 0.65);
    }
    if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) surge = true;
    if (pad.buttons[2]?.pressed || pad.buttons[4]?.pressed) fireChemotaxisPulse();
    break;
  }

  inputState.steerX = THREE.MathUtils.clamp(rawX, -1, 1);
  inputState.steerY = THREE.MathUtils.clamp(rawY, -1, 1);
  inputState.throttle = THREE.MathUtils.clamp(throttle, -1, 1);
  inputState.surge = surge;

  // Smoothly animate the visible joystick knob to reflect drag OR keyboard steering!
  if (joystickKnob && joystickPad) {
    const targetVisX = inputState.joyActive ? inputState.joyX : inputState.steerX;
    const targetVisY = inputState.joyActive ? inputState.joyY : inputState.steerY;
    const rate = Math.min(1, dt * (inputState.joyActive ? 24 : 12));
    inputState.knobVisualX += (targetVisX - inputState.knobVisualX) * rate;
    inputState.knobVisualY += (targetVisY - inputState.knobVisualY) * rate;
    const maxOffset = (joystickPad.clientWidth || 124) * 0.34;
    const px = inputState.knobVisualX * maxOffset;
    const py = -inputState.knobVisualY * maxOffset;
    joystickKnob.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
  }

  // Sync Surge button highlight when Space or Canvas hold is active
  if (btnSurge) {
    btnSurge.classList.toggle('is-active', surge);
  }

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
  if (next) resetJoystick();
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
  if (btnSurgeLabel) btnSurgeLabel.textContent = 'Surge';
  titleOverlay.classList.add('is-hidden');
  hudRoot.classList.add('is-visible');
  showBiomeBanner(BIOMES[0]);
  const introHint = window.innerWidth <= 720
    ? 'Drag joystick to steer · Hold Surge to boost'
    : 'Drag joystick or WASD to steer · Hold Surge or Space';
  showWhisper(introHint, 7.5);
}

function restartJourney() {
  audio.unlock();
  world.reset();
  resetJoystick();
  resetAct5Input();
  closeShareModal();

  timelapse.stop();
  protagonist.reset();
  ovum.reset();

  fluidPostPass.uniforms.uEyelidOpen.value = 1.0;
  fluidPostPass.uniforms.uBlurAmount.value = 0.0;
  fluidPostPass.uniforms.uWhiteFlash.value = 0.0;
  fluidPostPass.uniforms.uWarmth.value = 0.0;
  fluidPostPass.uniforms.uTimeSlow.value = 0.0;
  fluidPostPass.uniforms.uGodRayStrength.value = 0.16;

  welcomeOverlay.classList.remove('is-visible');
  creditsOverlay.classList.remove('is-visible');
  fuseRingWrap.classList.remove('is-visible');
  if (act5Dock) act5Dock.classList.remove('is-visible');
  if (timescalePill) timescalePill.classList.remove('is-visible');
  if (birthChoiceOverlay) birthChoiceOverlay.classList.remove('is-visible');
  hudRoot.classList.add('is-visible');
  if (btnSurgeLabel) btnSurgeLabel.textContent = 'Surge';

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
  const restartHint = window.innerWidth <= 720
    ? 'Drag joystick to steer · Hold Surge to boost'
    : 'Drag joystick or WASD to steer · Hold Surge or Space';
  showWhisper(restartHint, 6.5);
}

// ---------------------------------------------------------------------------
// Act V: 5 Varied Micro-Interaction Handlers (Touch, Mouse & Keyboard)
// ---------------------------------------------------------------------------

function flashPopClass(el) {
  if (!el) return;
  el.classList.remove('is-popping');
  void el.offsetWidth;
  el.classList.add('is-popping');
  setTimeout(() => el.classList.remove('is-popping'), 130);
}

function handleSplitTap() {
  if (gameState.mode !== 'timelapse') return null;
  audio.unlock();
  const r = timelapse.tapDivide();
  if (r) {
    audio.playSplitTap(r.step);
    flashPopClass(btnSplitOrb);
  }
  return r;
}

function handleHeartbeatTap() {
  if (gameState.mode !== 'timelapse') return null;
  audio.unlock();
  const r = timelapse.tapHeartbeat();
  if (r) {
    audio.playHeartbeatTap(r.step, r.isPure);
    flashPopClass(btnHbOrb);
  }
  return r;
}

function renderKickSlider(progress) {
  if (!kickTrack || !kickThumb || !kickFill) return;
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  const trackW = kickTrack.clientWidth || 300;
  const thumbW = kickThumb.clientWidth || 56;
  const maxTravel = Math.max(20, trackW - thumbW - 10);
  kickThumb.style.transform = `translate3d(${(p * maxTravel).toFixed(1)}px, 0, 0)`;
  kickFill.style.width = `${Math.round(14 + p * 86)}%`;
  kickTrack.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  if (kickTrackLabel) {
    kickTrackLabel.style.opacity = String(Math.max(0.15, 1.0 - p * 1.1).toFixed(2));
  }
}

function handleKickComplete() {
  if (gameState.mode !== 'timelapse') return null;
  audio.unlock();
  const r = timelapse.triggerKick();
  if (r && r.completed) {
    act5Input.kickDragging = false;
    act5Input.kickPointerId = null;
    if (kickTrack) kickTrack.classList.remove('is-dragging');
    renderKickSlider(1.0);
    audio.playKickBoom();
  }
  return r;
}

function handleBlinkTap() {
  if (gameState.mode !== 'timelapse') return null;
  audio.unlock();
  const r = timelapse.tapBlinkOpen();
  if (r) {
    audio.playBlinkOpen(r.step);
  }
  return r;
}

function handlePhaseGateTrigger() {
  if (gameState.mode !== 'timelapse') return null;
  audio.unlock();
  const res = timelapse.triggerPhaseGate();
  if (res) {
    if (res.id === 'divide') audio.playSplitTap(res.step || 4);
    else if (res.id === 'heartbeat') audio.playHeartbeatTap(res.step || 3, res.isPure !== false);
    else if (res.id === 'kick') audio.playKickBoom();
    else if (res.id === 'birth') audio.playBirthOpen();
    else if (res.id === 'eyes') audio.playBlinkOpen(res.step || 2);
  }
  return res;
}

// Widget 1: Tap-to-Split Orb
if (btnSplitOrb) {
  btnSplitOrb.addEventListener('click', handleSplitTap);
}

// Widget 2: Rhythm Heartbeat Orb
if (btnHbOrb) {
  btnHbOrb.addEventListener('click', handleHeartbeatTap);
}

// Widget 3: Elastic Swipe-to-Kick Track (window-tracked Pointer Events — zero pointer capture drop!)
if (kickTrack) {
  const updateKickFromPointer = (clientX) => {
    const rect = kickTrack.getBoundingClientRect();
    const thumbW = (kickThumb && kickThumb.clientWidth) || 56;
    const travel = Math.max(24, rect.width - thumbW - 10);
    const p = THREE.MathUtils.clamp((clientX - rect.left - thumbW * 0.5 - 5) / travel, 0, 1);
    renderKickSlider(p);
    const r = timelapse.setSwipeProgress(p);
    if (r && r.completed) {
      act5Input.kickDragging = false;
      act5Input.kickPointerId = null;
      kickTrack.classList.remove('is-dragging');
      audio.playKickBoom();
    }
  };

  kickTrack.addEventListener('pointerdown', (e) => {
    if (gameState.mode !== 'timelapse') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const gate = timelapse.getPendingGate();
    if (!gate || gate.id !== 'kick') return;
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    act5Input.kickDragging = true;
    act5Input.kickPointerId = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    kickTrack.classList.add('is-dragging');
    updateKickFromPointer(e.clientX);
  });

  window.addEventListener('pointermove', (e) => {
    if (!act5Input.kickDragging) return;
    const id = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    if (act5Input.kickPointerId !== null && id !== act5Input.kickPointerId) return;
    updateKickFromPointer(e.clientX);
  }, { passive: true });

  const endKickDrag = (e) => {
    if (!act5Input.kickDragging) return;
    const id = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    if (act5Input.kickPointerId !== null && id !== act5Input.kickPointerId) return;
    act5Input.kickDragging = false;
    act5Input.kickPointerId = null;
    kickTrack.classList.remove('is-dragging');
    // Spring back gently if released before threshold
    timelapse.setSwipeProgress(0);
    renderKickSlider(0);
  };
  window.addEventListener('pointerup', endKickDrag);
  window.addEventListener('pointercancel', endKickDrag);
}

// Widget 4: Hold-to-Push Aurora Warp Orb (window-tracked Pointer Events)
if (btnPushOrb) {
  btnPushOrb.addEventListener('pointerdown', (e) => {
    if (gameState.mode !== 'timelapse') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const gate = timelapse.getPendingGate();
    if (!gate || gate.id !== 'birth') return;
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    act5Input.pushPointerDown = true;
    act5Input.pushPointerId = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    syncPushHeld();
  });

  const stopPushHold = (e) => {
    if (!act5Input.pushPointerDown) return;
    const id = e.pointerType === 'mouse' ? 'mouse' : e.pointerId;
    if (act5Input.pushPointerId !== null && id !== act5Input.pushPointerId) return;
    act5Input.pushPointerDown = false;
    act5Input.pushPointerId = null;
    syncPushHeld();
  };
  window.addEventListener('pointerup', stopPushHold);
  window.addEventListener('pointercancel', stopPushHold);
}

// Widget 5: Double-Blink Eyelid Reveal
if (btnBlinkOpen) {
  btnBlinkOpen.addEventListener('click', handleBlinkTap);
}

function handleBirthActionChoice(kind) {
  if (gameState.mode !== 'timelapse') return;
  audio.unlock();
  if (!timelapse.selectBirthAction(kind)) return;
  if (birthChoiceOverlay) birthChoiceOverlay.classList.remove('is-visible');
  audio.playTimeResume();
  if (kind === 'cry') {
    audio.playBabyCry();
  } else if (kind === 'shit') {
    audio.playBabyShit();
  } else if (kind === 'piss') {
    audio.playBabyPiss();
  }
}

function rewindToBirthChoice() {
  audio.unlock();
  if (welcomeOverlay) welcomeOverlay.classList.remove('is-visible');
  if (creditsOverlay) creditsOverlay.classList.remove('is-visible');
  gameState.mode = 'timelapse';
  timelapse.rewindToChoice();
  audio.playTimeSlow();
}

if (btnBegin) btnBegin.addEventListener('click', startJourney);
if (btnPulse) btnPulse.addEventListener('click', () => { audio.unlock(); fireChemotaxisPulse(); });
if (btnMute) btnMute.addEventListener('click', () => { audio.unlock(); toggleMuteUI(); });
if (btnHelp) btnHelp.addEventListener('click', () => toggleHelpModal());
if (btnHelpClose) btnHelpClose.addEventListener('click', () => toggleHelpModal(false));
choiceButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const kind = btn.getAttribute('data-birth-action');
    if (kind) handleBirthActionChoice(kind);
  });
});
if (btnTryChoice) btnTryChoice.addEventListener('click', rewindToBirthChoice);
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
    const input = sampleUnifiedInput(dt);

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
            showWhisper('Hold Surge or Space to break through the veil', 3.2);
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
          showWhisper('Press E or tap Sense to feel the Egg’s call', 5.2);
        }
      }
    }

    // Update Ovum Sanctuary & Fertilization Finale
    const ovumState = ovum.update(dt, simTime, protagonist, input, {
      onDock: () => {
        gameState.mode = 'fertilizing';
        gameState.conceptionDurationSec = gameState.playElapsed;
        resetJoystick();
        if (btnSurgeLabel) btnSurgeLabel.textContent = 'Fuse';
        if (fuseRingWrap) fuseRingWrap.classList.add('is-visible');
        showWhisper('Hold Fuse or Space to unite with the Egg', 6.0);
      },
      onFertilizeProgress: (prog) => {
        if (fuseRingProgress) {
          const circumference = 2 * Math.PI * 52;
          fuseRingProgress.style.strokeDashoffset = String(circumference * (1 - prog));
        }
      },
      onConception: () => {
        audio.playZincSpark();
        resetJoystick();
        if (fuseRingWrap) fuseRingWrap.classList.remove('is-visible');
        if (whisperPrompt) whisperPrompt.classList.remove('is-visible');
        if (hudRoot) hudRoot.classList.remove('is-visible');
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
    fluidPostPass.uniforms.uTimeSlow.value = 0.0;

    composer.render();
    return;
  }

  // =========================================================================
  // MODE 4 & 5: ACT V — INTERACTIVE 3D TIMELAPSE, 0.001x CHOICE & BIRTH POV!
  // =========================================================================
  if (gameState.mode === 'timelapse' || gameState.mode === 'welcome') {
    const timelapseDt = Math.min(0.16, Math.max(0.001, rawDt));
    const res = timelapse.update(timelapseDt, simTime, camera, {
      onPushComplete: () => {
        resetAct5Input();
        audio.updatePushAudio(0, false);
        audio.playBirthOpen();
      },
      onBirthMoment: () => {
        audio.playBirthOpen();
      },
      onEnterBulletTime: () => {
        audio.playTimeSlow();
      },
      onWelcomeToWorld: (firstAct) => {
        gameState.mode = 'welcome';
        const runStats = captureFinalRunStats(firstAct);
        if (statTimeEl) statTimeEl.textContent = formatDuration(runStats.timeSec);
        if (statDistEl) statDistEl.textContent = `${runStats.distanceUm} μm`;
        if (statEssenceEl) statEssenceEl.textContent = String(runStats.essence);
        if (statFirstActEl) {
          const labelMap = { cry: 'Cried', shit: 'Shat', piss: 'Pissed' };
          statFirstActEl.textContent = labelMap[runStats.action] || 'Cried';
        }
        if (creditsOverlay) creditsOverlay.classList.remove('is-visible');
        if (act5Dock) act5Dock.classList.remove('is-visible');
        if (timescalePill) timescalePill.classList.remove('is-visible');
        if (birthChoiceOverlay) birthChoiceOverlay.classList.remove('is-visible');
        if (welcomeOverlay) welcomeOverlay.classList.add('is-visible');
      }
    });

    if (res) {
      audio.updateTimelapse(res.elapsed, gameState.prevTimelapseSec, res.timeScale);
      audio.updatePushAudio(res.gateState?.pushCharge || 0, Boolean(res.gateState?.pushHeld));
      gameState.prevTimelapseSec = res.elapsed;

      world.skyDome.visible = false;
      fluidPostPass.uniforms.uTime.value = simTime;
      fluidPostPass.uniforms.uSurge.value = 0.0;
      fluidPostPass.uniforms.uGodRayStrength.value = res.elapsed > 20.6 ? 0.06 : 0.14;
      fluidPostPass.uniforms.uSunScreenPos.value.set(0.54, 0.62);
      fluidPostPass.uniforms.uWhiteFlash.value = res.whiteFlash;
      fluidPostPass.uniforms.uEyelidOpen.value = res.eyelidOpen;
      fluidPostPass.uniforms.uBlurAmount.value = res.blurAmount;
      fluidPostPass.uniforms.uWarmth.value = res.warmth;
      fluidPostPass.uniforms.uTimeSlow.value = res.slowIntensity;

      // 1. Update Varied Tactile Act V Micro-Interaction Dock
      if (act5Dock) {
        const activeGateId = res.pendingGate && gameState.mode === 'timelapse' ? res.pendingGate.id : null;
        act5Dock.classList.toggle('is-visible', Boolean(activeGateId));
        for (const [id, widgetEl] of Object.entries(act5Widgets)) {
          if (widgetEl) widgetEl.classList.toggle('is-active', id === activeGateId);
        }

        const gs = res.gateState;
        if (activeGateId === 'divide' && gs) {
          const circ = 314.159;
          if (splitRingFill) {
            splitRingFill.style.strokeDashoffset = String((circ * (1 - gs.splitCount / gs.splitTarget)).toFixed(2));
          }
          if (splitCellCount) {
            const labels = ['1 Cell', '2 Cells', '4 Cells', '16 Cells', '32 Cells'];
            splitCellCount.textContent = labels[Math.min(4, gs.splitCount)] || '1 Cell';
          }
        } else if (activeGateId === 'heartbeat' && gs) {
          if (hbPulseRing) {
            // Contracts from 1.52 -> 1.00 right on the golden halo at rhythmPhase = 0.52!
            const ringScale = Math.max(0.54, 1.52 - gs.rhythmPhase * 1.0);
            const ringOpacity = gs.rhythmPhase < 0.85
              ? Math.min(1, gs.rhythmPhase * 5.0)
              : Math.max(0, (1.0 - gs.rhythmPhase) / 0.15);
            const isSweet = Math.abs(gs.rhythmPhase - 0.52) < 0.28;
            hbPulseRing.style.transform = `scale(${ringScale.toFixed(3)})`;
            hbPulseRing.style.opacity = ringOpacity.toFixed(2);
            hbPulseRing.classList.toggle('is-sweet', isSweet);
          }
          hbPips.forEach((pip, idx) => pip.classList.toggle('is-lit', idx < gs.beatCount));
          if (hbFeedback) {
            hbFeedback.textContent = gs.lastBeatQuality || '';
            hbFeedback.classList.toggle('is-visible', Boolean(gs.lastBeatQuality));
          }
        } else if (activeGateId === 'kick' && gs && !act5Input.kickDragging) {
          renderKickSlider(gs.kickCoil);
        } else if (activeGateId === 'birth' && gs) {
          const circ = 314.159;
          if (pushRingFill) {
            pushRingFill.style.strokeDashoffset = String((circ * (1 - gs.pushCharge)).toFixed(2));
          }
          if (pushPct) {
            pushPct.textContent = gs.pushCharge > 0.03 ? `${Math.round(gs.pushCharge * 100)}%` : 'HOLD';
          }
          if (btnPushOrb) {
            btnPushOrb.classList.toggle('is-holding', Boolean(gs.pushHeld));
          }
        } else if (activeGateId === 'eyes' && gs) {
          blinkPips.forEach((pip, idx) => pip.classList.toggle('is-lit', idx < gs.blinkCount));
          if (blinkBtnTitle) {
            blinkBtnTitle.textContent = gs.blinkCount === 0 ? 'Blink Open' : 'One More Blink';
          }
          if (blinkEyeIris) {
            const irisScale = 0.55 + gs.blinkCount * 0.38;
            blinkEyeIris.style.transform = `scale(${irisScale.toFixed(2)})`;
          }
        }
      }

      // 2. Update 0.001x Bullet-Time Telemetry Indicator
      if (timescalePill) {
        const showSlow =
          gameState.mode === 'timelapse' &&
          (res.choicePhase === 'slowing' ||
            res.choicePhase === 'choosing' ||
            (res.choicePhase === 'acting' && res.actionTimer < 0.65));
        timescalePill.classList.toggle('is-visible', showSlow);
        if (showSlow && timescaleValue) {
          timescaleValue.textContent = `${res.timeScale.toFixed(3)}×`;
        }
      }

      // 3. Update First-Person Choice Overlay (Cry / Shit / Piss)
      if (birthChoiceOverlay) {
        const showChoice = gameState.mode === 'timelapse' && res.choicePhase === 'choosing';
        birthChoiceOverlay.classList.toggle('is-visible', showChoice);
      }

      // 4. Update vibrant top-zone chapter & First-Act caption overlay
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
  resetJoystick();
  resetAct5Input();
  closeShareModal();
  world.setVisible(false);
  world.skyDome.visible = false;
  rivalSwarm.inst.visible = false;
  protagonist.setVisible(false);
  ovum.group.visible = false;
  if (hudRoot) hudRoot.classList.remove('is-visible');
  if (fuseRingWrap) fuseRingWrap.classList.remove('is-visible');
  if (act5Dock) act5Dock.classList.remove('is-visible');
  if (timescalePill) timescalePill.classList.remove('is-visible');
  if (birthChoiceOverlay) birthChoiceOverlay.classList.remove('is-visible');
  timelapse.start();
}

// ---------------------------------------------------------------------------
// Shareable Accomplishment Stats Card & Incoming Shared Embed Controller
// ---------------------------------------------------------------------------

let lastRunStats = { timeSec: 222, distanceUm: 480, essence: 0, action: 'cry' };
let activeSharePayload = null;
let shareToastTimer = null;

function captureFinalRunStats(firstAct) {
  lastRunStats = {
    timeSec: Math.max(1, Math.round(gameState.conceptionDurationSec || gameState.playElapsed || 222)),
    distanceUm: Math.max(410, Math.round(protagonist.state.distanceSwum || 480)),
    essence: Math.max(0, Math.round(protagonist.state.essenceCount || 0)),
    action: firstAct || timelapse.getSelectedAction() || 'cry'
  };
  return lastRunStats;
}

function showShareToast(msg) {
  if (!shareToast) return;
  shareToast.textContent = msg;
  shareToast.classList.add('is-visible');
  if (shareToastTimer) clearTimeout(shareToastTimer);
  shareToastTimer = setTimeout(() => {
    shareToast.classList.remove('is-visible');
  }, 2800);
}

function openShareModal() {
  audio.unlock();
  activeSharePayload = buildSharePayload(lastRunStats);
  if (shareCardCanvas) {
    renderShareCardCanvas(shareCardCanvas, activeSharePayload.stats);
  }
  if (shareUrlInput) {
    shareUrlInput.value = activeSharePayload.shareUrl;
  }
  if (btnNativeShare) {
    btnNativeShare.hidden = typeof navigator.share !== 'function';
  }
  if (shareModal) {
    shareModal.classList.add('is-visible');
    shareModal.setAttribute('aria-hidden', 'false');
  }
}

function closeShareModal() {
  if (!shareModal) return;
  shareModal.classList.remove('is-visible');
  shareModal.setAttribute('aria-hidden', 'true');
}

if (btnShareStats) btnShareStats.addEventListener('click', openShareModal);
if (btnShareClose) btnShareClose.addEventListener('click', closeShareModal);
if (shareModal) {
  shareModal.addEventListener('click', (e) => {
    if (e.target === shareModal) closeShareModal();
  });
}

if (btnCopyShareLink) {
  btnCopyShareLink.addEventListener('click', async () => {
    if (!activeSharePayload) activeSharePayload = buildSharePayload(lastRunStats);
    const ok = await copyTextToClipboard(activeSharePayload.shareUrl);
    showShareToast(ok ? 'Share link copied! Send it so friends can see your stats & play.' : 'Select the link above to copy.');
  });
}

if (btnCopyEmbedCode) {
  btnCopyEmbedCode.addEventListener('click', async () => {
    if (!activeSharePayload) activeSharePayload = buildSharePayload(lastRunStats);
    const ok = await copyTextToClipboard(activeSharePayload.embedCode);
    showShareToast(ok ? 'Embed <iframe> copied! Paste onto any webpage.' : 'Unable to copy automatically.');
  });
}

if (btnDownloadCard) {
  btnDownloadCard.addEventListener('click', async () => {
    if (!shareCardCanvas) return;
    if (!activeSharePayload) activeSharePayload = buildSharePayload(lastRunStats);
    renderShareCardCanvas(shareCardCanvas, activeSharePayload.stats);
    const blob = await canvasToPngBlob(shareCardCanvas);
    if (!blob) {
      showShareToast('Could not export card image.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `life-beginning-${activeSharePayload.stats.action}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showShareToast('Accomplishment stats card saved as PNG!');
  });
}

if (btnNativeShare) {
  btnNativeShare.addEventListener('click', async () => {
    if (typeof navigator.share !== 'function') return;
    if (!activeSharePayload) activeSharePayload = buildSharePayload(lastRunStats);
    try {
      const blob = shareCardCanvas ? await canvasToPngBlob(shareCardCanvas) : null;
      const file = blob ? new File([blob], 'life-beginning-stats.png', { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: activeSharePayload.shareTitle,
          text: activeSharePayload.shareText,
          url: activeSharePayload.shareUrl,
          files: [file]
        });
      } else {
        await navigator.share({
          title: activeSharePayload.shareTitle,
          text: activeSharePayload.shareText,
          url: activeSharePayload.shareUrl
        });
      }
      showShareToast('Shared your beginning!');
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        const ok = await copyTextToClipboard(activeSharePayload.shareUrl);
        if (ok) showShareToast('Share link copied to clipboard!');
      }
    }
  });
}

if (btnPlayShared) {
  btnPlayShared.addEventListener('click', () => {
    if (sharedRunOverlay) sharedRunOverlay.classList.remove('is-visible');
    startJourney();
  });
}

function showIncomingSharedCard(sharedRun) {
  if (!sharedRun || !sharedRunOverlay) return;
  applySharedMetaTags(sharedRun);
  if (sharedRun.isEmbed) {
    document.body.classList.add('is-embed-mode');
  }
  if (sharedStatTime) sharedStatTime.textContent = sharedRun.timeLabel;
  if (sharedStatDist) sharedStatDist.textContent = sharedRun.distanceLabel;
  if (sharedStatEssence) sharedStatEssence.textContent = String(sharedRun.essence);
  if (sharedStatAct) {
    sharedStatAct.textContent = sharedRun.pastLabel;
    sharedStatAct.style.color = sharedRun.accent;
  }
  if (sharedActLabel) {
    sharedActLabel.textContent = `First Act · ${sharedRun.pastLabel} — ${sharedRun.headline}`;
  }
  if (sharedActDot) {
    sharedActDot.style.background = sharedRun.accent;
    sharedActDot.style.color = sharedRun.accent;
  }
  if (sharedActBadge) {
    sharedActBadge.style.borderColor = sharedRun.accent;
  }
  if (btnOpenFullscreen) {
    btnOpenFullscreen.href = buildSharePayload(sharedRun).shareUrl;
  }
  if (titleOverlay) titleOverlay.classList.add('is-hidden');
  sharedRunOverlay.classList.add('is-visible');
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
    timeScale: Number(timelapse.getTimeScale().toFixed(3)),
    choicePhase: timelapse.getChoicePhase(),
    selectedAction: timelapse.getSelectedAction(),
    pendingGate: timelapse.getPendingGate()?.id || null,
    eyelidOpen: Number(fluidPostPass.uniforms.uEyelidOpen.value.toFixed(2)),
    blurAmount: Number(fluidPostPass.uniforms.uBlurAmount.value.toFixed(2)),
    ovumPhase: ovum.state.phase,
    cameraPos: camera.position.toArray().map((n) => Number(n.toFixed(2))),
    cameraRotX: Number(camera.rotation.x.toFixed(3))
  }),
  start: () => startJourney(),
  pulse: () => fireChemotaxisPulse(),
  tapDivide: () => handleSplitTap(),
  tapHeartbeat: () => handleHeartbeatTap(),
  setSwipeProgress: (p) => timelapse.setSwipeProgress(p),
  triggerKick: () => handleKickComplete(),
  setPushHeld: (held) => timelapse.setPushHeld(held),
  tapBlinkOpen: () => handleBlinkTap(),
  triggerPhase: () => handlePhaseGateTrigger(),
  openShareModal: () => openShareModal(),
  closeShareModal: () => closeShareModal(),
  getSharePayload: () => buildSharePayload(lastRunStats),
  enterChoice: (instant = true) => {
    titleOverlay.classList.add('is-hidden');
    if (sharedRunOverlay) sharedRunOverlay.classList.remove('is-visible');
    if (gameState.mode !== 'timelapse') {
      gameState.conceptionDurationSec = gameState.playElapsed || 222;
      enterTimelapseMode();
    }
    if (welcomeOverlay) welcomeOverlay.classList.remove('is-visible');
    timelapse.enterBulletTimeChoice(instant);
  },
  pickAction: (kind) => {
    window.__LIFE__.enterChoice(true);
    handleBirthActionChoice(kind);
  },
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
    if (sharedRunOverlay) sharedRunOverlay.classList.remove('is-visible');
    if (gameState.mode !== 'timelapse' && gameState.mode !== 'welcome') {
      gameState.conceptionDurationSec = gameState.playElapsed || 222;
      enterTimelapseMode();
    }
    timelapse.seekTo(sec);
    gameState.prevTimelapseSec = Math.max(0, sec - 0.05);
    gameState.mode = 'timelapse';
    welcomeOverlay.classList.remove('is-visible');
  },
  restart: () => restartJourney()
};

// Optional deep-link scene preview OR incoming shared accomplishment stats link (?shared=1&...)
{
  const params = new URLSearchParams(window.location.search);
  const sceneParam = params.get('scene');
  const sharedRun = parseSharedStatsFromUrl(window.location.search);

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
    } else if (sceneParam === 'gate0') {
      window.__LIFE__.seekTimelapse(1.78);
    } else if (sceneParam === 'gate1') {
      window.__LIFE__.seekTimelapse(7.38);
    } else if (sceneParam === 'gate2') {
      window.__LIFE__.seekTimelapse(12.98);
    } else if (sceneParam === 'gate3') {
      window.__LIFE__.seekTimelapse(17.18);
    } else if (sceneParam === 'gate4') {
      window.__LIFE__.seekTimelapse(21.58);
    } else if (sceneParam === 'mitosis') {
      window.__LIFE__.seekTimelapse(3.2);
    } else if (sceneParam === 'embryo') {
      window.__LIFE__.seekTimelapse(9.2);
    } else if (sceneParam === 'baby') {
      window.__LIFE__.seekTimelapse(14.5);
    } else if (sceneParam === 'birth') {
      window.__LIFE__.seekTimelapse(18.8);
    } else if (sceneParam === 'eyes') {
      window.__LIFE__.seekTimelapse(22.4);
    } else if (sceneParam === 'choice') {
      window.__LIFE__.enterChoice(true);
    } else if (sceneParam === 'cry' || sceneParam === 'shit' || sceneParam === 'piss') {
      window.__LIFE__.pickAction(sceneParam);
    } else if (sceneParam === 'welcome') {
      window.__LIFE__.pickAction('piss');
      gameState.mode = 'welcome';
      gameState.conceptionDurationSec = 222;
      protagonist.state.distanceSwum = 486;
      protagonist.state.essenceCount = 14;
      const runStats = captureFinalRunStats('piss');
      if (statTimeEl) statTimeEl.textContent = formatDuration(runStats.timeSec);
      if (statDistEl) statDistEl.textContent = `${runStats.distanceUm} μm`;
      if (statEssenceEl) statEssenceEl.textContent = String(runStats.essence);
      if (statFirstActEl) statFirstActEl.textContent = 'Pissed';
      if (welcomeOverlay) welcomeOverlay.classList.add('is-visible');
    }
  } else if (sharedRun) {
    showIncomingSharedCard(sharedRun);
  }
}

requestAnimationFrame(tick);
