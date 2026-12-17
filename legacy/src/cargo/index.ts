import type { ActiveRun, CargoTagId, OrderOffer } from '../game/types';
import { fragileTag } from './fragile';
import { floatLeakTag } from './floatLeak';
import { createEmptyGridAnalysis, evaluateGridInteractions } from './gear';
import { keepMovingTag } from './keepMoving';
import { restlessTag } from './restless';
import { tempSpikeTag } from './tempSpike';
import type {
  CargoEffectFrame,
  CargoHandleContext,
  CargoImpactContext,
  CargoParcelRuntime,
  CargoTag,
  CargoTagUpdateContext,
  GridAnalysis,
  GridOrderLookup,
} from './types';
import { weightShiftTag } from './weightShift';

/**
 * Danh bạ thuộc tính kiện hàng (Cargo Tag Registry).
 * Thêm thuộc tính mới = 1 tệp trong src/cargo/ + 1 dòng đăng ký tại CARGO_TAG_REGISTRY dưới đây.
 */
export const CARGO_TAG_REGISTRY: Record<CargoTagId, CargoTag> = {
  weight_shift: weightShiftTag,
  fragile: fragileTag,
  keep_moving: keepMovingTag,
  restless: restlessTag,
  float_leak: floatLeakTag,
  temp_spike: tempSpikeTag,
};

export function getCargoTag(id: CargoTagId): CargoTag {
  return CARGO_TAG_REGISTRY[id];
}

export function createEmptyEffectFrame(): CargoEffectFrame {
  return {
    forceX: 0,
    forceY: 0,
    forceZ: 0,
    impulseVx: 0,
    impulseVz: 0,
    controlNoiseX: 0,
    controlNoiseZ: 0,
    gripMultiplier: 1,
    gravityScale: 1,
    tiltBias: 0,
    integrityLoss: 0,
    scarfInstability: 0,
    boxShake: 0,
    boxTiltZ: 0,
    boxLiftY: 0,
    cameraTrauma: 0,
    soundEvent: null,
    warningText: null,
    needsHandle: false,
    handleAction: 'pat',
    maxInstability: 0,
  };
}

function resetEffectFrame(frame: CargoEffectFrame): void {
  frame.forceX = 0;
  frame.forceY = 0;
  frame.forceZ = 0;
  frame.impulseVx = 0;
  frame.impulseVz = 0;
  frame.controlNoiseX = 0;
  frame.controlNoiseZ = 0;
  frame.gripMultiplier = 1;
  frame.gravityScale = 1;
  frame.tiltBias = 0;
  frame.integrityLoss = 0;
  frame.scarfInstability = 0;
  frame.boxShake = 0;
  frame.boxTiltZ = 0;
  frame.boxLiftY = 0;
  frame.cameraTrauma = 0;
  frame.soundEvent = null;
  frame.warningText = null;
  frame.needsHandle = false;
  frame.handleAction = 'pat';
  frame.maxInstability = 0;
}

/**
 * Zero-allocation fixed-timestep cargo simulator.
 * All per-frame objects (effect frame, update context, parcel pool, grid analysis)
 * are allocated once and reused across every physics tick.
 */
export class CargoSimulator {
  readonly effect: CargoEffectFrame = createEmptyEffectFrame();
  readonly grid: GridAnalysis = createEmptyGridAnalysis();

  private parcels: CargoParcelRuntime[] = [];
  private deliveredSet = new Set<string>();
  private orderLookup: GridOrderLookup = {};
  private simTime = 0;
  private syncedRunRef: ActiveRun | null = null;
  private syncedDeliveredCount = -1;

  // Reusable contexts to guarantee zero allocations inside update()
  private readonly updateCtx: CargoTagUpdateContext;
  private readonly impactCtx: CargoImpactContext;
  private readonly handleCtx: CargoHandleContext;

  constructor() {
    const dummyParcel: CargoParcelRuntime = {
      orderId: '',
      slotIndex: 0,
      handleAction: 'pat',
      tags: [],
      weightKg: 1,
      delivered: true,
      shiftOffset: 0,
      shiftVel: 0,
      stillTimer: 0,
      agitation: 0,
      calmTimer: 0,
      heatLevel: 0,
      warningCooldown: 0,
      scratchCooldown: 0,
      tugPhase: 0,
    };

    this.updateCtx = {
      dt: 0,
      time: 0,
      speed: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      turningRate: 0,
      grounded: true,
      justJumped: false,
      parcel: dummyParcel,
      grid: this.grid,
      out: this.effect,
    };
    this.impactCtx = {
      kind: 'fall',
      impactSpeed: 0,
      baseDamage: 0,
      parcel: dummyParcel,
      grid: this.grid,
    };
    this.handleCtx = {
      parcel: dummyParcel,
      grid: this.grid,
      out: this.effect,
    };
  }

