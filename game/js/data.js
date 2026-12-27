import * as THREE from '../vendor/three.module.min.js';

export const PLANET_RADIUS = 16.5;

/**
 * Convert latitude/longitude in degrees to a unit Vector3 on the sphere.
 * lat = 90 is +Y (North Pole / Spawn Crown), lat = 0, lon = 0 is +Z (South of spawn facing camera).
 */
export function latLonToDir(latDeg, lonDeg) {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const cosLat = Math.cos(lat);
  return new THREE.Vector3(
    cosLat * Math.sin(lon),
    Math.sin(lat),
    cosLat * Math.cos(lon)
  ).normalize();
}

/**
 * Compute an orthonormal basis (right, up, forward) on the sphere surface at unitDir.
 * `yawRad` rotates the local building heading around `up`.
 */
export function surfaceBasis(unitDir, yawRad = 0) {
  const up = unitDir.clone().normalize();
  const ref = Math.abs(up.y) > 0.92 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  // Project ref onto the tangent plane for local +Z (facing smoothly toward North Pole / Belvedere)
  const forward = ref.clone().addScaledVector(up, -ref.dot(up)).normalize();
  // Strict right-handed basis: right = up x forward => right x up === +forward (det === +1.0 ALWAYS!)
  const right = new THREE.Vector3().crossVectors(up, forward).normalize();
  if (yawRad !== 0) {
    const q = new THREE.Quaternion().setFromAxisAngle(up, yawRad);
    right.applyQuaternion(q);
    forward.applyQuaternion(q);
  }
  const matrix = new THREE.Matrix4().makeBasis(right, up, forward);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(matrix);
  return { right, up, forward, quaternion };
}

/**
 * 7 Iconic Neoclassical-American Landmarks distributed symmetrically across the planetoid
 * so 2-3 sunlit silhouettes always beckon over the curved Super Mario Galaxy horizon.
 */
