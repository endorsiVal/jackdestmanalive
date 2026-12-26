import * as THREE from '../vendor/three.module.min.js';
import {
  PLANET_RADIUS,
  LANDMARKS,
  getSurfaceRadius,
  buildLaurelPositions
} from './data.js';

/**
 * Reusable Classical Corinthian Column with stepped Attic base, fluted sunlit marble shaft, and gilded capital.
 */
function createCorinthianColumn(mats, height = 2.6, radius = 0.21) {
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.75, 0.20, radius * 2.75), mats.marbleBright);
  plinth.position.y = 0.10;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.10, radius * 0.22, 6, 14), mats.marbleBright);
  torus.rotation.x = Math.PI / 2;
  torus.position.y = 0.24;
  g.add(torus);

  const shaftH = Math.max(0.5, height - 0.52);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.88, radius, shaftH, 12),
    mats.marbleFluted
  );
  shaft.position.y = 0.24 + shaftH * 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  const bell = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.30, radius * 0.88, 0.22, 10),
    mats.goldLeaf
  );
  bell.position.y = 0.24 + shaftH + 0.10;
  g.add(bell);

  const abacus = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.85, 0.14, radius * 2.85), mats.marbleBright);
  abacus.position.y = 0.24 + shaftH + 0.25;
  abacus.castShadow = true;
  g.add(abacus);

  return g;
}

/**
 * Sleek, low-profile terraced Roman ivory-marble podium hugging the curved planet surface
 * seamlessly (recessed subterranean anchor tucked cleanly inside the globe — ZERO bulky barrel drums!).
 */
function createAnchoredPodium(mats, radiusTop, height = 0.22, radialSegments = 28) {
  const g = new THREE.Group();

  // Subterranean tapered ivory-stone anchor nested below surface curvature so edges never float
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop + 0.16, radiusTop - 0.15, 0.85, radialSegments),
    mats.marbleDark
  );
  skirt.position.y = -0.46;
  skirt.receiveShadow = true;
  g.add(skirt);

  // Crisp lower travertine marble step
  const step1 = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop + 0.14, radiusTop + 0.20, height * 0.55, radialSegments),
    mats.marble
  );
  step1.position.y = height * 0.18;
  step1.receiveShadow = true;
  step1.castShadow = true;
  g.add(step1);

  // Gleaming Roman checkerboard mosaic terrace floor
  const step2 = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusTop + 0.06, height * 0.55, radialSegments),
    mats.mosaic
  );
  step2.position.y = height * 0.68;
  step2.receiveShadow = true;
  g.add(step2);

  // Delicate gilded brass trim inlay
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radiusTop - 0.03, 0.038, 6, 36), mats.goldLeaf);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = height - 0.02;
  g.add(rim);

  return g;
}

/**
 * Shimmering Golden Arrival Pad marking the front entrance of every monument.
 */
function createArrivalPad(mats, x, z, accentHex) {
  const g = new THREE.Group();
  g.position.set(x, 0.035, z);

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.12, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#f6d78a'),
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  outerRing.rotation.x = -Math.PI / 2;
  g.add(outerRing);

  const innerDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.90, 32),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.20,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = -0.01;
  g.add(innerDisc);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.goldLeaf);
  beacon.position.y = 0.72;
  g.add(beacon);

  return { group: g, outerRing, beacon };
}

/**
 * 1. THE FRESCO BELVEDERE (Spawn Overlook)
 * Gleaming travertine & verde-antique mosaic crown framed on left & right by fluted Corinthian
 * columns draped cleanly with folded Pompeian crimson velvet banners, olive urns, and Aarya's portrait!
 */
