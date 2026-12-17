/**
 * CockTrainer — Anatomical Geometry & Biomechanical Pleasure Engine
 * Pure, deterministic ES module for modeling penile geometry and generating
 * evidence-based positioning, angle alignment, stroke mechanics, and comfort guidance.
 *
 * Coordinate Convention (User's POV looking down along the erect shaft):
 *   - lengthIn:    erect usable length in inches [3.0 .. 9.5]
 *   - girthIn:     mid-shaft circumference in inches [3.2 .. 6.8]
 *   - curveAngle:  total arc curvature in degrees [0 .. 45]
 *   - curveDirDeg: compass direction [0 .. 360):
 *                  0 = Upward (dorsal), 90 = Right, 180 = Downward (ventral), 270 = Left
 *   - taper:       'balanced' | 'flared' | 'base-heavy' | 'tapered'
 *   - exitAngle:   'high' (steep upward) | 'level' (neutral) | 'low' (angled downward)
 *   - goal:        'all' | 'clitoral-gspot' | 'deep' | 'gentle'
 */

export const INCH_TO_CM = 2.54;

export const LIMITS = {
  lengthIn: { min: 3.0, max: 9.5, step: 0.1, default: 5.5 },
  girthIn: { min: 3.2, max: 6.8, step: 0.1, default: 4.7 },
  curveAngle: { min: 0, max: 45, step: 1, default: 10 },
  curveDirDeg: { min: 0, max: 359, step: 1, default: 0 },
};

export const DEFAULT_PROFILE = {
  lengthIn: 5.5,
  girthIn: 4.7,
  curveAngle: 10,
  curveDirDeg: 0,
  taper: 'balanced',
  exitAngle: 'level',
  goal: 'all',
  unit: 'in',
};

