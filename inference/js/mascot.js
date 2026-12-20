/**
 * Freedom AI Heritage Emblem & Animated Pip Companion (American Heritage Edition).
 *
 * Designed to harmonize identically with the clean ivory (#F2EEE6), federal navy
 * (#212C33 / #2D3A50), and brushed metallic gold (#C9A962) visual language.
 *
 * States: 'idle' | 'wave' | 'listening' | 'thinking' | 'speaking' | 'celebrating'
 */

export function renderFreedomEmblemSVG({ size = 34, idSuffix = 'emb' } = {}) {
  return `
<svg class="freedom-emblem-svg" width="${size}" height="${size}" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="embTile_${idSuffix}" x1="0" y1="0" x2="80" y2="80" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFDF9"/>
      <stop offset="100%" stop-color="#EDE6D8"/>
    </linearGradient>
    <linearGradient id="embGold_${idSuffix}" x1="16" y1="16" x2="64" y2="66" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#E2C785"/>
      <stop offset="55%" stop-color="#C9A962"/>
      <stop offset="100%" stop-color="#9A7938"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="76" height="76" rx="18" fill="url(#embTile_${idSuffix})" stroke="rgba(126, 101, 61, 0.32)" stroke-width="1.5"/>
  <!-- Heritage gold star & twin pillar motif -->
  <path d="M29 22L31.9 28.4L39 29.2L33.6 33.9L35.1 40.8L29 37.2L22.9 40.8L24.4 33.9L19 29.2L26.1 28.4L29 22Z" fill="url(#embGold_${idSuffix})"/>
  <rect x="19" y="46" width="20" height="14" rx="2.5" fill="url(#embGold_${idSuffix})"/>
  <rect x="44" y="20" width="17" height="40" rx="2.5" fill="url(#embGold_${idSuffix})"/>
</svg>`.trim();
}

export function renderPipSVG({ size = 84, idSuffix = 'main' } = {}) {
  return `
<svg class="pip-svg" width="${size}" height="${size}" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="pipBody_${idSuffix}" cx="45%" cy="32%" r="68%">
      <stop offset="0%" stop-color="#41526E"/>
      <stop offset="58%" stop-color="#2D3A50"/>
      <stop offset="100%" stop-color="#1D2736"/>
    </radialGradient>
    <radialGradient id="pipBelly_${idSuffix}" cx="50%" cy="38%" r="62%">
      <stop offset="0%" stop-color="#FFFEFB"/>
      <stop offset="100%" stop-color="#EDE6D8"/>
    </radialGradient>
    <linearGradient id="pipGold_${idSuffix}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E5CB8A"/>
      <stop offset="55%" stop-color="#C9A962"/>
      <stop offset="100%" stop-color="#9A7938"/>
    </linearGradient>
  </defs>

  <!-- Soft heritage warm shadow -->
  <ellipse class="pip-shadow" cx="60" cy="109" rx="28" ry="5.5" fill="rgba(99, 81, 49, 0.16)"/>

  <!-- Floating body group -->
  <g class="pip-body-group">
    <!-- Sparkles (visible on thinking / celebrating) -->
    <g class="pip-sparkles">
      <path d="M98 20L100.3 26.5L107 28.5L100.3 30.5L98 37L95.7 30.5L89 28.5L95.7 26.5Z" fill="#C9A962"/>
      <circle cx="22" cy="28" r="3.4" fill="#C9A962"/>
      <circle cx="104" cy="48" r="2.4" fill="#2D3A50"/>
    </g>

    <!-- Heritage brushed-gold Freedom star crest -->
    <path class="pip-sprout" d="M60 7L62.8 13.8L70 14.5L64.5 19.2L66.1 26.2L60 22.5L53.9 26.2L55.5 19.2L50 14.5L57.2 13.8L60 7Z" fill="url(#pipGold_${idSuffix})"/>

    <!-- Left wing -->
    <path class="pip-wing-left" d="M24 66C14 68 12 81 21 86C26 88 30 82 31 75Z" fill="#212C33"/>
    <!-- Right wing (waves warmly!) -->
    <path class="pip-wing-right" d="M96 66C106 62 110 73 102 82C97 86 92 81 90 74Z" fill="#212C33"/>

    <!-- Main federal navy body -->
    <rect x="24" y="23" width="72" height="77" rx="36" fill="url(#pipBody_${idSuffix})" stroke="rgba(201,169,98,0.35)" stroke-width="1.2"/>
    <!-- Heritage ivory belly -->
    <ellipse cx="60" cy="75" rx="23" ry="19" fill="url(#pipBelly_${idSuffix})"/>

    <!-- Brushed gold feet -->
    <ellipse cx="47" cy="99" rx="7" ry="4" fill="#C9A962"/>
    <ellipse cx="73" cy="99" rx="7" ry="4" fill="#C9A962"/>

    <!-- Subtle warm gold cheek glow -->
    <ellipse cx="36" cy="60" rx="5.2" ry="3" fill="#C9A962" opacity="0.45"/>
    <ellipse cx="84" cy="60" rx="5.2" ry="3" fill="#C9A962" opacity="0.45"/>

    <!-- Expressive eyes -->
    <g class="pip-eyes">
      <circle cx="46" cy="51" r="7.5" fill="#FFFEFB"/>
      <circle cx="74" cy="51" r="7.5" fill="#FFFEFB"/>
      <circle class="pip-pupil" cx="47.2" cy="51" r="4.3" fill="#212C33"/>
      <circle class="pip-pupil" cx="75.2" cy="51" r="4.3" fill="#212C33"/>
      <circle cx="49" cy="48.8" r="1.6" fill="#FFFFFF"/>
      <circle cx="77" cy="48.8" r="1.6" fill="#FFFFFF"/>
    </g>

    <!-- Brushed gold beak / warm smile -->
    <path class="pip-mouth" d="M54 58.5Q60 65.5 66 58.5Q60 61.5 54 58.5Z" fill="url(#pipGold_${idSuffix})" stroke="#7E653D" stroke-width="1.1" stroke-linejoin="round"/>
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
