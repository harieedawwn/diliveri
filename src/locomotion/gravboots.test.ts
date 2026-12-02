import test from 'node:test';
import assert from 'node:assert/strict';
import { CargoSimulator } from '../cargo';
import type { ActiveRun, PlayerInputFrame } from '../game/types';
import { createGravBootsLocomotion } from './gravboots';
import { FootLocomotion } from './foot';
import type { LocomotionState } from './types';
import {
  CURVED_SKATE_WALLS,
  EAST_ROOF_Y,
  OVERPASS_Y,
  ROOFTOP_SPAWN,
  SKATE_RAILS,
  evaluateRailPoint,
  sampleElevatedZoneHeight,
} from '../world/skateZoneData';

function makeState(x: number, y: number, z: number, yaw = 0): LocomotionState {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    speed: 0,
    grounded: true,
    running: false,
    turningRate: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    justJumped: false,
    justLanded: false,
    landImpactSpeed: 0,
    wallSlamImpactSpeed: 0,
    stepDistanceAccum: 0,
    steppedThisFrame: false,
    stopSettle: 0,
    isFlying: false,
    wingDeploy: 0,
    wingDeployVel: 0,
    diveBlend: 0,
    flapPulse: 0,
    flareBlend: 0,
    flightPitch: 0,
    flightRoll: 0,
    scarfEnergy: 1,
    inThermal: false,
    thermalStrength: 0,
    skimFactor: 0,
    airHoldTimer: 0,
    flapCooldown: 0,
    ringCooldown: 0,
    justUnfoldedWings: false,
    justFlapped: false,
    justFoldedWings: false,
    justPassedRing: false,
    vehicleLean: 0,
    vehiclePitch: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pedalPhase: 0,
    pedalCadence: 0,
    engineRpm: 0,
    engineGear: 1,
    boxSway: 0,
    braking: false,
    justShiftedGear: false,
    justCrashed: false,
    pedalTicked: false,
    freewheelTicked: false,
  };
}

function makeInput(overrides: Partial<PlayerInputFrame> = {}): PlayerInputFrame {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpHeld: false,
    jumpPressed: false,
    interactPressed: false,
    orbitDeltaX: 0,
    orbitDeltaY: 0,
    ...overrides,
  };
}

test('gravboots: builds speed gradually on a straight line, coasts far, and hard-brakes on hold', () => {
  const grav = createGravBootsLocomotion();
  // Open flat industrial apron (x = 247, z = 55 heading North -Z -> cameraYaw = 0)
  const s = makeState(247, 1.2, 55, Math.PI);
  grav.enter(s);

  const dt = 1 / 60;
  // 0.3s push: should NOT teleport to top speed (gradual build)
  for (let i = 0; i < 18; i++) {
    grav.update(dt, makeInput({ moveY: 1 }), { cameraYaw: 0, state: s });
  }
  const earlySpeed = s.speed;
  assert.ok(earlySpeed > 1.5 && earlySpeed < 10.5, `Expected gradual startup, got ${earlySpeed}`);

  // Hold straight line for 3.2s -> builds strong skating flow speed & grows scarfEnergy!
  for (let i = 0; i < 192; i++) {
    grav.update(dt, makeInput({ moveY: 1 }), { cameraYaw: 0, state: s });
  }
  const flowSpeed = s.speed;
  assert.ok(flowSpeed > 15.0, `Expected high flow speed after straight line, got ${flowSpeed}`);
  assert.ok((s.scarfEnergy ?? 0) > 0.72, `Expected scarfEnergy to grow with momentum, got ${s.scarfEnergy}`);

  // Coast for 1.0s without brake -> keeps most of its speed (ice-skating glide)
  const preCoast = s.speed;
  for (let i = 0; i < 60; i++) {
    grav.update(dt, makeInput(), { cameraYaw: 0, state: s });
  }
  const postCoast = s.speed;
  assert.ok(preCoast - postCoast < 2.2, `Expected long glide coast, lost ${preCoast - postCoast}`);

  // Hold brake (sprint) for 0.8s -> decelerates hard and sets gravBraking
  let sawBrakeFlag = false;
  for (let i = 0; i < 48; i++) {
    grav.update(dt, makeInput({ sprint: true }), { cameraYaw: 0, state: s });
    if (s.gravBraking) sawBrakeFlag = true;
  }
  assert.equal(sawBrakeFlag, true, 'Holding Shift must engage gravBraking');
  assert.ok(postCoast - s.speed > 7.0, `Expected hard brake decel, only lost ${postCoast - s.speed}`);
});

