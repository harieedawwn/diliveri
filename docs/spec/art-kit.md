# Art kit contract (Blender → GLB → runtime)

Target look = the concept sheets in `docs/ref/art/` (kit-*, obs-*). The in-game target frame is `kit-zoom-1c-ingame-street-view-9x16.jpg`. Style: chunky stylised shapes, bevelled edges, rich small details, warm late-afternoon light, hand-painted-looking colour. Never primitive untreated boxes.

## 1. Global rules
- Units 1 = 1 m, +Y up, front of every piece faces **+Z**, scale applied (1,1,1), no negative scale, transforms applied.
- Licences: only CC0 or CC-BY 4.0 sources (kitbashing is welcome: Quaternius Downtown City MegaKit CC0, Kenney kits CC0, kkyqr kits CC0, Poly Haven CC0 textures/HDRIs for baking). Never Synty, Unity Asset Store, Fab standard, Sketchfab standard, PhoBit, Quaternius QAL packs. Every third-party source goes into `assets/CREDITS.md` (name, author, URL, licence, what was used).
- **Reproducible**: every asset is built by a Python script in `tools/blender/kit/` (one file per family, shared `lib.py`), run headless with `bpy` (see `docs/spec/notes.md` for the working toolchain). Blender MCP is for looking, rendering and checking, not for unsaved one-off edits. Imported CC0 source files go in `art-src/` (committed; small).
- **One material for all static kit pieces**: `MI_Kit` using one shared `kit_atlas.png` 1024×1024 (flat colour swatches + vertical gradient strips: dark warm base → sunlit top). UVs of flat faces sit in swatch centres; walls/awnings stretch along gradient columns. Plus one `sign_atlas.png` 1024×1024 for shop signboards with **real Vietnamese shop names** rendered from Be Vietnam Pro (e.g. `Phở Bà Tư`, `Tạp hóa Minh Châu`, `Sửa xe Hùng`, `Cà phê Gió`, `Bánh mì 37`): short, plausible, no real brands.
- **Baked AO into vertex colours** (`COLOR_0`, Cycles bake, target Active Color Attribute): omni AO + slight darkening toward y = 0. Never bake directional sun (pieces get rotated).
- Bevel/weighted-normal look on hard edges (bevel 1–3 cm, 1–2 segments, then apply), so silhouettes catch light.
- Export glTF binary, then `npx -y @gltf-transform/cli@4.5.1 optimize <in> <out> --compress meshopt --texture-compress webp`.

## 2. Files to deliver (in `public/assets/runner/`)
| File | Contents (each module = one named mesh node at origin) |
|---|---|
| `kit_street.glb` | buildings, ground, junction, props |
| `kit_obstacles.glb` | 7 obstacles |
| `kit_pickups.glb` | 3 pickups |
| `kit_atlas.png`, `sign_atlas.png` | if not embedded |
| `kit_manifest.json` | per module: `name, family, footprint {w,d,h}, tris, sockets?, notes` |
| `courier_female.glb`, `courier_male.glb` | rebuilt with an added `slide` clip (see §6) |

## 3. Street geometry (must match `src/runner/config/tuning.ts`)
- Segment length 75 m between junction boxes; street width 14 m = 3 lanes × 3 m (lane centres x = −3, 0, +3) + 2.5 m sidewalk each side. Curb height 0.15 m. Building frontage line at x = ±7.0 m.
- Pivots: buildings at **bottom-front-centre on the frontage line** (front face on z = 0 local, building extends toward −Z); ground tiles at centre; props bottom-centre; obstacles bottom-centre of their lane footprint.
- **Frontage module width 5.0 m** (half modules 2.5 m). 75 m = 15 modules per side.

## 4. Module list (names exact)
| Name | Size w×d×h (m) | Tris max | Notes |
|---|---|---|---|
| `SHP_A` … `SHP_F` | 5 × 12 × 10–14 | 1,500 | 6 shophouse variants: rolling shutter ground floor, 2–3 floors, balconies + plants, grilles, AC units, roof (tiled / flat + water tank / antenna). Distinct colours and roof lines like `kit-modular-kit-overview-sheet` |
| `SHP_HALF_A`, `SHP_HALF_B` | 2.5 × 12 × 8–11 | 900 | narrow fillers |
| `ALLEY_GAP` | 2.5 × 12 × 4 | 300 | dark alley mouth with hanging wires |
| `SHP_CORNER` | 7 × 7 × 12 | 2,500 | wraps a junction corner (two frontages) |
| `WALL_CLOSED` | 14 × 1 × 10 | 800 | building frontage closing a street end (closed edge / T wall) |
| `CULDESAC_END` | 14 × 2 × 3 | 600 | end wall + red/white barrier + `Đường cụt` sign |
| `ROAD_15` | 14 × 15 | 400 | road + lane dashes + curbs + sidewalk tiles, tiles 5× per segment |
| `JUNCTION_X` | 14 × 14 | 400 | junction box, crosswalk stripes |
| `POLE_WIRES` | 1 × 1 × 9 | 600 | power pole + transformer boxes; wires hang toward ±Z between poles (sockets `wire_in`, `wire_out`) |
| `WIRE_SPAN` | 25 m catenary | 200 | bundle of 4–6 sagging wires, scaled in code |
| `LAMP`, `TREE_PLANTER`, `SCOOTERS_PARKED` (3 scooters), `PLANTS_POTS`, `STALL_SIDE` | ≤ 1 module | 600 each | sidewalk dressing |
| `LANTERN_STRING` | 14 m across street | 300 | red lanterns on a string (market stretches) |
| `AWNING_SIDE` | 5 × 2.5 | 200 | striped market awning attached to a facade |