function buildBelvedere(mats) {
  const g = new THREE.Group();

  // Sleek flush Roman mosaic terrace + gilded brass curb
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.38, 3.46, 0.44, 36), mats.mosaic);
  floor.position.y = -0.19;
  floor.receiveShadow = true;
  g.add(floor);

  const curb = new THREE.Mesh(new THREE.TorusGeometry(3.40, 0.075, 8, 44), mats.marbleBright);
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.02;
  g.add(curb);

  const trim = new THREE.Mesh(new THREE.TorusGeometry(3.30, 0.032, 6, 44), mats.goldLeaf);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.055;
  g.add(trim);

  // Twin Corinthian colonnade wings flanking left & right (wide-open center vista!)
  for (const s of [-1, 1]) {
    const col1 = createCorinthianColumn(mats, 3.05, 0.22);
    col1.position.set(s * 3.12, 0.02, -0.92);
    g.add(col1);

    const col2 = createCorinthianColumn(mats, 2.38, 0.18);
    col2.position.set(s * 3.30, 0.02, 0.58);
    g.add(col2);

    // Properly anchored Pompeian crimson velvet swag banner draped BETWEEN col1 & col2 (zero X-scale offset!)
    const swagGroup = new THREE.Group();
    const drapeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 3.12, 2.66, -0.88),
      new THREE.Vector3(s * 3.21, 1.92, -0.14),
      new THREE.Vector3(s * 3.30, 2.08, 0.56)
    ]);
    const drapeTube = new THREE.Mesh(new THREE.TubeGeometry(drapeCurve, 18, 0.11, 8, false), mats.crimsonDrapery);
    drapeTube.castShadow = true;
    swagGroup.add(drapeTube);

    // Hanging crimson silk valance cloth directly beneath the forward column capital
    const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1.25), mats.crimsonDrapery);
    pennant.position.set(s * 3.12, 1.98, -0.66);
    pennant.rotation.y = s * -0.42;
    pennant.castShadow = true;
    swagGroup.add(pennant);

    const goldHem = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.04), mats.goldLeaf);
    goldHem.position.set(s * 3.12, 1.36, -0.66);
    goldHem.rotation.y = s * -0.42;
    swagGroup.add(goldHem);

    g.add(swagGroup);

    // Classical marble urn with sunlit olive crown guarding forward-left & forward-right
    const urnPed = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.52), mats.marbleBright);
    urnPed.position.set(s * 2.52, 0.34, -2.02);
    urnPed.castShadow = true;
    g.add(urnPed);

    const urnBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.14, 0.38, 12), mats.marbleBright);
    urnBowl.position.set(s * 2.52, 0.88, -2.02);
    g.add(urnBowl);

    const oliveCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.30, 1), mats.oliveHighlight);
    oliveCrown.position.set(s * 2.52, 1.22, -2.02);
    oliveCrown.scale.set(1.08, 0.86, 1.08);
    g.add(oliveCrown);
  }

  // Sculpted Marble & Gold Impasto Portrait Easel of Aarya on the right terrace flank
  const steleGroup = new THREE.Group();
  steleGroup.position.set(2.48, 0.02, 1.62);
  steleGroup.rotation.y = -0.72;
  const stelePed = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.56, 0.30), mats.marbleBright);
  stelePed.position.y = 0.28;
  stelePed.castShadow = true;
  steleGroup.add(stelePed);

  const steleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.12, 0.11), mats.goldLeaf);
  steleFrame.position.y = 1.12;
  steleFrame.castShadow = true;
  steleGroup.add(steleFrame);

  const portraitCanvas = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), mats.aaryaPortraitFrame);
  portraitCanvas.position.set(0, 1.12, 0.062);
  steleGroup.add(portraitCanvas);
  g.add(steleGroup);

  return { group: g, animate: null };
}

/**
 * 2. CAPITOL OF CREATION — YOUTUBE OFFICE
 * Gleaming ivory-marble U.S. Capitol Rotunda fused with YouTube's crimson-and-gold studio crest!
 */
