import * as THREE from 'three';

const FLAME_POOL = 48;
const STEAM_POOL = 44;

interface JetParticle {
  alive: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  heat: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _flameWarm = new THREE.Color('#ffd98a');
const _flameHot = new THREE.Color('#ff5a22');
const _steamCool = new THREE.Color('#f4ece0');
const _dustWarm = new THREE.Color('#cdb8a0');

/**
 * Pooled, zero-allocation FX system for tier_5_mech (only 2 draw calls total):
 * 1) Twin heat-jet exhaust flame plumes & burst ember sparks from the wing thruster pods.
 * 2) Overheat venting steam clouds ("Quá nhiệt bộ đẩy") + heavy metallic stomp & landing dust.
 */
export class MechJetFX {
  readonly group = new THREE.Group();

  private flameMesh: THREE.InstancedMesh;
  private steamMesh: THREE.InstancedMesh;
  private flameGeo: THREE.BufferGeometry;
  private flameMat: THREE.MeshBasicMaterial;
  private steamGeo: THREE.BufferGeometry;
  private steamMat: THREE.MeshBasicMaterial;

  private flames: JetParticle[] = [];
  private steams: JetParticle[] = [];
  private flameCursor = 0;
  private steamCursor = 0;
  private flameTimer = 0;
  private steamTimer = 0;

  constructor() {
    this.group.name = 'MechJetFX';

    this.flameGeo = new THREE.OctahedronGeometry(0.16, 1);
    this.flameMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.flameMesh = new THREE.InstancedMesh(this.flameGeo, this.flameMat, FLAME_POOL);
    this.flameMesh.frustumCulled = false;
    this.flameMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.steamGeo = new THREE.DodecahedronGeometry(0.22, 0);
    this.steamMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.steamMesh = new THREE.InstancedMesh(this.steamGeo, this.steamMat, STEAM_POOL);
    this.steamMesh.frustumCulled = false;
    this.steamMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < FLAME_POOL; i++) {
      this.flames.push({
        alive: false,
        age: 0,
        life: 0.25,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        heat: 0,
      });
      this.flameMesh.setColorAt(i, _flameWarm);
    }
    for (let i = 0; i < STEAM_POOL; i++) {
      this.steams.push({
        alive: false,
        age: 0,
        life: 0.55,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        heat: 0,
      });
      this.steamMesh.setColorAt(i, _steamCool);
    }

    this.group.add(this.flameMesh);
    this.group.add(this.steamMesh);
    this.reset();
  }

