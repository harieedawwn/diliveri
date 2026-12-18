// UI -> 3D menu scene contract (scene/menu/menuState.ts): which menu scene runs, and "a panel is animating" so the
// scene never hard-cuts the camera under a moving panel.
import { useMenu } from '../scene/menu/menuState';
import type { Screen } from '../state/store';
import { MO } from './motion';

let busyTimer = 0;
/** Mark a panel transition: panelBusy stays true for `ms` (default: one exit + one enter). */
export function panelMoving(ms: number = MO.exit + MO.enter + 120): void {
  useMenu.getState().setPanelBusy(true);
  window.clearTimeout(busyTimer);
  busyTimer = window.setTimeout(() => useMenu.getState().setPanelBusy(false), ms);
}

/** Menu scene for a screen: the picker has its own staging, a run (and its money count) hands the scene to gameplay. */
export function menuModeFor(screen: Screen): 'street' | 'picker' | 'off' {
  return screen === 'picker' ? 'picker' : screen === 'run' || screen === 'crash' ? 'off' : 'street';
}
