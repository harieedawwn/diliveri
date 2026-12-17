// Portrait chase camera: behind/above the courier with look-ahead, eased yaw on turns and U-turns,
// partial lane follow and a short shake on graze. No allocations per frame.
import * as THREE from 'three';
import { CAMERA, TURN } from '../config/tuning';
import { dampScalar, wrapAnglePi } from '../core/math';
import type { RunSim } from '../state/RunSim';

const YAW_LAMBDA = 3 / TURN.cameraYawSeconds; // ~95 % of a 90° swing in cameraYawSeconds

export class CameraRig {
  private yaw = 0;
  private lat = 0;
  private ready = false;
  private look = new THREE.Vector3();
  private lastAspect = 0;

  update(cam: THREE.PerspectiveCamera, sim: RunSim, dt: number): void {
    if (cam.aspect !== this.lastAspect) { // vertical fov from the target horizontal fov, so tall phones are not a tunnel
      this.lastAspect = cam.aspect;
      const v = 2 * Math.atan(Math.tan((CAMERA.hFov * Math.PI) / 360) / cam.aspect) * 180 / Math.PI;
      cam.fov = Math.min(CAMERA.fovMax, Math.max(CAMERA.fovMin, v));
      cam.updateProjectionMatrix();
    }
    if (!this.ready) { this.yaw = sim.travelYaw; this.lat = sim.lat; this.ready = true; }
    this.yaw += wrapAnglePi(sim.travelYaw - this.yaw) * (1 - Math.exp(-YAW_LAMBDA * dt));
    this.lat = dampScalar(this.lat, sim.lat * CAMERA.lateralFollow, CAMERA.lateralLambda, dt);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rx = -fz, rz = fx; // camera right (screen right)
    // Courier projected onto the street axis (travel right = (-cos, sin) of travelYaw), plus damped lane follow.
    const c = Math.cos(sim.travelYaw), s = Math.sin(sim.travelYaw);
    const baseX = sim.x + c * sim.lat + rx * this.lat, baseZ = sim.z - s * sim.lat + rz * this.lat;
    let shake = 0;
    if (sim.shakeT > 0) shake = Math.sin(sim.time * 70) * CAMERA.shakeAmp * (sim.shakeT / CAMERA.shakeSeconds);
    cam.position.set(baseX - fx * CAMERA.back + rx * shake, CAMERA.height + sim.y * 0.35, baseZ - fz * CAMERA.back + rz * shake);
    this.look.set(baseX + fx * CAMERA.lookAhead, CAMERA.lookHeight + sim.y * 0.5, baseZ + fz * CAMERA.lookAhead);
    cam.lookAt(this.look);
  }
  reset(): void { this.ready = false; }
}
