import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BotOpts, runBot } from './bot';

const SEEDS = [1, 7, 42, 123, 777, 2024, 31337, 99999, 123456, 987654];
const show = (r: ReturnType<typeof runBot>, tag: string) =>
  console.log(JSON.stringify({ tag, seed: r.seed, delivered: r.delivered, crashes: r.crashes, cancelled: r.cancelled, sec: +r.seconds.toFixed(0), seg: r.segments, vmax: +r.maxSpeed.toFixed(1) }));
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

// P20 pop-in probe (spec v4 "World streaming"): during 60 s runs (with forced U-turns) nothing may enter the pool, or become
// a newly visible obstacle / pickup / coin, closer than the fog end.
import { CAMERA } from '../../src/runner/config/tuning';
import { pieceNearDistance, streetPoint, visiblePieces } from '../../src/runner/scene/layout';
import type { RunSim } from '../../src/runner/state/RunSim';
import type { Seg } from '../../src/runner/state/segment';

function probe(seed: number) {
  let version = -1; let pieces = new Set<string>(); let segKeys = new Set<string>();
  const found: string[] = []; let events = 0, pieceAdds = 0, itemAdds = 0;
  const tmp = { x: 0, z: 0, yaw: 0 };
  const onFrame = (sim: RunSim) => {
    if (sim.version === version) return;
    const first = version < 0; version = sim.version;
    const cx = sim.x - Math.sin(sim.travelYaw) * CAMERA.back, cz = sim.z - Math.cos(sim.travelYaw) * CAMERA.back;
    const specs = visiblePieces(sim.seed, sim.seg, sim.next);
    const continuous = specs.some((s) => pieces.has(s.id));
    const segs: Seg[] = [sim.seg, ...sim.seg.exits, ...sim.seg.behind]; if (sim.next && !segs.includes(sim.next)) segs.push(sim.next);
    if (!first && continuous) {
      events++;
      for (const s of specs) if (!pieces.has(s.id)) { pieceAdds++; const d = pieceNearDistance(s, cx, cz); if (d < CAMERA.fogFar) found.push(`piece ${s.id} ${d.toFixed(0)} m`); }
      for (const sg of segs) {
        if (segKeys.has(sg.key)) continue;
        const pts: Array<[number, number, string]> = [];
        for (const r of sg.rows) if (r.lanes.length) pts.push([r.z, (r.lanes[0] - 1) * 3, 'row']);
        for (const p of sg.pickups) if (!p.taken) pts.push([p.z, (p.lane - 1) * 3, 'pickup']);
        for (const c of sg.coins) if (!c.taken) pts.push([c.z, (c.lane - 1) * 3, 'coin']);
        for (const [z, x, what] of pts) {
          itemAdds++; streetPoint(sg, z, x, tmp);
          const d = Math.hypot(tmp.x - cx, tmp.z - cz);
          if (d < CAMERA.fogFar) found.push(`${what} of ${sg.key} z=${z.toFixed(0)} ${d.toFixed(0)} m`);
        }
      }
    }
    pieces = new Set(specs.map((s) => s.id)); segKeys = new Set(segs.map((s) => s.key));
  };
  return { onFrame, found, stats: () => ({ events, pieceAdds, itemAdds }) };
}
for (const seed of [1, 42, 123, 777]) {
  test(`pop-in probe seed ${seed}: 60 s run with U-turns, nothing appears inside the fog`, () => {
    const pr = probe(seed);
    const r = runBot(seed, { orders: 99, maxSeconds: 60, timeBound: true, uturnEvery: 17, onFrame: pr.onFrame });
    console.log(JSON.stringify({ tag: 'popin', seed, sec: +r.seconds.toFixed(0), ...pr.stats(), popped: pr.found.length, first: pr.found.slice(0, 3) }));
    assert.deepEqual(r.violations, []);
    assert.deepEqual(pr.found, []);
  });
}
