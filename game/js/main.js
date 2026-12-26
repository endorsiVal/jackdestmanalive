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

/**
 * Lightweight zero-GC 3D particle burst system for footsteps, Mario-Galaxy star-spins,
 * Golden Laurel collection sparkles, petting Titan hearts, and 18/18 victory fireworks.
 */
class ParticleSystem {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.name = 'ParticlePool';
    parent.add(this.group);

    this.particles = [];
    const dustGeo = new THREE.SphereGeometry(0.11, 7, 6);
    const starGeo = new THREE.OctahedronGeometry(0.12, 0);
    const heartGeo = new THREE.DodecahedronGeometry(0.12, 0);

    for (let i = 0; i < 84; i++) {
      const kind = i < 36 ? 'dust' : i < 68 ? 'star' : 'heart';
      const geo = kind === 'dust' ? dustGeo : kind === 'star' ? starGeo : heartGeo;
      const mat = new THREE.MeshBasicMaterial({
        color: kind === 'dust' ? '#f5ebd6' : kind === 'star' ? '#ffe082' : '#e85a4a',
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
        gravity: 0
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
      p.mesh.scale.setScalar(0.75 + Math.random() * 0.65);
      if (color) p.mat.color.set(color);

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.vel.set(Math.cos(angle) * spd, upBoost * (0.65 + Math.random() * 0.6), Math.sin(angle) * spd);
      p.gravity = kind === 'dust' ? -1.4 : kind === 'heart' ? 0.6 : -3.8;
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
      p.mesh.rotation.y += dt * 4.2;
      p.mesh.rotation.x += dt * 2.8;
      const t = p.life / p.maxLife;
      p.mat.opacity = Math.min(1, t * 1.4) * (p.kind === 'dust' ? 0.55 : 0.92);
      const sc = p.kind === 'dust' ? (1.4 - t * 0.6) : (0.5 + t * 0.7);
      p.mesh.scale.setScalar(sc);
    }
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
  const toastEl = document.getElementById('toast-banner');
  const folioModal = document.getElementById('folio-modal');
  const folioKicker = document.getElementById('folio-kicker');
  const folioBody = document.getElementById('folio-body');
  const folioCloseBtn = document.getElementById('folio-close');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const minimapTooltip = document.getElementById('astrolabe-tooltip');
  const joyZone = document.getElementById('joystick-zone');
  const joyKnob = document.getElementById('joystick-knob');
  const touchJumpBtn = document.getElementById('touch-jump');
  const touchPetBtn = document.getElementById('touch-pet');

  // --- 1. WebGL Renderer Setup ---
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.25, 420);

  // --- 2. Load Authentic Wallpaper Textures & Materials ---
  const mats = await createMaterialLibrary(renderer);

  // --- 3. Lighting Rig (Heroic Left-Side Golden Hour Key Light Matching Wallpaper!) ---
  const hemiLight = new THREE.HemisphereLight('#8bc5f8', '#c59252', 1.08);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffe5b4', 2.65);
  sunLight.position.set(-22, 34, 14);
  sunLight.target.position.set(0, PLANET_RADIUS, 0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 68;
  sunLight.shadow.camera.left = -22;
  sunLight.shadow.camera.right = 22;
  sunLight.shadow.camera.top = 22;
  sunLight.shadow.camera.bottom = -22;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight, sunLight.target);

  // Subtle cerulean atmospheric bounce from the right/rear so shadows feel oil-painted, never muddy black
  const fillLight = new THREE.DirectionalLight('#7bbef5', 0.62);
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

  // Camera orbit & smooth folio framing offset
  let cameraYaw = 0;
  let targetCameraYaw = 0;
  let cameraPitch = 0.46; // ~26.5 deg classic Mario Galaxy crest framing!
  let targetCameraPitch = 0.46;
  let cameraDist = 14.0;
  let targetCameraDist = 14.0;
  let folioCameraShift = 0;

  // Landmark proximity, auto-popup latch & autopilot navigation
  let nearbyLandmark = null;
  let openLandmark = null;
  let dismissedLandmarkId = null;
  let autopilot = null; // { targetDir: Vector3, landmark: Landmark|null }

  // Virtual touch joystick vector
  let joyX = 0;
  let joyY = 0;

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
      targetCameraPitch = 0.42;
      // Face Aarya warmly in 3/4 toward the monument & camera
      headingYaw = Math.atan2(monW.x, monW.z) - 0.35;
    }
  }

  function openLandmarkFolio(lm) {
    if (!lm) return;
    openLandmark = lm;
    visitedLandmarks.add(lm.id);
    renderFolioContent(lm);
    frameLandmarkHeroically(lm);
    folioModal.classList.add('is-open');
    folioModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-folio-open');
    audio.playLandmarkArrive();
    syncDockButtons();
  }

  function closeLandmarkFolio() {
    if (!openLandmark) return;
    dismissedLandmarkId = openLandmark.id;
    openLandmark = null;
    folioModal.classList.remove('is-open');
    folioModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-folio-open');
    syncDockButtons();
  }

  folioCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeLandmarkFolio();
  });

  if (zoneBadgeBtn) {
    zoneBadgeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const current = nearbyLandmark || LANDMARKS[0];
      openLandmarkFolio(current);
    });
  }

  // --- 10. Quick-Travel Bottom Dock & Astrolabe Minimap ---
  function travelToLandmark(lm) {
    if (!lm) return;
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
    aarya.triggerPet();
    titan.triggerPetResponse();
    audio.playBark();
    const titanWorldPos = titan.root.getWorldPosition(new THREE.Vector3());
    titanWorldPos.y += 0.65;
    particles.emit('heart', titanWorldPos, 8, { speed: 1.4, upBoost: 2.2, maxLife: 1.05 });
    showToast('Titan loves the pats! ♥');
  }

  // Build bottom quick-travel dock buttons
  const dockButtons = new Map();
  LANDMARKS.filter((l) => l.id !== 'belvedere').forEach((lm) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-btn';
    btn.innerHTML = `<span class="dock-dot" style="background:${lm.accent}"></span><span>${lm.shortName}</span>`;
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
  titanBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    petTitan();
  });
  atlasDock.appendChild(titanBtn);

  function syncDockButtons() {
    for (const [id, btn] of dockButtons.entries()) {
      const isAct = (openLandmark && openLandmark.id === id) || (autopilot && autopilot.landmark && autopilot.landmark.id === id);
      btn.classList.toggle('is-active', Boolean(isAct));
      btn.classList.toggle('is-visited', visitedLandmarks.has(id));
    }
  }
  syncDockButtons();

  const minimap = new AstrolabeMinimap(minimapCanvas, minimapTooltip, {
    onSelectLandmark: (lm) => travelToLandmark(lm)
  });

  proximityPill.addEventListener('click', (e) => {
    e.stopPropagation();
    if (nearbyLandmark) openLandmarkFolio(nearbyLandmark);
  });

  // --- 11. Keyboard, Pointer Orbit, Click-to-Move & Touch Joystick ---
  function triggerJump() {
    if (isGrounded) {
      isGrounded = false;
      jumpVel = 8.4;
      hasDoubleJumped = false;
      aarya.triggerSquash(1.22);
      audio.playJump(false);
      particles.emit('dust', aarya.root.position.clone().add(new THREE.Vector3(0, 0.1, 0)), 7, { speed: 2.1, upBoost: 1.1 });
      titan.triggerHop(4.1);
    } else if (!hasDoubleJumped) {
      hasDoubleJumped = true;
      jumpVel = Math.max(jumpVel, 5.6);
      spinTimer = 0.42;
      aarya.triggerSquash(1.18);
      audio.playJump(true);
      particles.emit('star', aarya.root.position.clone().add(new THREE.Vector3(0, jumpHeight + 0.85, 0)), 10, { speed: 3.1, upBoost: 1.4, maxLife: 0.65 });
    }
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (code === 'Escape') {
      closeLandmarkFolio();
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
      targetCameraPitch = 0.46;
      targetCameraDist = 14.0;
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

  // Pointer drag to orbit camera + clean click to walk / inspect building / pet Titan!
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let isDragging = false;
  let dragMoved = false;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    isDragging = true;
    dragMoved = false;
    downX = lastX = e.clientX;
    downY = lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
      dragMoved = true;
      canvas.classList.add('is-dragging');
      targetCameraYaw -= dx * 0.0065;
      targetCameraPitch = THREE.MathUtils.clamp(targetCameraPitch + dy * 0.0045, 0.22, 0.92);
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    isDragging = false;
    canvas.classList.remove('is-dragging');
    if (dragMoved) return;

    // Clean single click: check Titan, Landmark buildings, or planet surface!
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
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    targetCameraDist = THREE.MathUtils.clamp(targetCameraDist + e.deltaY * 0.008, 8.8, 22.5);
  }, { passive: false });

  // Mobile Virtual Joystick
  if (joyZone && joyKnob) {
    let joyPointerId = null;
    const updateJoy = (clientX, clientY) => {
      const r = joyZone.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const maxR = r.width * 0.36;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const nx = dist > 1 ? (dx / dist) * (clamped / maxR) : 0;
      const ny = dist > 1 ? (dy / dist) * (clamped / maxR) : 0;
      joyX = nx;
      joyY = ny;
      joyKnob.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
      if (Math.hypot(nx, ny) > 0.12) autopilot = null;
    };
    joyZone.addEventListener('pointerdown', (e) => {
      joyPointerId = e.pointerId;
      joyZone.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId === joyPointerId) updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId === joyPointerId) {
        joyPointerId = null;
        joyX = 0;
        joyY = 0;
        joyKnob.style.transform = 'translate(0px, 0px)';
      }
    };
    joyZone.addEventListener('pointerup', endJoy);
    joyZone.addEventListener('pointercancel', endJoy);
  }
  if (touchJumpBtn) touchJumpBtn.addEventListener('click', triggerJump);
  if (touchPetBtn) touchPetBtn.addEventListener('click', petTitan);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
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

    const isSprinting = keys.has('ShiftLeft') || keys.has('ShiftRight') || Boolean(autopilot);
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

          _laurelWorldPos.copy(l.dir).multiplyScalar(l.surfR + l.altitude).applyQuaternion(planetRoot.quaternion);
          particles.emit('star', _laurelWorldPos, 14, { speed: 3.4, upBoost: 2.5, maxLife: 0.9 });

          if (collectedLaurels === laurels.length && !celebrationFired) {
            celebrationFired = true;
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

    nearbyLandmark = activePadLm;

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
      proximityText.textContent = `Enter ${nearbyLandmark.name}`;
      proximityPill.classList.add('is-visible');
    } else {
      proximityPill.classList.remove('is-visible');
    }

    // G. Smooth Cinematic Camera Choreography
    cameraYaw += angleDiff(cameraYaw, targetCameraYaw) * Math.min(1, dt * 8.5);
    cameraPitch = THREE.MathUtils.lerp(cameraPitch, targetCameraPitch, Math.min(1, dt * 8.5));
    cameraDist = THREE.MathUtils.lerp(cameraDist, targetCameraDist, Math.min(1, dt * 8.5));

    const wantShift = (openLandmark && window.innerWidth > 960) ? -2.35 : 0;
    folioCameraShift = THREE.MathUtils.lerp(folioCameraShift, wantShift, Math.min(1, dt * 6.5));

    const cosP = Math.cos(cameraPitch);
    const sinP = Math.sin(cameraPitch);
    const cosY = Math.cos(cameraYaw);
    const sinY = Math.sin(cameraYaw);

    // Camera orbits gracefully above Aarya's crown, looking slightly past Aarya toward the curved horizon!
    const lookAhead = 1.65;
    _camTarget.set(
      -sinY * lookAhead + cosY * folioCameraShift,
      groundR + 0.85 + jumpHeight * 0.25,
      -cosY * lookAhead - sinY * folioCameraShift
    );
    _camPos.set(
      sinY * cosP * cameraDist + cosY * folioCameraShift,
      groundR + 1.45 + sinP * cameraDist,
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
    closeFolio: closeLandmarkFolio
  };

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
