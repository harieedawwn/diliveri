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
  | 'bump';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = true;
  private unlocked = false;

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
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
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
