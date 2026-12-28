import * as THREE from '../vendor/three-bundle.js';

/**
 * LIFE — Open Organic Labyrinth Topology, Continuous Smooth-Min SDF & Biome Engine
 *
 * Defines a spacious 13-chamber branching 3D biological cavern network inspired by
 * microscopic lumen-lit organic architecture:
 *   Biome 0: The Dawn Basin          (slate-teal shadows + blazing peach-gold sunrise vistas)
 *   Biome 1: Fenestrated Cathedrals  (deep crimson/coral SSS tissue + golden orb vaults)
 *   Biome 2: The Cilia Gorge         (frost-pearl cilia cliffs + rose-magenta webs + amber shafts)
 *   Biome 3: Sanctuary of the Ovum   (cathedral rose-gold radiance + opalescent crystal light)
 */

export const BIOMES = [
  {
    id: 0,
    roman: 'I',
    name: 'The Dawn Basin',
    whisper: 'One among millions. Follow the warm light.',
    fogColor: new THREE.Color('#140d13'),
    fogDensity: 0.0082,
    skyZenith: new THREE.Color('#09121a'),
    skyHorizon: new THREE.Color('#9c3c1e'),
    skyGlow: new THREE.Color('#f59a42'),
    tissueBase: new THREE.Color('#131b21'),
    tissueMid: new THREE.Color('#3b2024'),
    tissueSSS: new THREE.Color('#d95b2b'),
    ambientColor: new THREE.Color('#273542'),
    keyColor: new THREE.Color('#eb8f46'),
    rimColor: new THREE.Color('#2fd9cf'),
    causticColor: new THREE.Color('#e89448'),
    ciliaBase: new THREE.Color('#10191f'),
    ciliaTip: new THREE.Color('#47a89f'),
    heartbeatGain: 0.22
  },
  {
    id: 1,
    roman: 'II',
    name: 'The Fenestrated Cathedrals',
    whisper: 'Weave through living arches. Gather golden essence.',
    fogColor: new THREE.Color('#17080d'),
    fogDensity: 0.0088,
    skyZenith: new THREE.Color('#12050a'),
    skyHorizon: new THREE.Color('#8f242c'),
    skyGlow: new THREE.Color('#eb7b38'),
    tissueBase: new THREE.Color('#210a10'),
    tissueMid: new THREE.Color('#571922'),
    tissueSSS: new THREE.Color('#d94642'),
    ambientColor: new THREE.Color('#3b1822'),
    keyColor: new THREE.Color('#e0783c'),
    rimColor: new THREE.Color('#f07f5e'),
    causticColor: new THREE.Color('#e08445'),
    ciliaBase: new THREE.Color('#1f0b10'),
    ciliaTip: new THREE.Color('#b85b4e'),
    heartbeatGain: 0.42
  },
  {
    id: 2,
    roman: 'III',
    name: 'The Cilia Gorge',
    whisper: 'The swarm fades behind you. Ride the luminous currents.',
    fogColor: new THREE.Color('#130a12'),
    fogDensity: 0.0085,
    skyZenith: new THREE.Color('#0d0814'),
    skyHorizon: new THREE.Color('#992d38'),
    skyGlow: new THREE.Color('#f09c48'),
    tissueBase: new THREE.Color('#1c1018'),
    tissueMid: new THREE.Color('#4d1c2a'),
    tissueSSS: new THREE.Color('#d65445'),
    ambientColor: new THREE.Color('#382c3d'),
    keyColor: new THREE.Color('#eb9749'),
    rimColor: new THREE.Color('#78ccc7'),
    causticColor: new THREE.Color('#eda45c'),
    ciliaBase: new THREE.Color('#211e26'),
    ciliaTip: new THREE.Color('#9ec4c2'),
    heartbeatGain: 0.68
  },
  {
    id: 3,
    roman: 'IV',
    name: 'Sanctuary of the Ovum',
    whisper: 'Only you remain.',
    fogColor: new THREE.Color('#1d0c10'),
    fogDensity: 0.0056,
    skyZenith: new THREE.Color('#1a0a10'),
    skyHorizon: new THREE.Color('#a64d32'),
    skyGlow: new THREE.Color('#f5ba67'),
    tissueBase: new THREE.Color('#2b1116'),
    tissueMid: new THREE.Color('#6b2928'),
    tissueSSS: new THREE.Color('#e68255'),
    ambientColor: new THREE.Color('#522c2a'),
    keyColor: new THREE.Color('#f0a856'),
    rimColor: new THREE.Color('#f5cc8c'),
    causticColor: new THREE.Color('#f0b569'),
    ciliaBase: new THREE.Color('#2e1518'),
    ciliaTip: new THREE.Color('#cfa07a'),
    heartbeatGain: 1.0
  }
];