  reset(): void {
    _dummy.position.set(0, -999, 0);
    _dummy.scale.set(0.001, 0.001, 0.001);
    _dummy.updateMatrix();
    for (let i = 0; i < FLAME_POOL; i++) {
      this.flames[i].alive = false;
      this.flameMesh.setMatrixAt(i, _dummy.matrix);
    }
    for (let i = 0; i < STEAM_POOL; i++) {
      this.steams[i].alive = false;
      this.steamMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.flameMesh.instanceMatrix.needsUpdate = true;
    this.steamMesh.instanceMatrix.needsUpdate = true;
  }

  emitStompDust(x: number, y: number, z: number, heavy: boolean): void {
    const count = heavy ? 10 : 4;
    for (let k = 0; k < count; k++) {
      const p = this.steams[this.steamCursor];
      this.steamCursor = (this.steamCursor + 1) % STEAM_POOL;
      const ang = (k / count) * Math.PI * 2 + Math.random() * 0.45;
      const spd = (heavy ? 3.2 : 1.4) * (0.7 + Math.random() * 0.6);
      p.alive = true;
      p.age = 0;
      p.life = heavy ? 0.58 : 0.36;
      p.x = x + Math.cos(ang) * 0.25;
      p.y = y + 0.1;
      p.z = z + Math.sin(ang) * 0.25;
      p.vx = Math.cos(ang) * spd;
      p.vy = heavy ? 1.4 + Math.random() * 1.0 : 0.5 + Math.random() * 0.4;
      p.vz = Math.sin(ang) * spd;
      p.size = heavy ? 1.35 : 0.72;
      p.heat = -1; // negative flags dust tint
    }
  }

  private spawnFlame(
    x: number,
    y: number,
    z: number,
    bx: number,
    by: number,
    bz: number,
    heat: number,
    burstScale: number,
  ): void {
    const p = this.flames[this.flameCursor];
    this.flameCursor = (this.flameCursor + 1) % FLAME_POOL;
    const speed = (6.5 + Math.random() * 3.5) * burstScale;
    p.alive = true;
    p.age = 0;
    p.life = 0.16 + Math.random() * 0.12;
    p.x = x + (Math.random() - 0.5) * 0.06;
    p.y = y + (Math.random() - 0.5) * 0.06;
    p.z = z + (Math.random() - 0.5) * 0.06;
    p.vx = bx * speed + (Math.random() - 0.5) * 1.1;
    p.vy = by * speed - 0.8 + (Math.random() - 0.5) * 0.9;
    p.vz = bz * speed + (Math.random() - 0.5) * 1.1;
    p.size = (0.75 + Math.random() * 0.55) * burstScale;
    p.heat = heat;
  }

  private spawnSteam(
    x: number,
    y: number,
    z: number,
    bx: number,
    by: number,
    bz: number,
    heat: number,
  ): void {
    const p = this.steams[this.steamCursor];
    this.steamCursor = (this.steamCursor + 1) % STEAM_POOL;
    p.alive = true;
    p.age = 0;
    p.life = 0.46 + Math.random() * 0.28;
    p.x = x + (Math.random() - 0.5) * 0.16;
    p.y = y + (Math.random() - 0.5) * 0.12;
    p.z = z + (Math.random() - 0.5) * 0.16;
    p.vx = bx * 2.2 + (Math.random() - 0.5) * 1.4;
    p.vy = by * 1.4 + 1.6 + Math.random() * 1.2;
    p.vz = bz * 2.2 + (Math.random() - 0.5) * 1.4;
    p.size = 0.85 + Math.random() * 0.65;
    p.heat = heat;
  }

  update(
    dt: number,
    active: boolean,
    leftNozzle: THREE.Vector3,
    rightNozzle: THREE.Vector3,
    backDir: THREE.Vector3,
    thrustLevel: number,
    heat: number,
    overheated: boolean,
    burstPulse: number,
  ): void {
    if (active) {
      // Emit blazing twin heat-jet plumes while thrusting
      if (thrustLevel > 0.08) {
        this.flameTimer += dt * (42 + thrustLevel * 58 + burstPulse * 45);
        const burstScale = 0.95 + thrustLevel * 0.65 + burstPulse * 0.55;
        while (this.flameTimer >= 1) {
          this.flameTimer -= 1;
          this.spawnFlame(
            leftNozzle.x,
            leftNozzle.y,
            leftNozzle.z,
            backDir.x,
            backDir.y,
            backDir.z,
            heat,
            burstScale,
          );
          this.spawnFlame(
            rightNozzle.x,
            rightNozzle.y,
            rightNozzle.z,
            backDir.x,
            backDir.y,
            backDir.z,
            heat,
            burstScale,
          );
        }
      } else {
        this.flameTimer = 0;
      }

      // Emit billowing overheat steam puffs when hot or locked in cool-down glide
      if (overheated || heat > 0.7) {
        const rate = overheated ? 26 : 10 * ((heat - 0.7) / 0.3);
        this.steamTimer += dt * rate;
        while (this.steamTimer >= 1) {
          this.steamTimer -= 1;
          const useLeft = (this.steamCursor & 1) === 0;
          const n = useLeft ? leftNozzle : rightNozzle;
          this.spawnSteam(n.x, n.y + 0.12, n.z, backDir.x, backDir.y, backDir.z, heat);
        }
      } else {
        this.steamTimer = 0;
      }
    }

    let anyFlame = false;
    for (let i = 0; i < FLAME_POOL; i++) {
      const p = this.flames[i];
      if (!p.alive) {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.flameMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.flameMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anyFlame = true;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.age / p.life;
      const sc = p.size * (1.2 - t * 0.95);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(t * 4, t * 3, 0);
      _dummy.scale.set(sc * 0.85, sc * 0.85, sc * 1.9);
      _dummy.updateMatrix();
      this.flameMesh.setMatrixAt(i, _dummy.matrix);

      _color.copy(_flameWarm).lerp(_flameHot, Math.min(1, p.heat * 0.65 + t * 0.65));
      this.flameMesh.setColorAt(i, _color);
    }

    let anySteam = false;
    for (let i = 0; i < STEAM_POOL; i++) {
      const p = this.steams[i];
      if (!p.alive) {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.steamMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.steamMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      anySteam = true;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.exp(-3.2 * dt);
      p.vz *= Math.exp(-3.2 * dt);
      const t = p.age / p.life;
      const sc = p.size * (0.55 + Math.sin(t * Math.PI) * 1.15);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(t * 1.4, t * 2.1, 0);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      this.steamMesh.setMatrixAt(i, _dummy.matrix);

      if (p.heat < 0) {
        _color.copy(_dustWarm);
      } else {
        _color.copy(_steamCool).lerp(_flameHot, Math.max(0, (1 - t) * p.heat * 0.35));
      }
      this.steamMesh.setColorAt(i, _color);
    }

    this.flameMesh.visible = anyFlame;
    this.steamMesh.visible = anySteam;
    if (anyFlame) {
      this.flameMesh.instanceMatrix.needsUpdate = true;
      if (this.flameMesh.instanceColor) this.flameMesh.instanceColor.needsUpdate = true;
    }
    if (anySteam) {
      this.steamMesh.instanceMatrix.needsUpdate = true;
      if (this.steamMesh.instanceColor) this.steamMesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.flameGeo.dispose();
    this.flameMat.dispose();
    this.steamGeo.dispose();
    this.steamMat.dispose();
  }
}
