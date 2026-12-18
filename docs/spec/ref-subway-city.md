# Reference: Subway Surfers City (owner's reference library, 2026-12-18; manager-read)
Sheets: `docs/ref/subway/*.png|jpg` (view through contact_sheet.py; Read is denied on docs/ref).

## Camera (from portrait frames, `camera-portrait-3up.jpg`) — the owner's #1 complaint
- Close and low: courier stands at ~75–85 % of screen height, about 1/7 of screen height tall; horizon at ~25–30 % from top.
- At the courier's depth the 3 lanes fill almost the whole screen width (sidewalks barely visible at the bottom); strong convergence (wide-ish FOV), camera pitched gently down (~15–20°), ~2.5–3 m above ground, ~4–5 m behind. Treat these as targets to match by frame comparison, not exact numbers.
- Run start: camera whips round from the front of the runner to behind.

## HUD
- Top band only: square yellow Pause (left), navy pill with multiplier + score (centre), navy coin pill (right). Live goals as small circular badges on the left edge, power-up timers stacked on the right edge. Centre ~70 % of the screen kept clear.
- Dark navy translucent pills + thick outlined white numerals separate HUD from the busy 3D scene.

## UI language (from the owner's breakdown file)
- Bottom 5-tab dock; big primary CTA (~50 % width, ~7–8 % height, bottom bevel that depresses on tap) floating above it.
- Heavy condensed ALL-CAPS display type with dark stroke + hard drop shadow; tabular numerals.
- Palette: surface blue #1472E8→#0B4DB3, navy #0E2244, action yellow #FFD000→#FFA800, confirm green #48C91C, XP purple #8C3BFF, energy cyan #12C4FF, hazard red #F0342C.
- Juice: pickup flash, count-up scores, milestone bar fill, sunburst reward pop, comic dust on crash.
- Diegetic wayfinding: coin trails and painted chevrons show the route in 3D.

## Obstacles and readability
- Few, big, bold hazards with a hazard colour code (red/white stripes for barriers, red-X train fronts); coin trails lead through safe lanes and over jumps.

## For Diliveri (adapt, do not copy)
- Keep our identity (kraft/delivery-gear, warm Vietnamese street) but borrow the structure: top-band HUD with dark pills, edge-stacked timers, chunky outlined numerals, big bevelled CTA, bottom dock, staged result screen, juice moments.
- Add a coin/tip trail (`tiền tip` coins) along safe lines as diegetic route guidance toward the next correct turn.
