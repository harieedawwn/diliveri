// Per-frame world events checked by RunSim: delivery drop point and pickup touch. Pure functions over the sim.
import { FLOW, GRID } from '../config/tuning';
import { edgeKey } from '../core/grid';
import { dropZ } from '../core/spawner';
import type { RunSim } from '../state/RunSim';
import { HALF_W } from '../state/segment';

/** Delivery: the courier passes the drop distance on the order's street, any lane, either direction. */
export function checkDrop(sim: RunSim): void {
  const o = sim.order;
  if (!o || sim.dropDone || sim.seg.key !== edgeKey(o.edge)) return;
  if (sim.d - HALF_W < dropZ(o.dropS, sim.seg.dir)) return;
  sim.dropDone = true;
  sim.onDeliver?.();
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