export const LANDMARKS = [
  {
    id: 'belvedere',
    roman: 'I',
    shortName: 'Belvedere',
    name: 'The Fresco Belvedere',
    subtitle: 'Sunlit Overlook · Start Plaza',
    category: 'Arrival',
    accent: '#c89246',
    lat: 90,
    lon: 0,
    yaw: 0,
    plazaRadius: 4.3,
    colliderRadius: 0.0, // Open sunlit terrace — walkable across the mosaic!
    triggerRadius: 3.1,
    triggerOffset: [0, 0], // Center of spawn terrace (doesn't auto-popup on load; openable anytime)
    autoPopup: false,
    icon: 'belvedere',
    summary: 'Welcome to Aarya Atluri’s miniature neoclassical world — roam the spinning globe with Titan to explore career, climbing, AI research, and home.',
    content: {
      kicker: 'I · Welcome to Atlas',
      title: 'Aarya Atluri’s Mini World',
      lead: 'A sunlit Roman-American planetoid built directly from the impasto oil brushwork of jackdestmanalive.com. Explore six architectural landmarks around the globe with Titan at your heel.',
      heroImage: './textures/aarya-portrait.webp',
      heroCaption: 'Impasto Portrait Study · Corridor of Corinthian Columns',
      stats: [
        { label: 'Landmarks', value: '6 Monuments' },
        { label: 'Companion', value: 'Titan (Pettable!)' },
        { label: 'Collectibles', value: '18 Golden Laurels' }
      ],
      highlights: [
        'Use WASD / Arrow Keys — or click anywhere on the planet — to traverse the curved world as it spins beneath your feet.',
        'Press Space to leap (tap again mid-air for a Mario-Galaxy golden laurel spin!) and Shift to sprint.',
        'Press T or click Titan anytime to call and pet him. Look for his brown plush monkey at Villa Atluri!',
        'Click any monument on the Astrolabe Minimap (bottom-right) to smoothly glide straight there.'
      ],
      actions: [
        { label: 'Return to Full Portfolio', href: '../', external: false }
      ]
    }
  },
  {
    id: 'youtube',
    roman: 'II',
    shortName: 'YouTube',
    name: 'Capitol of Creation',
    subtitle: 'YouTube Office · Career & Engineering',
    category: 'Career',
    accent: '#b6341c',
    lat: 44,
    lon: -146,
    yaw: 0.12,
    plazaRadius: 5.0,
    colliderRadius: 2.75,
    triggerRadius: 2.35,
    triggerOffset: [0, 3.85], // Front marble portico arrival pad facing Belvedere!
    autoPopup: true,
    icon: 'youtube',
    summary: 'Product & ML Software Engineer at YouTube, Founder & CEO at Redacted AI Lab, plus prior roles across IMC, Google, Snap, NVIDIA, AMD & NASA.',
    content: {
      kicker: 'II · Career & Work Ledger',
      title: 'YouTube Office & Career',
      lead: 'Product & ML Software Engineer on YouTube OTT Recommendations in San Bruno — building large-scale video & show ranking systems and Founder & CEO of Redacted AI Lab.',
      heroImage: './textures/capitol-fresco.webp',
      heroCaption: 'Capitol of Creation · Inspired by the Main Fresco Rotunda',
      stats: [
        { label: 'Current Role', value: 'YouTube · ML SWE' },
        { label: 'NFL Sunday Ticket', value: '2.8M+ Paid Subs' },
        { label: 'Venture', value: 'Redacted AI Lab' }
      ],
      timeline: [
        {
          org: 'YouTube',
          role: 'Product & ML Software Engineer · OTT Recommendations',
          period: 'Aug 2024 – Present',
          location: 'San Bruno, CA',
          current: true,
          detail: 'Designing and improving YouTube TV & Primetime channel ML recommendation pipelines (C++/Python); launched NFL Sunday Ticket embargoed video demotion and creator commentary airing recommendations for 2.8M+ paid subscribers.'
        },
        {
          org: 'Redacted AI Lab',
          role: 'Founder & CEO',
          period: 'Sep 2025 – Present',
          location: 'Independent Lab',
          current: true,
          detail: 'Leading research and interactive AI systems — zero-markup frontier model routing, private on-device WebGPU/WASM inference, and formal verification tooling.'
        },
        {
          org: 'IMC Trading',
          role: 'Software Engineer Intern · Equity Options Strategy',
          period: 'Summer 2024',
          location: 'Chicago, IL',
          detail: 'Built low-latency Java/Python trading components computing and distributing options across Hittee Trading Engines.'
        },
        {
          org: 'Google',
          role: 'Software Engineer Intern · Argos Video Accelerator',
          period: 'Summer 2023',
          location: 'Sunnyvale, CA',
          detail: 'Modeled VTMON thermal sensors & CSR firmware throttling for 30,000+ Argos ASIC video transcoder chips; built gRPC thermal event injection testing.'
        },
        {
          org: 'Snap Inc.',
          role: 'Software Engineer Intern · Ads Ranking',
          period: 'Spring 2023',
          location: 'Palo Alto, CA',
          detail: 'Implemented the Cappuccino conversion measurement framework across 37M+ daily ad deployments, saving $350K+/year in compute.'
        },
        {
          org: 'NVIDIA',
          role: 'Software Engineer Intern · Automotive OS',
          period: 'Summer 2022',
          location: 'Santa Clara, CA',
          detail: 'Overhauled Shield TV Tegra Android builds for 50+ engineers, built Omniverse HAL socket injection, and shipped dual-display Android Automotive features to 900K+ users.'
        },
        {
          org: 'AMD',
          role: 'Embedded Software Engineer Intern · OpenBMC',
          period: 'Fall 2021',
          location: 'Santa Clara, CA',
          detail: 'Shipped OpenBMC firmware (+18% datacenter efficiency) and Redfish BIOS verification deployed across 85% of Xilinx servers.'
        },
        {
          org: 'Sock Club & NASA',
          role: 'Software Engineer Intern',
          period: '2020 – 2021',
          location: 'Austin & Houston, TX',
          detail: 'Built GPT-3 SEO pipelines (+3.7K clicks/day) & automated design tooling (saving 4,500 hrs/yr) at Sock Club; researched autonomous Wave Frontier Detector semantic mapping & Azure Kinect calibration at NASA.'
        }
      ],
      actions: [
        { label: 'Full Work Ledger', href: '../#work', external: false },
        { label: 'LinkedIn Profile', href: 'https://www.linkedin.com/in/jackdestmanalive', external: true }
      ]
    }
  },
  {
    id: 'climbing',
    roman: 'III',
    shortName: 'Climbing Gym',
    name: 'The Acropolis Crag',
    subtitle: 'Climbing Gym · Limestone & Athletics',
    category: 'Athletics',
    accent: '#b47428',
    lat: 44,
    lon: 142,
    yaw: -0.14,
    plazaRadius: 5.0,
    colliderRadius: 2.7,
    triggerRadius: 2.35,
    triggerOffset: [0, 3.85],
    autoPopup: true,
    icon: 'climbing',
    summary: 'Sunlit limestone overhangs, dynamic bouldering, chalk-dusted sessions, and the Athlete & Engineer ethos.',
    content: {
      kicker: 'III · Athlete & Bouldering Sanctuary',
      title: 'The Acropolis Climbing Gym',
      lead: 'Carved from real Texas limestone roof texture sampled straight from Aarya’s overhang climb. Climbing is where problem-solving turns physical — reading tension, heel hooks, and micro-crimps under gravity.',
      heroImage: './textures/climbing-hero.webp',
      heroCaption: 'Aarya Atluri pulling through a steep Texas limestone overhang',
      stats: [
        { label: 'Discipline', value: 'Bouldering & Roofs' },
        { label: 'Rock Heritage', value: 'Austin Limestone' },
        { label: 'Ethos', value: 'Athlete & Engineer' }
      ],
      achievements: [
        {
          badge: 'Roof Bouldering',
          title: 'Steep Limestone Overhang Specialist',
          detail: 'Cut-loose tension moves, compression slopers, and high-heel roof sequences on steep Austin karst limestone and sculpted gym overhangs.'
        },
        {
          badge: 'Austin Roots',
          title: 'UT Austin Crag & Gym Progression',
          detail: 'Balancing Computer Engineering at UT Austin with relentless training sessions — applying the same iterative debugging mindset to crux sequences.'
        },
        {
          badge: 'Training Philosophy',
          title: '“HOW TO GET JACKED” Dispatch',
          detail: 'Strength, mobility, finger endurance, and refusing to drop the project on the last move. (Plus Tyler1’s immortal advice on the blog.)'
        },
        {
          badge: 'Crag Kit',
          title: 'Curated Bouldering Gear & Craft',
          detail: 'Kawa Club Aerum 800 down puffer for cold crag approaches, handmade Bulgarian Faza Confession boar-bristle brush, Arc’teryx Kragg bouldering pants & Vibram approach shoes.'
        }
      ],
      actions: [
        { label: 'Read “HOW TO GET JACKED”', href: '../post1.html', external: false },
        { label: 'Climbing Wishlist Kit', href: '../#wishlist', external: false }
      ]
    }
  },
  {
    id: 'lab',
    roman: 'IV',
    shortName: 'Research Lab',
    name: 'Redacted Sanctum',
    subtitle: 'AI Research Lab · Projects & Systems',
    category: 'Projects',
    accent: '#235a8c',
    lat: -10,
    lon: 76,
    yaw: 0.15,
    plazaRadius: 5.0,
    colliderRadius: 2.7,
    triggerRadius: 2.35,
    triggerOffset: [0, 3.85],
    autoPopup: true,
    icon: 'lab',
    summary: 'Home of Redacted AI Lab — explore Freedom AI, Perception, GoonSahur, Iverson ML Model, DisCollectibles, and ServiceIQ.',
    content: {
      kicker: 'IV · Redacted AI Lab & Selected Works',
      title: 'The Research Lab',
      lead: 'An observatory of frontier AI engineering, WebGPU/WASM runtimes, neural simulation, and systems built from first principles.',
      stats: [
        { label: 'Shipped Works', value: '6 Core Systems' },
        { label: 'Freedom AI', value: '0% Markup · 36 Models' },
        { label: 'Verification', value: 'Lean 4 + WASM' }
      ],
      projects: [
        {
          name: 'Freedom AI',
          badge: 'Live · AI',
          image: '../inference/og-card.png',
          href: 'https://jackdestmanalive.com/inference/',
          detail: 'American-built AI chat & isolated Code Studio with frontier open- and closed-source models at raw provider cost (0% margin), free private on-device AI, and Verve WebAssembly cap proofs.'
        },
        {
          name: 'Perception',
          badge: 'Live · Neural',
          image: '../perception/assets/og-card.png',
          href: 'https://jackdestmanalive.com/perception/',
          detail: 'Interactive 3D cortical model & neural simulation estimating how visual brain pathways respond to human facial appearance.'
        },
        {
          name: 'GoonSahur',
          badge: 'iOS · TestFlight',
          image: '../images/goonsahur-promo.jpg',
          href: 'https://testflight.apple.com/join/MPYWAHQB',
          detail: 'Personal iOS focus & phone restriction app designed to build discipline and break compulsive habits.'
        },
        {
          name: 'Iverson Model (2020)',
          badge: 'ML · Sports',
          image: '../images/images.jpg',
          detail: 'Basketball betting odds ML classifier trained on 18.9K match statistics achieving an estimated +11% return edge over Vegas lines.'
        },
        {
          name: 'DisCollectibles (2020)',
          badge: 'Platform',
          image: '../images/img3.png',
          detail: 'Centralized community marketplace and live statistics engine launched across 100+ Discord communities.'
        },
        {
          name: 'ServiceIQ (2020)',
          badge: 'GPT-3 · Slack',
          image: '../images/img4.png',
          detail: 'Early OpenAI GPT-3 Slack workplace assistant automating internal employee support & ticket routing.'
        }
      ],
      actions: [
        { label: 'Launch Freedom AI ↗', href: 'https://jackdestmanalive.com/inference/', external: true },
        { label: 'Launch Perception ↗', href: 'https://jackdestmanalive.com/perception/', external: true }
      ]
    }
  },
  {
    id: 'home',
    roman: 'V',
    shortName: 'My Home',
    name: 'Villa Atluri',
    subtitle: 'Home & Contact · Titan’s Sun Terrace',
    category: 'Contact',
    accent: '#a8371c',
    lat: -10,
    lon: -76,
    yaw: -0.15,
    plazaRadius: 5.0,
    colliderRadius: 2.65,
    triggerRadius: 2.35,
    triggerOffset: [0, 3.85],
    autoPopup: true,
    icon: 'home',
    summary: 'Reach Aarya directly via email, phone, GitHub, LinkedIn, Twitter/X, or Instagram — and visit Titan’s plush monkey on the terrace.',
    content: {
      kicker: 'V · Correspondence & Villa Atluri',
      title: 'My Home & Contact',
      lead: 'Pull up a sunlit marble chair on the courtyard terrace — Titan’s favorite brown plush monkey is resting just outside the portico. Reach out anytime.',
      heroImage: './textures/titan-portrait.webp',
      heroCaption: 'Titan sunbathing in window-pane shadows — loyal guardian of Villa Atluri',
      contacts: [
        { label: 'Email', value: 'aaryaatluri@utexas.edu', href: 'mailto:aaryaatluri@utexas.edu', copy: 'aaryaatluri@utexas.edu' },
        { label: 'Phone', value: '469-992-1234', href: 'tel:4699921234', copy: '469-992-1234' }
      ],
      socials: [
        { label: 'LinkedIn', handle: '/in/jackdestmanalive', href: 'https://www.linkedin.com/in/jackdestmanalive' },
        { label: 'X / Twitter', handle: '@EndorsiVal', href: 'https://twitter.com/EndorsiVal' },
        { label: 'Instagram', handle: '@aarya_atluri', href: 'https://www.instagram.com/aarya_atluri/' },
        { label: 'GitHub', handle: '@EndorsiVal', href: 'https://github.com/EndorsiVal' }
      ],
      quote: {
        label: 'Current Fav Quote',
        text: '“Fuck you, Watch this”',
        cite: '— Jeremy Allen White in ‘The Bear’'
      }
    }
  },
  {
    id: 'arena',
    roman: 'VI',
    shortName: 'Amphitheater',
    name: 'Longhorn Amphitheater',
    subtitle: 'About · UT Austin, Hoops & Music',
    category: 'About',
    accent: '#bf6522',
    lat: 16,
    lon: 0,
    yaw: 0.0,
    plazaRadius: 4.9,
    colliderRadius: 2.6,
    triggerRadius: 2.35,
    triggerOffset: [0, 3.8],
    autoPopup: true,
    icon: 'arena',
    summary: 'UT Austin Electrical & Computer Engineering, favorite music rotation, and unapologetic basketball takes.',
    content: {
      kicker: 'VI · About & Cultural Arena',
      title: 'Longhorn Amphitheater',
      lead: 'B.Sc. Electrical & Computer Engineering — The University of Texas at Austin (2024). Athlete, engineer, music obsessive, and passionate hoops debater.',
      heroImage: '../images/IMG.JPG',
      heroCaption: 'Late-night road trips & memories outside the lab',
      stats: [
        { label: 'Alma Mater', value: 'UT Austin · ECE ’24' },
        { label: 'Hoops Pantheon', value: 'Kobe · Rose · Luka · LeBron' },
        { label: 'Soundtrack', value: 'Ye · Frank · Göransson' }
      ],
      highlights: [
        'Music Rotation: Kanye West, Lana Del Rey, Ludwig Göransson, Dominic Fike, Shawn Mendes, and Frank Ocean.',
        'Basketball Pantheon: Kobe Bryant, Derrick Rose, Luka Dončić, and LeBron James (“MJ is terrible btw — and if you think Ja Morant is good, please just block me on platforms”).',
        'Hobbies: Rock climbing steep overhangs, playing video games, reading, building ambitious software, and hanging out with Titan.'
      ],
      actions: [
        { label: 'Read Full Bio', href: '../#intro', external: false },
        { label: 'Read Dispatch I', href: '../post1.html', external: false }
      ]
    }
  },
  {
    id: 'vault',
    roman: 'VII',
    shortName: 'Vault of Grails',
    name: 'The Vault of Grails',
    subtitle: 'Treasury Tholos · Curated Objects',
    category: 'Wishlist',
    accent: '#c89246',
    lat: -82,
    lon: 180,
    yaw: 0.0,
    plazaRadius: 4.8,
    colliderRadius: 2.35,
    triggerRadius: 2.4,
    triggerOffset: [0, 3.65],
    autoPopup: true,
    icon: 'vault',
    summary: 'Antipodal gilded Tholos temple housing Aarya’s curated grails — Omega 007 Spectre, Platinum Blue-Eyes, Benchmade, and climbing craft.',
    content: {
      kicker: 'VII · Antipodal Treasury',
      title: 'The Vault of Grails',
      lead: 'You journeyed all the way to the sunlit underside of the planetoid! Inside this gilded classical Tholos rest Aarya’s favorite curated objects and horological grails.',
      grails: [
        {
          name: 'Omega Seamaster Aqua Terra 007',
          brand: 'Grail · 1 of 15,007',
          image: '../assets/living/wishlist/omega-aqua-terra-007.webp',
          href: 'https://www.omegawatches.com/en-us/world-of-omega/james-bond'
        },
        {
          name: 'Platinum Blue-Eyes White Dragon',
          brand: 'Grail · 1 of 1,000',
          image: '../assets/living/wishlist/platinum-blue-eyes.webp',
          href: 'https://www.yugioh-card.com/en/products/ms_bewd_platinum/'
        },
        {
          name: 'Benchmade 537GY-1 Bailout®',
          brand: 'Tactical · Oregon',
          image: '../assets/living/wishlist/benchmade-bailout.webp',
          href: 'https://www.benchmade.com/collections/tactical'
        },
        {
          name: 'Kawa Club Aerum 800 Puffer',
          brand: 'Climbing · 800 Fill',
          image: '../assets/living/wishlist/kawa-aerum-puffer.webp',
          href: 'https://kawa.club/products/aerum-800-down-jacket-black'
        },
        {
          name: 'Faza Confession Brush',
          brand: 'Handmade · Crag',
          image: '../assets/living/wishlist/faza-confession-brush.webp',
          href: 'https://fazabrushes.com/products/confession-beech-wood'
        },
        {
          name: 'Arc’teryx Kragg Approach Shoes',
          brand: 'Approach · Vibram',
          image: '../assets/living/wishlist/arcteryx-kragg-shoes.webp',
          href: 'https://arcteryx.com/us/en/shop/mens/kragg-shoe-0078'
        }
      ],
      actions: [
        { label: 'View Complete Wishlist', href: '../#wishlist', external: false }
      ]
    }
  }
];

