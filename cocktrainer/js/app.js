/**
 * CockTrainer — Main Interactive UI Controller
 * Wires tactile geometry controls, 2D polar curve pad, 3D/Blueprint/Contact Map canvas,
 * dynamic position ranking, and tailored technique playbook.
 */

import {
  DEFAULT_PROFILE,
  INCH_TO_CM,
  LIMITS,
  normalizeProfile,
  buildRecommendations,
  evaluateContactAtDepth,
  formatDim,
  encodeProfileHash,
  decodeProfileHash,
  clamp,
} from './anatomy-engine.js';
import { ModelRenderer } from './model-renderer.js';
import { getPositionDiagramSVG } from './position-diagrams.js';

const STORAGE_KEY = 'cocktrainer_profile_v1';
const THEME_KEY = 'cocktrainer_theme_v1';

// --- App State --------------------------------------------------------------
const state = {
  profile: loadInitialProfile(),
  viewMode: '3d', // '3d' | 'blueprint' | 'contact'
  selectedPositionId: null,
  depthRatio: 0.82,
  showAllPositions: false,
  rocking: false,
  rockRafId: null,
  rockStartTime: 0,
  lastReport: null,
};

function loadInitialProfile() {
  const fromHash = decodeProfileHash(window.location.hash);
  if (fromHash) return fromHash;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return normalizeProfile(JSON.parse(saved));
  } catch (_) {}
  return { ...DEFAULT_PROFILE };
}

function saveProfile() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.profile));
  } catch (_) {}
}

// --- DOM References ---------------------------------------------------------
const dom = {
  unitBtns: document.querySelectorAll('[data-unit]'),
  unitLabels: document.querySelectorAll('[data-unit-label]'),
  btnShare: document.getElementById('btn-share'),
  btnReset: document.getElementById('btn-reset'),
  btnTheme: document.getElementById('btn-theme'),

  lengthRange: document.getElementById('input-length-range'),
  lengthNum: document.getElementById('input-length-num'),
  ticksLength: document.getElementById('ticks-length'),

  girthRange: document.getElementById('input-girth-range'),
  girthNum: document.getElementById('input-girth-num'),
  ticksGirth: document.getElementById('ticks-girth'),
  readoutDiameter: document.getElementById('readout-diameter'),

  curvePad: document.getElementById('curve-pad'),
  curveKnob: document.getElementById('curve-pad-knob'),
  padVector: document.getElementById('pad-vector'),
  readoutCurve: document.getElementById('readout-curve'),
  readoutAngleDeg: document.getElementById('readout-angle-deg'),
  curveAngleRange: document.getElementById('input-curve-angle'),
  curvePresetBtns: document.querySelectorAll('[data-curve-preset]'),

  taperBtns: document.querySelectorAll('[data-taper]'),
  exitBtns: document.querySelectorAll('[data-exit]'),
  goalBtns: document.querySelectorAll('[data-goal]'),

  modeTabs: document.querySelectorAll('[data-mode]'),
  btnResetCam: document.getElementById('btn-reset-cam'),
  canvas: document.getElementById('model-canvas'),

  contactControls: document.getElementById('contact-controls'),
  btnToggleRock: document.getElementById('btn-toggle-rock'),
  rockIcon: document.getElementById('rock-icon'),
  rockLabel: document.getElementById('rock-label'),
  depthRange: document.getElementById('input-depth-ratio'),
  contactPosSelect: document.getElementById('select-contact-position'),
  zoneClitoral: document.getElementById('zone-clitoral'),
  zoneGspot: document.getElementById('zone-gspot'),
  zoneOuter: document.getElementById('zone-outer'),
  zoneAspot: document.getElementById('zone-aspot'),
  zoneCervix: document.getElementById('zone-cervix'),
  zoneCervixPill: document.getElementById('zone-cervix-pill'),

  summaryBadge: document.getElementById('summary-badge'),
  summarySuperpower: document.getElementById('summary-superpower'),
  summaryCalibration: document.getElementById('summary-calibration'),
  metricAnteriorVal: document.getElementById('metric-anterior-val'),
  metricAnteriorBar: document.getElementById('metric-anterior-bar'),
  metricClitoralVal: document.getElementById('metric-clitoral-val'),
  metricClitoralBar: document.getElementById('metric-clitoral-bar'),
  metricFullnessVal: document.getElementById('metric-fullness-val'),
  metricFullnessBar: document.getElementById('metric-fullness-bar'),
  metricCervixVal: document.getElementById('metric-cervix-val'),
  metricCervixBar: document.getElementById('metric-cervix-bar'),

  positionsGrid: document.getElementById('positions-grid'),
  btnToggleAllPositions: document.getElementById('btn-toggle-all-positions'),

  playbookStroke: document.getElementById('playbook-stroke'),
  playbookPairing: document.getElementById('playbook-pairing'),
  playbookComfort: document.getElementById('playbook-comfort'),
};

