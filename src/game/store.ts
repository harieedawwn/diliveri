import { create } from 'zustand';
import { sound } from '../audio/sound';
import { BACKPACK_SLOTS } from '../cargo/gear';
import { VI } from '../content/vi';
import { createFlightTestOffer, FLIGHT_SPAWN } from '../world/flightZoneData';
import { PLAYER_SPAWN } from '../world/neighbourhoodData';
import { calculateRunResult, generateOrderOffers } from './rules';
import { loadSave, writeSave } from './save';
import type {
  ActiveParcel,
  ActiveRun,
  CargoHandleAction,
  ContextualPrompt,
  CourierGender,
  DebugStats,
  DeliveryResult,
  GamePhase,
  GearId,
  LocomotionId,
  OrderOffer,
  PackingSlotItem,
  QualitySetting,
  QualityTier,
  ZoneId,
} from './types';

function detectInitialAutoTier(): QualityTier {
  if (typeof window === 'undefined') return 'medium';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  if (coarse || cores <= 4) return 'medium';
  return 'high';
}

/**
 * Mutable high-frequency state updated inside useFrame.
 * NEVER subscribe to this inside React render; read in useFrame or low-Hz canvas minimap.
 */
export const runtimeState = {
  playerX: PLAYER_SPAWN.x,
  playerY: PLAYER_SPAWN.y,
  playerZ: PLAYER_SPAWN.z,
  playerYaw: PLAYER_SPAWN.yaw,
  playerVx: 0,
  playerVy: 0,
  playerVz: 0,
  playerSpeed: 0,
  grounded: true,
  cameraYaw: PLAYER_SPAWN.yaw - Math.PI,
  cameraPitch: 0.28,
  manualOrbitCooldown: 0,
  cameraTrauma: 0,
  scarfInstabilityFlash: 0, // 0..1 warm flash when cargo gets bumped/unstable
  cargoNeedsHandle: false,
  cargoHandleAction: 'pat' as CargoHandleAction,
  cargoHandleRequested: false, // set by UI/touch button, consumed inside simulation tick
  cargoInstability: 0, // 0..1 live max instability
  isFlying: false,
  flightPitch: 0,
  diveBlend: 0,
  skimFactor: 0,
  scarfEnergy: 1.0,
  wingDeploy: 0,
  debugStats: { fps: 60, drawCalls: 0, triangles: 0, quality: 'high' } as DebugStats,
};

export function resetPlayerToSpawn(zone: ZoneId = 'neighbourhood'): void {
  const spawn = zone === 'flight_test' ? FLIGHT_SPAWN : PLAYER_SPAWN;
  runtimeState.playerX = spawn.x;
  runtimeState.playerY = spawn.y;
  runtimeState.playerZ = spawn.z;
  runtimeState.playerYaw = spawn.yaw;
  runtimeState.playerVx = 0;
  runtimeState.playerVy = 0;
  runtimeState.playerVz = 0;
  runtimeState.playerSpeed = 0;
  runtimeState.grounded = true;
  runtimeState.cameraYaw = spawn.yaw - Math.PI;
  runtimeState.cameraPitch = zone === 'flight_test' ? 0.24 : 0.28;
  runtimeState.manualOrbitCooldown = 0;
  runtimeState.cameraTrauma = 0;
  runtimeState.scarfInstabilityFlash = 0;
  runtimeState.cargoNeedsHandle = false;
  runtimeState.cargoHandleRequested = false;
  runtimeState.cargoInstability = 0;
  runtimeState.isFlying = false;
  runtimeState.flightPitch = 0;
  runtimeState.diveBlend = 0;
  runtimeState.skimFactor = 0;
  runtimeState.scarfEnergy = 1.0;
  runtimeState.wingDeploy = 0;
}

interface GameStore {
  phase: GamePhase;
  activeZone: ZoneId;
  locomotionId: LocomotionId;
  flightResetSeq: number;
  gender: CourierGender;
  money: number;
  completedOrders: number;
  muted: boolean;
  audioUnlocked: boolean;

  qualitySetting: QualitySetting;
  effectiveQuality: QualityTier;

