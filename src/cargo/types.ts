import type { SoundEvent } from '../audio/sound';
import type {
  CargoHandleAction,
  CargoTagId,
  GearId,
  OrderOffer,
} from '../game/types';

/**
 * Shared mutable effect accumulator written by every CargoTag during a fixed step.
 * Pre-allocated once by CargoSimulator (zero per-frame allocations) and consumed
 * uniformly by every LocomotionMode (on foot, bike, moto, van, boots, mech, wings).
 */
export interface CargoEffectFrame {
  /** Extra horizontal world acceleration on the carrier (m/s²). */
  forceX: number;
  /** Extra vertical acceleration or buoyancy lift on the carrier (m/s²). */
  forceY: number;
  /** Extra horizontal world acceleration on the carrier (m/s²). */
  forceZ: number;
  /** Impulse velocity shove applied immediately (e.g. restless outburst, m/s). */
  impulseVx: number;
  impulseVz: number;
  /** Subtle steering/control drift noise (-1..1). */
  controlNoiseX: number;
  controlNoiseZ: number;
  /** Ground traction multiplier (1 = normal, <1 = slippery/floaty). */
  gripMultiplier: number;
  /** Effective gravity scale (1 = normal, <1 = buoyant lift). */
  gravityScale: number;
  /** Visual & physical lean bias (-1 left .. +1 right) from off-center float/shift. */
  tiltBias: number;
  /** Continuous integrity loss accumulated during this step (positive = damage). */
  integrityLoss: number;
  /** Target scarf warm instability glow (0..1). */
  scarfInstability: number;
  /** Visual parcel shake amplitude (0..1). */
  boxShake: number;
  /** Visual parcel lateral tilt (radians). */
  boxTiltZ: number;
  /** Visual parcel upward tug offset (meters). */
  boxLiftY: number;
  /** Camera trauma bump (0..1) from sudden cargo kick/shift. */
  cameraTrauma: number;
  /** Highest-priority one-shot sound event triggered this step, or null. */
  soundEvent: SoundEvent | null;
  /** Highest-priority one-line bible warning triggered this step, or null. */
  warningText: string | null;
  /** Whether a carried parcel currently needs player calming ("Vỗ thùng" / "Xả áp"). */
  needsHandle: boolean;
  handleAction: CargoHandleAction;
  /** Live max agitation/instability (0..1) for subtle diegetic feedback. */
  maxInstability: number;
}

/**
 * Per-parcel mutable runtime state pooled inside CargoSimulator (no per-frame allocations).
 */
export interface CargoParcelRuntime {
  orderId: string;
  slotIndex: number; // 0..3 in 2x2 grid (left col: 0,2; right col: 1,3)
  handleAction: CargoHandleAction;
  tags: CargoTagId[];
  weightKg: number;
  delivered: boolean;

  // Tag-specific continuous state (all plain scalars)
  shiftOffset: number; // -1..1 internal sliding mass position
  shiftVel: number; // internal sliding velocity
  stillTimer: number; // seconds standing still (keep_moving)
  agitation: number; // 0..1 restlessness meter (restless)
  calmTimer: number; // remaining seconds kept calm (e.g. calming_spray = 10s)
  heatLevel: number; // 0..1 heat received from neighbouring temp_spike
  warningCooldown: number; // throttles repeated warning sounds/banners
  scratchCooldown: number; // throttles scratching sound ticks
  tugPhase: number; // gentle oscillation phase for float_leak
}

/**
 * Precomputed grid adjacency & gear summary updated only when slots change or a parcel is delivered.
 */
export interface GridAnalysis {
  /** For each slot 0..3: whether it receives unshielded heat from an adjacent temp_spike. */
  heatedSlots: [boolean, boolean, boolean, boolean];
  /** For each slot 0..3: whether an adjacent heat_sink is shielding it. */
  shieldedSlots: [boolean, boolean, boolean, boolean];
  /** Net lateral float bias (-1 = left heavy float, 0 = balanced/anchored, +1 = right heavy float). */
  floatTiltSide: number;
  hasAnchorStrap: boolean;
  hasCalmingSpray: boolean;
  hasHeatSink: boolean;
  hasShockFoam: boolean;
  hasHeatConflict: boolean;
  hasHeatShieldActive: boolean;
  hasFloatTiltWarning: boolean;
}

export interface CargoTagUpdateContext {
  dt: number;
  time: number;
  speed: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  turningRate: number;
  grounded: boolean;
  justJumped: boolean;
  parcel: CargoParcelRuntime;
  grid: Readonly<GridAnalysis>;
  out: CargoEffectFrame;
}

export interface CargoImpactContext {
  kind: 'fall' | 'wall';
  impactSpeed: number;
  baseDamage: number;
  parcel: CargoParcelRuntime;
  grid: Readonly<GridAnalysis>;
}

export interface CargoHandleContext {
  parcel: CargoParcelRuntime;
  grid: Readonly<GridAnalysis>;
  out: CargoEffectFrame;
}

/**
 * Shared interface implemented by every cargo tag file in src/cargo/.
 * Adding a new cargo tag = 1 new file implementing CargoTag + 1 line in CARGO_TAG_REGISTRY.
 */
export interface CargoTag {
  readonly id: CargoTagId;
  readonly label: string;
  readonly note: string;
  onUpdate?(ctx: CargoTagUpdateContext): void;
  onImpact?(ctx: CargoImpactContext): number;
  onHandle?(ctx: CargoHandleContext): boolean;
}

export interface GearDef {
  id: GearId;
  name: string;
  effect: string;
}

export interface GridOrderLookup {
  [orderId: string]: OrderOffer | undefined;
}
