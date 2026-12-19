# Diliveri Runner — locked spec (v1 / MVP)

Source: owner interview (Gemini GDD, 2026-12-17), edited by the tech lead. This file wins over the GDD.
All numbers live in `src/runner/config/tuning.ts` and are tunable; the values here are starting values.

## 1. Pitch
Portrait-first 3D endless runner through an infinite Vietnamese city grid. **Signature: lane = turn choice.** At an intersection, left lane turns left, center goes straight, right lane turns right. Dodging and route-finding fight for the same lane.

## 2. Core loop
1. **Main screen**: courier idles at a street corner (the node where the last run ended). Cash at top. Two kraft order tickets: Standard (near) and Hard (longer, cargo trait, more pay). Big **Chạy** button, small **Cửa hàng** button. If an order is pending after a crash: primary **Tiếp tục đơn**, secondary **Đơn mới**.
2. Tap Chạy → camera swings behind the courier, run starts (no loading screen). First 2.0 s: no obstacles.
3. Auto-run, dodge, steer through intersections by lane, grab pickups, U-turn when needed.
4. Reach the customer's drop point → auto parcel toss, ticket stamped, cash banked at once, next order (Standard) starts from the current street with no stop. Chain multiplier rises.
5. Crash → short stamp overlay (~0.8 s) → main screen. Cash from finished orders stays banked.

## 3. Controls
| Action | Phone | PC | Notes |
|---|---|---|---|
| Lane left / right | swipe left / right | A D / ← → | 1 lane per swipe, buffered during jump/slide. At an intersection the lane at the commit line decides the turn. |
| Jump | swipe up | W / ↑ / Space | cancels slide |
| Slide / fast-fall | swipe down | S / ↓ | in air: fast-fall into slide |
| U-turn | double-tap (2 taps < 250 ms, < 24 px drift each) | E / Shift | only on straight segments, not between commit line and turn end |
| Pause | top-right button | Esc / P | |
Single tap does nothing during a run. Swipe = ≥ 30 px travel within 300 ms; direction = dominant axis. Gesture is recognised on move (not on touchend) for low latency.

