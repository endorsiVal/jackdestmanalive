import * as THREE from '../vendor/three.module.min.js';
import { PLANET_RADIUS, getSurfaceRadius } from './data.js?v=20';
import { applyVelvetRim, applyRefractiveGlass } from './materials.js';

function createContactShadowMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(14, 28, 42, 0.44)');
  g.addColorStop(0.58, 'rgba(14, 28, 42, 0.18)');
  g.addColorStop(1.0, 'rgba(14, 28, 42, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.86
  });
}

/**
 * Helper to create a smooth sculptural puffy jacket silhouette via LatheGeometry.
 */
function createRoundedTorsoGeo(rBottom, rMid, rTop, height, segments = 28) {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(rBottom * 0.88, 0.02),
    new THREE.Vector2(rBottom, height * 0.14),
    new THREE.Vector2(rMid, height * 0.52),
    new THREE.Vector2(rTop, height * 0.88),
    new THREE.Vector2(rTop * 0.72, height),
    new THREE.Vector2(0.01, height)
  ];
  return new THREE.LatheGeometry(pts, segments);
}

/**
 * Helper to create a smooth bubbly dog ear silhouette (rounded tip, wide base) via LatheGeometry.
 */
function createSmoothEarGeo() {
  const pts = [
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.092, 0.025),
    new THREE.Vector2(0.080, 0.095),
    new THREE.Vector2(0.052, 0.175),
    new THREE.Vector2(0.024, 0.235),
    new THREE.Vector2(0.001, 0.25)
  ];
  return new THREE.LatheGeometry(pts, 18);
}

/**
 * Build silky-smooth, bubbly, personified Super Mario Galaxy × Impasto Aarya Atluri character!
 * Zero boxy limbs or faceted clumps — high-subdivision sculpted curves & velvet rim lighting.
 */