function buildYouTubeCapitol(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.72, 0.24, 28));
  const y0 = 0.22;

  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(3.75, 1.62, 2.48), mats.marble);
  mainWing.position.set(0, y0 + 0.80, -0.18);
  mainWing.castShadow = true;
  mainWing.receiveShadow = true;
  g.add(mainWing);

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(4.02, 0.18, 2.75), mats.marbleBright);
  cornice.position.set(0, y0 + 1.66, -0.18);
  cornice.castShadow = true;
  g.add(cornice);

  // Front Portico: 4 Fluted Corinthian Columns + Triangular Pediment
  for (const cx of [-1.14, -0.40, 0.40, 1.14]) {
    const col = createCorinthianColumn(mats, 1.68, 0.14);
    col.position.set(cx, y0, 1.46);
    g.add(col);
  }
  const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.16, 0.90), mats.marbleBright);
  porticoRoof.position.set(0, y0 + 1.74, 1.32);
  porticoRoof.castShadow = true;
  g.add(porticoRoof);

  const pedShape = new THREE.Shape();
  pedShape.moveTo(-1.46, 0);
  pedShape.lineTo(1.46, 0);
  pedShape.lineTo(0, 0.68);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.72, bevelEnabled: false });
  pedGeo.translate(0, 0, -0.36);
  const pediment = new THREE.Mesh(pedGeo, mats.marbleBright);
  pediment.position.set(0, y0 + 1.82, 1.32);
  pediment.castShadow = true;
  g.add(pediment);

  // Iconic Sculpted YouTube Crimson-and-Gold Play Plaque centered on the facade!
  const ytGoldBorder = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.68, 0.08), mats.goldLeaf);
  ytGoldBorder.position.set(0, y0 + 1.02, 1.08);
  g.add(ytGoldBorder);

  const ytBacking = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.60, 0.12), mats.crimsonDrapery);
  ytBacking.position.set(0, y0 + 1.02, 1.11);
  ytBacking.castShadow = true;
  g.add(ytBacking);

  const triShape = new THREE.Shape();
  triShape.moveTo(-0.14, -0.16);
  triShape.lineTo(-0.14, 0.16);
  triShape.lineTo(0.19, 0);
  triShape.closePath();
  const playTri = new THREE.Mesh(new THREE.ExtrudeGeometry(triShape, { depth: 0.06, bevelEnabled: false }), mats.marbleBright);
  playTri.position.set(0, y0 + 1.02, 1.17);
  g.add(playTri);

  // Warm glowing arched studio windows
  for (const wx of [-1.42, 1.42]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.72, 0.08), mats.windowGlow);
    win.position.set(wx, y0 + 0.84, 1.08);
    g.add(win);
  }
  for (const side of [-1, 1]) {
    for (const wz of [-0.80, 0.34]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.44), mats.windowGlow);
      win.position.set(side * 1.89, y0 + 0.84, wz);
      g.add(win);
    }
  }

  // Tiered Sunlit Ivory U.S. Capitol Rotunda Drum + Peristyle Colonnade + Gilded Ribbed Dome!
  const drumBase = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.40, 0.84, 24), mats.marble);
  drumBase.position.set(0, y0 + 2.16, -0.18);
  drumBase.castShadow = true;
  g.add(drumBase);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.78, 8), mats.marbleBright);
    c.position.set(Math.cos(a) * 1.32, y0 + 2.18, -0.18 + Math.sin(a) * 1.32);
    g.add(c);
  }

  const upperDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.54, 20), mats.marbleBright);
  upperDrum.position.set(0, y0 + 2.82, -0.18);
  upperDrum.castShadow = true;
  g.add(upperDrum);

  const drumGlowBand = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 0.22, 20), mats.windowGlow);
  drumGlowBand.position.set(0, y0 + 2.82, -0.18);
  g.add(drumGlowBand);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.14, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mats.marbleBright
  );
  dome.scale.set(1.0, 1.18, 1.0);
  dome.position.set(0, y0 + 3.04, -0.18);
  dome.castShadow = true;
  g.add(dome);

  // Subtle gilded meridian ribs crowning the Capitol Dome!
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.025, 6, 22, Math.PI), mats.goldLeaf);
    rib.scale.set(1.0, 1.18, 1.0);
    rib.position.set(0, y0 + 3.04, -0.18);
    rib.rotation.y = (i / 4) * Math.PI;
    g.add(rib);
  }

  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.48, 12), mats.marbleBright);
  cupola.position.set(0, y0 + 4.48, -0.18);
  g.add(cupola);

  const spireFinial = new THREE.Group();
  spireFinial.position.set(0, y0 + 5.04, -0.18);
  spireFinial.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.042, 8, 18), mats.goldLeaf));
  spireFinial.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), mats.crimsonDrapery));
  g.add(spireFinial);

  // Billowing Pompeian crimson velvet banners with gold rods on both front flanks
  const banners = [];
  for (const s of [-1, 1]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), mats.goldLeaf);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(s * 1.66, y0 + 1.56, 1.16);
    g.add(rod);

    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 1.38, 2, 6), mats.crimsonDrapery);
    banner.position.set(s * 1.66, y0 + 0.88, 1.16);
    g.add(banner);
    banners.push(banner);
  }

  return {
    group: g,
    animate(t) {
      spireFinial.rotation.y = t * 1.15;
      spireFinial.position.y = y0 + 5.04 + Math.sin(t * 2.1) * 0.07;
      banners.forEach((b, i) => {
        b.rotation.x = Math.sin(t * 2.4 + i) * 0.07;
      });
    }
  };
}

