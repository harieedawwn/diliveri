# Diliveri — endless runner (Claude Code)

Portrait-first 3D endless runner through an infinite Vietnamese city grid; lane = turn choice at intersections; delivery orders. Spec: `docs/spec/runner.md` (source of truth). Live: https://harieedawwn.github.io/diliveri/
The old open-world game lives in `legacy/` (from P06): reference only, excluded from build/tests. Git branch `legacy-openworld` = last open-world build.

## Stack & commands
Vite 8 · React 19 · @react-three/fiber 9 · drei · three 0.187 · zustand · Tailwind 4 · TypeScript. Node 22, npm.
| Command | Use |
|---|---|
| `npm ci` | install |
| `npm run dev` | dev server :3000 (run in background) |
| `npm run lint` | `tsc --noEmit` |
| `npm test` | node:test via tsx over `src/**/*.test.ts` |
| `npm run build` | build to `dist/` |
Pipe long output to a file and grep it: `npm test > /tmp/test.log 2>&1; tail -30 /tmp/test.log`. Kill any command running over 3 minutes.

## Code map (src/)
- `runner/core/` — pure TS, no three.js: `grid` `router` `turns` `spawner` `collision` `economy` `orders` `save` (+ tests beside)
- `runner/config/tuning.ts` — every number from the spec
- `runner/scene/` — R3F: world pieces pool, player, camera, obstacles, pickups
- `runner/art/` — visual factories by kind (registry: kind → mesh factory); street style ported from legacy
- `runner/ui/` — main screen, HUD, shop, pause, crash stamp
- `runner/input/` — swipe, double-tap, keys
- `character/` — GLB courier rig + anim controller (reused) · `styles/` — UI tokens (kraft, tickets, stamps) · `audio/sound.ts` — WebAudio synth · `content/vi.ts` — all Vietnamese strings

## Hard rules
- This repo is maintained only by AIs. Optimise layout for cheap AI reading: small files, one purpose each, `docs/CODEMAP.md` (generated) is the first thing to read instead of browsing.
- In-game text: Vietnamese with full diacritics, short, dry, calm (`docs/bible.md`). Code/docs: English.
- Numbers in `runner/config/`, strings in `content/vi.ts`. Files ≤ 300 lines. Registries, not switch ladders.
- `core/` stays pure and tested. A spec example (turn table, spawner constraints) gets a test.
- No root-absolute asset URLs; use `import.meta.env.BASE_URL` (served under `/diliveri/`).
- Phone first: no per-frame allocations, pool objects, ≤ 120 draw calls, DPR cap 1.75. Animate UI with transform/opacity only; respect reduced motion.
- UI: kraft paper, tickets, stamps (`docs/DESIGN.md`); no glassmorphism, purple gradients or emoji icons.
- Push deploys only with `[deploy]` in the commit message.
- Reading legacy code: Read is denied on `legacy/**` on purpose; when a phase names a legacy file, view it with `sed -n 'a,bp'` line ranges only.

## Screenshots
Never Read single screenshots. Tile each check round with `python3 tools/contact_sheet.py` (crop to the changed area) and Read only the sheet. "Unchanged" checks: shoot `before` before your first edit, then `python3 tools/imgdiff.py before after`. Use Chrome at `$CHROME_PATH` for Playwright.

## Work plan
`docs/phases/P*.md` (Status/Needs/Touches/Model). Owner notes: `docs/INBOX.md`. History: `docs/HISTORY.md`.
Report to the owner in Vietnamese, short: Đã làm · Đã kiểm tra · Chưa thử trên máy thật · Cậu cần làm · Link · **Tiếp theo**.

## Compact instructions
Keep: current phase id, its Done-when status, files touched, failing test names, decisions made. Drop: file dumps, logs.
