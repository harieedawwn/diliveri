import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCollision, culDeSacWallZ, hitsWall, lethal, PlayerBody, resolveGraze } from './collision';
import { Row } from './spawner';

const body = (o: Partial<PlayerBody> = {}): PlayerBody => ({ z: 10, laneFrom: 1, laneTo: 1, t: 0, y: 0, sliding: false, ...o });
const row = (kind: Row['kind'], lanes: Row['lanes'], len = 1.5): Row => ({ z: 10, kind, lanes, len });

test('full obstacles crash head-on, miss in other lanes', () => {
  assert.equal(checkCollision(body(), [row('cart', [1])]), 'crash');
  assert.equal(checkCollision(body(), [row('truck', [0])]), 'none');
  assert.equal(checkCollision(body({ z: 30 }), [row('cart', [1])]), 'none');
});
test('low: jump clears barrier at 1.0 m, manhole at 0.3 m', () => {
  assert.equal(checkCollision(body(), [row('barrier', [1])]), 'crash');
  assert.equal(checkCollision(body({ y: 1.2 }), [row('barrier', [1])]), 'none');
  assert.equal(checkCollision(body({ y: 0.5 }), [row('barrier', [1])]), 'crash');
  assert.equal(checkCollision(body({ y: 0.4 }), [row('manhole', [1])]), 'none');
});
test('overhead: slide clears, standing crashes, jumping crashes', () => {
  assert.equal(checkCollision(body(), [row('awning', [1])]), 'crash');
  assert.equal(checkCollision(body({ sliding: true }), [row('wires', [1])]), 'none');
  assert.equal(checkCollision(body({ y: 1.0 }), [row('wires', [1])]), 'crash');
  assert.ok(lethal('awning', 0, false) && !lethal('awning', 0, true));
});
test('lane change into an occupied slot = graze; leaving an occupied lane = crash', () => {
  assert.equal(checkCollision(body({ laneFrom: 1, laneTo: 2, t: 0.6 }), [row('cart', [2])]), 'graze');
  assert.equal(checkCollision(body({ laneFrom: 1, laneTo: 2, t: 0.3 }), [row('cart', [1])]), 'crash');
  assert.equal(checkCollision(body({ laneFrom: 1, laneTo: 2, t: 0.1 }), [row('cart', [2])]), 'none');
  assert.equal(checkCollision(body({ laneFrom: 1, laneTo: 2, t: 1 }), [row('cart', [2])]), 'crash');
});
test('worst result wins; truck length counts', () => {
  assert.equal(checkCollision(body({ z: 16 }), [row('truck', [1], 8)]), 'crash');
  assert.equal(checkCollision(body({ laneFrom: 1, laneTo: 2, t: 0.5 }), [row('cart', [2]), row('cart', [1])]), 'crash');
});
test('second graze within 1.5 s crashes; walls', () => {
  assert.equal(resolveGraze(null, 5), 'graze');
  assert.equal(resolveGraze(4, 5), 'crash');
  assert.equal(resolveGraze(2, 5), 'graze');
  assert.ok(hitsWall(66.6, culDeSacWallZ()) && !hitsWall(60, culDeSacWallZ()));
});
