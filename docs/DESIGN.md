# Diliveri UI design (locked in P03)

Diegetic courier stationery: kraft paper, receipt stock, perforated tickets, rubber stamps, worn metal crate plates, keycaps. One accent: stamp orange.
Source of truth: `src/styles/tokens.css` (Tailwind 4 `@theme`) + `src/styles/components.css` (`dl-*` classes). Canvas mirror: `src/ui/palette.ts`.
Never use raw hex in `src/ui/**` — use token classes (`bg-paper`, `text-ink-2`, `border-stamp`…) or `PAL.*` on canvas.

## Palette
| Token | Hex | Use |
|---|---|---|
| paper-hi / paper / paper-lo | #f8f1e2 / #efe4cd / #e2d2b3 | receipts, tickets, clipboards |
| kraft / kraft-dk | #c49a6c / #9c744b | desk, board frames, packing/map backdrop |
| rule / rule-dk | #c8b48f / #a08b68 | dashed rules, hairlines |
| ink / ink-2 / ink-3 | #26211d / #5a4e44 / #8a7a69 | text, primary → muted |
| stamp / stamp-dk / stamp-ink | #cf5a34 / #a9432a / #8c3520 | the only accent: primary buttons, stamps, selection |
| stamp-tint / stamp-rule | #f2d6c2 / #dca88c | special-order ticket paper, warn notes |
| ok / ok-tint / ok-rule | #3d6b5f / #dfe7dc / #a9c0b2 | "Đã có", unlocked, calm tags |
| metal / metal-2 / metal-3 / metal-hi | #2a2724 / #3a3632 / #57514a / #8e857a | order board, crate grid, dev device |

## Type
| Role | Font | Notes |
|---|---|---|
| Display (`font-display`, `.dl-head`, buttons) | Barlow Condensed 500/600/700 (vietnamese+latin subsets) | UPPERCASE, +0.02–0.08em tracking |
| Body | Be Vietnam Pro 400–700 | sentences, notes, addresses |
| Mono (`font-mono`) | JetBrains Mono 500/700 (vietnamese+latin) | money, weights, receipt lines, keycaps |
Scale (px): 11 · 12 · 13 · 15 · 17 · 19–22 (buttons) · 24–30 (titles) · clamp(52px,15vh,128px) wordmark. Prefer `clamp(min, vh, max)` for titles so 360px-tall screens fit.
Money stays lowercase "đ": uppercase only labels, never values.

## Spacing, radius, shadow
- Spacing 4 / 8 / 12 / 16 / 24 (`--space-*`); tap target `--tap` 44px minimum, primary buttons 48px.
- Radius: `rounded-xs` 2px (tickets, ghost buttons) · `rounded-tag` 3px (paper, stamps) · `rounded-plate` 6px (metal plates, kraft boards). Round only joystick, toggles, minimap compass.
- Shadow: `shadow-paper` (resting sheet), `shadow-lift` (modal/board), `shadow-press`.
- Textures: inline SVG data URIs only (`--tex-noise`, `--tex-fibre`, `--tex-scratch`). No PNG textures.

## Components (`dl-*`)
| Class | Look | Used in |
|---|---|---|
| `dl-paper`, `dl-paper-hi` | textured sheet | clipboards, HUD, labels |
| `dl-kraft` | kraft board | Packing, Map |
| `dl-receipt` | zigzag-torn receipt | Result |
| `dl-ticket`, `dl-ticket-note` | punched-hole ticket (pink = special) | Orders, Packing tray |
| `dl-stamp`, `-ok`, `-ink` | tilted rubber stamp | cargo tags, "Đã bàn giao", "Đã có" |
| `dl-btn` + `dl-btn-primary` / `dl-btn-ghost` | stamped orange ticket / double-ruled ink box | all actions |
| `dl-key` | keycap hint | E, Q, F9, Enter |
| `dl-metal`, `dl-metal-key` | riveted worn plate, cream keycap (orange when `aria-pressed`) | order board, crate grid, dev panel |
| `dl-clip` | binder clip on top edge (parent `relative`) | Pause, Map list |
| `dl-seg` | ink segmented strip | quality |
| `dl-leader` | label ……… value | receipt rows |
| `dl-tag` | paper strip with orange edge | HUD status |
| `dl-scrim` | warm dark left-weighted scrim, no blur | every modal |

## Screens → reference
| Screen | Ref | Concept |
|---|---|---|
| StartScreen | ui-main-menu-male | left dark gradient over live 3D, wordmark + orange rule + spaced subtitle, orange tab on focused item |
| OrderAppModal | ui-order-board | metal board, pinned tickets, stamps, tape counter, stamped CTA |
| PackingModal | ui-packing | kraft board: clipboard tray (left), metal crate bays (right) |
| ResultModal | ui-result-receipt | torn receipt, stamp, mono leaders |
| PauseModal | ui-pause-settings | clipboard |
| UpgradeModal | ui-upgrade-workshop | notebook spread, boxed headings, hatched locked rows |
| MapModal | ui-map-upgrade | folded paper map on kraft desk + clipped zone list |
| DevModePanel | ui-dev-mode-panel | metal device with keycaps + toggles |
| HUD / TouchControls | ui-dev-mode-panel (corner) | paper-compass minimap, paper tags, keycap buttons |

## Rules
No glassmorphism/backdrop blur, no purple, no emoji icons, no uniformly rounded cards, no fake data. `prefers-reduced-motion` disables press transforms (global rule in `index.css`). Test at 740×360 landscape and 21:9.
