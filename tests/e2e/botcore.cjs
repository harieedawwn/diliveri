// Scripted courier bot (classic script: loaded by node via require, and injected into the page as-is).
// botStep(sim, K) steers by sim.seg.guide (core/router) and dodges by reading sim.seg.rows. No allocation limits here.
// Turns are swipe-turns (spec v2 §3): inside the turn window it swipes toward the route exit and changes no lanes.
// K = { entry, pitch, cls: {kind: 'low'|'overhead'|'full'}, motoSpeed, exitsOf(sim) -> {left, straight, right}, dropAhead?(sim) -> {lane, z} | null }
function botStep(sim, K) {
  if (sim.phase !== 'run' || sim.idle) return;
  const seg = sim.seg, z = sim.d - K.entry, v = sim.speed;
  const look = (v + K.motoSpeed) * 1.3 + 4;
  const blocked = [false, false, false];
  const lane = sim.laneA === sim.laneB ? sim.laneA : sim.laneB;
  let low = null, over = null;
  for (let k = 0; k < seg.rows.length; k++) {
    const r = seg.rows[k], dz = r.z - z;
    if (r.z + r.len < z - 1.5 || dz > look) continue;
    const cls = K.cls[r.kind];
    for (let a = 0; a < r.lanes.length; a++) {
      const l = r.lanes[a];
      if (cls === 'full') blocked[l] = true;
      else if (l === sim.laneNow || l === lane) {
        if (cls === 'low' && (!low || r.z < low.z)) low = r;
        if (cls === 'overhead' && (!over || r.z < over.z)) over = r;
      }
    }
  }
  const drop = K.dropAhead ? K.dropAhead(sim) : null; // { lane, z } of an undelivered drop on this street
  // U-turn when the destination is behind us (once per segment, only with charges); never past an undelivered drop
  if (seg.guide.move === 'back' && !(drop && drop.z > z - 5) && sim.charges > 0 && sim.turn === 'pending' && sim.pivotT <= 0 && sim.d > K.entry + 12 && sim.d < K.entry + 40) {
    sim.input('uturn');
    return;
  }
  // Swipe-turn: inside the obstacle-free turn window, swipe toward the route exit once; no lane changes there.
  const toC = sim.toCommit;
  if (sim.turn === 'pending' && toC >= 0 && toC <= sim.window && !seg.deadEnd) {
    const e = K.exitsOf(sim);
    let m = seg.guide.move;
    if (m !== 'left' && m !== 'right' && m !== 'straight') m = e.straight ? 'straight' : e.left ? 'left' : 'right'; // no route: avoid the wall
    if ((m === 'left' || m === 'right') && sim.armed !== m && !sim.turnBuffer) sim.input(m);
    if (low && !sim.airborne) {
      const t = (low.z + low.len / 2 - z) / Math.max(1, v);
      if (t <= 0.36 && t > -0.05) sim.input('jump');
    }
    return;
  }
  // Lane choice: dodge first, else the route lane when a junction is near.
  let want = lane;
  const gl = seg.guide.lane;
  const near = K.pitch - sim.d < 45;
  if (near && sim.turn === 'pending') {
    if (gl !== null) want = gl;
    else { // no routable guide lane (heading away, no U-turn charge): at least pick an exit that is not a wall
      const e = K.exitsOf(sim);
      want = e.straight ? 1 : e.left ? 0 : 2;
    }
  }
  if (drop && sim.turn === 'pending' && drop.z - z < 28 && drop.z - z > -3) want = drop.lane;
  if (blocked[want]) {
    const order = want === 1 ? [0, 2] : want === 0 ? [1, 2] : [1, 0];
    const alt = order.find((l) => !blocked[l]);
    if (alt !== undefined) want = alt;
  }
  if (blocked[lane] && !blocked[want] && want === lane) want = lane; // already safe
  if (sim.laneA === sim.laneB && want !== lane) {
    const next = lane + (want > lane ? 1 : -1);
    if (!blocked[next] || blocked[lane]) sim.input(next < lane ? 'left' : 'right');
  }
  if (low && !sim.airborne) {
    const t = (low.z + low.len / 2 - z) / Math.max(1, v + (low.moving ? K.motoSpeed : 0));
    if (t <= 0.36 && t > -0.05) sim.input('jump');
  }
  if (over && sim.slideT <= 0 && over.z - z < v * 0.1 + 0.8 && over.z + over.len - z > -0.5) sim.input('slide');
}
if (typeof module !== 'undefined') module.exports = { botStep };
if (typeof globalThis !== 'undefined') globalThis.__botStep = botStep;