## 5. Obstacles and pickups (see `docs/spec/runner.md` §8 hitboxes; sizes must fit them)
| Name | Footprint per lane | Height | Tris max | Look (from `obs-*` sheets) |
|---|---|---|---|---|
| `OBS_MANHOLE` | 2.6 × 2.6 | cones 0.7 | 1,200 | open manhole + broken asphalt ring + 4 cones + tape |
| `OBS_BARRIER` | 2.8 wide | 1.0 | 1,200 | yellow/black striped sawhorse with amber lamps |
| `OBS_AWNING` | 2.8 wide (1 lane), 5.8 (2 lanes) | bottom ≥ 1.2, top ~2.2 | 800 | blue/white striped tarp on 2 poles |
| `OBS_WIRES` | 2.8 / 5.8 wide | bottom ≥ 1.2 | 800 | sagging wires + laundry line between 2 poles |
| `OBS_CART` | 1.6 × 2.0 | 2.4 | 1,500 | fruit cart + tilted umbrella |
| `OBS_TRUCK` | 2.0 × 8.0 | 2.6 | 2,500 | light-blue/white mini flatbed, crates |
| `OBS_MOTO` | 0.8 × 2.0 | 1.8 | 2,000 | scooter + rider, headlight disc (emissive) |
| `PU_SHIELD`, `PU_FLASH`, `PU_SLOWMO` | 1.0 | float 1.0 | 600 | gold shield / gold bolt / teal hourglass; emissive rim; designed to spin |
Two-lane variants of awning/wires: separate meshes `_2L`. Low obstacles carry warm yellow/orange accents, overhead ones blue accents, full blockers are large and solid.

## 6. Courier `slide` clip
Add a `slide` action in `tools/blender/courier/anims.py` (+ pose data in `anim_poses.py`): feet-first baseball slide, body low (hips ~0.35 m), torso leaning back ~60°, front leg straight, back leg bent, one hand trailing near the ground, scarf/back-pack follow. 0.6 s, loop-holdable middle (frames marked in `clips.json`). Rebuild both variants with `build_courier.py` and keep every other clip unchanged.

## 7. Checks before delivering
- Render `docs/preview/kit-*.png`: each family on a grey background at 3/4 view (one sheet per family), plus `kit-street-test.png`: a 75 m street assembled from the modules seen from the in-game camera (behind the courier, ~3 m high, 9:16), next to `kit-zoom-1c-ingame-street-view-9x16.jpg`.
- No module over its tri cap; total for the test street ≤ 120k tris; no non-manifold holes visible from the street; no z-fighting at module seams; normals outward; nothing floating.

---
# Art kit v2 (2026-12-18)
## A. Courier animations from CC0 libraries
- Sources: Quaternius **Universal Animation Library 1 & 2** (itch.io, check the LICENSE file in the zip says CC0 and copy it to `art-src/anim/LICENSE-UAL.txt`), optionally KayKit animations (CC0). Never Mixamo, HY-Motion, SMPL, LAFAN1 or any non-CC0/CC-BY source.
- Retarget onto our courier rig with a deterministic headless bpy script `tools/blender/anim/retarget.py` (bone map file `bonemap.json`, quaternion-delta retarget, Blender 5 slotted actions, max 4 weights, `export_force_sampling=True`). Do not use the Rokoko add-on.
- Clips (keep these exact names, in-place, 30 fps): `run` (fast stylised sprint, arms pumping), `jog`, `idle`, `jump_start`, `air`, `land`, `slide` (feet-first, keep ours if UAL has none better), `turn_lean` (optional; code also leans), `carry_idle`, `toss` (overhand parcel throw, new), `stumble` (side graze, new), `fall` (crash, new), `cheer` (delivery done / results, new). Loop clips must loop without a pop. Write `stride_m` and `speed_mps` into `clips.json` for run/jog (measure foot contacts).
- Both variants rebuilt; every other clip unchanged; GLB size stays < 2.5 MB each.
- Check: a 4-view PNG sheet per clip at mid-cycle (`docs/preview/anim-v2-*.png`) and a short note on foot sliding.

## B. Obstacles v2 (bolder, Subway-readable) — replace in `kit_obstacles.glb`
- Bigger and bolder: each obstacle fills its lane width (2.6–2.8 m), thick silhouettes, hazard colour code: red/white stripes for barriers and gates, warm yellow for low, bright accents visible at 60 m. Same names and pivots as v1, same caps ×1.5.
- `OBS_WIRES` / `OBS_WIRES_2L` are removed. New `OBS_GATE` / `OBS_GATE_2L`: red/white striped steel height-limit gate of a construction diversion (two posts + overhead bar, `2,0m` sign), bottom of bar at 1.2 m, top ≤ 2.4 m.
- `OBS_TRUCK` length 5.7 m kept (code uses it). `OBS_MOTO` headlight disc stays emissive.
- New `COIN_TIP`: gold coin 0.5 m diameter with an embossed parcel icon, ≤ 120 tris, pivot centre, in `kit_pickups.glb`.
- Previews: `docs/preview/kit-obstacles-v2.png`, plus an in-game style frame with 3 obstacle rows.