## 4. City grid (pure, deterministic)
- World seed is created once per save. Node `(i,j)` sits at world `(i*P, 0, j*P)`, pitch `P = L + W`, segment length `L = 75 m`, street width `W = 14 m` (3 lanes × 3 m + 2.5 m sidewalks). Lane centers: x = −3, 0, +3 relative to the segment axis.
- Edge between neighbouring nodes. **Avenues**: every edge on row `j % 4 == 0` or column `i % 4 == 0` is always open → the graph is always connected.
- Other edges: `baseOpen = hash(seed, edge) < 0.7`. Then **force open** an edge if either endpoint has fewer than 2 base-open edges (pick the endpoint's edge toward the nearest avenue). Every node therefore has ≥ 2 routable edges.
- **Cul-de-sac**: a non-avenue, base-open, non-forced edge becomes a cul-de-sac with p = 0.12. Its open end is chosen by hash. From the open end it looks like a normal street, with a red/white `Đường cụt` sign at the entrance and a wall at `L − 8 m`. From the other end the edge is closed (solid building frontage). Cul-de-sacs are never routable.
- Everything above is a pure function of `(seed, i, j)`, so running back down a street shows the same street.
- A node with exactly straight-through exits and nothing else renders as a plain street (no visible junction).

## 5. Turn resolution at the commit line (7 m before the node center)
Exits = open directions except back. Desired by lane: 0 → left, 1 → straight, 2 → right.
| Exits | Lane 0 | Lane 1 | Lane 2 |
|---|---|---|---|
| L + S + R | left | straight | right |
| L + R (T, stem) | left | **crash** (wall) | right |
| S + L | left | straight | straight |
| S + R | straight | straight | right |
| one exit (corner or straight) | follow it | follow it | follow it |
A cul-de-sac opening counts as an exit. After a turn the courier lands in lane 1 of the new street; the camera yaws 90° in 0.35 s. Turning arc ≈ 0.4 s, controls locked during the arc.

## 6. Route guidance
- Router = BFS on routable edges (cul-de-sacs excluded), limited to the bounding box of player node and destination node extended by 4 nodes (avenues guarantee a path inside it).
- 25 m before each junction: a painted road arrow in the best lane + an overhead sign showing the best exit. Tie-break: straight > left > right.
- If the player is heading away (best move is to turn back), a pulsing U-turn arrow shows at top-center.
- HUD distance = BFS path length in blocks (`4 khối`).
- No minimap in v1.

## 7. Orders and money
- Order = destination segment (edge), drop distance `s` along it (25–55 m), building side (left/right). **Drop zone** (changed 2026-12-17, owner feedback): a 10 m long glowing warm-yellow/white zone painted on the **side lane next to the customer's door** (lane 0 for a left-side door, lane 2 for right, relative to the travel direction), with a light pillar visible from the segment entrance and the customer's shop door lit. Delivery triggers only when the courier is in that lane inside the zone. Missing it = run past; U-turn to come back (tip keeps draining). From the segment entrance the HUD shows `Giao bên trái` / `Giao bên phải`. No obstacles in the drop lane within ±15 m of the zone, and the last row before it leaves the drop lane passable.
- Distance (BFS blocks) when the order is created: Standard 3–4, Hard 5–7 (+1 per chained order, cap 8).
- **Base pay**: Standard 100, Hard 180. Never lost.
- **Tip**: Standard 80, Hard 150, drains 3/s (Hot Food 6/s) down to 0. Slowmo freezes the drain.
- **Intact bonus** +40: no continue used and, for Fragile, no side-graze.
- **Chain multiplier** on the whole payout: ×1.0 → ×1.25 → ×1.5 → ×2.0 cap; resets on continue.
- Cargo traits v1: Standard; **Đồ nóng** (tip drain ×2); **Dễ vỡ** (side-graze = −40 tip and no intact bonus). Hard tickets carry a trait from order 3 on in chains.
- Scarf color shows the trait: Standard red-kraft, Hot orange (+ light steam if cheap), Fragile pale cyan.

## 8. Obstacles (7 kinds)
| Kind | Look | Avoid | Hitbox class |
|---|---|---|---|
| `manhole` Nắp cống / ổ gà | dark hole + orange cones, 1–2 lanes | jump or lane | low (top 0.3 m, kills only on ground) |
| `barrier` Rào công trình | waist-high yellow/black sawhorse, 1–2 lanes | jump or lane | low (top 1.0 m) |
| `awning` Bạt chợ / biển thấp | striped tarp or sign across 1–2 lanes | slide or lane | overhead (bottom 1.1 m) |
| `wires` Dây điện / dây phơi | sagging wires at head height, 1–2 lanes | slide or lane | overhead (bottom 1.1 m) |
| `cart` Xe đẩy hàng rong | tall cart + umbrella, 1 lane | lane | full |
| `truck` Xe tải nhỏ đậu | long blue/white mini-truck, 1 lane, 8 m long | lane | full |
| `moto` Xe máy ngược chiều | scooter with headlight, 1 lane, moves toward player 6 m/s | lane | full, moving |
Player: standing height 1.7 m, slide height 0.8 m (0.65 s), jump apex 1.6 m, airtime 0.7 s at base speed.

**Spawner** (runs when a segment is entered; seeded by `hash(seed, edge, direction, visitCount)` so tests are deterministic):
- Rows along the segment, gap in time ≥ 0.9 s at current speed (min 12 m).
- Every row leaves ≥ 1 passable lane; consecutive rows keep a passable lane path that is reachable with ≤ 1 lane change per 0.3 s.
- First 15 m after a turn: empty. Last 10 m before the commit line: empty. The last row before the commit line leaves the **route lane** passable (free, jumpable or slideable).
- A `moto` row has no other row within 25 m.
- U-turn: clear the current segment and respawn rows from 20 m ahead in the new direction.

**Collision**: head-on with a full obstacle, a low obstacle while not airborne high enough, an overhead obstacle while not sliding, a T-stem wall, or a cul-de-sac wall → crash. **Side-graze** (lane change into an occupied slot): bounce back to the previous lane, camera shake, −15 tip; a second graze within 1.5 s → crash.

## 9. Speed and difficulty
- Speed: 12 m/s at run start, 14 m/s from order 2, ramps linearly toward a 20 m/s cap over ~3 min of run time.
- Order 1: mostly `+` and corners, 1-lane obstacles. Order 2+: T-stems, 2-lane rows near junctions, `moto`. Order 3+: cul-de-sacs off wrong turns more likely (p 0.12 → 0.2), jump/slide combos near commit lines, traits.
- Hard ticket starts at the order-2 difficulty.

## 10. U-turn
Charges: max 2, start with 2, +1 per 2 junctions passed. Cost: 1 charge + speed −20 % for 1.5 s. 0.6 s invulnerable during the 180° pivot (~0.35 s camera swing). With 0 charges the double-tap does nothing (pips flash).

## 11. Pickups (auto on touch, one row slot, never on a crash-only line)
| Pickup | Effect (tier 0) | Upgrade (tiers 1/2/3, price 250/600/1200) |
|---|---|---|
| **Khiên** | absorbs 1 crash: obstacle knocked away, 1.0 s invulnerable; expires after 15 s | duration 20/25/30 s |
| **Flash** | 1.6× speed, phase through everything, 4.0 s; at the next junction auto-moves to the route lane; 1.0 s grace after | 5/6/7 s |
| **Slowmo** | world and runner at 55 % speed for 5.0 s, tip drain frozen | 6.5/8/10 s |
Spawn: ~1 pickup per 2 segments, never two active of the same kind.

## 12. Crash and continue
- Crash → order saved as pending, ticket stamped **Hàng móp**.
- **Tiếp tục đơn**: spawn at the last junction passed (or the order's start node), lane 1, facing the street the player had entered; 2.0 s obstacle-free; tip × 0.5; intact bonus lost; chain resets to ×1.0; pickups cleared; U-turn charges = 1; base pay kept.
- Max 2 continues per order; a 3rd crash cancels it and deals fresh tickets.
- **Đơn mới** drops the pending order (no penalty beyond losing it).

## 13. Shop (MVP)
Pickup upgrades (§11) and the second courier (500). Couriers: female and male GLBs from `public/assets/characters/`; one unlocked at start (female), chosen on the main screen.

## 14. Save (localStorage, key `diliveri.runner.v1`, versioned)
`{ v, seed, cash, upgrades: {shield, flash, slowmo}, couriers: {owned[], selected}, lastNode, lastHeading, pending?: {order, tip, continuesUsed, respawnNode, respawnHeading}, best: {chain, runCash, delivered} }`. Corrupt or missing → fresh save; never throw.

## 15. Tech
- Same stack (Vite, React 19, R3F, three, zustand). New code in `src/runner/`; the old open-world game moves to `legacy/` (kept for its vehicles, worlds, cargo code; excluded from build and tests).
- `core/` is pure TS with no three.js imports: grid, router, turns, spawner, collision, economy, orders, save. Every module has tests.
- Rendering: pooled segment/junction pieces around the player only (current segment, next junction, its exits to the first 30 m, previous junction for U-turns). Fog hides the cut. No floating origin needed (< 10 km per run).
- Phone budget: ≤ 120 draw calls, ≤ 200k triangles, DPR cap 1.75, one directional light, shadow only for the courier (blob or small shadow map). 60 fps target on a mid Android in portrait.
- Animation: GLB clips `run`, `jump_start`, `air`, `land`, `idle`, `carry_idle`, `turn_lean`. Slide = a real feet-first slide (body low, leaning back, legs forward, dust), not a squash. Interim: procedural whole-body pose; final: a `slide` clip added to the GLBs by the art pipeline.
- Character, materials and UI tokens are reused from the old code (`src/character/**`, `src/styles/**`, `materials.ts`, `audio/sound.ts`).

## 16. Later (not MVP)
Districts (night market, riverfront, overpasses), time-of-day, near-miss bonus, shortcut alleys, crossing traffic, weather, vehicles as pickups/rides (bicycle = 1-hit armor, van = plough + multi-order, gravboots, wings, moto, mech), remaining cargo traits (restless, float-leak, keep-moving, weight-shift), cosmetics, higher-tier tickets, stats stamp-book, minimap, real slide clip.

---
# v2 changes (2026-12-18, owner playtest + research round 2). These OVERRIDE the sections they name.
Sources: `docs/spec/ref-subway-city.md`, research summary in `docs/spec/notes.md` ("research round 2").

## §3/§5 Turning: Hybrid swipe-turn (replaces lane = turn)
- **Turn window**: the last `max(18 m, speed × 1.1 s)` before the commit line. The spawner keeps it free of obstacles (it already starts the empty zone 10 m before the commit line; extend it to the window).
- Inside the window a swipe toward an open exit **turns** (from any lane). A swipe toward a side with no exit is a normal lane change. Jump/slide still work.
- **Pre-arm (owner's idea)**: up to 60 m before the commit line, if the courier is already in the edge lane next to an open exit and swipes toward it again, the turn is armed: a road blinker/arrow on that side lights up, no curb stumble. Swiping the other way disarms it.
- No input: go straight if straight is open. Corner (single exit): follow it automatically. T-stem (no straight): no input = crash into the wall (Temple Run rule) — the wall, `Ngã ba` sign and arrows must be visible from the window start.
- One turn per junction; a swipe during jump/slide inside the window is buffered and applied on landing if still in the window.
- **Turn motion**: quarter-circle arc that keeps the lane (left lane stays left lane); radius by lane; courier yaw leads, camera yaw trails with a critically damped spring (~0.3 s), 3–5° roll into the turn, no hard control lock beyond the arc itself (≤ 0.35 s at base speed, shorter at speed). No snapping.

## §4 City variety
Junction mix the courier actually meets on random walks (measured by a test over ≥ 2,000 junction passes): `+` 40–50 %, T (any orientation) 15–25 %, corner 8–15 %, plain straight-through (no junction, longer street) 15–25 %, cul-de-sac openings ≤ 6 %. Never the same T orientation twice in a row on one walk is not required, but the same junction type should not repeat more than 3 times in a row in > 90 % of walks.

## §6 Navigation UI
- **Turn card** (Google-Maps style, top centre under the HUD band): big arrow + distance (`Rẽ phải · 120 m`, `Đi thẳng`, `Quay đầu`), next turn chained small underneath when < 1 block apart. Updates at each junction.
- **Minimap**: small (~22 % of screen width, rounded square), heading-up, 2D canvas (no WebGL), shows street lines within ~1.5 blocks, bold route line with dark casing, courier arrow at centre-bottom, destination flag pinned to the rim when out of range, cul-de-sacs as X. Zoom out slightly with speed.
- **Press-and-hold** the minimap: it grows to ~65 % width showing ~4 blocks; world time slows to 0.65× while held, auto-closes after 4 s or on release. Multi-touch: the minimap pointer is isolated (never becomes a swipe) while other fingers keep swiping.
- Setting: minimap at top-left (default) or bottom-left. Saved.
- In-world: road arrows in the turn window + blinker on pre-arm (existing guides stay).

## §8 Obstacles: patterns, not random
- Rows come from a hand-authored **pattern library** (data file): each pattern spans 15–40 m, lists rows (lane occupancy + kind), has a difficulty tag (1–5) and a speed range. A segment = breather → 1–3 patterns → breather → turn window. After a delivery, a continue or a graze: a breather pattern first.
- Spacing in reaction time: gap between rows ≥ speed × 0.7 s (≥ 0.55 s from order 4). Max 2 lanes fully blocked per row. Passability validator (existing property tests) runs on every pattern and every composed segment.
- **Forgiving hitboxes**: courier collider 80 % of the lane width, shifted back; low obstacles trimmed 10 cm at the top; overhead clearance +10 cm.
- **Tip coins** (`xu tip`, +1 cash each, tunable): trails along the safe line through patterns and toward the route lane before the turn window (diegetic route guidance). Magnetic pull 1 m.
- `wires` (laundry line across the road) is removed; replaced by `gate` = red/white height-limit gate of a construction diversion (overhead, slide), 1–2 lanes.

## §13 Couriers
Both couriers free from the start; picker on the main screen; selection saved.

## Camera (new)
Match the Subway Surfers City portrait framing (`docs/ref/subway/camera-portrait-3up.jpg`): courier at ~78 % of screen height and ~1/7 of screen height tall, horizon ~25–30 % from top, 3 lanes nearly fill the width at the courier's depth. Camera Y does not bounce on normal jumps (small damped dip on slide only); lateral lane follow damped; small FOV kick with speed and during Flash. Keep the horizontal-FOV derivation.

## Animation (new)
All clip changes through one `safeCrossFade` (enabled, weight 1, effective time scale, reset time) with 0.08–0.15 s fades; mixer delta clamped to 0.1 s; run playback rate synced to speed from the clip's stride (≤ 10 % foot slide, switch jog/run/sprint tiers instead of over-scaling); post-mixer procedural spine lean into lane changes and turns and squash/stretch on jump/land (do not use `makeClipAdditive`, three r187 bug #35287); landing → run blends without a pop.

---
# v3 changes (2026-12-18, owner playtest #2). These OVERRIDE earlier sections.

## Camera: close chase cam, not a flycam
The P16 camera (height 8, back 9.5, hFov 28) reads as a telephoto drone. Owner wants it close to the courier like the in-run mockup `docs/ref/ui/hud.jpg` and `docs/preview/kit-obstacles-ingame-v2.png`.
- Start values: camera ~2.6 m above the road, ~4.2 m behind the courier, looking at a point ~1.3 m high, ~8 m ahead; vertical FOV ~64° (keep the horizontal-FOV derivation but as a MINIMUM hFov ~42°, vertical cap 72°). Hard limits: height ≤ 3.5 m, distance ≤ 6 m.
- Courier centre at ~72–78 % of screen height and ~1/5–1/6 of screen height tall; the buildings rise on both sides; horizon ~30–38 % from top. Edge-lane courier stays fully on screen (damped lateral follow ~0.7).
- Tune by putting our frame next to `docs/ref/ui/hud.jpg` on one contact sheet at 390×844 and 360×800.

## UI: follow the Gemini mockups (`docs/ref/ui/*.jpg`)
Target = `main.jpg`, `hud.jpg`, `delivered-receipt.jpg`, `upgrades.jpg`, `courier-picker.jpg`: navy translucent pills, warm-yellow bevelled CTA, mint confirm, kraft receipts, chunky outlined condensed display type, bottom 5-tab dock (ĐƠN · NHÂN VẬT · CHẠY · NÂNG CẤP · CÀI ĐẶT), turn card + square minimap top-left, power-up timers on the right edge. Copy their layout and style; keep our real data.
**Rejected wording** (owner: cringe): no `TÉ RỒI`, no `HÀNG MÓP`, no "thua", no exclamations or mascot speech anywhere. `crash-REJECTED-wording.jpg` is kept only as a layout counter-example. Text stays plain and short.

## End of run = money count, nothing else
When the run ends (crash with no Khiên):
1. Courier plays `fall`; the world slows to a stop over ~0.6 s; HUD fades out (0.3 s).
2. A money line appears in the screen centre (cash icon + number, no title word): first the wallet **before** this run (e.g. `12.500đ`), then below it `+82.500đ` (earned this run) slides in.
3. After ~0.5 s the `+` amount travels up into the wallet and the wallet counts up to the new total (~0.9 s, ease-out, tabular digits, tick sound). If nothing was earned, skip steps 2–3.
4. The money line then moves up into its top-right wallet slot while the main screen fades/slides in underneath (~0.6 s).
5. A pending order shows on the main screen as a normal ticket with "Còn N lượt" and the buttons `Tiếp tục đơn` / `Đơn mới`. No stamp, no penalty headline; the penalties still apply silently (tip × 0.5 etc.).
Delivery during a run: small `Đã giao` stamp + `+X đ` toast near the top (~1.4 s), never stops the run. The full receipt (`delivered-receipt.jpg`) is a tap-to-open detail from the main screen's last-run line, not a blocking screen.

## Motion rules (owner: "làm chậm thôi")
UI transitions 300–600 ms, ease-out (enter) / ease-in (exit), staggered 60–90 ms; count-ups 700–1200 ms; no snaps, no instant screen swaps, no bounce over 6 %. Reduced-motion: crossfades only.

---
# v4 changes (2026-12-18, owner playtest #3). These OVERRIDE earlier sections.

## Rule: no hand-drawn 2D in code
Claude never draws illustrations, icons, logos or ticket art with code (SVG paths, canvas, CSS shapes). All 2D art comes as image assets from the Gemini asset kit (`public/assets/ui/`, see `docs/spec/ui-kit.md`). Code only lays out, animates and styles (colours, spacing, type). Existing hand-made SVG icons (`ui/icons.tsx`) and the 2D courier cards are removed when the kit arrives.

## Controls (bugs + tolerance)
- Swipes and arrow keys must ALWAYS change lane / turn / jump / slide. Today they often do nothing (owner, phone and PC). Prove with Playwright using REAL input (CDP touch swipes + `keyboard.press`), not the sim hook.
- Turn tolerance: a swipe toward an exit counts if it lands anywhere from the window start until **0.15 s after** the commit line (late grace), from any lane, also mid lane-change. Never require being centred in a lane.
- U-turn: hidden cooldown 1.2 s after any U-turn or turn; a double-tap during cooldown is buffered once (fires when it ends) instead of being lost. If a U-turn cannot happen (arc, window, no charge), the pips/turn card show it.
- U-turn keeps the world: rows, pickups and coins of the current and previous segments keep their state (taken stays taken, untouched stays). Only moving `moto`s are removed, and rows within 20 m ahead after the pivot are cleared. Segments the courier revisits restore their saved state instead of respawning.

## Rules
- **No continue.** A crash ends the run; the active order is lost. Remove `Tiếp tục đơn`, `Còn N lượt`, the pending order, continue penalties and their save fields (migration drops them).
- Main screen primary button `BẮT ĐẦU`. Pressing it opens the order choice (2 tickets: Đơn thường / Đơn khó); choosing one starts the run. Chained orders inside a run continue as before.
- Couriers: male = **Evan**, female = **Navy**.

## World streaming (no pop-in)
Nothing may appear suddenly inside the clear view. Pool and spawn ahead: the next junction, all its exits' full segments and their next junctions; spawn obstacle rows, coins and pickups for those segments when they enter the pool, not when the courier enters them. Fog end sits just inside the pool edge, and any piece entering the pool inside the fog-clear range fades in over 0.35 s. The drop-zone light pillar is visible from 2 blocks away.

## Road look
Remove the big solid white rectangles on the road near junctions (route arrow shaft / stop bars) — owner: ugly. Road markings: thinner, slightly worn off-white, dashed lane lines, crosswalks kept but softer. Route arrows become soft glowing chevrons painted on the target lane (not blocks).

## UI direction v2 (replaces the Subway-like look of v3)
Owner: current UI looks like old mobile slop; black-outlined font is ugly; do not chase Subway Surfers. New direction: modern, warm, clean.
- Type: **Be Vietnam Pro** only (OFL, full Vietnamese): display 800/900 with tight tracking, body 500/600, tabular numerals. No text strokes/outlines, no hard drop shadows; depth from soft shadows and surfaces.
- Palette: cream surfaces `#FFF6E8`, ink `#2B2118`, tangerine primary `#FF7A3D`, deep teal `#1F6F6B`, butter `#FFD36E`, tomato `#E8452C` (warnings only), dark scrim `#1B1410` @ 55 % for overlays on the 3D scene.
- Shapes: 18–24 px radii, 1.5 px hairline borders in ink @ 12 %, soft layered shadows; primary button tangerine with a subtle top highlight, pressed = 2 px down.
- Icons, logo, ticket art, upgrade art: from the Gemini kit only.
- Motion rules from v3 stay (300–600 ms, eased, staggered).

## Menu scenes (3D, not 2D)
- **Main screen**: the courier walks slowly on the right lane looking at a phone (`walk_phone` clip + phone prop), turns at some corners (walking), while the camera cuts every 6–9 s between 3 framings: (a) behind-medium (like gameplay but lower), (b) front-medium waiting ahead as the courier walks in, (c) side tracking medium. No extreme close-ups (AI-made 3D shows flaws up close): keep the courier ≥ 1/3 of screen height max. Cuts are hard cuts with a 0.25 s fade; no cuts while a menu panel animates.
- **Character select**: same street, camera lowered (~1.2 m) and closer; both 3D couriers stand on the road; the selected one stands centre-front in its pose clip, the other steps back/aside slightly dimmed; switching swaps them with a short walk/turn and camera ease. Evan: `pose_evan` (one hand in pocket, relaxed, waves). Navy: `pose_navy` (arms crossed, chin slightly up, looks at the camera, happy arc eyes via `eyes_happy` morph). Names as plain text plates from the UI kit.

---
# v5 changes (2026-12-19, owner playtest #4). These OVERRIDE earlier sections.

## Turning: lane-based again (owner's rule)
- A swipe toward an exit TURNS only if the courier is already in the edge lane on that side (lane 0 for left, lane 2 for right) — or is mid lane-change INTO that lane — inside the window (+0.15 s late grace). From the middle lane, a swipe right is always a lane change; reaching the right lane and swiping right again turns. "Two swipes from the middle."
- Pre-arm, buffering, cooldowns, T-stem and corner rules stay. The spawner keeps both edge lanes free in the turn window so the turning lane is never blocked.
- **No markers on the road** for swipes or turns: remove blinkers, chevrons, painted arrows and any lane highlight. Guidance lives only in the turn card + minimap.

## Text on screen
No centre pop-ups during a run (remove `Giao bên trái/phải`, `Quay đầu đi`, and similar). The only run texts: HUD pills, turn card, delivery toast (`stamp_delivered` + `+X đ`).
Turn card: no words. Icon (`turn_*`) with the distance number in green UNDER the icon (`60 m`); when the next action is farther than 150 m the number shows `…`.
`stamp_delivered`: display it stretched horizontally ~1.15× (AI art leans tall).

## Drop zone (replaces the light pillar)
A glowing ground decal flush on the road surface (no z-fighting from far: polygon offset / slight lift + depth bias, fades in by distance), moderate brightness, plus a soft light veil that rises ~1.5–2 m above it and fades to zero — never a beam into the sky. Distance awareness comes from the turn card and minimap, not a beacon.

## Obstacles: intelligent placement
- **Set pieces with context** (authored, then chosen by seeded weighted random):
  - construction: `barrier` + `gate` + `manhole` cluster, cones, one open lane that shifts;
  - market stretch (only on segments with market dressing): `cart`s on the outer lanes next to the sidewalk, awnings, never two carts side by side unless the pattern is "market jam" with the third lane open;
  - parked: `truck` only in an edge lane, never two trucks overlapping in z;
  - traffic: `moto` alone in its lane with 25 m clearance, headlight visible from far.
- **Per-kind rules** (data table in `core/patterns/rules.ts`, validated by tests): minimum z-gap to the same kind (barrier/gate 18 m, cart 12 m unless "market jam", truck 30 m), max same kind per row (barrier 1 unless 2-lane variant, cart 2 only in "market jam"), forbidden neighbours (gate directly after gate, truck beside cart), kinds allowed per difficulty, kinds allowed per segment theme.
- Rhythm: breather → 1–3 set pieces → breather; difficulty ramps by speed and order index.
- **Every kind must collide** as its hitbox class: `moto` moves toward the courier and crashes them on contact (unless Khiên/Flash); trucks, carts, barriers, gates, manholes all tested in e2e with real input.

## Slowmo
Slowmo no longer slows the world. It only pauses the tip-drain bar (tip does not drop) for its duration; the bar shows a frozen/paused look.

## Loading
One clean loading screen at start (kit logo + thin progress bar on the cream background): preload in parallel the street/obstacle/pickup GLBs, the selected courier, UI kit, fonts; the other courier loads in the background afterwards. Show the main screen only when everything it needs is ready (no pieces appearing one by one). Target ≤ 3 s on a warm cache, ≤ 6 s on 4G; never block on the second courier.

## Menu fixes
- `walk_phone`: the left arm sticks out sideways; bring it in to a relaxed swing close to the body (post-mixer bone correction for the menu clip; a Blender fix can come later).
- Picker: both couriers stay on their own marks; the CAMERA moves to the chosen one (~0.9 s ease-in-out) at a gentle 3/4 angle (20–30° off front, slightly below eye level), not head-on; no walking to the centre.

---
# v6 changes (2026-12-19): platform shell, graphics tiers, permanent performance guard
Research: `docs/spec/notes.md` "research round 3 — mobile perf & Zalo". These OVERRIDE earlier sections.

## Platform shell (Zalo first)
- Zalo/Facebook open links in Android System WebView / iOS WKWebView: no orientation lock anywhere there, no Fullscreen API on iOS, unreliable on Android WebView. Zalo Mini App is NOT an option (Zalo bans standalone games). So fullscreen and portrait lock are progressive enhancements:
  - Viewport: `width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover`; `html, body { height: 100dvh; overflow: hidden; touch-action: none }`; HUD padded with `env(safe-area-inset-*)`.
  - **First tap** (loading-screen tap or `BẮT ĐẦU`): synchronously `requestFullscreen({navigationUI:'hide'})` when `document.fullscreenEnabled`, then `screen.orientation.lock('portrait-primary')` inside its `.then`, all errors swallowed. Re-request on every `BẮT ĐẦU` if fullscreen was left. If fullscreen exits mid-run → pause + small "Tiếp tục" button.
  - A fullscreen toggle button (Settings + pause panel) shown only when `document.fullscreenEnabled`.
  - Landscape on a touch device (`(orientation: landscape) and (pointer: coarse)` or `screen.orientation.type` landscape) → full-viewport "Xoay dọc để chơi" overlay (kit-styled, no hand-drawn art: text + the phone emoji is NOT allowed; use plain text) and the run pauses.
  - In-app browser detected (`/zalo/i`, `FBAN|FBAV|FB_IAB|Messenger`): a dismissible one-line banner on the main screen: "Mở bằng Chrome/Safari (bấm ••• góc trên) để toàn màn hình và mượt hơn". Never auto-redirect.
  - iOS Safari (not standalone): after the first run, a dismissible hint "Thêm vào màn hình chính để chơi toàn màn hình". Web manifest `display: standalone`, `orientation: portrait-primary`, kit icon.
- Robustness: one shared AudioContext resumed synchronously in the first tap (`navigator.audioSession.type='playback'` when available); pause loop + audio on `visibilitychange`/`pagehide`; `webglcontextlost` → preventDefault, save, show "Chạm để tải lại"; all storage access already try/catch.
- Service worker (vite-plugin-pwa, generateSW, autoUpdate): CacheFirst for hashed JS/GLB/WASM/fonts/ui images, NetworkFirst for index.html; works in Chrome/Android WebView; harmless where unsupported.

## Graphics tiers: Tự động · Thấp · Trung bình · Cao (Settings "Đồ họa")
| Knob | Thấp | Trung bình | Cao |
|---|---|---|---|
| DPR cap | 1.0 | 1.5 | 2.0 |
| antialias (context flag) | off | off | on |
| gl flags | alpha false, stencil false, preserveDrawingBuffer false (all tiers) | | |
| precision | mediump (visual check; fallback highp) | highp | highp |
| powerPreference | default | high-performance | high-performance |
| courier shadow | blob decal (no shadow map) | PCFShadowMap 512, tight frustum | PCFShadowMap 1024 if budget allows, else 512 |
| fog / camera far / pool depth | ~0.65× | ~0.85× | 1.0× |
| decorative props (scooters, plants, lanterns, awnings) | ~40 % | ~75 % | 100 % |
| glow cards | gameplay only (pickups, drop zone, moto headlight) | near + reduced | full |
| street material | MeshLambert | MeshLambert far / Standard near | current |
| texture filtering | bilinear mips, aniso 1 | bilinear, road aniso 2 | trilinear, road aniso 4 |
| frame cap | 30 fps | 60 (auto 30 on thermal ratchet / iOS Low Power) | 60 |
| inactive courier mixer | paused | paused | paused |
Gameplay (obstacles, hitboxes, speeds) is identical on every tier. Knobs live in `config/gfxTiers.ts` (one table); code reads only the table.
- **Auto** (default): seed from self-hosted `@pmndrs/detect-gpu` benchmarks (BLOCKLISTED/tier 0–1 → Thấp, 2 → Trung bình, 3 → Cao, FALLBACK/failed → Trung bình), capped at Trung bình inside Zalo/FB WebViews; 500 ms rAF cadence probe at boot (≈33 ms cadence → treat as 30 Hz capped, don't downgrade for it). Runtime governor: ignore first 30 frames; rolling frame-time buffer (typed array, no allocations); sustained slow frames → step down live knobs immediately (glow → props/fog → shadow); DPR and context flags change only between runs; at most one upgrade between runs after a clean run; once throttled in a session, no auto-upgrade (thermal ratchet). Cache the settled auto tier per build version.
- Manual choice disables the governor and is saved. Context-creation flags (antialias, precision, powerPreference) apply after a reload; the Settings row says "áp dụng khi mở lại game".
- Menus: render on demand where nothing moves; never render when hidden.

## DOM UI over WebGL
No `backdrop-filter` in run HUD; HUD values updated by transient subscriptions writing `textContent` (no React re-render per frame); `contain: layout style paint` on HUD pills; transitions only on transform/opacity; no permanent `will-change`; unmount closed panels.

## Performance guard (forever)
- `perf-budgets.json` (committed) with per-tier ceilings for draw calls, triangles, textures, geometries, programs; JS heap; restart-leak deltas (0 geometries/textures, heap growth ≤ 20 %); bundle (entry JS gz, total JS gz, total GLB MB). Values come from a measured baseline + small headroom, never invented.
- `?perf=1` exposes `window.__DILIVERI_PERF__` (snapshot, waitFrames, restartRun, setTier).
- `npm run perf:check` = build + size-limit + `gltf-transform inspect` gate + Playwright `tests/perf-guard.spec.ts` (Chromium `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, 390×844, each tier, 3 restart cycles, CDP heap after forced GC). SwiftShader FPS is NOT a metric; only counts/leaks/heap/size.
- Runs in CI (GitHub Actions) on every push, and the verify step runs it before every commit. Raising a budget needs a one-line reason in the commit message and in `perf-budgets.json` `"notes"`.
