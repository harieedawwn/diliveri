// Three.js side of the world: pooled street pieces, obstacles and route guides, synced from RunSim.
// sync() allocates only when sim.version changes (segment entered, turn committed, U-turn).
import * as THREE from 'three';
import { GRID, OBSTACLE, PLAYER, ROUTE } from '../config/tuning';
import { left, right } from '../core/grid';
import { OBSTACLES } from '../core/spawner';
import type { RunSim } from '../state/RunSim';
import { headingYaw, Seg, SimRow } from '../state/segment';
import { ArtPool } from './ArtPool';
import { streetPoint, visiblePieces } from './layout';

interface ObstacleView { obj: THREE.Object3D; hit: THREE.Object3D | null; row: SimRow; seg: Seg; x: number }
const GUIDE_Z = GRID.segmentLength - ROUTE.guideBeforeJunction;
const SIGN_PANEL = { x: 3.5, y: 6.2, z: -0.25 };
const ROLL = { left: 0, straight: Math.PI / 2, right: Math.PI } as const; // signArrow points +X = left

export class WorldView {
  readonly group = new THREE.Group();
  private pool = new ArtPool();
  private pieces = new Map<string, THREE.Object3D>();
  private obstacles: ObstacleView[] = [];
  private guides: THREE.Object3D[];
  private playerHit: THREE.Object3D | null = null;
  private version = -1;
  private tmp = { x: 0, z: 0, yaw: 0 };

  constructor(private debug: boolean) {
    this.guides = (['roadArrow', 'sign', 'signArrow'] as const).map((k) => this.add(this.pool.acquire(k)));
    if (debug) this.playerHit = this.add(this.pool.acquire('hitbox'));
  }
  private add(o: THREE.Object3D): THREE.Object3D { if (!o.parent) this.group.add(o); return o; }

  /** Ids of the street pieces currently shown (test hook). */
  pieceIds(): string[] { return [...this.pieces.keys()].sort(); }

  sync(sim: RunSim): void {
    if (sim.version !== this.version) { this.version = sim.version; this.rebuild(sim); }
    for (let k = 0; k < this.obstacles.length; k++) if (this.obstacles[k].row.moving) this.placeRow(this.obstacles[k]);
    if (this.playerHit) {
      const h = sim.sliding ? PLAYER.slideHeight : PLAYER.standHeight;
      this.playerHit.position.set(sim.x, sim.y, sim.z);
      this.playerHit.rotation.set(0, sim.travelYaw, 0);
      this.playerHit.scale.set(PLAYER.halfWidth * 2, h, PLAYER.halfDepth * 2);
      this.playerHit.position.addScaledVector(this.fwd(sim.travelYaw), -PLAYER.halfDepth);
    }
  }
  private fwdV = new THREE.Vector3();
  private fwd(yaw: number): THREE.Vector3 { return this.fwdV.set(Math.sin(yaw), 0, Math.cos(yaw)); }

  private rebuild(sim: RunSim): void {
    const specs = visiblePieces(sim.seed, sim.seg, sim.next);
    const keep = new Set(specs.map((s) => s.id));
    for (const [id, o] of this.pieces) if (!keep.has(id)) { this.pool.release(o); this.pieces.delete(id); }
    for (const s of specs) {
      let o = this.pieces.get(s.id);
      if (!o) { o = this.add(this.pool.acquire(s.kind, s.variant)); this.pieces.set(s.id, o); }
      o.position.set(s.x, 0, s.z);
      o.rotation.set(0, s.yaw, 0);
    }
    for (const v of this.obstacles) { this.pool.release(v.obj); if (v.hit) this.pool.release(v.hit); }
    this.obstacles.length = 0;
    for (const seg of sim.next ? [sim.seg, sim.next] : [sim.seg]) {
      for (const row of seg.rows) for (const lane of row.lanes) {
        const v: ObstacleView = { obj: this.add(this.pool.acquire(row.kind)), hit: null, row, seg, x: (lane - 1) * GRID.laneWidth };
        if (this.debug) v.hit = this.add(this.pool.acquire('hitbox'));
        this.placeRow(v);
        this.obstacles.push(v);
      }
    }
    this.placeGuides(sim.seg);
  }

  private placeRow(v: ObstacleView): void {
    streetPoint(v.seg, v.row.z, v.x, this.tmp);
    v.obj.position.set(this.tmp.x, 0, this.tmp.z);
    v.obj.rotation.set(0, this.tmp.yaw, 0);
    if (!v.hit) return;
    const cls = OBSTACLES[v.row.kind].cls;
    const y0 = cls === 'overhead' ? OBSTACLE.overheadBottom : 0;
    const top = cls === 'low' ? (OBSTACLE.lowTop[v.row.kind] ?? 1) : cls === 'overhead' ? 3 : 2.6;
    v.hit.position.set(this.tmp.x, y0, this.tmp.z);
    v.hit.rotation.set(0, this.tmp.yaw, 0);
    v.hit.scale.set(OBSTACLE.halfWidth * 2, top - y0, v.row.len);
  }

  private placeGuides(seg: Seg): void {
    const [arrow, sign, signArrow] = this.guides;
    const g = seg.guide;
    const show = g.move !== null && g.move !== 'back' && g.lane !== null && !g.plain;
    arrow.visible = sign.visible = signArrow.visible = show;
    if (!show) return;
    const move = g.move as 'left' | 'straight' | 'right';
    streetPoint(seg, GUIDE_Z, (g.lane! - 1) * GRID.laneWidth, this.tmp);
    arrow.position.set(this.tmp.x, 0.02, this.tmp.z);
    arrow.rotation.set(0, move === 'straight' ? this.tmp.yaw : headingYaw(move === 'left' ? left(seg.heading) : right(seg.heading)), 0);
    streetPoint(seg, GUIDE_Z, 0, this.tmp);
    sign.position.set(this.tmp.x, 0, this.tmp.z);
    sign.rotation.set(0, this.tmp.yaw, 0);
    streetPoint(seg, GUIDE_Z + SIGN_PANEL.z, SIGN_PANEL.x, this.tmp);
    signArrow.position.set(this.tmp.x, SIGN_PANEL.y, this.tmp.z);
    signArrow.rotation.set(0, this.tmp.yaw, ROLL[move]);
  }
}
