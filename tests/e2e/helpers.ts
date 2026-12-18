import { expect, Page, test as base } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const test = base.extend<{ errs: string[] }>({
  errs: async ({ page }, use) => {
    const errs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push(`${e.name}: ${e.message}`));
    page.on('response', (r) => { if (r.status() >= 400) errs.push(`HTTP ${r.status()} ${r.url()}`); });
    await use(errs);
    expect(errs, 'console / runtime / HTTP errors').toEqual([]);
  },
});
export { expect };

export const ev = <T>(page: Page, fn: (a: any) => T, arg?: unknown): Promise<T> => page.evaluate(fn as any, arg) as Promise<T>;

/** Open the game (default seed 123) and wait until the sim hook and the main screen are up. */
export async function boot(page: Page, query = '?seed=123'): Promise<void> {
  await page.goto('/' + query, { waitUntil: 'load' });
  await page.waitForFunction(() => (window as any).__runner?.game, null, { timeout: 30_000 });
  await page.waitForSelector('[data-testid=main]', { timeout: 15_000 });
  // the scene suspends until the art kit is loaded: wait for the first street pieces
  await page.waitForFunction(() => (window as any).__runner.pieceIds().length > 0, null, { timeout: 30_000 });
}
export async function startRun(page: Page): Promise<void> {
  await page.getByTestId('run').click(); // BẮT ĐẦU -> order choice -> pick a ticket
  await page.getByTestId('ticket-standard').click();
  await page.waitForFunction(() => (window as any).__runner.game.screen === 'run', null, { timeout: 5000 });
}
/** Swipe as DOM pointer events fired in one JS task: the gesture window (300 ms) must not depend on CDP latency, which software GL stretches. */
export const swipe = (page: Page, dx: number, dy: number): Promise<void> => page.evaluate(([dx, dy]) => {
  const el = document.querySelector('.rn-root')!;
  const fire = (type: string, x: number, y: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true }));
  fire('pointerdown', 195, 500);
  for (let k = 1; k <= 4; k++) fire('pointermove', 195 + (dx * k) / 4, 500 + (dy * k) / 4);
  fire('pointerup', 195 + dx, 500 + dy);
}, [dx, dy]);
export const tap = (page: Page) => page.mouse.click(195, 500);
/** Two quick taps. Software GL can stall the page for a while right after a world rebuild; let it settle first so the 250 ms window measures the taps, not the stall. */
export async function doubleTap(page: Page): Promise<void> {
  await page.evaluate(() => new Promise<void>((res) => requestAnimationFrame(() => requestAnimationFrame(() => res()))));
  await tap(page); await tap(page);
}
export const freeze = (page: Page, on: boolean) => ev(page, (on: boolean) => {
  const s = (window as any).__runner.sim;
  if (on) { s._step = s._step || s.step; s.step = () => {}; } else if (s._step) { s.step = s._step; delete s._step; }
}, on);
/** Put the courier on the street leading into a junction with these exits. d = distance from the street's start node. */
export async function atJunction(page: Page, want: { left: boolean; straight: boolean; right: boolean }, d: number, lane: number, obstacles = false) {
  return ev(page, ({ want, d, lane, obstacles }: any) => {
    const r = (window as any).__runner, sim = r.sim;
    sim.obstacles = obstacles;
    const j = r.findJunction(want);
    const V: any = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }, B: any = { N: 'S', S: 'N', E: 'W', W: 'E' };
    const from = { i: j.node.i + V[B[j.heading]][0], j: j.node.j + V[B[j.heading]][1] };
    sim.teleport(from, j.heading, d, lane);
    return { node: j.node, heading: j.heading };
  }, { want, d, lane, obstacles });
}
export const overflowX = (page: Page) => ev(page, () => document.documentElement.scrollWidth - innerWidth);
