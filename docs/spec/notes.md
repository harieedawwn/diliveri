# Notes — character pipeline (P02)

## Toolchain that works (cloud container, Linux x86_64, Python 3.13)
- `bpy` from PyPI (Blender 5.3 as a Python module). `apt-get install blender` was not needed.
  ```bash
  python3.13 -m venv ~/.venv-bpy
  ~/.venv-bpy/bin/pip install bpy==5.3.0 pillow
  ~/.venv-bpy/bin/python tools/blender/build_courier.py --variant female
  ~/.venv-bpy/bin/python tools/blender/build_courier.py --variant male
  ```
  The wheel matches the interpreter version (cp313 here); use the Python version the wheel exists for.
- Rendering and baking use **Cycles CPU**. EEVEE does not start headless in the container (no GPU/EGL).
- Compression: `npx -y @gltf-transform/cli@4.5.1` (`resample`, then `meshopt`). Needs Node 22 + network to the npm registry the first time. Nothing is added to `package.json`.
- Full build per variant ≈ 4.5 min on 4 CPU cores (bake ≈ 3 min, previews ≈ 1 min). `--quick` renders geometry only in ~15 s; `--no-render` skips previews; `--samples N` sets preview samples.

## Gotchas
- Blender 5 actions are slotted; `keyframe_insert` on a freshly assigned action creates the slot, and the glTF exporter (`export_animation_mode="ACTIONS"`) picks every action up. Actions are kept with `use_fake_user`.
- three.js `PropertyBinding` strips `.` from node names, so bones are **created** with `_` (`hand_L`). Renaming bones just before export does not work: the actions keep the old F-curve paths and the exported clips come out as the rest pose.
- Glow parts (eyes, scarf stars) are separate un-textured emissive materials (`GlowEye`, `GlowStar`, `KHR_materials_emissive_strength`); the wings are a separate mesh `Wings` with material `WingGlow` (vertex colour `COLOR_0` with alpha, `BLEND`).
- The atlas AO bake is noisy at low samples; it is box-blurred before packing because noise costs WebP bytes.
- Runtime needs `MeshoptDecoder` on the `GLTFLoader` (`three/examples/jsm/libs/meshopt_decoder.module.js`) and WebP support (all target browsers have it).

# Notes — runner art & rendering research (Gemini Deep Research, 2026-12-17; tech-lead filtered)
- Look recipe (Subway Surfers / Temple Run 2 postmortems): no real-time lighting tricks beyond 1 hemisphere + 1 directional; one shared palette/gradient atlas; baked vertex-colour AO; additive glow cards (1 InstancedMesh, AdditiveBlending, depthWrite false) for lanterns/headlights/pickups; fog as colour grading; mild curved-world bend in ONE shared `onBeforeCompile` (set `customProgramCacheKey`, pad bounds or disable frustum culling on bent pieces, no sideways bend). No post-processing on mobile; ACES tone mapping + sRGB only.
- Optional: toon ramp (3×1 DataTexture, NearestFilter, no mipmaps) + Fresnel rim; inverted-hull outlines only on courier/obstacles/pickups.
- Draw calls: pre-merge road per segment; one InstancedMesh per repeated module type. Avoid BatchedMesh default culling/sorting (CPU cost) unless > ~50 unique types.
- Compression: meshopt + WebP while texture VRAM is small (< ~30 MiB); KTX2 only beyond that. Couriers too (meshopt supports animation).
- Portrait camera: a fixed 60° vertical FOV gives a very narrow horizontal FOV on 20:9 phones; derive FOV from a target horizontal FOV.
- Facebook in-app browser: left-to-right edge swipe can close the page — keep swipe handling `preventDefault` + `touch-action: none` and test in-app. iOS 26.x web haptics are not available; do not rely on them.
- Licences: CC0 / CC-BY 4.0 only in this public repo (details: docs/spec/art-kit.md §1).
- UNVERIFIED in the report (do not rely on): exact benchmark ms figures, per-pack tri counts.

# Art kit build notes (2026-12-17)

## Build pipeline
- Atlases: `python tools/blender/kit/atlas.py` (system Python 3.14 + Pillow 13 + NumPy; renders `public/assets/runner/kit_atlas.png` and `sign_atlas.png` 1024×1024 using `art-src/fonts/BeVietnamPro-*.ttf`).
- Geometry, AO bake (`COLOR_0`, Cycles CPU 16 samples + gentle y=0 warm grounding), glTF export, `gltf-transform optimize --compress meshopt --texture-compress webp`, manifest (`kit_manifest.json`), and §7 previews (`docs/preview/kit-*.png`):
  `blender --background --python tools/blender/kit/build_all.py` (Blender 5.2.2 LTS).