export const CHAMBERS = [
  { id: 0,  name: 'Dawn Basin',            biome: 0, pos: [0, 0, 0],       rad: [29, 23, 32], skylight: true,  lightIntensity: 2.2 },
  { id: 1,  name: 'First Threshold',       biome: 0, pos: [4, 2, -54],     rad: [25, 21, 27], skylight: true,  lightIntensity: 1.8 },
  { id: 2,  name: 'Upper Sunlit Vault',    biome: 1, pos: [-35, 13, -104], rad: [26, 21, 28], skylight: true,  lightIntensity: 2.1 },
  { id: 3,  name: 'Central Coral Nave',    biome: 1, pos: [4, 0, -108],    rad: [27, 22, 29], skylight: false, lightIntensity: 1.3 },
  { id: 4,  name: 'Lower Luminous Grotto', biome: 1, pos: [42, -9, -100],  rad: [25, 20, 27], skylight: false, lightIntensity: 1.5 },
  { id: 5,  name: 'The Crimson Atrium',    biome: 1, pos: [2, 4, -162],    rad: [39, 29, 35], skylight: true,  lightIntensity: 2.4 },
  { id: 6,  name: 'Amber Resonance Cove',  biome: 1, pos: [-54, -3, -176], rad: [23, 19, 24], skylight: true,  lightIntensity: 2.0 },
  { id: 7,  name: 'West Cilia Gorge',      biome: 2, pos: [-31, 8, -222],  rad: [27, 23, 30], skylight: true,  lightIntensity: 2.0 },
  { id: 8,  name: 'East Fibrin Cloister',  biome: 2, pos: [38, 2, -216],   rad: [26, 22, 28], skylight: false, lightIntensity: 1.4 },
  { id: 9,  name: 'Resonant Archway',      biome: 2, pos: [27, 11, -264],  rad: [25, 21, 27], skylight: true,  lightIntensity: 1.9 },
  { id: 10, name: 'The Luminous Straits',  biome: 2, pos: [0, 8, -284],    rad: [31, 25, 29], skylight: true,  lightIntensity: 2.3 },
  { id: 11, name: 'The Veil Threshold',    biome: 3, pos: [0, 11, -326],   rad: [23, 20, 23], skylight: true,  lightIntensity: 2.0 },
  { id: 12, name: 'Sanctuary of the Ovum', biome: 3, pos: [0, 14, -388],   rad: [56, 46, 56], skylight: true,  lightIntensity: 3.4 }
];

// Bidirectional connected passages forming a rich, open, explorable 3D labyrinth
// radius is generous (11.5 - 16.5) so swimming feels airy and never cramped
export const CORRIDORS = [
  { from: 0,  to: 1,  radius: 15.0, arch: true,  current: 1.0,  veil: false },
  { from: 1,  to: 2,  radius: 13.0, arch: true,  current: 0.7,  veil: false },
  { from: 1,  to: 3,  radius: 14.0, arch: false, current: 0.6,  veil: true  },
  { from: 1,  to: 4,  radius: 13.0, arch: true,  current: 0.8,  veil: false },
  { from: 2,  to: 3,  radius: 11.5, arch: true,  current: 0.0,  veil: false },
  { from: 3,  to: 4,  radius: 11.5, arch: true,  current: 0.0,  veil: false },
  { from: 2,  to: 5,  radius: 13.5, arch: true,  current: 0.85, veil: false },
  { from: 3,  to: 5,  radius: 14.0, arch: false, current: 0.7,  veil: true  },
  { from: 4,  to: 5,  radius: 13.5, arch: true,  current: 0.85, veil: false },
  { from: 5,  to: 6,  radius: 12.5, arch: true,  current: 0.4,  veil: false },
  { from: 6,  to: 7,  radius: 12.0, arch: true,  current: 1.15, veil: false },
  { from: 5,  to: 7,  radius: 14.0, arch: true,  current: 0.75, veil: false },
  { from: 5,  to: 8,  radius: 13.5, arch: false, current: 0.7,  veil: true  },
  { from: 7,  to: 9,  radius: 11.8, arch: true,  current: 0.4,  veil: false },
  { from: 8,  to: 9,  radius: 13.5, arch: false, current: 1.05, veil: true  },
  { from: 7,  to: 10, radius: 14.5, arch: true,  current: 0.9,  veil: false },
  { from: 9,  to: 10, radius: 14.0, arch: true,  current: 0.95, veil: false },
  { from: 10, to: 11, radius: 14.5, arch: true,  current: 1.25, veil: false },
  { from: 11, to: 12, radius: 16.5, arch: true,  current: 0.65, veil: true  }
];

