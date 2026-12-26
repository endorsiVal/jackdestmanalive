/**
 * Procedural Web Audio API sound engine — crisp, warm, zero external audio assets.
 * Synthesizes footsteps, Mario-Galaxy style harp chimes, jump/spin swooshes,
 * Titan's cheerful barks, landmark arrival chords, and subtle Mediterranean breeze.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.ambientGain = null;
    this.laurelCombo = 0;
    this.lastLaurelTime = 0;
  }

  ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.34 : 0.0;
      this.master.connect(this.ctx.destination);
      this._startAmbientBed();
      return true;
    } catch {
      return false;
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this.ensureContext();
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(0.34, this.ctx.currentTime, 0.08);
      }
      this.playChime(523.25, 0.14);
    } else if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.06);
    }
    return this.enabled;
  }

  _startAmbientBed() {
    if (!this.ctx || !this.master) return;
    // Ultra-soft sunlit harmonic pad + subtle warm breeze noise
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.08;
    this.ambientGain.connect(this.master);

    const freqs = [146.83, 220.0, 293.66, 369.99]; // D major 9th warm open Greek lyre drone
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = 0.06;
      osc.connect(g);
      g.connect(this.ambientGain);
      osc.start();
    }
  }

  playStep(onStone = false) {
    if (!this.enabled || !this.ensureContext()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = onStone ? 'triangle' : 'sine';
    const base = onStone ? 240 + Math.random() * 50 : 120 + Math.random() * 28;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.45, t + 0.055);
    g.gain.setValueAtTime(onStone ? 0.10 : 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  playJump(isSpin = false) {
    if (!this.enabled || !this.ensureContext()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isSpin ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isSpin ? 380 : 230, t);
    osc.frequency.exponentialRampToValueAtTime(isSpin ? 880 : 520, t + (isSpin ? 0.22 : 0.16));
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isSpin ? 0.24 : 0.18));
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  playBark() {
    if (!this.enabled || !this.ensureContext()) return;
    const t = this.ctx.currentTime;
    // Playful two-syllable small-terrier happy yip!
    [0, 0.14].forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      filter.type = 'bandpass';
      filter.frequency.value = idx === 0 ? 1150 : 1380;
      filter.Q.value = 3.2;

      const startF = idx === 0 ? 520 : 610;
      osc.frequency.setValueAtTime(startF, t + offset);
      osc.frequency.exponentialRampToValueAtTime(startF * 1.48, t + offset + 0.045);
      osc.frequency.exponentialRampToValueAtTime(startF * 0.78, t + offset + 0.11);

      g.gain.setValueAtTime(0.001, t + offset);
      g.gain.linearRampToValueAtTime(0.24, t + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.12);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      osc.start(t + offset);
      osc.stop(t + offset + 0.13);
    });
  }

  playLaurel(collectedCount) {
    if (!this.enabled || !this.ensureContext()) return;
    const now = performance.now();
    if (now - this.lastLaurelTime < 4500) {
      this.laurelCombo = Math.min(7, this.laurelCombo + 1);
    } else {
      this.laurelCombo = 0;
    }
    this.lastLaurelTime = now;

    // Ascending D major pentatonic celesta sparkle (pure Super Mario Galaxy Star-Bit joy!)
    const scale = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];
    const root = scale[this.laurelCombo % scale.length];
    this.playChime(root, 0.22, 0);
    this.playChime(root * 1.5, 0.14, 0.065);
    if (collectedCount >= 18) {
      // Grand victory arpeggio!
      [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => {
        this.playChime(f, 0.22, 0.12 + i * 0.08);
      });
    }
  }

  playLandmarkArrive() {
    if (!this.enabled || !this.ensureContext()) return;
    // Resonant warm lyre triad
    [440.0, 554.37, 659.25, 880.0].forEach((f, i) => {
      this.playChime(f, 0.13, i * 0.055);
    });
  }

  playChime(freq, peak = 0.16, delay = 0) {
    if (!this.enabled || !this.ensureContext()) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.52);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.55);
  }
}
