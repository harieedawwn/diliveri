// Starts every boot task at once and reports into bootStore. Art + the first courier's rig are driven by the scene
// (`artReady`, onRigReady); the rest is warmed here. The second courier is never awaited (CourierRigHost loads it after).
import { getCourierModelUrl, type CourierModelId } from '../../character/models';
import { artReady } from '../art/preload';
import { preloadKit } from '../ui/KitIcon';
import { useBoot } from './bootStore';

const set = useBoot.getState().set;
let started = 0;

/** Warm the HTTP cache for a GLB with byte progress (the parse itself happens once, in the scene). */
async function warm(url: string, report: (f: number) => void): Promise<void> {
  try {
    const res = await fetch(url);
    const len = Number(res.headers.get('content-length')) || 0;
    if (!res.body) { await res.arrayBuffer(); return; }
    const rd = res.body.getReader();
    let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; if (len) report(Math.min(0.99, got / len)); }
  } catch { /* offline or blocked: the scene's own load decides */ }
}

export function startBoot(courier: CourierModelId): void {
  if (started) return;
  started = performance.now();
  const w = window as unknown as { __boot?: Record<string, number> };
  w.__boot = {};
  const mark = (k: string) => { w.__boot![k] = Math.round(performance.now() - started); };
  const done = (t: Parameters<typeof set>[0]) => { set(t, 1); mark(t); if (useBoot.getState().ready) { mark('ready'); console.info(`[boot] ready in ${w.__boot!.ready} ms`, JSON.stringify(w.__boot)); } };
  const poll = () => { if (artReady()) done('art'); else setTimeout(poll, 30); };
  poll();
  void warm(getCourierModelUrl(courier), (f) => set('courier', f)).then(() => done('courier'));
  void preloadKit((f) => set('ui', f)).then(() => done('ui'));
  void (document.fonts?.ready ?? Promise.resolve()).then(() => done('fonts'));
}

/** The scene calls this when the selected courier's rig is built (first frame it can be drawn). */
export function rigReady(): void {
  if (useBoot.getState().frac.rig >= 1) return;
  set('rig', 1);
  const w = window as unknown as { __boot?: Record<string, number> };
  if (w.__boot && started) { w.__boot.rig = Math.round(performance.now() - started); if (useBoot.getState().ready) { w.__boot.ready = w.__boot.rig; console.info(`[boot] ready in ${w.__boot.ready} ms`, JSON.stringify(w.__boot)); } }
}