  orderAppOpen: boolean;
  packingOpen: boolean;
  offeredOrders: OrderOffer[];
  selectedOrderIds: string[];
  packingSlots: Array<PackingSlotItem | null>;
  activeRun: ActiveRun | null;
  lastResult: DeliveryResult | null;
  lastCompletedTemplateId: string | undefined;

  warningText: string | null;
  warningId: number;
  prompt: ContextualPrompt | null;

  setGender: (gender: CourierGender) => void;
  setQualitySetting: (setting: QualitySetting) => void;
  stepAutoQuality: (direction: 'down' | 'up') => void;
  startShift: () => void;
  endShift: () => void;
  enterFlightTestZone: () => void;
  exitFlightTestZone: () => void;
  setPaused: (paused: boolean) => void;
  toggleMute: () => void;
  unlockAudioOnGesture: () => void;

  openOrderApp: () => void;
  closeOrderApp: () => void;
  toggleSelectOrder: (orderId: string) => void;
  openPacking: () => void;
  closePackingToOrders: () => void;
  closePacking: () => void;
  setPackingSlots: (slots: Array<PackingSlotItem | null>) => void;
  autoPackSelectedOrders: () => void;
  departWithRun: () => void;

  triggerCargoHandle: () => void;
  damageActiveParcels: (amount: number, isImpact: boolean) => void;
  applyContinuousLoss: (amount: number) => void;
  deliverStop: (orderId: string) => void;
  nextTrip: () => void;

  setPrompt: (prompt: ContextualPrompt | null) => void;
  showWarning: (text: string) => void;
  clearWarning: () => void;
}

const initialSave = loadSave();
const initialQualitySetting: QualitySetting = initialSave.quality ?? 'auto';
const initialEffectiveQuality: QualityTier =
  initialQualitySetting === 'auto' ? detectInitialAutoTier() : initialQualitySetting;
runtimeState.debugStats.quality = initialEffectiveQuality;

let warningTimer: number | null = null;
let continuousLossAccum = 0;

function persist(state: {
  money: number;
  completedOrders: number;
  muted: boolean;
  gender: CourierGender;
  qualitySetting: QualitySetting;
}) {
  writeSave({
    version: 1,
    money: state.money,
    completedOrders: state.completedOrders,
    muted: state.muted,
    gender: state.gender,
    quality: state.qualitySetting,
  });
}

