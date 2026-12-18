// Portrait close chase camera (v3; logic from P16): low and close behind the courier, yaw trails the travel direction
// on a critically damped spring with a little roll into turns, damped lane follow, no bounce on jumps (small dip on
// slide), FOV kick with speed and Flash, short shake on graze. No allocations per frame.
import * as THREE from 'three';
import { CAMERA, SPEED } from '../config/tuning';
import { dampScalar, wrapAnglePi } from '../core/math';
import type { RunSim } from '../state/RunSim';

const DEG = Math.PI / 180;

export class CameraRig {
  private yaw = 0;
  private yawVel = 0;
  private lat = 0;
  private dip = 0;
  private kick = 0;
  private baseFov: number = CAMERA.fov;
  private ready = false;
  private look = new THREE.Vector3();
  private lastAspect = 0;

  update(cam: THREE.PerspectiveCamera, sim: RunSim, dt: number): void {
    if (cam.aspect !== this.lastAspect) { // vertical fov from the minimum horizontal fov, floored and capped
      this.lastAspect = cam.aspect;
      const v = (2 * Math.atan(Math.tan((CAMERA.hFov * DEG) / 2) / cam.aspect)) / DEG;
      this.baseFov = Math.min(CAMERA.fovMax, Math.max(CAMERA.fovMin, v));
    }
    if (!this.ready) { this.yaw = sim.travelYaw; this.yawVel = 0; this.lat = sim.lat; this.ready = true; }
    // critically damped spring on yaw (U-turn = a 180° error, same spring)
    const w = CAMERA.yawOmega, err = wrapAnglePi(sim.travelYaw - this.yaw);
    this.yawVel += (w * w * err - 2 * w * this.yawVel) * dt;
    this.yaw += this.yawVel * dt;
    this.lat = dampScalar(this.lat, sim.lat * CAMERA.lateralFollow, CAMERA.lateralLambda, dt);
    this.dip = dampScalar(this.dip, sim.sliding ? CAMERA.slideDip : 0, CAMERA.dipLambda, dt);
    const k = Math.min(1, Math.max(0, (sim.speed - SPEED.start) / (SPEED.cap - SPEED.start)));
    this.kick = dampScalar(this.kick, k * CAMERA.fovSpeedKick + (sim.power.flashT > 0 ? CAMERA.fovFlashKick : 0), CAMERA.fovLambda, dt);
    const fov = Math.min(CAMERA.fovMax, this.baseFov + this.kick);
    const back = CAMERA.back + (this.baseFov + this.kick - fov) * CAMERA.kickPullback; // capped kick -> pull back
    if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }

    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rx = -fz, rz = fx; // camera right (screen right)
    // Courier projected onto its street axis (travel right = (-cos, sin) of travelYaw), plus the damped lane follow.
    const c = Math.cos(sim.travelYaw), s = Math.sin(sim.travelYaw);
    const baseX = sim.x + c * sim.lat + rx * this.lat, baseZ = sim.z - s * sim.lat + rz * this.lat;
    let shake = 0;
    if (sim.shakeT > 0) shake = Math.sin(sim.time * 70) * CAMERA.shakeAmp * (sim.shakeT / CAMERA.shakeSeconds);
    cam.position.set(baseX - fx * back + rx * shake, CAMERA.height - this.dip, baseZ - fz * back + rz * shake);
    this.look.set(baseX + fx * CAMERA.lookAhead, CAMERA.lookHeight - this.dip, baseZ + fz * CAMERA.lookAhead);
    cam.lookAt(this.look);
    const roll = Math.max(-CAMERA.rollMax, Math.min(CAMERA.rollMax, this.yawVel * CAMERA.rollPerYawRate));
    if (roll !== 0) cam.rotateZ(roll);
  }
  reset(): void { this.ready = false; }
}
