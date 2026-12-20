/**
 * Freedom AI American Heritage Flag Emblem & Sculpted Shield Crest.
 *
 * Palette (Modern American Heritage):
 * - Union Navy (Canton):      #1B2E4B -> #243B61
 * - Heritage Crimson:         #A6262F -> #8F1D26
 * - Warm Ivory:               #FAF8F3 -> #EDE7DA
 * - Brushed Liberty Gold:     #D8BC7A -> #C5A25D -> #9A7938
 *
 * States: 'idle' | 'wave' | 'listening' | 'thinking' | 'speaking' | 'celebrating'
 */

export function renderFreedomEmblemSVG({ size = 34, idSuffix = 'emb' } = {}) {
  return `
<svg class="freedom-emblem-svg" width="${size}" height="${size}" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <clipPath id="embClip_${idSuffix}">
      <rect x="5.5" y="5.5" width="69" height="69" rx="15.5"/>
    </clipPath>
    <linearGradient id="embIvory_${idSuffix}" x1="5" y1="5" x2="75" y2="75" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FCFBF7"/>
      <stop offset="55%" stop-color="#FAF8F3"/>
      <stop offset="100%" stop-color="#EDE7DA"/>
    </linearGradient>
    <linearGradient id="embCrimson_${idSuffix}" x1="5" y1="5" x2="75" y2="75" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#B12D36"/>
      <stop offset="50%" stop-color="#A6262F"/>
      <stop offset="100%" stop-color="#8F1D26"/>
    </linearGradient>
    <linearGradient id="embNavy_${idSuffix}" x1="5" y1="5" x2="45" y2="45" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#243B61"/>
      <stop offset="58%" stop-color="#1B2E4B"/>
      <stop offset="100%" stop-color="#14233A"/>
    </linearGradient>
    <linearGradient id="embSheen_${idSuffix}" x1="5" y1="36" x2="75" y2="44" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0E1B2E" stop-opacity="0.09"/>
      <stop offset="28%" stop-color="#FFFDF8" stop-opacity="0.16"/>
      <stop offset="55%" stop-color="#0E1B2E" stop-opacity="0.10"/>
      <stop offset="81%" stop-color="#FFFDF8" stop-opacity="0.14"/>
      <stop offset="100%" stop-color="#0E1B2E" stop-opacity="0.13"/>
    </linearGradient>
    <linearGradient id="embGold_${idSuffix}" x1="4" y1="4" x2="76" y2="76" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#E7CE92"/>
      <stop offset="30%" stop-color="#C5A25D"/>
      <stop offset="68%" stop-color="#9A7938"/>
      <stop offset="100%" stop-color="#D8BC7A"/>
    </linearGradient>
  </defs>
  <rect x="2.2" y="2.2" width="75.6" height="75.6" rx="18.8" fill="url(#embNavy_${idSuffix})" stroke="rgba(125, 97, 44, 0.35)" stroke-width="0.9"/>
  <g clip-path="url(#embClip_${idSuffix})">
    <!-- Warm Ivory base field -->
    <rect x="5" y="5" width="70" height="70" fill="url(#embIvory_${idSuffix})"/>
    <!-- Gently waving Heritage Crimson stripes -->
    <path d="M2.00 0.90C23.00 -4.20 52.00 4.40 78.00 -1.60L78.00 11.57C52.00 17.57 23.00 8.97 2.00 14.07Z" fill="url(#embCrimson_${idSuffix})"/>
    <path d="M2.00 21.73C23.00 16.63 52.00 25.23 78.00 19.23L78.00 26.90C52.00 32.90 23.00 24.30 2.00 29.40Z" fill="url(#embCrimson_${idSuffix})"/>
    <path d="M2.00 37.07C23.00 31.97 52.00 40.57 78.00 34.57L78.00 42.23C52.00 48.23 23.00 39.63 2.00 44.73Z" fill="url(#embCrimson_${idSuffix})"/>
    <path d="M2.00 52.40C23.00 47.30 52.00 55.90 78.00 49.90L78.00 57.57C52.00 63.57 23.00 54.97 2.00 60.07Z" fill="url(#embCrimson_${idSuffix})"/>
    <path d="M2.00 67.73C23.00 62.63 52.00 71.23 78.00 65.23L78.00 78.40C52.00 84.40 23.00 75.80 2.00 80.90Z" fill="url(#embCrimson_${idSuffix})"/>
    <!-- Union Navy Canton aligned seamlessly to stripe wave -->
    <path d="M2.00 1.00L44.50 1.00L44.50 44.17C29.07 43.43 14.19 41.77 2.00 44.73Z" fill="url(#embNavy_${idSuffix})"/>
    <!-- Crisp 5-star staggered Union field (legible even at 28px) -->
    <path d="M16.40 12.35L17.38 15.16L20.35 15.22L17.98 17.01L18.84 19.86L16.40 18.16L13.96 19.86L14.82 17.01L12.45 15.22L15.42 15.16Z" fill="#FAF8F3"/>
    <path d="M34.20 11.95L35.18 14.76L38.15 14.82L35.78 16.61L36.64 19.46L34.20 17.76L31.76 19.46L32.62 16.61L30.25 14.82L33.22 14.76Z" fill="#FAF8F3"/>
    <path d="M25.30 20.25L26.37 23.33L29.63 23.39L27.03 25.36L27.97 28.48L25.30 26.62L22.63 28.48L23.57 25.36L20.97 23.39L24.23 23.33Z" fill="#FAF8F3"/>
    <path d="M16.40 29.35L17.38 32.16L20.35 32.22L17.98 34.01L18.84 36.86L16.40 35.16L13.96 36.86L14.82 34.01L12.45 32.22L15.42 32.16Z" fill="#FAF8F3"/>
    <path d="M34.20 28.95L35.18 31.76L38.15 31.82L35.78 33.61L36.64 36.46L34.20 34.76L31.76 36.46L32.62 33.61L30.25 31.82L33.22 31.76Z" fill="#FAF8F3"/>
    <!-- Sculptural silk wave illumination -->
    <rect x="5" y="5" width="70" height="70" fill="url(#embSheen_${idSuffix})"/>
  </g>
  <!-- Fine inner ivory sheen & brushed Liberty Gold border frame -->
  <rect x="5.5" y="5.5" width="69" height="69" rx="15.5" stroke="rgba(255, 253, 248, 0.48)" stroke-width="0.85"/>
  <rect x="3" y="3" width="74" height="74" rx="18" stroke="url(#embGold_${idSuffix})" stroke-width="2.9"/>
</svg>`.trim();
}

