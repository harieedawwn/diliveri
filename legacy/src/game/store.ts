import { create } from 'zustand';
import { sound } from '../audio/sound';
import { getTierSpec, getUpgradeSpec } from '../config/progression';
import { VI } from '../content/vi';
import { VEHICLE_SPAWNS } from '../world/districtData';
import { createFlightTestOffer, FLIGHT_LANDING_PAD, FLIGHT_SPAWN } from '../world/flightZoneData';
import { sampleGroundHeight } from '../world/collision';
import { MOUNTAIN_SPAWN, sampleMountainTopHeight } from '../world/mountainZoneData';
import { DESTINATIONS, PLAYER_SPAWN } from '../world/neighbourhoodData';
import { ROOFTOP_SPAWN, sampleElevatedTopHeight } from '../world/skateZoneData';
import {
  ALL_TIER_IDS,
  ALL_UPGRADE_IDS,
  createDevRestoreSnapshot,
  DEFAULT_DEV_CHEATS,
  DEV_MONEY,
  DEV_REPUTATION,
  DEV_TELEPORT_SPOTS,
  type DevCheatFlags,
  type DevRestoreSnapshot,
  type DevTeleportId,
  type WearableBodyTier,
} from './devMode';
import {
  calculateRunResult,
  canBuyTier,
  canBuyUpgrade,
  generateOrderOffers,
  getUpgradeBonuses,
} from './rules';
import { clearSave, loadSave, writeSave } from './save';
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
  UpgradeId,
  VehicleKind,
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
  mechHeat: 0,
  mechOverheated: false,
  mechBurstActive: false,
  mechBurstPulse: 0,
  // Parked vehicle world transforms & mount transition request queue
  mountedVehicle: null as VehicleKind | null,
  vehicleSpeed: 0,
  vehicleLean: 0,
  vehiclePitch: 0,
  engineRpm: 0,
  engineGear: 1,
  vehicles: {
    bike: {
      x: VEHICLE_SPAWNS.bike.x as number,
      y: VEHICLE_SPAWNS.bike.y as number,
      z: VEHICLE_SPAWNS.bike.z as number,
      yaw: VEHICLE_SPAWNS.bike.yaw as number,
    },
    moto: {
      x: VEHICLE_SPAWNS.moto.x as number,
      y: VEHICLE_SPAWNS.moto.y as number,
      z: VEHICLE_SPAWNS.moto.z as number,
      yaw: VEHICLE_SPAWNS.moto.yaw as number,
    },
    van: {
      x: VEHICLE_SPAWNS.van.x as number,
      y: VEHICLE_SPAWNS.van.y as number,
      z: VEHICLE_SPAWNS.van.z as number,
      yaw: VEHICLE_SPAWNS.van.yaw as number,
    },
  },
  vanDoorsOpenAmount: 0,
  vanRearCamActive: false,
  vanRearCamX: 0,
  vanRearCamY: 0,
  vanRearCamZ: 0,
  vanRearCamYaw: 0,
  vanIncidentActionReq: 0,
  vanDoorsToggleReq: 0,
  vanDebugTriggerIncidentReq: 0,
  vehicleTransitionReq: {
    seq: 0,
    type: 'mount' as 'mount' | 'dismount',
    kind: 'bike' as VehicleKind,
  },
  gravWarpReq: {
    seq: 0,
    x: ROOFTOP_SPAWN.x as number,
    y: ROOFTOP_SPAWN.y as number,
    z: ROOFTOP_SPAWN.z as number,
    yaw: ROOFTOP_SPAWN.yaw as number,
  },
  devCheats: {
    active: false,
    godCargo: false,
    infiniteEnergy: false,
    superSpeed: false,
    freeFly: false,
  },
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
  runtimeState.mechHeat = 0;
  runtimeState.mechOverheated = false;
  runtimeState.mechBurstActive = false;
  runtimeState.mechBurstPulse = 0;
  runtimeState.mountedVehicle = null;
  runtimeState.vehicleSpeed = 0;
  runtimeState.vehicleLean = 0;
  runtimeState.vehiclePitch = 0;
  runtimeState.engineRpm = 0;
  runtimeState.engineGear = 1;
  runtimeState.vehicles.bike.x = VEHICLE_SPAWNS.bike.x;
  runtimeState.vehicles.bike.y = VEHICLE_SPAWNS.bike.y;
  runtimeState.vehicles.bike.z = VEHICLE_SPAWNS.bike.z;
  runtimeState.vehicles.bike.yaw = VEHICLE_SPAWNS.bike.yaw;
  runtimeState.vehicles.moto.x = VEHICLE_SPAWNS.moto.x;
  runtimeState.vehicles.moto.y = VEHICLE_SPAWNS.moto.y;
  runtimeState.vehicles.moto.z = VEHICLE_SPAWNS.moto.z;
  runtimeState.vehicles.moto.yaw = VEHICLE_SPAWNS.moto.yaw;
  runtimeState.vehicles.van.x = VEHICLE_SPAWNS.van.x;
  runtimeState.vehicles.van.y = VEHICLE_SPAWNS.van.y;
  runtimeState.vehicles.van.z = VEHICLE_SPAWNS.van.z;
  runtimeState.vehicles.van.yaw = VEHICLE_SPAWNS.van.yaw;
  runtimeState.vanDoorsOpenAmount = 0;
  runtimeState.vanRearCamActive = false;
}

interface GameStore {
  phase: GamePhase;
  activeZone: ZoneId;
  locomotionId: LocomotionId;
  mountedVehicle: VehicleKind | null;
  gravBootsEquipped: boolean;
  equippedBodyTier: WearableBodyTier;
  devMode: boolean;
  devCheats: DevCheatFlags;
  devRestoreSnapshot: DevRestoreSnapshot | null;
  flightResetSeq: number;
  gender: CourierGender;
  money: number;
  reputation: number;
  completedOrders: number;
  unlockedTiers: LocomotionId[];
  purchasedUpgrades: UpgradeId[];
  completedSpecialOrders: string[];
  muted: boolean;
  audioUnlocked: boolean;

  qualitySetting: QualitySetting;
  effectiveQuality: QualityTier;

  orderAppOpen: boolean;
  packingOpen: boolean;
  upgradeOpen: boolean;
  mapOpen: boolean;
  offeredOrders: OrderOffer[];
  selectedOrderIds: string[];
  packingSlots: Array<PackingSlotItem | null>;
  activeRun: ActiveRun | null;
  lastResult: DeliveryResult | null;
  lastCompletedTemplateId: string | undefined;
  vanLatchLocked: boolean;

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
  mountVehicle: (kind: VehicleKind) => void;
  dismountVehicle: () => void;
  toggleGravBoots: () => void;
  toggleVanLatch: () => void;
  toggleVanRearDoors: () => void;
  handleVanIncidentAction: () => void;
  setPaused: (paused: boolean) => void;
  toggleMute: () => void;
  unlockAudioOnGesture: () => void;

