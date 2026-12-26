import * as THREE from '../vendor/three.module.min.js';
import {
  PLANET_RADIUS,
  LANDMARKS,
  getSurfaceRadius,
  buildLaurelPositions
} from './data.js';

/**
 * Helper: Rounded pill-rectangle Shape for YouTube crest & classical arches (zero sharp box edges!).
 */
function createRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2, hh = h / 2;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

/**
 * High-Resolution Classical Corinthian Column (24-segment fluted shaft + smooth Lathe Attic base + golden bell).
 */
function createCorinthianColumn(mats, height = 2.6, radius = 0.21) {
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.48, radius * 1.56, 0.18, 20),
    mats.marbleBright
  );
  plinth.position.y = 0.09;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.12, radius * 0.24, 12, 24), mats.marbleBright);
  torus.rotation.x = Math.PI / 2;
  torus.position.y = 0.22;
  g.add(torus);

  const shaftH = Math.max(0.5, height - 0.50);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.88, radius, shaftH, 24),
    mats.marbleFluted
  );
  shaft.position.y = 0.22 + shaftH * 0.5;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  const bell = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.34, radius * 0.88, 0.24, 20),
    mats.goldLeaf
  );
  bell.position.y = 0.22 + shaftH + 0.11;
  g.add(bell);

  const abacus = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.54, radius * 1.46, 0.14, 20),
    mats.marbleBright
  );
  abacus.position.y = 0.22 + shaftH + 0.26;
  abacus.castShadow = true;
  g.add(abacus);

  return g;
}

/**
 * Silky High-Segment Low-Profile Terraced Roman Ivory Marble Podium.
 */
function createAnchoredPodium(mats, radiusTop, height = 0.22, radialSegments = 44) {
  const g = new THREE.Group();

  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop + 0.16, radiusTop - 0.15, 0.85, radialSegments),
    mats.marbleDark
  );
  skirt.position.y = -0.46;
  skirt.receiveShadow = true;
  g.add(skirt);

  const step1 = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop + 0.14, radiusTop + 0.20, height * 0.55, radialSegments),
    mats.marble
  );
  step1.position.y = height * 0.18;
  step1.receiveShadow = true;
  step1.castShadow = true;
  g.add(step1);

  const step2 = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusTop + 0.06, height * 0.55, radialSegments),
    mats.mosaic
  );
  step2.position.y = height * 0.68;
  step2.receiveShadow = true;
  g.add(step2);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(radiusTop - 0.03, 0.040, 10, 48), mats.goldLeaf);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = height - 0.015;
  g.add(rim);

  return g;
}

/**
 * Shimmering Golden Arrival Pad marking the front entrance of every monument.
 */
function createArrivalPad(mats, x, z, accentHex) {
  const g = new THREE.Group();
  g.position.set(x, 0.038, z);

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.14, 48),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffe08c'),
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  outerRing.rotation.x = -Math.PI / 2;
  g.add(outerRing);

  const innerDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.90, 48),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  innerDisc.rotation.x = -Math.PI / 2;
  innerDisc.position.y = -0.01;
  g.add(innerDisc);

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), mats.goldLeaf);
  beacon.position.y = 0.74;
  g.add(beacon);

  return { group: g, outerRing, beacon };
}

/**
 * 1. THE FRESCO BELVEDERE (Spawn Overlook)
 */
