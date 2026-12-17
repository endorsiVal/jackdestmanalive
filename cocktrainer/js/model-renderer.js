/**
 * CockTrainer — Procedural 3D Sculpture, Orthographic Blueprint & Anatomical Contact Map
 * Pure HTML5 Canvas 2D renderer (zero external dependencies, high-DPI crisp, light/dark adaptive).
 */

import { formatDim, evaluateContactAtDepth, clamp } from './anatomy-engine.js';

// --- 3D Vector Math Helpers -------------------------------------------------
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
};

/**
 * Sample the anatomical radius along normalized arc position u in [0, 1].
 */
export function sampleRadius(u, baseRadiusIn, taper) {
  let factor = 1.0;

  if (taper === 'flared') {
    // Slightly sleeker mid-shaft with pronounced coronal ridge & head
    factor = 0.94 + 0.04 * Math.sin(u * Math.PI);
  } else if (taper === 'base-heavy') {
    // Wider base tapering gently toward distal shaft
    factor = 1.18 - 0.30 * Math.pow(u, 0.85);
  } else if (taper === 'tapered') {
    // Gradual slender taper toward tip
    factor = 1.07 - 0.30 * Math.pow(u, 0.9);
  } else {
    // Balanced uniform profile with subtle natural fullness
    factor = 1.03 - 0.05 * u;
  }

  // Smooth base integration (u in [0..0.07])
  if (u < 0.07) {
    const t = 1 - u / 0.07;
    factor += 0.08 * t * t;
  }

  // Coronal sulcus (subtle neck indentation around u = 0.76) and glans contour (0.77..1.0)
  const glansStart = 0.77;
  if (u > 0.70 && u < glansStart) {
    const dip = Math.sin(((u - 0.70) / (glansStart - 0.70)) * Math.PI);
    const dipDepth = taper === 'flared' ? 0.09 : taper === 'tapered' ? 0.03 : 0.05;
    factor *= 1 - dipDepth * dip;
  } else if (u >= glansStart) {
    const g = (u - glansStart) / (1 - glansStart); // 0..1 along glans
    const ridgePeak =
      taper === 'flared' ? 1.21 : taper === 'tapered' ? 0.94 : taper === 'base-heavy' ? 1.04 : 1.08;
    // Smooth coronal lip rising quickly at g=0.18 then rounding into a true semi-ellipse dome
    if (g < 0.18) {
      const ramp = g / 0.18;
      const smooth = ramp * ramp * (3 - 2 * ramp);
      factor *= 0.96 + (ridgePeak - 0.96) * smooth;
    } else {
      const domeT = (g - 0.18) / 0.82; // 0..1
      // True elliptical dome so both 3D and 2D silhouettes have a smooth rounded tip
      const dome = Math.sqrt(Math.max(0, 1 - domeT * domeT));
      factor *= ridgePeak * dome;
    }
  }

  return Math.max(0.002, baseRadiusIn * factor);
}

/**
 * Generate 3D centerline points & parallel-transport (Bishop) orthonormal frames.
 * World coords: +X forward (away from pelvis), +Y upward (dorsal), +Z right (lateral).
 */
export function buildCenterline(geometry, steps = 44) {
  const { profile: p, radiusIn, curveUp, curveRight } = geometry;
  const L = p.lengthIn;
  const totalBendRad = (p.curveAngle * Math.PI) / 180;

  // Base erection exit pitch angle
  const exitPitchDeg = p.exitAngle === 'high' ? 22 : p.exitAngle === 'low' ? -16 : 4;
  const exitPitchRad = (exitPitchDeg * Math.PI) / 180;

  // Initial tangent T0 and normal N0
  let T = v3.norm([Math.cos(exitPitchRad), Math.sin(exitPitchRad), 0]);
  // Bend direction unit vector in the (Y, Z) plane perpendicular to X
  const bendMag = Math.hypot(curveUp, curveRight);
  const bendUpUnit = bendMag > 1e-4 ? curveUp / bendMag : 1;
  const bendRightUnit = bendMag > 1e-4 ? curveRight / bendMag : 0;

  // Compute an initial reference normal N aligned with bend plane (orthogonalized against T)
  const rawBendWorld = [0, bendUpUnit, bendRightUnit];
  let bendAxis = v3.sub(rawBendWorld, v3.scale(T, v3.dot(rawBendWorld, T)));
  if (v3.len(bendAxis) < 1e-4) bendAxis = [0, 1, 0];
  bendAxis = v3.norm(bendAxis);
  // Rotation axis for bending T toward bendAxis is T × bendAxis
  const rotAxis = v3.norm(v3.cross(T, bendAxis));

  // Initial orthonormal frame (T, N, B)
  let N = bendAxis;
  let B = v3.norm(v3.cross(T, N));

  // Build non-uniform parameter u with extra density around glans & tip (smooth rounded tip!)
  const uSamples = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Slight sine-ease clustering at tip (u > 0.85) without changing total count
    const u = t <= 0.82 ? t : 0.82 + 0.18 * Math.sin(((t - 0.82) / 0.18) * (Math.PI / 2));
    uSamples.push(u);
  }

  const frames = [];
  let pos = [0, 0, 0];

  for (let i = 0; i <= steps; i++) {
    const u = uSamples[i];
    frames.push({
      u,
      pos: [...pos],
      T: [...T],
      N: [...N],
      B: [...B],
      r: sampleRadius(u, radiusIn, p.taper),
    });

    if (i < steps) {
      const du = uSamples[i + 1] - u;
      const ds = L * du;
      const uMid = (u + uSamples[i + 1]) * 0.5;
      // Slightly progressive natural curvature (integral of 0.55 + 0.9*u over [0,1] = 1.0)
      const dTheta = totalBendRad * du * (0.55 + 0.9 * uMid);

      if (Math.abs(dTheta) > 1e-6) {
        T = rotateAroundAxis(T, rotAxis, dTheta);
        N = rotateAroundAxis(N, rotAxis, dTheta);
        B = v3.norm(v3.cross(T, N));
      }
      pos = v3.add(pos, v3.scale(T, ds));
    }
  }

  return frames;
}

