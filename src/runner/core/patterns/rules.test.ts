// P23: the placement rules table (rules.ts) vs 2,000 composed segments + every authored pattern. Tests read the table, not copies of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRID, SPEED } from '../../config/tuning';
import { hash32, mulberry32 } from '../hash';
import { OBSTACLES, Row } from '../obstacles';
import { spawnSegment, SpawnParams, turnWindow } from '../spawner';
import { Lane } from '../turns';
import { eligible } from './compose';
import { PATTERNS } from './patterns';
import { FORBID_NEAR, FORBID_NEXT, KIND_RULES, kindAllowed, MOTO_CLEAR, THEMES, THEME_KINDS, Theme, themeOf, violations } from './rules';

function params(k: number): SpawnParams {
  const r = mulberry32(hash32(k, 9191));
  return {
    seed: 700 + (k % 13), edge: { i: Math.floor(r() * 60) - 30, j: Math.floor(r() * 60) - 30, v: r() < 0.5 ? 0 : 1 },
    direction: r() < 0.5 ? 1 : -1, visitCount: Math.floor(r() * 3), speed: 12 + r() * 8,
    routeLane: r() < 0.8 ? (Math.floor(r() * 3) as Lane) : null, orderIndex: k % 7,
    dropS: r() < 0.25 ? 25 + Math.floor(r() * 30) : undefined, dropLane: r() < 0.9 ? (Math.floor(r() * 3) as Lane) : undefined,
    startZ: r() < 0.15 ? 20 + r() * 20 : undefined, deadEnd: r() < 0.06,
  };
}
const N = 2000;
const segs = Array.from({ length: N }, (_, k) => { const p = params(k); return { p, ...spawnSegment(p) }; });

test(`${N} composed segments obey every rule in the table`, () => {
  for (const { p, rows, theme } of segs) {
    const bad = violations(rows, theme, p.orderIndex);
    assert.deepEqual(bad, [], `seg ${p.seed}/${p.edge.i},${p.edge.j} ${theme} order ${p.orderIndex}`);
  }
});

test('min gap per kind: no two rows of a kind closer than the table says (themes may relax it)', () => {
  let checked = 0;
  for (const { rows, theme } of segs) {
    for (const kind of Object.keys(KIND_RULES) as Array<keyof typeof KIND_RULES>) {
      if (kind === 'moto') continue;
      const need = KIND_RULES[kind].gapIn?.[theme] ?? KIND_RULES[kind].minGap, same = rows.filter((r) => r.kind === kind);
      for (let k = 1; k < same.length; k++) { checked++; assert.ok(same[k].z - (same[k - 1].z + same[k - 1].len) >= need - 1e-9, `${kind} gap in ${theme}`); }
    }
  }
  assert.ok(checked > 150, `gaps checked ${checked}`);
});

test('max lanes per row: barrier/gate 1 (2 only in construction), cart 2 only in a market jam with the middle open, trucks in edge lanes', () => {
  const seen = { wideBarrier: 0, wideGate: 0, jam: 0, truck: 0 };
  for (const { rows, theme } of segs) for (const r of rows) {
    if (r.kind === 'barrier' || r.kind === 'gate') { assert.ok(r.lanes.length === 1 || theme === 'construction', `${r.kind} x${r.lanes.length} in ${theme}`); if (r.lanes.length === 2) seen[r.kind === 'barrier' ? 'wideBarrier' : 'wideGate']++; }
    if (r.kind === 'cart' && r.lanes.length === 2) { assert.equal(theme, 'market'); assert.deepEqual([...r.lanes].sort(), [0, 2]); seen.jam++; }
    if (r.kind === 'truck') { assert.equal(r.lanes.length, 1); assert.notEqual(r.lanes[0], 1, 'truck in an edge lane'); seen.truck++; }
  }
  assert.ok(seen.wideBarrier + seen.wideGate > 20 && seen.jam > 20 && seen.truck > 100, JSON.stringify(seen));
});