export const SPAWN_POINT = new THREE.Vector3(0, -1, 18);
export const OVUM_CENTER = new THREE.Vector3(0, 14, -390);
export const OVUM_RADIUS = 12.4;
export const SANCTUARY_CHAMBER_ID = 12;

// Precomputed vector objects for fast SDF sampling
const chamberVecs = CHAMBERS.map((c) => ({
  id: c.id,
  biome: c.biome,
  pos: new THREE.Vector3(...c.pos),
  rad: new THREE.Vector3(...c.rad),
  minRad: Math.min(...c.rad),
  maxRad: Math.max(...c.rad),
  skylight: c.skylight
}));

const corridorData = CORRIDORS.map((cor, index) => {
  const a = chamberVecs[cor.from].pos.clone();
  const b = chamberVecs[cor.to].pos.clone();
  const ab = b.clone().sub(a);
  const lenSq = ab.lengthSq();
  const dir = ab.clone().normalize();
  const mid = a.clone().addScaledVector(ab, 0.5);
  return {
    ...cor,
    index,
    a,
    b,
    ab,
    lenSq,
    len: Math.sqrt(lenSq),
    dir,
    mid
  };
});

// Precompute shortest-path next hop toward Sanctuary (Chamber 12) via Dijkstra
const adjacency = CHAMBERS.map(() => []);
for (const cor of corridorData) {
  adjacency[cor.from].push({ to: cor.to, dist: cor.len, cor });
  adjacency[cor.to].push({ to: cor.from, dist: cor.len, cor });
}

const distToGoal = new Array(CHAMBERS.length).fill(Infinity);
const nextHopTowardGoal = new Array(CHAMBERS.length).fill(SANCTUARY_CHAMBER_ID);
distToGoal[SANCTUARY_CHAMBER_ID] = 0;

{
  const visited = new Array(CHAMBERS.length).fill(false);
  for (let iter = 0; iter < CHAMBERS.length; iter++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < CHAMBERS.length; i++) {
      if (!visited[i] && distToGoal[i] < best) {
        best = distToGoal[i];
        u = i;
      }
    }
    if (u === -1) break;
    visited[u] = true;
    for (const edge of adjacency[u]) {
      const nd = distToGoal[u] + edge.dist;
      if (nd < distToGoal[edge.to]) {
        distToGoal[edge.to] = nd;
        nextHopTowardGoal[edge.to] = u;
      }
    }
  }
}

export function getCorridorList() {
  return corridorData;
}

export function getChamberList() {
  return chamberVecs;
}

/**
 * Polynomial smooth minimum (smin) — fuses ellipsoidal chambers and capsule corridors
 * into continuous, velvety biological arches with zero sharp edges.
 */
function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/**
 * Signed distance to the interior navigable air-space of the organic labyrinth.
 *   d < 0  => strictly INSIDE open fluid space (more negative = deeper inside)
 *   d == 0 => exact organic cavern tissue wall boundary
 *   d > 0  => inside solid tissue outside the cavern
 *
 * Includes subtle multi-frequency organic undulation so walls feel alive & sculptural.
 */
