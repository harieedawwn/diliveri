// Lane-based swipe-turn inputs (v5) for the junction ahead (spec v2 §3): arm, buffer in the air, Flash auto-arm.
// Works on the sim's public fields; the rules themselves live in core/turns.
import { TURN } from '../config/tuning';
import { onSwipe, Side } from '../core/turns';
import type { RunSim } from './RunSim';
import { segExits } from './segment';

/** false = the swipe was used for the turn (no lane change). */
export function turnSwipe(sim: RunSim, dir: Side): boolean {
  const o = onSwipe({ exits: segExits(sim.seed, sim.seg), lane: sim.laneA !== sim.laneB ? sim.laneB : sim.laneA, toCommit: sim.toCommit, window: sim.window,
    preArm: TURN.preArmMeters, grace: sim.graceM, armed: sim.armed, grounded: !sim.airborne && !sim.sliding }, dir);
  if (o === 'arm') { sim.armed = dir; sim.turnBuffer = null; return false; }
  if (o === 'buffer') { sim.turnBuffer = dir; return false; }
  if (o === 'none') return false;
  if (o === 'disarm') sim.armed = null;
  return true;
}

/** Landing / slide end: a buffered turn swipe applies if still inside the window. */
export function releaseTurnBuffer(sim: RunSim): void {
  if (!sim.turnBuffer || sim.airborne || sim.sliding || sim.turn !== 'pending') return;
  const t = sim.toCommit;
  if (t >= -sim.graceM && t <= sim.window && segExits(sim.seed, sim.seg)[sim.turnBuffer]) sim.armed = sim.turnBuffer;
  sim.turnBuffer = null;
}

/** Flash: arms the route turn before the junction (spec §11). */
export function flashSteer(sim: RunSim): void {
  if (sim.toCommit > TURN.preArmMeters) return;
  const m = sim.seg.guide.move;
  sim.armed = m === 'left' || m === 'right' ? m : null;
}