// Precompute unit normal vectors, local bases, and trigger surface directions for every landmark
for (const lm of LANDMARKS) {
  lm.dir = latLonToDir(lm.lat, lm.lon);
  lm.basis = surfaceBasis(lm.dir, lm.yaw);
  // Compute world-in-planet trigger unit direction (front arrival pad)
  const [ox, oz] = lm.triggerOffset;
  const triggerPos = lm.dir.clone().multiplyScalar(PLANET_RADIUS)
    .addScaledVector(lm.basis.right, ox)
    .addScaledVector(lm.basis.forward, oz);
  lm.triggerDir = triggerPos.normalize();
  lm.plazaAngle = lm.plazaRadius / PLANET_RADIUS;
  lm.colliderAngle = lm.colliderRadius / PLANET_RADIUS;
  lm.triggerAngle = lm.triggerRadius / PLANET_RADIUS;
}

/**
 * Scenic Roman travertine road connections between landmarks (pairs of landmark indices).
 * Used both by the terrain shader (cobbled golden paths!) and the Astrolabe Minimap.
 */
export const ROAD_EDGES = [
  ['belvedere', 'youtube'],
  ['belvedere', 'climbing'],
  ['youtube', 'climbing'],
  ['youtube', 'home'],
  ['climbing', 'lab'],
  ['lab', 'arena'],
  ['home', 'arena'],
  ['youtube', 'arena'],
  ['lab', 'vault'],
  ['home', 'vault'],
  ['lab', 'home']
];