function buildBelvedere(mats) {
  const g = new THREE.Group();

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.40, 3.48, 0.44, 52), mats.mosaic);
  floor.position.y = -0.19;
  floor.receiveShadow = true;
  g.add(floor);

  const curb = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.082, 14, 60), mats.marbleBright);
  curb.rotation.x = Math.PI / 2;
  curb.position.y = 0.02;
  g.add(curb);

  const trim = new THREE.Mesh(new THREE.TorusGeometry(3.31, 0.034, 10, 60), mats.goldLeaf);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.058;
  g.add(trim);

  // Sculpted classical Lathe urn profile
  const urnPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.20, 0.03),
    new THREE.Vector2(0.14, 0.14),
    new THREE.Vector2(0.32, 0.36),
    new THREE.Vector2(0.35, 0.48),
    new THREE.Vector2(0.26, 0.52)
  ];
  const urnBowlGeo = new THREE.LatheGeometry(urnPts, 24);
  const foliageGeo = new THREE.SphereGeometry(1, 20, 14);

  for (const s of [-1, 1]) {
    const col1 = createCorinthianColumn(mats, 3.05, 0.22);
    col1.position.set(s * 3.12, 0.02, -0.92);
    g.add(col1);

    const col2 = createCorinthianColumn(mats, 2.38, 0.18);
    col2.position.set(s * 3.30, 0.02, 0.58);
    g.add(col2);

    const swagGroup = new THREE.Group();
    const drapeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 3.12, 2.66, -0.88),
      new THREE.Vector3(s * 3.21, 1.92, -0.14),
      new THREE.Vector3(s * 3.30, 2.08, 0.56)
    ]);
    const drapeTube = new THREE.Mesh(new THREE.TubeGeometry(drapeCurve, 24, 0.11, 12, false), mats.crimsonDrapery);
    drapeTube.castShadow = true;
    swagGroup.add(drapeTube);

    const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 1.26), mats.crimsonDrapery);
    pennant.position.set(s * 3.12, 1.98, -0.66);
    pennant.rotation.y = s * -0.42;
    pennant.castShadow = true;
    swagGroup.add(pennant);

    const goldHem = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.46, 6, 10), mats.goldLeaf);
    goldHem.rotation.z = Math.PI / 2;
    goldHem.rotation.y = s * -0.42;
    goldHem.position.set(s * 3.12, 1.35, -0.66);
    swagGroup.add(goldHem);
    g.add(swagGroup);

    const urnPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.70, 20), mats.marbleBright);
    urnPed.position.set(s * 2.52, 0.34, -2.02);
    urnPed.castShadow = true;
    g.add(urnPed);

    const urnBowl = new THREE.Mesh(urnBowlGeo, mats.marbleBright);
    urnBowl.position.set(s * 2.52, 0.68, -2.02);
    g.add(urnBowl);

    const oliveCrown = new THREE.Mesh(foliageGeo, mats.oliveHighlight);
    oliveCrown.position.set(s * 2.52, 1.32, -2.02);
    oliveCrown.scale.set(0.36, 0.30, 0.36);
    g.add(oliveCrown);
  }

  // Impasto Portrait Easel of Aarya with smooth beveled frame
  const steleGroup = new THREE.Group();
  steleGroup.position.set(2.48, 0.02, 1.62);
  steleGroup.rotation.y = -0.72;
  const stelePed = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.56, 0.30), mats.marbleBright);
  stelePed.position.y = 0.28;
  stelePed.castShadow = true;
  steleGroup.add(stelePed);

  const frameGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.16, 1.16, 0.08), {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 4
  });
  frameGeo.translate(0, 0, -0.045);
  const steleFrame = new THREE.Mesh(frameGeo, mats.goldLeaf);
  steleFrame.position.y = 1.12;
  steleFrame.castShadow = true;
  steleGroup.add(steleFrame);

  const portraitCanvas = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), mats.aaryaPortraitFrame);
  portraitCanvas.position.set(0, 1.12, 0.072);
  steleGroup.add(portraitCanvas);
  g.add(steleGroup);

  return { group: g, animate: null };
}

/**
 * 2. CAPITOL OF CREATION — YOUTUBE OFFICE (High-res 40-segment dome + pill-rounded YouTube crest!)
 */