export function sampleWorldSDF(x, y, z, includeOrganicNoise = true) {
  let d = 1e6;
  const smoothK = 9.5;

  // 1. Ellipsoidal chambers
  for (let i = 0; i < chamberVecs.length; i++) {
    const c = chamberVecs[i];
    const dx = x - c.pos.x;
    const dy = y - c.pos.y;
    const dz = z - c.pos.z;
    // Fast bounding skip when far away
    const roughSq = dx * dx + dy * dy + dz * dz;
    const maxBound = c.maxRad + 26;
    if (roughSq > maxBound * maxBound && d < 20) continue;

    const nx = dx / c.rad.x;
    const ny = dy / c.rad.y;
    const nz = dz / c.rad.z;
    const k0 = Math.sqrt(nx * nx + ny * ny + nz * nz);
    let cd;
    if (k0 < 1e-5) {
      cd = -c.minRad;
    } else {
      const mx = nx / c.rad.x;
      const my = ny / c.rad.y;
      const mz = nz / c.rad.z;
      const k1 = Math.sqrt(mx * mx + my * my + mz * mz);
      cd = (k0 * (k0 - 1.0)) / k1;
    }
    d = smin(d, cd, smoothK);
  }

  // 2. Smooth organic capsule corridors connecting chambers
  for (let i = 0; i < corridorData.length; i++) {
    const cor = corridorData[i];
    const px = x - cor.a.x;
    const py = y - cor.a.y;
    const pz = z - cor.a.z;
    let t = (px * cor.ab.x + py * cor.ab.y + pz * cor.ab.z) / cor.lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;

    const cx = cor.a.x + cor.ab.x * t;
    const cy = cor.a.y + cor.ab.y * t;
    const cz = cor.a.z + cor.ab.z * t;

    const dx = x - cx;
    const dy = y - cy;
    const dz = z - cz;
    // Slight organic vertical oval cross-section (wider horizontally, arched overhead)
    const dist = Math.sqrt(dx * dx + dy * dy * 1.15 + dz * dz) - cor.radius;
    d = smin(d, dist, smoothK);
  }

  // 3. Subtle organic biological ridges & undulation (never blocks passages!)
  if (includeOrganicNoise && d > -14) {
    const ridge =
      Math.sin(x * 0.11 + z * 0.08) * Math.cos(y * 0.14 - z * 0.06) * 1.45 +
      Math.sin(x * 0.23 - y * 0.19 + z * 0.21) * 0.55;
    d += ridge;
  }

  return d;
}

/**
 * Computes outward wall normal (pointing FROM open fluid TOWARD solid wall).
 * Negate this vector to get the inward-pointing push normal back into open space.
 */
export function sampleWorldNormal(x, y, z, out = new THREE.Vector3()) {
  const eps = 0.45;
  const gx = sampleWorldSDF(x + eps, y, z) - sampleWorldSDF(x - eps, y, z);
  const gy = sampleWorldSDF(x, y + eps, z) - sampleWorldSDF(x, y - eps, z);
  const gz = sampleWorldSDF(x, y, z + eps) - sampleWorldSDF(x, y, z - eps);
  out.set(gx, gy, gz);
  const len = out.length();
  if (len > 1e-5) out.divideScalar(len);
  else out.set(0, 1, 0);
  return out;
}

/**
 * Returns the nearest chamber object and smooth blended biome weights at any world position.
 */
export function getNearestChamber(pos) {
  let best = chamberVecs[0];
  let bestMetric = Infinity;
  for (let i = 0; i < chamberVecs.length; i++) {
    const c = chamberVecs[i];
    const d = pos.distanceTo(c.pos) / c.maxRad;
    if (d < bestMetric) {
      bestMetric = d;
      best = c;
    }
  }
  return best;
}

