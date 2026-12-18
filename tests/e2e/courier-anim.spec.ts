import { boot, ev, expect, startRun, test } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
// P25: a courier rig must keep animating after courier swaps (the host once disposed a rig and re-mounted the same dead instance: mixer actions cleared, pose frozen).
const sample = (page: any, g: 'female' | 'male') => ev(page, (id: string) => {
  const r = (window as any).__menu.rigs[id], a = r.anim, q = r.bones.thigh_L.quaternion;
  return { vis: r.group.visible, actions: a.actions.size, running: !!a.cur?.isRunning(), t: a.mixer.time, q: [q.x, q.y, q.z, q.w] };
}, g);

async function alive(page: any, g: 'female' | 'male', label: string, expectMoves = true) {
  const a = await sample(page, g); await page.waitForTimeout(400); const b = await sample(page, g);
  expect(b.actions, `${label}: ${g} actions`).toBeGreaterThan(5);
  expect(b.running, `${label}: ${g} clip running`).toBe(true);
  expect(b.t - a.t, `${label}: ${g} mixer advances`).toBeGreaterThan(0.1);
  if (expectMoves) expect(JSON.stringify(a.q), `${label}: ${g} thigh pose changes`).not.toBe(JSON.stringify(b.q));
}

test('both couriers keep animating: menu walk, picker, after a swap, and in the run', async ({ page, errs }) => {
  await boot(page);
  await alive(page, 'female', 'menu walk');
  await page.getByTestId('tab-picker').click();
  await page.waitForFunction(() => (window as any).__menu.rigs.male, null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  await alive(page, 'male', 'picker (idle)');
  await page.getByTestId('courier-male').click(); await page.getByTestId('picker-ok').click();
  await page.getByTestId('tab-main').click(); await page.waitForTimeout(2500);
  await alive(page, 'male', 'menu walk after swap');
  await page.getByTestId('tab-picker').click(); await page.getByTestId('courier-female').click(); await page.getByTestId('picker-ok').click();
  await page.getByTestId('tab-main').click(); await page.waitForTimeout(2500);
  await alive(page, 'female', 'menu walk after swapping back');
  await startRun(page); await page.waitForTimeout(2500);
  await alive(page, 'female', 'run');
  expect(errs).toEqual([]);
});