function buildYouTubeCapitol(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.74, 0.24, 44));
  const y0 = 0.22;

  const mainWing = new THREE.Mesh(new THREE.BoxGeometry(3.75, 1.62, 2.48), mats.marble);
  mainWing.position.set(0, y0 + 0.80, -0.18);
  mainWing.castShadow = true;
  mainWing.receiveShadow = true;
  g.add(mainWing);

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(4.06, 0.20, 2.78), mats.marbleBright);
  cornice.position.set(0, y0 + 1.66, -0.18);
  cornice.castShadow = true;
  g.add(cornice);

  for (const cx of [-1.14, -0.40, 0.40, 1.14]) {
    const col = createCorinthianColumn(mats, 1.68, 0.14);
    col.position.set(cx, y0, 1.46);
    g.add(col);
  }
  const porticoRoof = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.17, 0.92), mats.marbleBright);
  porticoRoof.position.set(0, y0 + 1.74, 1.32);
  porticoRoof.castShadow = true;
  g.add(porticoRoof);

  // Beveled classical triangular pediment!
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-1.46, 0);
  pedShape.lineTo(1.46, 0);
  pedShape.lineTo(0, 0.68);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, {
    depth: 0.70,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 3
  });
  pedGeo.translate(0, 0, -0.35);
  const pediment = new THREE.Mesh(pedGeo, mats.marbleBright);
  pediment.position.set(0, y0 + 1.82, 1.32);
  pediment.castShadow = true;
  g.add(pediment);

  // Iconic Pill-Rounded Beveled Crimson & Gold YouTube Play Crest!
  const ytBorderGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.04, 0.72, 0.18), {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 4
  });
  const ytGoldBorder = new THREE.Mesh(ytBorderGeo, mats.goldLeaf);
  ytGoldBorder.position.set(0, y0 + 1.02, 1.06);
  g.add(ytGoldBorder);

  const ytBackGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.92, 0.62, 0.15), {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 4
  });
  const ytBacking = new THREE.Mesh(ytBackGeo, mats.crimsonDrapery);
  ytBacking.position.set(0, y0 + 1.02, 1.09);
  ytBacking.castShadow = true;
  g.add(ytBacking);

  const triShape = new THREE.Shape();
  triShape.moveTo(-0.14, -0.16);
  triShape.lineTo(-0.14, 0.16);
  triShape.lineTo(0.20, 0);
  triShape.closePath();
  const playTri = new THREE.Mesh(
    new THREE.ExtrudeGeometry(triShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3 }),
    mats.marbleBright
  );
  playTri.position.set(0, y0 + 1.02, 1.18);
  g.add(playTri);

  // Warm arched glowing studio windows
  const archWinGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.46, 0.76, 0.22), { depth: 0.06, bevelEnabled: false });
  for (const wx of [-1.42, 1.42]) {
    const win = new THREE.Mesh(archWinGeo, mats.windowGlow);
    win.position.set(wx, y0 + 0.86, 1.05);
    g.add(win);
  }
  for (const side of [-1, 1]) {
    for (const wz of [-0.80, 0.34]) {
      const win = new THREE.Mesh(archWinGeo, mats.windowGlow);
      win.rotation.y = side * (Math.PI / 2);
      win.position.set(side * 1.88, y0 + 0.86, wz);
      g.add(win);
    }
  }

  // Silky 40-segment U.S. Capitol Rotunda Drum + Peristyle + Gilded Ribbed Dome!
  const drumBase = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.40, 0.84, 36), mats.marble);
  drumBase.position.set(0, y0 + 2.16, -0.18);
  drumBase.castShadow = true;
  g.add(drumBase);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.78, 14), mats.marbleBright);
    c.position.set(Math.cos(a) * 1.32, y0 + 2.18, -0.18 + Math.sin(a) * 1.32);
    g.add(c);
  }

  const upperDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.54, 36), mats.marbleBright);
  upperDrum.position.set(0, y0 + 2.82, -0.18);
  upperDrum.castShadow = true;
  g.add(upperDrum);

  const drumGlowBand = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 0.24, 36), mats.windowGlow);
  drumGlowBand.position.set(0, y0 + 2.82, -0.18);
  g.add(drumGlowBand);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mats.marbleBright
  );
  dome.scale.set(1.0, 1.18, 1.0);
  dome.position.set(0, y0 + 3.04, -0.18);
  dome.castShadow = true;
  g.add(dome);

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.026, 10, 36, Math.PI), mats.goldLeaf);
    rib.scale.set(1.0, 1.18, 1.0);
    rib.position.set(0, y0 + 3.04, -0.18);
    rib.rotation.y = (i / 4) * Math.PI;
    g.add(rib);
  }

  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.48, 24), mats.marbleBright);
  cupola.position.set(0, y0 + 4.48, -0.18);
  g.add(cupola);

  const spireFinial = new THREE.Group();
  spireFinial.position.set(0, y0 + 5.04, -0.18);
  spireFinial.add(new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 12, 28), mats.goldLeaf));
  spireFinial.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), mats.crimsonDrapery));
  g.add(spireFinial);

  const banners = [];
  for (const s of [-1, 1]) {
    const rod = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.60, 6, 10), mats.goldLeaf);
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
      banners.forEach((b, i) => { b.rotation.x = Math.sin(t * 2.4 + i) * 0.07; });
    }
  };
}

/**
 * 3. THE ACROPOLIS CRAG — CLIMBING GYM (Silky contoured karst boulder wave + plump colorful holds!)
 */
