/**
 * Soft synthesized WebAudio sound events for Diliveri.
 * Muted by default until the first user gesture unlocks AudioContext.
 */

export type SoundEvent =
  | 'swipe'
  | 'slide'
  | 'graze'
  | 'crash'
  | 'footstep'
  | 'jump'
  | 'land'
  | 'pickup'
  | 'deliver'
  | 'ui_tap'
  | 'coin_tick'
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
  | 'thermal_whoosh'
  | 'vehicle_mount'
  | 'vehicle_dismount'
  | 'bike_pedal'
  | 'bike_freewheel'
  | 'moto_shift'
  | 'van_shift'
  | 'van_door'
  | 'van_latch'
  | 'van_stall'
  | 'van_hiss'
  | 'grav_toggle'
  | 'grav_kick'
  | 'grav_rail'
  | 'grav_wall'
  | 'grav_slope_land'
  | 'mech_toggle'
  | 'mech_step'
  | 'mech_land'
  | 'mech_burst'
  | 'mech_overheat'
  | 'mech_cool_ready';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = true;
  private unlocked = false;

  // Continuous speed-reactive wind synth (zero per-frame allocations)
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  // Continuous crisp motorbike engine synth (follows RPM & gears with zero per-frame allocations)
  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Continuous harmonic air-hover hum for tier_4_gravboots (zero per-frame allocations)
  private gravOscA: OscillatorNode | null = null;
  private gravOscB: OscillatorNode | null = null;
  private gravFilter: BiquadFilterNode | null = null;
  private gravGain: GainNode | null = null;

  // Continuous deep heavy jet turbine rumble for tier_5_mech (zero per-frame allocations)
  private mechOscSub: OscillatorNode | null = null;
  private mechOscTurbine: OscillatorNode | null = null;
  private mechFilter: BiquadFilterNode | null = null;
  private mechGain: GainNode | null = null;

  private gestureHooked = false;

  private hookFirstGesture(): void {
    if (this.gestureHooked || typeof window === 'undefined') return;
    this.gestureHooked = true;
    const onGesture = () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      this.gestureHooked = false;
      this.unlock();
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  }

  private initContinuousNodes(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.ensureWindNodes();
    this.ensureEngineNodes();
    this.ensureGravNodes();
    this.ensureMechNodes();
  }

  /** Page hidden / backgrounded: stop the audio clock so nothing plays or drifts (resumeContext undoes it). */
  suspend(): void { try { void this.ctx?.suspend(); } catch { /* ignore */ } }
  resumeContext(): void { try { if (this.ctx?.state === 'suspended') void this.ctx.resume(); } catch { /* ignore */ } }

  unlock(): void {
    if (typeof window === 'undefined') return;
    const nav = navigator as Navigator & {
      userActivation?: { isActive: boolean; hasBeenActive: boolean };
    };
    if (nav.userActivation && !nav.userActivation.hasBeenActive && !nav.userActivation.isActive) {
      this.hookFirstGesture();
      return;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (!this.ctx) return;
    this.unlocked = true;
    if (this.ctx.state === 'running') {
      this.initContinuousNodes();
    } else if (this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          this.initContinuousNodes();
        })
        .catch(() => {});
    }
  }

  private ensureMechNodes(): void {
    if (!this.ctx || this.mechOscSub) return;
    const oscSub = this.ctx.createOscillator();
    oscSub.type = 'sawtooth';
    oscSub.frequency.value = 46;

    const oscTurbine = this.ctx.createOscillator();
    oscTurbine.type = 'triangle';
    oscTurbine.frequency.value = 112;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;
    filter.Q.value = 2.8;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    oscSub.connect(filter);
    oscTurbine.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    oscSub.start();
    oscTurbine.start();

    this.mechOscSub = oscSub;
    this.mechOscTurbine = oscTurbine;
    this.mechFilter = filter;
    this.mechGain = gain;
  }

  private ensureGravNodes(): void {
    if (!this.ctx || this.gravOscA) return;
    const oscA = this.ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 148;

    const oscB = this.ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 222;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    oscA.start();
    oscB.start();

    this.gravOscA = oscA;
    this.gravOscB = oscB;
    this.gravFilter = filter;
    this.gravGain = gain;
  }

  private ensureEngineNodes(): void {
    if (!this.ctx || this.engineOscMain) return;
    const oscMain = this.ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.value = 64;

    const oscSub = this.ctx.createOscillator();
    oscSub.type = 'triangle';
    oscSub.frequency.value = 32;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 2.4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    oscMain.connect(filter);
    oscSub.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    oscMain.start();
    oscSub.start();

    this.engineOscMain = oscMain;
    this.engineOscSub = oscSub;
    this.engineFilter = filter;
    this.engineGain = gain;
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

  /**
   * Smoothly modulates motorbike or heavy van engine pitch and resonance with live RPM & gear.
   * Safe to call every frame (zero allocations).
   */
  updateEngine(rpm: number, gear: number, active: boolean, profile: 'moto' | 'van' = 'moto'): void {
    if (!this.ctx || !this.engineGain || !this.engineOscMain || !this.engineOscSub || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !this.unlocked || this.ctx.state !== 'running' || !active) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.07);
      return;
    }
    const r = Math.max(0, Math.min(1, rpm));
    if (profile === 'van') {
      // Deeper, heavier low-RPM diesel/box-van rumble
      const baseFreq = 38 + r * 72 + (gear - 1) * 7.5;
      this.engineOscMain.frequency.setTargetAtTime(baseFreq, now, 0.06);
      this.engineOscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(145 + r * 390, now, 0.065);
      this.engineGain.gain.setTargetAtTime(0.028 + r * 0.046, now, 0.07);
      return;
    }
    const baseFreq = 58 + r * 145 + (gear - 1) * 14;
    this.engineOscMain.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.engineOscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.045);
    this.engineFilter.frequency.setTargetAtTime(220 + r * 780, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.024 + r * 0.042, now, 0.06);
  }

  /**
   * Smoothly modulates tier_4_gravboots air-hover hum and rail/brake resonance.
   * Safe to call every frame (zero allocations).
   */
  updateGravHum(speedNorm: number, braking: boolean, onRail: boolean, active: boolean): void {
    if (!this.ctx || !this.gravGain || !this.gravOscA || !this.gravOscB || !this.gravFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !this.unlocked || this.ctx.state !== 'running' || !active) {
      this.gravGain.gain.setTargetAtTime(0.0001, now, 0.07);
      return;
    }
    const s = Math.max(0, Math.min(1, speedNorm));
    const baseFreq = 132 + s * 175 + (onRail ? 120 : 0) + (braking ? 65 : 0);
    this.gravOscA.frequency.setTargetAtTime(baseFreq, now, 0.055);
    this.gravOscB.frequency.setTargetAtTime(baseFreq * (onRail ? 1.5 : 1.498), now, 0.055);
    this.gravFilter.frequency.setTargetAtTime(
      340 + s * 980 + (onRail ? 720 : 0) + (braking ? 520 : 0),
      now,
      0.05,
    );
    const targetGain = 0.011 + s * 0.026 + (onRail ? 0.024 : 0) + (braking ? 0.02 : 0);
    this.gravGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  /**
   * Smoothly modulates tier_5_mech deep turbine rumble & heat whine.
   * Safe to call every frame (zero allocations).
   */
  updateMechJet(thrustLevel: number, heatLevel: number, overheated: boolean, active: boolean): void {
    if (!this.ctx || !this.mechGain || !this.mechOscSub || !this.mechOscTurbine || !this.mechFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !this.unlocked || this.ctx.state !== 'running' || !active) {
      this.mechGain.gain.setTargetAtTime(0.0001, now, 0.07);
      return;
    }
    const t = Math.max(0, Math.min(1, thrustLevel));
    const h = Math.max(0, Math.min(1, heatLevel));
    const subFreq = 42 + t * 48 + h * 14;
    const turbFreq = 98 + t * 185 + h * 90 + (overheated ? 55 : 0);
    this.mechOscSub.frequency.setTargetAtTime(subFreq, now, 0.05);
    this.mechOscTurbine.frequency.setTargetAtTime(turbFreq, now, 0.05);
    this.mechFilter.frequency.setTargetAtTime(
      170 + t * 680 + h * 260 + (overheated ? 220 : 0),
      now,
      0.055,
    );
    const targetGain = 0.014 + t * 0.072 + (overheated ? 0.022 : h * 0.016);
    this.mechGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx) {
      if (this.windGain) {
        this.windGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      }
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      }
      if (this.gravGain) {
        this.gravGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      }
      if (this.mechGain) {
        this.mechGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
      }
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
      case 'swipe':
        this.playFilteredNoise(now, 0.05, 1500 * jitter, 0.04);
        break;
      case 'slide':
        this.playFilteredNoise(now, 0.16, 700 * jitter, 0.07);
        break;
      case 'graze':
        this.playFilteredNoise(now, 0.07, 1100 * jitter, 0.08);
        this.playTone(now, 'triangle', 240, 150, 0.08, 0.06);
        break;
      case 'crash':
        this.playTone(now, 'triangle', 150, 52, 0.28, 0.13);
        this.playFilteredNoise(now, 0.22, 380, 0.12);
        break;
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
      case 'coin_tick': // end-of-run count-up: a dry counter click with a faint metal ring, quiet so 12 in a row never grate
        this.playFilteredNoise(now, 0.014, 3400 * jitter, 0.022);
        this.playTone(now, 'triangle', 1320 * jitter, 1250 * jitter, 0.035, 0.022);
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
      case 'vehicle_mount':
        // Crisp kickstand flick & saddle hop
        this.playTone(now, 'triangle', 220 * jitter, 320 * jitter, 0.09, 0.075);
        this.playFilteredNoise(now + 0.04, 0.06, 900, 0.05);
        break;
      case 'vehicle_dismount':
        // Kickstand click & boots hitting pavement
        this.playTone(now, 'triangle', 290 * jitter, 180 * jitter, 0.09, 0.07);
        this.playFilteredNoise(now + 0.05, 0.055, 520, 0.06);
        break;
      case 'bike_pedal':
        // Subtle dry steel-chain tick ("Sên hơi khô dầu")
        this.playFilteredNoise(now, 0.024, 2100 * jitter, 0.032);
        this.playTone(now, 'triangle', 480 * jitter, 390 * jitter, 0.025, 0.018);
        break;
      case 'bike_freewheel':
        // Light airy ratcheting freewheel click on downhill coast
        this.playFilteredNoise(now, 0.016, 2900 * jitter, 0.025);
        break;
      case 'moto_shift':
        // Crisp mechanical gear click + brief exhaust bark
        this.playTone(now, 'sawtooth', 170 * jitter, 108 * jitter, 0.08, 0.055);
        this.playFilteredNoise(now, 0.045, 1450, 0.045);
        break;
      case 'van_shift':
        // Heavy gearbox clunk + deep intake sigh
        this.playTone(now, 'triangle', 105 * jitter, 64 * jitter, 0.11, 0.085);
        this.playFilteredNoise(now, 0.075, 620, 0.055);
        break;
      case 'van_door':
        // Heavy steel rear cargo door creak & stop
        this.playTone(now, 'triangle', 148 * jitter, 112 * jitter, 0.16, 0.075);
        this.playFilteredNoise(now + 0.03, 0.12, 820 * jitter, 0.065);
        break;
      case 'van_latch':
        // Crisp iron bolt sliding shut
        this.playTone(now, 'square', 340 * jitter, 220 * jitter, 0.045, 0.045);
        this.playTone(now + 0.045, 'triangle', 520 * jitter, 290 * jitter, 0.06, 0.07);
        break;
      case 'van_stall':
        // Sputtering diesel engine cough & metallic shudder
        this.playTone(now, 'sawtooth', 92, 34, 0.28, 0.09);
        this.playFilteredNoise(now + 0.05, 0.18, 340, 0.085);
        this.playTone(now + 0.19, 'triangle', 68, 38, 0.15, 0.075);
        break;
      case 'van_hiss':
        // High-pressure steam/gas release hiss
        this.playFilteredNoise(now, 0.34, 3200 * jitter, 0.085);
        this.playTone(now, 'sine', 640 * jitter, 410 * jitter, 0.24, 0.032);
        break;
      case 'grav_toggle':
        // Soft magnetic boot hum engage/release
        this.playTone(now, 'sine', 240 * jitter, 420 * jitter, 0.13, 0.065);
        this.playFilteredNoise(now + 0.02, 0.08, 1200, 0.035);
        break;
      case 'grav_kick':
        // Crisp skating edge stride push + airy slip
        this.playFilteredNoise(now, 0.095, 1650 * jitter, 0.065);
        this.playTone(now, 'triangle', 220 * jitter, 340 * jitter, 0.085, 0.055);
        break;
      case 'grav_rail':
        // Clean warm metallic rail lock chime
        this.playTone(now, 'triangle', 520 * jitter, 660 * jitter, 0.11, 0.065);
        this.playFilteredNoise(now, 0.075, 2400 * jitter, 0.055);
        break;
      case 'grav_wall':
        // Airy concrete wall-ride catch whoosh
        this.playFilteredNoise(now, 0.14, 1150 * jitter, 0.07);
        this.playTone(now, 'sine', 260 * jitter, 370 * jitter, 0.11, 0.05);
        break;
      case 'grav_slope_land':
        // Silky slope-aligned landing glide shimmer
        this.playTone(now, 'sine', 330 * jitter, 495 * jitter, 0.14, 0.065);
        this.playFilteredNoise(now, 0.1, 1450 * jitter, 0.045);
        break;
      case 'mech_toggle':
        // Heavy pneumatic exo-frame lock & hydraulic pressurize
        this.playTone(now, 'triangle', 120 * jitter, 210 * jitter, 0.14, 0.095);
        this.playFilteredNoise(now + 0.04, 0.14, 960 * jitter, 0.065);
        break;
      case 'mech_step':
        // Heavy armored mechanical footstep thud + crisp servo click
        this.playTone(now, 'triangle', 98 * jitter, 46 * jitter, 0.11, 0.11);
        this.playFilteredNoise(now, 0.065, 290 * jitter, 0.075);
        break;
      case 'mech_land':
        // Thunderous hydraulic shock-absorber touchdown
        this.playTone(now, 'sawtooth', 110 * jitter, 38 * jitter, 0.24, 0.12);
        this.playFilteredNoise(now, 0.19, 440 * jitter, 0.115);
        this.playFilteredNoise(now + 0.07, 0.16, 1700 * jitter, 0.045);
        break;
      case 'mech_burst':
        // Deep jet ignition punch + roaring exhaust rush
        this.playTone(now, 'sawtooth', 84 * jitter, 148 * jitter, 0.22, 0.11);
        this.playFilteredNoise(now, 0.28, 720 * jitter, 0.125);
        break;
      case 'mech_overheat':
        // Sharp high-pressure thermal vent steam hiss + descending turbine cutoff
        this.playFilteredNoise(now, 0.48, 2950 * jitter, 0.11);
        this.playTone(now, 'sawtooth', 240, 74, 0.34, 0.085);
        break;
      case 'mech_cool_ready':
        // Clean calm two-tone pressure-ready chime when heat drops below threshold
        this.playTone(now, 'sine', 392, 523.25, 0.14, 0.07);
        this.playFilteredNoise(now, 0.08, 1600, 0.03);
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