test('gravboots: rhythm stick kick gives crisp skating stride pushes', () => {
  const grav = createGravBootsLocomotion();
  const s = makeState(247, 1.2, 55, Math.PI);
  grav.enter(s);

  const dt = 1 / 60;
  // Build baseline speed
  for (let i = 0; i < 45; i++) {
    grav.update(dt, makeInput({ moveY: 1, moveX: 0.6 }), { cameraYaw: 0, state: s });
  }
  // Flip stick to opposite side at skating cadence (~0.75s elapsed) -> stride kick!
  let kicked = false;
  const speedBefore = s.speed;
  grav.update(dt, makeInput({ moveY: 1, moveX: -0.6 }), { cameraYaw: 0, state: s });
  if (s.gravJustKicked) kicked = true;

  assert.equal(kicked, true, 'Alternating lateral stick rhythm should trigger stride kick');
  assert.ok(s.speed > speedBefore + 0.6, `Expected speed bump on kick (${speedBefore} -> ${s.speed})`);
});

test('gravboots: rail grinding locks smoothly with zero jitter and pops off cleanly on jump', () => {
  const grav = createGravBootsLocomotion();
  const rail = SKATE_RAILS[0]; // Overpass south rail: x = 94..138, z = -59, y = OVERPASS_Y + 0.72
  const s = makeState(100, rail.y0 + 0.25, rail.z0, Math.PI * 0.5);
  s.vx = 14.0;
  s.vz = 0;
  s.vy = -0.5;
  s.grounded = false;
  grav.enter(s);

  const dt = 1 / 60;
  let locked = false;
  let maxLateralDev = 0;
  const pt = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, length: 1 };

  for (let i = 0; i < 60; i++) {
    grav.update(dt, makeInput({ moveY: 1 }), { cameraYaw: -Math.PI * 0.5, state: s });
    if (s.gravOnRail) {
      locked = true;
      const t = (s.x - rail.x0) / (rail.x1 - rail.x0);
      evaluateRailPoint(rail, t, pt);
      maxLateralDev = Math.max(maxLateralDev, Math.abs(s.z - pt.z), Math.abs(s.y - pt.y));
    }
  }

  assert.equal(locked, true, 'Skater approaching rail must lock onto grind rail');
  assert.ok(maxLateralDev < 0.001, `Expected zero rail jitter, got lateral/vertical dev ${maxLateralDev}`);
  assert.ok(s.x > 110, `Expected forward progress along rail, got x=${s.x}`);

  // Jump off rail -> carries full horizontal momentum cleanly
  const speedOnRail = s.speed;
  grav.update(dt, makeInput({ jumpPressed: true, jumpHeld: true }), { cameraYaw: -Math.PI * 0.5, state: s });
  assert.equal(s.justJumped, true);
  assert.equal(s.gravOnRail, false);
  assert.ok(s.vy > 6.5, `Expected clean upward jump off rail, got vy=${s.vy}`);
  assert.ok(Math.hypot(s.vx, s.vz) >= speedOnRail * 0.9, 'Jump off rail must carry momentum');
});

test('gravboots: curved wall riding glides along arc with zero jitter and clean wall-jump exit', () => {
  const grav = createGravBootsLocomotion();
  const wall = CURVED_SKATE_WALLS[0]; // East Rooftop curved corner wall
  const midAngle = (wall.startAngle + wall.endAngle) * 0.5;
  const rideR = wall.radius - 0.48;
  const startX = wall.cx + Math.cos(midAngle) * rideR;
  const startZ = wall.cz + Math.sin(midAngle) * rideR;
  // Tangent moving along -angle (North -> West)
  const tx = Math.sin(midAngle);
  const tz = -Math.cos(midAngle);

  const s = makeState(startX, wall.baseY + 1.2, startZ, Math.atan2(tx, tz));
  s.vx = tx * 13.5;
  s.vz = tz * 13.5;
  s.vy = 1.5;
  s.grounded = false;
  grav.enter(s);

  const dt = 1 / 60;
  let engagedWall = false;
  let maxRadialJitter = 0;

  for (let i = 0; i < 24; i++) {
    grav.update(dt, makeInput({ moveY: 1 }), { cameraYaw: 0, state: s });
    if ((s.gravWallRideSide ?? 0) !== 0) {
      engagedWall = true;
      const actualR = Math.hypot(s.x - wall.cx, s.z - wall.cz);
      maxRadialJitter = Math.max(maxRadialJitter, Math.abs(actualR - rideR));
    }
  }

  assert.equal(engagedWall, true, 'Skater entering curved wall at speed must wall-ride');
  assert.ok(maxRadialJitter < 0.002, `Expected zero radial jitter on curved wall, got ${maxRadialJitter}`);

  // Wall-jump cleanly exits without getting stuck
  grav.update(dt, makeInput({ jumpPressed: true, jumpHeld: true }), { cameraYaw: 0, state: s });
  assert.equal(s.justJumped, true);
  assert.equal(s.gravWallRideSide, 0);
});

