import type {
  ActiveParcel,
  CargoHandleAction,
  RoadsideIncidentPhase,
  RoadsideIncidentSnapshot,
  RoadsideIncidentType,
} from '../game/types';
import type { SoundEvent } from '../audio/sound';
import type { VanIncidentForceInput } from '../locomotion/types';

export interface IncidentStepParams {
  dt: number;
  drivingVan: boolean;
  vanSpeed: number;
  parcels: ReadonlyArray<ActiveParcel>;
  latchLocked: boolean;
  hasVanLatchUpgrade: boolean;
  /** True while player is holding the interact button at the open rear doors */
  interactHeld: boolean;
  /** True on the single frame the player presses interact at the open rear doors */
  interactPressed: boolean;
}

export interface IncidentStepResult {
  snapshot: Readonly<RoadsideIncidentSnapshot>;
  forceInput: Readonly<VanIncidentForceInput>;
  soundEvent: SoundEvent | null;
  justTriggered: boolean;
  justResolved: boolean;
  /** Visual animation parameters for 3D van cargo bay props */
  crateShake: number;
  steamIntensity: number;
  crateHoverY: number;
  strapTension: number;
}

/**
 * Pure, zero-allocation state machine for van roadside incidents.
 *
 * Three physical, visually readable incidents while driving tier_3_van with strange cargo:
 * 1. creature_stall ("Vỗ thùng"): rocking creature crate stalls the engine; 4-5 pats calm it (~5-8s).
 * 2. pressure_pull ("Xả áp"): over-pressurized cooler pulls steering sideways & hisses steam; venting ~3.2s cools it (~6-10s).
 * 3. float_rollback ("Kéo dây níu"): buoyant crate lifts rear suspension & rolls van back; 4 tugs haul & strap it down (~6-9s).
 *
 * Never opens a menu — resolved physically at the open rear cargo doors in 5-20 seconds.
 */
export class RoadsideIncidentController {
  private type: RoadsideIncidentType | null = null;
  private phase: RoadsideIncidentPhase = 'idle';
  private progress = 0;
  private intensity = 0;
  private buildupTimer = 0;
  private cooldownTimer = 8.0;
  private pullSign = 1;
  private soundLoopTimer = 0;
  private resolvedDisplayTimer = 0;
  private cycleIndex = 0;

  private readonly snapshot: RoadsideIncidentSnapshot = {
    type: null,
    phase: 'idle',
    progress: 0,
    intensity: 0,
    stalled: false,
    lateralPull: 0,
    rollbackFactor: 0,
    actionKind: 'pat',
  };

  private readonly forceInput: VanIncidentForceInput = {
    stalled: false,
    lateralPull: 0,
    rollbackFactor: 0,
    shudder: 0,
  };

  private readonly result: IncidentStepResult = {
    snapshot: this.snapshot,
    forceInput: this.forceInput,
    soundEvent: null,
    justTriggered: false,
    justResolved: false,
    crateShake: 0,
    steamIntensity: 0,
    crateHoverY: 0,
    strapTension: 1,
  };

  reset(): void {
    this.type = null;
    this.phase = 'idle';
    this.progress = 0;
    this.intensity = 0;
    this.buildupTimer = 0;
    this.cooldownTimer = 8.0;
    this.soundLoopTimer = 0;
    this.resolvedDisplayTimer = 0;
    this.syncOutputs(null, false, false);
  }

  getPhase(): RoadsideIncidentPhase {
    return this.phase;
  }

  getType(): RoadsideIncidentType | null {
    return this.type;
  }

  isActive(): boolean {
    return this.phase === 'active_driving' || this.phase === 'doors_open';
  }

  /**
   * Selects the best incident type for the currently carried parcels,
   * cycling cleanly if multiple anomalous tags are carried.
   */
  pickIncidentForParcels(parcels: ReadonlyArray<ActiveParcel>): RoadsideIncidentType | null {
    let hasRestless = false;
    let hasPressure = false;
    let hasFloat = false;

    for (let i = 0; i < parcels.length; i++) {
      const p = parcels[i];
      if (p.delivered) continue;
      const tags = p.order.tags;
      if (tags.includes('restless')) hasRestless = true;
      if (tags.includes('temp_spike') || tags.includes('keep_moving')) hasPressure = true;
      if (tags.includes('float_leak')) hasFloat = true;
    }

    const candidates: RoadsideIncidentType[] = [];
    if (hasRestless) candidates.push('creature_stall');
    if (hasPressure) candidates.push('pressure_pull');
    if (hasFloat) candidates.push('float_rollback');

    if (candidates.length === 0) return null;
    const picked = candidates[this.cycleIndex % candidates.length];
    this.cycleIndex += 1;
    return picked;
  }