const landmarkById = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));

export const ROAD_SEGMENTS = ROAD_EDGES.map(([aId, bId]) => ({
  a: landmarkById[aId].dir,
  b: landmarkById[bId].dir,
  aId,
  bId
}));

/**
 * Shortest angular distance on the unit sphere from `dir` to the geodesic arc [a, b].
 */
const _abCross = new THREE.Vector3();
const _proj = new THREE.Vector3();
export function distToGeodesicArc(dir, a, b) {
  // Check endpoints first via dot product
  const dotAB = THREE.MathUtils.clamp(a.dot(b), -1, 1);
  const sinAB2 = 1 - dotAB * dotAB;
  if (sinAB2 < 1e-6) return Math.acos(THREE.MathUtils.clamp(dir.dot(a), -1, 1));

  // Project dir onto plane spanned by (a, b): p = alpha*a + beta*b
  const da = dir.dot(a);
  const db = dir.dot(b);
  const alpha = (da - dotAB * db) / sinAB2;
  const beta = (db - dotAB * da) / sinAB2;

  if (alpha >= 0 && beta >= 0) {
    // Closest point lies strictly on the great circle arc!
    _abCross.crossVectors(a, b).normalize();
    const sinDist = Math.abs(dir.dot(_abCross));
    return Math.asin(THREE.MathUtils.clamp(sinDist, 0, 1));
  }
  const maxDot = Math.max(da, db);
  return Math.acos(THREE.MathUtils.clamp(maxDot, -1, 1));
}

