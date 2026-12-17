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
