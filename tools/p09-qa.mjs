// P09 scripted check: node tools/p09-qa.mjs <url> <outDir> <w> <h>. Start -> deliver -> crash -> Tiếp tục đơn -> deliver, shop, overflow.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:3000/', OUT = process.argv[3] || '.';
const W = Number(process.argv[4] || 390), H = Number(process.argv[5] || 844), TAG = `${W}x${H}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errs = [], res = {};
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push(`${e.name}: ${e.message}`));
await page.goto(URL + '?seed=123', { waitUntil: 'load' });
await page.waitForFunction(() => window.__runner?.game, null, { timeout: 30000 });
await page.waitForTimeout(2500);
const shot = (n) => page.screenshot({ path: `${OUT}/${TAG}-${n}.png` });
const g = (fn, a) => page.evaluate(fn, a);
const overflow = (label) => g((label) => {
  const bad = [];
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page-scroll-x');
  for (const el of document.querySelectorAll('.rn-root button, .rn-root .dl-ticket, .rn-panel, .rn-strip, .rn-chip, .rn-actions')) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || el.scrollWidth > el.clientWidth + 1)) bad.push(`${el.className.toString().slice(0, 30)}:${Math.round(r.left)}-${Math.round(r.right)}/${Math.round(r.bottom)} sw${el.scrollWidth}>${el.clientWidth}`);
    if (el.tagName === 'BUTTON' && r.width && (r.height < 43.5)) bad.push(`small-tap:${el.textContent}:${Math.round(r.height)}`);
  }
  return bad.length ? `${label}: ${bad.join(' | ')}` : null;
}, label).then((b) => b && (res['overflow-' + label] = b));
await shot('1-main'); await overflow('main');
res.cash0 = await g(() => window.__runner.game.save.cash);
await page.getByTestId('run').click();
await page.waitForTimeout(1200); await shot('2-hud'); await overflow('hud');
await g(() => { window.__runner.game.delivered(); });
await page.waitForTimeout(500); await shot('3-delivered');
res.cashAfter1 = await g(() => window.__runner.game.save.cash); // expect 220
await g(() => { window.__runner.game.forceCrash('obstacle'); });
await page.waitForTimeout(300); await shot('4-crash');
await page.waitForSelector('[data-testid=pending-ticket]', { timeout: 4000 });
await page.waitForTimeout(300); await shot('5-pending'); await overflow('pending');
res.pending = await g(() => { const p = window.__runner.game.save.pending; return p && { tip: p.tip, used: p.continuesUsed }; });
await page.getByTestId('continue').click();
await page.waitForTimeout(600);
res.afterContinue = await g(() => { const r = window.__runner.game.run, s = window.__runner.sim; return { tip: r.tip, intact: r.intact, chain: r.chain, charges: s.charges, used: r.continuesUsed }; });
await g(() => { window.__runner.game.delivered(); });
res.cashAfter2 = await g(() => window.__runner.game.save.cash);
await g(() => { window.__runner.game.forceCrash('wall'); });
await page.waitForSelector('[data-testid=main]', { timeout: 4000 });
await page.getByTestId('new-order').click().catch(() => {});
await page.getByTestId('shop').click();
await page.waitForTimeout(300); await shot('6-shop'); await overflow('shop');
res.saveKeys = await g(() => Object.keys(JSON.parse(localStorage.getItem('diliveri.runner.v1'))).join(','));
res.errors = errs;
console.log(JSON.stringify(res, null, 1));
await browser.close();
