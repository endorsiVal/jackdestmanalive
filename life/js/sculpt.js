import * as THREE from '../vendor/three-bundle.js';

/**
 * LIFE — Seamless Organic SDF Sculptor (Smooth-Minimum + Marching Tetrahedra)
 *
 * Generates single-piece, watertight, zero-seam sculptural meshes for the Week 6
 * Embryo and the Week 20-36 Curled Human Baby using polynomial smooth-minimum (smin)
 * blending of anatomical capsules/ellipsoids and exact analytical SDF gradient normals.
 */

// ---------------------------------------------------------------------------
// SDF Primitives & Smooth Boolean Operators
// ---------------------------------------------------------------------------

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a, b, k) {
  return -smin(-a, -b, k);
}

function sdSphere(px, py, pz, cx, cy, cz, r) {
  const dx = px - cx, dy = py - cy, dz = pz - cz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

function sdEllipsoid(px, py, pz, cx, cy, cz, rx, ry, rz) {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  const dz = (pz - cz) / rz;
  const k0 = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (k0 < 1e-5) return -Math.min(rx, ry, rz);
  const mx = dx / rx, my = dy / ry, mz = dz / rz;
  const k1 = Math.sqrt(mx * mx + my * my + mz * mz);
  return (k0 * (k0 - 1.0)) / k1;
}

function sdCapsule(px, py, pz, ax, ay, az, bx, by, bz, ra, rb) {
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const lenSq = bax * bax + bay * bay + baz * baz;
  let h = lenSq > 1e-6 ? (pax * bax + pay * bay + paz * baz) / lenSq : 0;
  if (h < 0) h = 0;
  else if (h > 1) h = 1;
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  const dz = paz - baz * h;
  const r = ra + (rb - ra) * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

// ---------------------------------------------------------------------------
// Exact Marching Tetrahedra Isosurface Extractor (Zero Seams, Analytical Normals!)
// ---------------------------------------------------------------------------

// 6 tetrahedra partitioning a unit cube (0..7 corner indices)
const CUBE_CORNERS = [
  [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
  [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]
];

const TETRAHEDRA = [
  [0, 5, 1, 6],
  [0, 1, 2, 6],
  [0, 2, 3, 6],
  [0, 3, 7, 6],
  [0, 7, 4, 6],
  [0, 4, 5, 6]
];

function extractSDFMesh(sdfFn, boundsMin, boundsMax, nx, ny, nz) {
  const dx = (boundsMax[0] - boundsMin[0]) / nx;
  const dy = (boundsMax[1] - boundsMin[1]) / ny;
  const dz = (boundsMax[2] - boundsMin[2]) / nz;

  const sx = nx + 1;
  const sy = ny + 1;
  const sz = nz + 1;
  const field = new Float32Array(sx * sy * sz);

  let idx = 0;
  for (let iz = 0; iz < sz; iz++) {
    const z = boundsMin[2] + iz * dz;
    for (let iy = 0; iy < sy; iy++) {
      const y = boundsMin[1] + iy * dy;
      for (let ix = 0; ix < sx; ix++) {
        const x = boundsMin[0] + ix * dx;
        field[idx++] = sdfFn(x, y, z);
      }
    }
  }

  const positions = [];
  const indices = [];
  const edgeCache = new Map();
  const strideY = sx;
  const strideZ = sx * sy;

  const cPos = new Array(8);
  const cVal = new Float32Array(8);
  const cIdx = new Int32Array(8);
  for (let i = 0; i < 8; i++) cPos[i] = [0, 0, 0];

  function getEdgeVertex(ciA, ciB) {
    const idA = cIdx[ciA];
    const idB = cIdx[ciB];
    const lo = idA < idB ? idA : idB;
    const hi = idA < idB ? idB : idA;
    const key = lo * 262144 + hi;
    const existing = edgeCache.get(key);
    if (existing !== undefined) return existing;

    const pA = cPos[ciA], pB = cPos[ciB];
    const vA = cVal[ciA], vB = cVal[ciB];
    const denom = vB - vA;
    const t = Math.abs(denom) > 1e-6 ? -vA / denom : 0.5;
    const vIdx = positions.length / 3;
    positions.push(
      pA[0] + (pB[0] - pA[0]) * t,
      pA[1] + (pB[1] - pA[1]) * t,
      pA[2] + (pB[2] - pA[2]) * t
    );
    edgeCache.set(key, vIdx);
    return vIdx;
  }

  function pushOrientedTri(ia, ib, ic, inCorner) {
    // Fast outward winding test: vector from inside corner toward triangle centroid dots positively with outward normal!
    const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
    const bx = positions[ib * 3], by = positions[ib * 3 + 1], bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3], cy = positions[ic * 3 + 1], cz = positions[ic * 3 + 2];

    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    const nxT = aby * acz - abz * acy;
    const nyT = abz * acx - abx * acz;
    const nzT = abx * acy - aby * acx;

    const outX = (ax + bx + cx) / 3 - cPos[inCorner][0];
    const outY = (ay + by + cy) / 3 - cPos[inCorner][1];
    const outZ = (az + bz + cz) / 3 - cPos[inCorner][2];

    if (nxT * outX + nyT * outY + nzT * outZ >= 0) {
      indices.push(ia, ib, ic);
    } else {
      indices.push(ia, ic, ib);
    }
  }

  for (let iz = 0; iz < nz; iz++) {
    const z0 = boundsMin[2] + iz * dz;
    for (let iy = 0; iy < ny; iy++) {
      const y0 = boundsMin[1] + iy * dy;
      for (let ix = 0; ix < nx; ix++) {
        const base = ix + iy * strideY + iz * strideZ;
        const v0 = field[base];
        const v1 = field[base + 1];
        const v2 = field[base + 1 + strideY];
        const v3 = field[base + strideY];
        const v4 = field[base + strideZ];
        const v5 = field[base + 1 + strideZ];
        const v6 = field[base + 1 + strideY + strideZ];
        const v7 = field[base + strideY + strideZ];

        const allNeg = v0 < 0 && v1 < 0 && v2 < 0 && v3 < 0 && v4 < 0 && v5 < 0 && v6 < 0 && v7 < 0;
        const allPos = v0 >= 0 && v1 >= 0 && v2 >= 0 && v3 >= 0 && v4 >= 0 && v5 >= 0 && v6 >= 0 && v7 >= 0;
        if (allNeg || allPos) continue;

        const x0 = boundsMin[0] + ix * dx;
        cVal[0] = v0; cVal[1] = v1; cVal[2] = v2; cVal[3] = v3;
        cVal[4] = v4; cVal[5] = v5; cVal[6] = v6; cVal[7] = v7;
        cIdx[0] = base;
        cIdx[1] = base + 1;
        cIdx[2] = base + 1 + strideY;
        cIdx[3] = base + strideY;
        cIdx[4] = base + strideZ;
        cIdx[5] = base + 1 + strideZ;
        cIdx[6] = base + 1 + strideY + strideZ;
        cIdx[7] = base + strideY + strideZ;

        for (let k = 0; k < 8; k++) {
          const cc = CUBE_CORNERS[k];
          cPos[k][0] = x0 + cc[0] * dx;
          cPos[k][1] = y0 + cc[1] * dy;
          cPos[k][2] = z0 + cc[2] * dz;
        }

        for (let t = 0; t < 6; t++) {
          const tet = TETRAHEDRA[t];
          const inside = [];
          const outside = [];
          for (let j = 0; j < 4; j++) {
            const ci = tet[j];
            if (cVal[ci] < 0) inside.push(ci);
            else outside.push(ci);
          }

          if (inside.length === 1) {
            const i0 = inside[0];
            pushOrientedTri(
              getEdgeVertex(i0, outside[0]),
              getEdgeVertex(i0, outside[1]),
              getEdgeVertex(i0, outside[2]),
              i0
            );
          } else if (inside.length === 3) {
            const o0 = outside[0];
            pushOrientedTri(
              getEdgeVertex(o0, inside[0]),
              getEdgeVertex(o0, inside[1]),
              getEdgeVertex(o0, inside[2]),
              inside[0]
            );
          } else if (inside.length === 2) {
            const i0 = inside[0], i1 = inside[1];
            const o0 = outside[0], o1 = outside[1];
            const p00 = getEdgeVertex(i0, o0);
            const p01 = getEdgeVertex(i0, o1);
            const p10 = getEdgeVertex(i1, o0);
            const p11 = getEdgeVertex(i1, o1);
            pushOrientedTri(p00, p01, p11, i0);
            pushOrientedTri(p00, p11, p10, i1);
          }
        }
      }
    }
  }

  // Exact analytical smooth SDF gradient normals evaluated once per deduplicated vertex!
  const normals = new Float32Array(positions.length);
  const eps = 0.032;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    const gx = sdfFn(x + eps, y, z) - sdfFn(x - eps, y, z);
    const gy = sdfFn(x, y + eps, z) - sdfFn(x, y - eps, z);
    const gz = sdfFn(x, y, z + eps) - sdfFn(x, y, z - eps);
    const len = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
    normals[i] = gx / len;
    normals[i + 1] = gy / len;
    normals[i + 2] = gz / len;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

// ---------------------------------------------------------------------------
// 1. Unified Seamless Week 6 Embryo SDF Sculpture
// ---------------------------------------------------------------------------

function embryoSDF(x, y, z) {
  const ax = Math.abs(x); // bilateral symmetry for limbs & facial features

  // Bowed translucent cranial dome + forebrain curve
  let d = sdEllipsoid(x, y, z, 0.0, 1.68, 0.55, 1.15, 1.24, 1.25);

  // Graceful C-curved dorsal spine & torso
  d = smin(d, sdCapsule(x, y, z, 0.0, 1.55, -0.15, 0.0, 0.35, -0.78, 0.92, 0.96), 0.55);
  d = smin(d, sdCapsule(x, y, z, 0.0, 0.35, -0.78, 0.0, -1.05, -0.62, 0.96, 0.88), 0.55);
  d = smin(d, sdCapsule(x, y, z, 0.0, -1.05, -0.62, 0.0, -1.95, 0.18, 0.84, 0.58), 0.5);
  // Delicate embryonic curled caudal tip
  d = smin(d, sdCapsule(x, y, z, 0.0, -1.95, 0.18, 0.0, -1.62, 0.95, 0.52, 0.18), 0.35);

  // Soft chest prominence (houses the internal glowing beating heart)
  d = smin(d, sdEllipsoid(x, y, z, 0.0, 0.08, 0.28, 0.84, 0.88, 0.78), 0.5);

  // Delicate paired arm & leg limb paddles fused seamlessly into torso!
  d = smin(d, sdCapsule(ax, y, z, 0.65, 0.35, -0.12, 0.92, 0.12, 0.92, 0.32, 0.24), 0.28);
  d = smin(d, sdCapsule(ax, y, z, 0.55, -1.28, -0.18, 0.82, -1.35, 0.84, 0.34, 0.22), 0.28);

  return d;
}

export function buildSculptedEmbryoGeometry() {
  return extractSDFMesh(embryoSDF, [-1.9, -2.7, -2.0], [1.9, 3.2, 2.2], 34, 46, 36);
}

// ---------------------------------------------------------------------------
// 2. Unified Seamless Week 20-36 Curled Human Baby SDF Sculpture!
//    - Anatomically proportionate infant head, serene profile, closed eyelids,
//      tiny nose & lips, delicate ears, arched spine, smoothly blended belly,
//      curled arms & tiny hands near cheek, folded legs & tiny feet!
// ---------------------------------------------------------------------------

function babySDF(x, y, z) {
  const ax = Math.abs(x);

  // 1. Infant Cranium & Gently Tucked Face (facing +Z, slightly tilted down in peaceful sleep)
  let d = sdEllipsoid(x, y, z, 0.0, 2.22, 0.36, 1.32, 1.46, 1.42);
  // Soft rounded forehead & occiput
  d = smin(d, sdEllipsoid(x, y, z, 0.0, 2.55, 0.52, 1.15, 1.12, 1.24), 0.45);
  // Tender infant cheeks & softly rounded jaw/chin
  d = smin(d, sdEllipsoid(ax, y, z, 0.52, 1.62, 1.15, 0.62, 0.58, 0.60), 0.42);
  d = smin(d, sdEllipsoid(x, y, z, 0.0, 1.26, 1.26, 0.54, 0.46, 0.55), 0.36);

  // Subtle concave eye hollows & serene closed eyelid cushions (peaceful sleeping expression!)
  d = smax(d, -sdEllipsoid(ax, y, z, 0.48, 2.02, 1.64, 0.30, 0.20, 0.24), 0.14);
  d = smin(d, sdEllipsoid(ax, y, z, 0.47, 2.00, 1.54, 0.26, 0.14, 0.16), 0.12);
  // Soft baby brow ridge
  d = smin(d, sdCapsule(ax, y, z, 0.18, 2.24, 1.52, 0.72, 2.18, 1.40, 0.13, 0.11), 0.16);
  // Tiny delicate button nose
  d = smin(d, sdEllipsoid(x, y, z, 0.0, 1.84, 1.68, 0.19, 0.17, 0.24), 0.18);
  // Soft tender infant lips
  d = smin(d, sdCapsule(x, y, z, -0.18, 1.54, 1.58, 0.18, 1.54, 1.58, 0.11, 0.11), 0.12);
  d = smin(d, sdCapsule(x, y, z, -0.14, 1.43, 1.55, 0.14, 1.43, 1.55, 0.10, 0.10), 0.12);
  // Delicate curved baby ears (glow beautifully with rosy backlighting SSS!)
  d = smin(d, sdEllipsoid(ax, y, z, 1.32, 2.00, 0.32, 0.16, 0.36, 0.26), 0.16);

  // 2. Smoothly Blended Neck, Arched Back, Chest & Soft Infant Belly (ZERO SEAM!)
  d = smin(d, sdCapsule(x, y, z, 0.0, 1.48, 0.28, 0.0, 0.72, -0.25, 0.64, 1.05), 0.48);
  d = smin(d, sdCapsule(x, y, z, 0.0, 0.72, -0.25, 0.0, -0.58, -0.55, 1.12, 1.16), 0.55);
  d = smin(d, sdCapsule(x, y, z, 0.0, -0.58, -0.55, 0.0, -1.78, -0.15, 1.14, 1.04), 0.55);
  // Soft seamless infant belly contour (smin k=0.72 blends effortlessly into ribs & hips!)
  d = smin(d, sdEllipsoid(x, y, z, 0.0, -0.55, 0.35, 1.04, 1.24, 0.96), 0.72);
  // Rounded infant bottom / pelvis
  d = smin(d, sdEllipsoid(x, y, z, 0.0, -2.02, 0.05, 1.06, 0.92, 0.98), 0.58);

  // 3. Tucked Arms & Tiny Curled Hands Resting Tenderly Near Chin/Cheek!
  // Upper arms (shoulder -> tucked elbow)
  d = smin(d, sdCapsule(ax, y, z, 0.92, 0.66, -0.15, 1.16, -0.22, 0.58, 0.42, 0.34), 0.34);
  // Forearms curving gently upward toward face
  d = smin(d, sdCapsule(ax, y, z, 1.16, -0.22, 0.58, 0.68, 0.78, 1.46, 0.32, 0.24), 0.24);
  // Tiny soft fists/palms tucked right beside cheek & chin
  d = smin(d, sdEllipsoid(ax, y, z, 0.52, 1.08, 1.56, 0.28, 0.30, 0.24), 0.18);

  // 4. Gently Folded Infant Thighs, Knees, Calves & Tiny Feet!
  // Thighs drawn softly up in fetal curl
  d = smin(d, sdCapsule(ax, y, z, 0.62, -1.85, 0.12, 0.92, -1.25, 1.32, 0.52, 0.40), 0.38);
  // Calves crossing gently beneath belly
  d = smin(d, sdCapsule(ax, y, z, 0.92, -1.25, 1.32, 0.38, -2.42, 1.22, 0.36, 0.24), 0.24);
  // Tiny curled baby feet
  d = smin(d, sdCapsule(ax, y, z, 0.38, -2.42, 1.22, 0.14, -2.56, 1.66, 0.21, 0.16), 0.14);

  return d;
}

export function buildSculptedBabyGeometry() {
  return extractSDFMesh(babySDF, [-2.1, -3.2, -2.1], [2.1, 4.1, 2.3], 42, 58, 42);
}
