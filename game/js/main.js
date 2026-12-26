import * as THREE from '../vendor/three.module.min.js';
import {
  PLANET_RADIUS,
  LANDMARKS,
  ATMOSPHERES,
  getTerrainInfo,
  getSurfaceRadius
} from './data.js';
import { createMaterialLibrary } from './materials.js';
import {
  buildPlanetCore,
  buildAtmosphereHalo,
  buildCelestialBackdrop,
  buildPlanetFloraAndProps
} from './planet.js';
import { createAaryaCharacter, createTitanCompanion } from './characters.js';
import { buildAllLandmarksAndCollectibles } from './landmarks.js';
import { AstrolabeMinimap } from './minimap.js';
import { SoundEngine } from './audio.js';

function createHeartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.42);
  s.bezierCurveTo(-0.08, -0.34, -0.46, -0.06, -0.46, 0.18);
  s.bezierCurveTo(-0.46, 0.39, -0.28, 0.48, -0.14, 0.44);
  s.bezierCurveTo(-0.06, 0.41, -0.02, 0.34, 0, 0.28);
  s.bezierCurveTo(0.02, 0.34, 0.06, 0.41, 0.14, 0.44);
  s.bezierCurveTo(0.28, 0.48, 0.46, 0.39, 0.46, 0.18);
  s.bezierCurveTo(0.46, -0.06, 0.08, -0.34, 0, -0.42);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.055,
    bevelThickness: 0.055,
    curveSegments: 14
  });
  geo.center();
  geo.scale(0.32, 0.32, 0.32);
  return geo;
}

function createStarBitGeometry() {
  const s = new THREE.Shape();
  const points = 5;
  const outerR = 0.20;
  const innerR = 0.088;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.024,
    bevelThickness: 0.024
  });
  geo.center();
  return geo;
}

/**
 * Lightweight zero-GC 3D particle burst system for footsteps, Mario-Galaxy star-spins,
 * Golden Laurel collection 5-point stars, sculpted 3D petting Titan hearts, and 18/18 fireworks.
 */
class ParticleSystem {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.name = 'ParticlePool';
    parent.add(this.group);

    this.particles = [];
    const dustGeo = new THREE.SphereGeometry(0.115, 10, 8);
    const starGeo = createStarBitGeometry();
    const heartGeo = createHeartGeometry();

    for (let i = 0; i < 88; i++) {
      const kind = i < 36 ? 'dust' : i < 70 ? 'star' : 'heart';
      const geo = kind === 'dust' ? dustGeo : kind === 'star' ? starGeo : heartGeo;
      const mat = new THREE.MeshBasicMaterial({
        color: kind === 'dust' ? '#f8f0df' : kind === 'star' ? '#ffe082' : '#f25560',
        transparent: true,
        opacity: 0
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({
        kind,
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 1,
        vel: new THREE.Vector3(),
        gravity: 0,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  emit(kind, origin, count, { speed = 2.5, upBoost = 2.0, color = null, maxLife = 0.7 } = {}) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active || p.kind !== kind) continue;
      p.active = true;
      p.life = maxLife * (0.75 + Math.random() * 0.45);
      p.maxLife = p.life;
      p.mesh.visible = true;
      p.mesh.position.copy(origin);
      p.mesh.rotation.set(0, Math.random() * Math.PI * 2, 0);
      p.mesh.scale.setScalar(0.78 + Math.random() * 0.55);
      if (color) p.mat.color.set(color);

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.vel.set(Math.cos(angle) * spd, upBoost * (0.68 + Math.random() * 0.58), Math.sin(angle) * spd);
      p.gravity = kind === 'dust' ? -1.4 : kind === 'heart' ? 0.45 : -3.6;
      spawned++;
      if (spawned >= count) break;
    }
  }

  update(dt) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.kind === 'heart') {
        p.mesh.rotation.y += dt * 3.1;
        p.mesh.rotation.z = Math.sin(p.life * 6.5 + p.phase) * 0.22;
      } else {
        p.mesh.rotation.y += dt * 4.2;
        p.mesh.rotation.x += dt * 2.8;
      }
      const t = p.life / p.maxLife;
      p.mat.opacity = Math.min(1, t * 1.45) * (p.kind === 'dust' ? 0.56 : 0.94);
      const sc = p.kind === 'dust'
        ? (1.45 - t * 0.6)
        : p.kind === 'heart'
          ? (0.65 + Math.sin(Math.min(1, (1 - t) * 2.5) * Math.PI * 0.5) * 0.55 * t)
          : (0.55 + t * 0.72);
      p.mesh.scale.setScalar(sc);
    }
  }
}

function haptic(pattern = 10) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(pattern); } catch {}
  }
}

/**
 * Shortest signed angular difference between two angles in [-PI, PI].
 */
function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

