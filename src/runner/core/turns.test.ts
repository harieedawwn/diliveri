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

// Table: lane x exits x swipe timing (window / pre-arm / far) -> outcome
const T: Array<[string, Lane, number, Side, Side | null, SwipeOutcome]> = [
  // inside the window: any lane turns toward an open exit
  ['LSR', 0, 10, 'left', null, 'arm'], ['LSR', 1, 10, 'left', null, 'arm'], ['LSR', 2, 10, 'left', null, 'arm'],
  ['LSR', 1, 10, 'right', null, 'arm'], ['LR', 1, 5, 'right', null, 'arm'], ['R', 0, 2, 'right', null, 'arm'],
  // inside the window toward a side with no exit: lane change
  ['SR', 1, 10, 'left', null, 'lane'], ['S', 2, 10, 'left', null, 'lane'],
  // armed one way, swipe to the other open exit inside the window: re-arm; toward no exit: disarm + lane change
  ['LSR', 1, 10, 'right', 'left', 'arm'], ['SL', 0, 10, 'right', 'left', 'disarm'],
  // same direction again: nothing
  ['LSR', 0, 10, 'left', 'left', 'none'],
  // pre-arm zone: only from the edge lane next to the exit
  ['LSR', 0, 45, 'left', null, 'arm'], ['LSR', 1, 45, 'left', null, 'lane'], ['LSR', 2, 45, 'right', null, 'arm'],
  ['S', 0, 45, 'left', null, 'lane'], ['LSR', 0, 45, 'right', 'left', 'disarm'],
  // beyond pre-arm reach or past the commit line: always a lane change
  ['LSR', 0, 61, 'left', null, 'lane'], ['LSR', 0, -1, 'left', null, 'lane'],
];
for (const [e, lane, d, dir, armed, want] of T) {
  test(`swipe ${dir} · ${e} · lane ${lane} · ${d} m · armed ${armed}`, () => assert.equal(onSwipe(ctx(e, lane, d, armed), dir), want));
}
// Late grace (v4): a swipe still counts up to `grace` metres past the commit line, from any lane (also mid lane-change: laneNow).
const G = 2;
const gctx = (exits: string, lane: Lane, toCommit: number, armed: Side | null = null): SwipeCtx => ({ ...ctx(exits, lane, toCommit, armed), grace: G });
for (const lane of [0, 1, 2] as Lane[]) {
  test(`late grace: lane ${lane}, 0.15 s after the commit line still arms the exit`, () => {
    assert.equal(onSwipe(gctx('LSR', lane, -1.2), 'left'), 'arm');
    assert.equal(onSwipe(gctx('LSR', lane, -1.2), 'right'), 'arm');
  });
}
test('late grace ends: past the grace distance (or no grace) it is a lane change', () => {
  assert.equal(onSwipe(gctx('LSR', 1, -2.1), 'left'), 'lane');
  assert.equal(onSwipe(ctx('LSR', 1, -0.1), 'left'), 'lane');
  assert.equal(onSwipe(gctx('LSR', 1, -2), 'left'), 'arm');
});
test('late grace: toward a wall it stays a lane change; re-arm and disarm still work', () => {
  assert.equal(onSwipe(gctx('SR', 1, -1), 'left'), 'lane');
  assert.equal(onSwipe(gctx('LSR', 1, -1, 'left'), 'right'), 'arm');
  assert.equal(onSwipe(gctx('SL', 1, -1, 'left'), 'right'), 'disarm');
});
test('swipe in the air inside the window is buffered', () => {
  assert.equal(onSwipe(ctx('LSR', 1, 10, null, false), 'left'), 'buffer');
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