  /**
   * Immediately triggers a roadside incident (used both organically on buildup
   * and by the ?debug "Gây sự cố" button or automated tests).
   */
  triggerIncident(forcedType?: RoadsideIncidentType): SoundEvent {
    const chosen: RoadsideIncidentType =
      forcedType ??
      (['creature_stall', 'pressure_pull', 'float_rollback'] as const)[
        this.cycleIndex++ % 3
      ];
    this.type = chosen;
    this.phase = 'active_driving';
    this.progress = 0;
    this.intensity = 1.0;
    this.buildupTimer = 0;
    this.pullSign = this.pullSign > 0 ? -1 : 1;
    this.soundLoopTimer = 1.1;

    const triggerSound: SoundEvent =
      chosen === 'creature_stall'
        ? 'van_stall'
        : chosen === 'pressure_pull'
          ? 'van_hiss'
          : 'cargo_tug';
    this.syncOutputs(triggerSound, true, false);
    return triggerSound;
  }

  /** Opens the van rear doors to begin the hands-on resolution. */
  openRearDoors(): SoundEvent {
    if (this.phase === 'active_driving') {
      this.phase = 'doors_open';
      this.soundLoopTimer = 0.6;
    }
    this.syncOutputs('van_door', false, false);
    return 'van_door';
  }

  /** Closes the van rear doors (e.g. if player walks away before finishing). */
  closeRearDoors(): SoundEvent {
    if (this.phase === 'doors_open') {
      this.phase = 'active_driving';
    }
    this.syncOutputs('van_latch', false, false);
    return 'van_latch';
  }

  /**
   * Performs one hands-on interaction pulse or continuous vent step at the open rear doors.
   * Returns true on the step that completes resolution.
   */
  applyHandlingAction(dt: number, pressed: boolean, held: boolean): { sound: SoundEvent | null; resolved: boolean } {
    if (this.phase !== 'doors_open' || !this.type) {
      return { sound: null, resolved: false };
    }

    let sound: SoundEvent | null = null;

    if (this.type === 'creature_stall') {
      // Rhythmic patting ("Vỗ thùng"): 4 crisp pats (~5-8s total including getting out & opening doors)
      if (pressed) {
        this.progress = Math.min(1, this.progress + 0.25);
        sound = 'cargo_pat';
      }
    } else if (this.type === 'pressure_pull') {
      // Vent pressure ("Xả áp"): hold to vent smoothly (~3.0s) OR tap repeatedly (4-5 taps)
      if (pressed) {
        this.progress = Math.min(1, this.progress + 0.22);
        sound = 'van_hiss';
      } else if (held) {
        this.progress = Math.min(1, this.progress + 0.34 * dt);
        this.soundLoopTimer -= dt;
        if (this.soundLoopTimer <= 0) {
          this.soundLoopTimer = 0.55;
          sound = 'cargo_vent';
        }
      }
    } else if (this.type === 'float_rollback') {
      // Re-strap floating crate ("Kéo dây níu"): 4 crisp tugs haul the crate back onto the bay floor
      if (pressed) {
        this.progress = Math.min(1, this.progress + 0.26);
        sound = 'cargo_tug';
      } else if (held) {
        this.progress = Math.min(1, this.progress + 0.28 * dt);
      }
    }

    this.intensity = Math.max(0.05, 1 - this.progress * 0.95);

    if (this.progress >= 0.999) {
      this.progress = 1;
      this.intensity = 0;
      this.phase = 'resolved';
      this.resolvedDisplayTimer = 1.1;
      this.cooldownTimer = 26.0;
      return { sound: 'van_latch', resolved: true };
    }

    return { sound, resolved: false };
  }

  step(params: IncidentStepParams): Readonly<IncidentStepResult> {
    const dt = Math.min(0.05, Math.max(0, params.dt));
    let soundEvent: SoundEvent | null = null;
    let justTriggered = false;
    let justResolved = false;

    if (this.phase === 'resolved') {
      this.resolvedDisplayTimer -= dt;
      if (this.resolvedDisplayTimer <= 0) {
        this.phase = 'idle';
        this.type = null;
        this.progress = 0;
      }
      this.syncOutputs(null, false, false);
      return this.result;
    }

    if (this.phase === 'idle') {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);

      if (params.drivingVan && params.vanSpeed > 4.2 && this.cooldownTimer <= 0) {
        const candidate = this.pickCandidateWithoutAdvancing(params.parcels);
        if (candidate) {
          // Locking the rear steel bolt + van_latch upgrade slows incident buildup noticeably
          const latchFactor = params.latchLocked
            ? params.hasVanLatchUpgrade
              ? 0.52
              : 0.65
            : 1.0;
          this.buildupTimer += dt * latchFactor;
          // Organic trigger after ~14-21s of driving anomalous cargo
          if (this.buildupTimer >= 14.0) {
            const chosen = this.pickIncidentForParcels(params.parcels) ?? candidate;
            soundEvent = this.triggerIncident(chosen);
            justTriggered = true;
          }
        }
      }
      this.syncOutputs(soundEvent, justTriggered, false);
      return this.result;
    }