export function createAaryaCharacter(mats) {
  const root = new THREE.Group();
  root.name = 'AaryaPlayer';

  const shadowMat = createContactShadowMaterial();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.72, 32), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  const rig = new THREE.Group();
  root.add(rig);

  // Warm sunlit Pixar/Nintendo character materials with subtle velvet rim light
  const skinMat = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#bc764d'),
    roughness: 0.54,
    metalness: 0.02
  }), '#ffe0be', 0.30, 2.5);

  const blushMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d46a52'),
    roughness: 0.72,
    transparent: true,
    opacity: 0.32
  });

  const hairMat = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1410'),
    roughness: 0.74,
    metalness: 0.06
  }), '#8a725c', 0.34, 2.3);

  const scleraMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fffdf8'),
    roughness: 0.18
  });

  const irisMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#28160c'),
    roughness: 0.08,
    metalness: 0.15
  });

  const catchMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const glassesFrameMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#faf8f2'),
    roughness: 0.14,
    metalness: 0.10,
    transparent: true,
    opacity: 0.86
  });

  const glassesLensMat = applyRefractiveGlass(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d8eeff'),
    roughness: 0.06,
    metalness: 0.14,
    transparent: true,
    opacity: 0.28,
    envMapIntensity: 1.65
  }), 0.48);

  const zipperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dfd0b0'),
    roughness: 0.24,
    metalness: 0.82
  });

  const shoeUpperMat = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2dbd0'),
    roughness: 0.62,
    metalness: 0.03
  }), '#ffffff', 0.28, 2.6);

  const shoeStripeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.45
  });

  const gumSoleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9c6536'),
    roughness: 0.74
  });

  // --- Smooth Pelvis & Rounded Legs ---
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.72;
  rig.add(pelvis);

  const hipSphere = new THREE.Mesh(new THREE.SphereGeometry(0.255, 24, 16), mats.aaryaPants);
  hipSphere.scale.set(1.16, 0.74, 0.88);
  hipSphere.castShadow = true;
  pelvis.add(hipSphere);

  function buildLeg(side) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.14, -0.04, 0);

    // Smooth rounded wide-leg indigo trousers (CapsuleGeometry — zero sharp seams!)
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.122, 0.22, 12, 20), mats.aaryaPants);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.34;
    legPivot.add(shinPivot);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.112, 0.18, 12, 20), mats.aaryaPants);
    shin.position.y = -0.14;
    shin.castShadow = true;
    shinPivot.add(shin);

    // Plump, Bubbly Sculpted 3-Stripe Adidas Samba/Gazelle Sneaker with Curved Gum Sole!
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.295, 0.055);

    const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.16, 10, 18), gumSoleMat);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.06, 1.0, 0.44);
    sole.position.set(0, -0.025, 0);
    sole.castShadow = true;
    shoeGroup.add(sole);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.084, 0.15, 12, 20), shoeUpperMat);
    upper.rotation.x = Math.PI / 2;
    upper.scale.set(1.0, 1.0, 0.78);
    upper.position.set(0, 0.032, -0.005);
    upper.castShadow = true;
    shoeGroup.add(upper);

    // Rounded ankle collar cuff
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.024, 10, 20), shoeStripeMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.075, -0.055);
    shoeGroup.add(cuff);

    // Three crisp diagonal ivory stripes on outer flank of sneaker
    for (let s = -1; s <= 1; s++) {
      const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.055, 6, 8), shoeStripeMat);
      stripe.position.set(side * 0.084, 0.034, s * 0.044);
      stripe.rotation.x = 0.34;
      shoeGroup.add(stripe);
    }

    shinPivot.add(shoeGroup);
    return { legPivot, shinPivot };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  pelvis.add(leftLeg.legPivot, rightLeg.legPivot);

  // --- Plump Rounded Sherpa Fleece Zip Jacket + Charcoal Shoulder Yoke ---
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.04;
  pelvis.add(torsoPivot);

  const jacketLower = new THREE.Mesh(
    createRoundedTorsoGeo(0.30, 0.325, 0.31, 0.44, 28),
    mats.aaryaJacket
  );
  jacketLower.scale.set(1.12, 1.0, 0.84);
  jacketLower.castShadow = true;
  jacketLower.receiveShadow = true;
  torsoPivot.add(jacketLower);

  // Soft ribbed jacket waist band
  const waistHem = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.042, 10, 28), mats.aaryaYoke);
  waistHem.rotation.x = Math.PI / 2;
  waistHem.scale.set(1.10, 0.84, 1.0);
  waistHem.position.y = 0.02;
  torsoPivot.add(waistHem);

  // Upper sculpted dark charcoal shoulder yoke
  const jacketYoke = new THREE.Mesh(
    createRoundedTorsoGeo(0.315, 0.32, 0.25, 0.25, 28),
    mats.aaryaYoke
  );
  jacketYoke.scale.set(1.14, 1.0, 0.86);
  jacketYoke.position.y = 0.38;
  jacketYoke.castShadow = true;
  torsoPivot.add(jacketYoke);

  // Plush rounded collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.052, 12, 24), mats.aaryaYoke);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.63, -0.01);
  torsoPivot.add(collar);

  // Sleek front metallic center zipper line + small pull tab
  const zipLine = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.52, 6, 10), zipperMat);
  zipLine.position.set(0, 0.33, 0.268);
  torsoPivot.add(zipLine);

  const zipPull = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.032, 6, 8), zipperMat);
  zipPull.position.set(0, 0.56, 0.282);
  torsoPivot.add(zipPull);

  // --- Smooth Puffy Arms & Expressive Rounded Hands ---
  function buildArm(side) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.385, 0.53, 0);

    // Rounded charcoal shoulder puff
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.125, 18, 14), mats.aaryaYoke);
    shoulder.castShadow = true;
    armPivot.add(shoulder);

    const upperSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.12, 10, 18), mats.aaryaYoke);
    upperSleeve.position.y = -0.10;
    upperSleeve.castShadow = true;
    armPivot.add(upperSleeve);

    // Puffy mottled taupe forearm sleeve
    const lowerSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.102, 0.20, 12, 18), mats.aaryaJacket);
    lowerSleeve.position.y = -0.30;
    lowerSleeve.castShadow = true;
    armPivot.add(lowerSleeve);

    // Soft cuff + bubbly cartoon hand with thumb!
    const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 16), mats.aaryaYoke);
    wristCuff.rotation.x = Math.PI / 2;
    wristCuff.position.y = -0.43;
    armPivot.add(wristCuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), skinMat);
    hand.scale.set(0.92, 1.05, 0.94);
    hand.position.y = -0.50;
    hand.castShadow = true;
    armPivot.add(hand);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.035, 6, 8), skinMat);
    thumb.position.set(-side * 0.065, -0.49, 0.045);
    thumb.rotation.z = side * 0.55;
    armPivot.add(thumb);

    return armPivot;
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torsoPivot.add(leftArm, rightArm);

  // --- Bubbly Expressive Head, Glossy Eyes, Clear Eyeglasses & 28 Silky Curly Hair Puffs! ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.65, 0.01);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.08, 8, 16), skinMat);
  neck.position.y = 0.05;
  headPivot.add(neck);

  // Expressive Mario-Galaxy / Pixar hero head silhouette (slightly plump cheeks & smooth chin!)
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.30, 32, 24), skinMat);
  headMesh.scale.set(0.98, 1.04, 0.98);
  headMesh.position.y = 0.32;
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Warm subtle cheek blush & smooth rounded ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), skinMat);
    ear.scale.set(0.56, 1.05, 0.78);
    ear.position.set(s * 0.285, 0.30, -0.01);
    headPivot.add(ear);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), blushMat);
    blush.scale.set(1.2, 0.68, 0.32);
    blush.position.set(s * 0.145, 0.245, 0.255);
    headPivot.add(blush);
  }

  // Cute softly sculpted rounded nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), skinMat);
  nose.scale.set(0.92, 1.08, 1.15);
  nose.position.set(0, 0.285, 0.288);
  headPivot.add(nose);

  // Large Expressive Glossy Cartoon Eyes with Dual Catchlights & Animated Eyebrows!
  const eyeGroups = [];
  const browMeshes = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(s * 0.102, 0.335, 0.262);

    const white = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), scleraMat);
    white.scale.set(1.02, 1.08, 0.52);
    eg.add(white);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), irisMat);
    iris.scale.set(1.0, 1.08, 0.62);
    iris.position.set(0, 0, 0.018);
    eg.add(iris);

    // Primary + secondary Pixar specular catchlights!
    const catch1 = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), catchMat);
    catch1.position.set(0.011, 0.014, 0.036);
    eg.add(catch1);
    const catch2 = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), catchMat);
    catch2.position.set(-0.010, -0.010, 0.036);
    eg.add(catch2);

    headPivot.add(eg);
    eyeGroups.push(eg);

    // Smooth curved dark eyebrows (independent so they lift cheerfully when jumping/petting!)
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.068, 6, 12), hairMat);
    brow.rotation.z = Math.PI / 2 + s * -0.10;
    brow.position.set(s * 0.102, 0.415, 0.268);
    headPivot.add(brow);
    browMeshes.push(brow);
  }

  // Cheerful warm curved smile
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.064, 0.013, 8, 18, Math.PI * 0.74),
    new THREE.MeshStandardMaterial({ color: '#522618', roughness: 0.62 })
  );
  smile.position.set(0, 0.215, 0.270);
  smile.rotation.z = Math.PI * 1.13;
  headPivot.add(smile);

  // Signature High-Res Translucent Clear-Framed Eyeglasses!
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.332, 0.298);
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.0135, 12, 32), glassesFrameMat);
    rim.position.set(s * 0.102, 0, 0);
    glassesGroup.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.068, 24), glassesLensMat);
    lens.position.set(s * 0.102, 0, -0.002);
    glassesGroup.add(lens);

    const temple = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.24, 6, 10), glassesFrameMat);
    temple.rotation.x = Math.PI / 2;
    temple.position.set(s * 0.180, 0.01, -0.13);
    temple.rotation.y = s * -0.20;
    glassesGroup.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.048, 6, 10), glassesFrameMat);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.012, 0.002);
  glassesGroup.add(bridge);
  headPivot.add(glassesGroup);

  // 28 Silky Rounded High-Res Black Hair Curls (NO chunky dodecahedra!)
  const hairGroup = new THREE.Group();
  const curlPositions = [
    // Lush bouncy crown curls
    [0.0, 0.60, 0.02, 0.155],
    [-0.13, 0.58, 0.05, 0.135],
    [0.13, 0.58, 0.05, 0.135],
    [0.0, 0.58, -0.12, 0.145],
    [-0.14, 0.55, -0.11, 0.135],
    [0.14, 0.55, -0.11, 0.135],
    [-0.22, 0.52, 0.0, 0.115],
    [0.22, 0.52, 0.0, 0.115],
    // Playful signature curls cascading softly over forehead above clear glasses
    [-0.10, 0.54, 0.175, 0.115],
    [0.03, 0.55, 0.19, 0.12],
    [0.15, 0.52, 0.155, 0.108],
    [-0.19, 0.50, 0.125, 0.105],
    [0.08, 0.49, 0.215, 0.088],
    [-0.04, 0.49, 0.215, 0.092],
    // Rounded temple & nape curls
    [-0.26, 0.43, 0.02, 0.11],
    [0.26, 0.43, 0.02, 0.11],
    [-0.24, 0.41, -0.12, 0.115],
    [0.24, 0.41, -0.12, 0.115],
    [-0.20, 0.34, -0.18, 0.105],
    [0.20, 0.34, -0.18, 0.105],
    [0.0, 0.46, -0.23, 0.14],
    [-0.12, 0.42, -0.24, 0.125],
    [0.12, 0.42, -0.24, 0.125],
    [0.0, 0.34, -0.25, 0.125],
    [-0.11, 0.28, -0.23, 0.11],
    [0.11, 0.28, -0.23, 0.11],
    [0.0, 0.23, -0.22, 0.10],
    [0.0, 0.62, -0.05, 0.125]
  ];
  const curlGeo = new THREE.SphereGeometry(1, 14, 10);
  for (const [cx, cy, cz, cr] of curlPositions) {
    const c = new THREE.Mesh(curlGeo, hairMat);
    c.position.set(cx, cy, cz);
    c.scale.set(cr, cr * 0.94, cr);
    c.castShadow = true;
    hairGroup.add(c);
  }
  headPivot.add(hairGroup);

  // --- Animation State ---
  let stridePhase = 0;
  let blinkTimer = 2.6;
  let spinAngle = 0;
  let petTimer = 0;
  let cheerTimer = 0;
  let squashVel = 0;
  let squashVal = 1.0;

  return {
    root,
    rig,
    shadow,
    triggerSquash(amount = 0.80) {
      squashVal = amount;
      squashVel = 0;
    },
    triggerPet() {
      petTimer = 1.1;
    },
    triggerCheer() {
      cheerTimer = 0.75;
      squashVal = 1.18;
    },
    update(dt, {
      speedNorm,
      isGrounded,
      jumpHeight,
      jumpVel = 0,
      isSpinning,
      isClimbing = false,
      isSkidding = false,
      accelPitch = 0,
      headingYaw,
      turnRate
    }) {
      rig.rotation.y = headingYaw;

      const shadowScale = THREE.MathUtils.clamp(1.0 - jumpHeight * 0.14, 0.44, 1.06);
      shadow.scale.setScalar(shadowScale);
      shadowMat.opacity = THREE.MathUtils.clamp(0.84 - jumpHeight * 0.16, 0.22, 0.84);

      // Bubbly cartoon squash-and-stretch spring + hair bounce secondary physics!
      const force = (1.0 - squashVal) * 155;
      squashVel = (squashVel + force * dt) * Math.exp(-10.2 * dt);
      squashVal += squashVel * dt;
      const sy = THREE.MathUtils.clamp(squashVal, 0.70, 1.32);
      const sxz = 1.0 / Math.sqrt(sy);
      rig.scale.set(sxz, sy, sxz);

      // Secondary curly hair jiggle reacts softly to velocity, jumps, and landings
      const hairTargetY = THREE.MathUtils.clamp(-jumpVel * 0.0045 + (1.0 - sy) * 0.055, -0.04, 0.045);
      hairGroup.position.y = THREE.MathUtils.lerp(hairGroup.position.y, hairTargetY, Math.min(1, dt * 16));
      hairGroup.rotation.x = THREE.MathUtils.lerp(hairGroup.rotation.x, -accelPitch * 0.16, Math.min(1, dt * 12));

      if (isSpinning) {
        spinAngle += dt * 18.5;
      } else {
        spinAngle = THREE.MathUtils.lerp(spinAngle, 0, Math.min(1, dt * 12));
        if (Math.abs(spinAngle) < 0.01) spinAngle = 0;
      }
      pelvis.rotation.y = spinAngle;

      // Natural blinking + expressive eyebrow lift when jumping/cheering/petting!
      blinkTimer -= dt;
      let eyeScaleY = 1.0;
      if (blinkTimer < 0.12 && blinkTimer > 0) eyeScaleY = 0.12;
      else if (blinkTimer <= 0) blinkTimer = 2.5 + Math.random() * 2.8;
      for (const eg of eyeGroups) eg.scale.y = eyeScaleY;

      if (petTimer > 0) petTimer = Math.max(0, petTimer - dt);
      if (cheerTimer > 0) cheerTimer = Math.max(0, cheerTimer - dt);
      const petMix = Math.sin(Math.min(1, petTimer / 1.1) * Math.PI);
      const joyLift = (!isGrounded || cheerTimer > 0 || petTimer > 0) ? 0.024 : 0.0;
      for (const br of browMeshes) {
        br.position.y = THREE.MathUtils.lerp(br.position.y, 0.415 + joyLift, Math.min(1, dt * 12));
      }

      if (isClimbing) {
        stridePhase += dt * (2 + speedNorm * 9);
        const reach = Math.sin(stridePhase) * Math.min(1, speedNorm * 3);
        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, .76, Math.min(1,dt*10));
        leftArm.rotation.x = -2.25 + reach * .45; rightArm.rotation.x = -2.25 - reach * .45;
        leftArm.rotation.z = .35; rightArm.rotation.z = -.35;
        leftLeg.legPivot.rotation.x = -.55 + reach*.32; rightLeg.legPivot.rotation.x = -.55 - reach*.32;
        leftLeg.shinPivot.rotation.x = .65; rightLeg.shinPivot.rotation.x = .65;
        torsoPivot.rotation.x = -.12; torsoPivot.rotation.z = reach*.08;
      } else if (!isGrounded) {
        const rising = jumpVel > 0.4;
        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, rising ? 0.80 : 0.75, dt * 11);
        leftLeg.legPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.legPivot.rotation.x, rising ? -0.74 : -0.34, dt * 10);
        rightLeg.legPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.legPivot.rotation.x, rising ? 0.52 : 0.24, dt * 10);
        leftLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.shinPivot.rotation.x, rising ? 0.88 : 0.42, dt * 10);
        rightLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.shinPivot.rotation.x, rising ? 0.40 : 0.28, dt * 10);
        // Classic Nintendo rising fist-pump transitioning into balanced air descent!
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, rising ? -1.42 : -0.68, dt * 10);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, rising ? -0.88 : -0.62, dt * 10);
        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, rising ? 0.46 : 0.72, dt * 10);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, rising ? -0.46 : -0.72, dt * 10);
        torsoPivot.rotation.x = THREE.MathUtils.lerp(torsoPivot.rotation.x, rising ? 0.10 : 0.22, dt * 8);
        torsoPivot.rotation.z = THREE.MathUtils.lerp(torsoPivot.rotation.z, THREE.MathUtils.clamp(-turnRate * 0.18, -0.22, 0.22), dt * 8);
      } else if (isSkidding) {
        // Playful Mario-Galaxy turn-skid counter-lean with arms flared for balance!
        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.67, dt * 16);
        leftLeg.legPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.legPivot.rotation.x, -0.45, dt * 16);
        rightLeg.legPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.legPivot.rotation.x, 0.32, dt * 16);
        leftLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.shinPivot.rotation.x, 0.22, dt * 16);
        rightLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.shinPivot.rotation.x, 0.48, dt * 16);
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -0.35, dt * 16);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.35, dt * 16);
        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.84, dt * 16);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.84, dt * 16);
        torsoPivot.rotation.x = THREE.MathUtils.lerp(torsoPivot.rotation.x, -0.22, dt * 14);
        torsoPivot.rotation.z = THREE.MathUtils.lerp(torsoPivot.rotation.z, THREE.MathUtils.clamp(-turnRate * 0.28, -0.34, 0.34), dt * 12);
      } else if (speedNorm > 0.04) {
        stridePhase += dt * (7.6 + speedNorm * 7.2);
        const amp = Math.min(1.12, speedNorm) * 0.84;
        const s = Math.sin(stridePhase);
        const c = Math.cos(stridePhase);

        pelvis.position.y = 0.72 + Math.abs(s) * 0.105 * Math.min(1.1, speedNorm);
        leftLeg.legPivot.rotation.x = s * amp;
        rightLeg.legPivot.rotation.x = -s * amp;
        leftLeg.shinPivot.rotation.x = Math.max(0, -c) * amp * 0.86;
        rightLeg.shinPivot.rotation.x = Math.max(0, c) * amp * 0.86;

        leftArm.rotation.x = -s * amp * 0.94;
        rightArm.rotation.x = s * amp * 0.94;
        leftArm.rotation.z = 0.18 + speedNorm * 0.13;
        rightArm.rotation.z = -(0.18 + speedNorm * 0.13);

        // Dynamic forward acceleration lean + smooth centrifugal cornering bank!
        const targetPitch = 0.09 + speedNorm * 0.19 + THREE.MathUtils.clamp(accelPitch * 0.12, -0.08, 0.14);
        torsoPivot.rotation.x = THREE.MathUtils.lerp(torsoPivot.rotation.x, targetPitch, Math.min(1, dt * 12));
        torsoPivot.rotation.y = -s * 0.13 * Math.min(1.1, speedNorm);
        torsoPivot.rotation.z = THREE.MathUtils.lerp(
          torsoPivot.rotation.z,
          THREE.MathUtils.clamp(-turnRate * 0.27, -0.34, 0.34),
          Math.min(1, dt * 11)
        );
        headPivot.rotation.x = -0.06 - speedNorm * 0.04;
        headPivot.rotation.y = THREE.MathUtils.lerp(headPivot.rotation.y, THREE.MathUtils.clamp(turnRate * 0.14, -0.26, 0.26), Math.min(1, dt * 10));
      } else {
        stridePhase += dt * 2.15;
        pelvis.position.y = 0.72 - petMix * 0.14 + Math.sin(stridePhase) * 0.018;
        leftLeg.legPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.legPivot.rotation.x, -petMix * 0.28, dt * 10);
        rightLeg.legPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.legPivot.rotation.x, -petMix * 0.28, dt * 10);
        leftLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.shinPivot.rotation.x, petMix * 0.42, dt * 10);
        rightLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.shinPivot.rotation.x, petMix * 0.42, dt * 10);

        const cheerArm = cheerTimer > 0 ? -2.25 : 0;
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, cheerArm || Math.sin(stridePhase) * 0.05, dt * 8);
        rightArm.rotation.x = THREE.MathUtils.lerp(
          rightArm.rotation.x,
          petMix > 0.05 ? -0.95 + Math.sin(stridePhase * 7.5) * 0.24 : (cheerArm || -Math.sin(stridePhase) * 0.05),
          dt * 10
        );
        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, cheerTimer > 0 ? 0.48 : 0.22, dt * 8);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, cheerTimer > 0 ? -0.48 : -0.22, dt * 8);

        torsoPivot.rotation.x = THREE.MathUtils.lerp(torsoPivot.rotation.x, petMix * 0.44, dt * 10);
        torsoPivot.rotation.y = THREE.MathUtils.lerp(torsoPivot.rotation.y, 0, dt * 8);
        torsoPivot.rotation.z = THREE.MathUtils.lerp(torsoPivot.rotation.z, 0, dt * 8);
        headPivot.rotation.y = Math.sin(stridePhase * 0.52) * 0.12;
        headPivot.rotation.x = petMix * 0.28 + Math.sin(stridePhase * 0.4) * 0.03;
      }

      rig.position.y = jumpHeight;
    }
  };
}

