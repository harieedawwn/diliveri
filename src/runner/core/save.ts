// Save schema, versioned load/migrate (spec §14). Never throws.
import { SAVE } from '../config/tuning';
import { Heading, HEADINGS, Node } from './grid';
import type { Order } from './orders';

export type MinimapPos = 'tl' | 'bl';
export interface Save {
  v: number; seed: number; cash: number;
  upgrades: { shield: number; flash: number; slowmo: number };
  couriers: { owned: Array<'female' | 'male'>; selected: 'female' | 'male' };
  settings: { minimap: MinimapPos };
  lastNode: Node; lastHeading: Heading;
  pending?: { order: Order; tip: number; continuesUsed: number; respawnNode: Node; respawnHeading: Heading };
  best: { chain: number; runCash: number; delivered: number };
}
export type Migration = (old: Record<string, unknown>) => Record<string, unknown>;
/** Migrations keyed by the version they upgrade FROM. v1 -> v2 (P15): both couriers free, minimap setting. */
export const MIGRATIONS: Record<number, Migration> = {
  1: (old) => ({ ...old, couriers: { owned: ['female', 'male'], selected: isObj(old.couriers) ? old.couriers.selected : 'female' }, settings: { minimap: 'tl' } }),
};

export function freshSave(seed: number = Math.floor(Math.random() * 2 ** 31)): Save {
  return {
    v: SAVE.version, seed, cash: 0, upgrades: { shield: 0, flash: 0, slowmo: 0 },
    couriers: { owned: ['female', 'male'], selected: 'female' }, settings: { minimap: 'tl' }, lastNode: { i: 0, j: 0 }, lastHeading: 'N',
    best: { chain: 0, runCash: 0, delivered: 0 },
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, d: number, lo = -Infinity, hi = Infinity): number =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
const int = (x: unknown, d: number, lo?: number, hi?: number): number => Math.floor(num(x, d, lo, hi));
const node = (x: unknown, d: Node): Node => (isObj(x) ? { i: int(x.i, d.i), j: int(x.j, d.j) } : d);
const heading = (x: unknown, d: Heading): Heading => (HEADINGS.includes(x as Heading) ? (x as Heading) : d);
const courier = (x: unknown): 'female' | 'male' | null => (x === 'female' || x === 'male' ? x : null);

/** Apply migrations from the stored version up to `current`. Returns null when it cannot (newer or gap). */
export function migrate(obj: Record<string, unknown>, migrations: Record<number, Migration> = MIGRATIONS, current: number = SAVE.version): Record<string, unknown> | null {
  let cur = obj;
  let v = int(cur.v, 0);
  if (v < 1 || v > current) return null;
  while (v < current) {
    const m = migrations[v];
    if (!m) return null;
    cur = { ...m(cur), v: v + 1 };
    v++;
  }
  return cur;
}

/** Validate a migrated object field by field, filling defaults. */
function sanitize(o: Record<string, unknown>, f: Save): Save {
  const up = isObj(o.upgrades) ? o.upgrades : {};
  const cs = isObj(o.couriers) ? o.couriers : {};
  const owned: Array<'female' | 'male'> = ['female', 'male']; // both couriers are free (v2)
  const sel = courier(cs.selected);
  const best = isObj(o.best) ? o.best : {};
  const st = isObj(o.settings) ? o.settings : {};
  const out: Save = {
    v: SAVE.version, seed: int(o.seed, f.seed, 0, 2 ** 31), cash: int(o.cash, 0, 0),
    upgrades: { shield: int(up.shield, 0, 0, 3), flash: int(up.flash, 0, 0, 3), slowmo: int(up.slowmo, 0, 0, 3) },
    couriers: { owned, selected: sel && owned.includes(sel) ? sel : 'female' },
    settings: { minimap: st.minimap === 'bl' ? 'bl' : 'tl' },
    lastNode: node(o.lastNode, f.lastNode), lastHeading: heading(o.lastHeading, 'N'),
    best: { chain: int(best.chain, 0, 0), runCash: int(best.runCash, 0, 0), delivered: int(best.delivered, 0, 0) },
  };
  const p = o.pending;
  if (isObj(p) && isObj(p.order) && isObj(p.order.edge) && (p.order.kind === 'standard' || p.order.kind === 'hard')) {
    out.pending = {
      order: p.order as unknown as Order, tip: num(p.tip, 0, 0), continuesUsed: int(p.continuesUsed, 0, 0, 2),
      respawnNode: node(p.respawnNode, out.lastNode), respawnHeading: heading(p.respawnHeading, out.lastHeading),
    };
  }
  return out;
}

/** Parse stored text. Garbage, wrong shape or unknown version -> fresh save. Never throws. */
export function parseSave(raw: string | null | undefined, makeSeed?: () => number): Save {
  const fresh = () => freshSave(makeSeed?.());
  try {
    if (!raw) return fresh();
    const parsed: unknown = JSON.parse(raw);
    if (!isObj(parsed)) return fresh();
    const m = migrate(parsed);
    return m ? sanitize(m, freshSave(makeSeed?.())) : fresh();
  } catch { return fresh(); }
}
export const serializeSave = (s: Save): string => JSON.stringify(s);

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
/** localStorage can throw on access (blocked storage, private mode, in-app browsers): treat that as "no storage". */
function defaultStorage(): StorageLike | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage; } catch { return undefined; }
}
export function loadSave(storage: StorageLike | undefined = defaultStorage()): Save {
  try { return parseSave(storage?.getItem(SAVE.key)); } catch { return freshSave(); }
}
export function writeSave(s: Save, storage: StorageLike | undefined = defaultStorage()): boolean {
  try { storage?.setItem(SAVE.key, serializeSave(s)); return !!storage; } catch { return false; }
}
