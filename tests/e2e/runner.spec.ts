import { atJunction, boot, doubleTap, ev, expect, freeze, overflowX, startRun, swipe, tap, test } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
const PLUS = { left: true, straight: true, right: true };
const sim = <T = any>(page: any, fn: (s: any, g: any) => T): Promise<T> => ev(page, ((f: string) => { const r = (window as any).__runner; return new Function('s', 'g', 'return (' + f + ')(s, g)')(r.sim, r.game); }) as any, fn.toString()) as Promise<T>;

test('boot: no errors, main screen fits 360x740 and 390x844', async ({ page, errs }) => {
  for (const [w, h] of [[390, 844], [360, 740]]) {
    await page.setViewportSize({ width: w, height: h });
    await boot(page);
    expect(await overflowX(page), `${w}x${h} horizontal overflow`).toBeLessThanOrEqual(1);
    const off = await ev(page, () => [...document.querySelectorAll('.rn-root button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }).map((b) => b.textContent));
    expect(off, `${w}x${h} buttons outside the screen`).toEqual([]);
  }
  expect(errs).toEqual([]);
});

test('corrupt localStorage: fresh save, no errors, tickets dealt', async ({ page, errs }) => {
  await boot(page);
  const bad = ['{', 'null', '[]', '"x"', '12', '{"v":1,"cash":"lots","seed":"x","pending":{"order":5},"upgrades":7}', '{"v":99,"cash":5}', '\u0000\u0001\u0002', '{"v":1,"pending":{"order":{"kind":"hard","edge":{"i":"a"}},"tip":"x"},"lastNode":{"i":null}}', 'x'.repeat(200_000)];
  for (const raw of bad) {
    await ev(page, (raw: string) => localStorage.setItem('diliveri.runner.v1', raw), raw);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => (window as any).__runner?.game, null, { timeout: 30_000 });
    await page.waitForSelector('[data-testid=main]');
    const s = await ev(page, () => { const g = (window as any).__runner.game; return { v: g.save.v, cash: g.save.cash, std: !!g.tickets.standard, hard: !!g.tickets.hard, screen: g.screen }; });
    expect(s.v, raw.slice(0, 30)).toBe(2);
    expect(Number.isInteger(s.cash) && s.cash >= 0).toBe(true);
    expect([s.std, s.hard, s.screen]).toEqual([true, true, 'main']);
  }
  // a blocked localStorage (private mode / quota) must not break the game either
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } }); });
  await boot(page);
  await startRun(page);
  expect(errs).toEqual([]);
});

test('pending order survives a reload; Tiếp tục đơn respawns at the saved junction', async ({ page }) => {
  await boot(page);
  await startRun(page);
  await atJunction(page, PLUS, 30, 1);
  await sim(page, (s, g) => { g.run.tip = 50; g.forceCrash('obstacle'); });
  await page.waitForSelector('[data-testid=pending-ticket]', { timeout: 5000 });
  const saved = await ev(page, () => JSON.parse(localStorage.getItem('diliveri.runner.v1')!).pending);
  expect(saved.continuesUsed).toBe(0);
  await page.goto('/', { waitUntil: 'load' }); // no ?seed: the seed must come from the save
  await page.waitForSelector('[data-testid=pending-ticket]', { timeout: 15_000 });
  await page.getByTestId('continue').click();
  await page.waitForFunction(() => (window as any).__runner.game.screen === 'run');
  const after = await sim(page, (s, g) => ({ from: s.seg.from, h: s.seg.heading, tip: g.run.tip, charges: s.charges, used: g.run.continuesUsed, intact: g.run.intact, lane: s.laneNow }));
  expect(after.from).toEqual(saved.respawnNode);
  expect(after.h).toBe(saved.respawnHeading);
  expect(after.tip).toBeGreaterThan(23); // 50 x 0.5, minus a few frames of drain
  expect(after.tip).toBeLessThanOrEqual(25);
  expect([after.charges, after.used, after.intact, after.lane]).toEqual([1, 1, false, 1]);
});

test('"Đơn mới" drops the pending order and the save forgets it', async ({ page }) => {
  await boot(page);
  await startRun(page);
  await sim(page, (s, g) => g.forceCrash('wall'));
  await page.waitForSelector('[data-testid=pending-ticket]', { timeout: 5000 });
  await page.getByTestId('new-order').click();
  await page.waitForSelector('[data-testid=ticket-standard]');
  expect(await ev(page, () => JSON.parse(localStorage.getItem('diliveri.runner.v1')!).pending)).toBeUndefined();
});

test('real input: swipe lane, double-tap U-turn, swipe cancels a double-tap, 0 charges', async ({ page }) => {
  await boot(page);
  await startRun(page);
  await atJunction(page, PLUS, 22, 1);
  await freeze(page, true);
  // U-turn via two real taps: one charge, same street, mirrored heading
  const before = await sim(page, (s) => ({ key: s.seg.key, h: s.seg.heading, c: s.charges }));
  await freeze(page, false);
  await page.waitForTimeout(500);
  await doubleTap(page);
  await page.waitForTimeout(100);
  const after = await sim(page, (s) => ({ key: s.seg.key, h: s.seg.heading, c: s.charges }));
  expect(after.key).toBe(before.key);
  expect(after.c).toBe(before.c - 1);
  expect(after.h).not.toBe(before.h);
  // tap, swipe, tap inside 250 ms must NOT U-turn (swipe breaks the double-tap)
  await atJunction(page, PLUS, 22, 1);
  const c0 = await sim(page, (s) => s.charges);
  await tap(page); await swipe(page, -80, 0); await tap(page);
  await page.waitForTimeout(100);
  expect(await sim(page, (s) => s.charges)).toBe(c0);
  // swipe changes lane, then a single tap does nothing
  await atJunction(page, PLUS, 22, 1);
  await swipe(page, 80, 0);
  await page.waitForTimeout(250);
  expect(await sim(page, (s) => s.laneNow)).toBe(2);
  await tap(page);
  expect(await sim(page, (s) => s.charges)).toBe(c0);
  // 0 charges: double-tap flashes the pips, spends nothing, keeps the heading
  await atJunction(page, PLUS, 22, 1);
  await sim(page, (s) => { s.charges = 0; });
  const h0 = await sim(page, (s) => s.seg.heading);
  await doubleTap(page);
  await page.waitForTimeout(80);
  expect(await sim(page, (s) => [s.charges, s.seg.heading, s.pipsFlash > 0])).toEqual([0, h0, true]);
});