    if (this.phase === 'active_driving') {
      // Periodic diegetic audio tells (scratching, hissing, elastic creak) so player hears & sees what's wrong
      this.soundLoopTimer -= dt;
      if (this.soundLoopTimer <= 0) {
        if (this.type === 'creature_stall') {
          soundEvent = 'cargo_scratch';
          this.soundLoopTimer = 1.65;
        } else if (this.type === 'pressure_pull') {
          soundEvent = 'van_hiss';
          this.soundLoopTimer = 1.85;
        } else if (this.type === 'float_rollback') {
          soundEvent = 'cargo_tug';
          this.soundLoopTimer = 1.9;
        }
      }
      this.syncOutputs(soundEvent, false, false);
      return this.result;
    }

    if (this.phase === 'doors_open') {
      const handled = this.applyHandlingAction(dt, params.interactPressed, params.interactHeld);
      soundEvent = handled.sound;
      justResolved = handled.resolved;

      if (!justResolved && !soundEvent) {
        this.soundLoopTimer -= dt;
        if (this.soundLoopTimer <= 0) {
          if (this.type === 'creature_stall') {
            soundEvent = 'cargo_scratch';
            this.soundLoopTimer = 1.4;
          } else if (this.type === 'pressure_pull') {
            soundEvent = 'van_hiss';
            this.soundLoopTimer = 1.5;
          } else if (this.type === 'float_rollback') {
            soundEvent = 'cargo_tug';
            this.soundLoopTimer = 1.7;
          }
        }
      }
      this.syncOutputs(soundEvent, false, justResolved);
      return this.result;
    }

    this.syncOutputs(null, false, false);
    return this.result;
  }

  private pickCandidateWithoutAdvancing(parcels: ReadonlyArray<ActiveParcel>): RoadsideIncidentType | null {
    for (let i = 0; i < parcels.length; i++) {
      const p = parcels[i];
      if (p.delivered) continue;
      if (p.order.tags.includes('restless')) return 'creature_stall';
      if (p.order.tags.includes('temp_spike') || p.order.tags.includes('keep_moving')) return 'pressure_pull';
      if (p.order.tags.includes('float_leak')) return 'float_rollback';
    }
    return null;
  }

  private getActionKind(t: RoadsideIncidentType | null): CargoHandleAction {
    if (t === 'pressure_pull') return 'vent';
    if (t === 'float_rollback') return 'tug';
    return 'pat';
  }

  private syncOutputs(
    soundEvent: SoundEvent | null,
    justTriggered: boolean,
    justResolved: boolean,
  ): void {
    const active = this.phase === 'active_driving' || this.phase === 'doors_open';
    const drivingDisrupt = this.phase === 'active_driving';

    const stalled = drivingDisrupt && this.type === 'creature_stall';
    const lateralPull = drivingDisrupt && this.type === 'pressure_pull' ? this.pullSign * 0.85 : 0;
    const rollbackFactor = drivingDisrupt && this.type === 'float_rollback' ? 0.92 : 0;
    const shudder = active && this.type === 'creature_stall' ? this.intensity : 0;

    this.snapshot.type = this.type;
    this.snapshot.phase = this.phase;
    this.snapshot.progress = this.progress;
    this.snapshot.intensity = this.intensity;
    this.snapshot.stalled = stalled;
    this.snapshot.lateralPull = lateralPull;
    this.snapshot.rollbackFactor = rollbackFactor;
    this.snapshot.actionKind = this.getActionKind(this.type);

    this.forceInput.stalled = stalled;
    this.forceInput.lateralPull = lateralPull;
    this.forceInput.rollbackFactor = rollbackFactor;
    this.forceInput.shudder = shudder;

    this.result.soundEvent = soundEvent;
    this.result.justTriggered = justTriggered;
    this.result.justResolved = justResolved;
    this.result.crateShake = active && this.type === 'creature_stall' ? this.intensity : 0;
    this.result.steamIntensity = active && this.type === 'pressure_pull' ? this.intensity : 0;
    this.result.crateHoverY =
      active && this.type === 'float_rollback' ? this.intensity * 0.72 : 0;
    this.result.strapTension =
      active && this.type === 'float_rollback' ? 0.15 + this.progress * 0.85 : 1;
  }
}