const renderer = new ModelRenderer(dom.canvas);

// --- Theme Handling ---------------------------------------------------------
function initTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch (_) {}
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const theme = saved || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch (_) {}
  renderer.render();
}

// --- Unit Syncing -----------------------------------------------------------
function toDisplay(inches) {
  return state.profile.unit === 'cm' ? inches * INCH_TO_CM : inches;
}

function fromDisplay(val) {
  return state.profile.unit === 'cm' ? val / INCH_TO_CM : val;
}

function syncUnitBounds() {
  const u = state.profile.unit;
  const mult = u === 'cm' ? INCH_TO_CM : 1;

  dom.unitBtns.forEach((btn) => {
    const active = btn.dataset.unit === u;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  dom.unitLabels.forEach((el) => {
    el.textContent = u;
  });

  // Update Length slider & numeric bounds
  const lMin = (LIMITS.lengthIn.min * mult).toFixed(1);
  const lMax = (LIMITS.lengthIn.max * mult).toFixed(1);
  dom.lengthRange.min = lMin;
  dom.lengthRange.max = lMax;
  dom.lengthRange.step = u === 'cm' ? '0.2' : '0.1';
  dom.lengthNum.min = lMin;
  dom.lengthNum.max = lMax;
  dom.lengthNum.step = u === 'cm' ? '0.2' : '0.1';

  // Update Girth slider & numeric bounds
  const gMin = (LIMITS.girthIn.min * mult).toFixed(1);
  const gMax = (LIMITS.girthIn.max * mult).toFixed(1);
  dom.girthRange.min = gMin;
  dom.girthRange.max = gMax;
  dom.girthRange.step = u === 'cm' ? '0.2' : '0.1';
  dom.girthNum.min = gMin;
  dom.girthNum.max = gMax;
  dom.girthNum.step = u === 'cm' ? '0.2' : '0.1';

  // Update clinical reference ticks
  if (u === 'cm') {
    dom.ticksLength.innerHTML = '<span>7.6 cm Compact</span><span>13.5 cm Median</span><span>24.1 cm Long</span>';
    dom.ticksGirth.innerHTML = '<span>8.1 cm Slender</span><span>11.9 cm Median</span><span>17.3 cm Thick</span>';
  } else {
    dom.ticksLength.innerHTML = '<span>3.0" Compact</span><span>5.3" Median</span><span>9.5" Long</span>';
    dom.ticksGirth.innerHTML = '<span>3.2" Slender</span><span>4.7" Median</span><span>6.8" Thick</span>';
  }
}

// --- Sync Control Elements from State ---------------------------------------
function syncControlsFromState(geometry) {
  const p = state.profile;
  const dispL = toDisplay(p.lengthIn).toFixed(1);
  const dispG = toDisplay(p.girthIn).toFixed(1);

  dom.lengthRange.value = dispL;
  if (document.activeElement !== dom.lengthNum) {
    dom.lengthNum.value = dispL;
  }

  dom.girthRange.value = dispG;
  if (document.activeElement !== dom.girthNum) {
    dom.girthNum.value = dispG;
  }

  dom.readoutDiameter.textContent = `Ø ${formatDim(geometry.diameterIn, p.unit, 2)}`;

  // Curve compass & angle slider
  dom.curveAngleRange.value = String(p.curveAngle);
  dom.readoutAngleDeg.textContent = `${p.curveAngle}°`;
  dom.readoutCurve.textContent =
    p.curveAngle < 7 ? 'Straight (0°)' : `${p.curveAngle}° ${geometry.curveDir.shortLabel}`;

  // Position knob on 140x140 pad (usable radius = 56px centered at 70, 70)
  const rNorm = p.curveAngle / LIMITS.curveAngle.max;
  const rad = (p.curveDirDeg * Math.PI) / 180;
  const px = 70 + Math.sin(rad) * rNorm * 56;
  const py = 70 - Math.cos(rad) * rNorm * 56;
  dom.curveKnob.style.left = `${(px / 140) * 100}%`;
  dom.curveKnob.style.top = `${(py / 140) * 100}%`;
  dom.padVector.setAttribute('x2', px.toFixed(1));
  dom.padVector.setAttribute('y2', py.toFixed(1));
  dom.curvePad.setAttribute('aria-valuetext', dom.readoutCurve.textContent);

  // Curve direction quick preset highlight
  const activePreset = p.curveAngle < 7 ? 'straight' : geometry.curveDir.key;
  dom.curvePresetBtns.forEach((btn) => {
    const isMatch = btn.dataset.curvePreset === activePreset;
    btn.classList.toggle('active', isMatch);
  });

  // Taper buttons
  dom.taperBtns.forEach((btn) => {
    const active = btn.dataset.taper === p.taper;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  // Exit angle buttons
  dom.exitBtns.forEach((btn) => {
    const active = btn.dataset.exit === p.exitAngle;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  // Goal pills
  dom.goalBtns.forEach((btn) => {
    const active = btn.dataset.goal === p.goal;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

// --- Full Recompute & Render ------------------------------------------------
function updateApp({ preserveSelectedPosition = true } = {}) {
  const report = buildRecommendations(state.profile);
  state.lastReport = report;

  if (!preserveSelectedPosition || !state.selectedPositionId) {
    state.selectedPositionId = report.positions[0].id;
    state.depthRatio = report.positions[0].sim.defaultDepthRatio;
    dom.depthRange.value = String(Math.round(state.depthRatio * 100));
  }

  const selectedPos =
    report.positions.find((pos) => pos.id === state.selectedPositionId) || report.positions[0];

  syncControlsFromState(report.geometry);
  renderSummary(report);
  renderPositions(report, selectedPos.id);
  renderPlaybook(report);
  syncContactPositionSelect(report.positions, selectedPos.id);
  updateContactZonePills(report.geometry, selectedPos.id);

  renderer.update(report.geometry, selectedPos, state.depthRatio);
  saveProfile();
}

function renderSummary(report) {
  dom.summaryBadge.textContent = report.summary.badge;
  dom.summarySuperpower.textContent = report.summary.superpower;
  dom.summaryCalibration.textContent = report.summary.focusNote;

  const { anteriorWall, clitoralEase, outerFullness, cervixSafety } = report.metrics;

  dom.metricAnteriorVal.textContent = `${anteriorWall}%`;
  dom.metricAnteriorBar.style.width = `${anteriorWall}%`;

  dom.metricClitoralVal.textContent = `${clitoralEase}%`;
  dom.metricClitoralBar.style.width = `${clitoralEase}%`;

  dom.metricFullnessVal.textContent = `${outerFullness}%`;
  dom.metricFullnessBar.style.width = `${outerFullness}%`;

  dom.metricCervixVal.textContent = `${cervixSafety}%`;
  dom.metricCervixBar.style.width = `${cervixSafety}%`;
  dom.metricCervixBar.classList.toggle('amber', cervixSafety < 55);
  dom.metricCervixBar.classList.toggle('sage', cervixSafety >= 55);
}

function renderPositions(report, selectedId) {
  const list = state.showAllPositions ? report.positions : report.positions.slice(0, 6);
  dom.btnToggleAllPositions.textContent = state.showAllPositions
    ? 'Show top 6 positions'
    : `Show all ${report.positions.length} positions`;

  dom.positionsGrid.innerHTML = list
    .map((pos, idx) => {
      const isSelected = pos.id === selectedId;
      const highMatch = pos.matchScore >= 85;
      const zonesHtml = pos.primaryZones.map((z) => `<span class="pos-zone-tag">${escapeHtml(z)}</span>`).join('');
      const tipsHtml = pos.adjustments.map((t) => `<li>${escapeHtml(t)}</li>`).join('');

      return `
        <article class="position-card ${isSelected ? 'selected' : ''}" data-position-id="${pos.id}" tabindex="0">
          <div class="pos-top-row">
            <div>
              <div class="pos-rank-meta">
                <span class="pos-rank">#${idx + 1}</span>
                <span class="pos-category">${escapeHtml(pos.category)}</span>
              </div>
              <h3 class="pos-name">${escapeHtml(pos.name)}</h3>
            </div>
            <span class="pos-match-badge ${highMatch ? 'high' : ''}">${pos.matchScore}% match</span>
          </div>

          <div class="pos-schematic-wrap">
            ${getPositionDiagramSVG(pos.id)}
          </div>

          <div class="pos-zones">${zonesHtml}</div>

          <p class="pos-why">${escapeHtml(pos.whyItFits)}</p>

          <ul class="pos-tips">${tipsHtml}</ul>

          <div class="pos-footer">
            <button type="button" class="pos-sim-btn" data-inspect-position="${pos.id}">
              Inspect in Contact Map →
            </button>
            ${isSelected && state.viewMode === 'contact' ? '<span class="pos-selected-label">Active in Map</span>' : ''}
          </div>
        </article>
      `;
    })
    .join('');
}

function renderPlaybook(report) {
  const renderList = (items) =>
    items
      .map(
        (item) => `
      <div class="playbook-item">
        <h4 class="playbook-item-label">${escapeHtml(item.label)}</h4>
        <p class="playbook-item-text">${escapeHtml(item.text)}</p>
      </div>`
      )
      .join('');

  dom.playbookStroke.innerHTML = renderList(report.playbook.stroke);
  dom.playbookPairing.innerHTML = renderList(report.playbook.pairing);
  dom.playbookComfort.innerHTML = renderList(report.playbook.comfort);
}

function syncContactPositionSelect(positions, selectedId) {
  const html = positions
    .map((pos, i) => {
      const shortName = pos.name.replace(/\s*\([^)]*\)/g, '');
      return `<option value="${pos.id}">#${i + 1} ${escapeHtml(shortName)} · ${pos.matchScore}%</option>`;
    })
    .join('');
  if (dom.contactPosSelect.innerHTML !== html) {
    dom.contactPosSelect.innerHTML = html;
  }
  dom.contactPosSelect.value = selectedId;
}

function updateContactZonePills(geometry, positionId) {
  const res = evaluateContactAtDepth(geometry, positionId, state.depthRatio);
  dom.zoneClitoral.textContent = `${res.zones.clitoral}%`;
  dom.zoneGspot.textContent = `${res.zones.gSpot}%`;
  dom.zoneOuter.textContent = `${res.zones.outerThird}%`;
  dom.zoneAspot.textContent = `${res.zones.aSpot}%`;

  const risk = res.zones.cervixRisk;
  const warn = risk >= 35;
  dom.zoneCervix.textContent = warn ? `Watch (${risk}%)` : 'Clear';
  dom.zoneCervixPill.classList.toggle('warn', warn);
}

// --- Viewport Mode & Rocking Animation -------------------------------------
function setViewMode(mode) {
  state.viewMode = mode;
  dom.modeTabs.forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  dom.btnResetCam.hidden = mode !== '3d';
  dom.contactControls.hidden = mode !== 'contact';

  if (mode !== 'contact' && state.rocking) {
    stopRocking();
  }

  renderer.setMode(mode);
  if (state.lastReport) {
    renderPositions(state.lastReport, state.selectedPositionId);
  }
}

function toggleRocking() {
  if (state.rocking) {
    stopRocking();
  } else {
    startRocking();
  }
}

function startRocking() {
  state.rocking = true;
  state.rockStartTime = performance.now();
  dom.btnToggleRock.setAttribute('aria-pressed', 'true');
  dom.rockIcon.textContent = '❚❚';
  dom.rockLabel.textContent = 'Pause';

  const step = (now) => {
    if (!state.rocking) return;
    const elapsed = (now - state.rockStartTime) / 1000;
    // Gentle rhythmic 0.55 Hz rocking between 56% and 95% depth
    const wave = 0.5 - 0.5 * Math.cos(elapsed * Math.PI * 1.1);
    state.depthRatio = 0.56 + wave * 0.39;
    dom.depthRange.value = String(Math.round(state.depthRatio * 100));

    if (state.lastReport) {
      const pos =
        state.lastReport.positions.find((item) => item.id === state.selectedPositionId) ||
        state.lastReport.positions[0];
      updateContactZonePills(state.lastReport.geometry, pos.id);
      renderer.update(state.lastReport.geometry, pos, state.depthRatio);
    }
    state.rockRafId = requestAnimationFrame(step);
  };
  state.rockRafId = requestAnimationFrame(step);
}

function stopRocking() {
  state.rocking = false;
  if (state.rockRafId) {
    cancelAnimationFrame(state.rockRafId);
    state.rockRafId = null;
  }
  dom.btnToggleRock.setAttribute('aria-pressed', 'false');
  dom.rockIcon.textContent = '▶';
  dom.rockLabel.textContent = 'Rock';
}

// --- 2D Polar Curve Compass Interaction -------------------------------------
function bindCurvePad() {
  let dragging = false;

  const updateFromClientXY = (clientX, clientY) => {
    const rect = dom.curvePad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4; // matches r=56 in 140px SVG

    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    // Dead-zone near center snaps cleanly to 0° straight
    if (dist < 6) {
      state.profile.curveAngle = 0;
    } else {
      const rNorm = Math.min(1, dist / maxR);
      state.profile.curveAngle = Math.round(rNorm * LIMITS.curveAngle.max);
      const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
      state.profile.curveDirDeg = Math.round(deg);
    }
    updateApp();
  };

  dom.curvePad.addEventListener('pointerdown', (e) => {
    dragging = true;
    dom.curvePad.setPointerCapture(e.pointerId);
    updateFromClientXY(e.clientX, e.clientY);
  });

  dom.curvePad.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    updateFromClientXY(e.clientX, e.clientY);
  });

  const end = () => {
    dragging = false;
  };
  dom.curvePad.addEventListener('pointerup', end);
  dom.curvePad.addEventListener('pointercancel', end);

  // Accessible keyboard nudging for curve compass
  dom.curvePad.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 5 : 2;
    const rad = (state.profile.curveDirDeg * Math.PI) / 180;
    let nx = (state.profile.curveAngle / 45) * Math.sin(rad);
    let ny = -(state.profile.curveAngle / 45) * Math.cos(rad);
    const delta = step / 45;

    if (e.key === 'ArrowUp') ny -= delta;
    else if (e.key === 'ArrowDown') ny += delta;
    else if (e.key === 'ArrowLeft') nx -= delta;
    else if (e.key === 'ArrowRight') nx += delta;
    else if (e.key === 'Home' || e.key === '0') {
      state.profile.curveAngle = 0;
      updateApp();
      e.preventDefault();
      return;
    } else {
      return;
    }

    e.preventDefault();
    const r = Math.min(1, Math.hypot(nx, ny));
    state.profile.curveAngle = r < 0.04 ? 0 : Math.round(r * 45);
    if (r >= 0.04) {
      state.profile.curveDirDeg = Math.round(((Math.atan2(nx, -ny) * 180) / Math.PI + 360) % 360);
    }
    updateApp();
  });
}

// --- Bind All Events --------------------------------------------------------
function bindEvents() {
  // Unit toggle
  dom.unitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextUnit = btn.dataset.unit;
      if (state.profile.unit === nextUnit) return;
      state.profile.unit = nextUnit;
      syncUnitBounds();
      updateApp();
    });
  });

  // Length inputs
  dom.lengthRange.addEventListener('input', () => {
    const valIn = fromDisplay(parseFloat(dom.lengthRange.value));
    state.profile.lengthIn = clamp(valIn, LIMITS.lengthIn.min, LIMITS.lengthIn.max);
    updateApp();
  });

  dom.lengthNum.addEventListener('input', () => {
    const raw = parseFloat(dom.lengthNum.value);
    if (!Number.isFinite(raw)) return;
    state.profile.lengthIn = clamp(fromDisplay(raw), LIMITS.lengthIn.min, LIMITS.lengthIn.max);
    updateApp();
  });

  dom.lengthNum.addEventListener('blur', () => {
    dom.lengthNum.value = toDisplay(state.profile.lengthIn).toFixed(1);
  });

  // Girth inputs
  dom.girthRange.addEventListener('input', () => {
    const valIn = fromDisplay(parseFloat(dom.girthRange.value));
    state.profile.girthIn = clamp(valIn, LIMITS.girthIn.min, LIMITS.girthIn.max);
    updateApp();
  });

  dom.girthNum.addEventListener('input', () => {
    const raw = parseFloat(dom.girthNum.value);
    if (!Number.isFinite(raw)) return;
    state.profile.girthIn = clamp(fromDisplay(raw), LIMITS.girthIn.min, LIMITS.girthIn.max);
    updateApp();
  });

  dom.girthNum.addEventListener('blur', () => {
    dom.girthNum.value = toDisplay(state.profile.girthIn).toFixed(1);
  });

  // Curvature controls
  bindCurvePad();

  dom.curveAngleRange.addEventListener('input', () => {
    state.profile.curveAngle = Math.round(clamp(parseFloat(dom.curveAngleRange.value), 0, 45));
    updateApp();
  });

  const presetMap = {
    straight: { angle: 0, dir: 0 },
    up: { angle: null, dir: 0 },
    down: { angle: null, dir: 180 },
    left: { angle: null, dir: 270 },
    right: { angle: null, dir: 90 },
  };
  dom.curvePresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cfg = presetMap[btn.dataset.curvePreset];
      if (!cfg) return;
      if (cfg.angle === 0) {
        state.profile.curveAngle = 0;
      } else {
        state.profile.curveDirDeg = cfg.dir;
        if (state.profile.curveAngle < 10) state.profile.curveAngle = 18;
      }
      updateApp();
    });
  });

  // Taper selector
  dom.taperBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.profile.taper = btn.dataset.taper;
      updateApp();
    });
  });

  // Erection exit angle selector
  dom.exitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.profile.exitAngle = btn.dataset.exit;
      updateApp();
    });
  });

  // Goal focus selector
  dom.goalBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.profile.goal = btn.dataset.goal;
      updateApp({ preserveSelectedPosition: false });
    });
  });

  // Viewport mode tabs
  dom.modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      setViewMode(tab.dataset.mode);
    });
  });

  dom.btnResetCam.addEventListener('click', () => renderer.resetCamera());

  // Contact Map depth slider & position select
  dom.depthRange.addEventListener('input', () => {
    if (state.rocking) stopRocking();
    state.depthRatio = clamp(parseFloat(dom.depthRange.value) / 100, 0.25, 1.0);
    if (state.lastReport) {
      const pos =
        state.lastReport.positions.find((item) => item.id === state.selectedPositionId) ||
        state.lastReport.positions[0];
      updateContactZonePills(state.lastReport.geometry, pos.id);
      renderer.update(state.lastReport.geometry, pos, state.depthRatio);
    }
  });

  dom.btnToggleRock.addEventListener('click', toggleRocking);

  dom.contactPosSelect.addEventListener('change', () => {
    selectPosition(dom.contactPosSelect.value, { scrollToViewport: false });
  });

  // Position cards delegation
  dom.positionsGrid.addEventListener('click', (e) => {
    const inspectBtn = e.target.closest('[data-inspect-position]');
    const card = e.target.closest('.position-card');
    if (inspectBtn) {
      e.stopPropagation();
      selectPosition(inspectBtn.dataset.inspectPosition, { switchToContact: true, scrollToViewport: true });
    } else if (card) {
      selectPosition(card.dataset.positionId, { switchToContact: true, scrollToViewport: false });
    }
  });

  dom.positionsGrid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('.position-card');
    if (card && e.target === card) {
      e.preventDefault();
      selectPosition(card.dataset.positionId, { switchToContact: true, scrollToViewport: true });
    }
  });

  dom.btnToggleAllPositions.addEventListener('click', () => {
    state.showAllPositions = !state.showAllPositions;
    if (state.lastReport) {
      renderPositions(state.lastReport, state.selectedPositionId);
    }
  });

  // Top bar utilities
  dom.btnReset.addEventListener('click', () => {
    stopRocking();
    const keepUnit = state.profile.unit;
    state.profile = { ...DEFAULT_PROFILE, unit: keepUnit };
    history.replaceState(null, '', window.location.pathname);
    syncUnitBounds();
    updateApp({ preserveSelectedPosition: false });
    renderer.resetCamera();
  });

  dom.btnShare.addEventListener('click', async () => {
    const hash = encodeProfileHash(state.profile);
    history.replaceState(null, '', `${window.location.pathname}${hash}`);
    const fullUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(fullUrl);
      const prev = dom.btnShare.textContent;
      dom.btnShare.textContent = 'Copied!';
      setTimeout(() => {
        dom.btnShare.textContent = prev;
      }, 1600);
    } catch (_) {
      dom.btnShare.textContent = 'Link Updated';
      setTimeout(() => {
        dom.btnShare.textContent = 'Copy Link';
      }, 1600);
    }
  });

  dom.btnTheme.addEventListener('click', toggleTheme);

  // Crisp responsive canvas redraw on container resize
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => renderer.render());
    ro.observe(dom.canvas.parentElement);
  } else {
    window.addEventListener('resize', () => renderer.render());
  }
}

function selectPosition(positionId, { switchToContact = false, scrollToViewport = false } = {}) {
  if (!state.lastReport) return;
  const pos = state.lastReport.positions.find((item) => item.id === positionId);
  if (!pos) return;

  state.selectedPositionId = pos.id;
  state.depthRatio = pos.sim.defaultDepthRatio;
  dom.depthRange.value = String(Math.round(state.depthRatio * 100));

  if (switchToContact && state.viewMode !== 'contact') {
    setViewMode('contact');
  }

  dom.contactPosSelect.value = pos.id;
  updateContactZonePills(state.lastReport.geometry, pos.id);
  renderer.update(state.lastReport.geometry, pos, state.depthRatio);
  renderPositions(state.lastReport, pos.id);

  if (scrollToViewport) {
    dom.canvas.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// --- Boot -------------------------------------------------------------------
initTheme();
syncUnitBounds();
bindEvents();
updateApp({ preserveSelectedPosition: false });
