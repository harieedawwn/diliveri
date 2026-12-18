import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTINUE, ORDERS, PICKUPS } from '../config/tuning';
import { RunSim } from '../state/RunSim';
import { edgeKey } from '../core/grid';
import { dropLaneOf, dropZ } from '../core/spawner';
import { HALF_W } from '../state/segment';
import { checkDrop } from './events';
import { Game } from './Game';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const make = () => { const store = mem(); const sim = new RunSim(123); return { sim, store, game: new Game(sim, store) }; };

test('main screen deals two tickets from the last node', () => {
  const { game } = make();
  assert.ok(game.tickets.standard && game.tickets.hard);
  assert.equal(game.screen, 'main');
  assert.equal(game.sim.idle, true);
});

test('delivery banks (base + tip + intact) x chain and chains on', () => {
  const { game } = make();
  game.startRun('standard');
  assert.equal(game.sim.idle, false);
  game.delivered();
  assert.equal(game.save.cash, ORDERS.standard.base + ORDERS.standard.tip + ORDERS.intactBonus); // 220 at x1.0
  assert.equal(game.run!.chain, 1);
  assert.equal(game.run!.order.kind, 'standard'); // next order starts at once
  game.delivered();
  assert.equal(game.save.cash, 220 + Math.floor(220 * 1.25 + 0.5)); // 275 at x1.25
});

test('drop zone: wrong lane or outside the zone = no delivery, right lane inside = delivery', () => {
  const { game } = make();
  game.startRun('standard');
  const sim = game.sim, o = sim.order!;
  const dir: 1 | -1 = 1, lane = dropLaneOf(o.side, dir), z = dropZ(o.dropS, dir);
  const fake = (d: number, laneNow: number) => ({ order: o, dropDone: false, idle: false, seg: { key: edgeKey(o.edge), dir }, d: d + HALF_W, laneNow, onDeliver: () => { fake.hits++; } });
  fake.hits = 0;
  let s = fake(z, 2 - lane) as unknown as RunSim; checkDrop(s);
  assert.equal(fake.hits, 0, 'wrong lane');
  s = fake(z + ORDERS.dropZoneLength, lane) as unknown as RunSim; checkDrop(s);
  assert.equal(fake.hits, 0, 'past the zone');
  s = fake(z - ORDERS.dropZoneLength, lane) as unknown as RunSim; checkDrop(s);
  assert.equal(fake.hits, 0, 'before the zone');
  s = fake(z + 4, lane) as unknown as RunSim; checkDrop(s);
  assert.equal(fake.hits, 1, 'right lane inside the zone');
  assert.equal(dropLaneOf('L', 1), 0); assert.equal(dropLaneOf('R', 1), 2);
  assert.equal(dropLaneOf('L', -1), 2); assert.equal(dropLaneOf('R', -1), 0);
});

test('tip drains 3/s and Slowmo freezes it', () => {
  const { game } = make();
  game.startRun('standard');
  game.tick(10);
  assert.equal(game.run!.tip, ORDERS.standard.tip - 30);
  game.sim.power.slowT = 5;
  game.tick(10);
  assert.equal(game.run!.tip, ORDERS.standard.tip - 30);
});

test('continue rule: respawn at last junction, tip x 0.5, intact lost, chain reset, 3rd crash cancels', () => {
  const { game, sim } = make();
  game.startRun('hard');
  game.delivered(); // chain 1, next order is standard
  game.tick(5);
  const tip = game.run!.tip;
  const node = { ...sim.seg.from }, heading = sim.seg.heading;
  game.forceCrash();
  assert.equal(game.screen, 'crash');
  assert.deepEqual(game.save.pending!.respawnNode, node);
  assert.equal(game.save.pending!.respawnHeading, heading);
  assert.equal(game.save.pending!.tip, tip);
  assert.equal(game.pendingView()!.continuesLeft, CONTINUE.maxPerOrder);

  assert.ok(game.startPending());
  assert.equal(game.run!.tip, tip * CONTINUE.tipMult);
  assert.equal(game.run!.intact, false);
  assert.equal(game.run!.chain, 0);
  assert.equal(game.run!.continuesUsed, 1);
  assert.equal(sim.charges, CONTINUE.uTurnCharges);
  assert.deepEqual(sim.seg.from, node);
  assert.equal(sim.seg.heading, heading);
  assert.equal(game.screen, 'run');

  game.forceCrash(); assert.ok(game.save.pending); assert.equal(game.cancelled, false);
  assert.ok(game.startPending());
  assert.equal(game.run!.continuesUsed, 2);
  game.forceCrash(); // 3rd crash
  assert.equal(game.cancelled, true);
  assert.equal(game.save.pending, undefined);
  assert.equal(game.startPending(), false);
});

test('a continued order pays base plus the halved tip and no intact bonus', () => {
  const { game } = make();
  game.startRun('standard');
  game.forceCrash();
  const before = game.save.cash;
  game.startPending();
  game.delivered();
  assert.equal(game.save.cash - before, ORDERS.standard.base + ORDERS.standard.tip * CONTINUE.tipMult);
});

test('Dễ vỡ graze costs 40 tip and the intact bonus; plain graze costs 15', () => {
  const { game } = make();
  game.startRun('standard');
  game.sim.onGraze!();
  assert.equal(game.run!.tip, ORDERS.standard.tip - 15);
  assert.equal(game.run!.intact, true);
  game.run!.order = { ...game.run!.order, trait: 'fragile' };
  game.sim.onGraze!();
  assert.equal(game.run!.tip, ORDERS.standard.tip - 15 - 40);
  assert.equal(game.run!.intact, false);
});

test('shop: upgrade prices 250/600/1200, cash and save follow', () => {
  const { game, store } = make();
  game.save.cash = 3000;
  assert.ok(game.buyUpgrade('shield'));
  assert.equal(game.save.cash, 3000 - PICKUPS.upgradePrices[0]);
  assert.ok(game.buyUpgrade('shield') && game.buyUpgrade('shield'));
  assert.equal(game.buyUpgrade('shield'), false); // max tier
  assert.equal(game.sim.power.duration('shield'), PICKUPS.shield.seconds[3]);
  game.selectCourier('male'); // both couriers are free (v2)
  assert.equal(game.save.couriers.selected, 'male');
  game.setMinimapPos('bl');
  assert.match(store.getItem('diliveri.runner.v1')!, /"male"/);
  const again = new Game(new RunSim(1), store);
  assert.equal(again.save.upgrades.shield, 3);
  assert.equal(again.save.settings.minimap, 'bl');
  assert.equal(again.save.couriers.selected, 'male');
});

test('end of run publishes the wallet before the run and what it earned; last run kept for the receipt; tabs only off-run', () => {
  const store = mem(), sim = new RunSim(123), seen: Array<{ before: number; earned: number }> = [];
  const game = new Game(sim, store, () => {}, (p) => { if (p.endRun) seen.push(p.endRun); });
  game.save.cash = 1000;
  game.startRun('standard');
  game.openTab('shop'); assert.equal(game.screen, 'run'); // no tab switch mid-run
  game.delivered();
  const earned = game.run!.runCash;
  game.forceCrash();
  assert.equal(game.screen, 'crash');
  assert.deepEqual(seen.at(-1) && { before: seen.at(-1)!.before, earned: seen.at(-1)!.earned }, { before: 1000, earned });
  assert.equal(game.save.cash, 1000 + earned);
  assert.deepEqual(game.lastRun, { delivered: 1, orderCash: earned, coinCash: 0, bestMult: 1, earned });
  game.toMain(); game.openTab('picker'); assert.equal(game.screen, 'picker');
});