export function sampleBiomeAtmosphere(pos, out) {
  // Smooth inverse-distance weighted blend across nearby chambers
  const weights = [0, 0, 0, 0];
  let totalW = 0;

  for (let i = 0; i < chamberVecs.length; i++) {
    const c = chamberVecs[i];
    const dist = Math.max(1.0, pos.distanceTo(c.pos) - c.minRad * 0.45);
    const w = 1.0 / (dist * dist + 140.0);
    weights[c.biome] += w;
    totalW += w;
  }

  // Emphasize Sanctuary radiance strongly once inside Chamber 12
  const distOvum = pos.distanceTo(OVUM_CENTER);
  if (distOvum < 62) {
    const sanctuaryBoost = Math.pow(1.0 - distOvum / 62, 1.4) * 0.045;
    weights[3] += sanctuaryBoost;
    totalW += sanctuaryBoost;
  }

  for (let b = 0; b < 4; b++) weights[b] /= totalW;

  const blendColor = (prop, target) => {
    target.setRGB(0, 0, 0);
    for (let b = 0; b < 4; b++) {
      const col = BIOMES[b][prop];
      target.r += col.r * weights[b];
      target.g += col.g * weights[b];
      target.b += col.b * weights[b];
    }
    return target;
  };

  blendColor('fogColor', out.fogColor);
  blendColor('skyZenith', out.skyZenith);
  blendColor('skyHorizon', out.skyHorizon);
  blendColor('skyGlow', out.skyGlow);
  blendColor('tissueBase', out.tissueBase);
  blendColor('tissueMid', out.tissueMid);
  blendColor('tissueSSS', out.tissueSSS);
  blendColor('ambientColor', out.ambientColor);
  blendColor('keyColor', out.keyColor);
  blendColor('rimColor', out.rimColor);
  blendColor('causticColor', out.causticColor);
  blendColor('ciliaBase', out.ciliaBase);
  blendColor('ciliaTip', out.ciliaTip);

  out.fogDensity = 0;
  out.heartbeatGain = 0;
  let dominantBiome = 0;
  let maxW = -1;
  for (let b = 0; b < 4; b++) {
    out.fogDensity += BIOMES[b].fogDensity * weights[b];
    out.heartbeatGain += BIOMES[b].heartbeatGain * weights[b];
    if (weights[b] > maxW) {
      maxW = weights[b];
      dominantBiome = b;
    }
  }
  out.dominantBiome = dominantBiome;
  return out;
}

/**
 * Samples the biological fluid current vector at position `pos`.
 * Currents gently carry the player along key labyrinth corridors toward the Egg,
 * creating tactile flow sensations like surfing warm underwater currents.
 */
export function sampleFlowCurrent(pos, time, out = new THREE.Vector3()) {
  out.set(0, 0, 0);
  for (let i = 0; i < corridorData.length; i++) {
    const cor = corridorData[i];
    if (cor.current <= 0.01) continue;
    const px = pos.x - cor.a.x;
    const py = pos.y - cor.a.y;
    const pz = pos.z - cor.a.z;
    const t = (px * cor.ab.x + py * cor.ab.y + pz * cor.ab.z) / cor.lenSq;
    if (t < -0.15 || t > 1.15) continue;
    const tc = Math.max(0, Math.min(1, t));
    const cx = cor.a.x + cor.ab.x * tc;
    const cy = cor.a.y + cor.ab.y * tc;
    const cz = cor.a.z + cor.ab.z * tc;
    const dx = pos.x - cx;
    const dy = pos.y - cy;
    const dz = pos.z - cz;
    const radialDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const influence = Math.max(0, 1.0 - radialDist / (cor.radius * 0.92));
    if (influence > 0) {
      const strength = influence * influence * cor.current * 4.2;
      out.addScaledVector(cor.dir, strength);
      // Gentle helical swirl inside fast straits
      if (cor.from === 10 && cor.to === 11) {
        const swirlAngle = time * 1.4 + tc * 6.0;
        out.x += Math.cos(swirlAngle) * influence * 1.5;
        out.y += Math.sin(swirlAngle) * influence * 1.5;
      }
    }
  }

  // Gentle organic background micro-drift
  out.x += Math.sin(pos.z * 0.03 + time * 0.4) * 0.35;
  out.y += Math.cos(pos.x * 0.04 + time * 0.35) * 0.25;
  return out;
}

/**
 * Builds a smooth Catmull-Rom 3D chemotaxis guidance curve from any point `pos`
 * along the shortest connected labyrinth graph path toward the Egg!
 */