/**
 * 6 Iconic Super Mario Galaxy Circular Floral Gardens placed on scenic emerald hillsides
 * between roads & landmarks (e.g. golden-yellow hearts ringed by purple-violet blossoms,
 * and lavender hearts ringed by ivory daisies — direct visual homage to Mario Galaxy!).
 */
export const FLOWER_GARDENS = [
  { lat: 64, lon: -178, radius: 0.21, palette: 'gold-purple' },
  { lat: 62, lon: -88,  radius: 0.19, palette: 'purple-white' },
  { lat: 62, lon: 88,   radius: 0.19, palette: 'gold-purple' },
  { lat: 18, lon: -135, radius: 0.20, palette: 'purple-white' },
  { lat: 18, lon: 132,  radius: 0.20, palette: 'gold-purple' },
  { lat: -44, lon: 18,  radius: 0.21, palette: 'gold-purple' }
].map((g) => ({ ...g, dir: latLonToDir(g.lat, g.lon) }));

/**
 * Evaluate whether `dir` falls inside one of our iconic circular Mario-Galaxy flower gardens.
 * Returns { inGarden, core, ring, palette } where core=1 in center, ring=1 on outer floral border.
 */
export function getFlowerGardenInfo(dir) {
  for (let i = 0; i < FLOWER_GARDENS.length; i++) {
    const g = FLOWER_GARDENS[i];
    const ang = Math.acos(THREE.MathUtils.clamp(dir.dot(g.dir), -1, 1));
    if (ang < g.radius) {
      const t = ang / g.radius; // 0 at center -> 1 at rim
      return {
        inGarden: true,
        t,
        isRing: t > 0.64,
        palette: g.palette,
        strength: 1 - t * t * (3 - 2 * t)
      };
    }
  }
  return { inGarden: false, t: 1, isRing: false, palette: 'gold-purple', strength: 0 };
}

