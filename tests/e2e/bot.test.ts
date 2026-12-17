import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BotOpts, runBot } from './bot';

const SEEDS = [1, 7, 42, 123, 777, 2024, 31337, 99999, 123456, 987654];
const show = (r: ReturnType<typeof runBot>, tag: string) =>
  console.log(JSON.stringify({ tag, seed: r.seed, delivered: r.delivered, crashes: r.crashes, continues: r.continues, cancelled: r.cancelled, sec: +r.seconds.toFixed(0), seg: r.segments, vmax: +r.maxSpeed.toFixed(1) }));
const cases: Array<[string, BotOpts]> = [
  ['standard x3', { orders: 3 }],
  ['hard x3', { orders: 3, kind: 'hard' }],
  ['standard x6 (tier 5)', { orders: 6 }],
  ['chaos crash every 25 s x3', { orders: 3, chaosEvery: 25 }],
];
for (const [tag, opts] of cases) for (const seed of SEEDS) {
  test(`bot ${tag} seed ${seed}: invariants every frame`, () => {
    const r = runBot(seed, opts);
    show(r, tag);
    assert.deepEqual(r.violations, []);
    assert.equal(r.delivered >= (opts.orders ?? 3), true);
  });
}
