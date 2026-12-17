// Animation-related tuning kept for the character rig (subset of the legacy TUNING).
export interface CharTuning { walkSpeed: number; jogSpeed: number; runSpeed: number; leanFactor: number }
const DEFAULT: CharTuning = { walkSpeed: 1.6, jogSpeed: 3.2, runSpeed: 5.0, leanFactor: 0.18 };
export const TUNING: CharTuning = { ...DEFAULT };
export function resetTuning(): void { Object.assign(TUNING, DEFAULT); }