- Exported GLB sizes: `kit_street.glb` **392.3 KB** (23 meshes), `kit_obstacles.glb` **133.7 KB** (9 meshes), `kit_pickups.glb` **37.5 KB** (3 meshes) — **563.5 KB** total.
- Full 75 m test street (`docs/preview/kit-street-test.png`): **43,434 tris** (cap ≤ 120,000).

## Module triangle counts (35 / 35 under cap)
| Module | Pack | Tris | Cap | Status |
|---|---|---:|---:|---|
| `SHP_A` | `kit_street.glb` | 1,492 | 1,500 | OK |
| `SHP_B` | `kit_street.glb` | 1,486 | 1,500 | OK |
| `SHP_C` | `kit_street.glb` | 1,014 | 1,500 | OK |
| `SHP_D` | `kit_street.glb` | 1,180 | 1,500 | OK |
| `SHP_E` | `kit_street.glb` | 1,070 | 1,500 | OK |
| `SHP_F` | `kit_street.glb` | 808 | 1,500 | OK |
| `SHP_HALF_A` | `kit_street.glb` | 636 | 900 | OK |
| `SHP_HALF_B` | `kit_street.glb` | 578 | 900 | OK |
| `ALLEY_GAP` | `kit_street.glb` | 156 | 300 | OK |
| `SHP_CORNER` | `kit_street.glb` | 1,594 | 2,500 | OK |
| `WALL_CLOSED` | `kit_street.glb` | 702 | 800 | OK |
| `CULDESAC_END` | `kit_street.glb` | 270 | 600 | OK |
| `ROAD_15` | `kit_street.glb` | 144 | 400 | OK |
| `JUNCTION_X` | `kit_street.glb` | 196 | 400 | OK |
| `POLE_WIRES` | `kit_street.glb` | 450 | 600 | OK |
| `WIRE_SPAN` | `kit_street.glb` | 160 | 200 | OK |
| `LAMP` | `kit_street.glb` | 126 | 600 | OK |
| `TREE_PLANTER` | `kit_street.glb` | 224 | 600 | OK |
| `SCOOTERS_PARKED` | `kit_street.glb` | 372 | 600 | OK |
| `PLANTS_POTS` | `kit_street.glb` | 140 | 600 | OK |
| `STALL_SIDE` | `kit_street.glb` | 184 | 600 | OK |
| `LANTERN_STRING` | `kit_street.glb` | 254 | 300 | OK |
| `AWNING_SIDE` | `kit_street.glb` | 40 | 200 | OK |
| `OBS_MANHOLE` | `kit_obstacles.glb` | 584 | 1,200 | OK |
| `OBS_BARRIER` | `kit_obstacles.glb` | 372 | 1,200 | OK |
| `OBS_AWNING` | `kit_obstacles.glb` | 292 | 800 | OK |
| `OBS_AWNING_2L` | `kit_obstacles.glb` | 292 | 800 | OK |
| `OBS_WIRES` | `kit_obstacles.glb` | 344 | 800 | OK |
| `OBS_WIRES_2L` | `kit_obstacles.glb` | 380 | 800 | OK |
| `OBS_CART` | `kit_obstacles.glb` | 540 | 1,500 | OK |
| `OBS_TRUCK` | `kit_obstacles.glb` | 968 | 2,500 | OK |
| `OBS_MOTO` | `kit_obstacles.glb` | 700 | 2,000 | OK |
| `PU_SHIELD` | `kit_pickups.glb` | 84 | 600 | OK |
| `PU_FLASH` | `kit_pickups.glb` | 48 | 600 | OK |
| `PU_SLOWMO` | `kit_pickups.glb` | 336 | 600 | OK |

