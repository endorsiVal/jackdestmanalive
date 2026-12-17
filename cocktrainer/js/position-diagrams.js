/**
 * CockTrainer — Minimalist Editorial SVG Diagrams
 * Clean continuous-line biomechanical schematics for each position,
 * highlighting pelvic alignment, pillow placement, and force vector.
 */

export function getPositionDiagramSVG(positionId) {
  const wrap = (inner, label) => `
    <svg class="pos-diagram-svg" viewBox="18 10 148 78" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">
      <!-- Baseline mattress / ground -->
      <line x1="20" y1="84" x2="164" y2="84" stroke="currentColor" stroke-opacity="0.18" stroke-width="1.25" stroke-linecap="round"/>
      ${inner}
    </svg>`;

  switch (positionId) {
    case 'cat':
      return wrap(`
        <!-- Partner supine -->
        <circle cx="38" cy="72" r="6.5" stroke="currentColor" stroke-width="1.75"/>
        <path d="M45 76 C64 78 86 78 104 75 C118 73 136 74 156 76" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
        <path d="M104 75 L126 65 L144 74" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Top partner aligned slightly higher, flush pelvis -->
        <circle cx="52" cy="49" r="6.5" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M58 54 C74 60 90 66 106 67 C124 68 140 70 154 72" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
        <path d="M62 56 L58 70" stroke="var(--ink)" stroke-opacity="0.5" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Flush pubic rocking bidirectional arc -->
        <path d="M90 61 C97 58 105 58 112 61" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
        <path d="M93 57.5 L89.5 61.2 L94.2 63" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M109 57.5 L112.5 61.2 L107.8 63" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="101" cy="70" r="3" fill="var(--accent)" fill-opacity="0.3" stroke="var(--accent)" stroke-width="1.4"/>
      `, 'Coital Alignment Technique diagram showing elevated torso alignment and pelvic rocking');

    case 'pillow-missionary':
      return wrap(`
        <!-- Firm wedge pillow under sacrum -->
        <path d="M84 83 C91 72 108 72 115 83 Z" fill="var(--sage)" fill-opacity="0.18" stroke="var(--sage)" stroke-width="1.4"/>
        <!-- Partner supine with elevated pelvis -->
        <circle cx="36" cy="72" r="6.5" stroke="currentColor" stroke-width="1.75"/>
        <path d="M43 76 C62 79 80 77 98 69 C108 65 117 57 127 49 L146 61" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Top partner angled slightly upward -->
        <circle cx="68" cy="36" r="6.5" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M74 42 C88 51 100 57 115 62 C131 67 144 74 156 80" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
        <path d="M78 46 L68 70" stroke="var(--ink)" stroke-opacity="0.5" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Upward G-spot vector -->
        <path d="M111 66 L96 58" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M101 56 L95.5 57.8 L98.5 62.5" stroke="var(--accent)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      `, 'Pillow-Elevated Missionary diagram with cushion beneath lower back tilting pelvis upward');

    case 'modified-doggy':
      return wrap(`
        <!-- Cushion beneath chest -->
        <rect x="40" y="73" width="26" height="10" rx="5" fill="var(--sage)" fill-opacity="0.18" stroke="var(--sage)" stroke-width="1.35"/>
        <!-- Partner chest-low, hips lifted -->
        <circle cx="34" cy="67" r="6.2" stroke="currentColor" stroke-width="1.75"/>
        <path d="M41 70 C58 72 74 62 94 56 L99 82" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M94 56 L109 82" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Kneeling partner behind -->
        <circle cx="132" cy="30" r="6.5" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M130 37 C126 48 122 57 118 64 L134 82" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M126 44 L106 54" stroke="var(--ink)" stroke-opacity="0.55" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Downward/forward anterior hook arrow -->
        <path d="M112 60 C104 61 98 64 92 68" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M94 63 L91.5 68.4 L97.5 68.5" stroke="var(--accent)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      `, 'Modified Doggy diagram with chest lowered onto pillows for anterior wall alignment');

    case 'prone-bone':
      return wrap(`
        <!-- Thin hip pillow -->
        <path d="M74 83 C81 76 99 76 106 83 Z" fill="var(--sage)" fill-opacity="0.18" stroke="var(--sage)" stroke-width="1.35"/>
        <!-- Partner flat prone, legs together -->
        <circle cx="34" cy="74" r="6.2" stroke="currentColor" stroke-width="1.75"/>
        <path d="M41 77 C60 77 77 73 94 72 C112 72 135 76 156 79" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
        <!-- Top partner flush over from behind -->
        <circle cx="62" cy="54" r="6.2" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M68 59 C83 62 96 63 111 65 C129 67 143 72 158 76" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
        <path d="M70 61 L59 75" stroke="var(--ink)" stroke-opacity="0.5" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Flush contact downward anterior press -->
        <path d="M107 68 C100 68 95 70 89 72" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M93 68.5 L88.5 72.2 L94 74.2" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      `, 'Closed-Thigh Prone diagram showing flat prone posture with hip cushion');

    case 'cowgirl-forward':
      return wrap(`
        <!-- Supine partner -->
        <circle cx="36" cy="72" r="6.5" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M43 76 C66 78 88 78 112 78 L156 78" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
        <!-- Partner on top leaning forward chest-to-chest -->
        <circle cx="64" cy="44" r="6.2" stroke="currentColor" stroke-width="1.75"/>
        <path d="M68 50 C80 57 92 62 104 65 L118 76" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M72 53 L64 73" stroke="currentColor" stroke-opacity="0.5" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Clitoral-pubic grinding horizontal rhythm arrows -->
        <path d="M89 70 L108 70" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
        <path d="M93 67 L88.5 70 L93 73" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M104 67 L108.5 70 L104 73" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      `, 'Woman-on-Top Grinding Lean diagram showing forward lean and pelvic rocking');

    case 'cowgirl-upright':
      return wrap(`
        <!-- Supine partner -->
        <circle cx="36" cy="72" r="6.5" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M43 76 C66 78 88 78 112 78 L156 78" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
        <!-- Partner on top sitting tall / leaning slightly back -->
        <circle cx="109" cy="24" r="6.2" stroke="currentColor" stroke-width="1.75"/>
        <path d="M107 31 C105 44 102 55 97 66 L118 76" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M106 41 L126 72" stroke="currentColor" stroke-opacity="0.5" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Upward/forward anterior vector -->
        <path d="M97 73 C95 65 92 59 87 54" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M87 59.5 L86.5 53.5 L92.5 55" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      `, 'Woman-on-Top Arching Back diagram showing upright posture aligning anterior wall with upward curve');

    case 'side-entry-scissor':
      return wrap(`
        <!-- Top-down / angled architectural view -->
        <!-- Supine partner (horizontal) -->
        <circle cx="34" cy="48" r="6.5" stroke="currentColor" stroke-width="1.75"/>
        <path d="M41 48 L92 48 L138 66" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M92 48 L124 28" stroke="currentColor" stroke-opacity="0.55" stroke-width="1.7" stroke-linecap="round"/>
        <!-- Side-lying partner entering at ~75° angle -->
        <circle cx="118" cy="18" r="6.2" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M113 24 C107 34 103 43 99 54 L106 78" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- 90° rotational curve alignment indicator -->
        <path d="M84 48 C88 42 94 40 99 42" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M84 42.5 L83.5 48.5 L89.5 47.5" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="134" y="20" fill="var(--sage)" font-size="8.5" font-family="var(--font-mono)" font-weight="500">SIDE ROT</text>
      `, 'Side-Entry Scissor diagram showing perpendicular side posture rotating lateral curve onto anterior wall');

    case 'spooning':
      return wrap(`
        <!-- Front partner lying on side -->
        <circle cx="46" cy="48" r="6.2" stroke="currentColor" stroke-width="1.75"/>
        <path d="M51 54 C64 62 79 68 95 69 L126 57 L146 74" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Rear partner spooning gently behind -->
        <circle cx="64" cy="36" r="6.2" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M69 42 C82 51 95 58 110 61 L136 53 L156 71" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Free top hand reaching around for clitoral access -->
        <path d="M74 47 C82 58 92 67 101 69" stroke="var(--sage)" stroke-width="1.5" stroke-dasharray="2.5 2.5" stroke-linecap="round"/>
        <circle cx="102" cy="70" r="3" fill="var(--accent)" fill-opacity="0.28" stroke="var(--accent)" stroke-width="1.4"/>
      `, 'Side-Lying Spooning diagram showing relaxed rear alignment and free hand clitoral access');

    case 'lotus':
      return wrap(`
        <!-- Cushion behind seated partner -->
        <rect x="44" y="42" width="12" height="39" rx="5" fill="var(--sage)" fill-opacity="0.16" stroke="var(--sage)" stroke-width="1.3"/>
        <!-- Seated partner upright -->
        <circle cx="67" cy="24" r="6.2" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M67 31 L67 66 L96 78" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Partner sitting facing on lap -->
        <circle cx="96" cy="28" r="6.2" stroke="currentColor" stroke-width="1.75"/>
        <path d="M94 35 C92 48 90 58 86 67 L60 72" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Circular rocking arrow at flush pelvis -->
        <path d="M73 61 C77 56 83 56 86 61" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
        <path d="M82 56.5 L86.5 61 L81.5 62.5" stroke="var(--accent)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
      `, 'Lotus Seated Embrace diagram showing close face-to-face pelvic rocking');

    case 'reverse-cowgirl':
      return wrap(`
        <!-- Supine partner -->
        <circle cx="36" cy="72" r="6.5" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M43 76 C66 78 88 78 112 78 L156 78" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
        <!-- Partner facing feet, leaning forward toward knees -->
        <circle cx="127" cy="35" r="6.2" stroke="currentColor" stroke-width="1.75"/>
        <path d="M122 41 C112 51 103 58 96 67 L115 76" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M119 46 L137 73" stroke="currentColor" stroke-opacity="0.5" stroke-width="1.5" stroke-linecap="round"/>
        <!-- Downward curve hooking forward toward her belly/feet -->
        <path d="M95 73 C98 65 103 60 110 57" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M105 55 L110.8 56.8 L107.5 61.5" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      `, 'Reverse Cowgirl Forward-Tilt diagram showing ventral curve alignment toward anterior wall');

    case 'edge-of-bed':
      return wrap(`
        <!-- Bed edge platform -->
        <path d="M14 56 L96 56 L96 84" stroke="currentColor" stroke-opacity="0.28" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M74 55 C80 48 90 48 95 55 Z" fill="var(--sage)" fill-opacity="0.18" stroke="var(--sage)" stroke-width="1.2"/>
        <!-- Supine partner on bed edge -->
        <circle cx="32" cy="46" r="6.2" stroke="currentColor" stroke-width="1.75"/>
        <path d="M39 50 C57 52 75 51 92 47 L112 36" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Standing partner at edge -->
        <circle cx="128" cy="21" r="6.2" stroke="var(--ink)" stroke-width="1.75"/>
        <path d="M125 28 C122 39 118 47 115 54 L123 83" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Targeted upward lever arrow -->
        <path d="M111 50 L95 44" stroke="var(--accent)" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M100.5 42.5 L94.5 43.8 L98 48.5" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      `, 'Edge-of-Bed Supported diagram showing standing hip leverage at mattress height');

    default:
      return wrap('', 'Position schematic');
  }
}