function rotateAroundAxis(vec, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = v3.dot(axis, vec);
  const cross = v3.cross(axis, vec);
  return [
    vec[0] * c + cross[0] * s + axis[0] * dot * (1 - c),
    vec[1] * c + cross[1] * s + axis[1] * dot * (1 - c),
    vec[2] * c + cross[2] * s + axis[2] * dot * (1 - c),
  ];
}

function readThemePalette() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (dark) {
    return {
      dark: true,
      bg: '#1c1a17',
      bgInner: '#151412',
      ink: '#efeae2',
      ink2: '#a8a095',
      ink3: '#746d63',
      line: 'rgba(239, 234, 226, 0.12)',
      lineStrong: 'rgba(239, 234, 226, 0.25)',
      accent: '#e07a5f',
      accentSoft: 'rgba(224, 122, 95, 0.22)',
      sage: '#4ba399',
      sageSoft: 'rgba(75, 163, 153, 0.20)',
      amber: '#df9c3d',
      amberSoft: 'rgba(223, 156, 61, 0.24)',
      // Sculptural warm sandstone studio clay
      clayBase: [204, 184, 166],
      clayShadow: [66, 57, 50],
      clayRim: [242, 186, 164],
      girthRing: '#e07a5f',
      groundShadow: 'rgba(239, 234, 226, 0.065)',
      canalFill: 'rgba(239, 234, 226, 0.06)',
      canalWall: 'rgba(239, 234, 226, 0.28)',
      tissueBg: 'rgba(224, 122, 95, 0.07)',
    };
  }
  return {
    dark: false,
    bg: '#fbf9f5',
    bgInner: '#f3efe7',
    ink: '#1b1917',
    ink2: '#5c564f',
    ink3: '#8e867c',
    line: 'rgba(27, 25, 23, 0.11)',
    lineStrong: 'rgba(27, 25, 23, 0.24)',
    accent: '#b85337',
    accentSoft: 'rgba(184, 83, 55, 0.16)',
    sage: '#2a6f68',
    sageSoft: 'rgba(42, 111, 104, 0.16)',
    amber: '#a66d1f',
    amberSoft: 'rgba(166, 109, 31, 0.20)',
    // Sculptural warm alabaster-clay studio finish
    clayBase: [222, 207, 192],
    clayShadow: [106, 91, 80],
    clayRim: [255, 249, 242],
    girthRing: '#b85337',
    groundShadow: 'rgba(27, 25, 23, 0.12)',
    canalFill: 'rgba(27, 25, 23, 0.045)',
    canalWall: 'rgba(27, 25, 23, 0.28)',
    tissueBg: 'rgba(184, 83, 55, 0.06)',
  };
}

