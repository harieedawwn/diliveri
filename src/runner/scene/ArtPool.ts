// Object pool over the art registry: objects are created once per (kind, variant) and reused.
import type { Object3D } from 'three';
import { ART, ArtKind } from '../art/registry';

export class ArtPool {
  private free = new Map<string, Object3D[]>();
  created = 0;
  acquire(kind: ArtKind, variant = 0): Object3D {
    const key = `${kind}:${variant}`;
    const list = this.free.get(key);
    const obj = list?.pop() ?? this.make(kind, variant, key);
    obj.visible = true;
    return obj;
  }
  release(obj: Object3D): void {
    obj.visible = false;
    const key = obj.userData.poolKey as string;
    let list = this.free.get(key);
    if (!list) this.free.set(key, (list = []));
    list.push(obj);
  }
  private make(kind: ArtKind, variant: number, key: string): Object3D {
    const o = ART[kind].make(variant);
    o.userData.poolKey = key;
    o.matrixAutoUpdate = true;
    this.created++;
    return o;
  }
}