export function buildChemotaxisPath(startPos, maxWaypoints = 5) {
  const nearest = getNearestChamber(startPos);
  const points = [startPos.clone()];
  let curr = nearest.id;

  // If already close to the sanctuary, head straight to the Ovum
  if (curr === SANCTUARY_CHAMBER_ID) {
    const mid = startPos.clone().lerp(OVUM_CENTER, 0.5);
    mid.y += 2.2;
    points.push(mid, OVUM_CENTER.clone());
    return new THREE.CatmullRomCurve3(points);
  }

  // Decide whether to go through nearest center or directly to next hop
  const next0 = nextHopTowardGoal[curr];
  const nextVec = chamberVecs[next0].pos;
  const distToNext = startPos.distanceTo(nextVec);
  const currToNext = chamberVecs[curr].pos.distanceTo(nextVec);
  if (distToNext > currToNext * 0.72) {
    points.push(chamberVecs[curr].pos.clone());
  }

  let steps = 0;
  while (curr !== SANCTUARY_CHAMBER_ID && steps < maxWaypoints) {
    const nxt = nextHopTowardGoal[curr];
    points.push(chamberVecs[nxt].pos.clone());
    curr = nxt;
    steps++;
  }
  if (curr === SANCTUARY_CHAMBER_ID) {
    points.push(OVUM_CENTER.clone());
  }

  // Ensure at least 3 points for Catmull-Rom stability
  if (points.length === 2) {
    points.splice(1, 0, points[0].clone().lerp(points[1], 0.5));
  }
  return new THREE.CatmullRomCurve3(points);
}

/**
 * Generates curated locations for gameplay landmarks & interactive micro-elements:
 * - Golden Glucose / ATP Resonance Orbs (clusters along currents & alcoves)
 * - Breakable Translucent Fibrin Veils (dramatic radial crimson webs across key corridors)
 * - Patrolling Iridescent Immune Sentinels (Jellyfish macrophages)
 * - Shimmering Acidic Mist Pockets (gentle amber-emerald vents to weave around)
 * - Friendly Fellow Swimmers (trapped in webs or resting in side grottos)
 */