/**
 * Smooth deterministic terrain elevation offset at any unit direction on the planetoid.
 * Gently rolling sunlit Tuscan/Mario-Galaxy hills, seamlessly flattened to 0.0 inside
 * every landmark's plaza so buildings sit flush with zero floating seams.
 */
export function getTerrainInfo(dir) {
  const x = dir.x;
  const y = dir.y;
  const z = dir.z;

  // Compute nearest plaza blend factor (1 = inside plaza, 0 = outside)
  let plazaMask = 0;
  let cragMask = 0;
  for (let i = 0; i < LANDMARKS.length; i++) {
    const lm = LANDMARKS[i];
    const ang = Math.acos(THREE.MathUtils.clamp(dir.dot(lm.dir), -1, 1));
    const inner = lm.plazaAngle * 0.78;
    const outer = lm.plazaAngle * 1.32;
    if (ang < outer) {
      const t = THREE.MathUtils.clamp((ang - inner) / (outer - inner), 0, 1);
      const s = 1 - t * t * (3 - 2 * t);
      if (s > plazaMask) plazaMask = s;
    }
    if (lm.id === 'climbing') {
      const cInner = lm.plazaAngle * 0.9;
      const cOuter = lm.plazaAngle * 2.05;
      if (ang < cOuter) {
        const ct = THREE.MathUtils.clamp((ang - cInner) / (cOuter - cInner), 0, 1);
        cragMask = 1 - ct * ct * (3 - 2 * ct);
      }
    }
  }

  // Compute nearest road mask
  let roadMask = 0;
  const roadHalfWidth = 0.052;
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const seg = ROAD_SEGMENTS[i];
    const d = distToGeodesicArc(dir, seg.a, seg.b);
    if (d < roadHalfWidth * 1.45) {
      const t = THREE.MathUtils.clamp((d - roadHalfWidth * 0.55) / (roadHalfWidth * 0.9), 0, 1);
      const s = 1 - t * t * (3 - 2 * t);
      if (s > roadMask) roadMask = s;
    }
  }

  // Organic rolling hills using layered 3D trigonometric harmonics (100% seamless on S^2!)
  const h1 = Math.sin(x * 3.4 + z * 2.2) * Math.cos(y * 3.1 - x * 1.7);
  const h2 = Math.sin(y * 6.2 + z * 5.4) * Math.sin(x * 5.8 - y * 3.3);
  const h3 = Math.cos(x * 10.5 - z * 9.8 + y * 7.2);
  const rawHill = (h1 * 0.44 + h2 * 0.16 + h3 * 0.05);

  const flatten = Math.max(plazaMask, roadMask * 0.55);
  const height = rawHill * (1 - flatten);

  const garden = getFlowerGardenInfo(dir);
  const flowerMask = (garden.inGarden ? 1.0 : 0.0) * (1 - plazaMask) * (1 - roadMask);

  return {
    height,
    plazaMask,
    roadMask,
    cragMask,
    flowerMask,
    garden
  };
}