test('gravboots: slope-aligned landing preserves speed & spares fragile cargo vs hard flat drop', () => {
  const grav = createGravBootsLocomotion();
  const dt = 1 / 60;

  // Case A: Land moving North (-Z) onto the downward-sloped East Rooftop Landing Ramp (z = -81..-88)
  const sSlope = makeState(144, EAST_ROOF_Y + 1.4, -82.5, Math.PI);
  sSlope.vx = 0;
  sSlope.vz = -14.0;
  sSlope.vy = -9.5;
  sSlope.grounded = false;
  grav.enter(sSlope);

  let slopeLandImpact = -1;
  let slopeLandedFlag = false;
  for (let i = 0; i < 30; i++) {
    grav.update(dt, makeInput(), { cameraYaw: 0, state: sSlope });
    if (sSlope.justLanded) {
      slopeLandImpact = sSlope.landImpactSpeed;
      slopeLandedFlag = Boolean(sSlope.gravSlopeLanded);
      break;
    }
  }

  // Case B: Same fall speed onto flat Overpass deck
  const sFlat = makeState(110, OVERPASS_Y + 1.0, -65, Math.PI);
  sFlat.vx = 0;
  sFlat.vz = -14.0;
  sFlat.vy = -9.5;
  sFlat.grounded = false;
  grav.enter(sFlat);

  let flatLandImpact = -1;
  for (let i = 0; i < 30; i++) {
    grav.update(dt, makeInput(), { cameraYaw: 0, state: sFlat });
    if (sFlat.justLanded) {
      flatLandImpact = sFlat.landImpactSpeed;
      break;
    }
  }

  assert.equal(slopeLandedFlag, true, 'Landing down a matching slope must flag gravSlopeLanded');
  assert.ok(
    slopeLandImpact < flatLandImpact * 0.5,
    `Slope landing impact (${slopeLandImpact}) must be far gentler than flat drop (${flatLandImpact})`,
  );
  assert.ok(sSlope.speed > 14.5, `Slope landing should convert fall into glide speed, got ${sSlope.speed}`);
});

test('gravboots: cargo interplay — keep_moving loves gliding; mode switching to foot is seamless', () => {
  const grav = createGravBootsLocomotion();
  const foot = new FootLocomotion();
  const cargoSim = new CargoSimulator();

  const run: ActiveRun = {
    parcels: [
      {
        order: {
          id: 'km_test',
          templateId: 'grav_sky_thermos',
          itemName: 'Phích canh nóng tầng cao',
          customerNote: 'Giữ đà.',
          destinationId: 'overpass_kiosk',
          destinationName: 'Trạm gác cầu vượt Bắc',
          destinationAddress: 'Cầu vượt Bắc',
          basePay: 245000,
          intactBonus: 68000,
          weightKg: 2.4,
          tags: ['keep_moving'],
          minStage: 2,
          handleAction: 'vent',
        },
        slotIndex: 0,
        integrity: 100,
        delivered: false,
        deliveredIntegrity: 100,
      },
    ],
    slots: [{ kind: 'order', orderId: 'km_test' }, null, null, null],
    equippedGear: [],
    foamCharges: 0,
    startedAt: 0,
  };
  cargoSim.syncRun(run);

  const s = makeState(ROOFTOP_SPAWN.x, ROOFTOP_SPAWN.y, ROOFTOP_SPAWN.z, ROOFTOP_SPAWN.yaw);
  grav.enter(s);

  const dt = 1 / 60;
  for (let i = 0; i < 120; i++) {
    const eff = cargoSim.update(dt, s.speed, s.vx, s.vy, s.vz, s.yaw, s.turningRate, s.grounded, s.justJumped);
    grav.update(dt, makeInput({ moveY: 1 }), { cameraYaw: -Math.PI * 0.5, state: s, cargoEffect: eff });
    assert.equal(eff.integrityLoss, 0, 'keep_moving parcel must take zero damage while skating');
  }

  // Seamless switch back to foot mode clears transient gravboots flags & keeps valid elevated coordinates
  const prevX = s.x;
  const prevZ = s.z;
  grav.exit(s);
  foot.enter(s);
  assert.equal(s.gravActive, false);
  assert.equal(s.gravOnRail, false);
  assert.equal(s.gravHoverY, 0);
  assert.equal(s.x, prevX);
  assert.equal(s.z, prevZ);
  assert.equal(sampleElevatedZoneHeight(ROOFTOP_SPAWN.x, ROOFTOP_SPAWN.z, OVERPASS_Y + 1, 2), OVERPASS_Y);
});