export function generateLabyrinthFeatures() {
  const glucoseOrbs = [];
  const fibrinVeils = [];
  const sentinels = [];
  const acidVents = [];
  const friendlyPeers = [];

  // Deterministic pseudo-random helper so layout is always artfully balanced
  let seed = 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 1. Golden Glucose Comet Orbs placed gracefully along corridors and glowing chamber clusters
  for (const cor of corridorData) {
    const count = cor.current >= 0.8 ? 5 : 3;
    for (let k = 0; k < count; k++) {
      const t = 0.2 + (k / Math.max(1, count - 1)) * 0.6;
      const p = cor.a.clone().lerp(cor.b, t);
      p.x += (rand() - 0.5) * 6.5;
      p.y += (rand() - 0.5) * 5.0;
      p.z += (rand() - 0.5) * 4.0;
      glucoseOrbs.push({
        pos: p,
        collected: false,
        phase: rand() * Math.PI * 2,
        scale: 0.72 + rand() * 0.45,
        orbitRadius: 0.9 + rand() * 1.1
      });
    }
  }
  // Lush clusters inside showcase chambers (Dawn Basin, Amber Alcove, Crimson Atrium, Luminous Straits)
  const bonusChambers = [
    { id: 0, count: 6, spread: 13 },
    { id: 2, count: 6, spread: 12 },
    { id: 4, count: 7, spread: 12 },
    { id: 5, count: 9, spread: 19 },
    { id: 6, count: 10, spread: 11 }, // Rich treasure cove!
    { id: 7, count: 6, spread: 13 },
    { id: 10, count: 7, spread: 15 }
  ];
  for (const bc of bonusChambers) {
    const c = chamberVecs[bc.id];
    for (let i = 0; i < bc.count; i++) {
      const a = (i / bc.count) * Math.PI * 2 + rand() * 0.4;
      const r = 3.5 + rand() * bc.spread;
      const p = new THREE.Vector3(
        c.pos.x + Math.cos(a) * r,
        c.pos.y + (rand() - 0.45) * 11,
        c.pos.z + Math.sin(a) * r
      );
      if (sampleWorldSDF(p.x, p.y, p.z) < -3.0) {
        glucoseOrbs.push({
          pos: p,
          collected: false,
          phase: rand() * Math.PI * 2,
          scale: 0.8 + rand() * 0.5,
          orbitRadius: 1.0 + rand() * 1.4
        });
      }
    }
  }

  // 2. Breakable Translucent Fibrin Web Veils on flagged corridors
  for (const cor of corridorData) {
    if (!cor.veil) continue;
    const isFinalVeil = cor.from === 11 && cor.to === 12;
    const t = isFinalVeil ? 0.38 : 0.52;
    const pos = cor.a.clone().lerp(cor.b, t);
    fibrinVeils.push({
      pos,
      normal: cor.dir.clone(),
      radius: cor.radius * (isFinalVeil ? 1.05 : 0.96),
      broken: false,
      breakProgress: 0,
      isFinalVeil
    });
  }

  // 3. Ethereal Jellyfish Immune Sentinels patrolling dramatic intersections
  const sentinelConfigs = [
    { chamber: 3, offset: [0, 3, 2],    patrolRadius: 10.5, speed: 0.42, phase: 0.0, size: 3.1 },
    { chamber: 5, offset: [-12, 6, -4], patrolRadius: 13.5, speed: 0.36, phase: 1.2, size: 3.6 },
    { chamber: 5, offset: [13, -3, 7],  patrolRadius: 12.0, speed: 0.40, phase: 3.8, size: 3.3 },
    { chamber: 7, offset: [3, 4, -3],   patrolRadius: 10.5, speed: 0.44, phase: 2.1, size: 3.2 },
    { chamber: 8, offset: [-2, 2, 0],   patrolRadius: 9.5,  speed: 0.45, phase: 4.5, size: 3.1 },
    { chamber: 10, offset: [-11, 5, -4],patrolRadius: 11.0, speed: 0.48, phase: 0.8, size: 3.5 },
    { chamber: 10, offset: [11, -1, 4], patrolRadius: 11.0, speed: 0.46, phase: 3.9, size: 3.4 }
  ];
  for (const sc of sentinelConfigs) {
    const c = chamberVecs[sc.chamber].pos;
    sentinels.push({
      anchor: new THREE.Vector3(c.x + sc.offset[0], c.y + sc.offset[1], c.z + sc.offset[2]),
      pos: new THREE.Vector3(c.x + sc.offset[0], c.y + sc.offset[1], c.z + sc.offset[2]),
      patrolRadius: sc.patrolRadius,
      speed: sc.speed,
      phase: sc.phase,
      size: sc.size,
      alertness: 0
    });
  }

  // 4. Shimmering Acidic Mist Pockets (organic floor vents to smoothly glide above/around)
  const ventChambers = [
    { chamber: 3, offset: [-9, -11, -6], radius: 7.2 },
    { chamber: 4, offset: [6, -12, -3],  radius: 6.8 },
    { chamber: 5, offset: [2, -17, -8],  radius: 8.5 },
    { chamber: 7, offset: [-6, -12, 2],  radius: 7.5 },
    { chamber: 9, offset: [4, -10, -4],  radius: 7.0 }
  ];
  for (const vc of ventChambers) {
    const c = chamberVecs[vc.chamber].pos;
    acidVents.push({
      pos: new THREE.Vector3(c.x + vc.offset[0], c.y + vc.offset[1], c.z + vc.offset[2]),
      radius: vc.radius,
      phase: rand() * Math.PI * 2
    });
  }

  // 5. Friendly Straggling Fellow Swimmers waiting in grottos/side alcoves
  const peerSpots = [
    { chamber: 2, offset: [4, 2, 0] },
    { chamber: 4, offset: [-5, 1, 2] },
    { chamber: 6, offset: [3, 2, -2] },
    { chamber: 9, offset: [-4, 0, 3] }
  ];
  for (const ps of peerSpots) {
    const c = chamberVecs[ps.chamber].pos;
    friendlyPeers.push({
      pos: new THREE.Vector3(c.x + ps.offset[0], c.y + ps.offset[1], c.z + ps.offset[2]),
      vel: new THREE.Vector3(),
      freed: false,
      phase: rand() * Math.PI * 2
    });
  }

  return { glucoseOrbs, fibrinVeils, sentinels, acidVents, friendlyPeers };
}