/**
 * 3. THE ACROPOLIS CRAG — CLIMBING GYM
 * Angular, faceted sunlit pale-limestone karst bouldering overhang spire paired with
 * a Greek Palaestra marble archway, 18 vibrant climbing holds, crash pads & brass summit bell!
 */
function buildClimbingGym(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.68, 0.22, 24));
  const y0 = 0.20;

  // Angular, faceted karst limestone cliff & steep 45-degree overhanging roof (NO blobby loaves!)
  const sharpRockGeo = new THREE.IcosahedronGeometry(1, 0); // Crisp angular karst facets!
  const cliffBlocks = [
    // Massive vertical rear limestone crag wall
    { p: [-0.25, y0 + 1.25, -0.58], s: [1.55, 1.45, 1.05], r: [0.10, 0.35, -0.06] },
    { p: [0.95, y0 + 1.10, -0.35], s: [1.12, 1.25, 0.92], r: [-0.08, -0.45, 0.12] },
    { p: [-1.12, y0 + 0.95, -0.15], s: [0.95, 1.05, 0.88], r: [0.15, 0.65, -0.14] },
    // Dramatic jutting 45-degree karst bouldering overhang slab!
    { p: [0.12, y0 + 2.38, 0.36], s: [1.52, 0.86, 1.18], r: [0.58, 0.14, -0.08] },
    // Sharp limestone pinnacle spire crowning the summit
    { p: [-0.15, y0 + 3.25, -0.22], s: [0.92, 1.12, 0.82], r: [0.18, 0.85, 0.12] },
    { p: [0.68, y0 + 2.82, -0.18], s: [0.76, 0.84, 0.70], r: [-0.12, -0.30, -0.18] }
  ];
  for (const blk of cliffBlocks) {
    const m = new THREE.Mesh(sharpRockGeo, mats.limestone);
    m.position.set(...blk.p);
    m.scale.set(...blk.s);
    m.rotation.set(...blk.r);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }

  // Sculpted angular bouldering volumes & 18 vibrant climbing holds tracing an authentic roof route!
  const holdColors = ['#e04530', '#f4be34', '#2c84d2', '#3ea65b', '#fff5e4', '#d8589a'];
  const holdMats = holdColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 }));
  const holdGeo = new THREE.OctahedronGeometry(0.135, 0);
  const holdSpots = [
    [-0.90, y0 + 0.65, 0.58], [-0.55, y0 + 1.02, 0.65], [-0.15, y0 + 1.38, 0.68],
    [0.32, y0 + 0.88, 0.72], [0.78, y0 + 1.28, 0.65], [1.18, y0 + 1.05, 0.48],
    [-0.78, y0 + 1.65, 0.78], [-0.28, y0 + 1.92, 0.96], [0.28, y0 + 1.78, 0.94],
    [0.82, y0 + 1.98, 0.92], [-0.52, y0 + 2.28, 1.24], [0.08, y0 + 2.48, 1.36],
    [0.62, y0 + 2.35, 1.26], [-0.15, y0 + 2.88, 0.88], [0.42, y0 + 2.84, 0.72],
    [-0.38, y0 + 3.22, 0.46], [0.12, y0 + 3.52, 0.42], [0.95, y0 + 1.62, 0.52]
  ];
  holdSpots.forEach(([hx, hy, hz], i) => {
    const h = new THREE.Mesh(holdGeo, holdMats[i % holdMats.length]);
    h.position.set(hx, hy, hz);
    h.scale.set(1.25, 0.68, 0.92);
    h.rotation.set(i * 0.7, i * 1.1, 0.3);
    h.castShadow = true;
    g.add(h);
  });

  // Classical Greek Palaestra Entrance Arch & Pediment framing the crag
  for (const s of [-1, 1]) {
    const col = createCorinthianColumn(mats, 2.35, 0.16);
    col.position.set(s * 1.92, y0, 0.92);
    g.add(col);
  }
  const archLintel = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.22, 0.48), mats.marbleBright);
  archLintel.position.set(0, y0 + 2.46, 0.92);
  archLintel.castShadow = true;
  g.add(archLintel);

  // Cushioned Terracotta & Navy Bouldering Crash Pads underneath the overhanging roof!
  const padMatA = new THREE.MeshStandardMaterial({ color: '#b53c24', roughness: 0.86 });
  const padMatB = new THREE.MeshStandardMaterial({ color: '#244b72', roughness: 0.86 });
  const pad1 = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 0.92), padMatA);
  pad1.position.set(-0.56, y0 + 0.10, 1.38);
  pad1.rotation.y = 0.12;
  pad1.castShadow = true;
  pad1.receiveShadow = true;
  g.add(pad1);

  const pad2 = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.18, 0.90), padMatB);
  pad2.position.set(0.68, y0 + 0.10, 1.32);
  pad2.rotation.y = -0.14;
  pad2.castShadow = true;
  pad2.receiveShadow = true;
  g.add(pad2);

  // Chalk bucket resting on the marble terrace
  const chalkBag = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.26, 10), mats.crimsonDrapery);
  chalkBag.position.set(1.52, y0 + 0.14, 1.52);
  g.add(chalkBag);
  const chalkTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.04, 10),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 })
  );
  chalkTop.position.set(1.52, y0 + 0.27, 1.52);
  g.add(chalkTop);

  // Gleaming Brass Summit Bell suspended inside a bronze arch crowning the limestone spire!
  const bellArch = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.052, 8, 16, Math.PI), mats.antiqueBronze);
  bellArch.position.set(-0.15, y0 + 4.12, -0.20);
  g.add(bellArch);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.28, 12), mats.goldLeaf);
  bell.position.set(-0.15, y0 + 4.22, -0.20);
  g.add(bell);

  return {
    group: g,
    animate(t) {
      bell.rotation.z = Math.sin(t * 2.2) * 0.14;
    }
  };
}

