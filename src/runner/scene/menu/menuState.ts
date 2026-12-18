/** Contract between the menu UI (P21, ui/**) and the 3D menu scenes (P22, scene/menu/**). UI writes, scene reads. */
import { create } from 'zustand';
import type { CourierModelId } from '../../../character/models';

/** 'street' = main-screen walk with camera cuts; 'picker' = 3D character select; 'off' = gameplay owns the scene. */
export type MenuMode = 'street' | 'picker' | 'off';

export interface MenuState {
  mode: MenuMode;
  /** Courier highlighted in the picker (preview), not necessarily the saved choice. */
  preview: CourierModelId;
  /** True while a UI panel is animating in/out: the scene must not hard-cut the camera then. */
  panelBusy: boolean;
  setMode: (m: MenuMode) => void;
  setPreview: (c: CourierModelId) => void;
  setPanelBusy: (b: boolean) => void;
}

export const useMenu = create<MenuState>((set) => ({
  mode: 'street',
  preview: 'female' as CourierModelId,
  panelBusy: false,
  setMode: (mode) => set({ mode }),
  setPreview: (preview) => set({ preview }),
  setPanelBusy: (panelBusy) => set({ panelBusy }),
}));