async function boot() {
  const canvas = document.getElementById('game-canvas');
  const loadingCurtain = document.getElementById('loading-curtain');
  const zoneRomanEl = document.getElementById('zone-roman');
  const zoneNameEl = document.getElementById('zone-name');
  const laurelCountEl = document.getElementById('laurel-count');
  const laurelPillEl = document.getElementById('laurel-pill');
  const atmosphereBtn = document.getElementById('atmosphere-btn');
  const atmosphereLabelEl = document.getElementById('atmosphere-label');
  const soundBtn = document.getElementById('sound-btn');
  const helpBtn = document.getElementById('help-btn');
  const helpPopover = document.getElementById('help-popover');
  const proximityPill = document.getElementById('proximity-pill');
  const proximityText = document.getElementById('proximity-text');
  const whisperEl = document.getElementById('controls-whisper');
  const atlasDock = document.getElementById('atlas-dock');
  const dockLens = document.getElementById('dock-lens');
  const mobilePlacesBtn = document.getElementById('mobile-places-btn');
  const placesSheet = document.getElementById('places-sheet');
  const placesGrid = document.getElementById('places-grid');
  const placesCloseBtn = document.getElementById('places-close');
  const toastEl = document.getElementById('toast-banner');
  const folioModal = document.getElementById('folio-modal');
  const folioKicker = document.getElementById('folio-kicker');
  const folioBody = document.getElementById('folio-body');
  const folioCloseBtn = document.getElementById('folio-close');
  const astrolabeShell = document.getElementById('astrolabe-shell');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const minimapTooltip = document.getElementById('astrolabe-tooltip');
  const floatingJoySurface = document.getElementById('floating-joy-surface');
  const joyRing = document.getElementById('joystick-ring');
  const joyKnob = document.getElementById('joystick-knob');
  const touchJumpBtn = document.getElementById('touch-jump');
  const touchPetBtn = document.getElementById('touch-pet');

  const isMobileViewport = () => window.innerWidth <= 760;
  const isTouchDevice = () => window.matchMedia('(pointer: coarse)').matches || isMobileViewport();
  const getDefaultCameraDist = () => (isMobileViewport() ? 20.0 : 17.4);

  const proximityKeyEl = proximityPill ? proximityPill.querySelector('.proximity-key') : null;
  const astrolabeCaptionEl = astrolabeShell ? astrolabeShell.querySelector('.astrolabe-caption') : null;

  // Adapt micro-copy natively for touch vs keyboard-mouse devices
  if (isTouchDevice()) {
    if (whisperEl) whisperEl.textContent = 'Drag left to roam · Drag right to orbit';
    if (proximityKeyEl) proximityKeyEl.textContent = '✦';
    if (astrolabeCaptionEl) astrolabeCaptionEl.textContent = 'Astrolabe · Tap to Travel';
  }
  if (whisperEl) {
    setTimeout(() => {
      whisperEl.classList.add('is-faded');
    }, 8500);
  }

  // --- 1. WebGL Renderer Setup (Hardware-Full 2x DPR & 2048 Shadows; Smooth Auto-Tune on CPU WebGL) ---
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance'
  });
  let isSoftwareRenderer = false;
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rName = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    isSoftwareRenderer = /swiftshader|llvmpipe|software|mesa offscreen/i.test(rName);
  } catch {}

  const maxDpr = isSoftwareRenderer ? 1 : 2;
  renderer.setPixelRatio(Math.min(maxDpr, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.25, 420);

  // --- 2. Load Authentic Wallpaper Textures & Materials ---
  const mats = await createMaterialLibrary(renderer);

  // --- 3. Lighting Rig (Heroic Left-Side Golden Hour Key Light Matching Wallpaper!) ---
  const hemiLight = new THREE.HemisphereLight('#8bc5f8', '#c59252', 1.12);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffe5b4', 2.72);
  sunLight.position.set(-22, 34, 14);
  sunLight.target.position.set(0, PLANET_RADIUS, 0);
  sunLight.castShadow = true;
  const shadowRes = isSoftwareRenderer ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 72;
  sunLight.shadow.camera.left = -24;
  sunLight.shadow.camera.right = 24;
  sunLight.shadow.camera.top = 24;
  sunLight.shadow.camera.bottom = -24;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight, sunLight.target);

  // Subtle cerulean atmospheric bounce from the right/rear so shadows feel oil-painted, never muddy black
  const fillLight = new THREE.DirectionalLight('#7bbef5', 0.68);
  fillLight.position.set(20, 12, -18);
  scene.add(fillLight);

  // --- 4. Celestial Backdrop & Atmospheric Halo ---
  const backdrop = buildCelestialBackdrop(mats);
  scene.add(backdrop.group);

  const halo = buildAtmosphereHalo();
  scene.add(halo.mesh);

  // --- 5. Rotating Planet World Root ---
  const planetRoot = new THREE.Group();
  planetRoot.name = 'PlanetRoot';
  scene.add(planetRoot);

  const { group: planetCoreGroup, planetMesh } = buildPlanetCore(mats);
  planetRoot.add(planetCoreGroup);

  const { group: floraGroup, propColliders } = buildPlanetFloraAndProps(mats);
  planetRoot.add(floraGroup);

  const {
    group: landmarksGroup,
    laurels,
    monkeyWorldDir,
    update: updateLandmarks
  } = buildAllLandmarksAndCollectibles(mats);
  planetRoot.add(landmarksGroup);

  // --- 6. Aarya (Player at Planet Crown) & Titan (Autonomous Companion in planetRoot!) ---
  const aarya = createAaryaCharacter(mats);
  aarya.root.position.set(0, PLANET_RADIUS, 0);
  scene.add(aarya.root);

  const titan = createTitanCompanion(mats);
  planetRoot.add(titan.root);

  const particles = new ParticleSystem(scene);
  const audio = new SoundEngine();

  // --- 7. Game State ---
  const keys = new Set();
  const visitedLandmarks = new Set(['belvedere']);
  let collectedLaurels = 0;
  let celebrationFired = false;

  const atmosphereKeys = ['golden', 'aegean', 'nocturne'];
  let atmosphereIdx = 0;

  // Player locomotion & jump state
  let velX = 0;
  let velZ = 0;
  let headingYaw = Math.PI * 0.16; // Opening pose: warm 3/4 view showing Aarya's face, clear glasses & sherpa jacket!
  let prevHeadingYaw = headingYaw;
  let jumpHeight = 0;
  let jumpVel = 0;
  let isGrounded = true;
  let hasDoubleJumped = false;
  let spinTimer = 0;
  let stepAccum = 0;
  let hasMovedOnce = false;

  // Slightly zoomed-out Mario Galaxy miniature-globe hero camera + welcoming settle-in glide!
  let cameraYaw = 0;
  let targetCameraYaw = 0;
  let cameraPitch = 0.50; // ~28.6 deg — reveals lush circular flower gardens & curved horizon monuments!
  let targetCameraPitch = 0.50;
  let targetCameraDist = getDefaultCameraDist();
  let cameraDist = targetCameraDist + 3.0;
  let folioCameraShift = 0;

  // Landmark proximity, auto-popup latch & autopilot navigation
  let nearbyLandmark = null;
  let openLandmark = null;
  let dismissedLandmarkId = null;
  let autopilot = null; // { targetDir: Vector3, landmark: Landmark|null }

  // Virtual floating touch joystick vector & auto-sprint
  let joyX = 0;
  let joyY = 0;
  let joySprinting = false;

  // Toast helper
  let toastTimeout = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toastEl.classList.remove('is-visible'), 2700);
  }

  // --- 8. Atmosphere Switching (Golden / Aegean / Nocturne) ---
  function applyAtmosphere(key) {
    const preset = ATMOSPHERES[key] || ATMOSPHERES.golden;
    document.documentElement.dataset.atmosphere = preset.id;
    atmosphereLabelEl.textContent = preset.label;

    backdrop.skyUniforms.uTint.value.copy(preset.skyTint);
    backdrop.skyUniforms.uExposure.value = preset.skyExposure;
    backdrop.sunSpriteMat.opacity = preset.sunGlowAlpha;
    backdrop.starMat.opacity = preset.starOpacity;

    sunLight.color.copy(preset.sunColor);
    sunLight.intensity = preset.sunIntensity;
    hemiLight.color.copy(preset.hemiSky);
    hemiLight.groundColor.copy(preset.hemiGround);
    hemiLight.intensity = preset.hemiIntensity;

    mats.sharedUniforms.uRimColor.value.copy(preset.rimColor);
    mats.sharedUniforms.uRimGold.value.copy(preset.rimGold);
    mats.sharedUniforms.uRimStrength.value = preset.rimStrength;
    halo.uniforms.uRimColor.value.copy(preset.rimColor);
    halo.uniforms.uSunColor.value.copy(preset.rimGold);
    halo.uniforms.uStrength.value = preset.rimStrength;

    mats.windowGlow.emissiveIntensity = preset.windowEmissive;
  }
  applyAtmosphere('golden');

  atmosphereBtn.addEventListener('click', () => {
    atmosphereIdx = (atmosphereIdx + 1) % atmosphereKeys.length;
    applyAtmosphere(atmosphereKeys[atmosphereIdx]);
    audio.playChime(659.25, 0.10);
  });

  soundBtn.addEventListener('click', () => {
    const on = audio.toggle();
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.classList.toggle('is-muted', !on);
    soundBtn.querySelector('.sound-on-icon').style.display = on ? 'block' : 'none';
    soundBtn.querySelector('.sound-off-icon').style.display = on ? 'none' : 'block';
    showToast(on ? 'Audio enabled · Classic Lyre & World FX' : 'Audio muted');
  });

  helpBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = helpPopover.hasAttribute('hidden');
    if (isHidden) helpPopover.removeAttribute('hidden');
    else helpPopover.setAttribute('hidden', '');
  });

  window.addEventListener('click', (e) => {
    if (!helpPopover.hasAttribute('hidden') && !helpPopover.contains(e.target) && e.target !== helpBtn) {
      helpPopover.setAttribute('hidden', '');
    }
  });

  // --- 9. Editorial Folio Modal Renderer ---
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderFolioContent(lm) {
    const c = lm.content;
    folioKicker.textContent = c.kicker;

    const parts = [];
    parts.push(`<h2 class="folio-title">${escapeHtml(c.title)}</h2>`);
    parts.push(`<p class="folio-lead">${escapeHtml(c.lead)}</p>`);

    if (c.heroImage) {
      parts.push(`
        <figure class="folio-hero">
          <img src="${escapeHtml(c.heroImage)}" alt="${escapeHtml(c.heroCaption || c.title)}" loading="eager">
          ${c.heroCaption ? `<figcaption>${escapeHtml(c.heroCaption)}</figcaption>` : ''}
        </figure>
      `);
    }

    if (c.stats && c.stats.length) {
      parts.push(`<div class="folio-stats">${c.stats.map((s) => `
        <div class="stat-tile">
          <span class="stat-label">${escapeHtml(s.label)}</span>
          <span class="stat-val">${escapeHtml(s.value)}</span>
        </div>
      `).join('')}</div>`);
    }

    if (c.timeline && c.timeline.length) {
      parts.push(`<ol class="ledger-list">${c.timeline.map((item) => `
        <li class="ledger-item${item.current ? ' is-current' : ''}">
          <div class="ledger-top">
            <h3 class="ledger-org">${escapeHtml(item.org)}</h3>
            <span class="ledger-period">${escapeHtml(item.period)}</span>
          </div>
          <p class="ledger-role">${escapeHtml(item.role)} · ${escapeHtml(item.location)}</p>
          <p class="ledger-detail">${escapeHtml(item.detail)}</p>
        </li>
      `).join('')}</ol>`);
    }

    if (c.achievements && c.achievements.length) {
      parts.push(`<div class="achieve-grid">${c.achievements.map((a) => `
        <article class="achieve-card">
          <span class="achieve-badge">${escapeHtml(a.badge)}</span>
          <h4>${escapeHtml(a.title)}</h4>
          <p>${escapeHtml(a.detail)}</p>
        </article>
      `).join('')}</div>`);
    }

    if (c.projects && c.projects.length) {
      parts.push(`<div class="mini-project-grid">${c.projects.map((pr) => {
        const tag = pr.href ? 'a' : 'div';
        const attrs = pr.href ? `href="${escapeHtml(pr.href)}" target="_blank" rel="noopener noreferrer"` : '';
        return `
          <${tag} class="mini-project-card" ${attrs}>
            <img src="${escapeHtml(pr.image)}" alt="${escapeHtml(pr.name)}" loading="lazy">
            <div>
              <span class="mini-project-badge">${escapeHtml(pr.badge)}</span>
              <h4>${escapeHtml(pr.name)}${pr.href ? ' ↗' : ''}</h4>
              <p>${escapeHtml(pr.detail)}</p>
            </div>
          </${tag}>
        `;
      }).join('')}</div>`);
    }

    if (c.grails && c.grails.length) {
      parts.push(`<div class="mini-project-grid">${c.grails.map((gr) => `
        <a class="mini-project-card" href="${escapeHtml(gr.href)}" target="_blank" rel="noopener noreferrer">
          <img src="${escapeHtml(gr.image)}" alt="${escapeHtml(gr.name)}" loading="lazy">
          <div>
            <span class="mini-project-badge">${escapeHtml(gr.brand)}</span>
            <h4>${escapeHtml(gr.name)} ↗</h4>
          </div>
        </a>
      `).join('')}</div>`);
    }

    if (c.contacts && c.contacts.length) {
      parts.push(`<div class="contact-stack">${c.contacts.map((ct) => `
        <div class="contact-row">
          <div>
            <span class="contact-label">${escapeHtml(ct.label)}</span>
            <a class="contact-val" href="${escapeHtml(ct.href)}">${escapeHtml(ct.value)}</a>
          </div>
          <button type="button" class="copy-btn" data-copy="${escapeHtml(ct.copy)}">Copy</button>
        </div>
      `).join('')}</div>`);
    }

    if (c.socials && c.socials.length) {
      parts.push(`<div class="social-pills">${c.socials.map((sc) => `
        <a class="social-link" href="${escapeHtml(sc.href)}" target="_blank" rel="noopener noreferrer">
          <span>${escapeHtml(sc.label)}</span>
          <span aria-hidden="true">↗</span>
        </a>
      `).join('')}</div>`);
    }

    if (c.quote) {
      parts.push(`
        <div class="quote-box">
          <span class="contact-label">${escapeHtml(c.quote.label)}</span>
          <blockquote>${escapeHtml(c.quote.text)}</blockquote>
          <cite>${escapeHtml(c.quote.cite)}</cite>
        </div>
      `);
    }

    if (c.highlights && c.highlights.length) {
      parts.push(`<ul class="highlight-list">${c.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>`);
    }

    if (c.actions && c.actions.length) {
      parts.push(`<div class="folio-actions">${c.actions.map((act, idx) => `
        <a class="folio-cta${idx > 0 ? ' folio-cta--secondary' : ''}" href="${escapeHtml(act.href)}" ${act.external ? 'target="_blank" rel="noopener noreferrer"' : ''}>
          ${escapeHtml(act.label)}
        </a>
      `).join('')}</div>`);
    }

    folioBody.innerHTML = parts.join('');
    folioBody.scrollTop = 0;

    // Bind copy buttons
    folioBody.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const val = btn.dataset.copy;
        try {
          await navigator.clipboard.writeText(val);
        } catch {}
        btn.textContent = 'Copied ✓';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1800);
      });
    });
  }

  const zoneBadgeBtn = document.getElementById('zone-badge');

  // Silently preload landmark hero images so Folios open instantaneously
  ['./textures/capitol-fresco.webp', './textures/climbing-hero.webp'].forEach((src) => {
    const img = new Image();
    img.src = src;
  });

  function frameLandmarkHeroically(lm) {
    if (!lm || lm.id === 'belvedere') return;
    const monW = lm.dir.clone().applyQuaternion(planetRoot.quaternion);
    if (Math.hypot(monW.x, monW.z) > 0.04) {
      // Aim camera across Aarya & Titan straight toward the monument's front facade with a refined 3/4 offset
      targetCameraYaw = Math.atan2(-monW.x, -monW.z) + 0.24;
      targetCameraPitch = 0.45;
      // Face Aarya warmly in 3/4 toward the monument & camera
      headingYaw = Math.atan2(monW.x, monW.z) - 0.35;
    }
  }

  // --- Expandable Mobile Astrolabe & Mobile Places Sheet Helpers ---
  let placesOpen = false;
  let astrolabeExpanded = false;

  function collapseAstrolabe() {
    if (!astrolabeExpanded || !astrolabeShell) return;
    astrolabeExpanded = false;
    astrolabeShell.classList.remove('is-expanded');
    document.body.classList.remove('has-astrolabe-open');
    minimap.resize();
    setTimeout(() => minimap.resize(), 340);
  }

  function expandAstrolabe() {
    if (!astrolabeShell || !isMobileViewport()) return;
    closePlacesSheet();
    closeLandmarkFolio();
    astrolabeExpanded = true;
    astrolabeShell.classList.add('is-expanded');
    document.body.classList.add('has-astrolabe-open');
    haptic(10);
    minimap.resize();
    setTimeout(() => minimap.resize(), 340);
  }

  function openPlacesSheet() {
    if (!placesSheet) return;
    collapseAstrolabe();
    closeLandmarkFolio();
    placesOpen = true;
    placesSheet.classList.add('is-open');
    placesSheet.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-places-open');
    haptic(10);
  }

  function closePlacesSheet() {
    if (!placesOpen || !placesSheet) return;
    placesOpen = false;
    placesSheet.classList.remove('is-open');
    placesSheet.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-places-open');
  }

  function openLandmarkFolio(lm) {
    if (!lm) return;
    closePlacesSheet();
    collapseAstrolabe();
    openLandmark = lm;
    visitedLandmarks.add(lm.id);
    renderFolioContent(lm);
    frameLandmarkHeroically(lm);
    folioModal.classList.add('is-open');
    folioModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-folio-open');
    audio.playLandmarkArrive();
    haptic(12);
    syncDockButtons();
    requestAnimationFrame(() => updateDockLens());
    setTimeout(() => updateDockLens(), 400);
  }

  function closeLandmarkFolio() {
    if (!openLandmark) return;
    dismissedLandmarkId = openLandmark.id;
    openLandmark = null;
    folioModal.classList.remove('is-open');
    folioModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-folio-open');
    syncDockButtons();
    requestAnimationFrame(() => updateDockLens());
    setTimeout(() => updateDockLens(), 400);
  }

  folioCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeLandmarkFolio();
  });

  if (mobilePlacesBtn) {
    mobilePlacesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (placesOpen) closePlacesSheet();
      else openPlacesSheet();
    });
  }
  if (placesCloseBtn) {
    placesCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closePlacesSheet();
    });
  }

  // Native iOS feel: swipe down on mobile bottom sheet headers/grabbers to dismiss!
  function bindSwipeDismiss(sheetEl, onDismiss) {
    if (!sheetEl) return;
    let startY = 0;
    let tracking = false;
    sheetEl.addEventListener('pointerdown', (e) => {
      if (window.innerWidth > 960) return;
      if (e.target.closest('button, a')) return;
      const bodyScroll = sheetEl.querySelector('.folio-body');
      if (bodyScroll && bodyScroll.contains(e.target) && bodyScroll.scrollTop > 4) return;
      startY = e.clientY;
      tracking = true;
    }, { passive: true });
    sheetEl.addEventListener('pointermove', (e) => {
      if (!tracking) return;
      if (e.clientY - startY > 56) {
        tracking = false;
        onDismiss();
      }
    }, { passive: true });
    const stop = () => { tracking = false; };
    sheetEl.addEventListener('pointerup', stop, { passive: true });
    sheetEl.addEventListener('pointercancel', stop, { passive: true });
  }
  bindSwipeDismiss(folioModal, closeLandmarkFolio);
  bindSwipeDismiss(placesSheet, closePlacesSheet);

  if (zoneBadgeBtn) {
    zoneBadgeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const current = nearbyLandmark || LANDMARKS[0];
      openLandmarkFolio(current);
    });
  }

  // Dismiss expanded mobile Astrolabe or Places sheet when tapping outside them
  window.addEventListener('pointerdown', (e) => {
    if (astrolabeExpanded && astrolabeShell && !astrolabeShell.contains(e.target)) {
      collapseAstrolabe();
    }
    if (placesOpen && placesSheet && !placesSheet.contains(e.target) && (!mobilePlacesBtn || !mobilePlacesBtn.contains(e.target))) {
      closePlacesSheet();
    }
  });

  // --- 10. Quick-Travel iOS 26 Liquid Glass Dock, Morphing Lens, Places Sheet & Astrolabe ---
  function travelToLandmark(lm) {
    if (!lm) return;
    closePlacesSheet();
    collapseAstrolabe();
    dismissedLandmarkId = null;
    if (openLandmark && openLandmark.id !== lm.id) {
      closeLandmarkFolio();
    }
    autopilot = {
      targetDir: lm.triggerDir.clone(),
      landmark: lm
    };
    hasMovedOnce = true;
    whisperEl.classList.add('is-faded');
    showToast(`Heading to ${lm.name}…`);
    syncDockButtons();
  }

  function petTitan() {
    closePlacesSheet();
    aarya.triggerPet();
    titan.triggerPetResponse();
    audio.playBark();
    haptic([12, 26, 12]);
    const titanWorldPos = titan.root.getWorldPosition(new THREE.Vector3());
    titanWorldPos.y += 0.68;
    particles.emit('heart', titanWorldPos, 9, { speed: 1.5, upBoost: 2.35, maxLife: 1.15 });
    showToast('Titan loves the pats! ♥');
  }

  // Build desktop floating Liquid Glass dock buttons + morphing sliding glass lens!
  const dockButtons = new Map();
  let hoveredDockBtn = null;

  function updateDockLens(targetBtn = null) {
    if (!dockLens || !atlasDock || atlasDock.offsetParent === null) return;
    let activeBtn = targetBtn || hoveredDockBtn;
    if (!activeBtn) {
      const actId = (openLandmark && openLandmark.id)
        || (autopilot && autopilot.landmark && autopilot.landmark.id)
        || (nearbyLandmark && nearbyLandmark.id !== 'belvedere' ? nearbyLandmark.id : null);
      if (actId && dockButtons.has(actId)) {
        activeBtn = dockButtons.get(actId);
      }
    }
    if (activeBtn) {
      const leftOffset = activeBtn.offsetLeft - 5;
      const width = activeBtn.offsetWidth;
      dockLens.style.width = `${width}px`;
      dockLens.style.transform = `translateX(${leftOffset}px)`;
      dockLens.classList.add('is-visible');
    } else {
      dockLens.classList.remove('is-visible');
    }
  }

  LANDMARKS.filter((l) => l.id !== 'belvedere').forEach((lm) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-btn';
    btn.innerHTML = `<span class="dock-dot" style="background:${lm.accent}"></span><span>${lm.shortName}</span>`;
    btn.addEventListener('pointerenter', () => {
      hoveredDockBtn = btn;
      updateDockLens(btn);
    });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      travelToLandmark(lm);
    });
    atlasDock.appendChild(btn);
    dockButtons.set(lm.id, btn);
  });

  const sep = document.createElement('span');
  sep.className = 'dock-sep';
  atlasDock.appendChild(sep);

  const titanBtn = document.createElement('button');
  titanBtn.type = 'button';
  titanBtn.className = 'dock-btn dock-titan-btn';
  titanBtn.title = 'Call & Pet Titan (T)';
  titanBtn.innerHTML = `<img class="dock-titan-avatar" src="./textures/titan-portrait.webp" alt="Titan"><span>Pet Titan</span>`;
  titanBtn.addEventListener('pointerenter', () => {
    hoveredDockBtn = titanBtn;
    updateDockLens(titanBtn);
  });
  titanBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    petTitan();
  });
  atlasDock.appendChild(titanBtn);

  atlasDock.addEventListener('pointerleave', () => {
    hoveredDockBtn = null;
    updateDockLens();
  });

  // Populate Mobile Liquid Glass Places Picker Sheet (6 Monuments + Full-Span Pet Titan Card)
  if (placesGrid) {
    LANDMARKS.filter((l) => l.id !== 'belvedere').forEach((lm) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'place-card-btn';
      card.innerHTML = `
        <span class="place-card-top">
          <span class="dock-dot" style="background:${lm.accent}"></span>
          <span>${lm.shortName}</span>
        </span>
        <span class="place-card-sub">${lm.roman} · ${lm.name}</span>
      `;
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        travelToLandmark(lm);
      });
      placesGrid.appendChild(card);
    });

    const titanCard = document.createElement('button');
    titanCard.type = 'button';
    titanCard.className = 'place-card-btn';
    titanCard.style.gridColumn = '1 / -1';
    titanCard.style.flexDirection = 'row';
    titanCard.style.alignItems = 'center';
    titanCard.style.gap = '11px';
    titanCard.innerHTML = `
      <img class="dock-titan-avatar" style="width:34px;height:34px" src="./textures/titan-portrait.webp" alt="Titan">
      <span style="display:flex;flex-direction:column;gap:2px">
        <span class="place-card-top">Call &amp; Pet Titan</span>
        <span class="place-card-sub">Give Titan happy pats &amp; 3D floating hearts</span>
      </span>
    `;
    titanCard.addEventListener('click', (e) => {
      e.stopPropagation();
      petTitan();
    });
    placesGrid.appendChild(titanCard);
  }

  function syncDockButtons() {
    for (const [id, btn] of dockButtons.entries()) {
      const isAct = (openLandmark && openLandmark.id === id) || (autopilot && autopilot.landmark && autopilot.landmark.id === id);
      btn.classList.toggle('is-active', Boolean(isAct));
      btn.classList.toggle('is-visited', visitedLandmarks.has(id));
    }
    updateDockLens();
  }
  syncDockButtons();
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => updateDockLens());
  }

  const minimap = new AstrolabeMinimap(minimapCanvas, minimapTooltip, {
    onCollapsedTap: () => {
      if (isMobileViewport() && !astrolabeExpanded) {
        expandAstrolabe();
        return true;
      }
      return false;
    },
    onSelectLandmark: (lm) => {
      travelToLandmark(lm);
    }
  });

  proximityPill.addEventListener('click', (e) => {
    e.stopPropagation();
    if (nearbyLandmark) openLandmarkFolio(nearbyLandmark);
  });

  // --- 11. Keyboard, Multi-Touch Orbit/Pinch, Click-to-Move & Floating Dynamic Touch Joystick ---
  function triggerJump() {
    if (isGrounded) {
      isGrounded = false;
      jumpVel = 8.4;
      hasDoubleJumped = false;
      aarya.triggerSquash(1.22);
      audio.playJump(false);
      haptic(10);
      particles.emit('dust', aarya.root.position.clone().add(new THREE.Vector3(0, 0.1, 0)), 7, { speed: 2.1, upBoost: 1.1 });
      titan.triggerHop(4.1);
    } else if (!hasDoubleJumped) {
      hasDoubleJumped = true;
      jumpVel = Math.max(jumpVel, 5.6);
      spinTimer = 0.42;
      aarya.triggerSquash(1.18);
      audio.playJump(true);
      haptic(16);
      particles.emit('star', aarya.root.position.clone().add(new THREE.Vector3(0, jumpHeight + 0.85, 0)), 11, { speed: 3.1, upBoost: 1.4, maxLife: 0.65 });
    }
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (code === 'Escape') {
      closeLandmarkFolio();
      closePlacesSheet();
      collapseAstrolabe();
      helpPopover.setAttribute('hidden', '');
      return;
    }
    if (code === 'Space' && !e.repeat) {
      triggerJump();
      return;
    }
    if ((code === 'KeyE' || code === 'Enter') && !e.repeat) {
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
      if (nearbyLandmark) {
        if (openLandmark && openLandmark.id === nearbyLandmark.id) closeLandmarkFolio();
        else openLandmarkFolio(nearbyLandmark);
      }
      return;
    }
    if (code === 'KeyT' && !e.repeat) {
      petTitan();
      return;
    }
    if (code === 'KeyR' && !e.repeat) {
      targetCameraYaw = 0;
      targetCameraPitch = 0.50;
      targetCameraDist = getDefaultCameraDist();
      return;
    }
    keys.add(code);
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      autopilot = null;
      syncDockButtons();
      if (!hasMovedOnce) {
        hasMovedOnce = true;
        whisperEl.classList.add('is-faded');
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  // Multi-touch Camera Orbit + Two-Finger Pinch-to-Zoom + Single Tap Raycast on Canvas!
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const canvasPointers = new Map(); // pointerId -> { downX, downY, x, y, moved }
  let prevPinchDist = null;
  let wasMultiTouch = false;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    canvasPointers.set(e.pointerId, {
      downX: e.clientX,
      downY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false
    });
    if (canvasPointers.size >= 2) {
      wasMultiTouch = true;
      const pts = Array.from(canvasPointers.values());
      prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    } else {
      wasMultiTouch = false;
      prevPinchDist = null;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = canvasPointers.get(e.pointerId);
    if (!pt) return;
    const dx = e.clientX - pt.x;
    const dy = e.clientY - pt.y;
    pt.x = e.clientX;
    pt.y = e.clientY;

    if (canvasPointers.size >= 2) {
      const pts = Array.from(canvasPointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (prevPinchDist !== null) {
        const delta = prevPinchDist - dist;
        targetCameraDist = THREE.MathUtils.clamp(targetCameraDist + delta * 0.048, 10.2, 26.5);
      }
      prevPinchDist = dist;
      pt.moved = true;
      return;
    }

    if (Math.hypot(e.clientX - pt.downX, e.clientY - pt.downY) > 7) {
      pt.moved = true;
      canvas.classList.add('is-dragging');
      targetCameraYaw -= dx * 0.0068;
      targetCameraPitch = THREE.MathUtils.clamp(targetCameraPitch + dy * 0.0046, 0.24, 0.94);
    }
  });

  const endCanvasPointer = (e, allowTap) => {
    const pt = canvasPointers.get(e.pointerId);
    canvasPointers.delete(e.pointerId);
    if (canvasPointers.size < 2) prevPinchDist = null;
    if (canvasPointers.size === 0) canvas.classList.remove('is-dragging');
    if (!allowTap || !pt || pt.moved || wasMultiTouch || canvasPointers.size > 0) return;

    // Clean single tap / click: check Titan, Landmark buildings, or planet surface!
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    // 1. Clicked Titan?
    const titanHits = raycaster.intersectObject(titan.root, true);
    if (titanHits.length > 0) {
      petTitan();
      return;
    }

    // 2. Clicked a Landmark Monument?
    const lmHits = raycaster.intersectObject(landmarksGroup, true);
    if (lmHits.length > 0) {
      const lmId = lmHits[0].object.userData.landmarkId;
      const lm = LANDMARKS.find((l) => l.id === lmId);
      if (lm) {
        travelToLandmark(lm);
        return;
      }
    }

    // 3. Clicked open planet terrain -> smoothly run there!
    const planetHits = raycaster.intersectObject(planetMesh, false);
    if (planetHits.length > 0) {
      const worldPt = planetHits[0].point;
      const localDir = worldPt.clone().applyQuaternion(planetRoot.quaternion.clone().invert()).normalize();
      autopilot = { targetDir: localDir, landmark: null };
      hasMovedOnce = true;
      whisperEl.classList.add('is-faded');
      particles.emit('star', worldPt.clone().add(new THREE.Vector3(0, 0.3, 0)), 4, { speed: 1.2, upBoost: 1.4, maxLife: 0.45 });
    }
  };
  canvas.addEventListener('pointerup', (e) => endCanvasPointer(e, true));
  canvas.addEventListener('pointercancel', (e) => endCanvasPointer(e, false));

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    targetCameraDist = THREE.MathUtils.clamp(targetCameraDist + e.deltaY * 0.0085, 10.2, 26.5);
  }, { passive: false });

  // Mobile Floating Dynamic Left-Thumb Liquid Glass Joystick (spawns under thumb + auto-sprint!)
  if (floatingJoySurface && joyRing && joyKnob) {
    let joyPointerId = null;
    let anchorX = 0;
    let anchorY = 0;
    const maxR = 38;

    const updateJoy = (clientX, clientY) => {
      const dx = clientX - anchorX;
      const dy = clientY - anchorY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const nx = dist > 1 ? (dx / dist) * (clamped / maxR) : 0;
      const ny = dist > 1 ? (dy / dist) * (clamped / maxR) : 0;
      joyX = nx;
      joyY = ny;
      const mag = Math.hypot(nx, ny);
      joySprinting = mag > 0.76;
      joyRing.classList.toggle('is-sprinting', joySprinting);
      joyKnob.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
      if (mag > 0.10) {
        autopilot = null;
        if (!hasMovedOnce) {
          hasMovedOnce = true;
          whisperEl.classList.add('is-faded');
        }
      }
    };

    floatingJoySurface.addEventListener('pointerdown', (e) => {
      if (joyPointerId !== null) return;
      joyPointerId = e.pointerId;
      try { floatingJoySurface.setPointerCapture(e.pointerId); } catch {}

      anchorX = THREE.MathUtils.clamp(e.clientX, 62, window.innerWidth * 0.45);
      anchorY = THREE.MathUtils.clamp(e.clientY, window.innerHeight * 0.48, window.innerHeight - 72);
      joyRing.style.left = `${anchorX - 51}px`;
      joyRing.style.top = `${anchorY - 51}px`;
      joyRing.style.bottom = 'auto';
      joyRing.classList.add('is-active', 'has-used');
      updateJoy(e.clientX, e.clientY);
    });

    floatingJoySurface.addEventListener('pointermove', (e) => {
      if (e.pointerId === joyPointerId) updateJoy(e.clientX, e.clientY);
    });

    const endJoy = (e) => {
      if (e.pointerId === joyPointerId) {
        joyPointerId = null;
        joyX = 0;
        joyY = 0;
        joySprinting = false;
        joyRing.classList.remove('is-active', 'is-sprinting');
        joyRing.style.left = '';
        joyRing.style.top = '';
        joyRing.style.bottom = '';
        joyKnob.style.transform = 'translate(0px, 0px)';
      }
    };
    floatingJoySurface.addEventListener('pointerup', endJoy);
    floatingJoySurface.addEventListener('pointercancel', endJoy);
  }
  if (touchJumpBtn) {
    touchJumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      triggerJump();
    });
  }
  if (touchPetBtn) {
    touchPetBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      petTitan();
    });
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(maxDpr, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (!isMobileViewport()) {
      collapseAstrolabe();
      closePlacesSheet();
    }
    updateDockLens();
    minimap.resize();
  });

  // --- 12. Reusable Math Scratch Objects (Zero Per-Frame Allocations!) ---
  const _invPlanetQuat = new THREE.Quaternion();
  const _playerLocalDir = new THREE.Vector3();
  const _playerLocalRight = new THREE.Vector3();
  const _playerLocalBack = new THREE.Vector3();
  const _rollAxis = new THREE.Vector3();
  const _qStep = new THREE.Quaternion();
  const _candQuat = new THREE.Quaternion();
  const _candLocalDir = new THREE.Vector3();
  const _pushVec = new THREE.Vector3();
  const _qFix = new THREE.Quaternion();
  const _worldTarget = new THREE.Vector3();
  const _laurelWorldPos = new THREE.Vector3();
  const _camTarget = new THREE.Vector3();
  const _camPos = new THREE.Vector3();
  const _yAxis = new THREE.Vector3(0, 1, 0);

  // Build combined spherical collider list (Landmark building cores + Trees/Lanterns)
  const colliders = [];
  for (const lm of LANDMARKS) {
    if (lm.colliderAngle > 0) {
      colliders.push({ dir: lm.dir, angle: lm.colliderAngle + 0.032 });
    }
  }
  for (const pc of propColliders) {
    colliders.push({ dir: pc.dir, angle: pc.angle + 0.022 });
  }

  // --- 13. Main 60/120Hz Game Loop ---
  let lastTime = performance.now();
  let elapsed = 0;
  let frameCount = 0;

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;
    frameCount++;

    mats.sharedUniforms.uTime.value = elapsed;

    // A. Compute Desired World-Space Velocity (Keyboard / Touch Joystick / Autopilot)
    let inputX = joyX;
    let inputZ = joyY;
    if (keys.has('KeyW') || keys.has('ArrowUp')) inputZ -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) inputZ += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;

    // Optional Q/E camera orbit keys
    if (keys.has('KeyQ')) targetCameraYaw += dt * 1.9;
    if (keys.has('KeyE') && !nearbyLandmark) targetCameraYaw -= dt * 1.9;

    const isSprinting = keys.has('ShiftLeft') || keys.has('ShiftRight') || joySprinting || Boolean(autopilot);
    const maxSpeed = isSprinting ? 13.2 : 8.4;

    let desiredVx = 0;
    let desiredVz = 0;

    if (Math.hypot(inputX, inputZ) > 0.05) {
      const len = Math.min(1, Math.hypot(inputX, inputZ));
      const nx = inputX / Math.hypot(inputX, inputZ);
      const nz = inputZ / Math.hypot(inputX, inputZ);
      // Transform screen-space input into world XZ using cameraYaw
      const cosY = Math.cos(cameraYaw);
      const sinY = Math.sin(cameraYaw);
      desiredVx = (nx * cosY + nz * sinY) * maxSpeed * len;
      desiredVz = (-nx * sinY + nz * cosY) * maxSpeed * len;
    } else if (autopilot) {
      // Steer smoothly along the exact shortest great-circle geodesic toward targetDir!
      _worldTarget.copy(autopilot.targetDir).applyQuaternion(planetRoot.quaternion);
      const angDist = Math.acos(THREE.MathUtils.clamp(_worldTarget.y, -1, 1));
      if (angDist < 0.048) {
        const arrivedLm = autopilot.landmark;
        autopilot = null;
        syncDockButtons();
        if (arrivedLm) {
          openLandmarkFolio(arrivedLm);
        }
      } else {
        const horizLen = Math.hypot(_worldTarget.x, _worldTarget.z);
        if (horizLen > 1e-4) {
          const speedScale = THREE.MathUtils.clamp(angDist * 5.2, 0.28, 1.0);
          desiredVx = (_worldTarget.x / horizLen) * maxSpeed * speedScale;
          desiredVz = (_worldTarget.z / horizLen) * maxSpeed * speedScale;
        } else {
          // Exact antipode edge case: pick forward -Z to roll over cleanly
          desiredVz = -maxSpeed;
        }
      }
    }

    // Smooth acceleration & crisp deceleration
    const accel = (desiredVx !== 0 || desiredVz !== 0) ? 11.5 : 13.5;
    velX = THREE.MathUtils.lerp(velX, desiredVx, Math.min(1, dt * accel));
    velZ = THREE.MathUtils.lerp(velZ, desiredVz, Math.min(1, dt * accel));
    const speed = Math.hypot(velX, velZ);

    // B. Roll the Spinning Globe Underneath Aarya via Quaternion Premultiplication + Smooth Collision Slide!
    if (speed > 0.04) {
      // Axis = v_hat x y_hat = (-vz, 0, vx) / speed
      _rollAxis.set(-velZ / speed, 0, velX / speed);
      const stepAngle = (speed * dt) / PLANET_RADIUS;
      _qStep.setFromAxisAngle(_rollAxis, stepAngle);

      _candQuat.copy(planetRoot.quaternion).premultiply(_qStep).normalize();
      _invPlanetQuat.copy(_candQuat).invert();
      _candLocalDir.set(0, 1, 0).applyQuaternion(_invPlanetQuat).normalize();

      // Resolve spherical circle collisions smoothly so Aarya slides gracefully around buildings & trees
      let collided = false;
      for (let i = 0; i < colliders.length; i++) {
        const col = colliders[i];
        const dot = THREE.MathUtils.clamp(_candLocalDir.dot(col.dir), -1, 1);
        const ang = Math.acos(dot);
        if (ang < col.angle && ang > 1e-5) {
          _pushVec.copy(_candLocalDir).addScaledVector(col.dir, -dot).normalize();
          const newDir = col.dir.clone().multiplyScalar(Math.cos(col.angle))
            .addScaledVector(_pushVec, Math.sin(col.angle)).normalize();
          _qFix.setFromUnitVectors(newDir, _candLocalDir);
          _candQuat.multiply(_qFix).normalize();
          _candLocalDir.copy(newDir);
          collided = true;
        }
      }
      planetRoot.quaternion.copy(_candQuat);

      // Update Aarya's heading smoothly toward travel direction
      const targetYaw = Math.atan2(velX, velZ);
      prevHeadingYaw = headingYaw;
      headingYaw += angleDiff(headingYaw, targetYaw) * Math.min(1, dt * 13.0);

      // Footstep cadence & golden sprint dust motes
      if (isGrounded) {
        stepAccum += speed * dt;
        if (stepAccum > 2.35) {
          stepAccum = 0;
          const tInfo = getTerrainInfo(_candLocalDir);
          audio.playStep(tInfo.plazaMask > 0.35 || tInfo.roadMask > 0.35);
          if (speed > 9.5 && !collided) {
            particles.emit('dust', aarya.root.position.clone().add(new THREE.Vector3(0, 0.08, 0)), 2, {
              speed: 1.0,
              upBoost: 0.75,
              maxLife: 0.45
            });
          }
        }
      }
    } else {
      prevHeadingYaw = headingYaw;
    }

    const turnRate = angleDiff(prevHeadingYaw, headingYaw) / Math.max(dt, 0.008);

    // C. Update Aarya's Ground Height & Mario-Galaxy Jump Arc
    _invPlanetQuat.copy(planetRoot.quaternion).invert();
    _playerLocalDir.set(0, 1, 0).applyQuaternion(_invPlanetQuat).normalize();
    const groundR = getSurfaceRadius(_playerLocalDir);
    aarya.root.position.set(0, groundR, 0);

    if (!isGrounded) {
      jumpHeight += jumpVel * dt;
      jumpVel -= 22.5 * dt;
      if (jumpHeight <= 0) {
        jumpHeight = 0;
        jumpVel = 0;
        isGrounded = true;
        hasDoubleJumped = false;
        aarya.triggerSquash(0.78);
        particles.emit('dust', aarya.root.position.clone().add(new THREE.Vector3(0, 0.08, 0)), 6, { speed: 1.8, upBoost: 0.7 });
      }
    }
    if (spinTimer > 0) spinTimer = Math.max(0, spinTimer - dt);

    aarya.update(dt, {
      speedNorm: speed / 8.5,
      isGrounded,
      jumpHeight,
      isSpinning: spinTimer > 0,
      headingYaw,
      turnRate
    });

    // D. Update Titan's Spherical Companion AI in planetRoot Space!
    // Pass Aarya's planet-local Right & Back vectors so Titan trots right behind Aarya's heel
    const cosH = Math.cos(headingYaw);
    const sinH = Math.sin(headingYaw);
    _playerLocalRight.set(cosH, 0, -sinH).applyQuaternion(_invPlanetQuat).normalize();
    _playerLocalBack.set(-sinH, 0, -cosH).applyQuaternion(_invPlanetQuat).normalize();
    titan.update(dt, _playerLocalDir, _playerLocalRight, _playerLocalBack, speed, monkeyWorldDir);

    // E. Check Collectible Golden Laurels (Mario-Galaxy Star-Bits!)
    const aaryaHeightWorld = groundR + jumpHeight + 0.9;
    for (const l of laurels) {
      if (l.collected) continue;
      const ang = Math.acos(THREE.MathUtils.clamp(_playerLocalDir.dot(l.dir), -1, 1));
      if (ang * PLANET_RADIUS < 1.55) {
        const dy = Math.abs(aaryaHeightWorld - (l.surfR + l.altitude));
        if (dy < 1.85) {
          l.collected = true;
          l.holder.visible = false;
          collectedLaurels++;
          laurelCountEl.textContent = `${collectedLaurels} / ${laurels.length}`;
          laurelPillEl.classList.add('is-bump');
          setTimeout(() => laurelPillEl.classList.remove('is-bump'), 260);
          audio.playLaurel(collectedLaurels);
          aarya.triggerCheer();
          haptic(14);

          _laurelWorldPos.copy(l.dir).multiplyScalar(l.surfR + l.altitude).applyQuaternion(planetRoot.quaternion);
          particles.emit('star', _laurelWorldPos, 15, { speed: 3.5, upBoost: 2.6, maxLife: 0.95 });

          if (collectedLaurels === laurels.length && !celebrationFired) {
            celebrationFired = true;
            laurelPillEl.classList.add('is-complete');
            showToast('✦ All 18 Golden Laurels Collected! Crown of Atlas Unlocked ✦');
            for (let k = 0; k < 3; k++) {
              setTimeout(() => {
                particles.emit('star', new THREE.Vector3((k - 1) * 2.5, PLANET_RADIUS + 3.2, -1.5), 18, {
                  speed: 4.8,
                  upBoost: 3.6,
                  maxLife: 1.3
                });
              }, k * 240);
            }
          }
        }
      }
    }

    // F. Detect Nearest Zone & Landmark Trigger Pad (Auto-Popup on Arrival!)
    let closestZone = LANDMARKS[0];
    let closestZoneDot = -2;
    let activePadLm = null;

    for (const lm of LANDMARKS) {
      const d = _playerLocalDir.dot(lm.dir);
      if (d > closestZoneDot) {
        closestZoneDot = d;
        closestZone = lm;
      }
      const padAng = Math.acos(THREE.MathUtils.clamp(_playerLocalDir.dot(lm.triggerDir), -1, 1));
      if (padAng < lm.triggerAngle) {
        activePadLm = lm;
      }
    }

    // Update top-left zone badge
    const zoneArcDist = Math.acos(THREE.MathUtils.clamp(closestZoneDot, -1, 1)) * PLANET_RADIUS;
    if (zoneArcDist < 9.5) {
      zoneRomanEl.textContent = closestZone.roman;
      zoneNameEl.textContent = closestZone.name;
    } else {
      const atmKey = atmosphereKeys[atmosphereIdx];
      zoneRomanEl.textContent = '✦';
      zoneNameEl.textContent = atmKey === 'nocturne' ? 'Starlit Meadows' : atmKey === 'aegean' ? 'Aegean Meadows' : 'Sunlit Meadows';
    }

    // Clear dismissed latch once Aarya walks away from the pad
    if (dismissedLandmarkId && (!activePadLm || activePadLm.id !== dismissedLandmarkId)) {
      dismissedLandmarkId = null;
    }

    const prevNearbyId = nearbyLandmark ? nearbyLandmark.id : null;
    nearbyLandmark = activePadLm;
    if ((nearbyLandmark ? nearbyLandmark.id : null) !== prevNearbyId) {
      updateDockLens();
    }

    // Auto-open Landmark Folio smoothly when Aarya walks onto a building's Golden Arrival Pad!
    if (activePadLm && activePadLm.autoPopup && !openLandmark && dismissedLandmarkId !== activePadLm.id && !autopilot) {
      openLandmarkFolio(activePadLm);
    }

    // Close open folio gently if the user walks far away from that landmark
    if (openLandmark) {
      const distFromOpen = Math.acos(THREE.MathUtils.clamp(_playerLocalDir.dot(openLandmark.dir), -1, 1)) * PLANET_RADIUS;
      if (distFromOpen > 7.6) {
        closeLandmarkFolio();
      }
    }

    // Contextual bottom proximity prompt pill
    if (nearbyLandmark && (!openLandmark || openLandmark.id !== nearbyLandmark.id)) {
      proximityText.textContent = isMobileViewport()
        ? `Open ${nearbyLandmark.shortName}`
        : `Enter ${nearbyLandmark.name}`;
      proximityPill.classList.add('is-visible');
    } else {
      proximityPill.classList.remove('is-visible');
    }

    // G. Smooth Zoomed-Out Mario Galaxy Miniature-Globe Camera Choreography
    cameraYaw += angleDiff(cameraYaw, targetCameraYaw) * Math.min(1, dt * 8.5);
    cameraPitch = THREE.MathUtils.lerp(cameraPitch, targetCameraPitch, Math.min(1, dt * 8.5));
    cameraDist = THREE.MathUtils.lerp(cameraDist, targetCameraDist, Math.min(1, dt * 6.0));

    const wantShift = (openLandmark && window.innerWidth > 960) ? -2.65 : 0;
    folioCameraShift = THREE.MathUtils.lerp(folioCameraShift, wantShift, Math.min(1, dt * 6.5));

    const cosP = Math.cos(cameraPitch);
    const sinP = Math.sin(cameraPitch);
    const cosY = Math.cos(cameraYaw);
    const sinY = Math.sin(cameraYaw);

    // Camera orbits generously above Aarya's crown, showcasing the curved globe, flower gardens & horizon monuments!
    const lookAhead = 1.85;
    _camTarget.set(
      -sinY * lookAhead + cosY * folioCameraShift,
      groundR + 0.88 + jumpHeight * 0.25,
      -cosY * lookAhead - sinY * folioCameraShift
    );
    _camPos.set(
      sinY * cosP * cameraDist + cosY * folioCameraShift,
      groundR + 1.52 + sinP * cameraDist,
      cosY * cosP * cameraDist - sinY * folioCameraShift
    );

    camera.position.copy(_camPos);
    camera.lookAt(_camTarget);

    // H. Animate World Details, Particles & Astrolabe Minimap
    backdrop.update(elapsed, dt);
    updateLandmarks(elapsed);
    particles.update(dt);

    minimap.render({
      planetQuat: planetRoot.quaternion,
      cameraYaw,
      playerHeadingYaw: headingYaw,
      titanLocalDir: titan.state.dir,
      laurels,
      visitedIds: visitedLandmarks,
      activeLandmarkId: openLandmark ? openLandmark.id : (nearbyLandmark ? nearbyLandmark.id : null),
      autopilotId: autopilot && autopilot.landmark ? autopilot.landmark.id : null,
      isNocturne: atmosphereKeys[atmosphereIdx] === 'nocturne',
      time: elapsed
    });

    renderer.render(scene, camera);
  }

  // Expose clean inspection API for automated visual verification & debugging
  window.__ATLAS_GAME__ = {
    getState: () => ({
      frameCount,
      atmosphere: atmosphereKeys[atmosphereIdx],
      collectedLaurels,
      visited: Array.from(visitedLandmarks),
      openLandmark: openLandmark ? openLandmark.id : null,
      nearbyLandmark: nearbyLandmark ? nearbyLandmark.id : null,
      placesOpen,
      astrolabeExpanded,
      cameraDist,
      playerDir: _playerLocalDir.toArray(),
      titanDir: titan.state.dir.toArray()
    }),
    travelTo: (id) => {
      const lm = LANDMARKS.find((l) => l.id === id);
      if (lm) travelToLandmark(lm);
    },
    snapTo: (id, openFolio = true) => {
      const lm = LANDMARKS.find((l) => l.id === id);
      if (!lm) return;
      autopilot = null;
      // Rotate planet so lm.triggerDir sits right at world +Y crown, with monument centered ahead (-Z)!
      const qAlign = new THREE.Quaternion().setFromUnitVectors(lm.triggerDir, new THREE.Vector3(0, 1, 0));
      // Also align building center ahead of Aarya along -Z so camera frames the facade heroically!
      const bWorld = lm.dir.clone().applyQuaternion(qAlign);
      const bYaw = Math.atan2(bWorld.x, -bWorld.z);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(_yAxis, -bYaw);
      planetRoot.quaternion.copy(qAlign).premultiply(qYaw).normalize();
      // Place Titan right beside Aarya immediately for clean scenic view
      const invQ = planetRoot.quaternion.clone().invert();
      titan.state.dir.set(0.11, 0.992, 0.05).applyQuaternion(invQ).normalize();
      headingYaw = Math.PI * 0.85;
      targetCameraYaw = 0;
      cameraYaw = 0;
      if (openFolio) openLandmarkFolio(lm);
      else closeLandmarkFolio();
    },
    setAtmosphere: (key) => {
      const idx = atmosphereKeys.indexOf(key);
      if (idx >= 0) {
        atmosphereIdx = idx;
        applyAtmosphere(key);
      }
    },
    petTitan,
    jump: triggerJump,
    closeFolio: closeLandmarkFolio,
    openPlaces: openPlacesSheet,
    closePlaces: closePlacesSheet,
    expandAstrolabe,
    collapseAstrolabe
  };

  // Interactive optical specular sheen gliding across iOS 26 Liquid Glass pills & sheets
  document.querySelectorAll('.atlas-dock, .utility-capsule, .places-sheet').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
      el.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
      el.style.setProperty('--sheen-op', '1');
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--sheen-op', '0');
    }, { passive: true });
  });

  // Fade out opening fresco curtain gracefully once first frame is ready!
  requestAnimationFrame(tick);
  setTimeout(() => {
    loadingCurtain.classList.add('is-hidden');
  }, 260);
}

boot().catch((err) => {
  console.error('Atlas World boot error:', err);
  const curtain = document.getElementById('loading-curtain');
  if (curtain) {
    curtain.innerHTML = `<div class="loading-inner"><p class="loading-kicker">WebGL Notice</p><h2 class="loading-title">Unable to initialize 3D World</h2><p style="max-width:340px;opacity:.82;font-size:13px">${err.message}</p><a class="folio-cta" href="../">← Return to Portfolio</a></div>`;
  }
});