export function getSurfaceRadius(dir) {
  return PLANET_RADIUS + getTerrainInfo(dir).height;
}

/**
 * 18 Collectible Golden Laurels (Mario Galaxy Star-Bit homage!) arranged gracefully
 * along scenic road arcs and landmark overlooks around the entire globe.
 */
export function buildLaurelPositions() {
  const spots = [];
  // 11 road midpoint laurels (floating at a joyful jumpable arc height above each Roman road!)
  ROAD_SEGMENTS.forEach((seg, idx) => {
    const mid = seg.a.clone().add(seg.b).normalize();
    spots.push({
      id: `laurel-road-${idx}`,
      dir: mid,
      altitude: 1.05 + (idx % 2) * 0.35
    });
  });
  // 7 scenic hilltop/landmark perimeter laurels
  const extraCoords = [
    [60, -14],
    [56, 28],
    [48, -110],
    [42, 122],
    [-46, 52],
    [-48, -48],
    [-54, 175]
  ];
  extraCoords.forEach(([lat, lon], idx) => {
    spots.push({
      id: `laurel-hill-${idx}`,
      dir: latLonToDir(lat, lon),
      altitude: 1.15
    });
  });
  return spots;
}

/**
 * Three lighting/sky atmospheres echoing jackdestmanalive.com's Golden / Aegean / Nocturne toggle.
 */