function buildClimbingGym(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.70, 0.22, 44));
  const y0 = 0.20;

  // Sculpted smooth-faceted stylized Nintendo boulder massif (organic rounded strata — never jagged shards!)
  const rockGeo = new THREE.SphereGeometry(1, 20, 14);
  const posAttr = rockGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i), vy = posAttr.getY(i), vz = posAttr.getZ(i);
    // Subtle organic limestone bedding contour so boulder feels hand-sculpted yet smooth!
    const bump = 1.0 + 0.08 * Math.sin(vx * 3.5 + vy * 4.2) + 0.05 * Math.cos(vz * 4.0 - vy * 3.2);
    posAttr.setXYZ(i, vx * bump, vy * bump, vz * bump);
  }
  rockGeo.computeVertexNormals();

  const cliffBlocks = [
    { p: [-0.24, y0 + 1.24, -0.58], s: [1.56, 1.44, 1.06], r: [0.10, 0.35, -0.06] },
    { p: [0.94, y0 + 1.10, -0.35], s: [1.14, 1.24, 0.94], r: [-0.08, -0.45, 0.12] },
    { p: [-1.12, y0 + 0.96, -0.15], s: [0.96, 1.06, 0.90], r: [0.15, 0.65, -0.14] },
    { p: [0.12, y0 + 2.38, 0.36], s: [1.54, 0.88, 1.20], r: [0.54, 0.14, -0.08] },
    { p: [-0.15, y0 + 3.24, -0.22], s: [0.94, 1.12, 0.84], r: [0.18, 0.85, 0.12] },
    { p: [0.68, y0 + 2.82, -0.18], s: [0.78, 0.86, 0.72], r: [-0.12, -0.30, -0.18] }
  ];
  for (const blk of cliffBlocks) {
    const m = new THREE.Mesh(rockGeo, mats.limestone);
    m.position.set(...blk.p);
    m.scale.set(...blk.s);
    m.rotation.set(...blk.r);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }

  // 20 Plump Glossy Bubbly Climbing Holds (rounded resin jugs, slopers & crimps!)
  const holdColors = ['#f04c34', '#ffca38', '#3092e8', '#42ba64', '#fff8ec', '#e664aa'];
  const holdMats = holdColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 0.05 }));
  const holdGeo = new THREE.SphereGeometry(0.145, 14, 10);
  const holdSpots = [
    [-0.90, y0 + 0.66, 0.62], [-0.55, y0 + 1.04, 0.70], [-0.15, y0 + 1.40, 0.72],
    [0.32, y0 + 0.90, 0.76], [0.78, y0 + 1.30, 0.68], [1.18, y0 + 1.06, 0.52],
    [-0.78, y0 + 1.66, 0.82], [-0.28, y0 + 1.94, 1.02], [0.28, y0 + 1.80, 1.00],
    [0.82, y0 + 2.00, 0.98], [-0.52, y0 + 2.30, 1.30], [0.08, y0 + 2.50, 1.42],
    [0.62, y0 + 2.38, 1.32], [-0.15, y0 + 2.90, 0.94], [0.42, y0 + 2.86, 0.78],
    [-0.38, y0 + 3.24, 0.50], [0.12, y0 + 3.54, 0.46], [0.95, y0 + 1.64, 0.56],
    [-0.10, y0 + 2.15, 1.18], [0.45, y0 + 2.18, 1.16]
  ];
  holdSpots.forEach(([hx, hy, hz], i) => {
    const h = new THREE.Mesh(holdGeo, holdMats[i % holdMats.length]);
    h.position.set(hx, hy, hz);
    h.scale.set(1.26, 0.68, 0.88);
    h.rotation.set(i * 0.7, i * 1.1, 0.25);
    h.castShadow = true;
    g.add(h);
  });

  // Greek Palaestra Archway framing the crag
  for (const s of [-1, 1]) {
    const col = createCorinthianColumn(mats, 2.38, 0.16);
    col.position.set(s * 1.94, y0, 0.94);
    g.add(col);
  }
  const archLintelGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(4.28, 0.24, 0.08), {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 3
  });
  archLintelGeo.translate(0, 0, -0.22);
  const archLintel = new THREE.Mesh(archLintelGeo, mats.marbleBright);
  archLintel.position.set(0, y0 + 2.50, 0.94);
  archLintel.castShadow = true;
  g.add(archLintel);

  // Plush Rounded Beveled Bouldering Crash Pads!
  const padGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.36, 0.92, 0.16), {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 4
  });
  padGeo.rotateX(-Math.PI / 2);
  const padMatA = new THREE.MeshStandardMaterial({ color: '#c4422a', roughness: 0.78 });
  const padMatB = new THREE.MeshStandardMaterial({ color: '#26537e', roughness: 0.78 });
  const pad1 = new THREE.Mesh(padGeo, padMatA);
  pad1.position.set(-0.56, y0 + 0.02, 1.40);
  pad1.rotation.y = 0.12;
  pad1.castShadow = true;
  pad1.receiveShadow = true;
  g.add(pad1);

  const pad2 = new THREE.Mesh(padGeo, padMatB);
  pad2.position.set(0.68, y0 + 0.02, 1.34);
  pad2.rotation.y = -0.14;
  pad2.castShadow = true;
  pad2.receiveShadow = true;
  g.add(pad2);

  // Smooth chalk bucket
  const chalkBag = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.26, 18), mats.crimsonDrapery);
  chalkBag.position.set(1.54, y0 + 0.14, 1.54);
  g.add(chalkBag);
  const chalkTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.04, 18),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 })
  );
  chalkTop.position.set(1.54, y0 + 0.27, 1.54);
  g.add(chalkTop);

  // Gleaming Rounded Brass Summit Bell
  const bellArch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.054, 12, 24, Math.PI), mats.antiqueBronze);
  bellArch.position.set(-0.15, y0 + 4.12, -0.20);
  g.add(bellArch);
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.29, 20), mats.goldLeaf);
  bell.position.set(-0.15, y0 + 4.22, -0.20);
  g.add(bell);

  return {
    group: g,
    animate(t) { bell.rotation.z = Math.sin(t * 2.2) * 0.14; }
  };
}

