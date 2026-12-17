// Per-frame world events checked by RunSim: delivery drop point and pickup touch. Pure functions over the sim.
import { FLOW, GRID, ORDERS } from '../config/tuning';
import { edgeKey } from '../core/grid';
import { dropLaneOf, dropZ } from '../core/spawner';
import type { RunSim } from '../state/RunSim';
import { HALF_W } from '../state/segment';

/** Delivery (spec §7): inside the drop zone (10 m) and in the drop lane. Missing it = run past. */
export function checkDrop(sim: RunSim): void {
  const o = sim.order;
  if (!o || sim.dropDone || sim.seg.key !== edgeKey(o.edge)) return;
  if (Math.abs(sim.d - HALF_W - dropZ(o.dropS, sim.seg.dir)) > ORDERS.dropZoneLength / 2) return;
  if (sim.laneNow !== dropLaneOf(o.side, sim.seg.dir)) return;
  sim.dropDone = true;
  sim.toss = { seg: sim.seg, z: dropZ(o.dropS, sim.seg.dir), lane: dropLaneOf(o.side, sim.seg.dir), age: 0 };
  sim.onDeliver?.();
}

/** HUD hint while the order's street is the current one and the zone is not passed: which side the door is on. */
export function dropHint(sim: RunSim): 'left' | 'right' | null {
  const o = sim.order;
  if (!o || sim.dropDone || sim.idle || sim.seg.key !== edgeKey(o.edge)) return null;
  if (sim.d - HALF_W > dropZ(o.dropS, sim.seg.dir) + ORDERS.dropZoneLength / 2) return null;
  return dropLaneOf(o.side, sim.seg.dir) === 0 ? 'left' : 'right';
}

/** Pickups are collected on touch (no per-frame allocation; one version bump per pickup). */
export function checkPickups(sim: RunSim): void {
  const z = sim.d - HALF_W, ps = sim.seg.pickups;
  for (let k = 0; k < ps.length; k++) {
    const p = ps[k];
    if (p.taken || Math.abs(p.z - z) > FLOW.pickupZRadius || Math.abs((p.lane - 1) * GRID.laneWidth - sim.lat) > FLOW.pickupLatRadius) continue;
    p.taken = true; sim.version++;
    sim.power.start(p.kind);
    sim.onPickup?.(p.kind);
  }
}