/**
 * 4. REDACTED SANCTUM — AI RESEARCH LAB
 * Classical Observatory crowned by a fast single-pass luminous azure dome & orbiting golden orrery!
 */
function buildResearchLab(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.66, 0.24, 24));
  const y0 = 0.22;

  const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.76, 1.78, 20), mats.marble);
  rotunda.position.y = y0 + 0.88;
  rotunda.castShadow = true;
  rotunda.receiveShadow = true;
  g.add(rotunda);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const col = createCorinthianColumn(mats, 1.82, 0.14);
    col.position.set(Math.cos(a) * 2.02, y0, Math.sin(a) * 2.02);
    g.add(col);
  }

  const entablature = new THREE.Mesh(new THREE.CylinderGeometry(2.26, 2.22, 0.28, 24), mats.marbleBright);
  entablature.position.y = y0 + 1.94;
  entablature.castShadow = true;
  g.add(entablature);

  const glassDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.68, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mats.observatoryGlass
  );
  glassDome.position.y = y0 + 2.04;
  g.add(glassDome);

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.70, 0.042, 6, 24, Math.PI), mats.goldLeaf);
    rib.position.y = y0 + 2.04;
    rib.rotation.y = (i / 4) * Math.PI;
    g.add(rib);
  }

  const orrery = new THREE.Group();
  orrery.position.y = y0 + 4.38;
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.90, 0.042, 8, 28), mats.goldLeaf);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.036, 8, 24), mats.antiqueBronze);
  ringB.rotation.x = Math.PI / 3;
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.30, 0),
    new THREE.MeshStandardMaterial({
      color: '#7ed8ff',
      emissive: '#38a6f0',
      emissiveIntensity: 0.95,
      roughness: 0.14,
      metalness: 0.22
    })
  );
  orrery.add(ringA, ringB, crystal);
  g.add(orrery);

  const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.46, 0.34), mats.marbleBright);
  portalFrame.position.set(0, y0 + 0.74, 1.72);
  portalFrame.castShadow = true;
  g.add(portalFrame);

  const portalGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 1.18), mats.windowGlow);
  portalGlow.position.set(0, y0 + 0.72, 1.90);
  g.add(portalGlow);

  return {
    group: g,
    animate(t) {
      ringA.rotation.y = t * 0.9;
      ringA.rotation.x = Math.sin(t * 0.5) * 0.45;
      ringB.rotation.z = -t * 1.25;
      ringB.rotation.y = t * 0.6;
      crystal.rotation.y = t * 1.8;
      crystal.position.y = Math.sin(t * 2.4) * 0.10;
    }
  };
}

