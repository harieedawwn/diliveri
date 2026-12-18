import fs from 'node:fs';
import { boot, ev, expect, test } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SIM_SECONDS = Number(process.env.PERF_SIM_SECONDS || 180);
const K = { entry: 7, pitch: 89, motoSpeed: 6, cls: { manhole: 'low', barrier: 'low', awning: 'overhead', gate: 'overhead', cart: 'full', truck: 'full', moto: 'full' } };

// Bot drives the real app (rendering on) at ~EXTRA+1 x real time; compare early vs late windows (draw calls, triangles, heap).
for (const seed of [123, 4242]) {
  test(`perf: ${SIM_SECONDS} sim-s bot run, seed ${seed}: no growth > 10 %`, async ({ page }) => {
    test.setTimeout(170_000);
    await boot(page, `?seed=${seed}&debug=1`);
    await page.addScriptTag({ content: fs.readFileSync('tests/e2e/botcore.cjs', 'utf8').replace(/^if \(typeof module[^\n]*\n/m, '') });
    await page.addScriptTag({ content: fs.readFileSync('tests/e2e/botdrive.cjs', 'utf8') });
    await page.evaluate(([k, extra]) => (window as any).__driveStart(k, extra), [K, 10] as const);
    const samples: Array<{ sim: number; calls: number; tris: number; heap: number; fps: number }> = [];
    let lastHeap = 0, nextHeapAt = 0;
    const t0 = Date.now();
    for (;;) {
      await page.waitForTimeout(500);
      const s = await ev(page, () => {
        const w = window as any, h = w.__runner.hud();
        return { sim: w.__drive.sim, calls: h.calls, tris: h.tris, fps: h.fps, cash: w.__runner.game.save.cash, delivered: w.__drive.delivered, crashes: w.__drive.crashes };
      });
      if (s.sim >= nextHeapAt) { // settled heap: collect, then read
        lastHeap = await ev(page, () => { (window as any).gc?.(); return (performance as any).memory.usedJSHeapSize as number; });
        nextHeapAt = s.sim + 15;
      }
      samples.push({ sim: s.sim, calls: s.calls, tris: s.tris, heap: lastHeap, fps: s.fps });
      if (s.sim >= SIM_SECONDS || Date.now() - t0 > 150_000) { console.log(`seed ${seed}: delivered ${s.delivered}, crashes ${s.crashes}, cash ${s.cash}, wall ${((Date.now() - t0) / 1000).toFixed(0)}s`); break; }
    }
    const win = (a: number, b: number) => samples.filter((x) => x.sim >= a && x.sim < b && x.calls > 0);
    const end = samples[samples.length - 1].sim;
    expect(end, 'simulated seconds reached').toBeGreaterThanOrEqual(SIM_SECONDS * 0.95);
    const early = win(SIM_SECONDS * 0.15, SIM_SECONDS * 0.35), late = win(SIM_SECONDS * 0.8, SIM_SECONDS + 1);
    const max = (w: typeof early, k: 'calls' | 'tris') => Math.max(...w.map((x) => x[k]));
    const heap = (w: typeof early) => w[w.length - 1].heap;
    const r = { calls: [max(early, 'calls'), max(late, 'calls')], tris: [max(early, 'tris'), max(late, 'tris')], heapMB: [heap(early) / 1e6, heap(late) / 1e6].map((x) => +x.toFixed(1)), fps: +(late.reduce((a, x) => a + x.fps, 0) / late.length).toFixed(1) };
    console.log(`seed ${seed} early/late: ${JSON.stringify(r)}`);
    expect(r.calls[1], 'draw calls ≤ 120').toBeLessThanOrEqual(120);
    expect(r.tris[1], 'triangles ≤ 200k').toBeLessThanOrEqual(200_000);
    // content grows with difficulty (denser patterns late in a run), so allow +12 calls of headroom; a leak is unbounded
    expect(r.calls[1]).toBeLessThanOrEqual(Math.max(r.calls[0] * 1.1, r.calls[0] + 12));
    expect(r.tris[1]).toBeLessThanOrEqual(r.tris[0] * 1.1);
    expect(r.heapMB[1], 'JS heap growth').toBeLessThanOrEqual(r.heapMB[0] * 1.1);
  });
}
