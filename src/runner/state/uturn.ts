// U-turn rules (spec §3 + v4 Controls): works on RunSim's public fields; the world itself is kept by segStore.
import { FEEL, SPAWN, UTURN } from '../config/tuning';
import { back } from '../core/grid';
import type { Lane } from '../core/turns';
import type { RunSim } from './RunSim';
import { HALF_W, P } from './segment';

/** Double-tap: only fires on a clear street; refused attempts flash the pips, one during the cooldown is queued. */
export function inputUturn(sim: RunSim): void {
  if (sim.uturnCd > 0 && sim.phase === 'run' && sim.turn === 'pending') { sim.uturnQueued = true; sim.pipsFlash = 0.35; return; }
  if (!canUturn(sim)) { sim.pipsFlash = 0.6; return; }
  doUturn(sim);
}
export function canUturn(sim: RunSim): boolean {
  return sim.phase === 'run' && sim.turn === 'pending' && sim.uturnCd <= 0 && sim.pivotT <= 0 && sim.d >= HALF_W && sim.charges > 0;
}
/** A queued double-tap whose cooldown has ended. */
export function flushUturn(sim: RunSim): void {
  if (!sim.uturnQueued || sim.uturnCd > 0) return;
  sim.uturnQueued = false;
  if (canUturn(sim)) doUturn(sim); else sim.pipsFlash = 0.6;
}
export function doUturn(sim: RunSim): void {
  sim.uturnCd = UTURN.cooldownSeconds;
  sim.charges--;
  const from = sim.seg.far, d = P - sim.d;
  sim.laneA = (2 - sim.laneA) as Lane; sim.laneB = (2 - sim.laneB) as Lane;
  sim.enter(from, back(sim.seg.heading), d, d - HALF_W + SPAWN.uTurnRespawnAhead);
  sim.penaltyT = UTURN.penaltySeconds; sim.invulnT = UTURN.invulnSeconds; sim.pivotT = FEEL.pivotSeconds;
}
