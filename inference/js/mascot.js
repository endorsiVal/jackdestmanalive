/**
 * Pip — Cheerful Animated SVG Companion Character.
 * Warm, approachable owl-lantern sprite designed to make everyday AI feel friendly,
 * trustworthy, and stress-free for 30+ users.
 *
 * States: 'idle' | 'wave' | 'listening' | 'thinking' | 'speaking' | 'celebrating'
 */

export function renderPipSVG({ size = 84, idSuffix = 'main' } = {}) {
  return `
<svg class="pip-svg" width="${size}" height="${size}" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="pipBody_${idSuffix}" cx="45%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#F6B881"/>
      <stop offset="55%" stop-color="#DE7B4C"/>
      <stop offset="100%" stop-color="#B8532A"/>
    </radialGradient>
    <radialGradient id="pipBelly_${idSuffix}" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#FFF9F0"/>
      <stop offset="100%" stop-color="#F6E5CE"/>
    </radialGradient>
    <linearGradient id="pipLeaf_${idSuffix}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#60B289"/>
      <stop offset="100%" stop-color="#2E7D5B"/>
    </linearGradient>
  </defs>

  <!-- Soft floor shadow -->
  <ellipse class="pip-shadow" cx="60" cy="109" rx="28" ry="5.5" fill="rgba(45, 34, 24, 0.14)"/>

  <!-- Floating body group -->
  <g class="pip-body-group">
    <!-- Sparkles (visible on thinking / celebrating) -->
    <g class="pip-sparkles">
      <path d="M98 22L100 28L106 30L100 32L98 38L96 32L90 30L96 28Z" fill="#F2B84B"/>
      <circle cx="22" cy="28" r="3.5" fill="#52B788"/>
      <circle cx="104" cy="48" r="2.5" fill="#E07A52"/>
    </g>

    <!-- Cheerful little sage sprout on crown -->
    <path class="pip-sprout" d="M60 22C60 14 69 9 76 13C73 20 66 23 60 22Z" fill="url(#pipLeaf_${idSuffix})"/>
    <path d="M60 23C59 16 53 12 48 15C51 20 56 23 60 23Z" fill="#3D916B"/>

    <!-- Left wing -->
    <path class="pip-wing-left" d="M24 66C14 68 12 81 21 86C26 88 30 82 31 75Z" fill="#C45C32"/>
    <!-- Right wing (waves warmly!) -->
    <path class="pip-wing-right" d="M96 66C106 62 110 73 102 82C97 86 92 81 90 74Z" fill="#C45C32"/>

    <!-- Main warm rounded body -->
    <rect x="24" y="22" width="72" height="78" rx="36" fill="url(#pipBody_${idSuffix})"/>
    <!-- Cream belly -->
    <ellipse cx="60" cy="75" rx="23" ry="19" fill="url(#pipBelly_${idSuffix})"/>

    <!-- Cozy little feet -->
    <ellipse cx="47" cy="99" rx="7" ry="4" fill="#D99B38"/>
    <ellipse cx="73" cy="99" rx="7" ry="4" fill="#D99B38"/>

    <!-- Rosy cheeks -->
    <ellipse cx="36" cy="60" rx="5.5" ry="3.2" fill="#F39B7E" opacity="0.72"/>
    <ellipse cx="84" cy="60" rx="5.5" ry="3.2" fill="#F39B7E" opacity="0.72"/>

    <!-- Expressive eyes -->
    <g class="pip-eyes">
      <circle cx="46" cy="51" r="7.5" fill="#FFFDF9"/>
      <circle cx="74" cy="51" r="7.5" fill="#FFFDF9"/>
      <circle class="pip-pupil" cx="47.2" cy="51" r="4.3" fill="#231D18"/>
      <circle class="pip-pupil" cx="75.2" cy="51" r="4.3" fill="#231D18"/>
      <circle cx="49" cy="48.8" r="1.6" fill="#FFFFFF"/>
      <circle cx="77" cy="48.8" r="1.6" fill="#FFFFFF"/>
    </g>

    <!-- Friendly beak / smile -->
    <path class="pip-mouth" d="M54 58.5Q60 65.5 66 58.5Q60 61.5 54 58.5Z" fill="#F2B84B" stroke="#9B5B14" stroke-width="1.2" stroke-linejoin="round"/>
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
