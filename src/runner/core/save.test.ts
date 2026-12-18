import test from 'node:test';
import assert from 'node:assert/strict';
import { freshSave, loadSave, migrate, parseSave, serializeSave, writeSave } from './save';

test('round trip', () => {
  const s = freshSave(123);
  s.cash = 640; s.upgrades.flash = 2; s.lastNode = { i: 3, j: -4 }; s.lastHeading = 'W';
  s.couriers = { owned: ['female', 'male'], selected: 'male' };
  s.best = { chain: 4, runCash: 900, delivered: 7 };
  assert.deepEqual(parseSave(serializeSave(s)), s);
});
test('garbage -> fresh save, never throws', () => {
  for (const raw of [null, '', 'not json', '[]', '"x"', '123', '{"v":99}', '{"v":"a"}', '{"v":1,"cash":"lots","upgrades":5,"couriers":[],"pending":{"order":1}}']) {
    const s = parseSave(raw, () => 5);
    assert.equal(s.v, 3);
    assert.equal(s.cash >= 0, true);
    assert.ok(s.couriers.owned.includes('female'));
    assert.equal('pending' in s, false);
  }
  assert.equal(parseSave('nope', () => 77).seed, 77);
});
test('values are clamped', () => {
  const s = parseSave(JSON.stringify({ ...freshSave(9), cash: -50, upgrades: { shield: 9, flash: -1, slowmo: 2.7 }, lastHeading: 'Q', couriers: { owned: ['male'], selected: 'male' } }));
  assert.equal(s.cash, 0);
  assert.deepEqual(s.upgrades, { shield: 3, flash: 0, slowmo: 2 });
  assert.equal(s.lastHeading, 'N');
  assert.deepEqual(s.couriers, { owned: ['female', 'male'], selected: 'male' });
});
test('v1 save migrates to v2: both couriers free, minimap defaults top-left, progress kept', () => {
  const v1 = { v: 1, seed: 7, cash: 321, upgrades: { shield: 1, flash: 0, slowmo: 0 }, couriers: { owned: ['female'], selected: 'female' },
    lastNode: { i: 2, j: 3 }, lastHeading: 'E', best: { chain: 2, runCash: 50, delivered: 4 } };
  const s = parseSave(JSON.stringify(v1));
  assert.equal(s.v, 3); assert.equal(s.cash, 321); assert.deepEqual(s.lastNode, { i: 2, j: 3 }); assert.equal(s.best.delivered, 4);
  assert.deepEqual(s.couriers, { owned: ['female', 'male'], selected: 'female' });
  assert.deepEqual(s.settings, { minimap: 'tl' });
});
test('minimap setting round-trips and bad values fall back to top-left', () => {
  const s = freshSave(1); s.settings.minimap = 'bl';
  assert.equal(parseSave(serializeSave(s)).settings.minimap, 'bl');
  assert.equal(parseSave(JSON.stringify({ ...s, settings: { minimap: 'zz' } })).settings.minimap, 'tl');
  assert.equal(parseSave(JSON.stringify({ ...s, settings: 5 })).settings.minimap, 'tl');
});
test('migration stub chains from old versions; gaps and future versions fail', () => {
  const m = { 1: (o: Record<string, unknown>) => ({ ...o, cash: 5 }), 2: (o: Record<string, unknown>) => ({ ...o, extra: 1 }) };
  const out = migrate({ v: 1 }, m, 3)!;
  assert.deepEqual(out, { v: 3, cash: 5, extra: 1 });
  assert.equal(migrate({ v: 1 }, {}, 2), null);
  assert.equal(migrate({ v: 4 }, m, 3), null);
});
test('storage wrapper', () => {
  const mem = new Map<string, string>();
  const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const s = freshSave(1); s.cash = 10;
  assert.ok(writeSave(s, st));
  assert.equal(loadSave(st).cash, 10);
  assert.equal(loadSave({ getItem: () => { throw new Error('x'); }, setItem: () => {} }).cash, 0);
});

test('blocked storage (getter throws) loads a fresh save and writes nothing, never throws', () => {
  const g = globalThis as { localStorage?: unknown };
  const had = Object.getOwnPropertyDescriptor(g, 'localStorage');
  Object.defineProperty(g, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try {
    assert.equal(loadSave().v, 3);
    assert.equal(writeSave(freshSave(1)), false);
  } finally { if (had) Object.defineProperty(g, 'localStorage', had); else delete g.localStorage; }
});
test('migration v2 -> v3 drops the pending order and keeps the rest', () => {
  const old = { ...freshSave(5), v: 2, cash: 321, pending: { order: { kind: 'hard', edge: { i: 0, j: 0, v: 0 } }, tip: 40, continuesUsed: 1, respawnNode: { i: 1, j: 1 }, respawnHeading: 'N' } };
  const s = parseSave(JSON.stringify(old));
  assert.equal(s.v, 3); assert.equal(s.cash, 321);
  assert.equal('pending' in s, false);
});