## Gotchas
- `bmesh.ops.bevel` replaces the original cube faces with new shrunken faces that are NOT listed in `ret["faces"]`; snapshot `before = set(bm.faces)` before `create_cube` and diff `bm.faces` after `bevel` so every face gets UVs.
- Blender's glTF importer sets `rotation_mode = 'QUATERNION'` on imported armatures; set `rotation_mode = 'XYZ'` before assigning `rotation_euler`.
- Blender 5.2 bundled Python does not ship `PIL`; keep `PIL` imports inside texture-generation functions in `atlas.py` so UV lookup helpers remain importable inside Blender.
- Static street kit pieces use `MI_Kit` (+ `MI_Sign` on signboards); emissive accents on `OBS_BARRIER` (amber lamps), `OBS_MOTO` (headlight disc), and `PU_*` (glowing trims) use separate un-textured emissive materials (`KHR_materials_emissive_strength`).
- Courier `slide` clip added in `tools/blender/courier/anim_poses.py` + `anims.py`: 0.6 s (18 frames @ 30 fps), `"hold_frames": [4, 14]` in `public/assets/characters/clips.json`; all other clips kept unchanged.

# Notes — research round 2 (Deep Research PDF + Grok, 2026-12-18; manager-filtered)
- No public exact camera/turn constants exist for Subway Surfers / Temple Run 2; tune by frame comparison with `docs/ref/subway/`.
- Turning: pure edge-lane-only fails when the edge lane is blocked; pure any-lane fails when dodges near junctions trigger turns → hybrid: obstacle-free turn window + any-lane swipe inside it + edge-lane pre-arm (Crazy Taxi City Rush and Temple Run 2 precedents).
- Portrait FOV: derive vertical FOV from a target horizontal FOV, cap vertical at ~70°, pull back with aspect instead of widening further.
- three r187: `AnimationUtils.makeClipAdditive` distorts CUBICSPLINE quaternion tracks (issue #35287) → do procedural lean after `mixer.update()`. Clamp mixer delta (≤ 0.1 s); always set enabled/weight/timeScale/time before `crossFadeTo`; `THREE.Clock` is deprecated since r183 (use R3F delta or `THREE.Timer`).
- Animation sources safe for a public repo: Quaternius Universal Animation Library 1 & 2 (CC0, in-place clips), KayKit animations (CC0). Not allowed: Mixamo raw files, Tencent HY-Motion (regional bans), SMPL, LAFAN1. Retarget with headless bpy scripts (Rokoko add-on is broken on Blender 5.x).
- Minimap: heading-up rotation, speed-scaled zoom, destination pinned to the rim, route line with casing, shape-coded icons; hold-to-enlarge with slight slow motion and pointer isolation.
- Obstacles: author in reaction time, forgiving hitboxes (Canabalt rule), breathers after events, a passability validator.
- Grok/X: no official SYBO/Imangi technical posts; only indie three.js clones (low value).

# Art kit v2 build notes (2026-12-18)

## A. Courier animations (CC0 retarget)
- **Sources:** Quaternius Universal Animation Library 1 & 2 (CC0 1.0 Public Domain, verified `License.txt` inside both itch.io Standard zips, copied to `art-src/anim/LICENSE-UAL.txt`; in-place GLBs stored in `art-src/anim/UAL1_Standard.glb` and `UAL2_Standard.glb`).
- **Pipeline:** `tools/blender/anim/bonemap.json` + `tools/blender/anim/retarget.py`, invoked automatically by `tools/blender/courier/anims.py` during `build_courier.py --variant female|male`. World-space quaternion-delta retargeting with automatic T-pose → A-pose rest alignment for arms (`upper_arm`, `forearm`, `hand`), leg-ratio hips translation scaling, constant-offset cycle ground clamping (`SOLE_Z_REST = 0.024 m`), and procedural scarf/pack/satchel/bun follow-through.
- **Clips (15 total, 30 fps, in-place):**
  - Retargeted (11): `run` (`Sprint_Loop`, 18f, `stride_m: 4.4088`, `speed_mps: 7.348`, **foot slide 3.07%**, +5° forward lean, +13° head look-ahead, 1.12× athletic punch), `turn_lean` (`Sprint_Loop` + −12° bank), `jog` (`Jog_Fwd_Loop`, 24f, `stride_m: 4.1229`, `speed_mps: 5.154`, **foot slide 0.94%**), `idle` (`Idle_Loop`, 60f), `jump_start` (`Jump_Start [0..14]`, 12f), `air` (`Jump_Loop [0..30]`, 24f), `land` (`Jump_Land [0..28]`, 16f), `toss` (`OverhandThrow [0..36]`, 24f), `stumble` (`Hit_Chest`, 14f), `fall` (`Death01`, 36f), `cheer` (`Yes [0..48]`, 36f).
  - Kept procedural (4): `slide` (feet-first baseball slide, `hold_frames: [4, 14]`; cleaner than UAL2 `Slide_Loop` which clips the flared coat at `pelvis z = 0.048 m`), `carry_idle` (exact parcel hand placement), `glide` (custom wings), `walk`.
- **Exported GLB sizes (meshopt + WebP, cap < 2.5 MB):** `courier_female.glb` **2.06 MB** (2,058,624 B), `courier_male.glb` **1.94 MB** (1,938,436 B).
- **Previews:** `docs/preview/anim-v2-*.png` (4-view mid-cycle + 4-phase side strips, plus `anim-v2-run-compare.png` v1 vs v2).

## B. Obstacles v2, OBS_GATE & COIN_TIP
- **Atlases:** regenerated `kit_atlas.png` (`python tools/blender/kit/atlas.py`) with higher-contrast red/white (`#E62C24`/`#F8F4EC`) and yellow/black (`#FFD01A`/`#201D1B`) hazard swatches plus a new `"height_sign_2m"` (`2,0m`) road-sign swatch rendered with `BeVietnamPro-ExtraBold.ttf` so `OBS_GATE` keeps the single `MI_Kit` draw call.
- **Changes (`kit_obstacles.glb` 181.6 KB, 9 meshes; `kit_pickups.glb` 46.6 KB, 4 meshes; `kit_street.glb` 455.6 KB, 23 meshes — 36/36 modules under cap):**
  - Removed `OBS_WIRES` / `OBS_WIRES_2L`; added `OBS_GATE` (536 / 1,200 tris) and `OBS_GATE_2L` (628 / 1,200 tris): red/white steel height-limit gate, bottom bar at 1.25 m, top ≤ 2.40 m, `2,0m` sign front & back, red top beacons.
  - Bolder lane-filling silhouettes on `OBS_MANHOLE` (684 tris), `OBS_BARRIER` (580 tris, red/white + yellow cap + amber lamps), `OBS_AWNING` / `_2L` (368 tris), `OBS_CART` (680 tris), `OBS_TRUCK` (1,068 tris, 5.7 m length preserved + red/white bumpers), `OBS_MOTO` (700 tris, emissive headlight + orange delivery box).
  - Added `COIN_TIP` (116 / 120 tris, 0.50 m diameter gold coin with embossed parcel icon, pivot at centre) in `kit_pickups.glb`.
- **Previews:** `docs/preview/kit-obstacles-v2.png`, `docs/preview/kit-pickups-v2.png`, `docs/preview/kit-obstacles-ingame-v2.png` (3 obstacle rows + tip coin trail + courier, 38,258 tris total).

## Gotchas (v2)
- Never set `src_arm.hide_viewport = True` on an imported source armature in headless Blender 5.2: the depsgraph skips evaluating hidden armatures on `frame_set()`, causing all retargeted frames to read the rest pose. Keep `hide_render = True` and hide only the source mesh.
- `import_scene.gltf` pushes all actions onto NLA tracks with `use_nla = True`; always disable `use_nla = False` and assign `animation_data.action_slot = act.slots[0]` (Blender 5 slotted actions) when switching actions in headless scripts.
- `KitBuilder.box(..., mode="sign")` does not match a UV branch in `lib._assign_uv_box`; use `mode="swatch"` with `atlas.swatch_uv("height_sign_2m", pad=0.02)` so the full `2,0m` sign maps cleanly onto the front/back faces.
- On fast 18-frame sprints, a tight 3.5 cm stance threshold can capture only 1 ground frame per foot; `_measure_gait` uses a 7.5 cm threshold with a central-difference fallback so `stride_m` and `foot_slide_pct` stay accurate.

# Art kit v3 build notes (2026-12-19)

## Summary & deliverables (for P22 menu scenes)
- Rebuilt both couriers via `tools/blender/build_courier.py` (Blender 5.2.2 LTS, Cycles 48-sample 2048 atlas bake, `gltf-transform` resample + meshopt + WebP). All 15 existing clips kept unchanged (same names, durations, sources, and gait metrics).
- **Character names** (names only; filenames unchanged): male = **Evan** (`courier_male.glb`), female = **Navy** (`courier_female.glb`).
- **Exported GLBs (both < 2.5 MB cap):**
  - `courier_female.glb` (Navy): **2,176,544 B (2.18 MB)**, `tris: 39,218`, `wing_tris: 4,800`, `phone_tris: 260`, 17 clips (`pose_navy` + `walk_phone` + 15 existing).
  - `courier_male.glb` (Evan): **2,050,756 B (2.05 MB)**, `tris: 34,516`, `wing_tris: 4,800`, `phone_tris: 260`, 17 clips (`pose_evan` + `walk_phone` + 15 existing).
- **New clips (30 fps, in-place loops, metadata merged in `public/assets/characters/clips.json`):**
  - `walk_phone` (both, **72 f / 2.4 s**, `cycles: 2` of CC0 `UAL1_Standard.glb:Walk_Loop`, `stride_m: 1.8315`, `speed_mps: 0.763`): relaxed slow walk with right arm holding `PROP_PHONE` at chest height via 2-bone analytical IK, head/neck pitched down ~22° toward the screen, subtle double thumb tap (`thumb_R` bone added under `hand_R` at `t ≈ 0.24, 0.68` + 3.5° wrist dip), and softened left arm swing (55%). Note: `_measure_gait` reports `foot_slide_pct: 22.52%` on `Walk_Loop` because the 7.5 cm sprint stance threshold includes slow walk heel-strike/toe-off rollover frames; visual side-strip check shows grounded stance feet.
  - `pose_evan` (Evan only, **180 f / 6.0 s**): relaxed stance with weight on left leg, left hand tucked cleanly inside the front-left coat pocket welt, right hand giving a warm casual diagonal wave once per loop (`t = 0.42..0.82`) then resting.
  - `pose_navy` (Navy only, **180 f / 6.0 s**): wide confident A-frame stance with flat planted boots (`±11.5°` thigh abduction, counter-rolled ankles), arms crossed neatly over chest (right forearm in front with glove on left bicep, left forearm behind with glove resting on upper-front right bicep — zero sticking out or interpenetration across 4 views), chin lifted ~9° facing straight at camera (`+Z` in glTF / `-Y` in Blender), gentle 6 s weight shift.
- **`PROP_PHONE` node:** separate mesh node (`260` tris: rounded dark slate chassis `PhoneBody` + soft dark-teal emissive screen `PhoneScreen` + upper UI card accent `PhoneAccent`), parented directly to `hand_R` (`parent_type='BONE'`). Hidden by default in Blender (`hide_render = True`); core glTF 2.0 has no node `visible` property, so P22 should hide `PROP_PHONE` on load (`obj.visible = false`, same pattern as `Wings` in `GltfCourierRig.ts`) and show it during `walk_phone`.
- **`eyes_happy` morph target (shape key on `Courier`):** eyes are real geometry (horizontal loft, 90 verts / eye, `EyeMat`), so `eyes_happy` exports as a native glTF morph target (`targetNames: ["eyes_happy"]`, **default weight `0.0`**). `0` = normal rounded ovals; `1` = plump solid smiling half-dome eyes with a gentle upward curved bottom edge (matching the owner's reference).
- **Previews:** `docs/preview/anim-v3-walk_phone-female.png`, `anim-v3-walk_phone-male.png`, `anim-v3-pose_evan.png`, `anim-v3-pose_navy.png`, `anim-v3-eyes_happy.png` (4 views + front menu framing at 1.2 m height / 2.5 m distance + phase strips + close-ups).

## Owner feedback & design notes incorporated (v3)
- **Full wrap-around mask (`parts_face.py`):** replaced the front-only mask patch (which left a black jagged gap along the jaw/neck from side and 3/4 views) with a closed 360° lower-face cloth mask wrapping seamlessly around the jaw and nape, tucked cleanly underneath the hair (`off = 0.0012..0.0022` behind hair locks/`hair_back`, side/back top raised to `1.258` to close the ear-arch notch and hide the charcoal ear triangles). No hair noclip.
- **Lower eyes (`parts_head.py`):** lowered eye centerline slightly (`z = 1.275 -> 1.266`) so both normal oval eyes and `eyes_happy` sit snugger right above the curved top edge of the mask.
- **Navy `pose_navy` reference match (`menu_clips.py`):** wide A-frame leg stance with flat boot soles; crossed arms matching owner's photo (both gloves resting cleanly on opposite biceps without sticking out past the arm silhouettes); plump filled dome `eyes_happy` shape (not thin lines).
- **Evan proportions & natural wave (`parts_body.py`, `parts_coat.py`, `menu_clips.py`):** scaled Evan's gloved hands `1.24×` and trimmed his cuff flare (`bell 1.08 -> 1.02`, `cr 1.16 -> 1.10`) so hands match his broader body proportionally; tapered the hidden upper-thigh rings inside his coat (`th*0.78..0.88`) to stop a hip vertex poking through his right coat skirt; rebuilt Evan's wave so the upper arm hugs closer beside the torso with a softly lowered elbow and natural inward diagonal forearm angle near head height (matching owner's reference photo instead of a stiff robotic 90° L-shape).
- **Note for P22 / future work:** `eye` morph targets survive `mods.finish` (skip `apply_all` when `nosub` and no modifiers), `join()`, `bake_atlas()`, `export_scene.gltf(export_morph=True)`, and `gltf-transform resample/meshopt`. Blender 5.2 defaults newly added shape keys to `value = 1.0`, so `parts_head.py` explicitly resets `sk.value = 0.0`. `GltfCourierRig.ts` ignores unknown bones (`thumb_R`) safely. Keep `tools/blender/.bake/` uncommitted.
- **walk_phone left arm fix (2026-12-19):** replaced the A-pose-slerp + `-6° Y` flare in `tools/blender/courier/menu_clips.py` (`_pose_walk_phone_left_arm`) with a relaxed straight-hanging left arm (no sideways flare, zero wrist twist, `shoulder_L` tracking chest delta, `elbow` bend `10.6°–14.5°`, `±12°` swing opposite the left leg; `14.5°` abduction on Navy / `16.0°` on Evan so cuff and hand stay clear of the flared coat hem even at worst phase `f=28`, zero strap clipping). Rebuilt both GLBs (`courier_female.glb` 2,174,292 B, `courier_male.glb` 2,048,520 B) with `build_courier.py`; numeric GLB diff vs previous confirmed `0.00000°` / `0.000000 m` change on all 16 other clips and all non-left-arm bones of `walk_phone`. Note: the post-mixer left-arm code correction in `scene/menu` can now be removed.

# Notes — research round 3: mobile perf & Zalo (Gemini DR PDF, 2026-12-19; manager-filtered)
- Zalo = Android System WebView / iOS WKWebView (UA contains "Zalo"). Orientation lock: none in WebViews or iOS. Fullscreen: none on iOS; Android WebView only if the host implements it (unknown for Zalo). Zalo Mini App bans standalone games → not an option. Never auto-redirect out of Zalo; offer a dismissible "open in Chrome/Safari" banner.
- iOS WKWebView: no service workers; storage isolated from Safari; ITP may wipe storage after 7 days without interaction. Android WebView: storage isolated from Chrome.
- WebView memory kills are silent (white screen/reload): keep VRAM low, dispose properly incl. `skeleton.dispose()`, handle `webglcontextlost`.
- R3F defaults (alpha true, antialias true, shadows → deprecated PCFSoftShadowMap in r187) are costly; set alpha/stencil false, `shadows="percentage"`, gate AA by tier.
- Biggest wins in order: DPR cap → blob shadow on low → no AA on low/med → fog/pool depth + InstancedMesh.count culling (InstancedMesh frustumCulled is false by default) → glow-card overdraw → bilinear mips + road-only anisotropy → mediump on low → 30 fps cap.
- detect-gpu (@pmndrs/detect-gpu) benchmark data froze Dec 2025; self-host its JSON; FALLBACK → medium; Safari reports "Apple GPU". No PressureObserver on mobile; EXT_disjoint_timer_query < 3 % on mobile. Use a frame-time governor with hysteresis; change DPR only between runs (mid-run change can flash black frames).
- iOS Low Power Mode caps rAF at 30 fps → detect via cadence, don't downgrade quality for it.
- r186/r187 `Timer.update(time)` can produce negative delta after tab resume → use `update()` with no args and clamp dt ≤ 0.0333.
- WebP saves download but not VRAM; KTX2 saves VRAM 4–8×. Only switch if measured texture VRAM is large (our atlases are 1024 → measure first).
- GitHub Pages: max-age=600, ETag reset per deploy, no gzip for .glb; Workbox CacheFirst helps repeat visits on Android.
- CI: headless Chromium needs `--enable-unsafe-swiftshader` (Chrome 137+); use renderer.info counts + CDP `Performance.getMetrics` heap after `HeapProfiler.collectGarbage`; never SwiftShader FPS.
- DOM over WebGL: no backdrop-filter in-run, no animated box-shadow, transient HUD updates, `contain`.
- UNVERIFIED in the report: exact Zalo RAM caps, Zalo-vs-Chrome FPS, decor % per tier, deviceMemory thresholds → calibrate on real phones.
