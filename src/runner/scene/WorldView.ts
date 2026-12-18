// Three.js side of the world: pooled street pieces, obstacles and route guides, synced from RunSim.
// sync() allocates only when sim.version changes (segment entered, turn committed, U-turn).
import * as THREE from 'three';
import { CAMERA, COINS, GRID, OBSTACLE, ORDERS, PLAYER, ROUTE, STREAM, TURN } from '../config/tuning';
import { edgeEnds, edgeKey, headingBetween, left, right } from '../core/grid';
import { dropLaneOf, dropZ, OBSTACLES } from '../core/spawner';
import type { RunSim } from '../state/RunSim';
import { FWD, headingYaw, HALF_W, RIGHT, Seg, SimPickup, SimRow } from '../state/segment';
import type { ArtKind } from '../art/registry';
import { ArtPool } from './ArtPool';
import { makeCoinMesh } from '../art/props';
import { GlowCards } from '../art/shaders/glowCards';
import { pieceNearDistance, streetPoint, visiblePieces } from './layout';
import { PieceFade } from './PieceFade';

interface PickView { obj: THREE.Object3D; p: SimPickup; seg: Seg; x: number }
interface ObstacleView { obj: THREE.Object3D | null; hit: THREE.Object3D | null; row: SimRow; seg: Seg; x: number; hx: number }
const PICK_Y = 1.0;
const ZONE_MAT = new THREE.MeshBasicMaterial({ color: 0xffe7a3, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
const PILLAR_MAT = new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); // a beacon: stays visible through the fog
const DOOR_MAT = new THREE.MeshBasicMaterial({ color: 0xffd36b });
const ZONE_GEO = new THREE.BoxGeometry(GRID.laneWidth, 0.05, ORDERS.dropZoneLength);
const PILLAR_GEO = new THREE.CylinderGeometry(1.1, 1.1, 40, 10, 1, true);
const PARCEL_GEO = new THREE.BoxGeometry(0.35, 0.3, 0.35);
const PARCEL_MAT = new THREE.MeshBasicMaterial({ color: 0xc8924a });
const TOSS_SECONDS = 0.5;
const BEACON_RANGE = 2.3 * GRID.pitch; // the pillar shows from two blocks away
const PICK_GLOW = { shield: 0xffc94a, flash: 0xffd24a, slowmo: 0x5fd6c8 } as const;
const LANTERN_XS = [-4, 0, 4]; // across the street; the string sits at y 5.6 and sags a little
const LANTERN_Z = [22, 37.5, 53]; // streetLayout.ts roadLayout
const DOOR_GEO = new THREE.BoxGeometry(0.3, 2.4, 2);
const GUIDE_Z = GRID.segmentLength - ROUTE.guideBeforeJunction;
const BLINK_Z = GRID.segmentLength - TURN.blinkBeforeCommit; // street z of the commit line = segmentLength
const SIGN_PANEL = { x: 3.5, y: 6.2, z: -0.25 };
const ROLL = { left: 0, straight: Math.PI / 2, right: Math.PI } as const; // signArrow points +X = left

export class WorldView {
  readonly group = new THREE.Group();
  private pool = new ArtPool();
  private pieces = new Map<string, THREE.Object3D>();
  private obstacles: ObstacleView[] = [];
  private picks: PickView[] = [];
  private markers = [new THREE.Mesh(ZONE_GEO, ZONE_MAT), new THREE.Mesh(PILLAR_GEO, PILLAR_MAT), new THREE.Mesh(DOOR_GEO, DOOR_MAT)];
  private parcel = new THREE.Mesh(PARCEL_GEO, PARCEL_MAT);
  private guides: THREE.Object3D[];
  private blinker: THREE.Object3D; // v2 §3: armed turn, blinking arrow in the edge lane on that side
  private playerHit: THREE.Object3D | null = null;
  private fade = new PieceFade(STREAM.fadeSeconds);
  /** Pieces that entered the pool closer than the fog end (test / QA probe; 0 when the streaming rules hold). */
  poppedIn = 0;
  private version = -1;
  private segs: Seg[] = []; // the street under the courier + every street leading out of the junction ahead (all spawned already)
  private tmp = { x: 0, z: 0, yaw: 0 };
  private coins = makeCoinMesh(COINS.maxLive);
  private coinM = new THREE.Matrix4();
  private coinQ = new THREE.Quaternion();
  private coinP = new THREE.Vector3();
  private coinS = new THREE.Vector3(1, 1, 1);
  private coinAxis = new THREE.Vector3(0, 1, 0);
  private glow = new GlowCards();
  private lanterns: number[] = []; // flat x,y,z of lantern glow cards of the visible road pieces

  constructor(private debug: boolean) {
    this.guides = (['roadArrow', 'sign', 'signArrow'] as const).map((k) => this.add(this.pool.acquire(k)));
    this.blinker = this.add(this.pool.acquire('roadArrow'));
    this.blinker.visible = false;
    if (debug) this.playerHit = this.add(this.pool.acquire('hitbox'));
    for (const m of this.markers) { m.visible = false; this.group.add(m); }
    this.parcel.visible = false; this.group.add(this.parcel);
    this.group.add(this.glow.mesh);
    this.group.add(this.coins);
  }
  private add(o: THREE.Object3D): THREE.Object3D { if (!o.parent) this.group.add(o); return o; }

  /** Ids of the street pieces currently shown (test hook). */
  pieceIds(): string[] { return [...this.pieces.keys()].sort(); }

  tickFade(dt: number): void { this.fade.tick(dt); }

  sync(sim: RunSim): void {
    if (sim.version !== this.version) { this.version = sim.version; this.rebuild(sim); }
    for (let k = 0; k < this.obstacles.length; k++) if (this.obstacles[k].row.moving) this.placeRow(this.obstacles[k]);
    for (let k = 0; k < this.picks.length; k++) {
      const o = this.picks[k].obj;
      o.position.y = PICK_Y + 0.14 * Math.sin(sim.time * 3 + k); o.rotation.y += 0.03;
    }
    this.drawGlow(sim);
    this.placeBlinker(sim);
    this.drawCoins(sim);
    if (this.playerHit) {
      const h = sim.sliding ? PLAYER.slideHeight : PLAYER.standHeight;
      this.playerHit.position.set(sim.x, sim.y, sim.z);
      this.playerHit.rotation.set(0, sim.travelYaw, 0);
      this.playerHit.scale.set(PLAYER.halfWidth * 2, h, PLAYER.halfDepth * 2);
      this.playerHit.position.addScaledVector(this.fwd(sim.travelYaw), -PLAYER.halfDepth);
    }
  }
  /** Glow cards (one instanced draw call): lanterns, moto headlights, pickups, drop zone. */
  private drawGlow(sim: RunSim): void {
    const g = this.glow;
    g.begin();
    const L = this.lanterns;
    for (let k = 0; k < L.length; k += 3) g.add(L[k], L[k + 1], L[k + 2], 1.9, 0xff6a3a, 0.9);
    for (let k = 0; k < this.obstacles.length; k++) {
      const v = this.obstacles[k];
      if (v.row.kind !== 'moto' || !v.obj) continue;
      const p = v.obj.position, d = Math.hypot(p.x - sim.x, p.z - sim.z);
      g.add(p.x, 0.95, p.z, Math.min(1.1 + d * 0.05, 4.5), 0xfff0c8, 1.1);
    }
    for (let k = 0; k < this.picks.length; k++) {
      const o = this.picks[k].obj;
      g.add(o.position.x, o.position.y, o.position.z, 2.1, PICK_GLOW[this.picks[k].p.kind], 0.8);
    }
    const zone = this.markers[0];
    if (zone.visible) for (const [y, size] of [[0.6, 3.6], [2.4, 3], [5.5, 3.4], [9, 3.4]] as const) g.add(zone.position.x, y, zone.position.z, size, 0xffd98a, 0.7);
    g.end();
  }
  private fwdV = new THREE.Vector3();
  private fwd(yaw: number): THREE.Vector3 { return this.fwdV.set(Math.sin(yaw), 0, Math.cos(yaw)); }

  private rebuild(sim: RunSim): void {
    this.segs.length = 0; this.segs.push(sim.seg);
    for (const x of sim.seg.exits) this.segs.push(x);
    for (const x of sim.seg.behind) this.segs.push(x);
    if (sim.next && !this.segs.includes(sim.next)) this.segs.push(sim.next);
    const specs = visiblePieces(sim.seed, sim.seg, sim.next);
    const keep = new Set(specs.map((s) => s.id));
    for (const [id, o] of this.pieces) if (!keep.has(id)) { this.fade.end(o); this.pool.release(o); this.pieces.delete(id); }
    const cx = sim.x - Math.sin(sim.travelYaw) * CAMERA.back, cz = sim.z - Math.cos(sim.travelYaw) * CAMERA.back;
    const continuous = specs.some((s) => this.pieces.has(s.id)); // false on a fresh start / teleport: the whole world is new then
    for (const s of specs) {
      let o = this.pieces.get(s.id);
      if (!o) {
        o = this.add(this.pool.acquire(s.kind, s.variant)); this.pieces.set(s.id, o);
        if (continuous && pieceNearDistance(s, cx, cz) < CAMERA.fogFar) { this.poppedIn++; this.fade.start(o); } // normally never: the pool edge lies beyond the fog
      }
      o.position.set(s.x, 0, s.z);
      o.rotation.set(0, s.yaw, 0);
    }
    this.lanterns.length = 0;
    for (const s of specs) {
      if (s.kind !== 'road' || s.variant % 4 !== 0) continue;
      const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
      for (const lz of LANTERN_Z) for (const lx of LANTERN_XS) this.lanterns.push(s.x + sn * lz + cs * lx, 5.3, s.z + cs * lz - sn * lx);
    }
    for (const v of this.obstacles) { if (v.obj) this.pool.release(v.obj); if (v.hit) this.pool.release(v.hit); }
    this.obstacles.length = 0;
    for (const seg of this.segs) {
      for (const row of seg.rows) for (let n = 0; n < row.lanes.length; n++) {
        const lane = row.lanes[n];
        const wide = (row.kind === 'awning' || row.kind === 'gate') && row.lanes.length === 2 && row.lanes[1] - row.lanes[0] === 1;
        if (wide && n === 1) { // the 2-lane model of the first lane covers this one; keep only the debug hitbox
          if (this.debug) this.obstacles.push(this.placeRow({ obj: null, hit: this.add(this.pool.acquire('hitbox')), row, seg, x: (lane - 1) * GRID.laneWidth, hx: (lane - 1) * GRID.laneWidth }));
          continue;
        }
        const x = (lane - 1) * GRID.laneWidth + (wide ? GRID.laneWidth / 2 : 0);
        const v: ObstacleView = { obj: this.add(this.pool.acquire(wide ? (`${row.kind}2L` as ArtKind) : row.kind)), hit: null, row, seg, x, hx: (lane - 1) * GRID.laneWidth };
        if (this.debug) v.hit = this.add(this.pool.acquire('hitbox'));
        this.obstacles.push(this.placeRow(v));
      }
    }
    for (const v of this.picks) this.pool.release(v.obj);
    this.picks.length = 0;
    for (const seg of this.segs) {
      for (const p of seg.pickups) if (!p.taken) {
        const v: PickView = { obj: this.add(this.pool.acquire(p.kind)), p, seg, x: (p.lane - 1) * GRID.laneWidth };
        streetPoint(seg, p.z, v.x, this.tmp);
        v.obj.position.set(this.tmp.x, PICK_Y, this.tmp.z);
        this.picks.push(v);
      }
    }
    this.placeMarker(sim);
    this.placeGuides(sim.seg);
  }

  /** Drop zone (spec §7): warm glow on the door-side lane, light pillar over it, lit door on the frontage. */
  private placeMarker(sim: RunSim): void {
    const [zone, pillar, door] = this.markers;
    zone.visible = pillar.visible = door.visible = false;
    const o = sim.order;
    if (!o || sim.dropDone) return;
    this.placePillar(sim, o);
    for (const seg of this.segs) {
      if (seg.key !== edgeKey(o.edge)) continue;
      const z = dropZ(o.dropS, seg.dir), lane = dropLaneOf(o.side, seg.dir), lat = (lane - 1) * GRID.laneWidth;
      streetPoint(seg, z, lat, this.tmp);
      zone.position.set(this.tmp.x, 0.05, this.tmp.z); zone.rotation.set(0, this.tmp.yaw, 0); zone.visible = true;
      streetPoint(seg, z, (lane - 1) * (HALF_W - 0.2), this.tmp);
      door.position.set(this.tmp.x, 1.2, this.tmp.z); door.rotation.set(0, this.tmp.yaw, 0); door.visible = true;
    }
  }

  /** Light pillar over the drop point, placed from the edge itself so it shows from two blocks away (spec v4). */
  private placePillar(sim: RunSim, o: NonNullable<RunSim['order']>): void {
    const [a, b] = edgeEnds(o.edge), h = headingBetween(a, b)!, f = FWD[h], r = RIGHT[h];
    const lat = (dropLaneOf(o.side, 1) - 1) * GRID.laneWidth, d = HALF_W + o.dropS;
    const x = a.i * GRID.pitch + f.x * d + r.x * lat, z = a.j * GRID.pitch + f.z * d + r.z * lat;
    const pillar = this.markers[1];
    pillar.position.set(x, 20, z);
    pillar.visible = Math.hypot(x - sim.x, z - sim.z) < BEACON_RANGE;
  }

  /** Coins: one InstancedMesh; only coins within view are written (matrices only, no allocation). */
  private drawCoins(sim: RunSim): void {
    let n = 0;
    const segs = this.segs;
    for (let s = 0; s < segs.length && n < COINS.maxLive; s++) {
      const seg = segs[s], here = seg === sim.seg, cs = seg.coins;
      for (let k = 0; k < cs.length && n < COINS.maxLive; k++) {
        const c = cs[k];
        if (c.taken) continue;
        const rel = here ? c.z - (sim.d - HALF_W) : c.z + GRID.pitch - sim.d;
        if (rel < -COINS.drawBehind || rel > COINS.drawAhead) continue;
        streetPoint(seg, c.z, (c.lane - 1) * GRID.laneWidth, this.tmp);
        this.coinQ.setFromAxisAngle(this.coinAxis, this.tmp.yaw + sim.time * COINS.spin + k);
        this.coinP.set(this.tmp.x, 1.0, this.tmp.z);
        this.coins.setMatrixAt(n++, this.coinM.compose(this.coinP, this.coinQ, this.coinS));
      }
    }
    this.coins.count = n;
    this.coins.instanceMatrix.needsUpdate = true;
  }

  /** Parcel arc from the courier to the door, once per delivery (per frame; no allocation). */
  tickToss(sim: RunSim, dt: number): void {
    const t = sim.toss;
    if (!t) { this.parcel.visible = false; return; }
    t.age += dt;
    const u = t.age / TOSS_SECONDS;
    if (u >= 1) { sim.toss = null; this.parcel.visible = false; return; }
    const sx = sim.x, sz = sim.z;
    streetPoint(t.seg, t.z, (t.lane - 1) * (HALF_W - 0.2), this.tmp);
    this.parcel.position.set(sx + (this.tmp.x - sx) * u, 1.1 + Math.sin(u * Math.PI) * 1.2, sz + (this.tmp.z - sz) * u);
    this.parcel.visible = true;
  }

  private placeRow(v: ObstacleView): ObstacleView {
    streetPoint(v.seg, v.row.z, v.x, this.tmp);
    if (v.obj) { v.obj.position.set(this.tmp.x, 0, this.tmp.z); v.obj.rotation.set(0, this.tmp.yaw, 0); }
    if (!v.hit) return v;
    const cls = OBSTACLES[v.row.kind].cls;
    const y0 = cls === 'overhead' ? OBSTACLE.overheadBottom : 0;
    const top = cls === 'low' ? (OBSTACLE.lowTop[v.row.kind] ?? 1) : cls === 'overhead' ? 3 : 2.6;
    streetPoint(v.seg, v.row.z, v.hx, this.tmp);
    v.hit.position.set(this.tmp.x, y0, this.tmp.z);
    v.hit.rotation.set(0, this.tmp.yaw, 0);
    v.hit.scale.set(OBSTACLE.halfWidth * 2, top - y0, v.row.len);
    return v;
  }

  private placeBlinker(sim: RunSim): void {
    const b = this.blinker, side = sim.armed, seg = sim.seg;
    b.visible = !!side && sim.turn === 'pending' && sim.phase === 'run' && Math.floor(sim.time * TURN.blinkHz * 2) % 2 === 0;
    if (!b.visible) return;
    streetPoint(seg, BLINK_Z, (side === 'left' ? -1 : 1) * GRID.laneWidth, this.tmp);
    b.position.set(this.tmp.x, 0.03, this.tmp.z);
    b.rotation.set(0, headingYaw(side === 'left' ? left(seg.heading) : right(seg.heading)), 0);
    b.scale.setScalar(TURN.blinkScale);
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