function buildInitialSlotsForOrders(orderIds: string[]): Array<PackingSlotItem | null> {
  const slots: Array<PackingSlotItem | null> = [null, null, null, null];
  for (let i = 0; i < Math.min(BACKPACK_SLOTS, orderIds.length); i++) {
    slots[i] = { kind: 'order', orderId: orderIds[i] };
  }
  return slots;
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: 'title',
  activeZone: 'neighbourhood',
  locomotionId: 'tier_0_foot',
  flightResetSeq: 0,
  gender: initialSave.gender,
  money: initialSave.money,
  completedOrders: initialSave.completedOrders,
  muted: initialSave.muted,
  audioUnlocked: false,

  qualitySetting: initialQualitySetting,
  effectiveQuality: initialEffectiveQuality,

  orderAppOpen: false,
  packingOpen: false,
  offeredOrders: generateOrderOffers(initialSave.completedOrders),
  selectedOrderIds: [],
  packingSlots: [null, null, null, null],
  activeRun: null,
  lastResult: null,
  lastCompletedTemplateId: undefined,

  warningText: null,
  warningId: 0,
  prompt: null,

  setGender: (gender: CourierGender) => {
    const state = get();
    if (state.gender === gender) return;
    state.unlockAudioOnGesture();
    sound.play('ui_tap');
    set({ gender });
    persist({ ...state, gender });
  },

  setQualitySetting: (setting: QualitySetting) => {
    const state = get();
    sound.play('ui_tap');
    const nextEffective: QualityTier =
      setting === 'auto' ? detectInitialAutoTier() : setting;
    runtimeState.debugStats.quality = nextEffective;
    set({ qualitySetting: setting, effectiveQuality: nextEffective });
    persist({ ...state, qualitySetting: setting });
  },

  stepAutoQuality: (direction: 'down' | 'up') => {
    const state = get();
    if (state.qualitySetting !== 'auto') return;
    const order: QualityTier[] = ['low', 'medium', 'high'];
    const idx = order.indexOf(state.effectiveQuality);
    const nextIdx =
      direction === 'down'
        ? Math.max(0, idx - 1)
        : Math.min(order.length - 1, idx + 1);
    if (nextIdx === idx) return;
    const nextTier = order[nextIdx];
    runtimeState.debugStats.quality = nextTier;
    set({ effectiveQuality: nextTier });
  },

  unlockAudioOnGesture: () => {
    const state = get();
    if (!state.audioUnlocked) {
      sound.unlock();
      sound.setMuted(false);
      set({ audioUnlocked: true, muted: false });
      persist({ ...state, muted: false });
    }
  },

  startShift: () => {
    const state = get();
    state.unlockAudioOnGesture();
    sound.play('ui_tap');
    document.body.dataset.state = 'playing';
    set({
      phase: 'playing',
      orderAppOpen: false,
      packingOpen: false,
      lastResult: null,
    });
  },

  endShift: () => {
    sound.play('ui_tap');
    sound.updateWind(0, false, false, false);
    resetPlayerToSpawn('neighbourhood');
    continuousLossAccum = 0;
    document.body.dataset.state = 'title';
    set((s) => ({
      phase: 'title',
      activeZone: 'neighbourhood',
      locomotionId: 'tier_0_foot',
      flightResetSeq: s.flightResetSeq + 1,
      orderAppOpen: false,
      packingOpen: false,
      selectedOrderIds: [],
      packingSlots: [null, null, null, null],
      activeRun: null,
      lastResult: null,
      prompt: null,
      warningText: null,
    }));
  },

  enterFlightTestZone: () => {
    const state = get();
    state.unlockAudioOnGesture();
    sound.play('ui_tap');
    resetPlayerToSpawn('flight_test');
    continuousLossAccum = 0;
    const testOffer = createFlightTestOffer();
    const testParcel: ActiveParcel = {
      order: testOffer,
      slotIndex: 0,
      integrity: 100,
      delivered: false,
      deliveredIntegrity: 100,
    };
    document.body.dataset.state = 'playing';
    set((s) => ({
      phase: 'playing',
      activeZone: 'flight_test',
      locomotionId: 'tier_6_bio',
      flightResetSeq: s.flightResetSeq + 1,
      orderAppOpen: false,
      packingOpen: false,
      selectedOrderIds: [],
      packingSlots: [{ kind: 'order', orderId: testOffer.id }, null, null, null],
      activeRun: {
        parcels: [testParcel],
        slots: [{ kind: 'order', orderId: testOffer.id }, null, null, null],
        equippedGear: [],
        foamCharges: 0,
        startedAt: performance.now(),
      },
      lastResult: null,
      prompt: null,
    }));
    get().showWarning(VI.flightTest.promptFlight);
  },

  exitFlightTestZone: () => {
    sound.play('ui_tap');
    sound.updateWind(0, false, false, false);
    resetPlayerToSpawn('neighbourhood');
    continuousLossAccum = 0;
    document.body.dataset.state = 'playing';
    set((s) => ({
      phase: 'playing',
      activeZone: 'neighbourhood',
      locomotionId: 'tier_0_foot',
      flightResetSeq: s.flightResetSeq + 1,
      orderAppOpen: false,
      packingOpen: false,
      selectedOrderIds: [],
      packingSlots: [null, null, null, null],
      activeRun: null,
      lastResult: null,
      prompt: null,
      warningText: null,
    }));
  },

  setPaused: (paused: boolean) => {
    const state = get();
    if (state.phase === 'title' || state.phase === 'result') return;
    sound.play('ui_tap');
    const nextPhase: GamePhase = paused ? 'paused' : 'playing';
    document.body.dataset.state = nextPhase;
    set({ phase: nextPhase, orderAppOpen: false, packingOpen: false });
  },

  toggleMute: () => {
    const state = get();
    const nextMuted = !state.muted;
    sound.unlock();
    sound.setMuted(nextMuted);
    if (!nextMuted) sound.play('ui_tap');
    set({ muted: nextMuted, audioUnlocked: true });
    persist({ ...state, muted: nextMuted });
  },

  openOrderApp: () => {
    const state = get();
    if (state.phase !== 'playing') return;
    state.unlockAudioOnGesture();
    sound.play('ui_tap');
    set({ orderAppOpen: true, packingOpen: false });
  },

  closeOrderApp: () => {
    sound.play('ui_tap');
    set({ orderAppOpen: false });
  },

  toggleSelectOrder: (orderId: string) => {
    const state = get();
    if (state.activeRun) return;
    const exists = state.selectedOrderIds.includes(orderId);
    let next: string[];
    if (exists) {
      next = state.selectedOrderIds.filter((id) => id !== orderId);
    } else {
      if (state.selectedOrderIds.length >= BACKPACK_SLOTS) return;
      next = [...state.selectedOrderIds, orderId];
    }
    sound.play('ui_tap');
    set({ selectedOrderIds: next });
  },

  openPacking: () => {
    const state = get();
    if (state.activeRun || state.selectedOrderIds.length === 0) return;
    sound.play('ui_tap');
    set({
      orderAppOpen: false,
      packingOpen: true,
      packingSlots: buildInitialSlotsForOrders(state.selectedOrderIds),
    });
  },

  closePackingToOrders: () => {
    sound.play('ui_tap');
    set({ packingOpen: false, orderAppOpen: true });
  },

  closePacking: () => {
    sound.play('ui_tap');
    set({ packingOpen: false });
  },

  setPackingSlots: (slots: Array<PackingSlotItem | null>) => {
    set({ packingSlots: slots.slice(0, BACKPACK_SLOTS) });
  },

  autoPackSelectedOrders: () => {
    const state = get();
    sound.play('ui_tap');
    set({ packingSlots: buildInitialSlotsForOrders(state.selectedOrderIds) });
  },

  departWithRun: () => {
    const state = get();
    if (state.activeRun || state.selectedOrderIds.length === 0) return;

    const offersById = new Map(state.offeredOrders.map((o) => [o.id, o]));
    const parcels: ActiveParcel[] = [];
    const equippedGear: GearId[] = [];

    for (let i = 0; i < BACKPACK_SLOTS; i++) {
      const slot = state.packingSlots[i];
      if (!slot) continue;
      if (slot.kind === 'order') {
        const order = offersById.get(slot.orderId);
        if (order) {
          parcels.push({
            order,
            slotIndex: i,
            integrity: 100,
            delivered: false,
            deliveredIntegrity: 100,
          });
        }
      } else if (slot.kind === 'gear') {
        equippedGear.push(slot.gearId);
      }
    }

    // Require every selected order to be placed in the 4-slot grid
    if (parcels.length !== state.selectedOrderIds.length) return;

    const foamCharges = equippedGear.filter((g) => g === 'shock_foam').length;
    continuousLossAccum = 0;

    sound.play('pickup');
    runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.14);

    set({
      orderAppOpen: false,
      packingOpen: false,
      selectedOrderIds: [],
      activeRun: {
        parcels,
        slots: [...state.packingSlots],
        equippedGear,
        foamCharges,
        startedAt: performance.now(),
      },
    });
  },

  triggerCargoHandle: () => {
    runtimeState.cargoHandleRequested = true;
  },

  damageActiveParcels: (amount: number, isImpact: boolean) => {
    const state = get();
    const run = state.activeRun;
    if (!run || amount <= 0) return;

    // Shock foam absorbs 1 heavy impact completely for carried parcels
    if (isImpact && run.foamCharges > 0) {
      sound.play('cargo_foam');
      runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.15);
      set({
        activeRun: {
          ...run,
          foamCharges: run.foamCharges - 1,
        },
      });
      state.showWarning(VI.warnings.parcelIntact);
      return;
    }

    sound.play('bump');
    runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.42);
    runtimeState.scarfInstabilityFlash = 1.0;

    const updatedParcels = run.parcels.map((p) => {
      if (p.delivered) return p;
      return {
        ...p,
        integrity: Math.max(0, Math.round(p.integrity - amount)),
      };
    });

    set({
      activeRun: {
        ...run,
        parcels: updatedParcels,
      },
    });
    state.showWarning(VI.warnings.parcelCracked);
  },

  applyContinuousLoss: (amount: number) => {
    const state = get();
    const run = state.activeRun;
    if (!run || amount <= 0) return;

    // Accumulate fractional damage smoothly so Zustand updates <= 2–3 Hz instead of 60 Hz
    continuousLossAccum += amount;
    if (continuousLossAccum < 1) return;

    const wholeLoss = Math.floor(continuousLossAccum);
    continuousLossAccum -= wholeLoss;

    const updatedParcels = run.parcels.map((p) => {
      if (p.delivered) return p;
      return {
        ...p,
        integrity: Math.max(0, p.integrity - wholeLoss),
      };
    });

    set({
      activeRun: {
        ...run,
        parcels: updatedParcels,
      },
    });
  },

  deliverStop: (orderId: string) => {
    const state = get();
    const run = state.activeRun;
    if (!run) return;

    const target = run.parcels.find((p) => p.order.id === orderId && !p.delivered);
    if (!target) return;

    sound.play('deliver');

    const updatedParcels = run.parcels.map((p) =>
      p.order.id === orderId
        ? { ...p, delivered: true, deliveredIntegrity: p.integrity }
        : p,
    );
    const remaining = updatedParcels.filter((p) => !p.delivered);

    // Intermediate stop in a multi-order run: confirm and keep moving to remaining stops
    if (remaining.length > 0) {
      set({
        activeRun: {
          ...run,
          parcels: updatedParcels,
        },
        prompt: null,
      });
      state.showWarning(
        target.integrity >= 90 ? VI.warnings.parcelIntact : VI.warnings.parcelCracked,
      );
      return;
    }

    // Final stop completed -> compute full multi-order result with Thưởng ghép đơn
    const result = calculateRunResult(updatedParcels);
    const nextMoney = state.money + result.totalPay;
    const nextCompleted = state.completedOrders + updatedParcels.length;
    const lastTemplateId = updatedParcels[updatedParcels.length - 1].order.templateId;

    persist({
      ...state,
      money: nextMoney,
      completedOrders: nextCompleted,
    });

    runtimeState.cargoNeedsHandle = false;
    runtimeState.cargoInstability = 0;
    continuousLossAccum = 0;

    document.body.dataset.state = 'result';
    set({
      phase: 'result',
      money: nextMoney,
      completedOrders: nextCompleted,
      lastResult: result,
      lastCompletedTemplateId: lastTemplateId,
      activeRun: null,
      selectedOrderIds: [],
      packingSlots: [null, null, null, null],
      prompt: null,
      warningText: null,
      offeredOrders: generateOrderOffers(nextCompleted, lastTemplateId),
    });
  },

  nextTrip: () => {
    const state = get();
    if (state.activeZone === 'flight_test') {
      state.enterFlightTestZone();
      return;
    }
    sound.play('ui_tap');
    document.body.dataset.state = 'playing';
    set({
      phase: 'playing',
      lastResult: null,
      orderAppOpen: true,
      packingOpen: false,
    });
  },

  setPrompt: (prompt: ContextualPrompt | null) => {
    const curr = get().prompt;
    if (
      curr?.type === prompt?.type &&
      curr?.label === prompt?.label &&
      curr?.hint === prompt?.hint &&
      curr?.orderId === prompt?.orderId
    ) {
      return;
    }
    set({ prompt });
  },

  showWarning: (text: string) => {
    if (warningTimer !== null) {
      window.clearTimeout(warningTimer);
    }
    set((s) => ({ warningText: text, warningId: s.warningId + 1 }));
    warningTimer = window.setTimeout(() => {
      set({ warningText: null });
      warningTimer = null;
    }, 2400);
  },

  clearWarning: () => {
    if (warningTimer !== null) {
      window.clearTimeout(warningTimer);
      warningTimer = null;
    }
    set({ warningText: null });
  },
}));
