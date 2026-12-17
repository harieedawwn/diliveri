import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { resetTuning, TUNING } from '../runner/config/charTuning';
import {
  computeEffectiveStride,
  computeGaitCycleRate,
  computeGaitWeights,
} from './animController';
import { CLIPS_META, COURIER_MODELS, getCourierModelUrl } from './models';

test('CLIPS_META matches public/assets/characters/clips.json strides and durations', () => {
  const jsonPath = path.resolve(process.cwd(), 'public/assets/characters/clips.json');
  const disk = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  for (const [name, meta] of Object.entries(CLIPS_META)) {
    const diskClip = disk.clips[name];
    assert.ok(diskClip, `Missing clip "${name}" in clips.json`);
    assert.equal(meta.frames, diskClip.frames, `${name} frames mismatch`);
    assert.equal(meta.duration, diskClip.duration, `${name} duration mismatch`);
    if ('stride_m' in meta) {
      assert.equal(meta.stride_m, diskClip.stride_m, `${name} stride_m mismatch`);
    }
  }
});

test('COURIER_MODELS registry resolves both variants with relative BASE_URL paths', () => {
  assert.ok(COURIER_MODELS.female.file.endsWith('.glb'));
  assert.ok(COURIER_MODELS.male.file.endsWith('.glb'));
  const urlF = getCourierModelUrl('female');
  const urlM = getCourierModelUrl('male');
  assert.ok(urlF.endsWith('assets/characters/courier_female.glb'));
  assert.ok(urlM.endsWith('assets/characters/courier_male.glb'));
});

test('computeGaitWeights blends smoothly idle -> walk -> jog -> run and always sums to 1', () => {
  resetTuning();
  const speeds = [0, 0.05, 0.8, TUNING.walkSpeed, 2.4, TUNING.jogSpeed, 4.1, TUNING.runSpeed, 7.0];
  for (const s of speeds) {
    const w = computeGaitWeights(s);
    const sum = w.idle + w.walk + w.jog + w.run;
    assert.ok(Math.abs(sum - 1) < 1e-6, `Weights at ${s} m/s must sum to 1, got ${sum}`);
    assert.ok(w.idle >= 0 && w.walk >= 0 && w.jog >= 0 && w.run >= 0);
  }

  assert.equal(computeGaitWeights(0).idle, 1);
  assert.equal(computeGaitWeights(TUNING.walkSpeed).walk, 1);
  assert.equal(computeGaitWeights(TUNING.jogSpeed).jog, 1);
  assert.equal(computeGaitWeights(TUNING.runSpeed).run, 1);
});

test('computeGaitCycleRate locks feet to groundSpeed / effectiveStride with zero slide', () => {
  resetTuning();
  const wWalk = computeGaitWeights(TUNING.walkSpeed);
  assert.ok(Math.abs(computeEffectiveStride(wWalk) - CLIPS_META.walk.stride_m) < 1e-6);
  const rateWalk = computeGaitCycleRate(TUNING.walkSpeed, wWalk);
  assert.ok(
    Math.abs(rateWalk * CLIPS_META.walk.stride_m - TUNING.walkSpeed) < 1e-4,
    'Walk cycle rate * stride must equal ground speed',
  );

  const wRun = computeGaitWeights(TUNING.runSpeed);
  const rateRun = computeGaitCycleRate(TUNING.runSpeed, wRun);
  assert.ok(
    Math.abs(rateRun * CLIPS_META.run.stride_m - TUNING.runSpeed) < 1e-4,
    'Run cycle rate * stride must equal ground speed',
  );
});
