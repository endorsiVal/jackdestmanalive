/**
 * LIFE — Procedural Generative Spatial Web Audio Engine
 *
 * Zero external audio files. Synthesizes:
 *   - Lush algorithmic stereo cavern reverb (ConvolverNode)
 *   - Velocity- and surge-reactive underwater fluid ambience
 *   - Dynamic maternal -> embryonic -> birth heartbeat (lub-dub)
 *   - Evolving ethereal harmonic cello/glass pad shifting by biome & life stage
 *   - Pentatonic crystalline chimes for Golden Glucose motes
 *   - Chemotaxis sonar ping & distant golden Egg harmonic echo reply
 *   - Fibrin veil shimmer burst, Zinc Spark celestial crescendo & Birth filter-open breath
 */

const PENTATONIC_HZ = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98];

export class LifeAudioEngine {
  constructor() {
    this.ctx = null;
    this.initialized = false;
    this.muted = false;
    this.masterGain = null;
    this.wombFilter = null;
    this.reverbNode = null;
    this.fluidGain = null;
    this.fluidFilter = null;
    this.padOscs = [];
    this.padGain = null;
    this.fertilizeOsc = null;
    this.fertilizeGain = null;
    this.lastBeatPhase = 0;
    this.streak = 0;
    this.lastCollectTime = 0;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
    } catch {
      return;
    }
    this.initialized = true;

    const ctx = this.ctx;
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0.0 : 0.78;

    // Master womb low-pass filter (opens dramatically to crisp air at Birth!)
    this.wombFilter = ctx.createBiquadFilter();
    this.wombFilter.type = 'lowpass';
    this.wombFilter.frequency.value = 1450;
    this.wombFilter.Q.value = 0.7;