/**
 * 4. REDACTED SANCTUM — AI RESEARCH LAB (Silky 40-segment observatory dome + orbiting moonlets!)
 */
function buildResearchLab(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.68, 0.24, 44));
  const y0 = 0.22;

  const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.76, 1.78, 36), mats.marble);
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

  const entablature = new THREE.Mesh(new THREE.CylinderGeometry(2.28, 2.24, 0.28, 40), mats.marbleBright);
  entablature.position.y = y0 + 1.94;
  entablature.castShadow = true;
  g.add(entablature);

  const glassDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.68, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mats.observatoryGlass
  );
  glassDome.position.y = y0 + 2.04;
  g.add(glassDome);

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.70, 0.044, 10, 36, Math.PI), mats.goldLeaf);
    rib.position.y = y0 + 2.04;
    rib.rotation.y = (i / 4) * Math.PI;
    g.add(rib);
  }

  // Spinning Astronomical Brass Orrery + Tiny Orbiting Golden Moonlets!
  const orrery = new THREE.Group();
  orrery.position.y = y0 + 4.42;
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.044, 12, 36), mats.goldLeaf);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.036, 12, 32), mats.antiqueBronze);
  ringB.rotation.x = Math.PI / 3;
  const moon1 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), mats.goldLeaf);
  moon1.position.set(0.92, 0, 0);
  ringA.add(moon1);
  const moon2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), mats.windowGlow);
  moon2.position.set(0, 0.68, 0);
  ringB.add(moon2);
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.30, 0),
    new THREE.MeshStandardMaterial({
      color: '#8ce0ff',
      emissive: '#38aef8',
      emissiveIntensity: 1.0,
      roughness: 0.10,
      metalness: 0.22
    })
  );
  orrery.add(ringA, ringB, crystal);
  g.add(orrery);

  // Smooth Arched Illuminated Portal
  const portalGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.18, 1.50, 0.56), {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 4
  });
  portalGeo.translate(0, 0, -0.17);
  const portalFrame = new THREE.Mesh(portalGeo, mats.marbleBright);
  portalFrame.position.set(0, y0 + 0.74, 1.72);
  portalFrame.castShadow = true;
  g.add(portalFrame);

  const glowShapeGeo = new THREE.ShapeGeometry(createRoundedRectShape(0.84, 1.20, 0.40), 16);
  const portalGlow = new THREE.Mesh(glowShapeGeo, mats.windowGlow);
  portalGlow.position.set(0, y0 + 0.72, 1.94);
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
 * 5. VILLA ATLURI — MY HOME (Cozy Mario-Galaxy × Tuscan scalloped curved terracotta roof + plush monkey!)
 */
