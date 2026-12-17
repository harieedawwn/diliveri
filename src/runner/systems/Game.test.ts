import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CONTINUE, ORDERS, PICKUPS } from '../config/tuning';
import { RunSim } from '../state/RunSim';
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

test('shop: upgrade prices 250/600/1200, second courier 500, cash and save follow', () => {
  const { game, store } = make();
  game.save.cash = 3000;
  assert.ok(game.buyUpgrade('shield'));
  assert.equal(game.save.cash, 3000 - PICKUPS.upgradePrices[0]);
  assert.ok(game.buyUpgrade('shield') && game.buyUpgrade('shield'));
  assert.equal(game.buyUpgrade('shield'), false); // max tier
  assert.equal(game.sim.power.duration('shield'), PICKUPS.shield.seconds[3]);
  assert.ok(game.buyCourier('male'));
  assert.equal(game.save.couriers.selected, 'male');
  assert.equal(game.buyCourier('male'), false);
  assert.match(store.getItem('diliveri.runner.v1')!, /"male"/);
  const again = new Game(new RunSim(1), store);
  assert.equal(again.save.upgrades.shield, 3);
});