export function clamp(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function normalizeDeg(deg) {
  const n = Number(deg);
  if (!Number.isFinite(n)) return 0;
  return ((n % 360) + 360) % 360;
}

export function formatDim(inches, unit = 'in', decimals = 1) {
  if (unit === 'cm') {
    return `${(inches * INCH_TO_CM).toFixed(decimals)} cm`;
  }
  return `${inches.toFixed(decimals)}"`;
}

export function formatRange(minIn, maxIn, unit = 'in') {
  if (unit === 'cm') {
    return `${(minIn * INCH_TO_CM).toFixed(1)}–${(maxIn * INCH_TO_CM).toFixed(1)} cm`;
  }
  return `${minIn.toFixed(1)}–${maxIn.toFixed(1)}"`;
}

export function normalizeProfile(raw = {}) {
  const validTapers = new Set(['balanced', 'flared', 'base-heavy', 'tapered']);
  const validExits = new Set(['high', 'level', 'low']);
  const validGoals = new Set(['all', 'clitoral-gspot', 'deep', 'gentle']);

  return {
    lengthIn: clamp(raw.lengthIn ?? DEFAULT_PROFILE.lengthIn, LIMITS.lengthIn.min, LIMITS.lengthIn.max),
    girthIn: clamp(raw.girthIn ?? DEFAULT_PROFILE.girthIn, LIMITS.girthIn.min, LIMITS.girthIn.max),
    curveAngle: Math.round(clamp(raw.curveAngle ?? DEFAULT_PROFILE.curveAngle, LIMITS.curveAngle.min, LIMITS.curveAngle.max)),
    curveDirDeg: Math.round(normalizeDeg(raw.curveDirDeg ?? DEFAULT_PROFILE.curveDirDeg)),
    taper: validTapers.has(raw.taper) ? raw.taper : DEFAULT_PROFILE.taper,
    exitAngle: validExits.has(raw.exitAngle) ? raw.exitAngle : DEFAULT_PROFILE.exitAngle,
    goal: validGoals.has(raw.goal) ? raw.goal : DEFAULT_PROFILE.goal,
    unit: raw.unit === 'cm' ? 'cm' : 'in',
  };
}

/**
 * Derive geometric primitives and qualitative anatomical tiers from raw inputs.
 */
export function computeGeometry(rawProfile) {
  const p = normalizeProfile(rawProfile);
  const diameterIn = p.girthIn / Math.PI;
  const radiusIn = diameterIn / 2;
  const crossSectionSqIn = Math.PI * radiusIn * radiusIn;

  // Curve vector decomposition (normalized to [-1, 1] at 45 degrees)
  const rad = (p.curveDirDeg * Math.PI) / 180;
  const curveStrength = p.curveAngle / 45; // 0..1
  const curveUp = Math.cos(rad) * curveStrength; // +1 = 45° Up, -1 = 45° Down
  const curveRight = Math.sin(rad) * curveStrength; // +1 = 45° Right, -1 = 45° Left

  // Straight-line chord reach of a circular arc of length L and subtended bend theta
  const thetaRad = (p.curveAngle * Math.PI) / 180;
  const chordReachIn = thetaRad > 0.01 ? (2 * p.lengthIn * Math.sin(thetaRad / 2)) / thetaRad : p.lengthIn;
  const tipDeflectionIn = thetaRad > 0.01 ? (p.lengthIn / thetaRad) * (1 - Math.cos(thetaRad)) : 0;

  // Direction classification
  const curveDir = classifyCurveDirection(p.curveAngle, p.curveDirDeg);
  const curveMagnitude =
    p.curveAngle < 7 ? 'straight' : p.curveAngle < 18 ? 'mild' : p.curveAngle < 30 ? 'moderate' : 'pronounced';

  // Length classification (grounded in clinical averages ~5.16–5.5 in)
  let lengthTier = 'classic';
  let lengthLabel = 'Classic Length';
  if (p.lengthIn < 4.7) {
    lengthTier = 'compact';
    lengthLabel = 'Compact Length';
  } else if (p.lengthIn > 7.4) {
    lengthTier = 'extra-long';
    lengthLabel = 'Extra-Long Reach';
  } else if (p.lengthIn > 6.3) {
    lengthTier = 'long';
    lengthLabel = 'Long Reach';
  }

  // Girth classification (clinical average ~4.59–4.8 in circumference)
  let girthTier = 'balanced';
  let girthLabel = 'Balanced Girth';
  if (p.girthIn < 4.3) {
    girthTier = 'slender';
    girthLabel = 'Slender Girth';
  } else if (p.girthIn > 5.8) {
    girthTier = 'very-thick';
    girthLabel = 'Very Thick Girth';
  } else if (p.girthIn > 5.2) {
    girthTier = 'thick';
    girthLabel = 'Thick Girth';
  }

  // Exit angle numerical bias (+1 high/upward, 0 level, -1 low/downward)
  const exitBias = p.exitAngle === 'high' ? 1 : p.exitAngle === 'low' ? -1 : 0;

  // Aspect ratio (length to diameter) — influences perceived fullness vs. reach
  const aspectRatio = p.lengthIn / diameterIn;

  return {
    profile: p,
    diameterIn,
    radiusIn,
    crossSectionSqIn,
    curveStrength,
    curveUp,
    curveRight,
    chordReachIn,
    tipDeflectionIn,
    curveDir,
    curveMagnitude,
    lengthTier,
    lengthLabel,
    girthTier,
    girthLabel,
    exitBias,
    aspectRatio,
  };
}

export function classifyCurveDirection(angle, dirDeg) {
  if (angle < 7) {
    return {
      key: 'straight',
      shortLabel: 'Straight',
      fullLabel: 'Straight Profile',
      isLateral: false,
      lateralSide: null,
      verticalSide: null,
    };
  }
  const d = normalizeDeg(dirDeg);
  if (d >= 337.5 || d < 22.5) {
    return { key: 'up', shortLabel: 'Upward', fullLabel: 'Upward Curve', isLateral: false, lateralSide: null, verticalSide: 'up' };
  }
  if (d >= 22.5 && d < 67.5) {
    return { key: 'up-right', shortLabel: 'Up-Right', fullLabel: 'Upward-Right Curve', isLateral: true, lateralSide: 'right', verticalSide: 'up' };
  }
  if (d >= 67.5 && d < 112.5) {
    return { key: 'right', shortLabel: 'Right', fullLabel: 'Rightward Curve', isLateral: true, lateralSide: 'right', verticalSide: null };
  }
  if (d >= 112.5 && d < 157.5) {
    return { key: 'down-right', shortLabel: 'Down-Right', fullLabel: 'Downward-Right Curve', isLateral: true, lateralSide: 'right', verticalSide: 'down' };
  }
  if (d >= 157.5 && d < 202.5) {
    return { key: 'down', shortLabel: 'Downward', fullLabel: 'Downward Curve', isLateral: false, lateralSide: null, verticalSide: 'down' };
  }
  if (d >= 202.5 && d < 247.5) {
    return { key: 'down-left', shortLabel: 'Down-Left', fullLabel: 'Downward-Left Curve', isLateral: true, lateralSide: 'left', verticalSide: 'down' };
  }
  if (d >= 247.5 && d < 292.5) {
    return { key: 'left', shortLabel: 'Left', fullLabel: 'Leftward Curve', isLateral: true, lateralSide: 'left', verticalSide: null };
  }
  return { key: 'up-left', shortLabel: 'Up-Left', fullLabel: 'Upward-Left Curve', isLateral: true, lateralSide: 'left', verticalSide: 'up' };
}

/**
 * Compute 4 headline biomechanical indices (0..100) that update live on the dashboard strip.
 */
export function computeMetrics(g) {
  const { profile: p, curveUp, curveRight, exitBias } = g;

  // 1. Anterior Wall / G-Spot Natural Reach (how strongly curvature + taper + length can trace the 1.5–3" front wall)
  const curveReachBonus = Math.abs(curveUp) * 26 + Math.abs(curveRight) * 14;
  const lengthAnteriorFit =
    p.lengthIn < 4.0
      ? 68 + (p.lengthIn - 3.0) * 12
      : p.lengthIn <= 6.8
        ? 80 + Math.sin(((p.lengthIn - 4.0) / 2.8) * Math.PI) * 8
        : 80 - (p.lengthIn - 6.8) * 3;
  const taperAnterior = p.taper === 'flared' ? 8 : p.taper === 'tapered' ? 3 : 0;
  const anteriorWall = Math.round(clamp(lengthAnteriorFit * 0.78 + curveReachBonus + taperAnterior, 38, 98));

  // 2. Clitoral-Flush Ease (ease of sustained pubic-bone-to-clitoris grinding at full hilt without cervix conflict)
  const lengthFlush =
    p.lengthIn <= 5.8
      ? 92 - Math.abs(p.lengthIn - 4.8) * 4
      : Math.max(36, 90 - (p.lengthIn - 5.8) * 16);
  const exitFlush = exitBias > 0 ? 7 : exitBias < 0 ? -4 : 2;
  const curveFlush = curveUp > 0.15 ? 5 : curveUp < -0.35 ? -6 : 0;
  const clitoralEase = Math.round(clamp(lengthFlush + exitFlush + curveFlush, 32, 98));

  // 3. Outer-Third Fullness (stretch-receptor activation around pelvic floor & internal clitoral bulbs)
  const baseGirthScore = ((p.girthIn - 3.2) / (6.8 - 3.2)) * 72 + 24;
  const taperFullness = p.taper === 'base-heavy' ? 7 : p.taper === 'flared' ? 5 : p.taper === 'tapered' ? -4 : 0;
  const outerFullness = Math.round(clamp(baseGirthScore + taperFullness, 24, 98));

  // 4. Cervix Safety Margin (comfort buffer against accidental blunt cervical contact during full-depth strokes)
  // Average aroused tented canal ~4.8–6.2 in; unaroused ~3.5–4.0 in.
  const rawMargin =
    p.lengthIn <= 5.5
      ? 96 - (p.lengthIn - 3.0) * 2
      : 91 - (p.lengthIn - 5.5) * 18.5;
  const curveSafety = Math.abs(curveUp) > 0.3 ? 4 : 0; // curved shafts tend to arc into a wall rather than straight into os
  const cervixSafety = Math.round(clamp(rawMargin + curveSafety, 18, 98));

  return {
    anteriorWall,
    clitoralEase,
    outerFullness,
    cervixSafety,
  };
}

/**
 * Curated position catalog with true 3D orientation mechanics and dynamic coaching.
 */
const POSITIONS = [
  {
    id: 'cat',
    name: 'Coital Alignment (CAT)',
    tagline: 'Sustained pubic-bone clitoral grinding',
    category: 'Face-to-Face',
    primaryZones: ['Clitoral Complex', 'G-Spot (Anterior Wall)'],
    // Contact simulator orientation metadata:
    // anteriorCurveSign: +1 means upward curve hits anterior wall, -1 means downward curve hits anterior wall
    sim: {
      orientation: 'face-to-face',
      anteriorCurveSign: 1,
      baseEntryTiltDeg: 14, // slight upward tilt onto anterior wall
      pelvicGapIn: 0.15, // ultra-flush pubic contact
      clitoralFlush: 0.96,
      maxCanalDepthIn: 5.5,
      partnerDepthControl: 0.45,
      thighCompression: 0.72,
      defaultDepthRatio: 0.88,
    },
    score(g) {
      const { profile: p, curveUp, curveRight, exitBias } = g;
      let s = 74;
      // Upward curve directly presses front wall during upward rock
      s += curveUp * 18;
      if (curveUp < -0.25) s -= Math.abs(curveUp) * 16;
      if (Math.abs(curveRight) > 0.35) s -= 6;
      // Shines for compact to classic lengths (flush pubic contact without bottoming out painfully)
      if (p.lengthIn <= 5.8) s += 14;
      else if (p.lengthIn <= 6.5) s += 5;
      else s -= (p.lengthIn - 6.5) * 11;
      // Great for slender & balanced girths (legs relatively close + rocking)
      if (p.girthIn < 4.5) s += 8;
      else if (p.girthIn > 5.8) s -= 4;
      if (p.taper === 'base-heavy' || p.taper === 'tapered') s += 5;
      if (exitBias > 0) s += 7;
      if (exitBias < 0) s -= 6;
      if (p.goal === 'clitoral-gspot') s += 12;
      if (p.goal === 'gentle') s += 5;
      if (p.goal === 'deep') s -= 8;
      return clamp(Math.round(s), 35, 99);
    },
    explain(g) {
      const { profile: p, curveUp, lengthTier, girthTier } = g;
      if (lengthTier === 'compact') {
        return `Your ${formatDim(p.lengthIn, p.unit)} length is a huge advantage here: you can stay fully seated at the hilt so your pubic bone stays locked directly against her clitoris with zero cervix-impact worry.`;
      }
      if (curveUp > 0.2) {
        return `Your ${p.curveAngle}° upward curve naturally sweeps her anterior wall (G-spot) while the high-riding pelvic alignment delivers nonstop clitoral pressure on every upward rock.`;
      }
      if (girthTier === 'slender') {
        return `Sliding slightly higher on her pelvis lets her keep her thighs closer around you, multiplying vaginal wall tension while turning each small rock into direct clitoral stimulation.`;
      }
      return `By riding 2–3 inches higher up her torso than standard missionary and rocking instead of thrusting, you pair direct clitoral friction with steady pressure across the outer third.`;
    },
    adjustments(g) {
      const { profile: p, curveRight, lengthTier, girthTier } = g;
      const tips = [
        'Slide your chest slightly higher than normal missionary so the base of your shaft presses firmly against her clitoral hood.',
        'Replace in-and-out thrusting with slow, rhythmic 1–2" upward-and-downward rocking synced to her breathing.',
      ];
      if (Math.abs(curveRight) > 0.2) {
        const shift = curveRight > 0 ? 'left' : 'right';
        const wall = curveRight > 0 ? 'left' : 'right';
        tips.push(`Angle your torso ~10° to the ${shift} so your ${g.curveDir.shortLabel.toLowerCase()} curve presses diagonally across her front-${wall} ridge.`);
      } else if (lengthTier === 'long' || lengthTier === 'extra-long') {
        tips.push(`Keep roughly ${formatRange(4.0, 5.2, p.unit)} inside during the rocking phase so you maintain pubic contact without bumping her cervix.`);
      } else if (girthTier === 'slender') {
        tips.push('Have her rest her ankles over your calves or squeeze her thighs slightly to boost internal hug.');
      } else {
        tips.push('Use a small flat cushion beneath her lower back only if you need a touch more upward pressure on her front wall.');
      }
      return tips;
    },
  },

  {
    id: 'pillow-missionary',
    name: 'Pillow-Elevated Missionary',
    tagline: 'Tilted pelvis for direct G-spot alignment',
    category: 'Face-to-Face',
    primaryZones: ['G-Spot (Anterior Wall)', 'Outer Third', 'Clitoral Pairing'],
    sim: {
      orientation: 'face-to-face',
      anteriorCurveSign: 1,
      baseEntryTiltDeg: 22,
      pelvicGapIn: 0.35,
      clitoralFlush: 0.72,
      maxCanalDepthIn: 5.8,
      partnerDepthControl: 0.35,
      thighCompression: 0.55,
      defaultDepthRatio: 0.82,
    },
    score(g) {
      const { profile: p, curveUp, exitBias } = g;
      let s = 76;
      // Huge multiplier for upward curve
      s += curveUp * 24;
      if (curveUp < -0.25) s -= Math.abs(curveUp) * 14;
      // Excellent for compact through classic; slightly more cautious for extra-long
      if (p.lengthIn < 5.0) s += 11;
      else if (p.lengthIn <= 6.5) s += 8;
      else if (p.lengthIn > 7.4) s -= 12;
      // Great open-hip adaptability for thick girths
      if (p.girthIn >= 5.2) s += 6;
      if (p.taper === 'flared') s += 6;
      if (exitBias > 0) s += 8;
      if (p.goal === 'clitoral-gspot') s += 10;
      if (p.goal === 'deep') s += 4;
      return clamp(Math.round(s), 35, 99);
    },
    explain(g) {
      const { profile: p, curveUp, lengthTier, girthTier } = g;
      if (curveUp > 0.2) {
        return `A firm pillow under her sacrum tilts her pelvis ~15–20° upward, locking your ${p.curveAngle}° upward curve flush along her anterior wall and G-spot from entry to peak depth.`;
      }
      if (lengthTier === 'compact') {
        return `Elevating her hips opens the pelvic inlet and shortens the distance to her anterior wall, making every millimeter of your ${formatDim(p.lengthIn, p.unit)} length count.`;
      }
      if (girthTier === 'thick' || girthTier === 'very-thick') {
        return `Letting her open her knees wide while elevated relaxes the pelvic floor entrance so your ${formatDim(p.girthIn, p.unit)} girth enters smoothly with rich anterior-wall fullness.`;
      }
      return `Raising her hips redirects the vaginal canal upward so even a neutral shaft traces her front wall rather than gliding down the less sensitive center.`;
    },
    adjustments(g) {
      const { profile: p, curveRight, girthTier, lengthTier, taper } = g;
      const tips = [
        'Tuck a firm folded pillow or wedge under her lower back/sacrum (not her waist) to tilt her pelvis up ~15–20°.',
      ];
      if (girthTier === 'slender') {
        tips.push('Ask her to keep her knees closer together or drape her ankles lightly over your shoulders to tighten vaginal wall contact.');
      } else if (girthTier === 'thick' || girthTier === 'very-thick') {
        tips.push('Have her open her knees wide, apply generous lube at the entrance, and pause 15–20 seconds after entering the outer 2" so she opens comfortably.');
      } else {
        tips.push('Pair penetration with her hand or a small wand on her clitoris—pelvic elevation leaves easy frontal access.');
      }
      if (Math.abs(curveRight) > 0.2) {
        const shift = curveRight > 0 ? 'left' : 'right';
        tips.push(`Shift your hips slightly ${shift} (or lift her ${curveRight > 0 ? 'left' : 'right'} leg slightly higher) to convert your ${g.curveDir.shortLabel.toLowerCase()} curve into diagonal front-wall pressure.`);
      } else if (taper === 'flared') {
        tips.push(`Use slow, deliberate pull-backs across the outer ${formatRange(1.5, 3.0, p.unit)} so your coronal ridge gently hooks her G-spot on the out-stroke.`);
      } else if (lengthTier === 'long' || lengthTier === 'extra-long') {
        tips.push('Keep her knees relaxed rather than pulled tightly to her chest—tightly folded legs shorten the canal and increase cervix-bump risk.');
      } else {
        tips.push('Focus strokes on gentle upward-scooping hip tilts rather than fast flat horizontal thrusting.');
      }
      return tips;
    },
  },

  {
    id: 'modified-doggy',
    name: 'Modified Doggy (Chest-Low)',
    tagline: 'Rear-entry angle tuned for anterior-wall sweep',
    category: 'Rear-Entry',
    primaryZones: ['G-Spot (Anterior Wall)', 'Deep A-Spot', 'Clitoral Hand Access'],
    sim: {
      orientation: 'rear-entry',
      anteriorCurveSign: -1, // downward curve hits anterior wall!
      baseEntryTiltDeg: -8,
      pelvicGapIn: 0.95,
      clitoralFlush: 0.22,
      maxCanalDepthIn: 6.2,
      partnerDepthControl: 0.35,
      thighCompression: 0.45,
      defaultDepthRatio: 0.78,
    },
    score(g) {
      const { profile: p, curveUp, exitBias } = g;
      let s = 70;
      // Downward curve is the absolute superstar here!
      if (curveUp < 0) s += Math.abs(curveUp) * 30;
      else if (curveUp > 0.2) s -= curveUp * 16;
      // Length sweet spot: classic to long (gluteal gap eats ~0.8–1.2")
      if (p.lengthIn < 4.5) s -= (4.5 - p.lengthIn) * 14;
      else if (p.lengthIn >= 5.3 && p.lengthIn <= 7.2) s += 11;
      else if (p.lengthIn > 7.6) s -= (p.lengthIn - 7.6) * 8;
      // Low exit angle shines
      if (exitBias < 0) s += 10;
      if (exitBias > 0) s -= 8;
      if (p.goal === 'deep') s += 14;
      if (p.goal === 'clitoral-gspot' && curveUp < -0.15) s += 10;
      if (p.goal === 'gentle') s -= 10;
      return clamp(Math.round(s), 30, 99);
    },
    explain(g) {
      const { profile: p, curveUp, exitBias, lengthTier } = g;
      if (curveUp < -0.18) {
        return `Your ${p.curveAngle}° downward curve is built for rear-entry: entering from behind aligns your curve directly forward into her anterior wall (G-spot) and deep anterior fornix.`;
      }
      if (exitBias < 0) {
        return `A lower erection exit angle glides smoothly from behind without upward ligament tension, letting you target deep anterior pressure naturally.`;
      }
      if (lengthTier === 'long' || lengthTier === 'extra-long') {
        return `Rear-entry gives your ${formatDim(p.lengthIn, p.unit)} length room to work cleanly—lowering her chest onto pillows angles you along her front wall rather than straight into her cervix.`;
      }
      return `Having her lower her chest onto pillows while keeping a neutral-to-gently-tilted spine directs your tip toward her front wall and leaves her hand completely free for clitoral stimulation.`;
    },
    adjustments(g) {
      const { profile: p, curveUp, curveRight, lengthTier, girthTier } = g;
      const tips = [
        'Have her rest her chest/forearms low on a pillow stack rather than staying high on straight arms—this angles the canal toward her G-spot.',
        'Encourage her to reach one hand underneath (or use a compact bullet/wand) on her clitoris—rear-entry offers very little indirect clitoral contact on its own.',
      ];
      if (lengthTier === 'long' || lengthTier === 'extra-long') {
        tips.push(`Pace your depth at ${formatRange(4.5, 6.0, p.unit)} until she is thoroughly aroused and tented—fast deep strokes here are the #1 cause of cervical discomfort.`);
      } else if (curveUp > 0.2) {
        tips.push('Because your shaft curves upward, kneel slightly lower than her hips or have her tuck her pelvis slightly so you do not over-press her back wall.');
      } else if (Math.abs(curveRight) > 0.2) {
        const shift = curveRight > 0 ? 'left' : 'right';
        tips.push(`Offset your kneeling stance ~2–3" to the ${shift} so your ${g.curveDir.shortLabel.toLowerCase()} curve arcs diagonally along her anterior-lateral wall.`);
      } else if (girthTier === 'slender') {
        tips.push('Ask her to bring her knees slightly closer together to increase pelvic-floor snugness.');
      }
      return tips;
    },
  },

  {
    id: 'prone-bone',
    name: 'Closed-Thigh Prone',
    tagline: 'Flush rear-entry with maximum wall hug & built-in depth control',
    category: 'Rear-Entry',
    primaryZones: ['G-Spot (Anterior Wall)', 'Outer Third', 'Clitoral Mattress Pressure'],
    sim: {
      orientation: 'rear-entry',
      anteriorCurveSign: -1,
      baseEntryTiltDeg: -4,
      pelvicGapIn: 0.45,
      clitoralFlush: 0.56,
      maxCanalDepthIn: 5.7,
      partnerDepthControl: 0.5,
      thighCompression: 0.9,
      defaultDepthRatio: 0.82,
    },
    score(g) {
      const { profile: p, curveUp, exitBias } = g;
      let s = 73;
      // Downward curve loves rear-entry prone!
      if (curveUp < 0) s += Math.abs(curveUp) * 24;
      else if (curveUp > 0.25) s -= curveUp * 12;
      // Fantastic for BOTH slender girth (tightness!) AND extra-long (natural thigh depth buffer!) AND compact (flush reach!)
      if (p.girthIn < 4.5) s += 14;
      else if (p.girthIn > 5.8) s -= 6;
      if (p.lengthIn < 4.8) s += 8;
      if (p.lengthIn > 7.0) s += 10; // natural thigh buffer prevents cervix impact!
      if (exitBias < 0) s += 7;
      if (p.goal === 'clitoral-gspot') s += 4;
      if (p.goal === 'deep') s += 6;
      if (p.goal === 'gentle') s += 4;
      return clamp(Math.round(s), 35, 99);
    },
    explain(g) {
      const { profile: p, curveUp, girthTier, lengthTier } = g;
      if (curveUp < -0.18) {
        return `Your ${p.curveAngle}° downward curve naturally presses down into her anterior wall while her closed thighs hug the shaft and cushion her clitoris against the mattress/pillow.`;
      }
      if (girthTier === 'slender') {
        return `Having her legs extended and pressed together naturally narrows the vaginal entrance and amplifies full-length friction for your ${formatDim(p.girthIn, p.unit)} girth.`;
      }
      if (lengthTier === 'long' || lengthTier === 'extra-long') {
        return `Closed thighs act as a soft, natural spacer at the base—letting you use confident rhythm with your ${formatDim(p.lengthIn, p.unit)} length while shielding her cervix from sudden bottoming out.`;
      }
      return `Lying flat over her with a thin pillow under her pelvis gives tight outer-third hug, subtle clitoral pressure against the cushion, and effortless slow grinding.`;
    },
    adjustments(g) {
      const { profile: p, girthTier, lengthTier } = g;
      const tips = [
        'Place a small, firm pillow under her hips/pubic bone—this both tilts her entrance to meet you cleanly and gives her clitoris a soft surface to grind against.',
      ];
      if (girthTier === 'thick' || girthTier === 'very-thick') {
        tips.push('Ask her to keep her thighs slightly parted (hip-width) instead of squeezed shut so entry stays comfortable and unpinched.');
      } else {
        tips.push('Ask her to keep her legs together or ankles crossed for richer wall tension around the outer 2–3 inches.');
      }
      if (lengthTier === 'long' || lengthTier === 'extra-long') {
        tips.push('Let her thighs act as a natural depth bumper and favor steady hip grinding over high-speed thrusting.');
      } else {
        tips.push(`Support part of your upper body weight on your forearms so she can breathe freely and rock her hips into the pillow.`);
      }
      return tips;
    },
  },

  {
    id: 'cowgirl-forward',
    name: 'Woman-on-Top: Grinding Lean',
    tagline: 'Partner-controlled depth with direct clitoral-to-pubic grinding',
    category: 'Partner-on-Top',
    primaryZones: ['Clitoral Complex', 'Outer Third', 'Custom Depth'],
    sim: {
      orientation: 'face-to-face',
      anteriorCurveSign: 0.4,
      baseEntryTiltDeg: 8,
      pelvicGapIn: 0.2,
      clitoralFlush: 0.94,
      maxCanalDepthIn: 6.4,
      partnerDepthControl: 1.0,
      thighCompression: 0.65,
      defaultDepthRatio: 0.76,
    },
    score(g) {
      const { profile: p, curveAngle } = g;
      let s = 78;
      // #1 safety & pleasure equalizer for long / extra-long AND thick / very-thick!
      if (p.lengthIn > 6.5) s += 14;
      if (p.lengthIn > 7.5) s += 6;
      if (p.girthIn > 5.2) s += 12;
      if (p.girthIn > 5.8) s += 6;
      if (curveAngle > 25) s += 5; // she controls angle to avoid uncomfortable torque
      if (p.taper === 'base-heavy') s += 6;
      if (p.goal === 'clitoral-gspot') s += 10;
      if (p.goal === 'gentle') s += 12;
      return clamp(Math.round(s), 45, 99);
    },
    explain(g) {
      const { profile: p, lengthTier, girthTier } = g;
      if (lengthTier === 'extra-long' || lengthTier === 'long') {
        return `Putting her in complete control of depth is the single best way for her to enjoy your ${formatDim(p.lengthIn, p.unit)} length comfortably—she sets the exact depth while grinding her clitoris straight against your pubic mound.`;
      }
      if (girthTier === 'thick' || girthTier === 'very-thick') {
        return `She controls entry speed and downward pressure millimeter by millimeter, letting her pelvic floor relax smoothly around your ${formatDim(p.girthIn, p.unit)} girth while maximizing clitoral contact.`;
      }
      return `Leaning forward chest-to-chest turns Cowgirl from bouncing into continuous clitoral grinding—letting her steer your shaft directly onto her favorite internal spots at her exact pace.`;
    },
    adjustments(g) {
      const { profile: p, girthTier, lengthTier } = g;
      const tips = [
        'Encourage her to lean forward and rock her hips back-and-forth or in small circles (grinding against your pubic bone) rather than bouncing straight up and down.',
        'Keep your hands on her hips/lower back to steady her rhythm rather than thrusting abruptly upward into her.',
      ];
      if (lengthTier === 'long' || lengthTier === 'extra-long') {
        tips.push(`Remind her she only needs to sink as far as feels good—staying in the top ${formatRange(3.5, 5.2, p.unit)} keeps clitoral pressure high with zero cervix bump.`);
      } else if (girthTier === 'thick' || girthTier === 'very-thick') {
        tips.push('Place pillows behind your shoulders so you are slightly reclined—this eases hip angle and helps her control initial stretching.');
      } else {
        tips.push('She can close her thighs slightly around your hips once seated to turn up the internal snugness.');
      }
      return tips;
    },
  },

  {
    id: 'cowgirl-upright',
    name: 'Woman-on-Top: Arching Back',
    tagline: 'Anterior-wall leverage with full partner pace control',
    category: 'Partner-on-Top',
    primaryZones: ['G-Spot (Anterior Wall)', 'Deep A-Spot', 'Custom Depth'],
    sim: {
      orientation: 'face-to-face',
      anteriorCurveSign: 1,
      baseEntryTiltDeg: 24,
      pelvicGapIn: 0.4,
      clitoralFlush: 0.52,
      maxCanalDepthIn: 6.3,
      partnerDepthControl: 0.95,
      thighCompression: 0.5,
      defaultDepthRatio: 0.8,
    },
    score(g) {
      const { profile: p, curveUp, exitBias } = g;
      let s = 68;
      // Huge win for upward curves & flared heads!
      s += curveUp * 26;
      if (curveUp < -0.25) s -= Math.abs(curveUp) * 18;
      if (p.taper === 'flared') s += 9;
      if (p.lengthIn >= 5.3 && p.lengthIn <= 7.8) s += 8;
      if (p.girthIn > 5.3) s += 6;
      if (exitBias > 0) s += 7;
      if (p.goal === 'deep') s += 10;
      if (p.goal === 'clitoral-gspot' && curveUp > 0.15) s += 8;
      return clamp(Math.round(s), 32, 99);
    },
    explain(g) {
      const { profile: p, curveUp, taper } = g;
      if (curveUp > 0.2) {
        return `When she sits tall or leans slightly back with hands on your thighs, her anterior wall tilts directly into your ${p.curveAngle}° upward curve—turning every hip roll into targeted G-spot pressure.`;
      }
      if (taper === 'flared') {
        return `Sitting upright lets her slide smoothly along your shaft so your prominent coronal ridge gently catches and stimulates her G-spot ridge on each upward glide.`;
      }
      return `An upright or slight-back-lean angle shifts pressure onto the front wall while keeping her fully in charge of depth and leaving both hands free for clitoral stimulation.`;
    },
    adjustments(g) {
      const { profile: p, curveAngle, lengthTier } = g;
      const tips = [
        'Use a thumb or invite her to stimulate her clitoris directly while leaning slightly back—upright cowgirl prioritizes internal front-wall pressure over pubic-bone grinding.',
        'Guide her into smooth forward-backward pelvic tilts rather than high vertical bounces to prevent slipping out.',
      ];
      if (curveAngle > 22) {
        tips.push('Keep her movement smooth and controlled—avoid sudden full vertical drops that can bend a strongly curved shaft awkwardly.');
      } else if (lengthTier === 'long' || lengthTier === 'extra-long') {
        tips.push('Prop your back slightly with pillows so you can support her hips and keep strokes smoothly within her comfortable depth.');
      }
      return tips;
    },
  },

  {
    id: 'side-entry-scissor',
    name: 'Side-Entry Scissor (Curve-Matched)',
    tagline: 'Rotates lateral curvature straight onto her G-spot',
    category: 'Side-Entry',
    primaryZones: ['G-Spot (Anterior Wall)', 'Clitoral Hand Access', 'Gentle Depth'],
    sim: {
      orientation: 'side-matched',
      anteriorCurveSign: 0.85, // lateral curve converts into anterior wall pressure!
      baseEntryTiltDeg: 18,
      pelvicGapIn: 0.55,
      clitoralFlush: 0.48,
      maxCanalDepthIn: 6.0,
      partnerDepthControl: 0.65,
      thighCompression: 0.6,
      defaultDepthRatio: 0.78,
    },
    score(g) {
      const { profile: p, curveRight, curveUp } = g;
      let s = 66;
      // MASSIVE biomechanical win for Left or Right lateral curves!
      const lateralMag = Math.abs(curveRight);
      if (lateralMag > 0.12) {
        s += 14 + lateralMag * 26;
      } else if (Math.abs(curveUp) < 0.15) {
        s += 4;
      }
      if (p.lengthIn >= 5.2 && p.lengthIn <= 8.0) s += 7;
      if (p.lengthIn > 7.2) s += 6; // natural depth moderation
      if (p.goal === 'gentle') s += 10;
      if (p.goal === 'clitoral-gspot' && lateralMag > 0.15) s += 10;
      return clamp(Math.round(s), 38, 99);
    },
    explain(g) {
      const { profile: p, curveRight, curveDir } = g;
      if (Math.abs(curveRight) > 0.15) {
        const lieSide = curveRight < 0 ? 'right' : 'left';
        return `Pure 3D geometry advantage: lying on your ${lieSide} side rotates your ${p.curveAngle}° ${curveDir.shortLabel.toLowerCase()} curve directly UPWARD—pointing your natural bend straight into her anterior wall (G-spot)!`;
      }
      return `Entering at a relaxed ~60–90° side-angle keeps pressure gentle on the cervix, allows easy eye contact, and leaves wide-open hand access to her clitoris.`;
    },
    adjustments(g) {
      const { curveRight, curveDir, girthTier } = g;
      const tips = [];
      if (Math.abs(curveRight) > 0.15) {
        const lieSide = curveRight < 0 ? 'right' : 'left';
        const topLeg = curveRight < 0 ? 'left' : 'right';
        tips.push(`Lie on your ${lieSide} side while she lies on her back with her ${topLeg} leg draped gently over your hip—this points your ${curveDir.shortLabel.toLowerCase()} curve straight up onto her front wall.`);
      } else {
        tips.push('Have her lie on her back and drape one thigh casually over your waist while you lie on your side at roughly a 60–75° angle.');
      }
      tips.push('Use your free upper hand directly on her clitoris—side-entry gives the cleanest, least awkward hand angle of any position.');
      if (girthTier === 'slender') {
        tips.push('Ask her to keep her bottom leg straight and press her top thigh gently down onto your hip to heighten snugness.');
      } else {
        tips.push('Keep strokes unhurried and shallow-to-mid depth, letting the side angle gently sweep the sensitive outer third.');
      }
      return tips;
    },
  },

  {
    id: 'spooning',
    name: 'Side-Lying / Spooning',
    tagline: 'Relaxed, depth-safe intimacy with effortless clitoral access',
    category: 'Side-Lying',
    primaryZones: ['Outer Third', 'Clitoral Hand Access', 'Gentle Depth'],
    sim: {
      orientation: 'rear-entry',
      anteriorCurveSign: -0.75,
      baseEntryTiltDeg: -6,
      pelvicGapIn: 0.9,
      clitoralFlush: 0.25,
      maxCanalDepthIn: 6.1,
      partnerDepthControl: 0.72,
      thighCompression: 0.75,
      defaultDepthRatio: 0.72,
    },
    score(g) {
      const { profile: p, curveUp, curveRight, exitBias } = g;
      let s = 68;
      // Superstar for long / extra-long (built-in depth safety!) and gentle focus
      if (p.lengthIn > 6.5) s += 16;
      if (p.lengthIn > 7.5) s += 6;
      if (p.lengthIn < 4.6) s -= (4.6 - p.lengthIn) * 14; // gluteal distance makes very short harder
      if (curveUp < -0.15) s += Math.abs(curveUp) * 14;
      if (Math.abs(curveRight) > 0.2) s += 8;
      if (exitBias < 0) s += 8;
      if (p.girthIn < 4.5) s += 5; // closed-thigh variation
      if (p.goal === 'gentle') s += 16;
      if (p.goal === 'deep') s -= 6;
      return clamp(Math.round(s), 32, 99);
    },
    explain(g) {
      const { profile: p, lengthTier, curveRight } = g;
      if (lengthTier === 'long' || lengthTier === 'extra-long') {
        return `Spooning naturally limits over-penetration so your ${formatDim(p.lengthIn, p.unit)} length feels deeply enveloping without risking painful cervix contact, while your top arm reaches straight to her clitoris.`;
      }
      if (Math.abs(curveRight) > 0.2) {
        return `Choosing the optimal side lets your ${g.curveDir.shortLabel.toLowerCase()} curve nestle naturally into her inner wall at an unhurried, high-comfort pace.`;
      }
      return `Low-effort, deeply intimate, and unbeatable for pairing gentle outer-third strokes with steady manual clitoral stimulation.`;
    },
    adjustments(g) {
      const { profile: p, curveRight, girthTier } = g;
      const tips = [
        'Use your free top hand (or hers) for continuous clitoral stimulation—combined with slow shallow-to-mid strokes, spooning becomes a top orgasm position.',
      ];
      if (Math.abs(curveRight) > 0.2) {
        const preferredSide = curveRight > 0 ? 'left' : 'right';
        tips.push(`Try lying on both of your ${preferredSide} sides first so your ${g.curveDir.shortLabel.toLowerCase()} curve arcs upward toward her upper hip rather than down into the mattress.`);
      } else {
        tips.push('Have her lift her top leg slightly (or rest a pillow between her knees) for smooth entry, then lower it once inside for extra snugness.');
      }
      if (girthTier === 'slender') {
        tips.push('Once inside, have her close her thighs together and draw her knees slightly up toward her chest to create rich internal grip.');
      } else {
        tips.push(`Keep strokes centered in the sensitive outer ${formatRange(2.0, 4.0, p.unit)} with slow pelvic-rolling motions.`);
      }
      return tips;
    },
  },

  {
    id: 'lotus',
    name: 'Lotus (Seated Embrace)',
    tagline: 'Deep pelvic-flush grinding with zero harsh impact',
    category: 'Face-to-Face',
    primaryZones: ['Clitoral Complex', 'G-Spot (Anterior Wall)', 'Outer Third'],
    sim: {
      orientation: 'face-to-face',
      anteriorCurveSign: 0.9,
      baseEntryTiltDeg: 18,
      pelvicGapIn: 0.15,
      clitoralFlush: 0.92,
      maxCanalDepthIn: 5.7,
      partnerDepthControl: 0.85,
      thighCompression: 0.72,
      defaultDepthRatio: 0.86,
    },
    score(g) {
      const { profile: p, curveUp, exitBias } = g;
      let s = 71;
      s += curveUp * 16;
      if (curveUp < -0.25) s -= Math.abs(curveUp) * 14;
      if (p.lengthIn <= 5.8) s += 13;
      else if (p.lengthIn > 7.2) s -= 9;
      if (p.girthIn >= 5.2) s += 8; // slow rocking = zero chafing for thick girths!
      if (p.taper === 'base-heavy') s += 7;
      if (exitBias > 0) s += 7;
      if (p.goal === 'clitoral-gspot') s += 9;
      if (p.goal === 'gentle') s += 11;
      return clamp(Math.round(s), 35, 99);
    },
    explain(g) {
      const { profile: p, lengthTier, girthTier } = g;
      if (lengthTier === 'compact') {
        return `Seated pelvis-to-pelvis eliminates every millimeter of spacing gap, letting your ${formatDim(p.lengthIn, p.unit)} length seat flush while pressing her clitoris directly against your pubic mound.`;
      }
      if (girthTier === 'thick' || girthTier === 'very-thick') {
        return `Slow, full-seated figure-8 rocking turns your ${formatDim(p.girthIn, p.unit)} girth into rich, continuous stretch across her internal clitoral bulbs without repetitive entry friction.`;
      }
      return `Wrapping her legs around your waist keeps your pelvises locked flush, converting small shared rocking motions into simultaneous clitoral and anterior-wall stimulation.`;
    },
    adjustments(g) {
      const { profile: p, lengthTier } = g;
      const tips = [
        'Sit against a headboard or firm pillow stack for lower-back support so you can tilt your pelvis smoothly.',
        'Use slow figure-8 and circular hip rocking rather than trying to lift her up and down.',
      ];
      if (lengthTier === 'long' || lengthTier === 'extra-long') {
        tips.push(`Have her lean slightly back into your arms if she wants to moderate depth past ${formatDim(5.5, p.unit)}.`);
      } else {
        tips.push('Have her tilt her pelvis forward against your lower abdomen to maximize direct clitoral pressure.');
      }
      return tips;
    },
  },

  {
    id: 'reverse-cowgirl',
    name: 'Reverse Cowgirl (Forward-Tilt)',
    tagline: 'Partner-controlled depth tuned for downward curves',
    category: 'Partner-on-Top',
    primaryZones: ['G-Spot (Anterior Wall)', 'Deep A-Spot', 'Custom Depth'],
    sim: {
      orientation: 'rear-entry',
      anteriorCurveSign: -1, // ventral faces her belly/anterior wall!
      baseEntryTiltDeg: -14,
      pelvicGapIn: 0.35,
      clitoralFlush: 0.32,
      maxCanalDepthIn: 6.2,
      partnerDepthControl: 0.92,
      thighCompression: 0.55,
      defaultDepthRatio: 0.78,
    },
    score(g) {
      const { profile: p, curveUp, exitBias } = g;
      let s = 62;
      // Downward curve + low exit angle HUGE bonus!
      if (curveUp < 0) s += Math.abs(curveUp) * 32;
      else if (curveUp > 0.15) s -= curveUp * 26; // CAUTION: upward curve resists bending backward toward knees!
      if (exitBias < 0) s += 12;
      if (exitBias > 0) s -= 16; // Steep upward exit angle should be very careful in reverse cowgirl!
      if (p.lengthIn >= 5.2 && p.lengthIn <= 7.8) s += 8;
      if (p.goal === 'deep') s += 9;
      if (p.goal === 'clitoral-gspot' && curveUp < -0.15) s += 8;
      return clamp(Math.round(s), 22, 99);
    },
    explain(g) {
      const { profile: p, curveUp, exitBias } = g;
      if (curveUp < -0.18) {
        return `Facing your knees flips the alignment so your ${p.curveAngle}° downward curve arcs directly forward into her anterior wall (G-spot)—while she keeps full control over depth and speed.`;
      }
      if (exitBias < 0) {
        return `Your lower erection exit angle aligns naturally toward your knees without ligament strain, giving her smooth, targeted anterior-wall pressure.`;
      }
      return `Facing away gives her effortless control over depth and wide-open space to stimulate her own clitoris with her hand or a compact toy.`;
    },
    adjustments(g) {
      const { curveUp, exitBias } = g;
      const tips = [
        'Have her lean slightly forward with hands braced on your thighs or knees rather than leaning straight back—this protects your shaft angle and directs pressure onto her front wall.',
        'Encourage direct clitoral stimulation with her hand or a small vibrator since there is minimal pubic-bone contact facing away.',
      ];
      if (curveUp > 0.15 || exitBias > 0) {
        tips.push('Caution with your upward angle: keep movements smooth and avoid leaning backward toward your chest, which can painfully torque the base.');
      } else {
        tips.push('Use slow hip-gliding motions forward and back along your thighs rather than high-impact vertical bouncing.');
      }
      return tips;
    },
  },

  {
    id: 'edge-of-bed',
    name: 'Edge-of-Bed Supported',
    tagline: 'Standing hip leverage with precision angle & depth control',
    category: 'Face-to-Face',
    primaryZones: ['G-Spot (Anterior Wall)', 'Deep A-Spot', 'Clitoral Pairing'],
    sim: {
      orientation: 'face-to-face',
      anteriorCurveSign: 0.9,
      baseEntryTiltDeg: 18,
      pelvicGapIn: 0.3,
      clitoralFlush: 0.58,
      maxCanalDepthIn: 6.0,
      partnerDepthControl: 0.4,
      thighCompression: 0.55,
      defaultDepthRatio: 0.8,
    },
    score(g) {
      const { profile: p, curveUp, exitBias } = g;
      let s = 71;
      s += curveUp * 18;
      if (curveUp < -0.25) s -= Math.abs(curveUp) * 10;
      // Great for compact (full ergonomic access, zero bed sag) and average-to-long
      if (p.lengthIn < 4.8) s += 9;
      else if (p.lengthIn <= 6.8) s += 8;
      else if (p.lengthIn > 7.6) s -= 8;
      if (exitBias > 0) s += 6;
      if (p.goal === 'deep') s += 10;
      if (p.goal === 'clitoral-gspot') s += 5;
      return clamp(Math.round(s), 35, 99);
    },
    explain(g) {
      const { profile: p, curveUp, lengthTier } = g;
      if (lengthTier === 'compact') {
        return `Standing at the bed edge removes mattress sink and lets you dial in exact hip height and pelvic tilt—maximizing usable reach and steady anterior-wall leverage for your ${formatDim(p.lengthIn, p.unit)} length.`;
      }
      if (curveUp > 0.2) {
        return `Standing gives you effortless micro-control over entry height so your ${p.curveAngle}° upward curve tracks cleanly along her front wall with minimal fatigue.`;
      }
      return `With her hips right on the mattress edge and your feet planted firmly, you can fine-tune entry angle, rhythm, and depth with pinpoint precision while keeping a hand free for her clitoris.`;
    },
    adjustments(g) {
      const { profile: p, curveRight, girthTier, lengthTier } = g;
      const tips = [
        'Have her scoot all the way to the edge of the bed with a folded pillow beneath her hips if the mattress is slightly low for your height.',
        'Keep one thumb or her hand engaged on her clitoris—standing posture gives a clear view and natural reach.',
      ];
      if (Math.abs(curveRight) > 0.2) {
        const step = curveRight > 0 ? 'left' : 'right';
        tips.push(`Take half a step to the ${step} so your ${g.curveDir.shortLabel.toLowerCase()} curve aligns diagonally across her anterior wall.`);
      } else if (girthTier === 'slender') {
        tips.push('Have her rest her feet on your chest or keep her knees lightly together to dial up internal friction.');
      } else if (lengthTier === 'long' || lengthTier === 'extra-long') {
        tips.push(`Because standing gives strong leverage, use controlled, deliberate strokes within ${formatRange(4.0, 5.8, p.unit)} rather than forceful full-weight thrusts.`);
      }
      return tips;
    },
  },
];

/**
 * Compute real-time zone engagement for a specific position and stroke depth (0..1)
 * Used by the interactive Contact Map visualizer.
 */
export function evaluateContactAtDepth(geometry, positionId, depthRatio = 0.8) {
  const g = geometry;
  const p = g.profile;
  const pos = POSITIONS.find((item) => item.id === positionId) || POSITIONS[0];
  const dRatio = clamp(depthRatio, 0.1, 1.0);

  // Effective inserted depth after pelvic/gluteal spacing
  const insertedIn = Math.max(0.5, p.lengthIn * dRatio - pos.sim.pelvicGapIn * 0.55);
  const arousedCanalIn = 5.7; // typical aroused tented depth (~5.5–6.0 in)

  // Effective anterior-wall alignment factor (-1 = away from anterior wall, +1 = locked onto anterior wall)
  let curveOntoAnterior = 0;
  if (pos.sim.orientation === 'side-matched') {
    // Side-entry converts lateral curve into upward/anterior curve!
    curveOntoAnterior = Math.abs(g.curveRight) * 1.05 + g.curveUp * 0.25;
  } else {
    curveOntoAnterior = g.curveUp * pos.sim.anteriorCurveSign;
  }
  const tiltFactor = clamp(pos.sim.baseEntryTiltDeg / 28, -0.6, 1.0);
  const exitFactor = g.exitBias * (pos.sim.anteriorCurveSign >= 0 ? 0.22 : -0.22);
  const anteriorVector = clamp(0.45 + curveOntoAnterior * 0.55 + tiltFactor * 0.35 + exitFactor, 0.05, 1.0);

  // 1. Clitoral Complex (pubic-bone flush + internal crura/bulbs via outer third stretch)
  const flushProximity = dRatio > 0.72 ? (dRatio - 0.72) / 0.28 : 0;
  const girthBulbBoost = clamp((p.girthIn - 3.2) / 3.6, 0, 1) * 0.35;
  const clitoral = clamp(
    Math.round((pos.sim.clitoralFlush * (0.45 + 0.55 * flushProximity) + girthBulbBoost * 0.45) * 100),
    10,
    99
  );

  // 2. G-Spot / Anterior Wall (CUV complex sits 1.4"–3.1" inside front wall)
  const gSpotDepthOverlap =
    insertedIn < 1.2
      ? insertedIn / 1.2
      : insertedIn <= 3.8
        ? 1.0
        : Math.max(0.55, 1.0 - (insertedIn - 3.8) * 0.07);
  const taperHook = p.taper === 'flared' ? 0.08 : 0;
  const gSpot = clamp(Math.round((anteriorVector * gSpotDepthOverlap + taperHook) * 100), 12, 99);

  // 3. Outer-Third / Pelvic Floor Fullness (highest nerve density in outer 1–2.5")
  const girthStretch = clamp((p.girthIn - 3.0) / 3.6, 0.18, 1.0);
  const baseBonus = p.taper === 'base-heavy' && dRatio > 0.7 ? 0.1 : 0;
  const outerThird = clamp(
    Math.round((girthStretch * 0.65 + pos.sim.thighCompression * 0.3 + baseBonus) * (insertedIn > 1.0 ? 1 : 0.65) * 100),
    18,
    99
  );

  // 4. Deep Anterior Fornix / A-Spot (4.0"–5.6" deep on front wall when aroused)
  const deepOverlap = insertedIn < 3.4 ? 0 : clamp((insertedIn - 3.4) / 1.8, 0, 1);
  const aSpot = clamp(Math.round(deepOverlap * (0.45 + anteriorVector * 0.55) * 100), 0, 98);

  // 5. Cervix Pressure Risk (triggers when inserted depth approaches/exceeds ~5.6–6.0" canal)
  const excessIn = Math.max(0, insertedIn - (arousedCanalIn - 0.4));
  const cervixRisk = clamp(Math.round((excessIn / 2.2) * (1 - pos.sim.partnerDepthControl * 0.3) * 100), 0, 100);

  return {
    insertedIn,
    arousedCanalIn,
    anteriorVector,
    zones: {
      clitoral,
      gSpot,
      outerThird,
      aSpot,
      cervixRisk,
    },
  };
}

/**
 * Build the complete tailored recommendation report for any user profile.
 */
export function buildRecommendations(rawProfile) {
  const g = computeGeometry(rawProfile);
  const p = g.profile;
  const metrics = computeMetrics(g);

  // Rank all 10 positions dynamically
  const rankedPositions = POSITIONS.map((pos) => {
    const matchScore = pos.score(g);
    const contact = evaluateContactAtDepth(g, pos.id, pos.sim.defaultDepthRatio);
    return {
      id: pos.id,
      name: pos.name,
      tagline: pos.tagline,
      category: pos.category,
      primaryZones: pos.primaryZones,
      matchScore,
      whyItFits: pos.explain(g),
      adjustments: pos.adjustments(g),
      sim: pos.sim,
      defaultContact: contact,
    };
  }).sort((a, b) => b.matchScore - a.matchScore);

  const summary = buildGeometrySummary(g);
  const playbook = buildTechniquePlaybook(g);

  return {
    geometry: g,
    metrics,
    summary,
    positions: rankedPositions,
    playbook,
  };
}

function buildGeometrySummary(g) {
  const { profile: p, curveDir, curveUp, curveRight, lengthTier, girthTier, exitBias } = g;

  const badgeParts = [
    p.curveAngle < 7 ? 'Straight' : `${p.curveAngle}° ${curveDir.shortLabel}`,
    g.lengthLabel,
    g.girthLabel,
  ];

  // Primary anatomical superpower
  let superpower = '';
  if (curveUp > 0.2) {
    superpower = `Your ${p.curveAngle}° upward curve is a natural G-spot tracker in face-to-face positions—tilting her pelvis up slightly lets your dorsal ridge sweep her anterior wall effortlessly.`;
  } else if (curveUp < -0.2) {
    superpower = `Your ${p.curveAngle}° downward curve is a rear-entry specialist: entering from behind (Modified Doggy, Prone, Reverse Cowgirl) hooks your tip straight onto her anterior wall (G-spot).`;
  } else if (Math.abs(curveRight) > 0.2) {
    const lieSide = curveRight < 0 ? 'right' : 'left';
    superpower = `Your ${p.curveAngle}° ${curveDir.shortLabel.toLowerCase()} curve gives unique asymmetric sweep—lying on your ${lieSide} side (Side-Entry Scissor) or shifting hips slightly rotates that curve straight onto her G-spot.`;
  } else if (lengthTier === 'compact') {
    superpower = `Your ${formatDim(p.lengthIn, p.unit)} length lets you stay seated fully flush—pairing sustained pubic-bone-to-clitoris grinding with zero risk of painful cervical bumping.`;
  } else if (girthTier === 'thick' || girthTier === 'very-thick') {
    superpower = `Your ${formatDim(p.girthIn, p.unit)} girth strongly engages the stretch receptors and internal clitoral bulbs in her sensitive outer 2–3 inches—slow, shallow, well-lubricated glides deliver huge sensation.`;
  } else if (lengthTier === 'long' || lengthTier === 'extra-long') {
    superpower = `Your ${formatDim(p.lengthIn, p.unit)} reach opens up spacing-heavy angles (Spooning, Rear-Entry, Side-Entry) and reaches the deep anterior fornix (A-spot) once she is fully aroused and tented.`;
  } else {
    superpower = `Your balanced ${formatDim(p.lengthIn, p.unit)} × ${formatDim(p.girthIn, p.unit)} geometry is a versatile universal fit—able to pair outer-third G-spot pressure with clitoral-flush rocking without comfort trade-offs.`;
  }

  // Primary watch-out / calibration focus
  let focusNote = '';
  if (lengthTier === 'extra-long' || (lengthTier === 'long' && p.lengthIn >= 6.8)) {
    focusNote = `Key calibration: depth control matters. Give her 15–20+ minutes of arousal so vaginal tenting lengthens the canal, start in partner-controlled or depth-buffered positions, and avoid hard full-depth thrusts early.`;
  } else if (girthTier === 'very-thick' || girthTier === 'thick') {
    focusNote = `Key calibration: patience & glide unlock pleasure. Prioritize thorough foreplay, generous lubricant, and a slow 20-second pause at the entrance before increasing depth or tempo.`;
  } else if (girthTier === 'slender') {
    focusNote = `Key calibration: build wall contact with closed-thigh positions (Prone, CAT, Spooning) and wall-hugging upward pressure rather than fast centered strokes—plus use your extra room for direct clitoral pairing.`;
  } else if (p.curveAngle >= 25) {
    focusNote = `Key calibration: with a pronounced ${p.curveAngle}° bend, align your entry path with the arc rather than forcing straight rapid thrusting—smooth sweeping/rocking motions feel dramatically better for both of you.`;
  } else if (exitBias > 0) {
    focusNote = `Key calibration: your steep upward exit naturally boosts face-to-face G-spot contact, but go gently in deep rear-entry or reverse cowgirl so you never strain the base downward.`;
  } else if (exitBias < 0) {
    focusNote = `Key calibration: your downward exit excels from behind; in face-to-face positions, always add a pillow under her hips so your entry path lifts cleanly onto her front wall.`;
  } else {
    focusNote = `Key calibration: ~75%+ of women need clitoral stimulation to orgasm—pair your internal angle with continuous pubic-bone grinding (CAT/Cowgirl) or free-hand clitoral contact.`;
  }

  return {
    badge: badgeParts.join(' · '),
    superpower,
    focusNote,
  };
}

function buildTechniquePlaybook(g) {
  const { profile: p, lengthTier, girthTier, taper, curveUp, curveRight, exitBias } = g;

  // Recommended optimal stroke depth zone
  const shallowMin = Math.min(1.5, p.lengthIn * 0.35);
  const shallowMax = Math.min(3.2, p.lengthIn * 0.72);
  const fullSafeMax = Math.min(p.lengthIn, lengthTier === 'extra-long' ? 5.8 : lengthTier === 'long' ? 6.0 : p.lengthIn);

  // 1. Stroke & Motion Mechanics
  const strokeItems = [];
  if (lengthTier === 'compact') {
    strokeItems.push({
      label: 'Full-Hilt Rocking',
      text: `Stay deeply seated at ${formatRange(p.lengthIn * 0.75, p.lengthIn, p.unit)} and shift from long pull-outs to steady pelvic-grinding strokes—keeping continuous pressure on her clitoris and the nerve-dense outer 3".`,
    });
  } else if (lengthTier === 'long' || lengthTier === 'extra-long') {
    strokeItems.push({
      label: 'Shallowing First, Deep Later',
      text: `Spend the first several minutes teasing her sensitive outer ${formatRange(shallowMin, shallowMax, p.unit)}. Once she is fully aroused and signals for more, ease smoothly toward ${formatDim(fullSafeMax, p.unit)} without abrupt ramming.`,
    });
  } else {
    strokeItems.push({
      label: 'Mix Shallowing & Seated Rocking',
      text: `Alternate 2–3 slow teasing strokes across the sensitive outer ${formatRange(shallowMin, shallowMax, p.unit)} with full-depth seated rocking (${formatDim(fullSafeMax, p.unit)}) where your pelvis stays pressed against her clitoris.`,
    });
  }

  if (taper === 'flared') {
    strokeItems.push({
      label: 'Use Your Coronal Ridge',
      text: 'With a prominent flared head, slow intentional pull-backs across the 1.5–3" zone let the ridge lightly hook her G-spot tissue on the out-stroke—many partners feel this even more than the in-stroke.',
    });
  } else if (taper === 'base-heavy') {
    strokeItems.push({
      label: 'Gradual Stretch Build',
      text: 'Your wider base makes initial entry smooth and turns full-seated rocking into deep pelvic-floor stretch—pause fully seated and roll your hips in small circles.',
    });
  } else if (taper === 'tapered') {
    strokeItems.push({
      label: 'Wall-Hugging Sweeps',
      text: 'Because your tip is nimble and tapered, tilt gently into the anterior wall on each stroke instead of piston-thrusting down the center, and lean on closed-thigh positions to maximize base fullness.',
    });
  } else {
    strokeItems.push({
      label: 'Consistent Rhythm Over Speed',
      text: 'Once her breathing quickens or her hips lock into a rhythm, hold that exact angle, depth, and cadence steady—changing speed abruptly right near climax often resets arousal.',
    });
  }

  if (Math.abs(curveUp) > 0.2 || Math.abs(curveRight) > 0.2) {
    strokeItems.push({
      label: 'Follow Your Arc',
      text: `Guide your hips along a subtle scooping path that matches your ${p.curveAngle}° ${g.curveDir.shortLabel.toLowerCase()} curve rather than hammering strictly straight in and out.`,
    });
  }

  // 2. Clitoral Pairing & Warm-Up
  const pairingItems = [
    {
      label: 'Arousal & Vaginal Tenting',
      text:
        lengthTier === 'long' || lengthTier === 'extra-long' || girthTier === 'thick' || girthTier === 'very-thick'
          ? 'Invest 15–20+ minutes in oral, hands, and teasing before penetration. Full arousal elevates the cervix (tenting) by 1.5–2" and swells the internal clitoral bulbs so your size feels deeply pleasurable instead of sharp.'
          : '10–15 minutes of unhurried clitoral and whole-body warm-up swells the internal clitoral crura wrapping her outer canal, dramatically multiplying how much she feels from every internal stroke.',
    },
    {
      label: 'Dual Stimulation (Pairing)',
      text:
        girthTier === 'slender'
          ? 'Your slender girth leaves comfortable room for pairing—add a thumb, her fingers, or a compact bullet vibrator against her clitoris during penetration for blended orgasms.'
          : 'Internal stimulation alone rarely covers the external clitoral glans—combine penetration with pubic-bone grinding (CAT / Cowgirl Forward) or keep a hand/toy rhythmically on her clitoris.',
    },
    {
      label: 'Lubrication Strategy',
      text:
        girthTier === 'very-thick' || girthTier === 'thick'
          ? 'Use generous water-based or silicone lubricant from the very start and reapply early—high girth increases surface area and friction, and silky glide keeps stretch feeling plush instead of raw.'
          : 'Keep a good water- or silicone-based lube within reach. Even with natural wetness, adding a drop around the entrance and clitoral hood makes pelvic grinding effortlessly smooth.',
    },
  ];

  // 3. Comfort & Ergonomic Watch-Outs
  const comfortItems = [];
  if (lengthTier === 'extra-long') {
    comfortItems.push({
      label: 'Cervix Protection',
      text: `At ${formatDim(p.lengthIn, p.unit)}, accidental cervical impact is a real pleasure-killer. Wrap your hand softly around your base as a cushion, try a soft silicone depth buffer (like Ohnut), or let her lead depth on top.`,
    });
  } else if (lengthTier === 'long') {
    comfortItems.push({
      label: 'Watch Deep Angles Early',
      text: `At ${formatDim(p.lengthIn, p.unit)}, save ultra-deep angles (legs-on-shoulders or upright doggy) until late in the session when arousal is peak—sharp deep twinges usually mean the cervix was tapped.`,
    });
  } else {
    comfortItems.push({
      label: 'Maximize Flush Contact',
      text: 'Avoid high-gap positions where thick gluteal cushioning steals usable reach—firm pillows under her sacrum or flat prone/CAT setups put every millimeter right where her nerve endings live.',
    });
  }

  if (girthTier === 'very-thick' || girthTier === 'thick') {
    comfortItems.push({
      label: '20-Second Acclimation Pause',
      text: 'After gliding past the entrance, hold still for 15–20 seconds with gentle kissing/clitoral touch so her pelvic floor muscles consciously soften and open around you.',
    });
  } else if (girthTier === 'slender') {
    comfortItems.push({
      label: 'Turn Up Snugness Intentionally',
      text: 'Having her bring her knees/thighs closer together (Prone, Spooning, CAT) narrows the introitus naturally and creates much richer friction than wide-legged spread angles.',
    });
  }

  if (p.curveAngle >= 24) {
    comfortItems.push({
      label: 'Zero-Torque Transitions',
      text: `With a ${p.curveAngle}° curve, guide entry manually with your hand and avoid forceful bouncing in Cowgirl/Reverse Cowgirl—steady gliding protects both your comfort and her alignment.`,
    });
  } else if (exitBias > 0) {
    comfortItems.push({
      label: 'Respect Your Upward Exit',
      text: 'Never push a steep upward erection sharply downward in rear-entry or reverse cowgirl—match her hip height to your natural exit line instead.',
    });
  } else if (exitBias < 0) {
    comfortItems.push({
      label: 'Support Your Lower Exit',
      text: 'In face-to-face angles, elevate her pelvis with a firm cushion so you enter cleanly without awkwardly crouching or bending upward at the base.',
    });
  }

  if (comfortItems.length < 3) {
    comfortItems.push({
      label: 'Pelvic Floor Relaxation',
      text: 'Slow, rhythmic breathing together during the first 60 seconds lets her pelvic floor consciously soften—making every subsequent angle and stroke feel deeper and smoother.',
    });
  }

  if (comfortItems.length < 3) {
    comfortItems.push({
      label: 'Active Micro-Check-Ins',
      text: 'Simple real-time cues ("higher or lower?", "slower or deeper?", "right there?") turn good geometry into unforgettable sex—every partner’s internal map is slightly different.',
    });
  }

  return {
    stroke: strokeItems,
    pairing: pairingItems,
    comfort: comfortItems.slice(0, 3),
  };
}

/**
 * Serialize/deserialize profile into a compact URL hash string for local bookmarking.
 */
export function encodeProfileHash(rawProfile) {
  const p = normalizeProfile(rawProfile);
  const params = new URLSearchParams({
    l: p.lengthIn.toFixed(1),
    g: p.girthIn.toFixed(1),
    ca: String(p.curveAngle),
    cd: String(p.curveDirDeg),
    t: p.taper,
    e: p.exitAngle,
    f: p.goal,
    u: p.unit,
  });
  return `#${params.toString()}`;
}

export function decodeProfileHash(hashStr) {
  if (!hashStr || hashStr.length < 2) return null;
  const clean = hashStr.startsWith('#') ? hashStr.slice(1) : hashStr;
  const params = new URLSearchParams(clean);
  if (!params.has('l') && !params.has('g')) return null;
  return normalizeProfile({
    lengthIn: parseFloat(params.get('l')),
    girthIn: parseFloat(params.get('g')),
    curveAngle: parseFloat(params.get('ca')),
    curveDirDeg: parseFloat(params.get('cd')),
    taper: params.get('t'),
    exitAngle: params.get('e'),
    goal: params.get('f'),
    unit: params.get('u'),
  });
}
