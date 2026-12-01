import { create } from 'zustand';
import { sound } from '../audio/sound';
import { VI } from '../content/vi';
import { PLAYER_SPAWN } from '../world/neighbourhoodData';
import { calculateDeliveryResult, generateOrderOffers } from './rules';
import { loadSave, writeSave } from './save';
import type {
  ActiveDelivery,
  ContextualPrompt,
  DebugStats,
  DeliveryResult,
  GamePhase,
  OrderOffer,
} from './types';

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
  scarfInstabilityFlash: 0, // 0..1 warm flash when cargo gets bumped
  debugStats: { fps: 60, drawCalls: 0, triangles: 0 } as DebugStats,
};

export function resetPlayerToSpawn(): void {
  runtimeState.playerX = PLAYER_SPAWN.x;
  runtimeState.playerY = PLAYER_SPAWN.y;
  runtimeState.playerZ = PLAYER_SPAWN.z;
  runtimeState.playerYaw = PLAYER_SPAWN.yaw;
  runtimeState.playerVx = 0;
  runtimeState.playerVy = 0;
  runtimeState.playerVz = 0;
  runtimeState.playerSpeed = 0;
  runtimeState.grounded = true;
  runtimeState.cameraYaw = PLAYER_SPAWN.yaw - Math.PI;
  runtimeState.cameraPitch = 0.28;
  runtimeState.manualOrbitCooldown = 0;
  runtimeState.cameraTrauma = 0;
  runtimeState.scarfInstabilityFlash = 0;
}

interface GameStore {
  phase: GamePhase;
  money: number;
  completedOrders: number;
  muted: boolean;
  audioUnlocked: boolean;

  orderAppOpen: boolean;
  offeredOrders: OrderOffer[];
  activeDelivery: ActiveDelivery | null;
  lastResult: DeliveryResult | null;
  lastCompletedTemplateId: string | undefined;

  warningText: string | null;
  warningId: number;
  prompt: ContextualPrompt | null;

  startShift: () => void;
  endShift: () => void;
  setPaused: (paused: boolean) => void;
  toggleMute: () => void;
  unlockAudioOnGesture: () => void;

  openOrderApp: () => void;
  closeOrderApp: () => void;
  acceptOrder: (orderId: string) => void;
  pickupParcel: () => void;
  damageParcel: (amount: number) => void;
  completeDelivery: () => void;
  nextTrip: () => void;

  setPrompt: (prompt: ContextualPrompt | null) => void;
  showWarning: (text: string) => void;
  clearWarning: () => void;
}

const initialSave = loadSave();

let warningTimer: number | null = null;

export const useGameStore = create<GameStore>((set, get) => ({
  phase: 'title',
  money: initialSave.money,
  completedOrders: initialSave.completedOrders,
  muted: initialSave.muted,
  audioUnlocked: false,

  orderAppOpen: false,
  offeredOrders: generateOrderOffers(initialSave.completedOrders),
  activeDelivery: null,
  lastResult: null,
  lastCompletedTemplateId: undefined,

  warningText: null,
  warningId: 0,
  prompt: null,

  unlockAudioOnGesture: () => {
    const state = get();
    if (!state.audioUnlocked) {
      sound.unlock();
      // Unmute softly on first explicit gesture unless user explicitly toggled mute off later
      sound.setMuted(false);
      set({ audioUnlocked: true, muted: false });
      writeSave({
        version: 1,
        money: state.money,
        completedOrders: state.completedOrders,
        muted: false,
      });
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
      lastResult: null,
    });
  },

  endShift: () => {
    sound.play('ui_tap');
    resetPlayerToSpawn();
    document.body.dataset.state = 'title';
    set({
      phase: 'title',
      orderAppOpen: false,
      activeDelivery: null,
      lastResult: null,
      prompt: null,
      warningText: null,
    });
  },

  setPaused: (paused: boolean) => {
    const state = get();
    if (state.phase === 'title' || state.phase === 'result') return;
    sound.play('ui_tap');
    const nextPhase: GamePhase = paused ? 'paused' : 'playing';
    document.body.dataset.state = nextPhase;
    set({ phase: nextPhase, orderAppOpen: false });
  },

  toggleMute: () => {
    const state = get();
    const nextMuted = !state.muted;
    sound.unlock();
    sound.setMuted(nextMuted);
    if (!nextMuted) sound.play('ui_tap');
    set({ muted: nextMuted, audioUnlocked: true });
    writeSave({
      version: 1,
      money: state.money,
      completedOrders: state.completedOrders,
      muted: nextMuted,
    });
  },

  openOrderApp: () => {
    const state = get();
    if (state.phase !== 'playing') return;
    state.unlockAudioOnGesture();
    sound.play('ui_tap');
    set({ orderAppOpen: true });
  },

  closeOrderApp: () => {
    sound.play('ui_tap');
    set({ orderAppOpen: false });
  },

  acceptOrder: (orderId: string) => {
    const state = get();
    if (state.activeDelivery) return;
    const offer = state.offeredOrders.find((o) => o.id === orderId);
    if (!offer) return;
    sound.play('ui_tap');
    set({
      orderAppOpen: false,
      activeDelivery: {
        order: offer,
        pickedUp: false,
        integrity: 100,
        startedAt: performance.now(),
      },
    });
  },

  pickupParcel: () => {
    const state = get();
    if (!state.activeDelivery || state.activeDelivery.pickedUp) return;
    sound.play('pickup');
    runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.12);
    set({
      activeDelivery: {
        ...state.activeDelivery,
        pickedUp: true,
      },
    });
  },

  damageParcel: (amount: number) => {
    const state = get();
    if (!state.activeDelivery || !state.activeDelivery.pickedUp || amount <= 0) return;
    const nextIntegrity = Math.max(0, state.activeDelivery.integrity - amount);
    sound.play('bump');
    runtimeState.cameraTrauma = Math.min(1, runtimeState.cameraTrauma + 0.42);
    runtimeState.scarfInstabilityFlash = 1.0;
    set({
      activeDelivery: {
        ...state.activeDelivery,
        integrity: nextIntegrity,
      },
    });
    state.showWarning(VI.warnings.parcelCracked);
  },

  completeDelivery: () => {
    const state = get();
    if (!state.activeDelivery || !state.activeDelivery.pickedUp) return;
    const result = calculateDeliveryResult(
      state.activeDelivery.order,
      state.activeDelivery.integrity,
    );
    const nextMoney = state.money + result.totalPay;
    const nextCompleted = state.completedOrders + 1;
    sound.play('deliver');

    writeSave({
      version: 1,
      money: nextMoney,
      completedOrders: nextCompleted,
      muted: state.muted,
    });

    document.body.dataset.state = 'result';
    set({
      phase: 'result',
      money: nextMoney,
      completedOrders: nextCompleted,
      lastResult: result,
      lastCompletedTemplateId: state.activeDelivery.order.templateId,
      activeDelivery: null,
      prompt: null,
      warningText: null,
      offeredOrders: generateOrderOffers(nextCompleted, state.activeDelivery.order.templateId),
    });
  },

  nextTrip: () => {
    sound.play('ui_tap');
    document.body.dataset.state = 'playing';
    set({
      phase: 'playing',
      lastResult: null,
      orderAppOpen: true,
    });
  },

  setPrompt: (prompt: ContextualPrompt | null) => {
    const curr = get().prompt;
    if (
      curr?.type === prompt?.type &&
      curr?.label === prompt?.label &&
      curr?.hint === prompt?.hint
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
