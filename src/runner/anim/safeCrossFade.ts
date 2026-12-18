// The only way clips change (spec v2 Animation; research round 2): enable, full weight, effective time scale and
// (optionally) reset time on the target BEFORE crossFadeTo, so a faded-out or finished action never pops back.
import type * as THREE from 'three';

export function safeCrossFade(from: THREE.AnimationAction | null, to: THREE.AnimationAction, seconds: number, o: { reset?: boolean; timeScale?: number; time?: number } = {}): void {
  if (from === to) { if (o.timeScale !== undefined) to.setEffectiveTimeScale(o.timeScale); return; }
  to.enabled = true;
  to.paused = false;
  to.setEffectiveTimeScale(o.timeScale ?? 1);
  to.setEffectiveWeight(1);
  if (o.reset) to.time = 0;
  if (o.time !== undefined) to.time = o.time;
  to.play();
  if (from) from.crossFadeTo(to, seconds, false);
  else to.fadeIn(seconds);
}
