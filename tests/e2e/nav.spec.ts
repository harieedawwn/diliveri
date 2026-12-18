import { boot, ev, expect, startRun, test } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
test.use({ hasTouch: true });

const touch = (cdp: any, type: string, pts: Array<{ x: number; y: number; id: number }>) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: p.id })) });

test('HUD shows turn card + minimap; hold with one finger while another swipes: lane changes, no turn misfire', async ({ page, errs }) => {
  await boot(page);
  await startRun(page);
  await ev(page, () => { (window as any).__runner.sim.obstacles = false; });
  await page.waitForSelector('[data-testid=turn-card]'); await page.waitForSelector('[data-testid=minimap]');
  expect(await page.getByTestId('turn-card').getAttribute('aria-label')).toMatch(/Rẽ trái|Rẽ phải|Đi thẳng|Quay đầu/);
  const box = (await page.getByTestId('minimap').boundingBox())!;
  expect(Math.round(box.width)).toBeLessThanOrEqual(112);
  const mx = box.x + box.width / 2, my = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const lane = () => ev(page, () => (window as any).__runner.sim.laneB);
  const before = await lane();
  expect(before).toBe(1);
  await touch(cdp, 'touchStart', [{ x: mx, y: my, id: 1 }]);
  await expect.poll(() => page.getByTestId('minimap').getAttribute('data-big')).toBe('1');
  expect(await ev(page, () => (window as any).__runner.game.timeScale)).toBeCloseTo(0.65, 2);
  expect((await page.getByTestId('minimap').boundingBox())!.width).toBeGreaterThan(200);
  // second finger swipes left on the open world: DOM pointer events in one task (software GL stretches CDP timing past the 300 ms gesture window)
  await ev(page, () => {
    const el = document.querySelector('.ui-root')!;
    const fire = (type: string, x: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: 77, pointerType: 'touch', clientX: x, clientY: 600, bubbles: true, cancelable: true, isPrimary: false }));
    fire('pointerdown', 300); for (let k = 1; k <= 4; k++) fire('pointermove', 300 - k * 25); fire('pointerup', 200);
  });
  await expect.poll(lane, { timeout: 5000 }).toBe(0);
  expect(await page.getByTestId('minimap').getAttribute('data-big')).toBe('1'); // still held
  await touch(cdp, 'touchEnd', []);
  await expect.poll(() => page.getByTestId('minimap').getAttribute('data-big')).toBe('0');
  expect(await ev(page, () => (window as any).__runner.game.timeScale)).toBe(1);
  expect(errs).toEqual([]);
});

test('minimap auto-closes after 4 s; setting moves it to the bottom and is saved; courier picker swaps and saves', async ({ page, errs }) => {
  await boot(page);
  await page.getByTestId('tab-picker').click();
  expect(await page.getByTestId('couriers').locator('button').count()).toBe(2);
  await page.getByTestId('courier-male').click(); // name plate = preview only; the select button saves
  await page.getByTestId('picker-ok').click();
  expect(await ev(page, () => (window as any).__runner.game.save.couriers.selected)).toBe('male');
  await page.waitForSelector('[data-testid=run]');
  await startRun(page);
  const cdp = await page.context().newCDPSession(page);
  const b = (await page.getByTestId('minimap').boundingBox())!;
  await touch(cdp, 'touchStart', [{ x: b.x + 20, y: b.y + 20, id: 1 }]);
  await expect.poll(() => page.getByTestId('minimap').getAttribute('data-big')).toBe('1');
  await expect.poll(() => page.getByTestId('minimap').getAttribute('data-big'), { timeout: 7000 }).toBe('0');
  await touch(cdp, 'touchEnd', []);
  await page.getByTestId('pause').click();
  await page.getByTestId('map-pos').getByRole('radio').nth(1).click();
  await page.getByTestId('resume').click();
  const m = (await page.getByTestId('minimap').boundingBox())!;
  expect(m.y + m.height).toBeGreaterThan(844 - 30);
  expect(await ev(page, () => (window as any).__runner.game.save.settings.minimap)).toBe('bl');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => (window as any).__runner?.game);
  expect(await ev(page, () => (window as any).__runner.game.save.settings.minimap)).toBe('bl');
  expect(await ev(page, () => (window as any).__runner.game.save.couriers.selected)).toBe('male');
  expect(errs).toEqual([]);
});