export function renderPipSVG({ size = 84, idSuffix = 'main' } = {}) {
  const outerShield =
    'M60 20.0C77.0 20.0 93.4 22.4 103.5 26.2C105.1 26.8 106 28.2 106 29.8L106 56.5C106 79.8 86.8 96.8 62.0 105.6C60.7 106.1 59.3 106.1 58.0 105.6C33.2 96.8 14 79.8 14 56.5L14 29.8C14 28.2 14.9 26.8 16.5 26.2C26.6 22.4 43.0 20.0 60 20.0Z';
  const innerShield =
    'M60 23.6C75.6 23.6 90.8 25.8 100.2 29.2C101.4 29.6 102.2 30.6 102.2 31.8L102.2 56.2C102.2 77.4 84.5 93.2 61.5 101.5C60.5 101.9 59.5 101.9 58.5 101.5C35.5 93.2 17.8 77.4 17.8 56.2L17.8 31.8C17.8 30.6 18.6 29.6 19.8 29.2C29.2 25.8 44.4 23.6 60 23.6Z';

  return `
<svg class="pip-svg" width="${size}" height="${size}" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <clipPath id="pipShieldClip_${idSuffix}">
      <path d="${innerShield}"/>
    </clipPath>
    <linearGradient id="pipIvory_${idSuffix}" x1="18" y1="22" x2="102" y2="102" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FCFBF7"/>
      <stop offset="55%" stop-color="#FAF8F3"/>
      <stop offset="100%" stop-color="#EDE7DA"/>
    </linearGradient>
    <linearGradient id="pipCrimson_${idSuffix}" x1="18" y1="22" x2="102" y2="102" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#B12D36"/>
      <stop offset="50%" stop-color="#A6262F"/>
      <stop offset="100%" stop-color="#8F1D26"/>
    </linearGradient>
    <linearGradient id="pipNavy_${idSuffix}" x1="14" y1="20" x2="64" y2="68" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#243B61"/>
      <stop offset="58%" stop-color="#1B2E4B"/>
      <stop offset="100%" stop-color="#132238"/>
    </linearGradient>
    <linearGradient id="pipSheen_${idSuffix}" x1="16" y1="54" x2="104" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#0E1B2E" stop-opacity="0.10"/>
      <stop offset="28%" stop-color="#FFFDF8" stop-opacity="0.17"/>
      <stop offset="55%" stop-color="#0E1B2E" stop-opacity="0.11"/>
      <stop offset="81%" stop-color="#FFFDF8" stop-opacity="0.15"/>
      <stop offset="100%" stop-color="#0E1B2E" stop-opacity="0.14"/>
    </linearGradient>
    <linearGradient id="pipGold_${idSuffix}" x1="14" y1="12" x2="106" y2="106" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#E7CE92"/>
      <stop offset="30%" stop-color="#C5A25D"/>
      <stop offset="68%" stop-color="#9A7938"/>
      <stop offset="100%" stop-color="#D8BC7A"/>
    </linearGradient>
    <linearGradient id="pipGoldBright_${idSuffix}" x1="53" y1="10" x2="67" y2="23" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F7E8BC"/>
      <stop offset="55%" stop-color="#D8BC7A"/>
      <stop offset="100%" stop-color="#AA8740"/>
    </linearGradient>
  </defs>

  <!-- Soft grounded heritage shadow -->
  <ellipse class="pip-shadow" cx="60" cy="113" rx="25" ry="4" fill="rgba(27, 46, 75, 0.16)"/>

  <!-- Floating American Heritage Flag Shield Crest -->
  <g class="pip-body-group">
    <!-- Ceremonial gold sparkles (animated on thinking / celebrating states) -->
    <g class="pip-sparkles">
      <path d="M108 15L109.7 19.8L114.5 21.5L109.7 23.2L108 28L106.3 23.2L101.5 21.5L106.3 19.8Z" fill="url(#pipGold_${idSuffix})"/>
      <path d="M12 19L13.3 22.7L17 24L13.3 25.3L12 29L10.7 25.3L7 24L10.7 22.7Z" fill="url(#pipGold_${idSuffix})"/>
      <circle cx="111" cy="46" r="2.2" fill="#D8BC7A"/>
    </g>

    <!-- Sculpted heraldic shield backing & bronze-gold outer edge -->
    <path d="${outerShield}" fill="url(#pipNavy_${idSuffix})" stroke="rgba(125, 97, 44, 0.35)" stroke-width="5.0" stroke-linejoin="round"/>

    <!-- Waving American Flag enamel interior -->
    <g clip-path="url(#pipShieldClip_${idSuffix})">
      <rect x="14" y="20" width="92" height="86" fill="url(#pipIvory_${idSuffix})"/>
      <path d="M12.00 16.00C39.00 10.40 76.00 19.80 108.00 13.20L108.00 30.47C76.00 37.07 39.00 27.67 12.00 33.27Z" fill="url(#pipCrimson_${idSuffix})"/>
      <path d="M12.00 41.93C39.00 36.33 76.00 45.73 108.00 39.13L108.00 47.80C76.00 54.40 39.00 45.00 12.00 50.60Z" fill="url(#pipCrimson_${idSuffix})"/>
      <path d="M12.00 59.27C39.00 53.67 76.00 63.07 108.00 56.47L108.00 65.13C76.00 71.73 39.00 62.33 12.00 67.93Z" fill="url(#pipCrimson_${idSuffix})"/>
      <path d="M12.00 76.60C39.00 71.00 76.00 80.40 108.00 73.80L108.00 82.47C76.00 89.07 39.00 79.67 12.00 85.27Z" fill="url(#pipCrimson_${idSuffix})"/>
      <path d="M12.00 93.93C39.00 88.33 76.00 97.73 108.00 91.13L108.00 108.20C76.00 114.80 39.00 105.40 12.00 111.00Z" fill="url(#pipCrimson_${idSuffix})"/>
      <!-- Deep Union Navy canton -->
      <path d="M12.00 15.00L61.80 15.00L61.80 67.09C43.87 66.24 26.49 64.93 12.00 67.93Z" fill="url(#pipNavy_${idSuffix})"/>
      <!-- Luminous ivory 5-star staggered Union -->
      <path d="M31.20 32.25L32.32 35.46L35.72 35.53L33.01 37.59L33.99 40.84L31.20 38.90L28.41 40.84L29.39 37.59L26.68 35.53L30.08 35.46Z" fill="#FAF8F3"/>
      <path d="M50.60 31.45L51.72 34.66L55.12 34.73L52.41 36.79L53.39 40.04L50.60 38.10L47.81 40.04L48.79 36.79L46.08 34.73L49.48 34.66Z" fill="#FAF8F3"/>
      <path d="M41.00 40.80L42.22 44.32L45.95 44.39L42.98 46.64L44.06 50.21L41.00 48.08L37.94 50.21L39.02 46.64L36.05 44.39L39.78 44.32Z" fill="#FAF8F3"/>
      <path d="M31.40 51.05L32.52 54.26L35.92 54.33L33.21 56.39L34.19 59.64L31.40 57.70L28.61 59.64L29.59 56.39L26.88 54.33L30.28 54.26Z" fill="#FAF8F3"/>
      <path d="M50.60 50.45L51.72 53.66L55.12 53.73L52.41 55.79L53.39 59.04L50.60 57.10L47.81 59.04L48.79 55.79L46.08 53.73L49.48 53.66Z" fill="#FAF8F3"/>
      <!-- Ceremonial silk cloth sheen -->
      <rect x="14" y="20" width="92" height="86" fill="url(#pipSheen_${idSuffix})"/>
    </g>

    <!-- Inner ivory bevel & milled brushed Liberty Gold shield frame -->
    <path d="${innerShield}" stroke="rgba(255, 253, 248, 0.50)" stroke-width="0.95"/>
    <path d="${outerShield}" stroke="url(#pipGold_${idSuffix})" stroke-width="3.6" stroke-linejoin="round"/>

    <!-- Crowned Liberty Gold Crest Star medallion -->
    <circle cx="60" cy="16.5" r="8.8" fill="url(#pipNavy_${idSuffix})" stroke="url(#pipGold_${idSuffix})" stroke-width="2.1"/>
    <path d="M60.00 11.10L61.34 14.96L65.42 15.04L62.17 17.50L63.35 21.41L60.00 19.08L56.65 21.41L57.83 17.50L54.58 15.04L58.66 14.96Z" fill="url(#pipGoldBright_${idSuffix})"/>
  </g>
</svg>`.trim();
}

export class PipCompanion {
  constructor(containers = []) {
    this.containers = containers.filter(Boolean);
    this.state = 'idle';
    this.statusEl = null;
  }

  mount(el, { size = 84, idSuffix = 'main' } = {}) {
    if (!el) return;
    el.innerHTML = renderPipSVG({ size, idSuffix });
    el.dataset.pipState = this.state;
    if (!this.containers.includes(el)) this.containers.push(el);
  }

  setStatusElement(el) {
    this.statusEl = el;
  }

  setState(nextState, statusLine = null) {
    this.state = nextState;
    for (const el of this.containers) {
      el.dataset.pipState = nextState;
    }
    if (this.statusEl && statusLine !== null) {
      this.statusEl.textContent = statusLine;
    }
  }
}