  /** Synchronizes simulator pool when a new ActiveRun starts or a stop gets delivered. */
  syncRun(run: ActiveRun | null): void {
    if (!run) {
      if (this.syncedRunRef !== null) {
        this.parcels.length = 0;
        this.deliveredSet.clear();
        this.syncedRunRef = null;
        this.syncedDeliveredCount = -1;
        resetEffectFrame(this.effect);
      }
      return;
    }

    let deliveredCount = 0;
    for (let i = 0; i < run.parcels.length; i++) {
      if (run.parcels[i].delivered) deliveredCount += 1;
    }

    if (run === this.syncedRunRef && deliveredCount === this.syncedDeliveredCount) {
      return;
    }

    const isNewRun = run !== this.syncedRunRef;
    this.syncedRunRef = run;
    this.syncedDeliveredCount = deliveredCount;

    this.deliveredSet.clear();
    // Clear previous lookup keys without reallocating map object
    for (const k in this.orderLookup) {
      delete this.orderLookup[k];
    }

    if (isNewRun) {
      this.parcels.length = 0;
      for (let i = 0; i < run.parcels.length; i++) {
        const ap = run.parcels[i];
        this.orderLookup[ap.order.id] = ap.order;
        if (ap.delivered) this.deliveredSet.add(ap.order.id);
        this.parcels.push({
          orderId: ap.order.id,
          slotIndex: ap.slotIndex,
          handleAction: ap.order.handleAction,
          tags: ap.order.tags,
          weightKg: ap.order.weightKg,
          delivered: ap.delivered,
          shiftOffset: 0,
          shiftVel: 0,
          stillTimer: 0,
          agitation: 0,
          calmTimer: 0,
          heatLevel: 0,
          warningCooldown: 0,
          scratchCooldown: 0,
          tugPhase: i * 1.7,
        });
      }
    } else {
      for (let i = 0; i < run.parcels.length; i++) {
        const ap = run.parcels[i];
        this.orderLookup[ap.order.id] = ap.order;
        if (ap.delivered) this.deliveredSet.add(ap.order.id);
        if (this.parcels[i]) {
          this.parcels[i].delivered = ap.delivered;
        }
      }
    }

    evaluateGridInteractions(run.slots, this.orderLookup, this.deliveredSet, this.grid);
  }

  /** Direct load helper for deterministic unit tests. */
  loadForTest(
    orders: ReadonlyArray<{ order: OrderOffer; slotIndex: number }>,
    slots: ActiveRun['slots'],
  ): void {
    const mockRun: ActiveRun = {
      parcels: orders.map((o) => ({
        order: o.order,
        slotIndex: o.slotIndex,
        integrity: 100,
        delivered: false,
        deliveredIntegrity: 100,
      })),
      slots,
      equippedGear: [],
      foamCharges: 0,
      startedAt: 0,
    };
    this.syncedRunRef = null;
    this.syncRun(mockRun);
  }

  /** Steps all active parcels' cargo tags and writes aggregated effects into `this.effect`. */
  update(
    dt: number,
    speed: number,
    vx: number,
    vy: number,
    vz: number,
    yaw: number,
    turningRate: number,
    grounded: boolean,
    justJumped: boolean,
  ): Readonly<CargoEffectFrame> {
    resetEffectFrame(this.effect);
    if (this.parcels.length === 0) return this.effect;

    this.simTime += dt;
    const ctx = this.updateCtx;
    ctx.dt = dt;
    ctx.time = this.simTime;
    ctx.speed = speed;
    ctx.vx = vx;
    ctx.vy = vy;
    ctx.vz = vz;
    ctx.yaw = yaw;
    ctx.turningRate = turningRate;
    ctx.grounded = grounded;
    ctx.justJumped = justJumped;

    for (let i = 0; i < this.parcels.length; i++) {
      const p = this.parcels[i];
      if (p.delivered) continue;

      if (p.warningCooldown > 0) p.warningCooldown = Math.max(0, p.warningCooldown - dt);
      if (p.scratchCooldown > 0) p.scratchCooldown = Math.max(0, p.scratchCooldown - dt);
      p.heatLevel = this.grid.heatedSlots[p.slotIndex] ? 1 : 0;

      ctx.parcel = p;
      for (let t = 0; t < p.tags.length; t++) {
        const tag = CARGO_TAG_REGISTRY[p.tags[t]];
        tag.onUpdate?.(ctx);
      }
    }

    return this.effect;
  }

  /** Computes tag-adjusted impact damage across active parcels (highest impact damage wins). */
  evaluateImpact(kind: 'fall' | 'wall', impactSpeed: number, baseDamage: number): number {
    if (baseDamage <= 0 || this.parcels.length === 0) return baseDamage;

    let worst = baseDamage;
    const ctx = this.impactCtx;
    ctx.kind = kind;
    ctx.impactSpeed = impactSpeed;
    ctx.baseDamage = baseDamage;

    for (let i = 0; i < this.parcels.length; i++) {
      const p = this.parcels[i];
      if (p.delivered) continue;
      ctx.parcel = p;
      for (let t = 0; t < p.tags.length; t++) {
        const tag = CARGO_TAG_REGISTRY[p.tags[t]];
        if (tag.onImpact) {
          const d = tag.onImpact(ctx);
          if (d > worst) worst = d;
        }
      }
    }
    return worst;
  }

  /** Player triggers cargo handle action ("Vỗ thùng" / "Xả áp") to calm restless parcels. */
  handleCargo(): boolean {
    let handledAny = false;
    const ctx = this.handleCtx;
    this.effect.soundEvent = null;

    for (let i = 0; i < this.parcels.length; i++) {
      const p = this.parcels[i];
      if (p.delivered) continue;
      ctx.parcel = p;
      for (let t = 0; t < p.tags.length; t++) {
        const tag = CARGO_TAG_REGISTRY[p.tags[t]];
        if (tag.onHandle && tag.onHandle(ctx)) {
          handledAny = true;
        }
      }
    }
    return handledAny;
  }

  /** Exposes parcel runtime array for read-only inspection (e.g. tests). */
  getParcels(): ReadonlyArray<Readonly<CargoParcelRuntime>> {
    return this.parcels;
  }
}

export * from './gear';
export * from './types';