export const ATMOSPHERES = {
  golden: {
    id: 'golden',
    label: 'Golden',
    skyTint: new THREE.Color('#ffffff'),
    skyExposure: 1.02,
    sunColor: new THREE.Color('#ffe2a8'),
    sunIntensity: 2.18,
    hemiSky: new THREE.Color('#74beff'),
    hemiGround: new THREE.Color('#9a6e34'),
    hemiIntensity: 0.78,
    rimColor: new THREE.Color('#40b8ff'),
    rimGold: new THREE.Color('#ffda82'),
    rimStrength: 0.86,
    fogColor: new THREE.Color('#4a8ec8'),
    windowEmissive: 0.48,
    starOpacity: 0.30,
    sunGlowAlpha: 0.90
  },
  aegean: {
    id: 'aegean',
    label: 'Aegean',
    skyTint: new THREE.Color('#d2ebff'),
    skyExposure: 1.08,
    sunColor: new THREE.Color('#fff7e4'),
    sunIntensity: 2.28,
    hemiSky: new THREE.Color('#86ccff'),
    hemiGround: new THREE.Color('#6a9858'),
    hemiIntensity: 0.88,
    rimColor: new THREE.Color('#3ec8ff'),
    rimGold: new THREE.Color('#edf7ff'),
    rimStrength: 0.90,
    fogColor: new THREE.Color('#3c8ed6'),
    windowEmissive: 0.22,
    starOpacity: 0.16,
    sunGlowAlpha: 0.78
  },
  nocturne: {
    id: 'nocturne',
    label: 'Nocturne',
    skyTint: new THREE.Color('#3b5682'),
    skyExposure: 0.52,
    sunColor: new THREE.Color('#ffd08c'),
    sunIntensity: 1.25,
    hemiSky: new THREE.Color('#325088'),
    hemiGround: new THREE.Color('#2a2326'),
    hemiIntensity: 0.85,
    rimColor: new THREE.Color('#5b9cff'),
    rimGold: new THREE.Color('#ffb860'),
    rimStrength: 1.05,
    fogColor: new THREE.Color('#132444'),
    windowEmissive: 1.95,
    starOpacity: 0.95,
    sunGlowAlpha: 0.28
  }
};
