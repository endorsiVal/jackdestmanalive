import * as THREE from '../vendor/three.module.min.js';
import { LANDMARKS, ROAD_SEGMENTS } from './data.js';

/**
 * Classical Roman Brass & Liquid Glass Astrolabe Orthographic Globe Minimap.
 * Renders a live 3D-projected view of the spinning planet centered on Aarya's crown,
 * displaying curved Roman roads, front & far-hemisphere landmarks, Titan's live dot,
 * and uncollected Golden Laurels — with hover preview & click-to-travel navigation!
 */
export class AstrolabeMinimap {
  constructor(canvas, tooltipEl, { onSelectLandmark }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.tooltipEl = tooltipEl;
    this.onSelectLandmark = onSelectLandmark;

    this.size = 168;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this._resize();

    this.projectedMarkers = [];
    this.hoveredId = null;

    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._camYawQuat = new THREE.Quaternion();
    this._yAxis = new THREE.Vector3(0, 1, 0);

    this._bindEvents();
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.size = Math.round(rect.width || 168);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.size * this.dpr;
    this.canvas.height = this.size * this.dpr;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());

    const findHit = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      let best = null;
      let bestDist = 17;
      for (const m of this.projectedMarkers) {
        const d = Math.hypot(x - m.x, y - m.y);
        if (d < bestDist) {
          bestDist = d;
          best = m;
        }
      }
      return best;
    };

    this.canvas.addEventListener('pointermove', (e) => {
      const hit = findHit(e.clientX, e.clientY);
      this.hoveredId = hit ? hit.landmark.id : null;
      this.canvas.style.cursor = hit ? 'pointer' : 'default';
      if (this.tooltipEl) {
        if (hit) {
          this.tooltipEl.textContent = `${hit.landmark.roman} · ${hit.landmark.shortName}`;
          this.tooltipEl.classList.add('is-visible');
        } else {
          this.tooltipEl.classList.remove('is-visible');
        }
      }
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.hoveredId = null;
      if (this.tooltipEl) this.tooltipEl.classList.remove('is-visible');
    });

    this.canvas.addEventListener('click', (e) => {
      const hit = findHit(e.clientX, e.clientY);
      if (hit && this.onSelectLandmark) {
        this.onSelectLandmark(hit.landmark);
      }
    });
  }

  /**
   * Project a planet-local unit direction into minimap 2D orthographic coordinates.
   */
  _project(localDir, planetQuat, cameraYaw) {
    this._v.copy(localDir).applyQuaternion(planetQuat);
    if (cameraYaw !== 0) {
      this._camYawQuat.setFromAxisAngle(this._yAxis, -cameraYaw);
      this._v.applyQuaternion(this._camYawQuat);
    }
    const cx = this.size * 0.5;
    const cy = this.size * 0.5;
    const mapR = this.size * 0.41;

    const front = this._v.y >= 0;
    if (front) {
      return {
        x: cx + this._v.x * mapR,
        y: cy + this._v.z * mapR,
        yVal: this._v.y,
        front: true
      };
    }
    // Pin far-hemisphere markers softly along the golden astrolabe rim in their true bearing!
    const len = Math.hypot(this._v.x, this._v.z) || 1;
    const rimR = mapR * 0.99;
    return {
      x: cx + (this._v.x / len) * rimR,
      y: cy + (this._v.z / len) * rimR,
      yVal: this._v.y,
      front: false
    };
  }

  render({
    planetQuat,
    cameraYaw,
    playerHeadingYaw,
    titanLocalDir,
    laurels,
    visitedIds,
    activeLandmarkId,
    autopilotId,
    isNocturne,
    time
  }) {
    const ctx = this.ctx;
    const s = this.size;
    const cx = s * 0.5;
    const cy = s * 0.5;
    const mapR = s * 0.41;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, s, s);

    // 1. Soft painterly globe interior radial shading
    const bgGrad = ctx.createRadialGradient(cx - mapR * 0.28, cy - mapR * 0.28, mapR * 0.1, cx, cy, mapR);
    if (isNocturne) {
      bgGrad.addColorStop(0, 'rgba(54, 98, 72, 0.72)');
      bgGrad.addColorStop(0.68, 'rgba(24, 52, 62, 0.80)');
      bgGrad.addColorStop(1, 'rgba(12, 24, 42, 0.92)');
    } else {
      bgGrad.addColorStop(0, 'rgba(122, 168, 78, 0.72)');
      bgGrad.addColorStop(0.68, 'rgba(72, 126, 62, 0.62)');
      bgGrad.addColorStop(1, 'rgba(42, 92, 118, 0.68)');
    }
    ctx.beginPath();
    ctx.arc(cx, cy, mapR, 0, Math.PI * 2);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Clip interior globe lines
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, mapR, 0, Math.PI * 2);
    ctx.clip();

    // Subtle astrolabe brass latitude rings
    ctx.strokeStyle = isNocturne ? 'rgba(235, 198, 122, 0.20)' : 'rgba(255, 246, 224, 0.30)';
    ctx.lineWidth = 0.85;
    for (const frac of [0.42, 0.76]) {
      ctx.beginPath();
      ctx.arc(cx, cy, mapR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Crosshair meridian hairlines
    ctx.beginPath();
    ctx.moveTo(cx - mapR, cy);
    ctx.lineTo(cx + mapR, cy);
    ctx.moveTo(cx, cy - mapR);
    ctx.lineTo(cx, cy + mapR);
    ctx.stroke();

    // 2. Curved projected Roman travertine roads on the visible hemisphere
    ctx.strokeStyle = isNocturne ? 'rgba(235, 194, 116, 0.42)' : 'rgba(255, 243, 214, 0.56)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (const seg of ROAD_SEGMENTS) {
      let drawing = false;
      ctx.beginPath();
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        this._v2.copy(seg.a).lerp(seg.b, i / steps).normalize();
        const pt = this._project(this._v2, planetQuat, cameraYaw);
        if (pt.front) {
          if (!drawing) {
            ctx.moveTo(pt.x, pt.y);
            drawing = true;
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
    }

    // 3. Uncollected Golden Laurels as delicate twinkling gold pips
    if (laurels) {
      for (const l of laurels) {
        if (l.collected) continue;
        const pt = this._project(l.dir, planetQuat, cameraYaw);
        if (!pt.front) continue;
        const twinkle = 0.65 + 0.35 * Math.sin(time * 3.5 + l.phase);
        ctx.fillStyle = `rgba(255, 226, 126, ${0.85 * twinkle})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Titan's live companion dot (warm ivory-ginger glowing paw pip!)
    if (titanLocalDir) {
      const tp = this._project(titanLocalDir, planetQuat, cameraYaw);
      if (tp.front) {
        ctx.fillStyle = 'rgba(255, 250, 238, 0.95)';
        ctx.strokeStyle = '#c87e42';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();

    // 5. Outer Engraved Classical Brass Rim
    ctx.strokeStyle = isNocturne ? 'rgba(235, 198, 122, 0.65)' : 'rgba(200, 146, 70, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, mapR + 1, 0, Math.PI * 2);
    ctx.stroke();

    // 6. Landmark Medallion Markers (front crisp + far hemisphere softly rim-pinned)
    this.projectedMarkers = [];
    for (const lm of LANDMARKS) {
      const pt = this._project(lm.dir, planetQuat, cameraYaw);
      const isHovered = this.hoveredId === lm.id;
      const isActive = activeLandmarkId === lm.id || autopilotId === lm.id;
      const isVisited = visitedIds.has(lm.id);

      this.projectedMarkers.push({ landmark: lm, x: pt.x, y: pt.y, front: pt.front });

      const radius = isHovered ? 7.2 : isActive ? 6.6 : pt.front ? 5.6 : 4.2;

      if (isActive || isHovered) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius + 3.5 + Math.sin(time * 5) * 1.1, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 224, 138, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      ctx.save();
      ctx.globalAlpha = pt.front ? 1.0 : 0.56;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = lm.accent;
      ctx.fill();
      ctx.strokeStyle = isVisited ? '#ffe49b' : '#fffaf0';
      ctx.lineWidth = isVisited ? 1.9 : 1.3;
      ctx.stroke();

      // Tiny crisp Roman numeral inside front-hemisphere medallions
      if (pt.front && radius >= 5.2) {
        ctx.fillStyle = '#fffaf0';
        ctx.font = '600 7.5px Geist, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lm.roman, pt.x, pt.y + 0.5);
      }
      ctx.restore();
    }

    // 7. Aarya's Central Golden Compass Arrow (points in live movement heading relative to screen!)
    const screenHeading = -(playerHeadingYaw - cameraYaw) + Math.PI;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(screenHeading);
    ctx.beginPath();
    ctx.moveTo(0, -7.2);
    ctx.lineTo(5.0, 5.2);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5.0, 5.2);
    ctx.closePath();
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = '#10202e';
    ctx.lineWidth = 1.4;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 8. Cardinal engraved letters around rim
    ctx.fillStyle = isNocturne ? 'rgba(251, 244, 228, 0.72)' : 'rgba(15, 29, 40, 0.68)';
    ctx.font = '600 8.5px Geist, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cardR = mapR + 9.5;
    ctx.fillText('N', cx, cy - cardR);
    ctx.fillText('S', cx, cy + cardR);
    ctx.fillText('E', cx + cardR, cy);
    ctx.fillText('W', cx - cardR, cy);

    ctx.restore();
  }
}
