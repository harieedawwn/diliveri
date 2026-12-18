// The main-screen walk: a second RunSim on the same seed and world code (obstacles off) that the courier walks along
// on the right lane at walk_phone speed, turning at some corners and staying within a block or so of home (the
// corner the next run starts from). The world view syncs from this sim while a menu is shown.
import { mulberry32 } from '../../core/hash';
import { exits, left as leftOf, right as rightOf, step, type Heading, type Node } from '../../core/grid';
import { distanceBlocks } from '../../core/router';
import { MENU_WALK } from '../../config/menuTuning';
import { TURN } from '../../config/tuning';
import { RunSim } from '../../state/RunSim';
import { chooseTurn, type Side } from './menuPlan';

export class MenuWalker {
  readonly sim: RunSim;
  private home: Node = { i: 0, j: 1 };
  private homeHeading: Heading = 'N';
  private decidedFor = -1;
  private pick: Side | null = null;
  private readonly rnd = mulberry32(0x5eed);
  /** Set when the walk had to restart (dead end): the camera should cut. */
  restarted = false;

  constructor(seed: number) { this.sim = new RunSim(seed); }

  /** Turn picked for the corner ahead (null = straight). */
  get upcoming(): Side | null { return this.pick; }

  /** Start walking from where the gameplay courier stands (same street, same distance). */
  reset(seed: number, from: Node, heading: Heading, d: number): void {
    const s = this.sim;
    s.seed = seed; s.obstacles = false; s.tier = 0; s.setOrder(null); s.idle = false;
    s.reset(from, heading);
    if (d > s.d) s.enter(from, heading, d);
    s.laneA = s.laneB = MENU_WALK.lane; s.laneT = 0;
    s.step(0);
    this.home = from; this.homeHeading = heading; this.decidedFor = -1; this.pick = null;
  }

  private distAfter(m: Side | 'straight'): number {
    const seg = this.sim.seg, h = m === 'straight' ? seg.heading : m === 'left' ? leftOf(seg.heading) : rightOf(seg.heading);
    return distanceBlocks(this.sim.seed, step(seg.far, h), this.home);
  }

  step(dt: number): void {
    const s = this.sim;
    if (s.phase === 'crashed') { // walked into a dead end: start over at home
      this.reset(s.seed, this.home, this.homeHeading, 0);
      this.restarted = true;
      return;
    }
    if (s.phase === 'run' && s.turn === 'pending') {
      if (this.decidedFor !== s.version) {
        this.decidedFor = s.version;
        const ex = exits(s.seed, s.seg.far, s.seg.heading);
        const far = distanceBlocks(s.seed, s.seg.far, this.home) > MENU_WALK.leashBlocks;
        this.pick = chooseTurn(ex, this.rnd(), MENU_WALK.turnChance, far, (m) => this.distAfter(m));
      }
      if (this.pick && s.toCommit <= MENU_WALK.armBefore) s.armed = this.pick;
    }
    // The sim picks its own run speed and arc time: scale time so it walks (arcs at walking pace along the lane radius).
    let k = MENU_WALK.speed / Math.max(0.5, s.speed);
    if (s.phase === 'arc') k = s.arc.dur / (Math.max(1.5, TURN.arcRadius - s.lat * s.arc.side) * (Math.PI / 2) / MENU_WALK.speed);
    s.step(dt * k);
  }
}
