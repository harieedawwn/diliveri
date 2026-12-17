import test from 'node:test';
import assert from 'node:assert/strict';
import { blockRange, createOrder, createTickets, difficultyTier, orderEnds } from './orders';
import { distanceToEdgeBlocks } from './router';

const from = { i: 1, j: 2 };
test('block ranges: Standard 3-4, Hard 5-7 +1 per chain, cap 8', () => {
  assert.deepEqual(blockRange('standard', 5), [3, 4]);
  assert.deepEqual(blockRange('hard', 0), [5, 7]);
  assert.deepEqual(blockRange('hard', 1), [6, 8]);
  assert.deepEqual(blockRange('hard', 4), [8, 8]);
});
test('orders land at the required distance, deterministic, drop 25-55', () => {
  for (let nonce = 0; nonce < 40; nonce++) {
    for (const kind of ['standard', 'hard'] as const) {
      const o = createOrder({ seed: 42, from, kind, orderIndex: 0, chain: 0, nonce })!;
      const [lo, hi] = blockRange(kind, 0);
      assert.ok(o.blocks >= lo && o.blocks <= hi);
      assert.equal(distanceToEdgeBlocks(42, from, o.edge), o.blocks);
      assert.ok(o.dropS >= 25 && o.dropS <= 55);
      assert.deepEqual(o, createOrder({ seed: 42, from, kind, orderIndex: 0, chain: 0, nonce }));
      assert.equal(o.trait, 'standard');
      assert.equal(orderEnds(o).length, 2);
    }
  }
});
test('hard orders carry a trait from the 3rd order of a chain', () => {
  const traits = new Set<string>();
  for (let n = 0; n < 30; n++) traits.add(createOrder({ seed: 42, from, kind: 'hard', orderIndex: 2, chain: 2, nonce: n })!.trait);
  assert.ok(!traits.has('standard') && traits.size === 2);
  assert.equal(createOrder({ seed: 42, from, kind: 'standard', orderIndex: 5, chain: 4, nonce: 1 })!.trait, 'standard');
});
test('tickets pair and hard difficulty tier', () => {
  const t = createTickets(42, from, 3);
  assert.ok(t.standard && t.hard && t.hard.blocks > t.standard.blocks);
  assert.equal(difficultyTier('hard', 0), 1);
  assert.equal(difficultyTier('standard', 0), 0);
  assert.equal(difficultyTier('hard', 3), 3);
});