export class ModelRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hideHint = Boolean(options.hideHint);
    this.scaleBoost = Number.isFinite(options.scaleBoost) ? options.scaleBoost : 1;
    this.mode = '3d'; // '3d' | 'blueprint' | 'contact'
    this.yaw = -0.52;
    this.pitch = 0.24;
    this.dragging = false;
    this.lastPointer = null;
    this.geometry = null;
    this.selectedPosition = null;
    this.depthRatio = 0.82;
    this.palette = readThemePalette();
    this._bindInteractions();
  }

  _bindInteractions() {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => {
      if (this.mode !== '3d') return;
      this.dragging = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      el.style.cursor = 'grabbing';
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.dragging || this.mode !== '3d' || !this.lastPointer) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.yaw += dx * 0.011;
      this.pitch = clamp(this.pitch + dy * 0.01, -1.15, 1.15);
      this.render();
    });

    const endDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.lastPointer = null;
      el.style.cursor = this.mode === '3d' ? 'grab' : 'default';
    };

    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    el.addEventListener('dblclick', () => {
      if (this.mode !== '3d') return;
      this.resetCamera();
    });
  }

  resetCamera() {
    this.yaw = -0.52;
    this.pitch = 0.24;
    this.render();
  }

  setMode(mode) {
    this.mode = mode;
    this.canvas.style.cursor = mode === '3d' ? 'grab' : 'default';
    this.render();
  }

  update(geometry, selectedPosition, depthRatio) {
    this.geometry = geometry;
    this.selectedPosition = selectedPosition;
    if (typeof depthRatio === 'number') this.depthRatio = depthRatio;
    this.render();
  }

  render() {
    if (!this.geometry) return;
    this.palette = readThemePalette();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(280, Math.round(rect.width));
    const height = Math.max(240, Math.round(rect.height));

    if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Subtle studio vignette backdrop
    const grad = ctx.createRadialGradient(width * 0.5, height * 0.46, 18, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
    grad.addColorStop(0, this.palette.bg);
    grad.addColorStop(1, this.palette.bgInner);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (this.mode === '3d') {
      this._render3D(ctx, width, height);
    } else if (this.mode === 'blueprint') {
      this._renderBlueprint(ctx, width, height);
    } else {
      this._renderContactMap(ctx, width, height);
    }

    ctx.restore();
  }

  // ==========================================================================
  // MODE 1: Interactive 3D Studio Sculpture
  // ==========================================================================
  _render3D(ctx, w, h) {
    const g = this.geometry;
    const p = g.profile;
    const pal = this.palette;

    // Higher-density mesh + smooth radial vertex normals for porcelain-smooth shading
    const frames = buildCenterline(g, 52);
    const radialSteps = 56;

    // Compute bounding center so model stays perfectly framed at any length/curve
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const f of frames) {
      minX = Math.min(minX, f.pos[0] - f.r);
      maxX = Math.max(maxX, f.pos[0] + f.r);
      minY = Math.min(minY, f.pos[1] - f.r);
      maxY = Math.max(maxY, f.pos[1] + f.r);
      minZ = Math.min(minZ, f.pos[2] - f.r);
      maxZ = Math.max(maxZ, f.pos[2] + f.r);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 4.0);

    // Generous studio framing scale
    const baseScale = (Math.min(w * 0.74, h * 0.76) / Math.max(6.8, maxSpan * 1.12)) * this.scaleBoost;
    const screenCx = w * 0.5;
    const screenCy = h * 0.50;

    const cyaw = Math.cos(this.yaw);
    const syaw = Math.sin(this.yaw);
    const cpitch = Math.cos(this.pitch);
    const spitch = Math.sin(this.pitch);

    const project = (pt) => {
      const x0 = pt[0] - cx;
      const y0 = pt[1] - cy;
      const z0 = pt[2] - cz;
      const x1 = x0 * cyaw - z0 * syaw;
      const z1 = x0 * syaw + z0 * cyaw;
      const y2 = y0 * cpitch - z1 * spitch;
      const z2 = y0 * spitch + z1 * cpitch;
      const camDist = 24;
      const persp = camDist / (camDist - z2);
      return {
        x: screenCx + x1 * baseScale * persp,
        y: screenCy - y2 * baseScale * persp,
        z: z2,
        persp,
      };
    };

    const transformVec = (vec) => {
      const x1 = vec[0] * cyaw - vec[2] * syaw;
      const z1 = vec[0] * syaw + vec[2] * cyaw;
      const y2 = vec[1] * cpitch - z1 * spitch;
      const z2 = vec[1] * spitch + z1 * cpitch;
      return [x1, y2, z2];
    };

    // Soft studio ground-plinth halo/shadow beneath sculpture
    const groundY = minY - 0.6;
    const gStart = project([minX + 0.3, groundY, cz]);
    const gEnd = project([maxX - 0.3, groundY, cz]);
    ctx.save();
    ctx.translate((gStart.x + gEnd.x) / 2, Math.min(h - 32, (gStart.y + gEnd.y) / 2 + 10));
    const shadowRx = Math.max(54, Math.hypot(gEnd.x - gStart.x, gEnd.y - gStart.y) * 0.65);
    const shadowRy = shadowRx * 0.16;
    const sGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, shadowRx);
    sGrad.addColorStop(0, pal.groundShadow);
    sGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sGrad;
    ctx.scale(1, shadowRy / shadowRx);
    ctx.beginPath();
    ctx.arc(0, 0, shadowRx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle pelvic base reference plane ring at u = 0
    const baseFrame = frames[0];
    const discR = baseFrame.r * 1.4;
    ctx.save();
    ctx.beginPath();
    for (let j = 0; j <= 36; j++) {
      const a = (j / 36) * Math.PI * 2;
      const pt = v3.add(
        baseFrame.pos,
        v3.add(v3.scale(baseFrame.N, Math.cos(a) * discR), v3.scale(baseFrame.B, Math.sin(a) * discR))
      );
      const pr = project(pt);
      if (j === 0) ctx.moveTo(pr.x, pr.y);
      else ctx.lineTo(pr.x, pr.y);
    }
    ctx.closePath();
    ctx.strokeStyle = pal.lineStrong;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Build 3D surface rings with analytic smooth normals (accounting for radial slope dr/ds!)
    const rings = frames.map((f, idx) => {
      const prevF = frames[Math.max(0, idx - 1)];
      const nextF = frames[Math.min(frames.length - 1, idx + 1)];
      const ds = Math.max(1e-4, v3.len(v3.sub(nextF.pos, prevF.pos)));
      const drds = clamp((nextF.r - prevF.r) / ds, -1.6, 1.6);

      const pts = [];
      for (let j = 0; j < radialSteps; j++) {
        const a = (j / radialSteps) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const radDir = v3.add(v3.scale(f.N, ca), v3.scale(f.B, sa));
        // Smooth analytic outward normal tilts forward when radius tapers down (drds < 0)
        const smoothN = v3.norm(v3.sub(radDir, v3.scale(f.T, drds)));
        const worldPt = v3.add(f.pos, v3.scale(radDir, f.r));
        pts.push({ world: worldPt, smoothN, proj: project(worldPt) });
      }
      return pts;
    });

    const faces = [];
    const lightKey = v3.norm([-0.32, 0.74, 0.58]);
    const lightFill = v3.norm([0.62, -0.22, 0.48]);
    const viewDir = [0, 0, 1];

    // Base cap with muted cross-section tone so it blends harmoniously in both themes
    const baseCenterProj = project(baseFrame.pos);
    const baseNegT = transformVec(v3.scale(baseFrame.T, -1));
    if (baseNegT[2] > -0.1) {
      const r0 = rings[0];
      // Softly dimmed architectural cut-plane normal so the base face isn't harshly bright
      const capNormal = v3.norm([baseNegT[0] * 0.4, baseNegT[1] * 0.4 - 0.45, Math.max(0.25, baseNegT[2] * 0.5)]);
      const capColor = this._shadeSurface(capNormal, pal, lightKey, lightFill, viewDir, false);
      for (let j = 0; j < radialSteps; j++) {
        const p1 = r0[j].proj;
        const p2 = r0[(j + 1) % radialSteps].proj;
        faces.push({
          pts: [baseCenterProj, p2, p1],
          z: (baseCenterProj.z + p1.z + p2.z) / 3,
          color: capColor,
        });
      }
    }

    // Find mid-shaft ring closest to u = 0.46 for girth callout band
    let midRingIdx = Math.floor(frames.length * 0.46);
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].u >= 0.46) {
        midRingIdx = i;
        break;
      }
    }

    for (let i = 0; i < frames.length - 1; i++) {
      const rA = rings[i];
      const rB = rings[i + 1];
      const isGirthBand = i === midRingIdx;
      const isGlans = frames[i].u >= 0.77;

      for (let j = 0; j < radialSteps; j++) {
        const jn = (j + 1) % radialSteps;
        const v00 = rA[j];
        const v10 = rB[j];
        const v11 = rB[jn];
        const v01 = rA[jn];

        // Average analytic smooth normals across the 4 corners -> eliminates polygonal faceting!
        const avgNormalW = v3.norm([
          v00.smoothN[0] + v10.smoothN[0] + v11.smoothN[0] + v01.smoothN[0],
          v00.smoothN[1] + v10.smoothN[1] + v11.smoothN[1] + v01.smoothN[1],
          v00.smoothN[2] + v10.smoothN[2] + v11.smoothN[2] + v01.smoothN[2],
        ]);
        const nCam = v3.norm(transformVec(avgNormalW));

        if (nCam[2] < -0.18) continue;

        const avgZ = (v00.proj.z + v10.proj.z + v11.proj.z + v01.proj.z) * 0.25;
        faces.push({
          pts: [v00.proj, v10.proj, v11.proj, v01.proj],
          z: avgZ,
          color: this._shadeSurface(nCam, pal, lightKey, lightFill, viewDir, isGlans),
          isGirthBand,
        });
      }
    }

    faces.sort((a, b) => a.z - b.z);

    for (const face of faces) {
      ctx.beginPath();
      ctx.moveTo(face.pts[0].x, face.pts[0].y);
      for (let k = 1; k < face.pts.length; k++) {
        ctx.lineTo(face.pts[k].x, face.pts[k].y);
      }
      ctx.closePath();
      ctx.fillStyle = face.color;
      ctx.fill();
      ctx.strokeStyle = face.color;
      ctx.lineWidth = 0.7;
      ctx.stroke();

      if (face.isGirthBand) {
        ctx.strokeStyle = pal.girthRing;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(face.pts[0].x, face.pts[0].y);
        ctx.lineTo(face.pts[3].x, face.pts[3].y);
        ctx.stroke();
      }
    }

    // Draw Peak Pressure Vector Arrow from convex contact zone (around u = 0.72)
    let tipIdx = Math.floor(frames.length * 0.72);
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].u >= 0.72) {
        tipIdx = i;
        break;
      }
    }
    const tipFrame = frames[tipIdx];
    const hasCurve = p.curveAngle >= 7;
    const pressDir = hasCurve
      ? v3.norm(v3.add(v3.scale(tipFrame.N, 0.85), v3.scale(tipFrame.T, 0.35)))
      : v3.norm([0.25, 0.95, 0]);
    const arrowStartW = v3.add(tipFrame.pos, v3.scale(pressDir, tipFrame.r * 1.12));
    const arrowEndW = v3.add(arrowStartW, v3.scale(pressDir, 0.95));
    const aStart = project(arrowStartW);
    const aEnd = project(arrowEndW);
    this._drawArrow(ctx, aStart.x, aStart.y, aEnd.x, aEnd.y, pal.accent, 2.2);

    // Measure text width so the vector label NEVER clips on desktop or narrow mobile viewports!
    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.accent;
    ctx.textBaseline = 'middle';
    const compact = w < 440;
    const vectorText = hasCurve
      ? compact
        ? `PRESSURE: ${p.curveAngle}° ${g.curveDir.shortLabel.toUpperCase()}`
        : `PEAK PRESSURE (${p.curveAngle}° ${g.curveDir.shortLabel.toUpperCase()})`
      : compact
        ? 'CONTACT AXIS'
        : 'PRIMARY CONTACT AXIS';
    const textW = ctx.measureText(vectorText).width;
    const padX = 14;
    let textX = aEnd.x + (aEnd.x >= aStart.x ? 8 : -8);
    let align = aEnd.x >= aStart.x ? 'left' : 'right';

    if (align === 'left' && textX + textW > w - padX) {
      align = 'right';
      textX = Math.min(w - padX, Math.max(padX + textW, aEnd.x - 8));
    } else if (align === 'right' && textX - textW < padX) {
      align = 'left';
      textX = Math.max(padX, Math.min(w - padX - textW, aEnd.x + 8));
    }
    ctx.textAlign = align;
    ctx.fillText(vectorText, textX, clamp(aEnd.y, 28, h - 38));

    // Clean CAD Measurement Callouts
    this._drawCADBadge(
      ctx,
      16,
      16,
      `L ${formatDim(p.lengthIn, p.unit)}`,
      `G ${formatDim(p.girthIn, p.unit)} · Ø ${formatDim(g.diameterIn, p.unit, 2)}`,
      pal
    );

    // Subtle interactive hint
    if (!this.hideHint) {
      ctx.font = '400 11px "Inter", sans-serif';
      ctx.fillStyle = pal.ink3;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Drag to rotate · Double-click to reset', w - 16, h - 12);
    }
  }

  _shadeSurface(nCam, pal, lightKey, lightFill, viewDir, isGlans) {
    const ndlKey = Math.max(0, v3.dot(nCam, lightKey));
    const ndlFill = Math.max(0, v3.dot(nCam, lightFill));
    const halfVec = v3.norm(v3.add(lightKey, viewDir));
    const spec = Math.pow(Math.max(0, v3.dot(nCam, halfVec)), 30) * 0.2;
    const fresnel = Math.pow(1 - Math.max(0, nCam[2]), 2.6) * 0.22;

    const shade = clamp(0.28 + ndlKey * 0.64 + ndlFill * 0.16, 0, 1);
    const glansWarmth = isGlans ? (pal.dark ? 9 : -6) : 0;

    const r = clamp(
      Math.round(pal.clayShadow[0] + (pal.clayBase[0] - pal.clayShadow[0]) * shade + (pal.clayRim[0] - pal.clayBase[0]) * (fresnel + spec) + glansWarmth),
      0,
      255
    );
    const gr = clamp(
      Math.round(pal.clayShadow[1] + (pal.clayBase[1] - pal.clayShadow[1]) * shade + (pal.clayRim[1] - pal.clayBase[1]) * (fresnel + spec) - Math.abs(glansWarmth) * 0.35),
      0,
      255
    );
    const b = clamp(
      Math.round(pal.clayShadow[2] + (pal.clayBase[2] - pal.clayShadow[2]) * shade + (pal.clayRim[2] - pal.clayBase[2]) * (fresnel + spec) - Math.abs(glansWarmth) * 0.45),
      0,
      255
    );
    return `rgb(${r},${gr},${b})`;
  }

  // ==========================================================================
  // MODE 2: Orthographic Architectural Blueprint (Side + Top-Down + Cross-Section)
  // ==========================================================================
  _renderBlueprint(ctx, w, h) {
    const g = this.geometry;
    const p = g.profile;
    const pal = this.palette;
    const frames = buildCenterline(g, 48);

    const splitY = h * 0.52;

    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, splitY);
    ctx.lineTo(w - 16, splitY);
    ctx.stroke();

    const compact = w < 440;
    const scale = Math.min((w - (compact ? 105 : 145)) / Math.max(7.2, p.lengthIn * 1.15), (splitY - 64) / 4.2);

    // --- TOP HALF: SIDE PROFILE ---
    this._drawViewLabel(ctx, 16, 20, compact ? 'SIDE PROFILE' : 'SIDE PROFILE — DORSAL / VENTRAL & EXIT ANGLE', pal);
    const sideOriginX = compact ? 34 : 48;
    const sideOriginY = splitY * 0.57;

    ctx.strokeStyle = pal.line;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(sideOriginX - 10, sideOriginY);
    ctx.lineTo(w - 24, sideOriginY);
    ctx.stroke();
    ctx.setLineDash([]);

    const sidePts = frames.map((f) => ({
      x: sideOriginX + f.pos[0] * scale,
      y: sideOriginY - f.pos[1] * scale,
      r: f.r * scale,
    }));
    this._draw2DSilhouette(ctx, sidePts, pal, true);
    this._drawRuler(ctx, sideOriginX, splitY - 18, p.lengthIn, scale, p.unit, pal);

    // --- BOTTOM HALF: TOP-DOWN VIEW + CROSS-SECTION ---
    this._drawViewLabel(ctx, 16, splitY + 19, compact ? 'TOP-DOWN & CROSS-SECTION' : 'TOP-DOWN — LATERAL CURVE & CROSS-SECTION', pal);
    const topOriginX = compact ? 34 : 48;
    const topOriginY = splitY + (h - splitY) * 0.56;

    ctx.strokeStyle = pal.line;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(topOriginX - 10, topOriginY);
    ctx.lineTo(w - (compact ? 92 : 120), topOriginY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.ink3;
    ctx.textAlign = 'left';
    ctx.fillText('L', 14, topOriginY - 30);
    ctx.fillText('R', 14, topOriginY + 36);

    const topPts = frames.map((f) => ({
      x: topOriginX + f.pos[0] * scale,
      y: topOriginY + f.pos[2] * scale,
      r: f.r * scale,
    }));
    this._draw2DSilhouette(ctx, topPts, pal, false);

    // Girth cross-section circle inset on bottom-right
    const insetCx = w - (compact ? 48 : 66);
    const insetCy = topOriginY - 4;
    const insetR = clamp(g.radiusIn * scale * 1.15, 14, compact ? 28 : 38);
    ctx.save();
    ctx.beginPath();
    ctx.arc(insetCx, insetCy, insetR, 0, Math.PI * 2);
    ctx.fillStyle = pal.accentSoft;
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(insetCx - insetR, insetCy);
    ctx.lineTo(insetCx + insetR, insetCy);
    ctx.strokeStyle = pal.ink2;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'center';
    ctx.fillText(`Ø ${formatDim(g.diameterIn, p.unit, 2)}`, insetCx, insetCy + insetR + 14);
    ctx.fillStyle = pal.ink3;
    ctx.fillText(`G ${formatDim(p.girthIn, p.unit)}`, insetCx, insetCy + insetR + 26);
    ctx.restore();
  }

  _draw2DSilhouette(ctx, pts, pal, showCurveArc) {
    const upper = [];
    const lower = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next.x - prev.x;
      let dy = next.y - prev.y;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const nx = -dy;
      const ny = dx;
      upper.push({ x: pts[i].x + nx * pts[i].r, y: pts[i].y + ny * pts[i].r });
      lower.push({ x: pts[i].x - nx * pts[i].r, y: pts[i].y - ny * pts[i].r });
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(upper[0].x, upper[0].y);
    for (let i = 1; i < upper.length; i++) ctx.lineTo(upper[i].x, upper[i].y);
    for (let i = lower.length - 1; i >= 0; i--) ctx.lineTo(lower[i].x, lower[i].y);
    ctx.closePath();
    ctx.fillStyle = pal.dark ? 'rgba(205, 184, 164, 0.22)' : 'rgba(184, 146, 120, 0.22)';
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.75;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Dashed centerline
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Mid-shaft girth section mark
    const mid = Math.floor(pts.length * 0.45);
    ctx.beginPath();
    ctx.moveTo(upper[mid].x, upper[mid].y);
    ctx.lineTo(lower[mid].x, lower[mid].y);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    if (showCurveArc && this.geometry.profile.curveAngle >= 7) {
      const tip = pts[pts.length - 1];
      ctx.font = '500 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = pal.accent;
      ctx.textAlign = 'left';
      ctx.fillText(`${this.geometry.profile.curveAngle}°`, tip.x + 8, tip.y + 3);
    }
    ctx.restore();
  }

  _drawRuler(ctx, startX, y, lengthIn, scale, unit, pal) {
    ctx.save();
    const maxUnits = unit === 'cm' ? Math.ceil(lengthIn * 2.54) : Math.ceil(lengthIn);
    const stepIn = unit === 'cm' ? 1 / 2.54 : 1;
    const endX = startX + maxUnits * stepIn * scale;

    ctx.strokeStyle = pal.lineStrong;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(startX, y);
    ctx.lineTo(endX, y);
    ctx.stroke();

    ctx.font = '400 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.ink3;
    ctx.textAlign = 'center';
    for (let i = 0; i <= maxUnits; i++) {
      if (unit === 'cm' && i % 2 !== 0 && i !== maxUnits) continue;
      const tx = startX + i * stepIn * scale;
      ctx.beginPath();
      ctx.moveTo(tx, y - 4);
      ctx.lineTo(tx, y + 3);
      ctx.stroke();
      ctx.fillText(unit === 'cm' ? `${i}` : `${i}"`, tx, y + 13);
    }
    ctx.restore();
  }

  // ==========================================================================
  // MODE 3: Interactive Sagittal Anatomical Contact Map
  // ==========================================================================
  _renderContactMap(ctx, w, h) {
    const g = this.geometry;
    const p = g.profile;
    const pal = this.palette;
    const pos = this.selectedPosition;
    const posId = pos ? pos.id : 'pillow-missionary';
    const contact = evaluateContactAtDepth(g, posId, this.depthRatio);

    const compact = w < 460;
    const canalLenIn = contact.arousedCanalIn; // ~5.7 in aroused
    // Give clean margins for labels on left (clitoris) and right (cervix)
    const pxPerIn = Math.min((w - (compact ? 64 : 130)) / (compact ? 8.2 : 9.2), (h - 110) / 4.6);
    const entranceX = compact ? w * 0.27 : w * 0.28;
    const canalCy = h * 0.56;
    const canalHalfH = clamp(g.radiusIn * 1.15 + 0.24, 0.72, 1.18);

    const toX = (inch) => entranceX + inch * pxPerIn;
    const toY = (inchUp) => canalCy - inchUp * pxPerIn;

    // Header label
    const posTitle = pos ? pos.name.toUpperCase() : 'SELECTED POSITION';
    this._drawViewLabel(
      ctx,
      16,
      19,
      compact ? `CONTACT MAP · ${posTitle.slice(0, 26)}` : `SAGITTAL CONTACT MAP · ${posTitle}`,
      pal
    );

    // 1. Subtle anatomical pelvic canal silhouette
    ctx.save();
    ctx.fillStyle = pal.canalFill;
    ctx.beginPath();
    ctx.moveTo(toX(-0.08), toY(canalHalfH + 0.1));
    ctx.bezierCurveTo(
      toX(1.8), toY(canalHalfH + 0.18),
      toX(4.2), toY(canalHalfH + 0.34),
      toX(canalLenIn + 0.2), toY(canalHalfH + 0.16)
    );
    ctx.bezierCurveTo(
      toX(canalLenIn + 0.62), toY(0.08),
      toX(canalLenIn + 0.52), toY(-canalHalfH - 0.16),
      toX(canalLenIn - 0.1), toY(-canalHalfH - 0.1)
    );
    ctx.bezierCurveTo(
      toX(3.5), toY(-canalHalfH - 0.08),
      toX(1.6), toY(-canalHalfH - 0.06),
      toX(-0.08), toY(-canalHalfH - 0.05)
    );
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.canalWall;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // 2. Highlighted Anatomical Pleasure Zones
    const { clitoral, gSpot, outerThird, aSpot, cervixRisk } = contact.zones;

    // 2a. External Clitoral Glans + Pubic Pad
    const clitAlpha = 0.14 + (clitoral / 100) * 0.56;
    ctx.save();
    ctx.fillStyle = pal.dark ? `rgba(224, 122, 95, ${clitAlpha})` : `rgba(184, 83, 55, ${clitAlpha})`;
    ctx.beginPath();
    ctx.ellipse(toX(-0.14), toY(canalHalfH + 0.5), pxPerIn * 0.4, pxPerIn * 0.24, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Internal clitoral bulbs hugging outer 1.6"
    const bulbAlpha = 0.08 + (outerThird / 100) * 0.3;
    ctx.fillStyle = pal.dark ? `rgba(224, 122, 95, ${bulbAlpha})` : `rgba(184, 83, 55, ${bulbAlpha})`;
    ctx.beginPath();
    ctx.ellipse(toX(0.9), toY(canalHalfH + 0.16), pxPerIn * 0.9, pxPerIn * 0.18, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2b. G-Spot / CUV Complex Zone (Anterior Wall, 1.4" – 3.1")
    const gAlpha = 0.12 + (gSpot / 100) * 0.55;
    ctx.save();
    ctx.fillStyle = pal.dark ? `rgba(224, 122, 95, ${gAlpha})` : `rgba(184, 83, 55, ${gAlpha})`;
    ctx.beginPath();
    ctx.ellipse(toX(2.25), toY(canalHalfH + 0.15), pxPerIn * 0.88, pxPerIn * 0.21, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = gSpot > 68 ? 1.7 : 1.0;
    ctx.stroke();
    ctx.restore();

    // 2c. Deep Anterior Fornix / A-Spot (4.1" – 5.3")
    const aAlpha = 0.07 + (aSpot / 100) * 0.45;
    ctx.save();
    ctx.fillStyle = pal.dark ? `rgba(75, 163, 153, ${aAlpha})` : `rgba(42, 111, 104, ${aAlpha})`;
    ctx.beginPath();
    ctx.ellipse(toX(4.7), toY(canalHalfH + 0.22), pxPerIn * 0.62, pxPerIn * 0.19, 0.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.sage;
    ctx.lineWidth = aSpot > 50 ? 1.5 : 0.9;
    ctx.stroke();
    ctx.restore();

    // 2d. Cervix Dome
    const cervixWarn = cervixRisk >= 35;
    const cervixCx = toX(canalLenIn + 0.3);
    const cervixCy = toY(-0.06);
    ctx.save();
    if (cervixWarn) {
      // Soft amber caution ripple ring when modeled depth presses into the cervix
      ctx.beginPath();
      ctx.arc(cervixCx, cervixCy, pxPerIn * 0.72, Math.PI * 0.45, Math.PI * 1.55);
      ctx.strokeStyle = pal.amber;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.beginPath();
    ctx.arc(cervixCx, cervixCy, pxPerIn * 0.45, Math.PI * 0.55, Math.PI * 1.45);
    ctx.fillStyle = cervixWarn ? pal.amberSoft : pal.sageSoft;
    ctx.fill();
    ctx.strokeStyle = cervixWarn ? pal.amber : pal.sage;
    ctx.lineWidth = cervixWarn ? 2.2 : 1.3;
    ctx.stroke();
    ctx.restore();

    // 3. Render User's Exact Modeled Shaft Positioned Inside the Canal
    // Visually cap internal tip progression gently at cervix limit (+0.38" cushion) while keeping true inserted telemetry!
    const sim = pos ? pos.sim : { anteriorCurveSign: 1, baseEntryTiltDeg: 14, orientation: 'face-to-face', pelvicGapIn: 0.3 };
    let effectiveUpDeg = 0;
    if (sim.orientation === 'side-matched') {
      effectiveUpDeg = Math.abs(g.curveRight) * 45 + g.curveUp * 12;
    } else {
      effectiveUpDeg = g.curveUp * 45 * sim.anteriorCurveSign;
    }
    const baseTiltDeg = clamp(sim.baseEntryTiltDeg * 0.35 + g.exitBias * (sim.anteriorCurveSign >= 0 ? 5 : -5), -14, 16);

    const insertedIn = contact.insertedIn;
    const visualInsertedIn = Math.min(insertedIn, canalLenIn + 0.22);
    const baseXIn = visualInsertedIn - p.lengthIn;
    const shaftSteps = 40;
    const ds = p.lengthIn / shaftSteps;
    const bendRad = (effectiveUpDeg * Math.PI) / 180;
    let angle = (baseTiltDeg * Math.PI) / 180;
    let sx = baseXIn;
    let sy = -0.14;

    const shaftPts = [];
    for (let i = 0; i <= shaftSteps; i++) {
      const u = i / shaftSteps;
      const rIn = sampleRadius(u, g.radiusIn, p.taper);
      const clampedY = sx > 0 ? clamp(sy, -canalHalfH + rIn * 0.62, canalHalfH - rIn * 0.48) : sy;
      shaftPts.push({
        x: toX(sx),
        y: toY(clampedY),
        r: rIn * pxPerIn,
      });
      if (i < shaftSteps) {
        const wgt = 0.55 + 0.9 * ((i + 0.5) / shaftSteps);
        angle += (bendRad / shaftSteps) * wgt;
        sx += Math.cos(angle) * ds;
        sy += Math.sin(angle) * ds;
      }
    }

    // Clip gracefully to left edge of canvas so extra-long external base doesn't clutter margin
    ctx.save();
    ctx.beginPath();
    ctx.rect(8, 28, w - 16, h - 54);
    ctx.clip();
    this._draw2DSilhouette(ctx, shaftPts, pal, false);
    ctx.restore();

    // Entrance vertical reference line (0" mark)
    ctx.save();
    ctx.strokeStyle = pal.lineStrong;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(entranceX, toY(canalHalfH + 0.85));
    ctx.lineTo(entranceX, toY(-canalHalfH - 0.45));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 4. Clean Non-Overlapping Anatomical Callouts with Delicate Leader Ticks
    ctx.save();
    ctx.font = compact ? '500 9.5px "JetBrains Mono", monospace' : '500 10px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';

    // Clitoris label (cleanly to left-above the clitoral ellipse, never touching it)
    const clitLabelY = toY(canalHalfH + (compact ? 1.12 : 0.72));
    ctx.fillStyle = pal.accent;
    ctx.textAlign = compact ? 'left' : 'right';
    ctx.fillText(
      compact ? `CLIT ${clitoral}%` : `CLITORIS ${clitoral}%`,
      compact ? 14 : toX(-0.68),
      clitLabelY
    );

    // G-Spot label (staggered vertically above A-spot on mobile so ZERO horizontal collision!)
    const gLabelY = toY(canalHalfH + (compact ? 0.72 : 0.76));
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.accent;
    ctx.fillText(
      compact ? `G-SPOT ${gSpot}%` : `G-SPOT / CUV ${gSpot}%`,
      toX(2.15),
      gLabelY
    );

    // A-Spot label (staggered cleanly above G-spot row on compact screens, inline on desktop)
    const aLabelY = toY(canalHalfH + (compact ? 1.12 : 0.76));
    ctx.fillStyle = pal.sage;
    ctx.textAlign = compact ? 'right' : 'center';
    ctx.fillText(
      `A-SPOT ${aSpot}%`,
      compact ? w - 14 : toX(4.75),
      aLabelY
    );

    // Subtle vertical leader ticks on mobile to connect staggered labels
    if (compact) {
      ctx.strokeStyle = pal.lineStrong;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(toX(4.7), toY(canalHalfH + 0.44));
      ctx.lineTo(toX(4.7), aLabelY + 7);
      ctx.stroke();
    }

    // Cervix label cleanly placed below-right of the canal floor (NEVER intersected by shaft!)
    const floorLabelY = toY(-canalHalfH - 0.56);
    ctx.textAlign = 'right';
    ctx.fillStyle = cervixWarn ? pal.amber : pal.sage;
    ctx.fillText(cervixWarn ? 'CERVIX WATCH' : 'CERVIX CLEAR', Math.min(w - 14, toX(canalLenIn + 0.85)), floorLabelY);

    // Posterior wall label cleanly to the left of Cervix label
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.ink3;
    ctx.fillText('POSTERIOR WALL', toX(0.35), floorLabelY);

    // Bottom depth telemetry readout
    ctx.textAlign = 'left';
    ctx.fillStyle = cervixWarn ? pal.amber : pal.ink2;
    const excessNote = insertedIn > canalLenIn + 0.2 ? ' · DEPTH LIMIT' : '';
    ctx.fillText(
      `INSERTED ${formatDim(insertedIn, p.unit)} · CANAL ~${formatDim(canalLenIn, p.unit)}${excessNote}`,
      16,
      h - 14
    );
    ctx.restore();
  }

  // --- Shared Annotation Utilities ------------------------------------------
  _drawViewLabel(ctx, x, y, text, pal) {
    ctx.save();
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.ink3;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  _drawCADBadge(ctx, x, y, line1, line2, pal) {
    ctx.save();
    ctx.font = '600 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(line1, x, y);
    ctx.font = '400 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = pal.ink2;
    ctx.fillText(line2, x, y + 16);
    ctx.restore();
  }

  _drawArrow(ctx, x1, y1, x2, y2, color, width = 2) {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = 8;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
