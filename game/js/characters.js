import * as THREE from '../vendor/three.module.min.js';
import { PLANET_RADIUS, getSurfaceRadius } from './data.js';

/**
 * Create a soft radial contact shadow decal texture so characters look unmistakably
 * grounded on sunlit grass & marble even during fast motion or jumps.
 */
function createContactShadowMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(14, 24, 34, 0.48)');
  g.addColorStop(0.55, 'rgba(14, 24, 34, 0.22)');
  g.addColorStop(1.0, 'rgba(14, 24, 34, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85
  });
}

/**
 * Build the sculpted, articulated 3D Aarya Atluri character directly styled from
 * portrait-original-1bec34c5.png and portrait-phone.png:
 * - Curly jet-black hair clusters
 * - Warm sunlit skin + blinking eyes + clear translucent eyeglasses
 * - Real wallpaper-textured mottled stone-taupe sherpa jacket + dark charcoal yoke
 * - Real wallpaper-textured dark indigo pleated wide-leg trousers
 * - Cream/grey three-stripe gum-sole trainers
 */
export function createAaryaCharacter(mats) {
  const root = new THREE.Group();
  root.name = 'AaryaPlayer';

  // Soft ground shadow (stays locked at ground height while Aarya jumps)
  const shadowMat = createContactShadowMaterial();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.68, 24), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Squash-and-stretch + spin rig
  const rig = new THREE.Group();
  root.add(rig);

  // Shared materials for Aarya
  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b67048'),
    roughness: 0.62,
    metalness: 0.02
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#17120e'),
    roughness: 0.88,
    metalness: 0.04
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fffaf2'),
    roughness: 0.25
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#16100c'),
    roughness: 0.12,
    metalness: 0.1
  });
  const glassesFrameMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f4f2ec'),
    roughness: 0.18,
    metalness: 0.08,
    transparent: true,
    opacity: 0.82
  });
  const glassesLensMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dff0ff'),
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.24
  });
  const zipperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2c5a8'),
    roughness: 0.3,
    metalness: 0.78
  });
  const shoeUpperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d7d0c2'),
    roughness: 0.72,
    metalness: 0.02
  });
  const shoeStripeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fbf7ee'),
    roughness: 0.55
  });
  const gumSoleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8e5c32'),
    roughness: 0.82
  });

  // --- Pelvis & Legs ---
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.76;
  rig.add(pelvis);

  const hipBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.22, 12), mats.aaryaPants);
  hipBlock.scale.set(1.12, 1.0, 0.84);
  hipBlock.castShadow = true;
  pelvis.add(hipBlock);

  function buildLeg(side) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.135, -0.04, 0);

    // Wide-leg indigo pleated trouser leg
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.118, 0.42, 10), mats.aaryaPants);
    thigh.position.y = -0.20;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.38;
    legPivot.add(shinPivot);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.105, 0.34, 10), mats.aaryaPants);
    shin.position.y = -0.14;
    shin.castShadow = true;
    shinPivot.add(shin);

    // Iconic cream/grey 3-stripe Samba/Gazelle sneaker with caramel gum sole
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.31, 0.045);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.31), gumSoleMat);
    sole.position.y = -0.025;
    sole.castShadow = true;
    shoeGroup.add(sole);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.095, 0.27), shoeUpperMat);
    upper.position.set(0, 0.035, -0.01);
    upper.castShadow = true;
    shoeGroup.add(upper);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), shoeUpperMat);
    toeCap.scale.set(0.95, 0.62, 1.15);
    toeCap.position.set(0, 0.03, 0.10);
    shoeGroup.add(toeCap);

    // Three ivory side stripes on outer side of trainer
    for (let s = -1; s <= 1; s++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.068, 0.022), shoeStripeMat);
      stripe.position.set(side * 0.076, 0.035, s * 0.042);
      stripe.rotation.x = 0.25;
      shoeGroup.add(stripe);
    }

    shinPivot.add(shoeGroup);
    return { legPivot, shinPivot };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  pelvis.add(leftLeg.legPivot, rightLeg.legPivot);

  // --- Torso: Signature Mottled Sherpa Fleece Zip Jacket + Dark Charcoal Yoke ---
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.08;
  pelvis.add(torsoPivot);

  // Lower mottled taupe sherpa jacket body (real wallpaper swatch!)
  const jacketLower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.42, 14), mats.aaryaJacket);
  jacketLower.scale.set(1.16, 1.0, 0.78);
  jacketLower.position.y = 0.22;
  jacketLower.castShadow = true;
  jacketLower.receiveShadow = true;
  torsoPivot.add(jacketLower);

  // Upper dark charcoal shoulder yoke (real wallpaper swatch!)
  const jacketYoke = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.295, 0.24, 14), mats.aaryaYoke);
  jacketYoke.scale.set(1.18, 1.0, 0.80);
  jacketYoke.position.y = 0.49;
  jacketYoke.castShadow = true;
  torsoPivot.add(jacketYoke);

  // Rounded shoulders cap
  const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 8), mats.aaryaYoke);
  shoulderCap.scale.set(1.24, 0.44, 0.82);
  shoulderCap.position.y = 0.59;
  torsoPivot.add(shoulderCap);

  // Turned-down charcoal collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.048, 8, 16), mats.aaryaYoke);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.64, -0.01);
  torsoPivot.add(collar);

  // Front metallic center zipper seam + pull
  const zipLine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.56, 0.025), zipperMat);
  zipLine.position.set(0, 0.33, 0.225);
  torsoPivot.add(zipLine);

  // --- Arms ---
  function buildArm(side) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.34, 0.54, 0);

    // Charcoal shoulder sleeve top
    const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.22, 10), mats.aaryaYoke);
    upperSleeve.position.y = -0.10;
    upperSleeve.castShadow = true;
    armPivot.add(upperSleeve);

    // Mottled stone-taupe forearm sleeve
    const lowerSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.082, 0.30, 10), mats.aaryaJacket);
    lowerSleeve.position.y = -0.32;
    lowerSleeve.castShadow = true;
    armPivot.add(lowerSleeve);

    // Hand
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), skinMat);
    hand.scale.set(0.88, 1.05, 0.92);
    hand.position.y = -0.50;
    hand.castShadow = true;
    armPivot.add(hand);

    return armPivot;
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torsoPivot.add(leftArm, rightArm);

  // --- Head, Expressive Face, Clear Eyeglasses & Sculpted Curly Hair ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.68, 0.01);
  torsoPivot.add(headPivot);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.14, 10), skinMat);
  neck.position.y = 0.04;
  headPivot.add(neck);

  // Sculpted stylized Mario-Galaxy proportion head
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 16), skinMat);
  headMesh.scale.set(0.95, 1.06, 0.96);
  headMesh.position.y = 0.28;
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    ear.scale.set(0.55, 1.05, 0.78);
    ear.position.set(s * 0.245, 0.27, -0.01);
    headPivot.add(ear);
  }

  // Subtle sculpted nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), skinMat);
  nose.scale.set(0.85, 1.15, 1.2);
  nose.position.set(0, 0.255, 0.245);
  headPivot.add(nose);

  // Eyes (with blink scaling)
  const eyeGroups = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(s * 0.088, 0.30, 0.222);

    const white = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), scleraMat);
    white.scale.set(1.05, 0.95, 0.55);
    eg.add(white);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), pupilMat);
    pupil.position.set(0, 0, 0.016);
    eg.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 6), scleraMat);
    catchlight.position.set(0.009, 0.010, 0.032);
    eg.add(catchlight);

    // Expressive dark eyebrow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.022, 0.022), hairMat);
    brow.position.set(0, 0.062, 0.006);
    brow.rotation.z = s * -0.10;
    eg.add(brow);

    headPivot.add(eg);
    eyeGroups.push(eg);
  }

  // Warm confident smile
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.056, 0.011, 6, 12, Math.PI * 0.75),
    new THREE.MeshStandardMaterial({ color: '#4c2618', roughness: 0.7 })
  );
  smile.position.set(0, 0.195, 0.228);
  smile.rotation.z = Math.PI * 1.125;
  headPivot.add(smile);

  // Signature Translucent Clear-Framed Eyeglasses (unmistakably Aarya!)
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.295, 0.255);
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.0115, 8, 20), glassesFrameMat);
    rim.position.set(s * 0.088, 0, 0);
    glassesGroup.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.058, 16), glassesLensMat);
    lens.position.set(s * 0.088, 0, -0.002);
    glassesGroup.add(lens);

    // Slender translucent temples reaching back to his ears
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.23), glassesFrameMat);
    temple.position.set(s * 0.155, 0.01, -0.12);
    temple.rotation.y = s * -0.22;
    glassesGroup.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.013, 0.014), glassesFrameMat);
  bridge.position.set(0, 0.012, 0.002);
  glassesGroup.add(bridge);
  headPivot.add(glassesGroup);

  // Lush Sculpted Curly Black Hair (multi-lobe organic curls framing forehead & crown)
  const hairGroup = new THREE.Group();
  const curlPositions = [
    // Crown & top curls
    [0.0, 0.52, 0.02, 0.14],
    [-0.12, 0.50, 0.04, 0.12],
    [0.12, 0.50, 0.04, 0.12],
    [0.0, 0.50, -0.11, 0.13],
    [-0.13, 0.47, -0.10, 0.12],
    [0.13, 0.47, -0.10, 0.12],
    // Forehead signature loose curls above clear glasses
    [-0.08, 0.47, 0.15, 0.105],
    [0.04, 0.48, 0.16, 0.11],
    [0.14, 0.45, 0.13, 0.095],
    [-0.16, 0.44, 0.11, 0.095],
    // Sides & fuller back curls
    [-0.22, 0.37, 0.01, 0.10],
    [0.22, 0.37, 0.01, 0.10],
    [-0.20, 0.36, -0.12, 0.105],
    [0.20, 0.36, -0.12, 0.105],
    [0.0, 0.38, -0.21, 0.13],
    [-0.11, 0.32, -0.21, 0.11],
    [0.11, 0.32, -0.21, 0.11],
    [0.0, 0.24, -0.20, 0.10]
  ];
  const curlGeo = new THREE.DodecahedronGeometry(1, 1);
  for (const [cx, cy, cz, cr] of curlPositions) {
    const c = new THREE.Mesh(curlGeo, hairMat);
    c.position.set(cx, cy, cz);
    c.scale.set(cr, cr * 0.92, cr);
    c.castShadow = true;
    hairGroup.add(c);
  }
  headPivot.add(hairGroup);

  // --- Animation State ---
  let stridePhase = 0;
  let blinkTimer = 2.6;
  let spinAngle = 0;
  let petTimer = 0;
  let squashVel = 0;
  let squashVal = 1.0;

  return {
    root,
    rig,
    shadow,
    triggerSquash(amount = 0.82) {
      squashVal = amount;
      squashVel = 0;
    },
    triggerPet() {
      petTimer = 1.05;
    },
    update(dt, { speedNorm, isGrounded, jumpHeight, isSpinning, headingYaw, turnRate }) {
      // Smooth heading orientation
      rig.rotation.y = headingYaw;

      // Ground contact shadow stays anchored at terrain & softens with jump altitude
      const shadowScale = THREE.MathUtils.clamp(1.0 - jumpHeight * 0.14, 0.45, 1.05);
      shadow.scale.setScalar(shadowScale);
      shadowMat.opacity = THREE.MathUtils.clamp(0.82 - jumpHeight * 0.16, 0.22, 0.82);

      // Spring squash-and-stretch recovery
      const force = (1.0 - squashVal) * 140;
      squashVel = (squashVel + force * dt) * Math.exp(-11 * dt);
      squashVal += squashVel * dt;
      const sy = THREE.MathUtils.clamp(squashVal, 0.72, 1.28);
      const sxz = 1.0 / Math.sqrt(sy);
      rig.scale.set(sxz, sy, sxz);

      // Star-spin rotation (Mario Galaxy double-jump spin!)
      if (isSpinning) {
        spinAngle += dt * 16.5;
      } else {
        spinAngle = THREE.MathUtils.lerp(spinAngle, 0, Math.min(1, dt * 12));
        if (Math.abs(spinAngle) < 0.01) spinAngle = 0;
      }
      pelvis.rotation.y = spinAngle;

      // Natural blinking
      blinkTimer -= dt;
      let eyeScaleY = 1.0;
      if (blinkTimer < 0.12 && blinkTimer > 0) {
        eyeScaleY = 0.12;
      } else if (blinkTimer <= 0) {
        blinkTimer = 2.6 + Math.random() * 2.8;
      }
      for (const eg of eyeGroups) eg.scale.y = eyeScaleY;

      if (petTimer > 0) {
        petTimer = Math.max(0, petTimer - dt);
      }
      const petMix = Math.sin(Math.min(1, petTimer / 1.05) * Math.PI);

      // Locomotion animation
      if (!isGrounded) {
        // Athletic mid-air Mario-Galaxy jump pose!
        pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, 0.80, dt * 10);
        leftLeg.legPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.legPivot.rotation.x, -0.58, dt * 10);
        rightLeg.legPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.legPivot.rotation.x, 0.44, dt * 10);
        leftLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.shinPivot.rotation.x, 0.72, dt * 10);
        rightLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.shinPivot.rotation.x, 0.35, dt * 10);
        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -1.05, dt * 10);
        rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, -0.85, dt * 10);
        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.42, dt * 10);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.42, dt * 10);
        torsoPivot.rotation.x = THREE.MathUtils.lerp(torsoPivot.rotation.x, 0.14, dt * 8);
      } else if (speedNorm > 0.04) {
        stridePhase += dt * (7.2 + speedNorm * 6.5);
        const amp = Math.min(1.0, speedNorm) * 0.78;
        const s = Math.sin(stridePhase);
        const c = Math.cos(stridePhase);

        pelvis.position.y = 0.76 + Math.abs(s) * 0.075 * Math.min(1, speedNorm);
        leftLeg.legPivot.rotation.x = s * amp;
        rightLeg.legPivot.rotation.x = -s * amp;
        leftLeg.shinPivot.rotation.x = Math.max(0, -c) * amp * 0.78;
        rightLeg.shinPivot.rotation.x = Math.max(0, c) * amp * 0.78;

        leftArm.rotation.x = -s * amp * 0.85;
        rightArm.rotation.x = s * amp * 0.85;
        leftArm.rotation.z = 0.12 + speedNorm * 0.08;
        rightArm.rotation.z = -(0.12 + speedNorm * 0.08);

        torsoPivot.rotation.x = 0.08 + speedNorm * 0.14;
        torsoPivot.rotation.y = -s * 0.10 * Math.min(1, speedNorm);
        torsoPivot.rotation.z = THREE.MathUtils.clamp(-turnRate * 0.18, -0.22, 0.22);
        headPivot.rotation.x = -0.04;
      } else {
        // Warm alive idle breathing + gentle petting crouch if petting Titan
        stridePhase += dt * 2.1;
        pelvis.position.y = 0.76 - petMix * 0.14 + Math.sin(stridePhase) * 0.015;
        leftLeg.legPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.legPivot.rotation.x, -petMix * 0.28, dt * 10);
        rightLeg.legPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.legPivot.rotation.x, -petMix * 0.28, dt * 10);
        leftLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(leftLeg.shinPivot.rotation.x, petMix * 0.42, dt * 10);
        rightLeg.shinPivot.rotation.x = THREE.MathUtils.lerp(rightLeg.shinPivot.rotation.x, petMix * 0.42, dt * 10);

        leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, Math.sin(stridePhase) * 0.04, dt * 8);
        rightArm.rotation.x = THREE.MathUtils.lerp(
          rightArm.rotation.x,
          petMix > 0.05 ? -0.95 + Math.sin(stridePhase * 7.0) * 0.22 : -Math.sin(stridePhase) * 0.04,
          dt * 10
        );
        leftArm.rotation.z = THREE.MathUtils.lerp(leftArm.rotation.z, 0.11, dt * 8);
        rightArm.rotation.z = THREE.MathUtils.lerp(rightArm.rotation.z, -0.11, dt * 8);

        torsoPivot.rotation.x = THREE.MathUtils.lerp(torsoPivot.rotation.x, petMix * 0.44, dt * 10);
        torsoPivot.rotation.y = THREE.MathUtils.lerp(torsoPivot.rotation.y, 0, dt * 8);
        torsoPivot.rotation.z = THREE.MathUtils.lerp(torsoPivot.rotation.z, 0, dt * 8);
        headPivot.rotation.y = Math.sin(stridePhase * 0.55) * 0.10;
        headPivot.rotation.x = petMix * 0.28;
      }

      // Lift rig above ground by jumpHeight
      rig.position.y = jumpHeight;
    }
  };
}

