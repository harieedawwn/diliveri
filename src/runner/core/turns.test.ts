import test from 'node:test';
import assert from 'node:assert/strict';
import { ExitSet, Lane, resolveTurn, TurnResult } from './turns';

const E = (s: string): ExitSet => ({ left: s.includes('L'), straight: s.includes('S'), right: s.includes('R') });
const rows: Array<[string, [TurnResult, TurnResult, TurnResult]]> = [
  ['LSR', ['left', 'straight', 'right']],
  ['LR', ['left', 'crash', 'right']],
  ['SL', ['left', 'straight', 'straight']],
  ['SR', ['straight', 'straight', 'right']],
  ['L', ['left', 'left', 'left']],
  ['R', ['right', 'right', 'right']],
  ['S', ['straight', 'straight', 'straight']],
];
for (const [exits, want] of rows) {
  test(`turn table: ${exits}`, () => {
    for (const lane of [0, 1, 2] as Lane[]) assert.equal(resolveTurn(E(exits), lane), want[lane], `lane ${lane}`);
  });
}
test('no exit crashes', () => assert.equal(resolveTurn(E(''), 1), 'crash'));
