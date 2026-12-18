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
