# AGENTS.md — Diliveri playbook (for Antigravity/Gemini, Claude Code, any AI)

## Product
Diliveri: stylized 3D delivery game in a late-afternoon city. You are a courier; scarf = diegetic status UI. Tiers: foot → bike → moto → van → gravboots → mech → bio-wings. **All in-game text is Vietnamese with full diacritics**, voice rules in `docs/bible.md` (short, dry, calm; banned-phrase list there). Code, comments, docs for AIs: English.

## Stack & commands
Vite 8 · React 19 · @react-three/fiber 9 · drei · three 0.187 · zustand · Tailwind 4 · TypeScript. Node 22, **npm** (package-lock.json).
| Command | Use |
|---|---|
| `npm ci` / `npm i` | install |
| `npm run dev` | dev server :3000 (`?dev=1` = sandbox, all tiers unlocked) |
| `npm run lint` | `tsc --noEmit` |
| `npm test` | node:test via tsx (`tools/test-skip.txt` lists known-red files owned by a phase) |
| `npm run build` | production build to `dist/` (`BASE_PATH=/diliveri/` for Pages) |
| `npm run patch:base` / `npm run patch:make -- <name>` | patch protocol (below) |

## Code map (src/)
- `main.tsx`, `App.tsx` — entry, screen routing, canvas mount
- `game/` — `store.ts` zustand state · `rules.ts` scoring/results · `progression.ts` via `config/` · `save.ts` localStorage+migration · `devMode.ts` sandbox · `input.ts` keys/touch · `GameScene.tsx` main per-frame loop
- `locomotion/` — one file per vehicle/body (`foot, bike, moto, van, gravboots, mech, flight, twoWheeler`) + `types.ts`, tests beside
- `cargo/` — cargo tag behaviours (`fragile, restless, tempSpike, floatLeak, keepMoving, weightShift`), `incidents.ts`, `gear.ts`
- `character/` — `CourierRig.ts` procedural courier (legacy; GLB replaces it in P04), `VehicleRigs.ts`, `VanRig.ts`, `MechExoFrame.ts`, `geometry.ts`, `textures.ts`
- `fx/` — `CameraRig.tsx`, `ScarfRibbon.ts`, `SpeedLines.ts`, `DustParticles.ts`, `MechJetFX.ts`, `SkateTrail.ts`, `PostEffects.tsx`
- `world/` — district/zone scenes (`Neighbourhood, RiversideDistrict, VanZones, ElevatedSkateZone, MountainWindZone, FlightTestZone`), `*Data.ts` layout data, `collision.ts`, `materials.ts`, `SkyAndLights.tsx`, `WorldBackdrop.tsx`, `WorldZoneManager.tsx`
- `ui/` — `StartScreen, HUD, MapModal, OrderAppModal, PackingModal, UpgradeModal, ResultModal, PauseModal, TouchControls, DevModePanel, DebugOverlay`
- `config/` — `tuning.ts` all gameplay/feel numbers · `progression.ts` tiers, upgrades, prices
- `content/vi.ts` — all Vietnamese strings · `audio/sound.ts` — WebAudio synth
- `docs/` — `STATE.md` current features · `bible.md` voice · `DESIGN.md` UI tokens (P03) · `spec/character.md` (P02) · `phases/P0x.md` work plan · `ref/` reference images · `preview/` screenshots

## Architecture rules
- Small single-purpose files, **≤300 lines**; split before they grow. Prefer new file + registry line over editing a giant file.
- Numbers live in `src/config/`, text in `src/content/vi.ts`, layout data in `*Data.ts`. No magic numbers in components.
- Registries over switch ladders (vehicles, outfits `src/character/models.ts`, orders).
- No secrets, no API keys, no network calls at runtime. The build must work with zero env vars.
- Logic gets a test next to it (`foo.ts` → `foo.test.ts`, `node:test` + `node:assert/strict`).
- Never hard-code root-absolute asset URLs (`/assets/..`). Use `import.meta.env.BASE_URL` or imports — the game is served under `/diliveri/`.
- Keep 60 fps on a mid phone: reuse vectors, no per-frame allocations in hot loops, dispose geometries/materials on swap.

## Visual rules
- Characters must match `docs/ref/char-*-sheet.png` / `char-*-face.png`. Spec + Blender pipeline: `docs/spec/character.md`, `python tools/blender/build_courier.py --variant female|male`.
- UI follows `docs/DESIGN.md` and tokens in `src/styles/tokens.css`: kraft paper, tickets, stamps — no glassmorphism, no purple gradients, no emoji icons. `docs/ref/ui-*.png` mockups contain garbled filler text: copy the look, never the text.
- Must work at 360 px-tall phone landscape through 21:9 desktop; touch targets ≥44 px; respect `prefers-reduced-motion`.

## Working style
1. Read narrowly: `docs/phases/<current>.md`, then only the files you touch. Do not read all of `docs/STATE.md`.
2. Plan in 3–6 lines → small diff → `npm run lint && npm test && npm run build` → screenshot check when visual.
3. Update the phase file (`Status`, `## Log`) and the relevant part of `docs/STATE.md` as you go (Vietnamese in STATE.md, matching its style).
4. Be honest in logs: say what is not matching the reference.

## PATCH PROTOCOL (you have no GitHub access — the owner uploads one zip)
1. Session start: if `.patch-base.json` is missing → `npm run patch:base`. (It exists in every fresh repo download; if it is older than the code you were given, re-run it before editing.)
2. Work. Delete files normally — they are recorded automatically in `DELETE.txt`. **Never ask the owner to delete anything by hand.**
3. Optional: write `PATCH_NOTES.md` at repo root (What / Why / How to test). It ships in the zip and is not tracked.
4. End: `npm run lint && npm test && npm run build`, then `npm run patch:make -- <short-name>`.
5. Tell the owner exactly (Vietnamese): **"Upload file patches-out/xxx.zip lên thư mục patches/ trên GitHub (Add file → Upload files) rồi Commit. Workflow sẽ tự áp patch và cập nhật link game."** (replace xxx with the real file name.)
6. The workflow unzips at repo root, applies `DELETE.txt`, runs lint+test+build; on failure nothing is committed and the zip stays (owner sees a red ✗ in the Actions tab — ask them to paste the error).
7. After a patch is applied the owner re-downloads the repo zip; the new `.patch-base.json` comes inside, but run `npm run patch:base` again anyway at the next session start.
Patches may not touch `.github/**`, `.git/**`, `patches/**` or `.env*`.
