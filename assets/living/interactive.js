(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isPortraitMobile = () =>
    window.matchMedia('(max-width: 768px) and (orientation: portrait)').matches;

  const CHAPTERS = [
    { id: 'intro', roman: 'I', label: 'About', wide: false, u: 0.61, zoom: 1.055 },
    { id: 'work', roman: 'II', label: 'Work', wide: false, u: 0.65, zoom: 1.018 },
    { id: 'projects', roman: 'III', label: 'Projects', wide: true, u: 0.56, zoom: 1.045 },
    { id: 'blog', roman: 'IV', label: 'Blog', wide: false, u: 0.77, zoom: 1.065 },
    { id: 'contact', roman: 'V', label: 'Contact', wide: false, u: 0.68, zoom: 1.0 },
  ];

  const CHAPTER_MAP = Object.fromEntries(CHAPTERS.map((c) => [c.id, c]));

  const ATMOSPHERES = [
    { id: 'golden', label: 'Golden', themeColor: '#16232e', modeIndex: 0 },
    { id: 'aegean', label: 'Aegean', themeColor: '#13283d', modeIndex: 1 },
    { id: 'nocturne', label: 'Nocturne', themeColor: '#0c151f', modeIndex: 2 },
  ];

  // DOM references
  const atelier = document.getElementById('atelier');
  const stage = document.getElementById('stage');
  const cameraEl = document.getElementById('camera');
  const paintingLayer = document.getElementById('painting-layer');
  const paintingImg = document.getElementById('painting');
  const atmosCanvas = document.getElementById('atmosphere-canvas');
  const loupesWrap = document.getElementById('loupes');
  const loupeEls = Array.from(document.querySelectorAll('.loupe'));
  const navDock = document.getElementById('nav-dock');
  const dockLens = document.getElementById('dock-lens');
  const dockTabs = Array.from(document.querySelectorAll('.dock-tab'));
  const folioShell = document.getElementById('folio-shell');
  const folioScroll = document.getElementById('folio-scroll');
  const folioRoman = document.getElementById('folio-roman');
  const folioLabel = document.getElementById('folio-label');
  const folioProgress = document.getElementById('folio-progress');
  const folioPrev = document.getElementById('folio-prev');
  const folioNext = document.getElementById('folio-next');
  const folioExpand = document.getElementById('folio-expand');
  const folioClose = document.getElementById('folio-close');
  const sections = Array.from(document.querySelectorAll('.content section'));
  const lightToggle = document.getElementById('light-toggle');
  const lightLabel = document.getElementById('light-label');
  const cinemaToggle = document.getElementById('cinema-toggle');
  const panCompass = document.getElementById('pan-compass');
  const panTrack = document.getElementById('pan-track');
  const panThumb = document.getElementById('pan-thumb');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxClose = document.getElementById('lightbox-close');

  // Shared runtime state
  const state = {
    activeChapter: null,
    isExpanded: false,
    isCinema: false,
    atmosphereIndex: 0,
    // Painting geometry
    vw: window.innerWidth,
    vh: window.innerHeight,
    rw: window.innerWidth,
    rh: window.innerHeight,
    panRangeX: 0,
    panRangeY: 0,
    // Camera spring state (normalized u in [0..1], zoom, parallax offsets)
    uTarget: 0.76,
    uCurrent: 0.76,
    vTarget: 0.5,
    vCurrent: 0.5,
    zoomTarget: 1.0,
    zoomCurrent: 1.0,
    pxTarget: 0,
    pyTarget: 0,
    pxCurrent: 0,
    pyCurrent: 0,
    // Drag state
    isDragging: false,
    dragStartX: 0,
    dragStartU: 0.76,
    dragMoved: 0,
    // Pointer in viewport [0..1] and painting UV [0..1]
    pointerX: 0.5,
    pointerY: 0.4,
    ptrU: 0.5,
    ptrV: 0.4,
    pointerActive: false,
    // Interactive caustic ripples [{x, y, startTime}]
    ripples: [],
  };

  /* ========================================================================
     1. Procedural SVG Fresnel Optical Refraction Filter (Chromium Liquid Glass)
     ======================================================================== */
  function initOpticalDisplacement() {
    const feImage = document.getElementById('lg-dock-map');
    if (!feImage) return;

    // Only activate SVG backdrop-filter refraction on Chromium engines that support it cleanly
    const isChromium =
      Boolean(window.chrome) &&
      !/Firefox|FxiOS/i.test(navigator.userAgent) &&
      CSS.supports('backdrop-filter', 'blur(2px)');

    if (!isChromium) return;

    try {
      const w = 256;
      const h = 64;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const imgData = ctx.createImageData(w, h);
      const data = imgData.data;
      const radius = h * 0.5;
      const bevel = 11; // curved optical lens rim thickness in texture px

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          // Signed distance to rounded stadium/pill shape
          const cx = Math.max(radius, Math.min(w - radius, x));
          const cy = radius;
          const dx = x - cx;
          const dy = y - cy;
          const distFromCenter = Math.hypot(dx, dy);
          const distInside = radius - distFromCenter;

          let r = 128;
          let g = 128;

          if (distInside > 0 && distInside < bevel && distFromCenter > 0.001) {
            // Smooth convex Snell-law refraction strictly concentrated on curved bevel
            const t = 1 - distInside / bevel; // 0 inside flat pane, 1 at rim
            const strength = Math.pow(t, 1.85) * (1 - t * 0.22);
            const nx = dx / distFromCenter;
            const ny = dy / distFromCenter;
            r = Math.round(128 + nx * strength * 116);
            g = Math.round(128 + ny * strength * 116);
          }

          const idx = (y * w + x) * 4;
          data[idx] = Math.max(0, Math.min(255, r));
          data[idx + 1] = Math.max(0, Math.min(255, g));
          data[idx + 2] = 128;
          data[idx + 3] = 255;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      const uri = c.toDataURL('image/png');
      feImage.setAttribute('href', uri);
      feImage.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', uri);
      root.classList.add('has-svg-refract');
    } catch (_) {
      // Graceful fallback to pure CSS specular blur glass
    }
  }

  /* ========================================================================
     2. Atmosphere Controller (Golden / Aegean / Nocturne)
     ======================================================================== */
  function setAtmosphere(idx, persist = true) {
    state.atmosphereIndex = ((idx % ATMOSPHERES.length) + ATMOSPHERES.length) % ATMOSPHERES.length;
    const atm = ATMOSPHERES[state.atmosphereIndex];
    if (atm.id === 'golden') {
      root.removeAttribute('data-atmosphere');
    } else {
      root.setAttribute('data-atmosphere', atm.id);
    }
    if (lightLabel) lightLabel.textContent = atm.label;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', atm.themeColor);
    if (persist) {
      try {
        localStorage.setItem('aarya_atmosphere', atm.id);
      } catch (_) {}
    }
  }

  try {
    const saved = localStorage.getItem('aarya_atmosphere');
    const savedIdx = ATMOSPHERES.findIndex((a) => a.id === saved);
    if (savedIdx >= 0) setAtmosphere(savedIdx, false);
  } catch (_) {}

  if (lightToggle) {
    lightToggle.addEventListener('click', () => {
      markInteracted();
      setAtmosphere(state.atmosphereIndex + 1, true);
    });
  }

  /* ========================================================================
     3. Pure Painting / Cinema Mode
     ======================================================================== */
  function setCinema(enabled) {
    state.isCinema = enabled;
    atelier.classList.toggle('is-cinema', enabled);
    if (cinemaToggle) {
      cinemaToggle.setAttribute('aria-pressed', String(enabled));
      cinemaToggle.title = enabled ? 'Restore interface (F)' : 'Pure painting view (F)';
    }
    if (enabled && state.activeChapter) {
      closeChapter(false);
    }
  }

  if (cinemaToggle) {
    cinemaToggle.addEventListener('click', () => {
      markInteracted();
      setCinema(!state.isCinema);
    });
  }

  function markInteracted() {
    if (!atelier.classList.contains('has-interacted')) {
      atelier.classList.add('has-interacted');
    }
  }

  /* ========================================================================
     4. Panoramic Painting Geometry & Loupe Placement
     ======================================================================== */
  function layoutPainting() {
    state.vw = stage.clientWidth || window.innerWidth;
    state.vh = stage.clientHeight || window.innerHeight;

    const iw = paintingImg.naturalWidth || (isPortraitMobile() ? 1290 : 2048);
    const ih = paintingImg.naturalHeight || (isPortraitMobile() ? 2796 : 768);

    // Exact full-bleed cover with zero letterbox bars
    const coverScale = Math.max(state.vw / iw, state.vh / ih);
    state.rw = Math.ceil(iw * coverScale);
    state.rh = Math.ceil(ih * coverScale);
    state.panRangeX = Math.max(0, state.rw - state.vw);
    state.panRangeY = Math.max(0, state.rh - state.vh);

    paintingLayer.style.width = `${state.rw}px`;
    paintingLayer.style.height = `${state.rh}px`;

    stage.classList.toggle('is-pannable', state.panRangeX > 24 && !state.activeChapter);
    if (panCompass) {
      panCompass.classList.toggle('is-hidden', state.panRangeX <= 24 || isPortraitMobile());
    }

    // Position architectural loupes in painting coordinate space
    const portrait = isPortraitMobile();
    loupeEls.forEach((el) => {
      const lx = parseFloat(portrait ? el.dataset.mx : el.dataset.x);
      const ly = parseFloat(portrait ? el.dataset.my : el.dataset.y);
      if (Number.isFinite(lx) && Number.isFinite(ly)) {
        el.style.left = `${(lx * 100).toFixed(3)}%`;
        el.style.top = `${(ly * 100).toFixed(3)}%`;
      }
    });

    if (atmosphereEngine) {
      atmosphereEngine.resize(state.rw, state.rh);
    }
  }

  /* ========================================================================
     5. Spring-Physics Liquid Glass Navigation Droplet Lens
     ======================================================================== */
  const lensPhysics = {
    x: 0,
    w: 44,
    vx: 0,
    vw: 0,
    targetX: 0,
    targetW: 44,
    initialized: false,
    hoveredTab: null,
  };

  function getActiveTabElement() {
    if (lensPhysics.hoveredTab) return lensPhysics.hoveredTab;
    const key = state.activeChapter || 'home';
    return dockTabs.find((t) => t.dataset.view === key) || dockTabs[0];
  }

  function syncDockLensTarget(instant = false) {
    const tab = getActiveTabElement();
    if (!tab || !navDock || !dockLens) return;
    const dockRect = navDock.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    lensPhysics.targetX = tabRect.left - dockRect.left;
    lensPhysics.targetW = tabRect.width;

    if (instant || !lensPhysics.initialized || prefersReducedMotion.matches) {
      lensPhysics.x = lensPhysics.targetX;
      lensPhysics.w = lensPhysics.targetW;
      lensPhysics.vx = 0;
      lensPhysics.vw = 0;
      lensPhysics.initialized = true;
      dockLens.style.width = `${lensPhysics.w.toFixed(1)}px`;
      dockLens.style.transform = `translate3d(${lensPhysics.x.toFixed(2)}px, 0, 0)`;
    }
    dockLens.classList.add('is-visible');
  }

  function stepLensPhysics(dt) {
    if (!lensPhysics.initialized || !dockLens) return;
    const k = 340; // spring stiffness
    const d = 27;  // damping for subtle organic liquid settle

    const ax = (lensPhysics.targetX - lensPhysics.x) * k - lensPhysics.vx * d;
    const aw = (lensPhysics.targetW - lensPhysics.w) * k - lensPhysics.vw * d;

    lensPhysics.vx += ax * dt;
    lensPhysics.vw += aw * dt;
    lensPhysics.x += lensPhysics.vx * dt;
    lensPhysics.w += lensPhysics.vw * dt;

    // Velocity-coupled horizontal liquid stretch
    const speed = Math.abs(lensPhysics.vx);
    const stretch = Math.min(0.14, speed * 0.00018);
    const scaleX = 1 + stretch;
    const scaleY = 1 - stretch * 0.42;

    dockLens.style.width = `${Math.max(24, lensPhysics.w).toFixed(1)}px`;
    dockLens.style.transform = `translate3d(${lensPhysics.x.toFixed(2)}px, 0, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
  }

  dockTabs.forEach((tab) => {
    tab.addEventListener('pointerenter', () => {
      if (window.matchMedia('(hover: hover)').matches) {
        lensPhysics.hoveredTab = tab;
        syncDockLensTarget(false);
      }
    });
    tab.addEventListener('click', (e) => {
      e.preventDefault();
      markInteracted();
      const target = tab.dataset.view;
      if (target === 'home' || target === state.activeChapter) {
        closeChapter(true);
      } else {
        openChapter(target);
      }
    });
  });

  if (navDock) {
    navDock.addEventListener('pointerleave', () => {
      lensPhysics.hoveredTab = null;
      syncDockLensTarget(false);
    });
  }

  /* ========================================================================
     6. Chapter Folio Navigation & Choreography
     ======================================================================== */
  function updateActiveTabStates() {
    const key = state.activeChapter || 'home';
    dockTabs.forEach((t) => {
      const active = t.dataset.view === key;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
    syncDockLensTarget(false);
  }

  function openChapter(id, updateHash = true) {
    const chapter = CHAPTER_MAP[id];
    const section = document.getElementById(id);
    if (!chapter || !section) return;

    if (state.isCinema) setCinema(false);
    markInteracted();

    state.activeChapter = id;
    atelier.classList.add('has-folio');
    stage.classList.remove('is-pannable');

    sections.forEach((s) => s.classList.toggle('active', s === section));

    folioShell.classList.add('is-open');
    folioShell.classList.toggle('is-wide', Boolean(chapter.wide) && !state.isExpanded);
    folioShell.setAttribute('aria-hidden', 'false');

    if (folioRoman) folioRoman.textContent = chapter.roman;
    if (folioLabel) folioLabel.textContent = chapter.label;

    if (folioScroll) {
      folioScroll.scrollTop = 0;
      updateScrollProgress();
    }

    // Bespoke panoramic camera choreography keeping Aarya unobstructed on the right
    if (!isPortraitMobile()) {
      state.uTarget = chapter.u;
      state.vTarget = 0.5;
      state.zoomTarget = chapter.zoom;
    } else {
      state.uTarget = 0.5;
      state.vTarget = 0.24;
      state.zoomTarget = 1.04;
    }

    updateActiveTabStates();

    if (updateHash) {
      history.replaceState(null, '', `#${id}`);
    }
  }

  function closeChapter(updateHash = true) {
    state.activeChapter = null;
    state.isExpanded = false;
    atelier.classList.remove('has-folio');
    folioShell.classList.remove('is-open', 'is-wide', 'is-expanded');
    folioShell.setAttribute('aria-hidden', 'true');
    if (folioExpand) folioExpand.setAttribute('aria-pressed', 'false');

    state.uTarget = 0.76;
    state.vTarget = 0.5;
    state.zoomTarget = 1.0;

    stage.classList.toggle('is-pannable', state.panRangeX > 24);
    updateActiveTabStates();

    if (updateHash && location.hash) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  // Mobile tactile swipe-down-to-dismiss on the Liquid Glass sheet handle
  const folioBarEl = document.querySelector('.folio-bar');
  if (folioBarEl) {
    let sheetStartY = 0;
    let sheetDragging = false;
    folioBarEl.addEventListener(
      'touchstart',
      (e) => {
        if (!isPortraitMobile() || !state.activeChapter || e.touches.length !== 1) return;
        sheetStartY = e.touches[0].clientY;
        sheetDragging = true;
        folioShell.style.transition = 'none';
      },
      { passive: true }
    );
    folioBarEl.addEventListener(
      'touchmove',
      (e) => {
        if (!sheetDragging) return;
        const dy = Math.max(0, e.touches[0].clientY - sheetStartY);
        folioShell.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
      },
      { passive: true }
    );
    const finishSheetSwipe = (e) => {
      if (!sheetDragging) return;
      sheetDragging = false;
      folioShell.style.transition = '';
      folioShell.style.transform = '';
      const endY = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : sheetStartY;
      if (endY - sheetStartY > 70) {
        closeChapter(true);
      }
    };
    folioBarEl.addEventListener('touchend', finishSheetSwipe, { passive: true });
    folioBarEl.addEventListener('touchcancel', finishSheetSwipe, { passive: true });
  }

  function stepChapter(delta) {
    if (!state.activeChapter) {
      openChapter(delta > 0 ? CHAPTERS[0].id : CHAPTERS[CHAPTERS.length - 1].id);
      return;
    }
    const idx = CHAPTERS.findIndex((c) => c.id === state.activeChapter);
    const nextIdx = (idx + delta + CHAPTERS.length) % CHAPTERS.length;
    openChapter(CHAPTERS[nextIdx].id);
  }

  if (folioClose) folioClose.addEventListener('click', () => closeChapter(true));
  if (folioPrev) folioPrev.addEventListener('click', () => stepChapter(-1));
  if (folioNext) folioNext.addEventListener('click', () => stepChapter(1));

  if (folioExpand) {
    folioExpand.addEventListener('click', () => {
      state.isExpanded = !state.isExpanded;
      folioShell.classList.toggle('is-expanded', state.isExpanded);
      folioExpand.setAttribute('aria-pressed', String(state.isExpanded));
      const ch = CHAPTER_MAP[state.activeChapter];
      folioShell.classList.toggle('is-wide', Boolean(ch && ch.wide) && !state.isExpanded);
    });
  }

  // Loupe clicks open corresponding chapter
  loupeEls.forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openChapter(el.dataset.view);
    });
  });

  // Folio scroll golden progress hairline
  function updateScrollProgress() {
    if (!folioScroll || !folioProgress) return;
    const max = folioScroll.scrollHeight - folioScroll.clientHeight;
    const pct = max > 4 ? Math.min(1, Math.max(0, folioScroll.scrollTop / max)) : 0;
    folioProgress.style.transform = `scaleX(${pct.toFixed(4)})`;
  }

  if (folioScroll) {
    folioScroll.addEventListener('scroll', updateScrollProgress, { passive: true });
  }

  /* ========================================================================
     7. Interactive Canvas Panning, Caustic Click Ripples & Horizon Compass
     ======================================================================== */
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.loupe')) return;

    // Clicking the open painting while a folio is open dismisses the folio cleanly
    if (state.activeChapter) {
      closeChapter(true);
      return;
    }

    state.isDragging = true;
    state.dragStartX = e.clientX;
    state.dragStartU = state.uTarget;
    state.dragMoved = 0;
    stage.classList.add('is-dragging');
    try {
      stage.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  stage.addEventListener('pointermove', (e) => {
    state.pointerX = e.clientX / Math.max(1, state.vw);
    state.pointerY = e.clientY / Math.max(1, state.vh);
    state.pointerActive = true;

    if (state.isDragging && state.panRangeX > 24) {
      const dx = e.clientX - state.dragStartX;
      state.dragMoved = Math.max(state.dragMoved, Math.abs(dx));
      if (state.dragMoved > 5) markInteracted();
      const du = -dx / state.panRangeX;
      state.uTarget = Math.max(0, Math.min(1, state.dragStartU + du));
    }
  });

  function endStageDrag(e) {
    if (!state.isDragging) return;
    state.isDragging = false;
    stage.classList.remove('is-dragging');

    // A short click on the open painting emits a luminous optical water-caustic ripple
    if (state.dragMoved < 8 && !state.activeChapter) {
      const rect = paintingLayer.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const u = (e.clientX - rect.left) / rect.width;
        const v = (e.clientY - rect.top) / rect.height;
        spawnRipple(u, v);
      }
    }
  }

  stage.addEventListener('pointerup', endStageDrag);
  stage.addEventListener('pointercancel', endStageDrag);

  function spawnRipple(u, v) {
    state.ripples.push({ x: u, y: v, start: performance.now() * 0.001 });
    if (state.ripples.length > 4) state.ripples.shift();
  }

  // Horizon compass drag scrubbing
  if (panCompass && panTrack) {
    let compassDragging = false;
    const scrubFromEvent = (e) => {
      const rect = panTrack.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      state.uTarget = t;
      markInteracted();
    };
    panCompass.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      compassDragging = true;
      scrubFromEvent(e);
      try {
        panCompass.setPointerCapture(e.pointerId);
      } catch (_) {}
    });
    panCompass.addEventListener('pointermove', (e) => {
      if (compassDragging) scrubFromEvent(e);
    });
    const stopCompass = () => {
      compassDragging = false;
    };
    panCompass.addEventListener('pointerup', stopCompass);
    panCompass.addEventListener('pointercancel', stopCompass);
  }

  /* ========================================================================
     8. Pointer-Tracked Specular Rim Light + Proximity Loupe Blooming
     ======================================================================== */
  const specularTargets = Array.from(document.querySelectorAll('.lg-surface, .project-card'));
  const tiltCards = Array.from(document.querySelectorAll('.project-card'));

  tiltCards.forEach((card) => {
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });

  window.addEventListener(
    'pointermove',
    (e) => {
      state.pointerX = e.clientX / Math.max(1, state.vw);
      state.pointerY = e.clientY / Math.max(1, state.vh);
      state.pointerActive = true;

      // Update specular light vector on visible glass surfaces
      for (let i = 0; i < specularTargets.length; i++) {
        const el = specularTargets[i];
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        // Only compute when pointer is near or inside the surface
        const pad = 160;
        if (
          e.clientX >= rect.left - pad &&
          e.clientX <= rect.right + pad &&
          e.clientY >= rect.top - pad &&
          e.clientY <= rect.bottom + pad
        ) {
          const nx = (e.clientX - rect.left) / rect.width;
          const ny = (e.clientY - rect.top) / rect.height;
          el.style.setProperty('--lx', `${(nx * 100).toFixed(1)}%`);
          el.style.setProperty('--ly', `${(ny * 100).toFixed(1)}%`);
          if (
            !prefersReducedMotion.matches &&
            el.classList.contains('project-card') &&
            nx >= 0 &&
            nx <= 1 &&
            ny >= 0 &&
            ny <= 1
          ) {
            const rx = (0.5 - ny) * 3.4;
            const ry = (nx - 0.5) * 3.8;
            el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
            el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
          }
        }
      }

      // Proximity-bloom architectural loupes on open canvas
      if (!state.activeChapter && !state.isCinema) {
        for (let i = 0; i < loupeEls.length; i++) {
          const el = loupeEls[i];
          const r = el.getBoundingClientRect();
          const cx = r.left + r.width * 0.5;
          const cy = r.top + r.height * 0.5;
          const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
          el.classList.toggle('is-near', dist < 135);
        }
      }
    },
    { passive: true }
  );

  /* ========================================================================
     9. Copy-to-Clipboard & Fine-Art Lightbox
     ======================================================================== */
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const value = btn.dataset.copy;
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      const labelEl = btn.querySelector('.copy-text');
      const prev = labelEl ? labelEl.textContent : 'Copy';
      btn.classList.add('is-copied');
      if (labelEl) labelEl.textContent = 'Copied ✓';
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => {
        btn.classList.remove('is-copied');
        if (labelEl) labelEl.textContent = prev;
      }, 1800);
    });
  });

  function openLightbox(src, alt) {
    if (!lightbox || !lightboxImg) return;
    lightboxImg.src = src;
    lightboxImg.alt = alt || '';
    lightbox.hidden = false;
    requestAnimationFrame(() => lightbox.classList.add('is-open'));
  }

  function closeLightbox() {
    if (!lightbox || lightbox.hidden) return;
    lightbox.classList.remove('is-open');
    setTimeout(() => {
      lightbox.hidden = true;
      lightboxImg.src = '';
    }, 280);
  }

  document.querySelectorAll('[data-lightbox]').forEach((el) => {
    el.addEventListener('click', () => {
      const img = el.querySelector('img');
      if (img) openLightbox(img.currentSrc || img.src, img.alt);
    });
  });

  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightbox) {
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });
  }

  /* ========================================================================
     10. Keyboard Navigation
     ======================================================================== */
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'Escape') {
      if (lightbox && !lightbox.hidden) {
        closeLightbox();
      } else if (state.isCinema) {
        setCinema(false);
      } else if (state.activeChapter) {
        closeChapter(true);
      }
      return;
    }

    if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      setCinema(!state.isCinema);
      return;
    }

    if (e.key >= '1' && e.key <= '5') {
      const ch = CHAPTERS[Number(e.key) - 1];
      if (ch) openChapter(ch.id);
      return;
    }

    if (e.key === 'ArrowRight') {
      if (state.activeChapter) {
        stepChapter(1);
      } else if (state.panRangeX > 24) {
        state.uTarget = Math.min(1, state.uTarget + 0.12);
      }
    } else if (e.key === 'ArrowLeft') {
      if (state.activeChapter) {
        stepChapter(-1);
      } else if (state.panRangeX > 24) {
        state.uTarget = Math.max(0, state.uTarget - 0.12);
      }
    }
  });

  /* ========================================================================
     11. WebGL2 Depth-Occluded Atmospheric Light & Optical Caustic Shader
         (Zero distortion to portrait pixels — pure layered light physics!)
     ======================================================================== */
  function createAtmosphereEngine(canvas) {
    if (!canvas || prefersReducedMotion.matches) return null;

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'default',
    });

    if (!gl) return createCanvas2DFallback(canvas);

    const vsSource = `#version 300 es
      in vec2 aPos;
      out vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        vUv.y = 1.0 - vUv.y;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }`;

    const fsSource = `#version 300 es
      precision highp float;
      in vec2 vUv;
      out vec4 fragColor;

      uniform sampler2D uDepth;
      uniform float uHasDepth;
      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec2 uPointer;
      uniform float uMode; // 0 = golden, 1 = aegean, 2 = nocturne
      uniform vec3 uRipples[4]; // xy = uv, z = age seconds

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = p * 2.02 + vec2(11.3, 7.1);
          a *= 0.5;
        }
        return v;
      }

      // Soft bokeh golden air motes
      float motesLayer(vec2 uv, float scale, float speed, float time, vec2 ptr) {
        vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
        vec2 p = uv * aspect * scale;
        p.x -= time * speed * 0.42;
        p.y += sin(time * 0.35 + p.x * 0.5) * 0.25;

        // Subtle wake around cursor
        vec2 delta = (uv - ptr) * aspect;
        float ptrDist = length(delta);
        p += normalize(delta + 0.0001) * exp(-ptrDist * 7.0) * 0.22;

        vec2 id = floor(p);
        vec2 gv = fract(p) - 0.5;
        float rnd = hash(id);
        vec2 offset = vec2(
          sin(time * (0.4 + rnd * 0.5) + rnd * 6.283) * 0.28,
          cos(time * (0.35 + rnd * 0.4) + rnd * 12.56) * 0.28
        );
        float d = length(gv - offset);
        float size = mix(0.025, 0.085, hash(id + 3.17));
        float twinkle = 0.55 + 0.45 * sin(time * (1.2 + rnd * 2.0) + rnd * 19.0);
        float m = smoothstep(size, size * 0.12, d) * twinkle;
        return m * step(0.62, rnd);
      }

      void main() {
        vec2 uv = vUv;
        float aspect = uResolution.x / max(1.0, uResolution.y);

        // Depth sample (only valid on landscape desktop painting)
        float depth = 0.0;
        float edgeRim = 0.0;
        if (uHasDepth > 0.5) {
          depth = texture(uDepth, uv).r;
          vec2 texel = vec2(2.0 / 640.0, 2.0 / 240.0);
          float dL = texture(uDepth, uv - vec2(texel.x, 0.0)).r;
          float dR = texture(uDepth, uv + vec2(texel.x, 0.0)).r;
          float dU = texture(uDepth, uv - vec2(0.0, texel.y)).r;
          float dD = texture(uDepth, uv + vec2(0.0, texel.y)).r;
          // Sunlit left-facing rim bevel along Corinthian columns & figure
          float leftEdge = clamp((depth - dL) * 2.6, 0.0, 1.0);
          float topEdge = clamp((depth - dU) * 1.8, 0.0, 1.0);
          edgeRim = (leftEdge * 0.72 + topEdge * 0.45) * smoothstep(0.18, 0.72, depth);
        }

        // 1. Depth-occluded crepuscular Mediterranean sunbeams from upper-left sky
        vec2 sunOrigin = vec2(0.06, 0.14);
        vec2 toSun = uv - sunOrigin;
        float angle = atan(toSun.y, toSun.x * aspect);
        float dist = length(vec2(toSun.x * aspect, toSun.y));
        float rayNoise = fbm(vec2(angle * 7.5 + uTime * 0.04, dist * 1.4 - uTime * 0.06));
        float shafts = pow(clamp(rayNoise, 0.0, 1.0), 2.1);
        float radialFade = smoothstep(1.9, 0.05, dist);
        // Occlude shafts gently behind foreground subject so Aarya stays crisp
        float skyVisibility = 1.0 - depth * 0.84;
        float crepuscular = shafts * radialFade * skyVisibility * 0.15;

        // 2. Soft drifting warm cloud luminescence on upper sky
        float cloudBreath = fbm(uv * vec2(3.6, 2.4) + vec2(uTime * 0.02, -uTime * 0.012));
        float skyBand = smoothstep(0.66, 0.05, uv.y) * skyVisibility;
        float skyGlow = smoothstep(0.45, 0.85, cloudBreath) * skyBand * 0.075;

        // 3. Drifting golden pollen motes (two parallax depth layers)
        float m1 = motesLayer(uv, 7.5, 0.055, uTime, uPointer);
        float m2 = motesLayer(uv + vec2(0.37, 0.19), 13.0, 0.032, uTime, uPointer) * 0.65;
        float motes = (m1 + m2) * (0.28 + 0.22 * skyBand);

        // 4. Interactive expanding optical water-caustic click ripples with prismatic RGB dispersion
        vec3 causticRGB = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          float age = uRipples[i].z;
          if (age > 0.0 && age < 2.8) {
            vec2 d = (uv - uRipples[i].xy) * vec2(aspect, 1.0);
            float r = length(d) - depth * 0.028;
            float waveR = age * 0.34;
            float ang = atan(d.y, d.x);
            float shimmer = 0.65 + 0.35 * sin(ang * 9.0 + uTime * 3.2 + fbm(uv * 8.0) * 2.5);
            float fade = (1.0 - age / 2.8) * smoothstep(0.0, 0.07, age);

            // Wavelength-dependent chromatic phase shift across crystal wave crest
            float ringR = exp(-pow((r - (waveR + 0.005)) * 25.0, 2.0));
            float ringG = exp(-pow((r - waveR) * 26.0, 2.0));
            float ringB = exp(-pow((r - (waveR - 0.005)) * 25.0, 2.0));
            float subRing = exp(-pow((r - waveR * 0.83) * 34.0, 2.0)) * 0.52;
            vec3 prism = vec3(ringR + subRing * 0.9, ringG + subRing, ringB + subRing * 1.12);
            causticRGB += prism * shimmer * fade * 0.38;
          }
        }

        // 5. Subtle pointer sunlit aureole glow
        vec2 ptrDelta = (uv - uPointer) * vec2(aspect, 1.0);
        float ptrGlow = exp(-dot(ptrDelta, ptrDelta) * 16.0) * 0.065;

        // Atmosphere pigment tinting
        vec3 sunColor = vec3(1.0, 0.88, 0.66);      // Golden Hour Venetian Sun
        vec3 rimColor = vec3(1.0, 0.86, 0.58);
        vec3 causticTint = vec3(1.0, 0.94, 0.84);

        if (uMode > 0.5 && uMode < 1.5) {
          // Aegean Prism
          sunColor = vec3(0.84, 0.94, 1.0);
          rimColor = vec3(0.88, 0.95, 1.0);
          causticTint = vec3(0.82, 0.95, 1.0);
        } else if (uMode > 1.5) {
          // Nocturne Candlelight
          sunColor = vec3(0.96, 0.68, 0.36);
          rimColor = vec3(1.0, 0.74, 0.42);
          causticTint = vec3(1.0, 0.80, 0.56);
          crepuscular *= 0.82;
          edgeRim *= 1.35;
        }

        vec3 col =
          sunColor * (crepuscular + skyGlow + ptrGlow) +
          rimColor * (edgeRim * 0.19) +
          sunColor * (motes * 0.85) +
          causticRGB * causticTint;

        float alpha = clamp(max(col.r, max(col.g, col.b)), 0.0, 0.85);
        fragColor = vec4(col, alpha);
      }`;

    function compile(type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    const vs = compile(gl.VERTEX_SHADER, vsSource);
    const fs = compile(gl.FRAGMENT_SHADER, fsSource);
    if (!vs || !fs) return createCanvas2DFallback(canvas);

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      return createCanvas2DFallback(canvas);
    }

    gl.useProgram(prog);

    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    // Load depth map texture for landscape occlusion & Fresnel column rim light
    const depthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    let depthLoaded = false;
    const depthImg = new Image();
    depthImg.decoding = 'async';
    depthImg.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, depthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, depthImg);
      depthLoaded = true;
    };
    depthImg.src = '/assets/living/portrait-depth.webp';

    const loc = {
      uDepth: gl.getUniformLocation(prog, 'uDepth'),
      uHasDepth: gl.getUniformLocation(prog, 'uHasDepth'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uResolution: gl.getUniformLocation(prog, 'uResolution'),
      uPointer: gl.getUniformLocation(prog, 'uPointer'),
      uMode: gl.getUniformLocation(prog, 'uMode'),
      uRipples: gl.getUniformLocation(prog, 'uRipples'),
    };

    const rippleArray = new Float32Array(12);

    return {
      resize(w, h) {
        // Render atmospheric light at crisp half-retina resolution for zero GPU overhead
        const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
        canvas.width = Math.max(1, Math.round(w * dpr * 0.65));
        canvas.height = Math.max(1, Math.round(h * dpr * 0.65));
        gl.viewport(0, 0, canvas.width, canvas.height);
      },
      render(nowSec) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(prog);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, depthTex);
        gl.uniform1i(loc.uDepth, 0);
        gl.uniform1f(loc.uHasDepth, depthLoaded && !isPortraitMobile() ? 1.0 : 0.0);
        gl.uniform1f(loc.uTime, nowSec);
        gl.uniform2f(loc.uResolution, canvas.width, canvas.height);
        gl.uniform2f(loc.uPointer, state.ptrU, state.ptrV);
        gl.uniform1f(loc.uMode, ATMOSPHERES[state.atmosphereIndex].modeIndex);

        for (let i = 0; i < 4; i++) {
          const r = state.ripples[i];
          if (r) {
            rippleArray[i * 3] = r.x;
            rippleArray[i * 3 + 1] = r.y;
            rippleArray[i * 3 + 2] = Math.max(0, nowSec - r.start);
          } else {
            rippleArray[i * 3] = 0;
            rippleArray[i * 3 + 1] = 0;
            rippleArray[i * 3 + 2] = 99.0;
          }
        }
        gl.uniform3fv(loc.uRipples, rippleArray);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
    };
  }

  function createCanvas2DFallback(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const motes = Array.from({ length: 32 }, (_, i) => ({
      x: (i * 0.6180339) % 1,
      y: ((i * 0.381966) % 0.72) + 0.06,
      r: 1.4 + (i % 4) * 0.85,
      s: 0.005 + (i % 5) * 0.002,
      p: i * 1.7,
    }));

    return {
      resize(w, h) {
        canvas.width = Math.max(1, Math.round(w * 0.5));
        canvas.height = Math.max(1, Math.round(h * 0.5));
      },
      render(t) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        // Soft upper-left golden sunshaft glow
        const grad = ctx.createRadialGradient(w * 0.1, h * 0.14, 10, w * 0.14, h * 0.2, w * 0.65);
        grad.addColorStop(0, 'rgba(255, 232, 180, 0.14)');
        grad.addColorStop(0.5, 'rgba(255, 224, 165, 0.04)');
        grad.addColorStop(1, 'rgba(255, 224, 165, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Drifting golden air motes
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const x = ((m.x + t * m.s) % 1) * w;
          const y = (m.y + Math.sin(t * 0.6 + m.p) * 0.018) * h;
          const a = 0.22 + 0.2 * Math.sin(t * 1.4 + m.p);
          ctx.fillStyle = `rgba(255, 238, 198, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x, y, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      },
    };
  }

  const atmosphereEngine = createAtmosphereEngine(atmosCanvas);

  /* ========================================================================
     12. Unified 60fps Animation Loop (Camera, Lens Physics, Compass & Optics)
     ======================================================================== */
  let lastFrame = performance.now();

  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) {
      lastFrame = now;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) * 0.001));
    lastFrame = now;

    // Gentle hover parallax on open canvas (never dizzying, purely gallery poise)
    if (!state.activeChapter && !state.isDragging && !isPortraitMobile() && state.pointerActive) {
      const dx = (state.pointerX - 0.5) * 2; // [-1..1]
      const dy = (state.pointerY - 0.5) * 2;
      state.pxTarget = -dx * Math.min(34, state.panRangeX * 0.055);
      state.pyTarget = -dy * 6;
    } else {
      state.pxTarget = 0;
      state.pyTarget = 0;
    }

    const smooth = prefersReducedMotion.matches ? 1 : 1 - Math.exp(-6.2 * dt);
    const dragSmooth = state.isDragging ? 1 - Math.exp(-16 * dt) : smooth;

    state.uCurrent += (state.uTarget - state.uCurrent) * dragSmooth;
    state.vCurrent += (state.vTarget - state.vCurrent) * smooth;
    state.zoomCurrent += (state.zoomTarget - state.zoomCurrent) * smooth;
    state.pxCurrent += (state.pxTarget - state.pxCurrent) * smooth;
    state.pyCurrent += (state.pyTarget - state.pyCurrent) * smooth;

    // Clamp pixel translation so the painting NEVER exposes edges
    const txRaw = -state.uCurrent * state.panRangeX + state.pxCurrent;
    const tx = Math.max(-state.panRangeX, Math.min(0, txRaw));
    const tyRaw = -state.vCurrent * state.panRangeY + state.pyCurrent;
    const ty = Math.max(-state.panRangeY, Math.min(0, tyRaw));

    paintingLayer.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;

    // Smooth camera zoom anchored around the right portrait focus on desktop
    const originX = isPortraitMobile() ? '50%' : '74%';
    const originY = isPortraitMobile() ? '30%' : '46%';
    cameraEl.style.transformOrigin = `${originX} ${originY}`;
    cameraEl.style.transform = `scale(${state.zoomCurrent.toFixed(4)})`;

    // Sync panoramic horizon compass thumb
    if (panThumb && state.panRangeX > 24) {
      const clampedU = Math.max(0, Math.min(1, -tx / state.panRangeX));
      panThumb.style.left = `${(12 + clampedU * 76).toFixed(2)}%`;
    }

    // Map viewport pointer to exact painting-layer UV coordinates
    state.ptrU = (state.pointerX * state.vw - tx) / Math.max(1, state.rw);
    state.ptrV = (state.pointerY * state.vh - ty) / Math.max(1, state.rh);

    // Step liquid navigation lens spring
    stepLensPhysics(dt);

    // Render WebGL2 atmospheric light field
    if (atmosphereEngine) {
      atmosphereEngine.render(now * 0.001);
    }
  }

  /* ========================================================================
     13. Boot & Lifecycle Sync
     ======================================================================== */
  initOpticalDisplacement();

  function onReady() {
    layoutPainting();
    updateActiveTabStates();
    syncDockLensTarget(true);

    const hashId = location.hash ? location.hash.slice(1) : '';
    if (hashId && CHAPTER_MAP[hashId]) {
      openChapter(hashId, false);
    }
  }

  window.addEventListener('resize', () => {
    layoutPainting();
    syncDockLensTarget(true);
  });

  window.addEventListener('hashchange', () => {
    const hashId = location.hash ? location.hash.slice(1) : '';
    if (hashId && CHAPTER_MAP[hashId]) {
      openChapter(hashId, false);
    } else if (!hashId && state.activeChapter) {
      closeChapter(false);
    }
  });

  if (paintingImg.complete && paintingImg.naturalWidth > 0) {
    paintingImg.decode().catch(() => {}).finally(onReady);
  } else {
    paintingImg.addEventListener('load', () => {
      paintingImg.decode().catch(() => {}).finally(onReady);
    });
    // Ensure UI initializes promptly even while painting streams in
    onReady();
  }

  // Re-measure dock lens once web fonts finish loading so pill width is pixel-perfect
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => syncDockLensTarget(true));
  }

  requestAnimationFrame(tick);
})();