    this.wombFilter.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // 1. Algorithmic Ethereal Stereo Reverb Impulse Response
    this.reverbNode = ctx.createConvolver();
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * 3.0);
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1.0 - i / len, 2.75);
        data[i] = (Math.random() * 2 - 1) * decay * 0.45;
      }
    }
    this.reverbNode.buffer = impulse;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.52;
    this.reverbNode.connect(wetGain);
    wetGain.connect(this.wombFilter);

    // 2. Underwater Fluid Noise Bed (looped pink-ish filtered noise)
    const noiseLen = rate * 3;
    const noiseBuf = ctx.createBuffer(1, noiseLen, rate);
    const nd = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      nd[i] = (b0 + b1 + b2 + w * 0.018) * 1.4;
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    this.fluidFilter = ctx.createBiquadFilter();
    this.fluidFilter.type = 'bandpass';
    this.fluidFilter.frequency.value = 240;
    this.fluidFilter.Q.value = 0.9;

    this.fluidGain = ctx.createGain();
    this.fluidGain.gain.value = 0.14;

    noiseSrc.connect(this.fluidFilter);
    this.fluidFilter.connect(this.fluidGain);
    this.fluidGain.connect(this.wombFilter);
    noiseSrc.start();

    // 3. Ethereal Ambient Harmonic Drone Pad (warm detuned sine/triangle voices)
    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.11;
    this.padGain.connect(this.reverbNode);
    this.padGain.connect(this.wombFilter);

    const baseFreqs = [73.42, 110.0, 146.83, 220.0, 293.66, 369.99]; // Warm D-Lydian / D-major9 foundation
    baseFreqs.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'sine' : 'triangle';
      osc.frequency.value = hz;
      osc.detune.value = (idx % 2 === 0 ? 1 : -1) * (3 + idx * 1.4);
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx < 2 ? 0.36 : 0.12;
      osc.connect(voiceGain);
      voiceGain.connect(this.padGain);
      osc.start();
      this.padOscs.push({ osc, voiceGain, baseHz: hz });
    });

    // 4. Continuous gentle harmonic resonance voice for Hold-to-Fuse Fertilization
    this.fertilizeOsc = ctx.createOscillator();
    this.fertilizeOsc.type = 'sine';
    this.fertilizeOsc.frequency.value = 293.66;
    this.fertilizeGain = ctx.createGain();
    this.fertilizeGain.gain.value = 0.0001;
    this.fertilizeOsc.connect(this.fertilizeGain);
    this.fertilizeGain.connect(this.reverbNode);
    this.fertilizeOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0 : 0.78, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  /**
   * Triggers a warm realistic organic heartbeat thump (lub + subtle dub)
   */
  triggerHeartbeat(intensity = 0.4, pitchScale = 1.0) {
    if (!this.initialized || this.muted || !this.ctx || intensity < 0.04) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const thump = (delay, startHz, endHz, gainAmt, dur) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz * pitchScale, now + delay);
      osc.frequency.exponentialRampToValueAtTime(endHz * pitchScale, now + delay + dur);
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(gainAmt * intensity, now + delay + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(g);
      g.connect(this.wombFilter);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.04);
    };

    thump(0.0, 74, 34, 0.36, 0.22);
    thump(0.22 / pitchScale, 62, 32, 0.24, 0.19);
  }

  updateGameplay(speedNorm, surgeBlend, biomeIntensity, heartbeatPhase, fertilizeProgress = 0) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Fluid rush swells organically when swimming fast or surging!
    const targetFilter = 210 + speedNorm * 340 + surgeBlend * 620;
    const targetFluidGain = 0.10 + speedNorm * 0.09 + surgeBlend * 0.16;
    this.fluidFilter.frequency.setTargetAtTime(targetFilter, now, 0.12);
    this.fluidGain.gain.setTargetAtTime(targetFluidGain, now, 0.12);

    // Pad brightens warmly as you near the Sanctuary of the Ovum
    this.wombFilter.frequency.setTargetAtTime(1250 + biomeIntensity * 1400 + surgeBlend * 400, now, 0.25);
    this.padGain.gain.setTargetAtTime(0.095 + biomeIntensity * 0.055, now, 0.3);

    // Trigger warm rhythmic maternal heartbeat on phase wrap
    if (heartbeatPhase < this.lastBeatPhase) {
      this.triggerHeartbeat(0.16 + biomeIntensity * 0.42, 1.0);
    }
    this.lastBeatPhase = heartbeatPhase;

    // Rising crystalline resonance during interactive hold-to-fuse
    if (fertilizeProgress > 0.01) {
      this.fertilizeOsc.frequency.setTargetAtTime(293.66 + fertilizeProgress * 293.66, now, 0.08);
      this.fertilizeGain.gain.setTargetAtTime(0.04 + fertilizeProgress * 0.14, now, 0.08);
    } else {
      this.fertilizeGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }
  }

  updateTimelapse(elapsed, prevElapsed, timeScale = 1.0) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Embryonic & fetal heartbeat scheduling (awakens at Week 6 = 7.4s through Birth 20.4s!)
    if (elapsed >= 7.4 && elapsed < 20.4 && timeScale > 0.2) {
      const bpm = elapsed < 11.4 ? 132 : (elapsed < 16.4 ? 120 : 94);
      const period = 60 / bpm;
      if (Math.floor(elapsed / period) > Math.floor(prevElapsed / period)) {
        const pitch = elapsed < 11.4 ? 1.45 : (elapsed < 16.4 ? 1.22 : 1.0);
        const vol = elapsed < 16.4 ? 0.36 : 0.48;
        this.triggerHeartbeat(vol, pitch);
      }
    }

    // During 0.001x bullet-time dilation, hush the air into suspended crystalline stillness!
    if (timeScale < 0.15) {
      this.wombFilter.frequency.setTargetAtTime(340, now, 0.16);
      this.fluidGain.gain.setTargetAtTime(0.012, now, 0.15);
      this.padGain.gain.setTargetAtTime(0.055, now, 0.22);
      return;
    }

    // Muffled aurora womb shifting to wide-open sunlit clarity at Birth (t >= 20.6s)!
    if (elapsed < 16.4) {
      this.wombFilter.frequency.setTargetAtTime(1050 + (elapsed / 16.4) * 650, now, 0.28);
      this.fluidGain.gain.setTargetAtTime(0.095, now, 0.28);
      this.padGain.gain.setTargetAtTime(0.14, now, 0.35);
    } else if (elapsed < 20.6) {
      const bp = (elapsed - 16.4) / 4.2;
      this.wombFilter.frequency.setTargetAtTime(750 + bp * 5200, now, 0.18);
      this.fluidGain.gain.setTargetAtTime(0.16 + bp * 0.14, now, 0.18);
    } else {
      // Crystal clear morning air!
      this.wombFilter.frequency.setTargetAtTime(17500, now, 0.42);
      this.fluidFilter.frequency.setTargetAtTime(1600, now, 0.55);
      this.fluidGain.gain.setTargetAtTime(0.035, now, 0.55);
      this.padGain.gain.setTargetAtTime(0.18, now, 0.45);
    }
  }

  playGlucoseChime() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (now - this.lastCollectTime < 4.0) {
      this.streak = Math.min(PENTATONIC_HZ.length - 1, this.streak + 1);
    } else {
      this.streak = 0;
    }
    this.lastCollectTime = now;

    const hz = PENTATONIC_HZ[this.streak];
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    overtone.type = 'triangle';
    osc.frequency.setValueAtTime(hz, now);
    overtone.frequency.setValueAtTime(hz * 2.0, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

    osc.connect(g);
    const og = ctx.createGain();
    og.gain.value = 0.22;
    overtone.connect(og);
    og.connect(g);

    g.connect(this.reverbNode);
    g.connect(this.wombFilter);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.5);
    overtone.stop(now + 1.5);
  }

  playChemotaxisPulse(distNorm) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Outgoing aquatic whale-bell sonar harmonic
    const ping = (delay, hz, gainAmt, dur) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, now + delay);
      osc.frequency.exponentialRampToValueAtTime(hz * 0.96, now + delay + dur);
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(gainAmt, now + delay + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(g);
      g.connect(this.reverbNode);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.05);
    };

    ping(0.0, 440.0, 0.14, 1.8);
    ping(0.04, 659.25, 0.07, 1.5);

    // Distant warm golden harmonic echo replying back from the Egg!
    const echoDelay = 0.55 + Math.min(1.0, distNorm) * 0.75;
    ping(echoDelay, 587.33, 0.11, 2.2);
    ping(echoDelay + 0.12, 880.0, 0.08, 2.1);
  }

  playVeilBreak(isFinal = false) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = isFinal ? [293.66, 440.0, 587.33, 739.99, 880.0] : [369.99, 554.37, 739.99];
    chord.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, now + i * 0.045);
      g.gain.setValueAtTime(0.0001, now + i * 0.045);
      g.gain.linearRampToValueAtTime(isFinal ? 0.14 : 0.09, now + i * 0.045 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.045 + 2.2);
      osc.connect(g);
      g.connect(this.reverbNode);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 2.3);
    });
  }

  playSentinelGraze() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.45);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    osc.connect(g);
    g.connect(this.wombFilter);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  playZincSpark() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Transcendent D Major 9 crystalline celestial explosion!
    const notes = [146.83, 220.0, 293.66, 369.99, 440.0, 554.37, 659.25, 880.0, 1174.66];
    notes.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx < 3 ? 'sine' : 'triangle';
      const delay = idx * 0.055;
      osc.frequency.setValueAtTime(hz, now + delay);
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(idx < 3 ? 0.16 : 0.095, now + delay + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 4.8);
      osc.connect(g);
      g.connect(this.reverbNode);
      osc.start(now + delay);
      osc.stop(now + delay + 5.0);
    });
  }

  playBirthOpen() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Soaring radiant sunrise chord (D Major 9 resolving in bright sunlit air!)
    const sunrise = [146.83, 293.66, 369.99, 440.0, 587.33, 659.25, 739.99, 1174.66];
    sunrise.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const delay = idx * 0.14;
      osc.frequency.setValueAtTime(hz, now + delay);
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(0.11, now + delay + 1.2);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 8.5);
      osc.connect(g);
      g.connect(this.reverbNode);
      osc.start(now + delay);
      osc.stop(now + delay + 8.8);
    });
  }

  /**
   * Mechanic 1: Ascending crystalline mitosis pop (steps 1..4 -> joyful shimmer chord!)
   */
  playSplitTap(step = 1) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = [440.0, 587.33, 739.99, 880.0];
    const hz = scale[Math.min(scale.length - 1, Math.max(0, step - 1))];
    const chord = step >= 4 ? [hz, hz * 1.25, hz * 1.5, hz * 2.0] : [hz, hz * 1.5];

    chord.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      const st = now + idx * 0.032;
      osc.frequency.setValueAtTime(f * 0.92, st);
      osc.frequency.exponentialRampToValueAtTime(f, st + 0.06);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.18 : 0.10, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + (step >= 4 ? 1.45 : 0.75));
      osc.connect(g);
      g.connect(this.reverbNode);
      g.connect(this.wombFilter);
      osc.start(st);
      osc.stop(st + 1.5);
    });
  }

  /**
   * Mechanic 2: Warm organic lub-dub heartbeat + golden harmonic sparkle on Pure Beat!
   */
  playHeartbeatTap(step = 1, isPure = true) {
    if (!this.initialized || this.muted || !this.ctx) return;
    this.triggerHeartbeat(isPure ? 0.85 : 0.58, 1.26 + step * 0.08);
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = isPure ? [293.66, 440.0, 587.33, 880.0] : [293.66, 440.0];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const st = now + i * 0.04;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(isPure ? 0.12 : 0.075, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.15);
      osc.connect(g);
      g.connect(this.reverbNode);
      osc.start(st);
      osc.stop(st + 1.2);
    });
  }

  /**
   * Mechanic 3: Playful elastic BOING-kick thump + joyful amniotic sparkle bloom!
   */
  playKickBoom() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(140, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.34);
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.46, now + 0.018);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    thump.connect(tg);
    tg.connect(this.wombFilter);
    thump.start(now);
    thump.stop(now + 0.45);

    [369.99, 554.37, 739.99, 1108.73].forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const st = now + 0.03 + i * 0.045;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.11, st + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.5);
      osc.connect(g);
      g.connect(this.reverbNode);
      osc.start(st);
      osc.stop(st + 1.55);
    });
  }

  /**
   * Mechanic 4: Continuous rising harmonic warp surge while Hold-to-Push is engaged!
   */
  updatePushAudio(charge = 0, held = false) {
    if (!this.initialized || !this.ctx || !this.fertilizeOsc || !this.fertilizeGain) return;
    const now = this.ctx.currentTime;
    if (held && charge > 0.01 && !this.muted) {
      this.fertilizeOsc.frequency.setTargetAtTime(220 + charge * 480, now, 0.06);
      this.fertilizeGain.gain.setTargetAtTime(0.05 + charge * 0.16, now, 0.06);
    } else {
      this.fertilizeGain.gain.setTargetAtTime(0.0001, now, 0.12);
    }
  }

  /**
   * Mechanic 5: Dreamy sunlit morning chime for each newborn eyelid blink!
   */
  playBlinkOpen(step = 1) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = step >= 2 ? [587.33, 739.99, 880.0, 1174.66] : [440.0, 587.33, 739.99];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const st = now + i * 0.05;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.11, st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.7);
      osc.connect(g);
      g.connect(this.reverbNode);
      osc.start(st);
      osc.stop(st + 1.75);
    });
  }

  /**
   * Legacy unified phase trigger (routes cleanly to specialized SFX)
   */
  playPhaseTrigger(kind = 'divide') {
    if (kind === 'divide') this.playSplitTap(4);
    else if (kind === 'heartbeat') this.playHeartbeatTap(3, true);
    else if (kind === 'kick') this.playKickBoom();
    else if (kind === 'birth') this.playBirthOpen();
    else this.playBlinkOpen(2);
  }

  /**
   * Cinematic 0.001x bullet-time bass drop & crystalline pitch deceleration!
   */
  playTimeSlow() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Deep sub-bass time-brake drop
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.85);
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.42, now + 0.05);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 1.2);

    // Suspended crystalline harmonic shimmer diving down a fifth
    const shimmer = ctx.createOscillator();
    const shg = ctx.createGain();
    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(987.77, now);
    shimmer.frequency.exponentialRampToValueAtTime(293.66, now + 0.72);
    shg.gain.setValueAtTime(0.0001, now);
    shg.gain.linearRampToValueAtTime(0.12, now + 0.04);
    shg.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    shimmer.connect(shg);
    shg.connect(this.reverbNode);
    shimmer.start(now);
    shimmer.stop(now + 1.4);
  }

  /**
   * Kinetic time-snap back to 1.0x when the player picks Cry / Shit / Piss!
   */
  playTimeResume() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(48, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  /**
   * First-person newborn mighty sonic CRY! (Expressive formant sweeps + vocal vibrato)
   */
  playBabyCry() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const wails = [
      { delay: 0.34, dur: 1.15, base: 540, peak: 710 },
      { delay: 1.66, dur: 1.35, base: 560, peak: 760 },
      { delay: 3.20, dur: 1.10, base: 520, peak: 670 }
    ];

    wails.forEach((w) => {
      const start = now + w.delay;
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const formant = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(w.base * 0.85, start);
      osc.frequency.linearRampToValueAtTime(w.peak, start + w.dur * 0.26);
      osc.frequency.linearRampToValueAtTime(w.base, start + w.dur * 0.85);
      osc.frequency.exponentialRampToValueAtTime(w.base * 0.72, start + w.dur);

      lfo.type = 'sine';
      lfo.frequency.value = 6.8;
      lfoGain.gain.value = 24;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(1150, start);
      formant.frequency.linearRampToValueAtTime(1650, start + w.dur * 0.35);
      formant.frequency.linearRampToValueAtTime(980, start + w.dur);
      formant.Q.value = 3.2;

      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.24, start + 0.09);
      g.gain.setValueAtTime(0.22, start + w.dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, start + w.dur);

      osc.connect(formant);
      formant.connect(g);
      g.connect(this.masterGain);
      g.connect(this.reverbNode);

      osc.start(start);
      lfo.start(start);
      osc.stop(start + w.dur + 0.05);
      lfo.stop(start + w.dur + 0.05);
    });
  }

  /**
   * First-person newborn comedic explosive SHIT!
   * Synced to Look-Down-First choreography:
   *   0.18–1.00s: belly-straining rumble while looking down
   *   1.04s / 1.94s / 2.84s: 3 explosive wet pressurized bursts + heavy wet impact splats!
   */
  playBabyShit() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Tense funny straining pressure build while looking down at the baby belly (0.14 - 0.70s)
    const strain = ctx.createOscillator();
    const strainG = ctx.createGain();
    strain.type = 'triangle';
    strain.frequency.setValueAtTime(84, now + 0.14);
    strain.frequency.linearRampToValueAtTime(150, now + 0.68);
    strainG.gain.setValueAtTime(0.0001, now + 0.14);
    strainG.gain.linearRampToValueAtTime(0.20, now + 0.60);
    strainG.gain.exponentialRampToValueAtTime(0.0001, now + 0.74);
    strain.connect(strainG);
    strainG.connect(this.masterGain);
    strain.start(now + 0.14);
    strain.stop(now + 0.78);

    // 2. Three massive comic wet sputtering explosive volleys!
    const bursts = [
      { delay: 0.72, dur: 0.88, f0: 118, f1: 42, rate: 28 },
      { delay: 1.78, dur: 0.82, f0: 142, f1: 48, rate: 34 },
      { delay: 2.84, dur: 0.92, f0: 98,  f1: 36, rate: 23 }
    ];

    bursts.forEach((b) => {
      const st = now + b.delay;
      const osc = ctx.createOscillator();
      const flutter = ctx.createOscillator();
      const flutterG = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(b.f0, st);
      osc.frequency.exponentialRampToValueAtTime(b.f1, st + b.dur);

      flutter.type = 'square';
      flutter.frequency.value = b.rate;
      flutterG.gain.value = 32;
      flutter.connect(flutterG);
      flutterG.connect(osc.frequency);

      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(460, st);
      filt.frequency.exponentialRampToValueAtTime(150, st + b.dur);
      filt.Q.value = 2.4;

      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.42, st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, st + b.dur);

      osc.connect(filt);
      filt.connect(g);
      g.connect(this.masterGain);
      osc.start(st);
      flutter.start(st);
      osc.stop(st + b.dur + 0.04);
      flutter.stop(st + b.dur + 0.04);

      // Wet splat impact noise burst ~0.44s after launch right as globs plaster the room!
      const splatTime = st + 0.44;
      const sLen = Math.floor(ctx.sampleRate * 0.25);
      const sBuf = ctx.createBuffer(1, sLen, ctx.sampleRate);
      const sd = sBuf.getChannelData(0);
      for (let i = 0; i < sLen; i++) {
        sd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sLen, 1.7);
      }
      const sSrc = ctx.createBufferSource();
      sSrc.buffer = sBuf;
      const sFilt = ctx.createBiquadFilter();
      sFilt.type = 'bandpass';
      sFilt.frequency.setValueAtTime(720, splatTime);
      sFilt.frequency.exponentialRampToValueAtTime(175, splatTime + 0.22);
      sFilt.Q.value = 2.1;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.32, splatTime);
      sg.gain.exponentialRampToValueAtTime(0.0001, splatTime + 0.25);
      sSrc.connect(sFilt);
      sFilt.connect(sg);
      sg.connect(this.masterGain);
      sSrc.start(splatTime);
    });
  }

  /**
   * First-person newborn pressurized golden PISS fountain arc!
   * Synced to Look-Down-First choreography: launches at 0.94s -> sweeps Doctor -> Dad -> Mom!
   */
  playBabyPiss() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const start = now + 0.68;
    const dur = 6.20;

    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin(Math.min(1, i / (ctx.sampleRate * 0.20)) * Math.PI * 0.5)
        * Math.min(1, (len - i) / (ctx.sampleRate * 0.70));
      const bub = 0.70 + 0.30 * Math.sin(i * 0.015 + Math.sin(i * 0.0022) * 5.0);
      data[i] = (Math.random() * 2 - 1) * env * bub;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, start);
    bp.frequency.linearRampToValueAtTime(2550, start + 1.4);
    bp.frequency.linearRampToValueAtTime(2150, start + 3.4);
    bp.frequency.linearRampToValueAtTime(1850, start + 4.9);
    bp.frequency.linearRampToValueAtTime(1200, start + dur);
    bp.Q.value = 2.0;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 700;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.30, start + 0.18);
    g.gain.setValueAtTime(0.26, start + dur - 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    src.connect(bp);
    bp.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    g.connect(this.reverbNode);
    src.start(start);
  }
}
