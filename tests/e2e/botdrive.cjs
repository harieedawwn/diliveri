// In-page driver (classic script): runs the bot inside the real app. Needs botcore.cjs loaded first (globalThis.__botStep).
// driveStart(K, extra): every animation frame run `extra` additional bot+sim steps (1/60 s each) on top of the scene's own step.
function driveStart(K, extra, kind) {
  const r = window.__runner, sim = r.sim, game = r.game;
  K.exitsOf = function () { return r.exitsOf(); };
  if (window.__drive) window.__drive.on = false;
  const st = { on: true, sim: 0, delivered: 0, crashes: 0, cancelled: 0, continues: 0, orders: [] };
  window.__drive = st;
  const step0 = sim.step.bind(sim);
  sim.step = function (dt) { st.sim += dt; step0(dt); };
  const deliver0 = sim.onDeliver, crash0 = sim.onCrash;
  sim.onDeliver = function () { st.delivered++; deliver0(); };
  sim.onCrash = function (x) { st.crashes++; crash0(x); };
  const paused = () => !!document.querySelector('[data-testid=pause-panel]');
  function frame() {
    if (!st.on) { sim.step = step0; sim.onDeliver = deliver0; sim.onCrash = crash0; return; }
    if (game.screen === 'main') { if (game.save.pending) { game.startPending(); st.continues++; } else game.startRun(kind || 'standard'); }
    else if (game.screen === 'run' && !paused()) {
      for (let k = 0; k <= extra; k++) {
        if (k > 0) { window.__botStep(sim, K); sim.step(1 / 60); game.tick(1 / 60); }
        else window.__botStep(sim, K);
        if (game.screen !== 'run') break;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return st;
}
window.__driveStart = driveStart;
