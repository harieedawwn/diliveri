import test from 'node:test';
import assert from 'node:assert/strict';
import { ExitSet, Lane, laneForMove, onSwipe, resolveAtCommit, Side, SwipeCtx, SwipeOutcome, TurnResult } from './turns';

const E = (s: string): ExitSet => ({ left: s.includes('L'), straight: s.includes('S'), right: s.includes('R') });
const W = 20, PRE = 60;
const ctx = (exits: string, lane: Lane, toCommit: number, armed: Side | null = null, grounded = true): SwipeCtx =>
  ({ exits: E(exits), lane, toCommit, window: W, preArm: PRE, armed, grounded });

test('commit: no input goes straight when open, follows a corner, crashes on a T-stem', () => {
  const rows: Array<[string, TurnResult]> = [['LSR', 'straight'], ['SL', 'straight'], ['SR', 'straight'], ['S', 'straight'], ['L', 'left'], ['R', 'right'], ['LR', 'crash'], ['', 'crash']];
  for (const [e, want] of rows) assert.equal(resolveAtCommit(E(e), null), want, e);
});
test('commit: an armed turn wins when its exit is open', () => {
  assert.equal(resolveAtCommit(E('LSR'), 'left'), 'left');
  assert.equal(resolveAtCommit(E('LR'), 'right'), 'right');
  assert.equal(resolveAtCommit(E('SR'), 'left'), 'straight'); // stale arm toward a wall is ignored
});

// Table (v5, lane-based): lane x exits x swipe timing (window / pre-arm / far) -> outcome
const T: Array<[string, Lane, number, Side, Side | null, SwipeOutcome]> = [
  // inside the window: only the edge lane on that side turns
  ['LSR', 0, 10, 'left', null, 'arm'], ['LSR', 2, 10, 'right', null, 'arm'], ['LR', 2, 5, 'right', null, 'arm'], ['R', 2, 2, 'right', null, 'arm'],
  // from the middle lane (or the far edge) a swipe is a lane change: two swipes from the middle
  ['LSR', 1, 10, 'left', null, 'lane'], ['LSR', 1, 10, 'right', null, 'lane'], ['LSR', 2, 10, 'left', null, 'lane'], ['LSR', 0, 10, 'right', null, 'lane'],
  ['R', 0, 2, 'right', null, 'lane'], ['R', 1, 2, 'right', null, 'lane'],
  // inside the window toward a side with no exit: lane change
  ['SR', 1, 10, 'left', null, 'lane'], ['S', 2, 10, 'left', null, 'lane'], ['SR', 0, 10, 'left', null, 'lane'],
  // armed one way, swipe the other way: disarm + lane change, unless the courier sits in that edge lane (re-arm)
  ['LSR', 1, 10, 'right', 'left', 'disarm'], ['SL', 0, 10, 'right', 'left', 'disarm'], ['LSR', 2, 10, 'right', 'left', 'arm'],
  // same direction again: nothing
  ['LSR', 0, 10, 'left', 'left', 'none'],
  // pre-arm zone: same rule
  ['LSR', 0, 45, 'left', null, 'arm'], ['LSR', 1, 45, 'left', null, 'lane'], ['LSR', 2, 45, 'right', null, 'arm'],
  ['S', 0, 45, 'left', null, 'lane'], ['LSR', 0, 45, 'right', 'left', 'disarm'],
  // beyond pre-arm reach or past the commit line: always a lane change
  ['LSR', 0, 61, 'left', null, 'lane'], ['LSR', 0, -1, 'left', null, 'lane'],
];
for (const [e, lane, d, dir, armed, want] of T) {
  test(`swipe ${dir} · ${e} · lane ${lane} · ${d} m · armed ${armed}`, () => assert.equal(onSwipe(ctx(e, lane, d, armed), dir), want));
}
// Late grace (v4/v5): a swipe still counts up to `grace` metres past the commit line, from the edge lane on that side (the lane the courier is in or changing into).
const G = 2;
const gctx = (exits: string, lane: Lane, toCommit: number, armed: Side | null = null): SwipeCtx => ({ ...ctx(exits, lane, toCommit, armed), grace: G });
test('late grace: edge lane, 0.15 s after the commit line still arms the exit; the middle lane does not', () => {
  assert.equal(onSwipe(gctx('LSR', 0, -1.2), 'left'), 'arm');
  assert.equal(onSwipe(gctx('LSR', 2, -1.2), 'right'), 'arm');
  assert.equal(onSwipe(gctx('LSR', 1, -1.2), 'left'), 'lane');
  assert.equal(onSwipe(gctx('LSR', 1, -1.2), 'right'), 'lane');
});
test('late grace ends: past the grace distance (or no grace) it is a lane change', () => {
  assert.equal(onSwipe(gctx('LSR', 0, -2.1), 'left'), 'lane');
  assert.equal(onSwipe(ctx('LSR', 0, -0.1), 'left'), 'lane');
  assert.equal(onSwipe(gctx('LSR', 0, -2), 'left'), 'arm');
});
test('late grace: toward a wall it stays a lane change; disarm still works', () => {
  assert.equal(onSwipe(gctx('SR', 0, -1), 'left'), 'lane');
  assert.equal(onSwipe(gctx('SL', 1, -1, 'left'), 'right'), 'disarm');
});
test('swipe in the air inside the window is buffered', () => {
  assert.equal(onSwipe(ctx('LSR', 0, 10, null, false), 'left'), 'buffer');
  assert.equal(onSwipe(ctx('LSR', 1, 10, null, false), 'left'), 'lane');
  assert.equal(onSwipe(ctx('LSR', 0, 45, null, false), 'left'), 'arm'); // pre-arm needs no ground
});
test('route lane = edge lane on the turn side', () => {
  assert.equal(laneForMove(E('LSR'), 'left'), 0);
  assert.equal(laneForMove(E('LSR'), 'straight'), 1);
  assert.equal(laneForMove(E('LSR'), 'right'), 2);
  assert.equal(laneForMove(E('LR'), 'straight'), null);
  assert.equal(laneForMove(E('L'), 'left'), 0);
  assert.equal(laneForMove(E('LSR'), 'back'), null);
});
