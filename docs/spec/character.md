# Courier character spec (P02)

Visual contract: `docs/ref/char-{female,male}-sheet.png`, `char-*-face.png`.
Build: `python tools/blender/build_courier.py --variant female|male` (bpy; setup in `docs/spec/notes.md`).
Everything is generated from code in `tools/blender/courier/` — no hand steps, no third-party assets.

## Files
| File | Content |
|---|---|
| `public/assets/characters/courier_female.glb` | skinned mesh `Courier`, mesh `Wings`, armature `CourierRig`, 10 clips |
| `public/assets/characters/courier_male.glb` | same layout, male variant |
| `public/assets/characters/clips.json` | clip frames/duration/loop, gait stride + speed, per-variant file size and tris |

GLBs use `EXT_meshopt_compression`, `KHR_mesh_quantization`, `EXT_texture_webp`, `KHR_materials_emissive_strength` → the loader needs `MeshoptDecoder`.

## Size and orientation
- glTF Y up, character faces **+Z**, origin between the feet on the ground.
- Height to cap top ≈ **1.53 m**; eye line ≈ 1.30 m; hips ≈ 0.73 m; ≈ 5 heads tall.
- Rest pose: A-pose (arms 52° below horizontal). Clips are in-place (no root motion).

## Meshes and materials
| Mesh | Material(s) | Notes |
|---|---|---|
| `Courier` | `CourierAtlas` (one 2048² atlas: base colour with light AO, ORM = AO/roughness/metal, tangent normal with woven-fabric detail) | body, parka layers, piping, scarf, hair, cap, boots, pack, straps (+ satchel, belt, buns, bows on the female) |
| `Courier` | `GlowEye`, `GlowStar` | emissive, no texture (eyes, scarf stars) |
| `Wings` | `WingGlow` (vertex colour + alpha, `BLEND`, double-sided) | **separate mesh: hide by default, show in glide mode** |

Triangles: `Courier` 29 834 (female) / 27 194 (male), `Wings` 3 584. GLB ≈ 1.81 MB / 1.74 MB (atlas WebP q82). Exact numbers in `clips.json`.

## Bones (glTF names; `.` replaced by `_` for three.js)
`root` → `hips` → `spine` → `chest` → `neck` → `head`
Arms: `shoulder_L|R` → `upper_arm_*` → `forearm_*` → `hand_*`
Legs: `thigh_L|R` → `shin_*` → `foot_*` → `toe_*`
Secondary: `scarf_01`…`scarf_05` (tail chain from `neck`), `pack` (backpack, from `chest`), `wing_L|R` (from `chest`).
Female only: `bun_L|R` (from `head`), `satchel` (from `hips`).
Bone local axes: Y along the bone, Z toward the character's front (feet/toes: Z up). Positive X rotation = pitch forward.
Weights are procedural (distance to bone segments over per-part bone lists, max 3 influences).

## Clips (30 fps)
| Clip | Frames | Loop | Notes |
|---|---|---|---|
| `idle` | 72 | yes | breathing, weight shift, head drift |
| `walk` | 32 | yes | contact/down/passing/up key poses, hip bob + twist, counter-swing arms |
| `jog` | 24 | yes | |
| `run` | 18 | yes | forward lean, flight phase, scarf streams back |
| `turn_lean` | 18 | yes | run cycle leaning to the character's **left**; mirror for right turns |
| `jump_start` | 12 | no | crouch → launch |
| `air` | 24 | yes | tucked legs, arms out |
| `land` | 16 | no | impact crouch → recover to idle |
| `carry_idle` | 72 | yes | arms forward holding a parcel |
| `glide` | 48 | yes | arms spread, trailing legs, wing bones flap; show `Wings` |

`clips.json` → `stride_m` (metres per full cycle = two steps) and `speed_mps` for `walk`, `jog`, `run`, `turn_lean`, plus `contact_frames` (L heel strike at 0, R at half). P04 scales playback rate by `actualSpeed / speed_mps` to lock the feet.

## Legacy
`src/character/CourierRig.ts` (procedural courier) stays in place and remains what the game renders until P04 swaps to the GLB behind a flag.