/**
 * Build ultra-smooth, bubbly, plush-fluffy Pixar/Nintendo Titan (faithfully recreated from photo-3.jpg!)
 * Zero faceted polygons — silky layered fluff spheres, curved rounded-tip ginger-caramel ears,
 * crisp white central forehead blaze, grey dorsal saddle patch, big glossy puppy eyes,
 * crimson collar + gleaming sculpted silver heart ID tag!
 */
export function createTitanCompanion(mats) {
  const root = new THREE.Group();
  root.name = 'TitanCompanion';

  const shadowMat = createContactShadowMaterial();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.52, 24), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const rig = new THREE.Group();
  root.add(rig);

  // Plush sunlit fur materials with soft velvet Fresnel rim!
  const whiteFurMat = applyVelvetRim(new THREE.MeshStandardMaterial({
    normalMap: mats.textures.impastoNormalTex || undefined,
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: new THREE.Color('#fbf6ee'),
    roughness: 0.84,
    metalness: 0.0
  }), '#ffffff', 0.36, 2.2);

  const creamFluffMat = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f4eadc'),
    roughness: 0.86
  }), '#fff8ea', 0.32, 2.3);

  const gingerFurMat = applyVelvetRim(new THREE.MeshStandardMaterial({
    normalMap: mats.textures.impastoNormalTex || undefined,
    normalScale: new THREE.Vector2(0.28, 0.28),
    color: new THREE.Color('#cf884a'),
    roughness: 0.82
  }), '#ffe0a8', 0.34, 2.2);

  const gingerLightMat = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e4a972'),
    roughness: 0.84
  }), '#fff0cc', 0.32, 2.3);

  const greySaddleMat = applyVelvetRim(new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a49a8e'),
    roughness: 0.86
  }), '#e8dfd4', 0.26, 2.4);

  const eyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#201108'),
    roughness: 0.06,
    metalness: 0.18
  });
  const catchMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const noseMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#181517'),
    roughness: 0.18,
    metalness: 0.12
  });
  const tongueMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f07d8b'),
    roughness: 0.34
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c43824'),
    roughness: 0.44,
    metalness: 0.08
  });
  const silverTagMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eef4fa'),
    roughness: 0.14,
    metalness: 0.90
  });

  // --- Plush Fluffy Terrier Body ---
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.38;
  rig.add(bodyPivot);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.195, 0.36, 16, 24), whiteFurMat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.06, 1.0, 0.98);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Silky layered plush chest ruff puffs (zero angular facets!)
  const puffGeo = new THREE.SphereGeometry(1, 18, 14);
  const chestPuffs = [
    [0, -0.02, 0.23, 0.21, 0.19, 0.18],
    [-0.11, -0.05, 0.20, 0.13, 0.13, 0.13],
    [0.11, -0.05, 0.20, 0.13, 0.13, 0.13],
    [0, -0.08, 0.25, 0.14, 0.12, 0.12]
  ];
  for (const [px, py, pz, sx, sy, sz] of chestPuffs) {
    const pf = new THREE.Mesh(puffGeo, whiteFurMat);
    pf.position.set(px, py, pz);
    pf.scale.set(sx, sy, sz);
    pf.castShadow = true;
    bodyPivot.add(pf);
  }

  // Soft smoky-grey dorsal saddle patch across upper back (exact Titan marking!)
  const saddlePatch = new THREE.Mesh(new THREE.SphereGeometry(0.172, 20, 14), greySaddleMat);
  saddlePatch.scale.set(0.95, 0.44, 1.18);
  saddlePatch.position.set(0, 0.145, 0.02);
  bodyPivot.add(saddlePatch);

  // Fluffy rounded haunches
  for (const s of [-1, 1]) {
    const flank = new THREE.Mesh(puffGeo, creamFluffMat);
    flank.position.set(s * 0.14, -0.02, -0.15);
    flank.scale.set(0.125, 0.135, 0.155);
    bodyPivot.add(flank);
  }

  // Crimson collar + gleaming silver tag
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.030, 12, 24), collarMat);
  collar.position.set(0, 0.085, 0.255);
  collar.rotation.x = Math.PI * 0.36;
  bodyPivot.add(collar);

  const idTag = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.014, 20), silverTagMat);
  idTag.position.set(0, -0.035, 0.375);
  idTag.rotation.x = Math.PI * 0.42;
  bodyPivot.add(idTag);

  // --- Feathered Multi-Puff Plumed White Tail ---
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.11, -0.32);
  bodyPivot.add(tailPivot);

  const tailSeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.16, 10, 16), whiteFurMat);
  tailSeg.position.set(0, 0.11, -0.08);
  tailSeg.rotation.x = -0.58;
  tailSeg.castShadow = true;
  tailPivot.add(tailSeg);

  const tailPlume1 = new THREE.Mesh(puffGeo, whiteFurMat);
  tailPlume1.scale.set(0.085, 0.135, 0.105);
  tailPlume1.position.set(0, 0.21, -0.145);
  tailPlume1.rotation.x = -0.35;
  tailPivot.add(tailPlume1);

  const tailPlume2 = new THREE.Mesh(puffGeo, creamFluffMat);
  tailPlume2.scale.set(0.072, 0.105, 0.082);
  tailPlume2.position.set(0, 0.29, -0.175);
  tailPlume2.rotation.x = -0.18;
  tailPivot.add(tailPlume2);

  // --- Four Articulated Plush Rounded Terrier Legs & Fuzzy Paws ---
  function buildPawLeg(x, z) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.07, z);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.17, 10, 16), whiteFurMat);
    leg.position.y = -0.12;
    leg.castShadow = true;
    pivot.add(leg);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), creamFluffMat);
    paw.scale.set(0.98, 0.68, 1.28);
    paw.position.set(0, -0.25, 0.028);
    paw.castShadow = true;
    pivot.add(paw);

    bodyPivot.add(pivot);
    return pivot;
  }

  const legFL = buildPawLeg(-0.125, 0.195);
  const legFR = buildPawLeg(0.125, 0.195);
  const legBL = buildPawLeg(-0.125, -0.195);
  const legBR = buildPawLeg(0.125, -0.195);

  // --- Bubbly Expressive Head: Ginger-Caramel Mask, White Blaze & Smooth Pointed Ears! ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.22, 0.31);
  bodyPivot.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 26, 20), whiteFurMat);
  skull.scale.set(1.06, 0.96, 1.04);
  skull.castShadow = true;
  headPivot.add(skull);

  // Softly blended ginger-caramel cheek & temple mask + plush scruffy cheek puffs!
  for (const s of [-1, 1]) {
    const maskPatch = new THREE.Mesh(new THREE.SphereGeometry(0.165, 20, 16), gingerFurMat);
    maskPatch.scale.set(0.84, 0.95, 0.96);
    maskPatch.position.set(s * 0.10, 0.032, 0.022);
    headPivot.add(maskPatch);

    const cheekTuft = new THREE.Mesh(puffGeo, gingerLightMat);
    cheekTuft.scale.set(0.105, 0.078, 0.092);
    cheekTuft.position.set(s * 0.15, -0.038, 0.068);
    headPivot.add(cheekTuft);
  }

  // Crisp pure-white central forehead blaze running between his expressive puppy eyes!
  const whiteBlaze = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.13, 10, 14), whiteFurMat);
  whiteBlaze.scale.set(1.06, 1.0, 0.66);
  whiteBlaze.position.set(0, 0.06, 0.180);
  whiteBlaze.rotation.x = -0.34;
  headPivot.add(whiteBlaze);

  // Plush rounded white muzzle & scruffy terrier beard puffs
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 16), whiteFurMat);
  muzzle.scale.set(1.08, 0.84, 1.18);
  muzzle.position.set(0, -0.045, 0.180);
  muzzle.castShadow = true;
  headPivot.add(muzzle);

  for (const s of [-1, 0, 1]) {
    const beardPuff = new THREE.Mesh(puffGeo, creamFluffMat);
    beardPuff.scale.set(0.072, 0.056, 0.068);
    beardPuff.position.set(s * 0.055, -0.095, 0.165);
    headPivot.add(beardPuff);
  }

  // Shiny rounded black button nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), noseMat);
  nose.scale.set(1.18, 0.86, 0.92);
  nose.position.set(0, -0.014, 0.292);
  headPivot.add(nose);

  // Cute bouncing pink panting tongue
  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.030, 0.058, 8, 12), tongueMat);
  tongue.scale.set(1.12, 1.0, 0.46);
  tongue.position.set(0, -0.102, 0.232);
  tongue.rotation.x = 0.44;
  headPivot.add(tongue);

  // Big Soulful Pixar-Style Dark-Brown Puppy Eyes with Dual Catchlights!
  const titanEyes = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(s * 0.084, 0.048, 0.184);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.040, 16, 12), eyeMat);
    eg.add(eye);
    const catch1 = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), catchMat);
    catch1.position.set(0.012, 0.015, 0.030);
    eg.add(catch1);
    const catch2 = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), catchMat);
    catch2.position.set(-0.010, -0.010, 0.031);
    eg.add(catch2);

    headPivot.add(eg);
    titanEyes.push(eg);
  }

  // Smooth Rounded-Tip Perky Triangular Ginger-Caramel Ears with Plush Cream Inner Tufts!
  const earGeo = createSmoothEarGeo();
  const ears = [];
  for (const s of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(s * 0.122, 0.155, -0.01);
    earPivot.rotation.z = s * -0.26;
    earPivot.rotation.x = 0.10;

    const outerEar = new THREE.Mesh(earGeo, gingerFurMat);
    outerEar.scale.set(1.06, 1.08, 0.56);
    outerEar.castShadow = true;
    earPivot.add(outerEar);

    const innerEar = new THREE.Mesh(earGeo, creamFluffMat);
    innerEar.scale.set(0.64, 0.72, 0.40);
    innerEar.position.set(0, 0.02, 0.032);
    earPivot.add(innerEar);

    headPivot.add(earPivot);
    ears.push(earPivot);
  }

  // --- Spherical AI State ---
  const state = {
    dir: new THREE.Vector3(-0.145, 0.987, 0.068).normalize(),
    forward: new THREE.Vector3(0.32, 0, 0.94).normalize(),
    speed: 0,
    sitBlend: 0,
    idleTime: 0,
    trotPhase: 0,
    wagPhase: 0,
    hopY: 0,
    hopVel: 0,
    happySpin: 0,
    exciteTimer: 0,
    blinkTimer: 3.1
  };

  const _up = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _toTarget = new THREE.Vector3();
  const _tangent = new THREE.Vector3();
  const _rotAxis = new THREE.Vector3();
  const _qStep = new THREE.Quaternion();
  const _basisMat = new THREE.Matrix4();
  const _targetDir = new THREE.Vector3();

  function placeOnSphere() {
    _up.copy(state.dir).normalize();
    state.forward.addScaledVector(_up, -state.forward.dot(_up));
    if (state.forward.lengthSq() < 1e-6) {
      state.forward.set(1, 0, 0).addScaledVector(_up, -_up.x);
    }
    state.forward.normalize();
    _right.crossVectors(_up, state.forward).normalize();
    _basisMat.makeBasis(_right, _up, state.forward);
    root.quaternion.setFromRotationMatrix(_basisMat);
    const r = getSurfaceRadius(_up);
    root.position.copy(_up).multiplyScalar(r);
  }

  placeOnSphere();

  return {
    root,
    state,
    triggerHop(strength = 4.3) {
      if (state.hopY < 0.08) state.hopVel = strength;
    },
    triggerPetResponse() {
      state.exciteTimer = 2.6;
      state.happySpin = Math.PI * 2;
      state.hopVel = 4.8;
      state.sitBlend = 0;
    },
    update(dt, playerLocalDir, playerLocalRight, playerLocalBack, playerSpeed, monkeyDir) {
      const behindDist = playerSpeed > 0.6 ? 0.115 : -0.025;
      const rightDist = playerSpeed > 0.6 ? 0.095 : -0.145;
      _targetDir.copy(playerLocalDir)
        .addScaledVector(playerLocalRight, rightDist)
        .addScaledVector(playerLocalBack, behindDist)
        .normalize();

      const angToTarget = Math.acos(THREE.MathUtils.clamp(state.dir.dot(_targetDir), -1, 1));
      const arcDist = angToTarget * PLANET_RADIUS;

      _toTarget.copy(_targetDir).addScaledVector(state.dir, -state.dir.dot(_targetDir));
      const hasDir = _toTarget.lengthSq() > 1e-8;
      if (hasDir) _toTarget.normalize();

      let desiredSpeed = 0;
      if (arcDist > 0.72) {
        desiredSpeed = THREE.MathUtils.clamp((arcDist - 0.45) * 3.8, 2.2, 16.5);
      }

      state.speed = THREE.MathUtils.lerp(state.speed, desiredSpeed, Math.min(1, dt * 8.5));

      if (state.speed > 0.15 && hasDir) {
        state.forward.lerp(_toTarget, Math.min(1, dt * 10.0)).normalize();
        const stepAngle = (state.speed * dt) / PLANET_RADIUS;
        _rotAxis.crossVectors(state.dir, state.forward);
        if (_rotAxis.lengthSq() > 1e-8) {
          _rotAxis.normalize();
          _qStep.setFromAxisAngle(_rotAxis, stepAngle);
          state.dir.applyQuaternion(_qStep).normalize();
          state.forward.applyQuaternion(_qStep).normalize();
        }
        state.idleTime = 0;
      } else {
        _tangent.copy(playerLocalDir).addScaledVector(state.dir, -state.dir.dot(playerLocalDir));
        if (_tangent.lengthSq() > 1e-6) {
          _tangent.normalize();
          state.forward.lerp(_tangent, Math.min(1, dt * 5.0)).normalize();
        }
        state.idleTime += dt;
      }

      const nearMonkey = Boolean(monkeyDir && state.dir.dot(monkeyDir) > 0.985);

      if (state.hopY > 0 || state.hopVel > 0) {
        state.hopY += state.hopVel * dt;
        state.hopVel -= 18.0 * dt;
        if (state.hopY <= 0) {
          state.hopY = 0;
          state.hopVel = 0;
        }
      }

      if (state.exciteTimer > 0) state.exciteTimer = Math.max(0, state.exciteTimer - dt);
      if (state.happySpin > 0.01) {
        const step = Math.min(state.happySpin, dt * 14.5);
        state.happySpin -= step;
        rig.rotation.y += step;
      } else {
        rig.rotation.y = THREE.MathUtils.lerp(rig.rotation.y, 0, Math.min(1, dt * 10));
      }

      const shouldSit = state.speed < 0.35 && state.idleTime > 1.35 && state.exciteTimer <= 0 && state.hopY < 0.02;
      state.sitBlend = THREE.MathUtils.lerp(state.sitBlend, shouldSit ? 1 : 0, Math.min(1, dt * 5.0));

      state.blinkTimer -= dt;
      let eyeSy = 1.0;
      if (state.blinkTimer < 0.11 && state.blinkTimer > 0) eyeSy = 0.14;
      else if (state.blinkTimer <= 0) state.blinkTimer = 2.8 + Math.random() * 2.6;
      for (const eg of titanEyes) eg.scale.y = eyeSy;

      const wagRate = (state.exciteTimer > 0 || nearMonkey) ? 21.0 : (state.speed > 0.5 ? 14.5 : 7.0);
      state.wagPhase += dt * wagRate;
      tailPivot.rotation.z = Math.sin(state.wagPhase) * ((state.exciteTimer > 0 || nearMonkey) ? 0.68 : 0.44);

      const moveNorm = THREE.MathUtils.clamp(state.speed / 9.0, 0, 1.35);
      if (moveNorm > 0.04) {
        state.trotPhase += dt * (10.5 + moveNorm * 8.5);
        const s = Math.sin(state.trotPhase);
        const c = Math.cos(state.trotPhase);
        const amp = Math.min(1.0, moveNorm) * 0.74;

        legFL.rotation.x = s * amp;
        legFR.rotation.x = Math.sin(state.trotPhase + 0.55) * amp;
        legBL.rotation.x = -s * amp;
        legBR.rotation.x = -Math.sin(state.trotPhase + 0.55) * amp;

        bodyPivot.position.y = 0.38 + Math.abs(c) * 0.105 * Math.min(1, moveNorm);
        bodyPivot.rotation.x = -c * 0.12 * Math.min(1, moveNorm);
        headPivot.rotation.x = -0.06;
        headPivot.rotation.z = Math.sin(state.trotPhase * 0.5) * 0.07;

        ears[0].rotation.x = 0.10 + Math.abs(s) * 0.18;
        ears[1].rotation.x = 0.10 + Math.abs(s) * 0.18;

        tongue.visible = true;
        tongue.scale.y = 0.92 + Math.sin(state.trotPhase * 1.4) * 0.16;
      } else {
        const sb = state.sitBlend;
        legFL.rotation.x = THREE.MathUtils.lerp(legFL.rotation.x, -0.12 * sb, dt * 8);
        legFR.rotation.x = THREE.MathUtils.lerp(legFR.rotation.x, -0.12 * sb, dt * 8);
        legBL.rotation.x = THREE.MathUtils.lerp(legBL.rotation.x, 1.08 * sb, dt * 8);
        legBR.rotation.x = THREE.MathUtils.lerp(legBR.rotation.x, 1.08 * sb, dt * 8);

        bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, 0.38 - sb * 0.08, dt * 8);
        bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, -0.44 * sb, dt * 8);
        headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, 0.24 * sb - 0.12, dt * 6);
        headPivot.rotation.z = THREE.MathUtils.lerp(
          headPivot.rotation.z,
          sb * 0.25 * Math.sin(state.wagPhase * 0.14 + 0.8),
          dt * 5
        );

        ears[0].rotation.x = THREE.MathUtils.lerp(ears[0].rotation.x, 0.14, dt * 8);
        ears[1].rotation.x = THREE.MathUtils.lerp(ears[1].rotation.x, 0.14, dt * 8);
        tongue.visible = state.exciteTimer > 0 || nearMonkey;
      }

      rig.position.y = state.hopY;
      shadow.scale.setScalar(THREE.MathUtils.clamp(1.0 - state.hopY * 0.18, 0.48, 1.0));
      placeOnSphere();
    }
  };
}
