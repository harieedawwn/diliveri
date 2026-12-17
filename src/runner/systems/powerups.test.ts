import assert from 'node:assert/strict';
import { test } from 'node:test';
import { P } from '../state/segment';
import { PICKUPS } from '../config/tuning';
import { RunSim } from '../state/RunSim';
import { Powerups } from './powerups';

test('pickup durations follow upgrade tiers; same kind is not active twice', () => {
  const p = new Powerups();
  assert.equal(p.duration('flash'), 4);
  p.upgrades.flash = 2; p.upgrades.slowmo = 3;
  assert.equal(p.duration('flash'), 6);
  assert.equal(p.duration('slowmo'), 10);
  p.start('shield');
  assert.deepEqual(p.active(), ['shield']);
  assert.equal(p.useShield(), true);
  assert.equal(p.useShield(), false);
  p.start('slowmo');
  assert.equal(p.timeScale, PICKUPS.slowmo.timeScale);
});

test('Flash: the courier drifts to the route lane before the junction, then 1 s grace', () => {
  const sim = new RunSim(123);
  sim.obstacles = false;
  sim.teleport({ i: 0, j: 1 }, 'N', P - 60, 1);
  sim.seg.guide = { move: 'left', lane: 0, plain: false };
  sim.power.start('flash');
  let laneAtCommit = -1;
  for (let k = 0; k < 400 && sim.turn === 'pending'; k++) { sim.step(1 / 60); if (sim.turn !== 'pending') laneAtCommit = sim.laneA; }
  assert.equal(laneAtCommit, 0);
  assert.ok(sim.speed > 12 * 1.5); // 1.6x speed
  sim.power.flashT = 0.01;
  sim.step(0.05);
  assert.ok(sim.invulnT > 0.9);
});

test('Shield absorbs one obstacle crash and knocks the obstacle away', () => {
  const sim = new RunSim(123);
  sim.teleport({ i: 0, j: 1 }, 'N', 20, 1);
  sim.seg.rows.length = 0;
  sim.seg.rows.push({ z: 14, kind: 'cart', lanes: [1], len: 1.5, moving: false });
  sim.power.start('shield');
  let crashed = false; sim.onCrash = () => { crashed = true; };
  let shield = false; sim.onShield = () => { shield = true; };
  for (let k = 0; k < 60; k++) sim.step(1 / 60);
  assert.equal(crashed, false);
  assert.equal(shield, true);
  assert.equal(sim.power.shieldT, 0);
  assert.ok(sim.seg.rows[0].lanes.length === 0);
});
