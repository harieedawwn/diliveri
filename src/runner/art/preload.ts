// Boot-time art loading: fetch the kit, then assemble every street variant once so no merge happens mid-run.
import { loadKit } from './kit';
import { ART } from './registry';

const STREET = ['road', 'frontage', 'junction', 'closedEnd', 'deadEndWall'] as const;
let ready = false;
let loading: Promise<void> | null = null;

export const artReady = (): boolean => ready;
/** Suspense hook: throws the loading promise until the kit is loaded and all street variants are built. */
export function useArt(): void {
  if (ready) return;
  loading ??= loadKit().then(() => {
    for (const k of STREET) for (let v = 0; v < ART[k].variants; v++) ART[k].make(v);
    ready = true;
  });
  throw loading;
}