/**
 * Build Titan — faithfully recreated from photo-3.jpg!
 * Small fluffy white terrier-mix with:
 * - Warm ginger-caramel cheeks/forehead mask & perky triangular upright ears
 * - Pure-white central forehead blaze running up between his expressive dark eyes
 * - Fluffy creamy-white coat, chest ruff, beard wisps, feathered curving white tail
 * - Soft smoky-grey dorsal saddle patch across his upper back
 * - Crimson leather collar + shiny silver round ID tag
 *
 * Lives in planetRoot space and traverses the curved sphere autonomously following Aarya!
 */
export function createTitanCompanion(mats) {
  const root = new THREE.Group();
  root.name = 'TitanCompanion';

  // Soft ground contact shadow
  const shadowMat = createContactShadowMaterial();
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.48, 20), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const rig = new THREE.Group();
  root.add(rig);

  // Materials sampled directly from Titan's photo (photo-3.jpg)
  const whiteFurMat = new THREE.MeshStandardMaterial({
    normalMap: mats.textures.impastoNormalTex || undefined,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: new THREE.Color('#f7f1e7'),
    roughness: 0.90,
    metalness: 0.0
  });
  const creamFluffMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#efe5d6'),
    roughness: 0.92
  });
  const gingerFurMat = new THREE.MeshStandardMaterial({
    normalMap: mats.textures.impastoNormalTex || undefined,
    normalScale: new THREE.Vector2(0.38, 0.38),
    color: new THREE.Color('#c88248'),
    roughness: 0.88
  });
  const gingerLightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dca16a'),
    roughness: 0.90
  });
  const greySaddleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9e9488'),
    roughness: 0.92
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#23140b'),
    roughness: 0.08,
    metalness: 0.14
  });
  const catchMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const noseMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1718'),
    roughness: 0.25,
    metalness: 0.08
  });
  const tongueMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e87c86'),
    roughness: 0.42
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b63522'),
    roughness: 0.52,
    metalness: 0.08
  });
  const silverTagMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e4eaf0'),
    roughness: 0.18,
    metalness: 0.88
  });

  // --- Body Pivot (allows bouncy trot, sitting posture, and playful bow!) ---
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.36;
  rig.add(bodyPivot);

  // Fluffy rounded terrier torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.36, 10, 14), whiteFurMat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.04, 1.0, 0.98);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Fluffy chest ruff & shoulder fluff (distinctive scruffy long-haired terrier look!)
  const chestRuff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 1), whiteFurMat);
  chestRuff.position.set(0, -0.02, 0.22);
  chestRuff.scale.set(0.95, 0.92, 0.88);
  chestRuff.castShadow = true;
  bodyPivot.add(chestRuff);

  // Soft smoky-grey dorsal saddle patch on his upper back/shoulders (from photo-3.jpg!)
  const saddlePatch = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), greySaddleMat);
  saddlePatch.scale.set(0.92, 0.42, 1.15);
  saddlePatch.position.set(0, 0.14, 0.02);
  bodyPivot.add(saddlePatch);

  // Fluffy haunch fur tufts
  for (const s of [-1, 1]) {
    const flankTuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.125, 1), creamFluffMat);
    flankTuft.position.set(s * 0.14, -0.02, -0.15);
    flankTuft.scale.set(0.85, 0.9, 1.15);
    bodyPivot.add(flankTuft);
  }

  // Crimson collar + gleaming silver ID tag!
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.028, 8, 18), collarMat);
  collar.position.set(0, 0.08, 0.25);
  collar.rotation.x = Math.PI * 0.36;
  bodyPivot.add(collar);

  const idTag = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 12), silverTagMat);
  idTag.position.set(0, -0.03, 0.36);
  idTag.rotation.x = Math.PI * 0.42;
  bodyPivot.add(idTag);

  // --- Feathered Curving White Tail ---
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.10, -0.32);
  bodyPivot.add(tailPivot);

  const tailSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.18, 6, 10), whiteFurMat);
  tailSeg1.position.set(0, 0.11, -0.08);
  tailSeg1.rotation.x = -0.58;
  tailSeg1.castShadow = true;
  tailPivot.add(tailSeg1);

  const tailPlume = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 1), whiteFurMat);
  tailPlume.scale.set(0.72, 1.35, 0.95);
  tailPlume.position.set(0, 0.22, -0.15);
  tailPlume.rotation.x = -0.35;
  tailPivot.add(tailPlume);

  // --- Four Articulated Fluffy Terrier Legs ---
  function buildPawLeg(x, z) {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.08, z);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.26, 8), whiteFurMat);
    leg.position.y = -0.12;
    leg.castShadow = true;
    pivot.add(leg);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 8), creamFluffMat);
    paw.scale.set(0.95, 0.65, 1.25);
    paw.position.set(0, -0.25, 0.025);
    paw.castShadow = true;
    pivot.add(paw);

    bodyPivot.add(pivot);
    return pivot;
  }

  const legFL = buildPawLeg(-0.12, 0.19);
  const legFR = buildPawLeg(0.12, 0.19);
  const legBL = buildPawLeg(-0.12, -0.19);
  const legBR = buildPawLeg(0.12, -0.19);

  // --- Expressive Head with Exact Ginger-Tan Mask, White Forehead Blaze & Perky Pointed Ears ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.20, 0.30);
  bodyPivot.add(headPivot);

  // Base white skull
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 14), whiteFurMat);
  skull.scale.set(1.06, 0.96, 1.04);
  skull.castShadow = true;
  headPivot.add(skull);

  // Warm ginger-caramel cheek & temple patches (exact markings from photo-3.jpg!)
  for (const s of [-1, 1]) {
    const maskPatch = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), gingerFurMat);
    maskPatch.scale.set(0.82, 0.94, 0.96);
    maskPatch.position.set(s * 0.095, 0.03, 0.02);
    headPivot.add(maskPatch);

    // Fluffy caramel cheek whiskers/tuft
    const cheekTuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.088, 1), gingerLightMat);
    cheekTuft.scale.set(1.1, 0.78, 0.9);
    cheekTuft.position.set(s * 0.14, -0.04, 0.06);
    headPivot.add(cheekTuft);
  }

  // Crisp pure-white central forehead blaze running up between his eyes!
  const whiteBlaze = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.12, 6, 8), whiteFurMat);
  whiteBlaze.scale.set(1.05, 1.0, 0.65);
  whiteBlaze.position.set(0, 0.055, 0.168);
  whiteBlaze.rotation.x = -0.35;
  headPivot.add(whiteBlaze);

  // Fluffy white terrier muzzle & beard wisps
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), whiteFurMat);
  muzzle.scale.set(1.05, 0.82, 1.18);
  muzzle.position.set(0, -0.045, 0.17);
  muzzle.castShadow = true;
  headPivot.add(muzzle);

  const beard = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 1), creamFluffMat);
  beard.scale.set(1.15, 0.65, 0.95);
  beard.position.set(0, -0.095, 0.15);
  headPivot.add(beard);

  // Cute sculpted black button nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), noseMat);
  nose.scale.set(1.15, 0.88, 0.92);
  nose.position.set(0, -0.015, 0.275);
  headPivot.add(nose);

  // Happy panting pink tongue (peeks out during trot/excitement!)
  const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.055, 6, 8), tongueMat);
  tongue.scale.set(1.1, 1.0, 0.45);
  tongue.position.set(0, -0.095, 0.22);
  tongue.rotation.x = 0.42;
  headPivot.add(tongue);

  // Soulful expressive dark-brown eyes with specular catchlights
  const titanEyes = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(s * 0.078, 0.045, 0.172);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), eyeMat);
    eg.add(eye);
    const catchL = new THREE.Mesh(new THREE.SphereGeometry(0.010, 6, 6), catchMat);
    catchL.position.set(0.010, 0.012, 0.025);
    eg.add(catchL);
    headPivot.add(eg);
    titanEyes.push(eg);
  }

  // Iconic Large Perky Triangular Pointed Ginger-Caramel Ears with Fluffy Cream Inner Tufts!
  const ears = [];
  for (const s of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(s * 0.115, 0.15, -0.01);
    earPivot.rotation.z = s * -0.26;
    earPivot.rotation.x = 0.10;

    const outerEar = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.25, 6), gingerFurMat);
    outerEar.scale.set(1.0, 1.0, 0.56);
    outerEar.position.y = 0.11;
    outerEar.castShadow = true;
    earPivot.add(outerEar);

    // Cream fluffy inner ear feathering
    const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.17, 5), creamFluffMat);
    innerEar.scale.set(1.0, 1.0, 0.42);
    innerEar.position.set(0, 0.09, 0.028);
    earPivot.add(innerEar);

    headPivot.add(earPivot);
    ears.push(earPivot);
  }

  // --- Spherical AI State (all in planetRoot local space!) ---
  const state = {
    // Spawns cleanly beside Aarya in unobstructed golden sunlight on Frame 1!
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
    // Re-orthogonalize forward against surface normal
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
    triggerHop(strength = 4.2) {
      if (state.hopY < 0.08) {
        state.hopVel = strength;
      }
    },
    triggerPetResponse() {
      state.exciteTimer = 2.4;
      state.happySpin = Math.PI * 2;
      state.hopVel = 4.6;
      state.sitBlend = 0;
    },
    /**
     * Advance Titan's spherical follow & personality AI in planetRoot local space.
     * @param {number} dt
     * @param {THREE.Vector3} playerLocalDir - Aarya's unit normal on the sphere
     * @param {THREE.Vector3} playerLocalRight - Aarya's right tangent vector in planet space
     * @param {THREE.Vector3} playerLocalBack - Aarya's back tangent vector in planet space
     * @param {number} playerSpeed - Aarya's current speed
     * @param {THREE.Vector3|null} monkeyDir - Optional unit dir of Titan's plush monkey at Villa Atluri
     */
    update(dt, playerLocalDir, playerLocalRight, playerLocalBack, playerSpeed, monkeyDir) {
      // Desired follow point: behind-right when running, proudly visible to Aarya's side-front when resting!
      const behindDist = playerSpeed > 0.6 ? 0.115 : -0.025;
      const rightDist = playerSpeed > 0.6 ? 0.095 : -0.142;
      _targetDir.copy(playerLocalDir)
        .addScaledVector(playerLocalRight, rightDist)
        .addScaledVector(playerLocalBack, behindDist)
        .normalize();

      const angToTarget = Math.acos(THREE.MathUtils.clamp(state.dir.dot(_targetDir), -1, 1));
      const arcDist = angToTarget * PLANET_RADIUS;

      // Compute tangent direction toward target along the sphere's great circle
      _toTarget.copy(_targetDir).addScaledVector(state.dir, -state.dir.dot(_targetDir));
      const hasDir = _toTarget.lengthSq() > 1e-8;
      if (hasDir) _toTarget.normalize();

      // Determine desired run speed (catch up briskly if far, slow smoothly on arrival!)
      let desiredSpeed = 0;
      if (arcDist > 0.72) {
        desiredSpeed = THREE.MathUtils.clamp((arcDist - 0.45) * 3.8, 2.2, 16.5);
      }

      // If teleported very far (e.g. instant reset), gently accelerate rather than snapping
      state.speed = THREE.MathUtils.lerp(state.speed, desiredSpeed, Math.min(1, dt * 8.5));

      if (state.speed > 0.15 && hasDir) {
        // Steer Titan's forward vector smoothly toward target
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
        // Look warmly up toward Aarya when resting nearby
        _tangent.copy(playerLocalDir).addScaledVector(state.dir, -state.dir.dot(playerLocalDir));
        if (_tangent.lengthSq() > 1e-6) {
          _tangent.normalize();
          state.forward.lerp(_tangent, Math.min(1, dt * 5.0)).normalize();
        }
        state.idleTime += dt;
      }

      // Check proximity to Titan's beloved plush monkey at Villa Atluri!
      let nearMonkey = false;
      if (monkeyDir && state.dir.dot(monkeyDir) > 0.985) {
        nearMonkey = true;
      }

      // Hop physics
      if (state.hopY > 0 || state.hopVel > 0) {
        state.hopY += state.hopVel * dt;
        state.hopVel -= 18.0 * dt;
        if (state.hopY <= 0) {
          state.hopY = 0;
          state.hopVel = 0;
        }
      }

      // Excitement / petting spin decay
      if (state.exciteTimer > 0) state.exciteTimer = Math.max(0, state.exciteTimer - dt);
      if (state.happySpin > 0.01) {
        const step = Math.min(state.happySpin, dt * 14.0);
        state.happySpin -= step;
        rig.rotation.y += step;
      } else {
        rig.rotation.y = THREE.MathUtils.lerp(rig.rotation.y, 0, Math.min(1, dt * 10));
      }

      // Sit transition when Aarya pauses calmly
      const shouldSit = state.speed < 0.35 && state.idleTime > 1.35 && state.exciteTimer <= 0 && state.hopY < 0.02;
      state.sitBlend = THREE.MathUtils.lerp(state.sitBlend, shouldSit ? 1 : 0, Math.min(1, dt * 5.0));

      // Natural blinking
      state.blinkTimer -= dt;
      let eyeSy = 1.0;
      if (state.blinkTimer < 0.11 && state.blinkTimer > 0) eyeSy = 0.14;
      else if (state.blinkTimer <= 0) state.blinkTimer = 2.8 + Math.random() * 2.6;
      for (const eg of titanEyes) eg.scale.y = eyeSy;

      // Tail wag speed scales with happiness & motion
      const wagRate = (state.exciteTimer > 0 || nearMonkey) ? 20.0 : (state.speed > 0.5 ? 14.0 : 6.5);
      state.wagPhase += dt * wagRate;
      tailPivot.rotation.z = Math.sin(state.wagPhase) * ((state.exciteTimer > 0 || nearMonkey) ? 0.65 : 0.42);

      // Trotting / bounding 4-leg terrier gait vs adorable seated head-tilt!
      const moveNorm = THREE.MathUtils.clamp(state.speed / 9.0, 0, 1.35);
      if (moveNorm > 0.04) {
        state.trotPhase += dt * (10.5 + moveNorm * 8.5);
        const s = Math.sin(state.trotPhase);
        const c = Math.cos(state.trotPhase);
        const amp = Math.min(1.0, moveNorm) * 0.72;

        // Playful terrier bounding gait
        legFL.rotation.x = s * amp;
        legFR.rotation.x = Math.sin(state.trotPhase + 0.55) * amp;
        legBL.rotation.x = -s * amp;
        legBR.rotation.x = -Math.sin(state.trotPhase + 0.55) * amp;

        bodyPivot.position.y = 0.36 + Math.abs(c) * 0.095 * Math.min(1, moveNorm);
        bodyPivot.rotation.x = -c * 0.11 * Math.min(1, moveNorm);
        headPivot.rotation.x = -0.06;
        headPivot.rotation.z = Math.sin(state.trotPhase * 0.5) * 0.06;

        // Perky ear bounce
        ears[0].rotation.x = 0.10 + Math.abs(s) * 0.16;
        ears[1].rotation.x = 0.10 + Math.abs(s) * 0.16;

        // Panting tongue visible while bounding
        tongue.visible = true;
        tongue.scale.y = 0.92 + Math.sin(state.trotPhase * 1.4) * 0.14;
      } else {
        // Sitting / curious head-tilt pose!
        const sb = state.sitBlend;
        legFL.rotation.x = THREE.MathUtils.lerp(legFL.rotation.x, -0.12 * sb, dt * 8);
        legFR.rotation.x = THREE.MathUtils.lerp(legFR.rotation.x, -0.12 * sb, dt * 8);
        legBL.rotation.x = THREE.MathUtils.lerp(legBL.rotation.x, 1.08 * sb, dt * 8);
        legBR.rotation.x = THREE.MathUtils.lerp(legBR.rotation.x, 1.08 * sb, dt * 8);

        bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, 0.36 - sb * 0.08, dt * 8);
        bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, -0.44 * sb, dt * 8);
        headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, 0.24 * sb - 0.12, dt * 6);
        headPivot.rotation.z = THREE.MathUtils.lerp(
          headPivot.rotation.z,
          sb * 0.24 * Math.sin(state.wagPhase * 0.14 + 0.8),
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