test('swipe-turn: a swipe in the turn window turns from the middle lane; pre-arm lights the blinker', async ({ page }) => {
  await boot(page);
  await startRun(page);
  // pre-arm: edge lane, 50 m before the commit line, swipe toward the exit
  await atJunction(page, PLUS, 30, 0);
  await swipe(page, -80, 0);
  expect(await sim(page, (s) => [s.armed, s.laneB])).toEqual(['left', 0]);
  // window: middle lane, swipe right = turn, no lane change
  const j = await atJunction(page, PLUS, 68, 1);
  await swipe(page, 80, 0);
  expect(await sim(page, (s) => [s.armed, s.laneB])).toEqual(['right', 1]);
  await page.waitForFunction(() => (window as any).__runner.sim.phase === 'arc', null, { timeout: 4000, polling: 'raf' });
  await page.waitForFunction(() => (window as any).__runner.sim.phase === 'run', null, { timeout: 4000 });
  expect(await sim(page, (s) => s.seg.heading)).not.toBe(j.heading);
  expect(await sim(page, (s) => s.laneA)).toBe(1); // lane kept through the arc
});

test('during the turn arc lanes stay free and a U-turn is ignored; the turn completes', async ({ page }) => {
  await boot(page);
  await startRun(page);
  const j = await atJunction(page, PLUS, 70, 0);
  await sim(page, (s) => s.input('left'));
  await page.waitForFunction(() => { const s = (window as any).__runner.sim; if (s.phase !== 'arc') return false; s._step = s.step; s.step = () => {}; return true; }, null, { timeout: 4000, polling: 'raf' });
  await swipe(page, 80, 0); await tap(page); await tap(page);
  expect(await sim(page, (s) => [s.phase, s.laneB, s.buffered !== 'uturn', s.seg.heading])).toEqual(['arc', 1, true, j.heading]);
  await freeze(page, false);
  await page.waitForFunction(() => (window as any).__runner.sim.phase === 'run', null, { timeout: 3000 });
  expect(await sim(page, (s) => s.seg.heading)).not.toBe(j.heading);
});

test('tab hidden pauses the run; visible keeps it paused until Tiếp tục', async ({ page }) => {
  await boot(page);
  await startRun(page);
  await page.waitForTimeout(400);
  await ev(page, () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForSelector('[data-testid=pause-panel]', { timeout: 2000 });
  const d0 = await sim(page, (s) => s.runTime);
  await page.waitForTimeout(600);
  await ev(page, () => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(300);
  expect(await sim(page, (s) => s.runTime)).toBe(d0);
  await page.getByTestId('resume').click();
  await page.waitForTimeout(400);
  expect(await sim(page, (s) => s.runTime)).toBeGreaterThan(d0);
});

test('resize and rotate: no horizontal overflow, canvas follows, controls stay reachable', async ({ page }) => {
  await boot(page);
  const sizes = [[390, 844], [844, 390], [360, 640], [768, 1024], [320, 568]];
  for (const phase of ['main', 'run']) {
    if (phase === 'run') { await page.setViewportSize({ width: 390, height: 844 }); await startRun(page); }
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(400);
      expect(await overflowX(page), `${phase} ${w}x${h} overflow-x`).toBeLessThanOrEqual(1);
      const c = await ev(page, () => { const k = document.querySelector('canvas')!.getBoundingClientRect(); return [Math.round(k.width), Math.round(k.height), innerWidth, innerHeight]; });
      expect(c[0], `${phase} ${w}x${h} canvas width`).toBe(c[2]);
      expect(Math.abs(c[1] - c[3]), `${phase} ${w}x${h} canvas height`).toBeLessThanOrEqual(1);
      if (phase === 'main' && h >= 560) {
        const r = await ev(page, () => document.querySelector('[data-testid=run]')!.getBoundingClientRect().bottom <= innerHeight + 1);
        expect(r, `${w}x${h} Chạy button visible`).toBe(true);
      }
    }
  }
});

test('U-turn keeps the street identical (same world pieces)', async ({ page }) => {
  await boot(page);
  await startRun(page);
  await atJunction(page, PLUS, 25, 1);
  await page.waitForTimeout(200);
  const grab = () => ev(page, () => { const r = (window as any).__runner; return { key: r.sim.seg.key, ids: r.pieceIds().filter((i: string) => i.endsWith(':' + r.sim.seg.key)) }; });
  const a = await grab();
  await page.waitForTimeout(500);
  await doubleTap(page);
  await page.waitForTimeout(250);
  const b = await grab();
  expect(b.key).toBe(a.key);
  expect(b.ids).toEqual(a.ids);
  expect(a.ids.length).toBeGreaterThanOrEqual(3);
});
