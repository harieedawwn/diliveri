import type { CargoTagId } from '../game/types';

export interface CargoUpdateContext {
  dt: number;
  speed: number;
  isGrounded: boolean;
  integrity: number;
}

export interface CargoTag {
  id: CargoTagId;
  label: string;
  note: string;
  onPickup?: () => void;
  onUpdate?: (ctx: CargoUpdateContext) => void;
  onHandle?: () => void;
  onImpact?: (strength: number) => number;
}