  openOrderApp: () => void;
  closeOrderApp: () => void;
  openUpgradeModal: () => void;
  closeUpgradeModal: () => void;
  openMapModal: () => void;
  closeMapModal: () => void;
  buyTier: (tierId: LocomotionId) => boolean;
  buyUpgrade: (upgradeId: UpgradeId) => boolean;
  resetProgress: () => void;
  debugGrantProgress: () => void;
  debugUnlockVan: () => void;
  debugTriggerIncident: () => void;
  debugUnlockGravBoots: () => void;
  debugWarpRooftops: () => void;
  debugUnlockMech: () => void;
  debugWarpMountains: () => void;

  enableDevMode: () => void;
  disableDevMode: () => void;
  toggleDevMode: () => void;
  toggleDevCheat: (key: keyof DevCheatFlags) => void;
  devSetTier: (tierId: LocomotionId) => void;
  devTeleport: (spotId: DevTeleportId) => void;
  devTeleportToCoords: (x: number, y: number, z: number, yaw?: number, label?: string) => void;
  devTeleportToNextStop: () => void;
  devInstantDeliverAll: () => void;
  devAddWealth: () => void;
  devRerollOrders: () => void;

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

const initialBonuses = getUpgradeBonuses(initialSave.purchasedUpgrades, initialSave.unlockedTiers);

let warningTimer: number | null = null;
let continuousLossAccum = 0;

function persist(state: {
  devMode?: boolean;
  money: number;
  reputation: number;
  completedOrders: number;
  unlockedTiers: LocomotionId[];
  purchasedUpgrades: UpgradeId[];
  completedSpecialOrders: string[];
  muted: boolean;
  gender: CourierGender;
  qualitySetting: QualitySetting;
}) {
  // Never overwrite the player's legitimate career save while sandbox Dev Mode is active
  if (state.devMode) return;
  writeSave({
    version: 2,
    money: state.money,
    reputation: state.reputation,
    completedOrders: state.completedOrders,
    unlockedTiers: state.unlockedTiers,
    purchasedUpgrades: state.purchasedUpgrades,
    completedSpecialOrders: state.completedSpecialOrders,
    muted: state.muted,
    gender: state.gender,
    quality: state.qualitySetting,
  });
}

function createEmptySlots(slotCount: number): Array<PackingSlotItem | null> {
  return Array<PackingSlotItem | null>(slotCount).fill(null);
}

function buildInitialSlotsForOrders(
  orderIds: string[],
  slotCount: number,
): Array<PackingSlotItem | null> {
  const slots = createEmptySlots(slotCount);
  for (let i = 0; i < Math.min(slotCount, orderIds.length); i++) {
    slots[i] = { kind: 'order', orderId: orderIds[i] };
  }
  return slots;
}

function refreshOffersForState(state: {
  reputation: number;
  completedOrders: number;
  unlockedTiers: LocomotionId[];
  purchasedUpgrades: UpgradeId[];
  completedSpecialOrders: string[];
  lastCompletedTemplateId?: string;
}): OrderOffer[] {
  const bonuses = getUpgradeBonuses(state.purchasedUpgrades, state.unlockedTiers);
  return generateOrderOffers({
    reputation: state.reputation,
    completedOrders: state.completedOrders,
    unlockedTiers: state.unlockedTiers,
    completedSpecialOrders: state.completedSpecialOrders,
    excludeTemplateId: state.lastCompletedTemplateId,
    count: Math.max(4, bonuses.totalSlots),
  });
}

export const useGameStore = create<GameStore>((set, get) => ({
  phase: 'title',
  activeZone: 'neighbourhood',
  locomotionId: 'tier_0_foot',
  mountedVehicle: null,
  gravBootsEquipped: initialSave.unlockedTiers.includes('tier_4_gravboots'),
  equippedBodyTier: initialSave.unlockedTiers.includes('tier_5_mech')
    ? 'tier_5_mech'
    : initialSave.unlockedTiers.includes('tier_4_gravboots')
      ? 'tier_4_gravboots'
      : 'tier_0_foot',
  devMode: false,
  devCheats: { ...DEFAULT_DEV_CHEATS },
  devRestoreSnapshot: null,
  flightResetSeq: 0,
  gender: initialSave.gender,
  money: initialSave.money,
  reputation: initialSave.reputation,
  completedOrders: initialSave.completedOrders,
  unlockedTiers: initialSave.unlockedTiers,
  purchasedUpgrades: initialSave.purchasedUpgrades,
  completedSpecialOrders: initialSave.completedSpecialOrders,
  muted: initialSave.muted,
  audioUnlocked: false,

  qualitySetting: initialQualitySetting,
  effectiveQuality: initialEffectiveQuality,

  orderAppOpen: false,
  packingOpen: false,
  upgradeOpen: false,
  mapOpen: false,
  offeredOrders: refreshOffersForState({
    reputation: initialSave.reputation,
    completedOrders: initialSave.completedOrders,
    unlockedTiers: initialSave.unlockedTiers,
    purchasedUpgrades: initialSave.purchasedUpgrades,
    completedSpecialOrders: initialSave.completedSpecialOrders,
  }),
  selectedOrderIds: [],
  packingSlots: createEmptySlots(initialBonuses.totalSlots),
  activeRun: null,
  lastResult: null,
  lastCompletedTemplateId: undefined,
  vanLatchLocked: true,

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
      upgradeOpen: false,
      mapOpen: false,
      lastResult: null,
    });
  },

  endShift: () => {
    sound.play('ui_tap');
    sound.updateWind(0, false, false, false);
    sound.updateEngine(0, 1, false);
    sound.updateGravHum(0, false, false, false);
    sound.updateMechJet(0, 0, false, false);
    resetPlayerToSpawn('neighbourhood');
    continuousLossAccum = 0;
    document.body.dataset.state = 'title';
    set((s) => {
      const slotCount = getUpgradeBonuses(s.purchasedUpgrades, s.unlockedTiers).totalSlots;
      return {
        phase: 'title',
        activeZone: 'neighbourhood',
        locomotionId: 'tier_0_foot',
        mountedVehicle: null,
        flightResetSeq: s.flightResetSeq + 1,
        orderAppOpen: false,
        packingOpen: false,
        upgradeOpen: false,
        mapOpen: false,
        selectedOrderIds: [],
        packingSlots: createEmptySlots(slotCount),
        activeRun: null,
        lastResult: null,
        prompt: null,
        warningText: null,
      };
    });
  },