/**
 * 5. VILLA ATLURI — MY HOME
 * Warm sunlit Roman-Tuscan villa with ivory stucco, terracotta roof, glowing mullioned windows,
 * framed portrait of Titan, and Titan's beloved brown plush monkey on the front terrace cushion!
 */
function buildVillaHome(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.68, 0.22, 24));
  const y0 = 0.20;

  const house = new THREE.Mesh(new THREE.BoxGeometry(3.02, 1.80, 2.36), mats.marble);
  house.position.set(0, y0 + 0.88, -0.18);
  house.castShadow = true;
  house.receiveShadow = true;
  g.add(house);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.86, 0.26), mats.marbleBright);
      pil.position.set(sx * 1.48, y0 + 0.90, -0.18 + sz * 1.14);
      g.add(pil);
    }
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.48, 1.32, 4), mats.terracotta);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, y0 + 2.42, -0.18);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.90, 0.42), mats.marbleBright);
  chimney.position.set(0.92, y0 + 2.52, -0.62);
  chimney.castShadow = true;
  g.add(chimney);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.52), mats.terracotta);
  chimCap.position.set(0.92, y0 + 3.00, -0.62);
  g.add(chimCap);

  for (const sx of [-0.68, 0.68]) {
    const col = createCorinthianColumn(mats, 1.66, 0.125);
    col.position.set(sx, y0, 1.48);
    g.add(col);
  }
  const awning = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.15, 0.88), mats.crimsonDrapery);
  awning.position.set(0, y0 + 1.72, 1.28);
  awning.rotation.x = 0.18;
  awning.castShadow = true;
  g.add(awning);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.26, 0.10), mats.woodBark);
  door.position.set(0, y0 + 0.64, 1.00);
  g.add(door);
  const doorknob = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), mats.goldLeaf);
  doorknob.position.set(0.22, y0 + 0.62, 1.07);
  g.add(doorknob);

  for (const wx of [-1.02, 1.02]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.64, 0.11), mats.marbleBright);
    frame.position.set(wx, y0 + 1.04, 1.01);
    g.add(frame);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.52), mats.windowGlow);
    glow.position.set(wx, y0 + 1.04, 1.08);
    g.add(glow);
  }

  // Classical Mailbox
  const mbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.88, 8), mats.marbleBright);
  mbPost.position.set(-1.75, y0 + 0.44, 1.54);
  g.add(mbPost);
  const mbBox = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.22, 6, 10), mats.deepSlate);
  mbBox.rotation.x = Math.PI / 2;
  mbBox.position.set(-1.75, y0 + 0.90, 1.54);
  g.add(mbBox);
  const mbFlag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.09), mats.crimsonDrapery);
  mbFlag.position.set(-1.60, y0 + 1.00, 1.57);
  g.add(mbFlag);

  // EASTER EGG: Titan's Sun-Terrace Cushion & Brown Plush Monkey (from photo-3.jpg!)
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.60, 0.13, 16), mats.crimsonDrapery);
  cushion.position.set(1.56, y0 + 0.08, 1.48);
  cushion.receiveShadow = true;
  g.add(cushion);

  const monkey = new THREE.Group();
  monkey.position.set(1.56, y0 + 0.19, 1.48);
  monkey.rotation.y = -0.45;
  const monkeyBrown = new THREE.MeshStandardMaterial({ color: '#6b3b24', roughness: 0.94 });
  const monkeyTan = new THREE.MeshStandardMaterial({ color: '#d7b796', roughness: 0.92 });
  const mBody = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), monkeyBrown);
  mBody.scale.set(0.95, 1.15, 0.85);
  mBody.position.y = 0.13;
  monkey.add(mBody);
  const mBelly = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), monkeyTan);
  mBelly.position.set(0, 0.13, 0.10);
  monkey.add(mBelly);
  const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), monkeyBrown);
  mHead.position.set(0, 0.34, 0.04);
  monkey.add(mHead);
  const mFace = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 8), monkeyTan);
  mFace.position.set(0, 0.32, 0.11);
  monkey.add(mFace);
  for (const s of [-1, 1]) {
    const mEar = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), monkeyBrown);
    mEar.position.set(s * 0.14, 0.36, 0.03);
    monkey.add(mEar);
  }
  g.add(monkey);

  // Framed portrait of Titan beside the doorway
  const tFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.08), mats.goldLeaf);
  tFrame.position.set(1.42, y0 + 0.98, 1.04);
  g.add(tFrame);
  const tArt = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), mats.titanPortraitFrame);
  tArt.position.set(1.42, y0 + 0.98, 1.09);
  g.add(tArt);

  return { group: g, animate: null, monkeyLocalOffset: new THREE.Vector3(1.56, 0, 1.48) };
}