function buildVillaHome(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.70, 0.22, 44));
  const y0 = 0.20;

  // Rounded cozy stucco villa body (beveled warm walls!)
  const houseGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(3.04, 2.38, 0.28), {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 4
  });
  houseGeo.rotateX(-Math.PI / 2);
  const house = new THREE.Mesh(houseGeo, mats.marble);
  house.position.set(0, y0 + 0.04, -0.18);
  house.castShadow = true;
  house.receiveShadow = true;
  g.add(house);

  // Gorgeous Flared Curved Mario-Galaxy × Tuscan Scalloped Terracotta Tile Roof (bottom-to-top for outward normals!)
  const roofPts = [
    new THREE.Vector2(2.15, -0.06),
    new THREE.Vector2(2.48, -0.02),
    new THREE.Vector2(2.34, 0.14),
    new THREE.Vector2(1.88, 0.68),
    new THREE.Vector2(1.22, 1.16),
    new THREE.Vector2(0.55, 1.42),
    new THREE.Vector2(0.01, 1.48)
  ];
  const roofGeo = new THREE.LatheGeometry(roofPts, 36);
  const roof = new THREE.Mesh(roofGeo, mats.terracottaShingles);
  roof.scale.set(1.06, 1.0, 0.90);
  roof.position.set(0, y0 + 1.82, -0.18);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Gilded roof finial crown
  const roofFinial = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), mats.goldLeaf);
  roofFinial.position.set(0, y0 + 3.34, -0.18);
  g.add(roofFinial);

  // Cozy rounded chimney
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.95, 18), mats.marbleBright);
  chimney.position.set(1.02, y0 + 2.55, -0.62);
  chimney.castShadow = true;
  g.add(chimney);
  const chimCap = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 10, 20), mats.terracotta);
  chimCap.rotation.x = Math.PI / 2;
  chimCap.position.set(1.02, y0 + 3.02, -0.62);
  g.add(chimCap);

  // Portico columns + curved scalloped crimson awning
  for (const sx of [-0.70, 0.70]) {
    const col = createCorinthianColumn(mats, 1.66, 0.125);
    col.position.set(sx, y0, 1.50);
    g.add(col);
  }
  const awningGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.88, 0.88, 0.14), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 3
  });
  awningGeo.rotateX(-Math.PI / 2);
  const awning = new THREE.Mesh(awningGeo, mats.crimsonDrapery);
  awning.position.set(0, y0 + 1.72, 1.32);
  awning.rotation.x = 0.18;
  awning.castShadow = true;
  g.add(awning);

  // Arched Oak Doorway + Glowing Rounded Windows!
  const doorGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.76, 1.28, 0.36), { depth: 0.08, bevelEnabled: false });
  const door = new THREE.Mesh(doorGeo, mats.woodBark);
  door.position.set(0, y0 + 0.64, 1.00);
  g.add(door);
  const doorknob = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), mats.goldLeaf);
  doorknob.position.set(0.22, y0 + 0.62, 1.10);
  g.add(doorknob);

  const winFrameGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.58, 0.66, 0.22), {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3
  });
  const winPaneGeo = new THREE.ShapeGeometry(createRoundedRectShape(0.46, 0.54, 0.18), 14);
  for (const wx of [-1.02, 1.02]) {
    const frame = new THREE.Mesh(winFrameGeo, mats.marbleBright);
    frame.position.set(wx, y0 + 1.04, 1.00);
    g.add(frame);
    const glow = new THREE.Mesh(winPaneGeo, mats.windowGlow);
    glow.position.set(wx, y0 + 1.04, 1.11);
    g.add(glow);
  }

  // Classical Rounded Mailbox
  const mbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.88, 14), mats.marbleBright);
  mbPost.position.set(-1.76, y0 + 0.44, 1.54);
  g.add(mbPost);
  const mbBox = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.22, 10, 16), mats.deepSlate);
  mbBox.rotation.x = Math.PI / 2;
  mbBox.position.set(-1.76, y0 + 0.90, 1.54);
  g.add(mbBox);
  const mbFlag = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.20, 6, 8), mats.crimsonDrapery);
  mbFlag.position.set(-1.60, y0 + 1.00, 1.57);
  g.add(mbFlag);

  // EASTER EGG: Plump Velvet Cushion & Cuddly High-Res Brown Plush Monkey (from photo-3.jpg!)
  const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 14), mats.crimsonDrapery);
  cushion.scale.set(1.0, 0.26, 1.0);
  cushion.position.set(1.56, y0 + 0.11, 1.48);
  cushion.receiveShadow = true;
  g.add(cushion);

  const monkey = new THREE.Group();
  monkey.position.set(1.56, y0 + 0.22, 1.48);
  monkey.rotation.y = -0.45;
  const monkeyBrown = new THREE.MeshStandardMaterial({ color: '#6b3b24', roughness: 0.90 });
  const monkeyTan = new THREE.MeshStandardMaterial({ color: '#dec09f', roughness: 0.88 });
  const mBody = new THREE.Mesh(new THREE.SphereGeometry(0.20, 18, 14), monkeyBrown);
  mBody.scale.set(0.95, 1.15, 0.88);
  mBody.position.y = 0.14;
  monkey.add(mBody);
  const mBelly = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), monkeyTan);
  mBelly.position.set(0, 0.14, 0.11);
  monkey.add(mBelly);
  const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), monkeyBrown);
  mHead.position.set(0, 0.36, 0.04);
  monkey.add(mHead);
  const mFace = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), monkeyTan);
  mFace.position.set(0, 0.34, 0.12);
  monkey.add(mFace);
  for (const s of [-1, 1]) {
    const mEar = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), monkeyBrown);
    mEar.position.set(s * 0.15, 0.38, 0.03);
    monkey.add(mEar);
    const mArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.14, 8, 10), monkeyBrown);
    mArm.position.set(s * 0.18, 0.16, 0.06);
    mArm.rotation.z = s * 0.45;
    monkey.add(mArm);
  }
  g.add(monkey);

  // Framed Portrait of Titan beside the doorway
  const tFrameGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.76, 0.76, 0.07), {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 3
  });
  const tFrame = new THREE.Mesh(tFrameGeo, mats.goldLeaf);
  tFrame.position.set(1.42, y0 + 0.98, 1.03);
  g.add(tFrame);
  const tArt = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), mats.titanPortraitFrame);
  tArt.position.set(1.42, y0 + 0.98, 1.12);
  g.add(tArt);

  // Cozy animated marshmallow chimney puffs curling gently into the sky!
  const smokeGeo = new THREE.SphereGeometry(0.14, 12, 10);
  const smokePuffs = [];
  for (let i = 0; i < 3; i++) {
    const puffMat = new THREE.MeshStandardMaterial({
      color: '#fffcf4',
      emissive: '#fff4dc',
      emissiveIntensity: 0.36,
      roughness: 0.94,
      transparent: true,
      opacity: 0.72
    });
    const puff = new THREE.Mesh(smokeGeo, puffMat);
    puff.position.set(1.02, y0 + 3.16, -0.62);
    g.add(puff);
    smokePuffs.push({ mesh: puff, phase: i / 3 });
  }

  return {
    group: g,
    monkeyLocalOffset: new THREE.Vector3(1.56, 0, 1.48),
    animate(t) {
      for (const sp of smokePuffs) {
        const u = (t * 0.28 + sp.phase) % 1;
        sp.mesh.position.set(
          1.02 + Math.sin(u * Math.PI * 2 + sp.phase * 6) * 0.16 * u,
          y0 + 3.14 + u * 1.15,
          -0.62 - u * 0.22
        );
        const sc = 0.55 + Math.sin(u * Math.PI) * 0.85;
        sp.mesh.scale.setScalar(sc);
        sp.mesh.material.opacity = Math.sin(u * Math.PI) * 0.68;
      }
    }
  };
}

