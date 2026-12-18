// Shared per-sim navigation cache: the turn card and the minimap read the same plan, recomputed only when the segment,
// destination or order changes (never per frame).
import { RunSim } from '../state/RunSim';
import { HALF_W, P } from '../state/segment';
import { NavPlan, planRoute, roundedMeters } from './route';

export class NavFeed {
  plan: NavPlan = { action: 'straight', chained: null, nodes: [] };
  private seg: unknown = null; private ver = -1; private di = NaN; private dj = NaN;
  constructor(private sim: RunSim) {}
  /** Refresh the plan if its inputs changed; returns it. */
  refresh(): NavPlan {
    const s = this.sim, d = s.dest;
    if (s.seg === this.seg && s.version === this.ver && d.i === this.di && d.j === this.dj) return this.plan;
    this.seg = s.seg; this.ver = s.version; this.di = d.i; this.dj = d.j;
    this.plan = planRoute({ seed: s.seed, far: s.seg.far, heading: s.seg.heading, deadEnd: s.seg.deadEnd, dest: d, edge: s.order?.edge ?? null });
    return this.plan;
  }
  /** Metres until the junction square, rounded up to 10 m. */
  meters(): number { return roundedMeters(P - this.sim.d - HALF_W); }
}
const feeds = new WeakMap<RunSim, NavFeed>();
export const navFor = (sim: RunSim): NavFeed => { let f = feeds.get(sim); if (!f) feeds.set(sim, f = new NavFeed(sim)); return f; };
