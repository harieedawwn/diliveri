import type { CDPSession, Page } from '@playwright/test';
import { atJunction, boot, ev, expect, freeze, startRun, test } from './helpers';

const PLUS = { left: true, straight: true, right: true };
const P = 89; // GRID.pitch (node spacing); the commit line is 7 m before the next node

/* eslint-disable @typescript-eslint/no-explicit-any */
// REAL input only: CDP touch events (phone) and keyboard.press (PC). No sim hook for input, only to read state.
const W = 390;
async function touchSwipe(cdp: CDPSession, dx: number, dy: number, x0 = 195, y0 = 520, steps = 4): Promise<void> {
  const pt = (x: number, y: number) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y0) });
  for (let k = 1; k <= steps; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + (dx * k) / steps, y0 + (dy * k) / steps) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
/** Two real taps, queued without waiting for each answer: software GL stalls the page for ~300 ms between CDP round trips, which would turn them into two separate taps. */
async function touchDoubleTap(cdp: CDPSession, x = 195, y = 520): Promise<void> {
  const down = { type: 'touchStart' as const, touchPoints: [{ x, y, id: 1 }] }, up = { type: 'touchEnd' as const, touchPoints: [] as Array<{ x: number; y: number }> };
  await Promise.all([down, up, down, up].map((p) => cdp.send('Input.dispatchTouchEvent', p)));
}
const state = (page: Page) => ev(page, () => { const s = (window as any).__runner.sim; return { lane: s.laneB, laneA: s.laneA, air: s.airborne, slide: s.slideT > 0, d: s.d, charges: s.charges, seg: `${s.seg.from.i},${s.seg.from.j},${s.seg.heading}`, phase: s.phase }; });
/** Park the courier on a quiet stretch (no obstacles, lane 1) and wait until the lane settles. */
async function calm(page: Page): Promise<void> {
  await ev(page, () => {
    const s = (window as any).__runner.sim; s.obstacles = false; s.rows = null;
    for (const r of s.seg.rows) r.lanes = [];
    s.laneA = s.laneB = 1; s.laneT = 0; s.armed = null; s.d = 40;
  });
}
const settle = (page: Page, ms = 450) => page.waitForTimeout(ms);

test.describe('keyboard (1280x720)', () => {
  test.use({ viewport: { width: 1280, height: 720 } });
  test('arrows and WASD change lane, jump and slide', async ({ page, errs }) => {
    await boot(page); await startRun(page); await calm(page);
    await page.keyboard.press('ArrowLeft'); await settle(page);
    expect((await state(page)).lane, 'ArrowLeft').toBe(0);
    await page.keyboard.press('ArrowRight'); await settle(page);
    expect((await state(page)).lane, 'ArrowRight').toBe(1);
    await page.keyboard.press('KeyD'); await settle(page);
    expect((await state(page)).lane, 'D').toBe(2);
    await page.keyboard.press('KeyA'); await settle(page);
    expect((await state(page)).lane, 'A').toBe(1);
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await settle(page, 900); // 2 quick presses: the 2nd is buffered, not lost
    expect((await state(page)).lane, 'two quick ArrowRight').toBe(2);
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await settle(page, 900);
    expect((await state(page)).lane, 'two quick ArrowLeft').toBe(0);
    await page.keyboard.press('ArrowRight'); await settle(page);
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => (window as any).__runner.sim.airborne, null, { timeout: 2000 });
    await settle(page, 900);
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => (window as any).__runner.sim.slideT > 0, null, { timeout: 2000 });
    expect(errs).toEqual([]);
  });
});

test.describe('touch (390x844)', () => {
  test.use({ viewport: { width: W, height: 844 }, hasTouch: true, isMobile: true });
  test('swipes change lane, jump and slide; double-tap is not lost', async ({ page, errs }) => {
    await boot(page); await startRun(page);
    const cdp = await page.context().newCDPSession(page);
    await calm(page);
    await touchSwipe(cdp, -90, 0); await settle(page);
    expect((await state(page)).lane, 'swipe left').toBe(0);
    await touchSwipe(cdp, 90, 0); await settle(page);
    expect((await state(page)).lane, 'swipe right').toBe(1);
    await touchSwipe(cdp, 90, 0); await settle(page);
    expect((await state(page)).lane, 'swipe right 2').toBe(2);
    await touchSwipe(cdp, -90, 0); await settle(page);
    await touchSwipe(cdp, 0, -90);
    await page.waitForFunction(() => (window as any).__runner.sim.airborne, null, { timeout: 2000 });
    await settle(page, 900);
    await touchSwipe(cdp, 0, 90);
    await page.waitForFunction(() => (window as any).__runner.sim.slideT > 0, null, { timeout: 2000 });
    expect(errs).toEqual([]);
  });
  test('turn swipe in the window, late grace after the commit line, double-tap U-turn and its cooldown', async ({ page, errs }) => {
    await boot(page); await startRun(page);
    const cdp = await page.context().newCDPSession(page);
    // v5 (lane-based): from the middle lane a swipe right inside the window is a LANE CHANGE, not a turn ...
    await atJunction(page, PLUS, P - 20, 1);
    await freeze(page, true);
    await touchSwipe(cdp, 90, 0);
    expect(await ev(page, () => { const s = (window as any).__runner.sim; return [s.armed, s.laneB]; }), 'first swipe = lane change').toEqual([null, 2]);
    // ... and swiping right again (now changing into / standing in the right lane) turns
    await touchSwipe(cdp, 90, 0);
    expect(await ev(page, () => { const s = (window as any).__runner.sim; return [s.armed, s.laneB]; }), 'second swipe = turn').toEqual(['right', 2]);
    // late grace: just past the commit line the commit has not happened yet and a swipe still counts
    await atJunction(page, PLUS, P - 6.5, 0);
    await freeze(page, true);
    await touchSwipe(cdp, -90, 0);
    expect(await ev(page, () => { const s = (window as any).__runner.sim; return [s.turn, s.armed]; }), 'late swipe from the edge lane').toEqual(['pending', 'left']);
    // double-tap = U-turn; a second one right after is queued, not lost
    await atJunction(page, PLUS, 30, 1);
    await freeze(page, true);
    await touchDoubleTap(cdp);
    expect(await ev(page, () => (window as any).__runner.sim.charges), 'double-tap U-turn').toBe(1);
    await touchDoubleTap(cdp);
    expect(await ev(page, () => { const s = (window as any).__runner.sim; return [s.charges, s.uturnQueued]; }), 'cooldown buffers once').toEqual([1, true]);
    expect(errs).toEqual([]);
  });
});
