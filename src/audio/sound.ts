/**
 * Soft synthesized WebAudio sound events for Diliveri.
 * Muted by default until the first user gesture unlocks AudioContext.
 */

export type SoundEvent =
  | 'footstep'
  | 'jump'
  | 'land'
  | 'pickup'
  | 'deliver'
  | 'ui_tap'
  | 'bump'
  | 'cargo_scratch'
  | 'cargo_pat'
  | 'cargo_vent'
  | 'cargo_thud'
  | 'cargo_foam'
  | 'cargo_tug'
  | 'cargo_heat'
  | 'wing_unfold'
  | 'wing_flap'
  | 'wing_fold'
  | 'ring_chime'
  | 'thermal_whoosh';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = true;
  private unlocked = false;

  // Continuous speed-reactive wind synth (zero per-frame allocations)
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this.ensureWindNodes();
  }

  private ensureWindNodes(): void {
    if (!this.ctx || this.windSource) return;
    const len = Math.floor(this.ctx.sampleRate * 2.0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-ish filtered noise for smooth rushing air
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.06) * 0.65;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.windSource = src;
    this.windFilter = filter;
    this.windGain = gain;
  }

  /**
   * Smoothly modulates continuous flight wind volume and pitch with airspeed, diving, and thermals.
   * Safe to call every frame (no allocations).
   */
  updateWind(speedNorm: number, inThermal: boolean, isDiving: boolean, active: boolean): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted || !this.unlocked || this.ctx.state !== 'running' || !active) {
      this.windGain.gain.setTargetAtTime(0.0001, now, 0.09);
      return;
    }
    const clamped = Math.max(0, Math.min(1, speedNorm));
    const targetGain = 0.012 + clamped * clamped * 0.13 + (inThermal ? 0.035 : 0) + (isDiving ? 0.045 : 0);
    const targetFreq = 260 + clamped * 1150 + (isDiving ? 380 : 0) + (inThermal ? 180 : 0);
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.08);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx && this.windGain) {
      this.windGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(event: SoundEvent): void {
    if (this.muted || !this.unlocked || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    switch (event) {
      case 'footstep':
        this.playFilteredNoise(now, 0.045, 420 * jitter, 0.055);
        break;
      case 'jump':
        this.playTone(now, 'sine', 210 * jitter, 330 * jitter, 0.11, 0.07);
        break;
      case 'land':
        this.playFilteredNoise(now, 0.08, 240 * jitter, 0.1);
        this.playTone(now, 'triangle', 145, 78, 0.09, 0.08);
        break;
      case 'ui_tap':
        this.playTone(now, 'sine', 520, 610, 0.055, 0.06);
        break;
      case 'pickup':
        this.playTone(now, 'triangle', 392, 523.25, 0.11, 0.08);
        this.playTone(now + 0.075, 'sine', 523.25, 659.25, 0.14, 0.075);
        break;
      case 'deliver':
        this.playTone(now, 'sine', 440, 440, 0.1, 0.075);
        this.playTone(now + 0.09, 'sine', 554.37, 554.37, 0.11, 0.075);
        this.playTone(now + 0.18, 'triangle', 659.25, 659.25, 0.22, 0.085);
        break;
      case 'bump':
        this.playTone(now, 'triangle', 160, 62, 0.18, 0.14);
        this.playFilteredNoise(now, 0.12, 320, 0.11);
        break;
      case 'cargo_scratch':
        this.playFilteredNoise(now, 0.055, 1650 * jitter, 0.08);
        this.playFilteredNoise(now + 0.08, 0.065, 1920 * jitter, 0.09);
        this.playTone(now + 0.04, 'triangle', 190 * jitter, 140, 0.07, 0.05);
        break;
      case 'cargo_pat':
        this.playTone(now, 'triangle', 185 * jitter, 115, 0.07, 0.095);
        this.playTone(now + 0.12, 'triangle', 195 * jitter, 120, 0.075, 0.09);
        break;
      case 'cargo_vent':
        this.playFilteredNoise(now, 0.24, 2400 * jitter, 0.095);
        this.playTone(now, 'sine', 520, 290, 0.18, 0.045);
        break;
      case 'cargo_thud':
        this.playTone(now, 'triangle', 115 * jitter, 58, 0.13, 0.1);
        this.playFilteredNoise(now, 0.06, 280, 0.065);
        break;
      case 'cargo_foam':
        this.playTone(now, 'sine', 240, 145, 0.14, 0.09);
        this.playFilteredNoise(now, 0.09, 680, 0.06);
        break;
      case 'cargo_tug':
        this.playTone(now, 'sine', 280 * jitter, 420 * jitter, 0.16, 0.055);
        break;
      case 'cargo_heat':
        this.playTone(now, 'sine', 310 * jitter, 275 * jitter, 0.12, 0.045);
        break;
      case 'wing_unfold':
        // Soft airy cloth-feather unfurl + warm harmonic lift
        this.playFilteredNoise(now, 0.26, 980 * jitter, 0.09);
        this.playTone(now, 'sine', 290 * jitter, 490 * jitter, 0.22, 0.065);
        break;
      case 'wing_flap':
        // Plush deep feather downstroke whoosh
        this.playFilteredNoise(now, 0.19, 540 * jitter, 0.11);
        this.playTone(now, 'triangle', 175 * jitter, 118 * jitter, 0.16, 0.07);
        break;
      case 'wing_fold':
        // Gentle scarf settle on touchdown
        this.playFilteredNoise(now, 0.14, 620 * jitter, 0.06);
        this.playTone(now, 'sine', 360 * jitter, 220 * jitter, 0.14, 0.045);
        break;
      case 'ring_chime':
        // Calm warm fifth chime when threading a sky ring
        this.playTone(now, 'sine', 523.25 * jitter, 523.25, 0.18, 0.07);
        this.playTone(now + 0.07, 'triangle', 783.99 * jitter, 783.99, 0.26, 0.065);
        break;
      case 'thermal_whoosh':
        // Gentle rising warm updraft shimmer
        this.playFilteredNoise(now, 0.3, 1280 * jitter, 0.065);
        this.playTone(now, 'sine', 330, 440, 0.24, 0.04);
        break;
    }
  }

  private playTone(
    startTime: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  private playFilteredNoise(
    startTime: number,
    duration: number,
    cutoffHz: number,
    volume: number,
  ): void {
    if (!this.ctx) return;
    const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
  }
}

export const sound = new SoundEngine();
