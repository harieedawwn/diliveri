// Lane-based swipe-turn (spec v5; v2 §3/§5 hybrid superseded). Pure: the sim asks what a swipe means near a junction and what happens at the commit line.
export type Lane = 0 | 1 | 2;
export type Side = 'left' | 'right';
export type TurnResult = 'left' | 'straight' | 'right' | 'crash';
export interface ExitSet { left: boolean; straight: boolean; right: boolean }

/** What the courier knows when a left/right swipe arrives. lane = the lane the courier is in, or is changing INTO. toCommit = metres to the commit line (negative = past it). */
export interface SwipeCtx {
  exits: ExitSet; lane: Lane; toCommit: number;
  window: number; // turn window length (m) before the commit line
  preArm: number; // pre-arm reach (m) before the commit line
  grace?: number; // late grace (m) after the commit line: a swipe up to this far past it still counts (v4)
  armed: Side | null; grounded: boolean;
}
/** arm = choose that turn; disarm = cancel the armed turn and change lane; lane = plain lane change; buffer = turn on landing; none = ignore. */
export type SwipeOutcome = 'arm' | 'disarm' | 'lane' | 'buffer' | 'none';

const EDGE: Record<Side, Lane> = { left: 0, right: 2 };
const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');

export function onSwipe(c: SwipeCtx, dir: Side): SwipeOutcome {
  if (c.toCommit < -(c.grace ?? 0) || c.toCommit > c.preArm) return 'lane';
  const inWindow = c.toCommit <= c.window;
  if (c.armed === dir) return 'none'; // already armed: no curb stumble
  // v5 (lane-based): a swipe turns only from (or mid lane-change into) the edge lane on that side. "Two swipes from the middle."
  if (c.exits[dir] && c.lane === EDGE[dir]) return inWindow && !c.grounded ? 'buffer' : 'arm';
  if (c.armed === other(dir)) return 'disarm';
  return 'lane';
}

/** Result at the commit line: the armed turn, else straight, else the only exit (corner), else the T-stem wall. */
export function resolveAtCommit(e: ExitSet, armed: Side | null): TurnResult {
  if (armed && e[armed]) return armed;
  if (e.straight) return 'straight';
  if (e.left && !e.right) return 'left';
  if (e.right && !e.left) return 'right';
  return 'crash';
}

/** Lane the route guide paints for a move (the edge lane on the turn side). */
export function laneForMove(e: ExitSet, move: 'left' | 'straight' | 'right' | 'back'): Lane | null {
  if (move === 'back' || !e[move]) return null;
  return move === 'left' ? 0 : move === 'right' ? 2 : 1;
}