test('forbidden neighbours: no gate straight after a gate, no truck near a cart, a moto stays alone with 25 m clear', () => {
  assert.ok(FORBID_NEXT.some(([a, b]) => a === 'gate' && b === 'gate') && FORBID_NEAR.some(([a, b]) => a === 'truck' && b === 'cart') && MOTO_CLEAR === 25);
  let motos = 0;
  for (const { rows } of segs) {
    rows.forEach((r, k) => {
      const prev = rows[k - 1];
      if (prev) for (const [a, b] of FORBID_NEXT) assert.ok(!(prev.kind === a && r.kind === b), `${a} then ${b}`);
      if (r.kind === 'moto') { motos++; for (const q of [rows[k - 1], rows[k + 1]]) if (q) assert.ok(Math.abs(q.z - r.z) - (q.z < r.z ? q.len : r.len) >= MOTO_CLEAR - 1e-9, 'moto clearance'); }
    });
  }
  assert.ok(motos > 30, `motos ${motos}`);
});

test('theme gating: kinds per theme and per order; set pieces only on their themes', () => {
  const seen = new Map<Theme, number>();
  for (const { p, rows, theme } of segs) {
    seen.set(theme, (seen.get(theme) ?? 0) + 1);
    for (const r of rows) assert.ok(kindAllowed(r.kind, theme, p.orderIndex), `${r.kind} in ${theme} at order ${p.orderIndex}`);
    if (theme === 'market') assert.ok(rows.every((r) => THEME_KINDS.market.includes(r.kind)));
    if (p.orderIndex + 1 < SPEED.motoFromOrder) assert.ok(rows.every((r) => r.kind !== 'moto'));
  }
  for (const t of THEMES) assert.ok((seen.get(t) ?? 0) > N * 0.08, `theme ${t} on ${seen.get(t)} segments`);
  for (const pat of PATTERNS.filter((x) => x.themes)) for (const t of THEMES) if (!pat.themes!.includes(t)) assert.equal(eligible(pat, pat.speed[0], 6, t), false, `${pat.id} must not run on ${t}`);
});

test('every authored pattern is usable on at least one theme at its own speeds', () => {
  for (const pat of PATTERNS) {
    const ok = THEMES.some((t) => [3, 4, 5, 6].some((o) => [pat.speed[0], pat.speed[1]].every((s) => eligible(pat, s, o, t))));
    assert.ok(ok, `${pat.id} is never eligible`);
  }
});

test('market jam, parked trucks, construction clusters and traffic motos all show up; set pieces are weighted up on their theme', () => {
  const count = (theme: Theme, pred: (r: Row) => boolean) => segs.filter((s) => s.theme === theme && s.rows.some(pred)).length;
  assert.ok(count('market', (r) => r.kind === 'cart') > 40);
  assert.ok(count('parked', (r) => r.kind === 'truck') > 40);
  assert.ok(count('construction', (r) => r.kind === 'gate') > 20);
  assert.ok(count('traffic', (r) => r.kind === 'moto') > 10);
  const share = (theme: Theme, kind: Row['kind']) => { const s = segs.filter((x) => x.theme === theme && x.p.orderIndex >= 2); return s.filter((x) => x.rows.some((r) => r.kind === kind)).length / s.length; };
  assert.ok(share('parked', 'truck') > share('plain', 'truck'), 'trucks likelier on parked streets');
  assert.ok(share('market', 'cart') > share('plain', 'cart'), 'carts likelier on market streets');
});

test('theme is a pure function of seed + street, and market follows the art hash', () => {
  const e = { i: 3, j: -4, v: 1 as const };
  assert.equal(themeOf(5, e), themeOf(5, e));
  let market = 0;
  for (let i = 0; i < 400; i++) if (themeOf(11, { i, j: 0, v: 0 }) === 'market') market++;
  assert.ok(market > 60 && market < 140, `market share ${market}/400`); // ~1 in 4 like the lantern strings
  assert.ok(OBSTACLES.truck.len > 0 && GRID.segmentLength - turnWindow(12) > 0);
});
