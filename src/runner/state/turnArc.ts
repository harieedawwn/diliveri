// Quarter-circle turn arc (spec v2 §3): all three lanes share one centre, so the lane is kept (left stays left)
// and a lane change during the arc just changes the radius. Courier yaw leads the path; no snap at either end.
import { SPEED, TURN } from '../config/tuning';

export class TurnArc {
  theta = 0; // 0 .. PI/2
  side: 1 | -1 = 1; // +1 right, -1 left
  dur: number = TURN.arcSeconds;
  private cx = 0; private cz = 0; private fx = 0; private fz = 0; private tx = 0; private tz = 0;
  // outputs
  x = 0; z = 0; travelYaw = 0; bodyYaw = 0;

  /** node = junction centre; f = travel dir, r = right of travel. */
  start(nodeX: number, nodeZ: number, f: { x: number; z: number }, r: { x: number; z: number }, side: 1 | -1, speed: number): void {
    this.side = side; this.theta = 0;
    this.fx = f.x; this.fz = f.z; this.tx = r.x * side; this.tz = r.z * side;
    const R1 = TURN.arcRadius;
    this.cx = nodeX + this.tx * R1 - this.fx * R1; this.cz = nodeZ + this.tz * R1 - this.fz * R1;
    this.dur = Math.max(TURN.arcMinSeconds, TURN.arcSeconds * Math.min(1, SPEED.start / Math.max(1, speed)));
  }
  /** Advance; lat = current lateral offset (m, + = right of travel). Returns leftover seconds once the arc is done, else -1. */
  step(dt: number, lat: number): number {
    const rate = Math.PI / 2 / this.dur;
    const next = this.theta + rate * dt;
    const left = next >= Math.PI / 2 ? (next - Math.PI / 2) / rate : -1;
    this.theta = Math.min(Math.PI / 2, next);
    this.place(lat);
    return left;
  }
  place(lat: number): void {
    const th = this.theta, R = TURN.arcRadius - lat * this.side;
    const c = Math.cos(th), s = Math.sin(th);
    this.x = this.cx - this.tx * R * c + this.fx * R * s;
    this.z = this.cz - this.tz * R * c + this.fz * R * s;
    this.travelYaw = Math.atan2(this.fx * c + this.tx * s, this.fz * c + this.tz * s);
    const u = Math.min(1, (th / (Math.PI / 2)) * (1 + TURN.bodyLead)), phi = (Math.PI / 2) * u * u * (3 - 2 * u);
    const cp = Math.cos(phi), sp = Math.sin(phi);
    this.bodyYaw = Math.atan2(this.fx * cp + this.tx * sp, this.fz * cp + this.tz * sp);
  }
}
