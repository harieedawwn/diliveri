# HISTORY (1 line per phase)
- P01–P05 (open-world era, archived in docs/phases/archive/, code in legacy/ from P06): infra + patch protocol, Blender GLB couriers, kraft UI, GLB anim integration, release. Branch `legacy-openworld`.
- P06 (2026-12-17): legacy moved to legacy/, pure core (grid, turns, router, orders, economy, spawner, collision, save) + tuning + 48 tests.
- P07 (2026-12-17): playable greybox slice — swipe/keys input, RunSim, pooled street pieces via art registry, turns by lane, U-turn, crash/restart, debug HUD, Playwright QA script.
- P08 (2026-12-17): street art kit replaces greybox — 8 shophouse frontages, junction/closed/cul-de-sac pieces, route cues, 7 obstacles, 3 pickups, drop point; ≤26 dc.
- P09: delivery loop (orders, tip, chain, continue, pickups), main/HUD/shop/pause UI, SFX, save, Vietnamese strings.
- P10 (2026-12-17): verify pass — headless bot (40 runs, per-frame invariants), 11 Playwright tests, perf 180 sim-s; fixed 8 bugs (guide to the order street, U-turn in cul-de-sac, blocked storage, tab hidden, arc U-turn buffer, tap-swipe-tap, moto clear).
- 2026-12-17 P11: drop zone (side lane, pillar, lit door, toss), feet-first slide pose, CODEMAP tool.
- 2026-12-17 P12: Blender art kit integrated (merged per-variant street pieces, kit obstacles/pickups, `slide` clip); fixed broken kit GLB export; ≤47 dc, ≤187k tris.
- P13 PARTIAL (2026-12-17): shared look shader patch (bend/fog/rim), sky dome, glow cards, lighting, hFov camera; taste pass + e2e + deploy remain.
