import { boot, ev, expect, startRun, test } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const ZALO = 'Mozilla/5.0 (Linux; Android 13; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 Zalo/22.1';

test.describe('landscape on touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('overlay + run paused, rotating back keeps the pause', async ({ page, errs }) => {
    void errs;
    await boot(page);
    await startRun(page);
    expect(await ev(page, () => (window as any).__runner.game.screen)).toBe('run');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByTestId('rotate-overlay')).toBeVisible();
    await expect(page.getByTestId('rotate-overlay')).toHaveText('Xoay dọc để chơi');
    await page.waitForFunction(() => (window as any).__runner.game.paused === true || document.querySelector('[data-testid=pause-panel]'));
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId('rotate-overlay')).toHaveCount(0);
    await expect(page.getByTestId('pause-panel')).toBeVisible();
  });
});

test.describe('Zalo in-app browser', () => {
  test.use({ userAgent: ZALO });
  test('banner shown, dismiss persists', async ({ page, errs }) => {
    void errs;
    await boot(page);
    const banner = page.getByTestId('inapp-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Mở bằng Chrome/Safari');
    const cash = await page.locator('.ui-cash').boundingBox(), bb = await banner.boundingBox();
    expect(bb!.y).toBeGreaterThanOrEqual(cash!.y + cash!.height - 1); // banner never covers the cash pill
    await page.getByTestId('inapp-banner-x').click();
    await expect(banner).toHaveCount(0);
    await page.reload();
    await page.waitForSelector('[data-testid=main]');
    await expect(page.getByTestId('inapp-banner')).toHaveCount(0);
  });
});

test('no banner in a normal browser', async ({ page, errs }) => {
  void errs;
  await boot(page);
  await expect(page.getByTestId('inapp-banner')).toHaveCount(0);
});

test('fullscreen is requested inside the first tap', async ({ page, errs }) => {
  void errs;
  await page.addInitScript(() => {
    const w = window as any;
    w.__fs = [];
    Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
    Element.prototype.requestFullscreen = function (o?: any) { w.__fs.push({ active: (navigator as any).userActivation?.isActive, nav: o?.navigationUI }); return Promise.resolve(); } as any;
  });
  await boot(page);
  await page.mouse.click(195, 500); // first tap anywhere
  const calls = await ev(page, () => (window as any).__fs);
  expect(calls.length).toBeGreaterThanOrEqual(1);
  expect(calls[0]).toEqual({ active: true, nav: 'hide' });
  await expect(page.getByTestId('main')).toBeVisible();
});

test('hidden tab pauses the run; pause panel shows the fullscreen button', async ({ page, errs }) => {
  void errs;
  await page.addInitScript(() => { Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true }); });
  await boot(page);
  await startRun(page);
  await ev(page, () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expect(page.getByTestId('pause-panel')).toBeVisible();
  await expect(page.getByTestId('fullscreen')).toBeVisible();
});

test('webgl context lost shows the reload prompt', async ({ page, errs }) => {
  void errs;
  await boot(page);
  await ev(page, () => { document.querySelector('canvas')!.dispatchEvent(new Event('webglcontextlost', { cancelable: true })); });
  await expect(page.getByTestId('context-lost')).toContainText('Chạm để tải lại');
});

test('manifest + service worker are served', async ({ page, request, errs }) => {
  void errs;
  const m = await request.get('/manifest.webmanifest');
  expect(m.ok()).toBe(true);
  const j = await m.json();
  expect(j.display).toBe('standalone');
  expect(j.orientation).toBe('portrait-primary');
  expect((await request.get('/sw.js')).ok()).toBe(true);
  await boot(page);
  await page.waitForFunction(() => navigator.serviceWorker?.getRegistration().then((r) => !!r));
});