  enterFlightTestZone: () => {
    const state = get();
    state.unlockAudioOnGesture();
    sound.play('ui_tap');
    sound.updateEngine(0, 1, false);
    sound.updateGravHum(0, false, false, false);
    sound.updateMechJet(0, 0, false, false);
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
    const slotCount = getUpgradeBonuses(state.purchasedUpgrades, state.unlockedTiers).totalSlots;
    const initSlots = createEmptySlots(slotCount);
    initSlots[0] = { kind: 'order', orderId: testOffer.id };

    document.body.dataset.state = 'playing';
    set((s) => ({
      phase: 'playing',
      activeZone: 'flight_test',
      locomotionId: 'tier_6_bio',
      mountedVehicle: null,
      flightResetSeq: s.flightResetSeq + 1,
      orderAppOpen: false,
      packingOpen: false,
      upgradeOpen: false,
      mapOpen: false,
      selectedOrderIds: [],
      packingSlots: initSlots,
      activeRun: {
        parcels: [testParcel],
        slots: [...initSlots],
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
    sound.updateEngine(0, 1, false);
    sound.updateMechJet(0, 0, false, false);
    resetPlayerToSpawn('neighbourhood');
    continuousLossAccum = 0;
    document.body.dataset.state = 'playing';
    set((s) => {
      const slotCount = getUpgradeBonuses(s.purchasedUpgrades, s.unlockedTiers).totalSlots;
      return {
        phase: 'playing',
        activeZone: 'neighbourhood',
        locomotionId: 'tier_0_foot',
        mountedVehicle: null,
        flightResetSeq: s.flightResetSeq + 1,
        orderAppOpen: false,
        packingOpen: false,
        upgradeOpen: false,
        mapOpen: false,
        selectedOrderIds: [],
        packingSlots: createEmptySlots(slotCount),
        activeRun: null,
        lastResult: null,
        prompt: null,
        warningText: null,
      };
    });
  },

  mountVehicle: (kind: VehicleKind) => {
    const state = get();
    if (state.phase !== 'playing' || state.activeZone !== 'neighbourhood') return;
    if (state.mountedVehicle === kind) return;
    const requiredTier: LocomotionId =
      kind === 'van' ? 'tier_3_van' : kind === 'moto' ? 'tier_2_moto' : 'tier_1_bike';
    if (!state.unlockedTiers.includes(requiredTier)) return;

    state.unlockAudioOnGesture();
    sound.updateGravHum(0, false, false, false);
    sound.updateMechJet(0, 0, false, false);
    runtimeState.mountedVehicle = kind;
    runtimeState.vanRearCamActive = false;
    runtimeState.vehicleTransitionReq.type = 'mount';
    runtimeState.vehicleTransitionReq.kind = kind;
    runtimeState.vehicleTransitionReq.seq += 1;
    set({
      mountedVehicle: kind,
      locomotionId: requiredTier,
      prompt: null,
    });
  },

  dismountVehicle: () => {
    const state = get();
    if (!state.mountedVehicle) return;
    const prevKind = state.mountedVehicle;
    sound.updateEngine(0, 1, false);
    runtimeState.mountedVehicle = null;
    runtimeState.vehicleTransitionReq.type = 'dismount';
    runtimeState.vehicleTransitionReq.kind = prevKind;
    runtimeState.vehicleTransitionReq.seq += 1;
    const nextMode: LocomotionId =
      state.equippedBodyTier === 'tier_6_bio' && state.unlockedTiers.includes('tier_6_bio')
        ? 'tier_6_bio'
        : state.equippedBodyTier === 'tier_5_mech' && state.unlockedTiers.includes('tier_5_mech')
          ? 'tier_5_mech'
          : state.equippedBodyTier === 'tier_4_gravboots' &&
              state.unlockedTiers.includes('tier_4_gravboots')
            ? 'tier_4_gravboots'
            : 'tier_0_foot';
    set({
      mountedVehicle: null,
      locomotionId: nextMode,
      prompt: null,
    });
  },

  toggleGravBoots: () => {
    const state = get();
    if (state.phase !== 'playing' || state.activeZone !== 'neighbourhood') return;
    if (state.mountedVehicle !== null) return;
    const available: WearableBodyTier[] = ['tier_0_foot'];
    if (state.unlockedTiers.includes('tier_4_gravboots')) available.push('tier_4_gravboots');
    if (state.unlockedTiers.includes('tier_5_mech')) available.push('tier_5_mech');
    if (state.unlockedTiers.includes('tier_6_bio')) available.push('tier_6_bio');
    if (available.length <= 1) return;

    state.unlockAudioOnGesture();
    const currentWearable: WearableBodyTier =
      state.locomotionId === 'tier_4_gravboots' ||
      state.locomotionId === 'tier_5_mech' ||
      state.locomotionId === 'tier_6_bio'
        ? state.locomotionId
        : 'tier_0_foot';
    const currentIdx = available.indexOf(currentWearable);
    const nextMode = available[(currentIdx + 1) % available.length];

    if (nextMode !== 'tier_4_gravboots') {
      sound.updateGravHum(0, false, false, false);
    }
    if (nextMode !== 'tier_5_mech') {
      sound.updateMechJet(0, 0, false, false);
    }
    sound.play(
      nextMode === 'tier_5_mech'
        ? 'mech_toggle'
        : nextMode === 'tier_6_bio'
          ? 'wing_unfold'
          : 'grav_toggle',
    );

    set({
      gravBootsEquipped: nextMode === 'tier_4_gravboots',
      equippedBodyTier: nextMode,
      locomotionId: nextMode,
    });
    const label =
      nextMode === 'tier_6_bio'
        ? VI.tiers.tier_6_bio.name
        : nextMode === 'tier_5_mech'
          ? VI.buttons.equipMech
          : nextMode === 'tier_4_gravboots'
            ? VI.buttons.equipGravboots
            : VI.buttons.equipFoot;
    state.showWarning(label);
  },

  toggleVanLatch: () => {
    sound.play('van_latch');
    set((s) => ({ vanLatchLocked: !s.vanLatchLocked }));
  },

  toggleVanRearDoors: () => {
    runtimeState.vanDoorsToggleReq += 1;
  },

  handleVanIncidentAction: () => {
    runtimeState.vanIncidentActionReq += 1;
  },

  setPaused: (paused: boolean) => {
    const state = get();
    if (state.phase === 'title' || state.phase === 'result') return;
    sound.play('ui_tap');
    const nextPhase: GamePhase = paused ? 'paused' : 'playing';
    document.body.dataset.state = nextPhase;
    set({
      phase: nextPhase,
      orderAppOpen: false,
      packingOpen: false,
      upgradeOpen: false,
      mapOpen: false,
    });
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
    set({ orderAppOpen: true, packingOpen: false, upgradeOpen: false, mapOpen: false });
  },

  closeOrderApp: () => {
    sound.play('ui_tap');
    set({ orderAppOpen: false });
  },

  openUpgradeModal: () => {
    const state = get();
    if (state.phase !== 'playing' && state.phase !== 'result') return;
    state.unlockAudioOnGesture();
    sound.play('ui_tap');
    if (state.phase === 'result') {
      document.body.dataset.state = 'playing';
    }
    set({
      phase: 'playing',
      lastResult: null,
      upgradeOpen: true,
      orderAppOpen: false,
      packingOpen: false,
      mapOpen: false,
    });
  },

  closeUpgradeModal: () => {
    sound.play('ui_tap');
    set({ upgradeOpen: false });
  },

  openMapModal: () => {
    const state = get();
    if (state.phase !== 'playing') return;
    state.unlockAudioOnGesture();
    sound.play('ui_tap');
    set({ mapOpen: true, orderAppOpen: false, packingOpen: false, upgradeOpen: false });
  },

  closeMapModal: () => {
    sound.play('ui_tap');
    set({ mapOpen: false });
  },

  buyTier: (tierId: LocomotionId) => {
    const state = get();
    const check = canBuyTier(tierId, state);
    if (!check.ok) return false;
    const spec = getTierSpec(tierId);

    const nextMoney = state.money - spec.price;
    const nextUnlocked: LocomotionId[] = [...state.unlockedTiers, tierId];

    // Park newly purchased vehicle neatly at Depot courtyard
    if (tierId === 'tier_1_bike') {
      runtimeState.vehicles.bike.x = VEHICLE_SPAWNS.bike.x;
      runtimeState.vehicles.bike.y = VEHICLE_SPAWNS.bike.y;
      runtimeState.vehicles.bike.z = VEHICLE_SPAWNS.bike.z;
      runtimeState.vehicles.bike.yaw = VEHICLE_SPAWNS.bike.yaw;
    } else if (tierId === 'tier_2_moto') {
      runtimeState.vehicles.moto.x = VEHICLE_SPAWNS.moto.x;
      runtimeState.vehicles.moto.y = VEHICLE_SPAWNS.moto.y;
      runtimeState.vehicles.moto.z = VEHICLE_SPAWNS.moto.z;
      runtimeState.vehicles.moto.yaw = VEHICLE_SPAWNS.moto.yaw;
    } else if (tierId === 'tier_3_van') {
      runtimeState.vehicles.van.x = VEHICLE_SPAWNS.van.x;
      runtimeState.vehicles.van.y = VEHICLE_SPAWNS.van.y;
      runtimeState.vehicles.van.z = VEHICLE_SPAWNS.van.z;
      runtimeState.vehicles.van.yaw = VEHICLE_SPAWNS.van.yaw;
    }

    const nextSlotCount = getUpgradeBonuses(state.purchasedUpgrades, nextUnlocked).totalSlots;
    const nextSlots = [...state.packingSlots];
    while (nextSlots.length < nextSlotCount) {
      nextSlots.push(null);
    }

    const nextOffers = state.activeRun
      ? state.offeredOrders
      : refreshOffersForState({
          ...state,
          unlockedTiers: nextUnlocked,
        });

    sound.play(
      tierId === 'tier_5_mech'
        ? 'mech_toggle'
        : tierId === 'tier_4_gravboots'
          ? 'grav_toggle'
          : 'pickup',
    );
    persist({
      ...state,
      money: nextMoney,
      unlockedTiers: nextUnlocked,
    });

    const autoEquipGrav =
      tierId === 'tier_4_gravboots' &&
      state.mountedVehicle === null &&
      state.activeZone === 'neighbourhood';
    const autoEquipMech =
      tierId === 'tier_5_mech' &&
      state.mountedVehicle === null &&
      state.activeZone === 'neighbourhood';

    if (autoEquipMech) {
      sound.updateGravHum(0, false, false, false);
    }

    set({
      money: nextMoney,
      unlockedTiers: nextUnlocked,
      packingSlots: nextSlots,
      offeredOrders: nextOffers,
      selectedOrderIds: state.activeRun ? state.selectedOrderIds : [],
      ...(tierId === 'tier_4_gravboots'
        ? { gravBootsEquipped: true, equippedBodyTier: 'tier_4_gravboots' as const }
        : {}),
      ...(tierId === 'tier_5_mech'
        ? { gravBootsEquipped: false, equippedBodyTier: 'tier_5_mech' as const }
        : {}),
      ...(autoEquipGrav ? { locomotionId: 'tier_4_gravboots' as LocomotionId } : {}),
      ...(autoEquipMech ? { locomotionId: 'tier_5_mech' as LocomotionId } : {}),
    });

    const tierName = VI.tiers[tierId].name;
    get().showWarning(
      tierId === 'tier_5_mech'
        ? `${tierName} · ${VI.buttons.equipMech}`
        : tierId === 'tier_4_gravboots'
          ? `${tierName} · ${VI.buttons.equipGravboots}`
          : `${tierName} · ${VI.upgradesScreen.parkedAtDepot}`,
    );
    return true;
  },

  buyUpgrade: (upgradeId: UpgradeId) => {
    const state = get();
    const check = canBuyUpgrade(upgradeId, state);
    if (!check.ok) return false;
    const spec = getUpgradeSpec(upgradeId);
    if (!spec) return false;

    const nextMoney = state.money - spec.price;
    const nextUpgrades: UpgradeId[] = [...state.purchasedUpgrades, upgradeId];
    const nextSlotCount = getUpgradeBonuses(nextUpgrades, state.unlockedTiers).totalSlots;

    const nextSlots = [...state.packingSlots];
    while (nextSlots.length < nextSlotCount) {
      nextSlots.push(null);
    }

    const nextOffers = state.activeRun
      ? state.offeredOrders
      : refreshOffersForState({
          ...state,
          purchasedUpgrades: nextUpgrades,
        });

    sound.play('pickup');
    persist({
      ...state,
      money: nextMoney,
      purchasedUpgrades: nextUpgrades,
    });

    set({
      money: nextMoney,
      purchasedUpgrades: nextUpgrades,
      packingSlots: nextSlots,
      offeredOrders: nextOffers,
    });

    get().showWarning(VI.upgrades[upgradeId].name);
    return true;
  },

  resetProgress: () => {
    const state = get();
    sound.play('ui_tap');
    sound.updateWind(0, false, false, false);
    sound.updateEngine(0, 1, false);
    sound.updateGravHum(0, false, false, false);
    sound.updateMechJet(0, 0, false, false);
    clearSave();
    resetPlayerToSpawn('neighbourhood');
    continuousLossAccum = 0;
    runtimeState.devCheats.active = false;
    runtimeState.devCheats.godCargo = false;
    runtimeState.devCheats.infiniteEnergy = false;
    runtimeState.devCheats.superSpeed = false;
    runtimeState.devCheats.freeFly = false;

    const freshTiers: LocomotionId[] = ['tier_0_foot'];
    const freshUpgrades: UpgradeId[] = [];
    const freshSpecials: string[] = [];
    const freshOffers = refreshOffersForState({
      reputation: 0,
      completedOrders: 0,
      unlockedTiers: freshTiers,
      purchasedUpgrades: freshUpgrades,
      completedSpecialOrders: freshSpecials,
    });

    persist({
      money: 0,
      reputation: 0,
      completedOrders: 0,
      unlockedTiers: freshTiers,
      purchasedUpgrades: freshUpgrades,
      completedSpecialOrders: freshSpecials,
      muted: state.muted,
      gender: state.gender,
      qualitySetting: state.qualitySetting,
    });

    document.body.dataset.state = 'playing';
    set((s) => ({
      phase: 'playing',
      activeZone: 'neighbourhood',
      locomotionId: 'tier_0_foot',
      mountedVehicle: null,
      gravBootsEquipped: false,
      equippedBodyTier: 'tier_0_foot',
      devMode: false,
      devCheats: { ...DEFAULT_DEV_CHEATS },
      devRestoreSnapshot: null,
      flightResetSeq: s.flightResetSeq + 1,
      money: 0,
      reputation: 0,
      completedOrders: 0,
      unlockedTiers: freshTiers,
      purchasedUpgrades: freshUpgrades,
      completedSpecialOrders: freshSpecials,
      orderAppOpen: false,
      packingOpen: false,
      upgradeOpen: false,
      mapOpen: false,
      offeredOrders: freshOffers,
      selectedOrderIds: [],
      packingSlots: createEmptySlots(4),
      activeRun: null,
      lastResult: null,
      lastCompletedTemplateId: undefined,
      prompt: null,
    }));
    get().showWarning(VI.hud.resetDone);
  },

  debugGrantProgress: () => {
    const state = get();
    sound.play('ui_tap');
    const nextMoney = state.money + 150_000;
    const nextRep = state.reputation + 45;
    const nextOffers = state.activeRun
      ? state.offeredOrders
      : refreshOffersForState({
          ...state,
          reputation: nextRep,
        });
    persist({
      ...state,
      money: nextMoney,
      reputation: nextRep,
    });
    set({
      money: nextMoney,
      reputation: nextRep,
      offeredOrders: nextOffers,
    });
  },

  debugUnlockVan: () => {
    const state = get();
    sound.play('pickup');
    const nextMoney = state.money + 500_000;
    const nextRep = Math.max(state.reputation + 260, 320);
    const nextUnlocked: LocomotionId[] = Array.from(
      new Set<LocomotionId>([
        ...state.unlockedTiers,
        'tier_1_bike',
        'tier_2_moto',
        'tier_3_van',
      ]),
    );
    runtimeState.vehicles.van.x = VEHICLE_SPAWNS.van.x;
    runtimeState.vehicles.van.y = VEHICLE_SPAWNS.van.y;
    runtimeState.vehicles.van.z = VEHICLE_SPAWNS.van.z;
    runtimeState.vehicles.van.yaw = VEHICLE_SPAWNS.van.yaw;

    const nextSlotCount = getUpgradeBonuses(state.purchasedUpgrades, nextUnlocked).totalSlots;
    const nextSlots = [...state.packingSlots];
    while (nextSlots.length < nextSlotCount) nextSlots.push(null);

    const nextOffers = state.activeRun
      ? state.offeredOrders
      : refreshOffersForState({
          ...state,
          reputation: nextRep,
          unlockedTiers: nextUnlocked,
        });

    persist({
      ...state,
      money: nextMoney,
      reputation: nextRep,
      unlockedTiers: nextUnlocked,
    });

    set({
      money: nextMoney,
      reputation: nextRep,
      unlockedTiers: nextUnlocked,
      packingSlots: nextSlots,
      offeredOrders: nextOffers,
    });
    get().showWarning(`${VI.tiers.tier_3_van.name} · ${VI.upgradesScreen.parkedAtDepot}`);
  },

  debugTriggerIncident: () => {
    runtimeState.vanDebugTriggerIncidentReq += 1;
  },

  debugUnlockGravBoots: () => {
    const state = get();
    state.unlockAudioOnGesture();
    sound.play('grav_toggle');
    sound.updateEngine(0, 1, false);
    const nextMoney = state.money + 700_000;
    const nextRep = Math.max(state.reputation + 520, 620);
    const nextUnlocked: LocomotionId[] = Array.from(
      new Set<LocomotionId>([
        ...state.unlockedTiers,
        'tier_1_bike',
        'tier_2_moto',
        'tier_3_van',
        'tier_4_gravboots',
      ]),
    );
    const nextSlotCount = getUpgradeBonuses(state.purchasedUpgrades, nextUnlocked).totalSlots;
    const nextSlots = [...state.packingSlots];
    while (nextSlots.length < nextSlotCount) nextSlots.push(null);

    const nextOffers = state.activeRun
      ? state.offeredOrders
      : refreshOffersForState({
          ...state,
          reputation: nextRep,
          unlockedTiers: nextUnlocked,
        });

    persist({
      ...state,
      money: nextMoney,
      reputation: nextRep,
      unlockedTiers: nextUnlocked,
    });

    runtimeState.mountedVehicle = null;
    runtimeState.vanRearCamActive = false;

    set({
      money: nextMoney,
      reputation: nextRep,
      unlockedTiers: nextUnlocked,
      packingSlots: nextSlots,
      offeredOrders: nextOffers,
      mountedVehicle: null,
      gravBootsEquipped: true,
      equippedBodyTier: 'tier_4_gravboots',
      locomotionId: 'tier_4_gravboots',
      prompt: null,
    });
    get().showWarning(`${VI.tiers.tier_4_gravboots.name} · ${VI.buttons.equipGravboots}`);
  },

  debugWarpRooftops: () => {
    const state = get();
    if (!state.unlockedTiers.includes('tier_4_gravboots')) {
      state.debugUnlockGravBoots();
    } else {
      state.unlockAudioOnGesture();
      sound.play('grav_toggle');
      sound.updateEngine(0, 1, false);
      sound.updateMechJet(0, 0, false, false);
      runtimeState.mountedVehicle = null;
      runtimeState.vanRearCamActive = false;
      set({
        activeZone: 'neighbourhood',
        mountedVehicle: null,
        gravBootsEquipped: true,
        equippedBodyTier: 'tier_4_gravboots',
        locomotionId: 'tier_4_gravboots',
        orderAppOpen: false,
        packingOpen: false,
        upgradeOpen: false,
        mapOpen: false,
        prompt: null,
      });
    }
    runtimeState.gravWarpReq.x = ROOFTOP_SPAWN.x;
    runtimeState.gravWarpReq.y = ROOFTOP_SPAWN.y;
    runtimeState.gravWarpReq.z = ROOFTOP_SPAWN.z;
    runtimeState.gravWarpReq.yaw = ROOFTOP_SPAWN.yaw;
    runtimeState.gravWarpReq.seq += 1;
    get().showWarning(VI.zones.elevated_rooftops.name);
  },

  debugUnlockMech: () => {
    const state = get();
    state.unlockAudioOnGesture();
    sound.play('mech_toggle');
    sound.updateEngine(0, 1, false);
    sound.updateGravHum(0, false, false, false);
    const nextMoney = state.money + 1_500_000;
    const nextRep = Math.max(state.reputation + 900, 960);
    const nextUnlocked: LocomotionId[] = Array.from(
      new Set<LocomotionId>([
        ...state.unlockedTiers,
        'tier_1_bike',
        'tier_2_moto',
        'tier_3_van',
        'tier_4_gravboots',
        'tier_5_mech',
      ]),
    );
    const nextSlotCount = getUpgradeBonuses(state.purchasedUpgrades, nextUnlocked).totalSlots;
    const nextSlots = [...state.packingSlots];
    while (nextSlots.length < nextSlotCount) nextSlots.push(null);

    const nextOffers = state.activeRun
      ? state.offeredOrders
      : refreshOffersForState({
          ...state,
          reputation: nextRep,
          unlockedTiers: nextUnlocked,
        });

    persist({
      ...state,
      money: nextMoney,
      reputation: nextRep,
      unlockedTiers: nextUnlocked,
    });

    runtimeState.mountedVehicle = null;
    runtimeState.vanRearCamActive = false;

    set({
      money: nextMoney,
      reputation: nextRep,
      unlockedTiers: nextUnlocked,
      packingSlots: nextSlots,
      offeredOrders: nextOffers,
      mountedVehicle: null,
      gravBootsEquipped: false,
      equippedBodyTier: 'tier_5_mech',
      locomotionId: 'tier_5_mech',
      prompt: null,
    });
    get().showWarning(`${VI.tiers.tier_5_mech.name} · ${VI.buttons.equipMech}`);
  },

  debugWarpMountains: () => {
    const state = get();
    if (!state.unlockedTiers.includes('tier_5_mech')) {
      state.debugUnlockMech();
    } else {
      state.unlockAudioOnGesture();
      sound.play('mech_toggle');
      sound.updateEngine(0, 1, false);
      sound.updateGravHum(0, false, false, false);
      runtimeState.mountedVehicle = null;
      runtimeState.vanRearCamActive = false;
      set({
        activeZone: 'neighbourhood',
        mountedVehicle: null,
        gravBootsEquipped: false,
        equippedBodyTier: 'tier_5_mech',
        locomotionId: 'tier_5_mech',
        orderAppOpen: false,
        packingOpen: false,
        upgradeOpen: false,
        mapOpen: false,
        prompt: null,
      });
    }
    runtimeState.gravWarpReq.x = MOUNTAIN_SPAWN.x;
    runtimeState.gravWarpReq.y = MOUNTAIN_SPAWN.y;
    runtimeState.gravWarpReq.z = MOUNTAIN_SPAWN.z;
    runtimeState.gravWarpReq.yaw = MOUNTAIN_SPAWN.yaw;
    runtimeState.gravWarpReq.seq += 1;
    get().showWarning(VI.zones.mountain_peaks.name);
  },

  enableDevMode: () => {
    const state = get();
    if (state.devMode) return;
    state.unlockAudioOnGesture();
    sound.play('pickup');

    const snapshot = createDevRestoreSnapshot(state);
    const allTiers: LocomotionId[] = [...ALL_TIER_IDS];
    const allUpgrades: UpgradeId[] = [...ALL_UPGRADE_IDS];
    const devMoney = Math.max(state.money, DEV_MONEY);
    const devRep = Math.max(state.reputation, DEV_REPUTATION);
    const slotCount = getUpgradeBonuses(allUpgrades, allTiers).totalSlots;
    const nextSlots = [...state.packingSlots];
    while (nextSlots.length < slotCount) nextSlots.push(null);

    const nextOffers = state.activeRun
      ? state.offeredOrders
      : refreshOffersForState({
          reputation: devRep,
          completedOrders: Math.max(state.completedOrders, 25),
          unlockedTiers: allTiers,
          purchasedUpgrades: allUpgrades,
          completedSpecialOrders: [],
        });

    const nextCheats: DevCheatFlags = { ...DEFAULT_DEV_CHEATS };
    runtimeState.devCheats.active = true;
    runtimeState.devCheats.godCargo = nextCheats.godCargo;
    runtimeState.devCheats.infiniteEnergy = nextCheats.infiniteEnergy;
    runtimeState.devCheats.superSpeed = nextCheats.superSpeed;
    runtimeState.devCheats.freeFly = nextCheats.freeFly;

    set({
      devMode: true,
      devCheats: nextCheats,
      devRestoreSnapshot: snapshot,
      money: devMoney,
      reputation: devRep,
      unlockedTiers: allTiers,
      purchasedUpgrades: allUpgrades,
      packingSlots: nextSlots,
      offeredOrders: nextOffers,
    });
    get().showWarning(VI.devMode.enabledNotice);
  },

  disableDevMode: () => {
    const state = get();
    if (!state.devMode) return;
    sound.play('ui_tap');
    sound.updateEngine(0, 1, false);
    sound.updateGravHum(0, false, false, false);
    sound.updateMechJet(0, 0, false, false);

    runtimeState.devCheats.active = false;
    runtimeState.devCheats.godCargo = false;
    runtimeState.devCheats.infiniteEnergy = false;
    runtimeState.devCheats.superSpeed = false;
    runtimeState.devCheats.freeFly = false;
    runtimeState.mountedVehicle = null;
    runtimeState.vanRearCamActive = false;

    const snap = state.devRestoreSnapshot;
    const restoredTiers = snap ? [...snap.unlockedTiers] : ['tier_0_foot' as LocomotionId];
    const restoredUpgrades = snap ? [...snap.purchasedUpgrades] : [];
    const restoredMoney = snap ? snap.money : 0;
    const restoredRep = snap ? snap.reputation : 0;
    const restoredCompleted = snap ? snap.completedOrders : 0;
    const restoredSpecials = snap ? [...snap.completedSpecialOrders] : [];
    const restoredBody: WearableBodyTier =
      snap && restoredTiers.includes(snap.equippedBodyTier)
        ? snap.equippedBodyTier
        : 'tier_0_foot';
    const restoredLoco: LocomotionId =
      snap && restoredTiers.includes(snap.locomotionId) && snap.locomotionId !== 'tier_1_bike' && snap.locomotionId !== 'tier_2_moto' && snap.locomotionId !== 'tier_3_van'
        ? snap.locomotionId
        : restoredBody;
    const slotCount = getUpgradeBonuses(restoredUpgrades, restoredTiers).totalSlots;
    const nextOffers = refreshOffersForState({
      reputation: restoredRep,
      completedOrders: restoredCompleted,
      unlockedTiers: restoredTiers,
      purchasedUpgrades: restoredUpgrades,
      completedSpecialOrders: restoredSpecials,
    });

    set({
      devMode: false,
      devCheats: { ...DEFAULT_DEV_CHEATS },
      devRestoreSnapshot: null,
      money: restoredMoney,
      reputation: restoredRep,
      completedOrders: restoredCompleted,
      unlockedTiers: restoredTiers,
      purchasedUpgrades: restoredUpgrades,
      completedSpecialOrders: restoredSpecials,
      mountedVehicle: null,
      gravBootsEquipped: restoredBody === 'tier_4_gravboots',
      equippedBodyTier: restoredBody,
      locomotionId: state.activeZone === 'flight_test' ? 'tier_6_bio' : restoredLoco,
      packingSlots: createEmptySlots(slotCount),
      offeredOrders: nextOffers,
      selectedOrderIds: [],
      prompt: null,
    });
    get().showWarning(VI.devMode.disabledNotice);
  },

  toggleDevMode: () => {
    const state = get();
    if (state.devMode) {
      state.disableDevMode();
    } else {
      state.enableDevMode();
    }
  },

  toggleDevCheat: (key: keyof DevCheatFlags) => {
    const state = get();
    if (!state.devMode) return;
    sound.play('ui_tap');
    const nextVal = !state.devCheats[key];
    const nextCheats: DevCheatFlags = {
      ...state.devCheats,
      [key]: nextVal,
    };
    runtimeState.devCheats.active = true;
    runtimeState.devCheats[key] = nextVal;
    set({ devCheats: nextCheats });
  },

  devSetTier: (tierId: LocomotionId) => {
    const state = get();
    if (!state.devMode) return;
    state.unlockAudioOnGesture();

    // Ensure we are in the main city world unless staying in flight_test for bio
    const leaveFlightTest = state.activeZone === 'flight_test' && tierId !== 'tier_6_bio';
    if (leaveFlightTest) {
      state.exitFlightTestZone();
    }

    sound.updateEngine(0, 1, false);
    sound.updateGravHum(0, false, false, false);
    sound.updateMechJet(0, 0, false, false);
    runtimeState.vanRearCamActive = false;

    const isVehicle =
      tierId === 'tier_1_bike' || tierId === 'tier_2_moto' || tierId === 'tier_3_van';

    if (isVehicle) {
      const kind: VehicleKind =
        tierId === 'tier_3_van' ? 'van' : tierId === 'tier_2_moto' ? 'moto' : 'bike';
      const groundY = sampleGroundHeight(
        runtimeState.playerX,
        runtimeState.playerZ,
        runtimeState.playerY + 1.0,
        1.2,
      );
      runtimeState.vehicles[kind].x = runtimeState.playerX;
      runtimeState.vehicles[kind].y = groundY;
      runtimeState.vehicles[kind].z = runtimeState.playerZ;
      runtimeState.vehicles[kind].yaw = runtimeState.playerYaw;
      runtimeState.mountedVehicle = kind;
      runtimeState.gravWarpReq.x = runtimeState.playerX;
      runtimeState.gravWarpReq.y = groundY;
      runtimeState.gravWarpReq.z = runtimeState.playerZ;
      runtimeState.gravWarpReq.yaw = runtimeState.playerYaw;
      runtimeState.gravWarpReq.seq += 1;
      sound.play(kind === 'van' ? 'van_door' : 'vehicle_mount');
      set({
        activeZone: 'neighbourhood',
        mountedVehicle: kind,
        locomotionId: tierId,
        prompt: null,
      });
    } else {
      runtimeState.mountedVehicle = null;
      const bodyTier = tierId as WearableBodyTier;
      sound.play(
        tierId === 'tier_5_mech'
          ? 'mech_toggle'
          : tierId === 'tier_6_bio'
            ? 'wing_unfold'
            : 'grav_toggle',
      );
      set({
        mountedVehicle: null,
        gravBootsEquipped: bodyTier === 'tier_4_gravboots',
        equippedBodyTier: bodyTier,
        locomotionId: tierId,
        prompt: null,
      });
    }
    get().showWarning(VI.tiers[tierId].name);
  },

  devTeleportToCoords: (x: number, y: number, z: number, yaw?: number, label?: string) => {
    const state = get();
    if (!state.devMode) return;
    state.unlockAudioOnGesture();
    if (state.activeZone !== 'neighbourhood') {
      state.exitFlightTestZone();
    }
    const targetYaw = yaw ?? runtimeState.playerYaw;
    const mounted = get().mountedVehicle;
    if (mounted) {
      runtimeState.vehicles[mounted].x = x;
      runtimeState.vehicles[mounted].y = y;
      runtimeState.vehicles[mounted].z = z;
      runtimeState.vehicles[mounted].yaw = targetYaw;
    }
    runtimeState.vanRearCamActive = false;
    runtimeState.gravWarpReq.x = x;
    runtimeState.gravWarpReq.y = y;
    runtimeState.gravWarpReq.z = z;
    runtimeState.gravWarpReq.yaw = targetYaw;
    runtimeState.gravWarpReq.seq += 1;
    sound.play('ui_tap');
    set({
      mapOpen: false,
      orderAppOpen: false,
      packingOpen: false,
      upgradeOpen: false,
      prompt: null,
    });
    if (label) {
      get().showWarning(label);
    }
  },

  devTeleport: (spotId: DevTeleportId) => {
    const spot = DEV_TELEPORT_SPOTS[spotId];
    get().devTeleportToCoords(spot.x, spot.y, spot.z, spot.yaw, VI.devMode.teleports[spotId]);
  },

  devTeleportToNextStop: () => {
    const state = get();
    if (!state.devMode || !state.activeRun) return;
    const nextParcel = state.activeRun.parcels.find((p) => !p.delivered);
    if (!nextParcel) return;
    if (nextParcel.order.destinationId === 'sky_pad') {
      runtimeState.gravWarpReq.x = FLIGHT_LANDING_PAD.x;
      runtimeState.gravWarpReq.y = FLIGHT_LANDING_PAD.y + 0.2;
      runtimeState.gravWarpReq.z = FLIGHT_LANDING_PAD.z + 2.0;
      runtimeState.gravWarpReq.yaw = Math.PI;
      runtimeState.gravWarpReq.seq += 1;
      get().showWarning(nextParcel.order.destinationName);
      return;
    }
    const dest = DESTINATIONS[nextParcel.order.destinationId];
    const mtnY = sampleMountainTopHeight(dest.x, dest.z);
    const elevY = sampleElevatedTopHeight(dest.x, dest.z);
    const destY = mtnY ?? elevY ?? sampleGroundHeight(dest.x, dest.z, 2.0, 2.0);
    state.devTeleportToCoords(dest.x, destY + 0.1, dest.z, undefined, nextParcel.order.destinationName);
  },

  devInstantDeliverAll: () => {
    const state = get();
    if (!state.devMode || !state.activeRun) return;
    const remaining = state.activeRun.parcels.filter((p) => !p.delivered);
    for (const p of remaining) {
      get().deliverStop(p.order.id);
    }
  },

  devAddWealth: () => {
    const state = get();
    if (!state.devMode) return;
    sound.play('pickup');
    const nextMoney = state.money + 10_000_000;
    const nextRep = state.reputation + 500;
    set({ money: nextMoney, reputation: nextRep });
    get().showWarning(VI.devMode.actions.addWealth);
  },

  devRerollOrders: () => {
    const state = get();
    if (!state.devMode) return;
    sound.play('ui_tap');
    const nextOffers = refreshOffersForState({
      reputation: state.reputation,
      completedOrders: Math.max(state.completedOrders, 25),
      unlockedTiers: state.unlockedTiers,
      purchasedUpgrades: state.purchasedUpgrades,
      completedSpecialOrders: [],
    });
    set({ offeredOrders: nextOffers, selectedOrderIds: [] });
    get().showWarning(VI.devMode.actions.rerollOrders);
  },

  toggleSelectOrder: (orderId: string) => {
    const state = get();
    if (state.activeRun) return;
    const maxSlots = getUpgradeBonuses(state.purchasedUpgrades, state.unlockedTiers).totalSlots;
    const exists = state.selectedOrderIds.includes(orderId);
    let next: string[];
    if (exists) {
      next = state.selectedOrderIds.filter((id) => id !== orderId);
    } else {
      if (state.selectedOrderIds.length >= maxSlots) return;
      next = [...state.selectedOrderIds, orderId];
    }
    sound.play('ui_tap');
    set({ selectedOrderIds: next });
  },

  openPacking: () => {
    const state = get();
    if (state.activeRun || state.selectedOrderIds.length === 0) return;
    const maxSlots = getUpgradeBonuses(state.purchasedUpgrades, state.unlockedTiers).totalSlots;
    sound.play('ui_tap');
    set({
      orderAppOpen: false,
      packingOpen: true,
      packingSlots: buildInitialSlotsForOrders(state.selectedOrderIds, maxSlots),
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
    const state = get();
    const maxSlots = getUpgradeBonuses(state.purchasedUpgrades, state.unlockedTiers).totalSlots;
    const sized = slots.slice(0, maxSlots);
    while (sized.length < maxSlots) sized.push(null);
    set({ packingSlots: sized });
  },

  autoPackSelectedOrders: () => {
    const state = get();
    const maxSlots = getUpgradeBonuses(state.purchasedUpgrades, state.unlockedTiers).totalSlots;
    sound.play('ui_tap');
    set({ packingSlots: buildInitialSlotsForOrders(state.selectedOrderIds, maxSlots) });
  },

  departWithRun: () => {
    const state = get();
    if (state.activeRun || state.selectedOrderIds.length === 0) return;

    const maxSlots = getUpgradeBonuses(state.purchasedUpgrades, state.unlockedTiers).totalSlots;
    const offersById = new Map(state.offeredOrders.map((o) => [o.id, o]));
    const parcels: ActiveParcel[] = [];
    const equippedGear: GearId[] = [];

    for (let i = 0; i < Math.min(maxSlots, state.packingSlots.length); i++) {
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

    // Require every selected order to be placed in the carrying grid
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
    if (state.devMode && state.devCheats.godCargo) return;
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
    if (state.devMode && state.devCheats.godCargo) return;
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

    const elapsedSec = Math.max(0, (performance.now() - run.startedAt) / 1000);
    const updatedParcels = run.parcels.map((p) =>
      p.order.id === orderId
        ? { ...p, delivered: true, deliveredIntegrity: p.integrity, deliveredElapsedSec: elapsedSec }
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

    // Final stop completed -> compute full multi-order result with Uy tín gain
    const result = calculateRunResult(updatedParcels);
    const nextMoney = state.money + result.totalPay;
    const nextRep = state.reputation + result.reputationGain;
    const nextCompleted = state.completedOrders + updatedParcels.length;
    const lastTemplateId = updatedParcels[updatedParcels.length - 1].order.templateId;

    const nextSpecials = [...state.completedSpecialOrders];
    for (const p of updatedParcels) {
      if (p.order.isSpecial && p.order.specialId && !nextSpecials.includes(p.order.specialId)) {
        nextSpecials.push(p.order.specialId);
      }
    }

    const slotCount = getUpgradeBonuses(state.purchasedUpgrades, state.unlockedTiers).totalSlots;
    const nextOffers = refreshOffersForState({
      reputation: nextRep,
      completedOrders: nextCompleted,
      unlockedTiers: state.unlockedTiers,
      purchasedUpgrades: state.purchasedUpgrades,
      completedSpecialOrders: nextSpecials,
      lastCompletedTemplateId: lastTemplateId,
    });

    persist({
      ...state,
      money: nextMoney,
      reputation: nextRep,
      completedOrders: nextCompleted,
      completedSpecialOrders: nextSpecials,
    });

    runtimeState.cargoNeedsHandle = false;
    runtimeState.cargoInstability = 0;
    continuousLossAccum = 0;

    document.body.dataset.state = 'result';
    set({
      phase: 'result',
      money: nextMoney,
      reputation: nextRep,
      completedOrders: nextCompleted,
      completedSpecialOrders: nextSpecials,
      lastResult: result,
      lastCompletedTemplateId: lastTemplateId,
      activeRun: null,
      selectedOrderIds: [],
      packingSlots: createEmptySlots(slotCount),
      prompt: null,
      warningText: null,
      offeredOrders: nextOffers,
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
      upgradeOpen: false,
      mapOpen: false,
    });
  },

  setPrompt: (prompt: ContextualPrompt | null) => {
    const curr = get().prompt;
    if (
      curr?.type === prompt?.type &&
      curr?.label === prompt?.label &&
      curr?.hint === prompt?.hint &&
      curr?.orderId === prompt?.orderId &&
      curr?.vehicleKind === prompt?.vehicleKind &&
      curr?.incidentProgress === prompt?.incidentProgress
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
