// P07 scripted checks (Playwright, 390x844): node tools/runner-qa.mjs <url> <outDir> <seconds>. P10 turns these into e2e tests.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:3000/';
const OUT = process.argv[3] || '.';
const LONG = Number(process.argv[4] || 60);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: false });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('response', (r) => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
page.on('pageerror', (e) => errs.push(`${e.name}: ${e.message}`));
await page.goto(URL + '?seed=123', { waitUntil: 'load' });
await page.waitForFunction(() => window.__runner?.sim, null, { timeout: 30000 });
await page.waitForTimeout(3000);
const ev = (fn, arg) => page.evaluate(fn, arg);
const results = {};
const BACK = { N: 'S', S: 'N', E: 'W', W: 'E' };
const LEFT = { N: 'W', W: 'S', S: 'E', E: 'N' };
const VEC = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const prevOf = (n, h) => ({ i: n.i + VEC[BACK[h]][0], j: n.j + VEC[BACK[h]][1] });
const freeze = (on) => ev((on) => { const s = window.__runner.sim; if (on) { s._step = s._step || s.step; s.step = () => {}; } else if (s._step) { s.step = s._step; delete s._step; } }, on);
async function swipe(dx, dy) {
  await page.mouse.move(195, 500); await page.mouse.down();
  for (let k = 1; k <= 4; k++) await page.mouse.move(195 + dx * k / 4, 500 + dy * k / 4);
  await page.mouse.up();
}
async function setup(want, d, lane, obstacles = false) {
  return ev(({ want, d, lane, obstacles }) => {
    const r = window.__runner; r.restart(); r.sim.obstacles = obstacles;
    const j = r.findJunction(want); return j;
  }, { want, d, lane, obstacles }).then(async (j) => {
    await ev(({ from, h, d, lane }) => window.__runner.sim.teleport(from, h, d, lane), { from: prevOf(j.node, j.heading), h: j.heading, d, lane });
    return j;
  });
}
const waitSim = (pred, arg, ms = 8000) => page.waitForFunction(pred, arg, { timeout: ms, polling: 50 }).then(() => true, () => false);

// A: swipe-left at a + junction turns left
{
  const j = await setup({ left: true, straight: true, right: true }, 55, 1);
  await swipe(-80, 0);
  const ok = await waitSim(({ n, h }) => { const s = window.__runner.sim; return s.seg.from.i === n.i && s.seg.from.j === n.j && s.phase === 'run'; }, { n: j.node, h: j.heading });
  const head = await ev(() => window.__runner.sim.seg.heading);
  results.plusLeft = ok && head === LEFT[j.heading] ? 'PASS' : `FAIL (${ok}, ${head} vs ${LEFT[j.heading]})`;
}
// B: centre lane at a T-stem crashes
{
  await setup({ left: true, straight: false, right: true }, 55, 1);
  const ok = await waitSim(() => window.__runner.sim.phase === 'crashed');
  const r = await ev(() => window.__runner.sim.crashReason);
  results.tStemCrash = ok && r === 'wall' ? 'PASS' : `FAIL (${ok}, ${r})`;
  // C: restart without reload
  await page.click('[data-testid=restart]');
  await page.waitForTimeout(500);
  const st = await ev(() => ({ p: window.__runner.sim.phase, d: window.__runner.sim.d, btn: !!document.querySelector('[data-testid=restart]') }));
  results.restart = st.p === 'run' && st.d > 7 && !st.btn ? 'PASS' : `FAIL ${JSON.stringify(st)}`;
}
// D: U-turn spends a charge, same street pieces
{
  await setup({ left: true, straight: true, right: true }, 25, 1);
  const before = await ev(() => { const r = window.__runner; return { key: r.sim.seg.key, ch: r.sim.charges, ids: r.pieceIds().filter((i) => i.endsWith(':' + r.sim.seg.key)) }; });
  await page.mouse.click(195, 500); await page.mouse.click(195, 500);
  await page.waitForTimeout(150);
  const after = await ev(() => { const r = window.__runner; return { key: r.sim.seg.key, ch: r.sim.charges, ids: r.pieceIds().filter((i) => i.endsWith(':' + r.sim.seg.key)), h: r.sim.seg.heading }; });
  results.uturn = after.ch === before.ch - 1 && after.key === before.key && JSON.stringify(after.ids) === JSON.stringify(before.ids) && after.ids.length >= 3 ? 'PASS' : `FAIL ${JSON.stringify({ before, after })}`;
}
// Screenshots
await setup({ left: true, straight: true, right: true }, 12, 1, true);
await page.waitForTimeout(400); await freeze(true); await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/1-straight.png` }); await freeze(false);
await setup({ left: true, straight: true, right: true }, 48, 1);
await page.waitForTimeout(100); await freeze(true); await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/2-junction.png` }); await freeze(false);
await setup({ left: true, straight: true, right: true }, 79, 0);
await waitSim(() => window.__runner.sim.phase === 'arc', null, 3000);
await page.waitForTimeout(120); await freeze(true); await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/3-turn.png` }); await freeze(false);
{ // slide under an overhead obstacle
  const found = await ev(() => {
    const r = window.__runner; r.restart(); r.sim.obstacles = true;
    for (let k = 0; k < 400; k++) {
      const s = r.sim; const row = s.seg.rows.find((w) => (w.kind === 'awning' || w.kind === 'wires') && w.z > 20);
      if (row) { const lane = row.lanes[0]; s.teleport(s.seg.from, s.seg.heading, s.d, lane); const row2 = s.seg.rows.find((w) => w.kind === row.kind && w.z === row.z) || row; s.seg.rows.length = 0; s.seg.rows.push(row2); s.version++; s.d = 7 + row2.z - 1.6; s.slideT = 0.65; return row2.kind; }
      s.teleport(s.ahead, s.seg.heading, 10);
    }
    return null;
  });
  await page.waitForTimeout(30); await freeze(true); await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/4-slide.png` }); await freeze(false);
  results.slideShot = found || 'none found';
}
// 60 s scripted run with obstacles: random inputs, restart on crash
await ev(() => { window.__runner.restart(); window.__runner.sim.obstacles = true; });
let maxCalls = 0, crashes = 0, minFps = 999;
const acts = [[-80, 0], [80, 0], [0, -80], [0, 80]];
const t0 = Date.now();
while (Date.now() - t0 < LONG * 1000) {
  await page.waitForTimeout(700);
  const h = await ev(() => ({ calls: window.__runner && document.querySelector('[data-testid=hud]')?.textContent, p: window.__runner.sim.phase }));
  const m = /(\d+) dc/.exec(h.calls || ''); if (m) maxCalls = Math.max(maxCalls, +m[1]);
  const f = /(\d+) fps/.exec(h.calls || ''); if (f) minFps = Math.min(minFps, +f[1]);
  if (h.p === 'crashed') { crashes++; await page.click('[data-testid=restart]'); continue; }
  const a = acts[Math.floor(Math.random() * 4)]; await swipe(a[0], a[1]);
}
results.longRun = { seconds: LONG, crashes, maxCalls, minFps };
results.consoleErrors = errs;
console.log(JSON.stringify(results, null, 1));
await browser.close();