/**
 * 6. LONGHORN AMPHITHEATER — UT AUSTIN, HOOPS & MUSIC
 */
function buildAmphitheater(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.66, 0.22, 26));
  const y0 = 0.20;

  const court = new THREE.Mesh(new THREE.CylinderGeometry(2.18, 2.18, 0.07, 28), mats.terracotta);
  court.position.y = y0 + 0.04;
  court.receiveShadow = true;
  g.add(court);

  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.032, 6, 24), mats.marbleBright);
  keyRing.rotation.x = Math.PI / 2;
  keyRing.position.set(0, y0 + 0.085, 0.22);
  g.add(keyRing);

  // Solid sculpted Greco-Roman curved marble amphitheater tiers (11 stone wedge blocks per tier!)
  const segments = 11;
  for (let tier = 0; tier < 3; tier++) {
    const r = 1.88 + tier * 0.36;
    const h = 0.36 + tier * 0.36;
    const mat = tier % 2 === 0 ? mats.marble : mats.marbleBright;
    for (let i = 0; i < segments; i++) {
      const a = THREE.MathUtils.lerp(-Math.PI * 0.88, -Math.PI * 0.12, i / (segments - 1));
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.62, h, 0.42), mat);
      block.position.set(Math.cos(a) * r, y0 + h * 0.5, Math.sin(a) * r);
      block.rotation.y = -a + Math.PI / 2;
      block.castShadow = true;
      block.receiveShadow = true;
      g.add(block);
    }
  }

  for (const s of [-1, 1]) {
    const col = createCorinthianColumn(mats, 2.40, 0.15);
    col.position.set(s * 1.98, y0, 0.42);
    g.add(col);
  }

  const hoopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 2.35, 8), mats.antiqueBronze);
  hoopPost.position.set(0, y0 + 1.18, -1.52);
  hoopPost.castShadow = true;
  g.add(hoopPost);

  const backboard = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.74, 0.08), mats.marbleBright);
  backboard.position.set(0, y0 + 2.18, -1.25);
  backboard.castShadow = true;
  g.add(backboard);

  const boardSquare = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.32, 0.09), mats.goldLeaf);
  boardSquare.position.set(0, y0 + 2.08, -1.25);
  g.add(boardSquare);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 18), mats.crimsonDrapery);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, y0 + 1.95, -0.96);
  g.add(rim);

  const bball = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 14, 12),
    new THREE.MeshStandardMaterial({ color: '#d86624', roughness: 0.65 })
  );
  bball.position.set(0, y0 + 2.65, -0.96);
  bball.castShadow = true;
  g.add(bball);

  return {
    group: g,
    animate(t) {
      bball.position.y = y0 + 2.52 + Math.abs(Math.sin(t * 2.6)) * 0.52;
      bball.rotation.x = t * 2.2;
      bball.rotation.y = t * 1.4;
    }
  };
}

/**
 * 7. THE VAULT OF GRAILS — ANTIPODAL GILDED THOLOS TEMPLE
 */
function buildVaultOfGrails(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.58, 0.24, 8));
  const y0 = 0.22;

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = createCorinthianColumn(mats, 2.42, 0.15);
    col.position.set(Math.cos(a) * 1.92, y0, Math.sin(a) * 1.92);
    g.add(col);
  }

  const ringBeam = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.22, 8, 24), mats.marbleBright);
  ringBeam.rotation.x = Math.PI / 2;
  ringBeam.position.y = y0 + 2.56;
  ringBeam.castShadow = true;
  g.add(ringBeam);

  const roofDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.98, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.36),
    mats.antiqueBronze
  );
  roofDome.position.y = y0 + 1.94;
  roofDome.castShadow = true;
  g.add(roofDome);

  const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.96, 12), mats.marbleBright);
  altar.position.y = y0 + 0.48;
  altar.castShadow = true;
  g.add(altar);

  const grailCrown = new THREE.Group();
  grailCrown.position.y = y0 + 1.54;
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 10, 24), mats.goldLeaf);
  torus.rotation.x = Math.PI / 2;
  grailCrown.add(torus);
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshStandardMaterial({
      color: '#ffdf88',
      emissive: '#e59d2c',
      emissiveIntensity: 0.78,
      roughness: 0.14,
      metalness: 0.55
    })
  );
  grailCrown.add(gem);
  g.add(grailCrown);

  return {
    group: g,
    animate(t) {
      grailCrown.rotation.y = t * 1.1;
      grailCrown.position.y = y0 + 1.54 + Math.sin(t * 2.2) * 0.13;
      gem.rotation.x = t * 1.4;
    }
  };
}

