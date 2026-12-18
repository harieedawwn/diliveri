import type { Page } from '@playwright/test';
import { boot, ev, expect, startRun, test } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
// P23: every obstacle kind collides in the real game loop. Real rendering + real sim stepping; only the setup (one row put in front of the courier) uses the hook.
const KINDS = ['manhole', 'barrier', 'awning', 'gate', 'cart', 'truck', 'moto'] as const;

async function aim(page: Page, kind: string): Promise<void> {
  await ev(page, (kind: string) => {
    const s = (window as any).__runner.sim;
    const len: any = { manhole: 1.5, barrier: 1, awning: 1.5, gate: 1, cart: 1.5, truck: 5.7, moto: 1.5 };
    s.obstacles = true; s.power.clear(); s.invulnT = 0; s.phase = 'run'; s.crashReason = null; s.armed = null;
    s.laneA = s.laneB = 1; s.laneT = 0; s.d = 30;
    s.seg.rows.length = 0; s.seg.pickups.length = 0;
    s.seg.rows.push({ z: s.d - 14 + 22, kind, lanes: [1], len: len[kind], moving: kind === 'moto' });
    s.version++;
  }, kind);
}

test.describe('every obstacle kind crashes the courier (390x844)', () => {
  for (const kind of KINDS) {
    test(`${kind}: head-on hit`, async ({ page, errs }) => {
      await boot(page); await startRun(page);
      await aim(page, kind);
      await page.waitForFunction(() => (window as any).__runner.sim.phase === 'crashed', null, { timeout: 12_000 });
      expect(await ev(page, () => (window as any).__runner.sim.crashReason)).toBe('obstacle');
      expect(errs).toEqual([]);
    });
  }
  test('moto: it moves toward the courier before the hit', async ({ page, errs }) => {
    await boot(page); await startRun(page);
    await aim(page, 'moto');
    const z0 = await ev(page, () => (window as any).__runner.sim.seg.rows[0].z);
    await page.waitForFunction(() => (window as any).__runner.sim.phase === 'crashed', null, { timeout: 12_000 });
    const z1 = await ev(page, () => (window as any).__runner.sim.seg.rows[0].z);
    expect(z1).toBeLessThan(z0 - 1);
    expect(errs).toEqual([]);
  });
});
