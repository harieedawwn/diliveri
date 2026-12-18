// Spec v2 §4: junction mix met on random walks (>= 2,000 junction passes over 20 seeds) and the repeat rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { exits, Heading, left, Node, right, step } from './grid';
import { mulberry32 } from './hash';

type Kind = 'plus' | 'T' | 'corner' | 'plain';
const WALKS_PER_SEED = 20, PASSES = 8; // one delivery is about 8 junctions

function classify(seed: number, node: Node, h: Heading): { kind: Kind; cul: boolean; opts: Heading[] } {
  const e = exits(seed, node, h);
  const opts: Heading[] = [];
  if (e.left && !e.cul.left) opts.push(left(h));
  if (e.straight && !e.cul.straight) opts.push(h);
  if (e.right && !e.cul.right) opts.push(right(h));
  const n = +e.left + +e.straight + +e.right;
  const kind: Kind = n === 3 ? 'plus' : n === 2 ? 'T' : e.straight ? 'plain' : 'corner';
  return { kind, cul: e.cul.left || e.cul.straight || e.cul.right, opts };
}

test('junction mix on random walks matches spec v2 §4', () => {
  const count: Record<Kind, number> = { plus: 0, T: 0, corner: 0, plain: 0 };
  let passes = 0, culs = 0, badWalks = 0, walks = 0;
  for (let seed = 1; seed <= 20; seed++) for (let w = 0; w < WALKS_PER_SEED; w++) {
    const rng = mulberry32(seed * 977 + w);
    let node: Node = { i: Math.floor(rng() * 40) - 20, j: Math.floor(rng() * 40) - 20 };
    let h: Heading = 'E', prev = '', run = 0, maxRun = 0;
    walks++;
    for (let n = 0; n < PASSES; n++) {
      node = step(node, h);
      const c = classify(seed, node, h);
      count[c.kind]++; passes++; if (c.cul) culs++;
      run = c.kind === prev ? run + 1 : 1; prev = c.kind; maxRun = Math.max(maxRun, run);
      if (!c.opts.length) break;
      h = c.opts[Math.floor(rng() * c.opts.length)];
    }
    if (maxRun > 3) badWalks++;
  }
  const pct = (k: Kind) => (count[k] / passes) * 100;
  const msg = `plus ${pct('plus').toFixed(1)} T ${pct('T').toFixed(1)} corner ${pct('corner').toFixed(1)} plain ${pct('plain').toFixed(1)} cul ${(culs / passes * 100).toFixed(1)} bad ${(badWalks / walks * 100).toFixed(1)}`;
  assert.ok(passes >= 2000, `passes ${passes}`);
  assert.ok(pct('plus') >= 40 && pct('plus') <= 50, msg);
  assert.ok(pct('T') >= 15 && pct('T') <= 25, msg);
  assert.ok(pct('corner') >= 8 && pct('corner') <= 15, msg);
  assert.ok(pct('plain') >= 15 && pct('plain') <= 25, msg);
  assert.ok((culs / passes) * 100 <= 6, msg);
  assert.ok((badWalks / walks) * 100 <= 10, `same type > 3 in a row in too many walks: ${msg}`);
});