/**
 * Instantiate all 7 landmarks anchored flush on the planet sphere + 18 Collectible Golden Laurels.
 */
export function buildAllLandmarksAndCollectibles(mats) {
  const group = new THREE.Group();
  group.name = 'LandmarksAndCollectibles';

  const builders = {
    belvedere: buildBelvedere,
    youtube: buildYouTubeCapitol,
    climbing: buildClimbingGym,
    lab: buildResearchLab,
    home: buildVillaHome,
    arena: buildAmphitheater,
    vault: buildVaultOfGrails
  };

  const animatedHandlers = [];
  const landmarkMeshes = [];
  let monkeyWorldDir = null;

  for (const lm of LANDMARKS) {
    const holder = new THREE.Group();
    holder.name = `Landmark_${lm.id}`;
    holder.userData.landmarkId = lm.id;

    const r = getSurfaceRadius(lm.dir);
    holder.position.copy(lm.dir).multiplyScalar(r);
    holder.quaternion.copy(lm.basis.quaternion);

    const built = builders[lm.id](mats);
    holder.add(built.group);

    holder.traverse((obj) => {
      if (obj.isMesh) obj.userData.landmarkId = lm.id;
    });

    if (built.animate) animatedHandlers.push(built.animate);

    if (built.monkeyLocalOffset) {
      monkeyWorldDir = lm.dir.clone().multiplyScalar(r)
        .addScaledVector(lm.basis.right, built.monkeyLocalOffset.x)
        .addScaledVector(lm.basis.forward, built.monkeyLocalOffset.z)
        .normalize();
    }

    let pad = null;
    if (lm.autoPopup) {
      pad = createArrivalPad(mats, lm.triggerOffset[0], lm.triggerOffset[1], lm.accent);
      holder.add(pad.group);
      animatedHandlers.push((t) => {
        pad.beacon.rotation.y = t * 1.6;
        pad.beacon.position.y = 0.72 + Math.sin(t * 2.8) * 0.13;
        pad.outerRing.scale.setScalar(1.0 + Math.sin(t * 3.0) * 0.05);
      });
    }

    group.add(holder);
    landmarkMeshes.push({ landmark: lm, holder, pad });
  }

  // 18 Collectible Golden Laurels
  const laurels = [];
  const laurelPositions = buildLaurelPositions();
  const upVec = new THREE.Vector3(0, 1, 0);

  const starMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffe48a'),
    emissive: new THREE.Color('#e8a228'),
    emissiveIntensity: 0.65,
    roughness: 0.20,
    metalness: 0.75
  });

  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff0b2'),
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide
  });

  laurelPositions.forEach((spot, idx) => {
    const holder = new THREE.Group();
    const surfR = getSurfaceRadius(spot.dir);
    holder.position.copy(spot.dir).multiplyScalar(surfR + spot.altitude);
    holder.quaternion.setFromUnitVectors(upVec, spot.dir);

    const spinGroup = new THREE.Group();
    spinGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), starMat));
    spinGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.052, 8, 18), mats.goldLeaf));
    spinGroup.add(new THREE.Mesh(new THREE.RingGeometry(0.46, 0.53, 20), ringMat));

    holder.add(spinGroup);
    group.add(holder);

    laurels.push({
      id: spot.id,
      dir: spot.dir.clone(),
      altitude: spot.altitude,
      surfR,
      holder,
      spinGroup,
      phase: idx * 0.65,
      collected: false
    });
  });

  return {
    group,
    landmarkMeshes,
    laurels,
    monkeyWorldDir,
    update(t) {
      for (const fn of animatedHandlers) fn(t);
      for (const l of laurels) {
        if (l.collected) continue;
        l.spinGroup.rotation.y = t * 1.9 + l.phase;
        l.spinGroup.position.y = Math.sin(t * 2.7 + l.phase) * 0.15;
      }
    }
  };
}