/**
 * 6. LONGHORN AMPHITHEATER — UT AUSTIN, HOOPS & MUSIC
 */
function buildAmphitheater(mats) {
  const g = new THREE.Group();
  g.add(createAnchoredPodium(mats, 2.68, 0.22, 44));
  const y0 = 0.20;

  const court = new THREE.Mesh(new THREE.CylinderGeometry(2.18, 2.18, 0.07, 44), mats.terracotta);
  court.position.y = y0 + 0.04;
  court.receiveShadow = true;
  g.add(court);

  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.036, 10, 36), mats.marbleBright);
  keyRing.rotation.x = Math.PI / 2;
  keyRing.position.set(0, y0 + 0.088, 0.22);
  g.add(keyRing);

  // Solid sculpted Greco-Roman curved marble amphitheater tiers
  const segments = 13;
  for (let tier = 0; tier < 3; tier++) {
    const r = 1.88 + tier * 0.36;
    const h = 0.36 + tier * 0.36;
    const mat = tier % 2 === 0 ? mats.marble : mats.marbleBright;
    for (let i = 0; i < segments; i++) {
      const a = THREE.MathUtils.lerp(-Math.PI * 0.88, -Math.PI * 0.12, i / (segments - 1));
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.56, h, 0.42), mat);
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

  const hoopPost = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 2.35, 16), mats.antiqueBronze);
  hoopPost.position.set(0, y0 + 1.18, -1.52);
  hoopPost.castShadow = true;
  g.add(hoopPost);

  const bbGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.14, 0.76, 0.09), {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 3
  });
  bbGeo.translate(0, 0, -0.03);
  const backboard = new THREE.Mesh(bbGeo, mats.marbleBright);
  backboard.position.set(0, y0 + 2.18, -1.25);
  backboard.castShadow = true;
  g.add(backboard);

  const boardSquare = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.32, 0.09), mats.goldLeaf);
  boardSquare.position.set(0, y0 + 2.08, -1.24);
  g.add(boardSquare);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 12, 24), mats.crimsonDrapery);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, y0 + 1.95, -0.96);
  g.add(rim);

  // Delicate translucent woven basketball net cone!
  const net = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.13, 0.34, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fff8ec', wireframe: true, transparent: true, opacity: 0.65 })
  );
  net.position.set(0, y0 + 1.78, -0.96);
  g.add(net);

  const bball = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 24, 18),
    new THREE.MeshStandardMaterial({ color: '#e26a24', roughness: 0.48 })
  );
  bball.position.set(0, y0 + 2.65, -0.96);
  bball.castShadow = true;
  g.add(bball);

  return {
    group: g,
    animate(t) {
      bball.position.y = y0 + 2.54 + Math.abs(Math.sin(t * 2.6)) * 0.54;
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
  g.add(createAnchoredPodium(mats, 2.60, 0.24, 36));
  const y0 = 0.22;

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = createCorinthianColumn(mats, 2.42, 0.15);
    col.position.set(Math.cos(a) * 1.92, y0, Math.sin(a) * 1.92);
    g.add(col);
  }

  const ringBeam = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.22, 16, 44), mats.marbleBright);
  ringBeam.rotation.x = Math.PI / 2;
  ringBeam.position.y = y0 + 2.56;
  ringBeam.castShadow = true;
  g.add(ringBeam);

  const roofDome = new THREE.Mesh(
    new THREE.SphereGeometry(1.98, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.36),
    mats.antiqueBronze
  );
  roofDome.position.y = y0 + 1.94;
  roofDome.castShadow = true;
  g.add(roofDome);

  const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.96, 24), mats.marbleBright);
  altar.position.y = y0 + 0.48;
  altar.castShadow = true;
  g.add(altar);

  const grailCrown = new THREE.Group();
  grailCrown.position.y = y0 + 1.54;
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.085, 14, 32), mats.goldLeaf);
  torus.rotation.x = Math.PI / 2;
  grailCrown.add(torus);
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({
      color: '#ffe594',
      emissive: '#eba32c',
      emissiveIntensity: 0.82,
      roughness: 0.12,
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
        pad.beacon.position.y = 0.74 + Math.sin(t * 2.8) * 0.13;
        pad.outerRing.scale.setScalar(1.0 + Math.sin(t * 3.0) * 0.05);
      });
    }

    group.add(holder);
    landmarkMeshes.push({ landmark: lm, holder, pad });
  }

  // 18 Sculpted 5-Point Mario-Galaxy Golden Star Laurels with Kinetic Orbit Halos!
  const laurels = [];
  const laurelPositions = buildLaurelPositions();
  const upVec = new THREE.Vector3(0, 1, 0);

  const laurelStarShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? 0.30 : 0.135;
    const ang = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const sx = Math.cos(ang) * rad;
    const sy = Math.sin(ang) * rad;
    if (i === 0) laurelStarShape.moveTo(sx, sy);
    else laurelStarShape.lineTo(sx, sy);
  }
  laurelStarShape.closePath();
  const laurelStarGeo = new THREE.ExtrudeGeometry(laurelStarShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.036,
    bevelThickness: 0.036
  });
  laurelStarGeo.center();

  const laurelRingGeo = new THREE.TorusGeometry(0.44, 0.056, 12, 28);
  const laurelHaloGeo = new THREE.RingGeometry(0.50, 0.57, 28);

  const starMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffec9a'),
    emissive: new THREE.Color('#f4ae2c'),
    emissiveIntensity: 0.78,
    roughness: 0.14,
    metalness: 0.76
  });

  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff5c8'),
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide
  });

  laurelPositions.forEach((spot, idx) => {
    const holder = new THREE.Group();
    const surfR = getSurfaceRadius(spot.dir);
    holder.position.copy(spot.dir).multiplyScalar(surfR + spot.altitude);
    holder.quaternion.setFromUnitVectors(upVec, spot.dir);

    const spinGroup = new THREE.Group();
    const starMesh = new THREE.Mesh(laurelStarGeo, starMat);
    const orbitRing = new THREE.Mesh(laurelRingGeo, mats.goldLeaf);
    const auraHalo = new THREE.Mesh(laurelHaloGeo, ringMat);
    spinGroup.add(starMesh, orbitRing, auraHalo);

    holder.add(spinGroup);
    group.add(holder);

    laurels.push({
      id: spot.id,
      dir: spot.dir.clone(),
      altitude: spot.altitude,
      surfR,
      holder,
      spinGroup,
      orbitRing,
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
        l.spinGroup.rotation.y = t * 1.95 + l.phase;
        l.spinGroup.position.y = Math.sin(t * 2.8 + l.phase) * 0.16;
        l.orbitRing.rotation.x = Math.sin(t * 1.6 + l.phase) * 0.34;
        const pulse = 1.0 + Math.sin(t * 3.4 + l.phase) * 0.045;
        l.spinGroup.scale.setScalar(pulse);
      }
    }
  };
}
