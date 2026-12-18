# Asset credits

| Asset | Source | License |
|---|---|---|
| `public/assets/characters/courier_female.glb`, `courier_male.glb`, `clips.json` | Built procedurally in this repo by `tools/blender/build_courier.py` (Blender `bpy` 5.3, no third-party meshes, textures or mocap). Design follows `docs/ref/char-*-sheet.png`. | Project-owned |
| Compression | glTF-Transform CLI 4.5.1 (`resample`, `meshopt`) run via `npx` at build time | MIT (tool only, nothing bundled) |
| `public/assets/runner/kit_street.glb`, `kit_obstacles.glb`, `kit_pickups.glb`, `kit_atlas.png`, `sign_atlas.png`, `kit_manifest.json` | Built procedurally in this repo by `tools/blender/kit/*.py` (Blender 5.2 `bpy`, Pillow + NumPy, no third-party 3D meshes or textures). Design follows `docs/ref/art/kit-*.jpg` and `obs-*.jpg`. | Project-owned |
| `art-src/fonts/BeVietnamPro-Bold.ttf`, `BeVietnamPro-ExtraBold.ttf` | Be Vietnam Pro by Gabriel Lam, Tony Le, Vietanh Nguyen (Google Fonts, `https://github.com/google/fonts/tree/main/ofl/bevietnampro`), used to render Vietnamese shop signs in `sign_atlas.png` and the `2,0m` gate sign in `kit_atlas.png`. | SIL OFL 1.1 |
| `art-src/anim/UAL1_Standard.glb`, `UAL2_Standard.glb`, `LICENSE-UAL.txt` | Quaternius **Universal Animation Library 1 & 2** by @Quaternius (`https://quaternius.itch.io/universal-animation-library`, `https://quaternius.itch.io/universal-animation-library-2`), retargeted onto `CourierRig` by `tools/blender/anim/retarget.py` for `run`, `turn_lean`, `jog`, `idle`, `jump_start`, `air`, `land`, `toss`, `stumble`, `fall`, `cheer`, and `walk_phone` (`Walk_Loop` base + bpy arm/head/thumb layers). | CC0 1.0 Public Domain |
