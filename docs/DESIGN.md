# Diliveri UI design (P18: game set over the kraft set)

Direction (spec v3, Gemini mockups `docs/ref/ui/*.jpg`): a bright mobile-runner UI on top of the warm Vietnamese street.
Navy translucent pills and cards, a warm-yellow bevelled CTA, mint confirm, tomato hazard, cream display type with a dark
stroke and hard drop shadow, a bottom 5-tab dock. **Kraft stays** for paper things: order tickets, the receipt, stamps.
Text stays plain and short (no exclamations, no mascot speech, no crash headlines).
Source of truth: `src/styles/tokens.css` (Tailwind 4 `@theme`), `src/styles/game.css` (`gm-*` kit + motion), `src/styles/components.css` (`dl-*` kraft), `src/styles/runner.css` (`rn-*` screens).
No raw hex in `src/runner/ui/**`: use `var(--color-*)` or classes.

## Palette (game set)
| Token | Hex | Use |
|---|---|---|
| navy / navy-2 / navy-3 / navy-line | #0e2244 / #163463 / #24497f / #4a6fa8 | pills (`--navy-80` = navy @ 80 %), cards, dock, rims |
| cta / cta-2 / cta-dk | #ffc21a → #ff9f0a / #b45c00 | primary button face gradient / bevel; active tab; titles |
| mint / mint-2 / mint-dk | #3fbf6f / #2fa85b / #1d7038 | confirm button, normal-order price tag, `+amount` |
| tomato / tomato-dk | #e8452c / #9e2412 | hard-order price tag, low tip bar, hazards |
| cream / cream-2 | #fff6e0 / #f3dfb4 | display text fill, secondary text on navy |
| outline | #1b1305 | text stroke, button/card outline, hard shadows |
| bill / sky / cardboard | #4fb86a / #3fa0e8 / #c9965e | icon fills (cash, shield, box) |
Kraft set (paper, ink, stamp, ok, metal) unchanged; see tokens.css.

## Type
| Role | Font | Notes |
|---|---|---|
| Display (`.gm-out`, buttons, tabs, titles) | Barlow Condensed 800 (vietnamese + latin subsets, self-hosted via @fontsource) | UPPERCASE, cream fill, `--stroke` 3–9 px dark stroke under the fill (`paint-order: stroke fill`), 2–6 px hard shadow |
| Numbers (`.gm-num`) | Barlow Condensed 800, tabular digits | money never uppercased: lowercase `đ` (`.gm-money` on buttons) |
| Body | Be Vietnam Pro 400–700 | notes, ticket lines |
| Mono | JetBrains Mono 500/700 | receipt leaders, HUD status |

## Components
| Piece | Class / component | Notes |
|---|---|---|
| Bevelled button | `Btn` (`gm-btn gm-cta|mint|navy|cream gm-xl|md|sm`) | outer box = bevel colour + outline; `.gm-face` sinks 3 px on press (transform only) |
| Pill | `gm-pill`, `CashPill` | navy @ 80 %, light rim, hard shadow; cash icon + outlined number |
| Card | `gm-card`, `gm-tile` | navy gradient, rim, outline; icon tile 56 px |
| Dock | `gm-dock` + `gm-tab` | 5 tabs ĐƠN · NHÂN VẬT · CHẠY · NÂNG CẤP · CÀI ĐẶT; active = raised yellow key |
| Tickets / receipt / stamps | `dl-ticket`, `dl-receipt`, `dl-stamp` | kraft; main screen uses compact tickets with a coloured price tag |
| Segmented | `rn-seg` | settings rows (sound, minimap corner) |
| Icons | `ui/icons.tsx` registry | SVG on a 24 grid; no emoji, no icon font |

## Screens → reference
| Screen | Ref | Notes |
|---|---|---|
| Main (`MainScreen`) | main.jpg | gear, cash pill, logo, 2 tickets (or the pending one with "Còn N lượt"), last-run line, big CHẠY, dock |
| HUD (`Hud`) | hud.jpg | yellow pause · tip pill with draining bar · cash pill; minimap square + navy turn card; status pill; power-up rings on the right edge |
| Upgrades (`ShopScreen`) | upgrades.jpg | navy cards: icon tile, name, note, tier dots, yellow price |
| Courier picker (`PickerScreen`) | courier-picker.jpg | two portrait cards (Linh / Minh), gold + stamp when chosen, mint Xác nhận |
| Orders (`OrdersScreen`) | delivered-receipt.jpg | full tickets + last-run kraft receipt (tap-to-open from the main screen) |
| Settings (`SettingsScreen`) | — | same rows as the pause panel |
| End of run (`EndRun`) | spec v3 "End of run" | money line only: wallet → `+earned` → count-up → moves into the wallet slot |

## Motion (spec v3 rules; `ui/motion.ts`, `[data-mo]` in game.css)
Transform + opacity only. Enter 420 ms ease-out (rise 14 px + fade), exit 280 ms ease-in, children staggered 70 ms; count-ups 950 ms ease-out with a quiet tick; no bounce. Tab screens cross-switch (`ScreenSwitch`), menus ↔ run fade (`Presence`). Reduced motion: crossfades only (game.css overrides the global 0.01 ms rule for these fades).

## Rules
No glassmorphism/backdrop blur, no purple, no emoji icons, no fake data. ≥ 44 px targets, 360 px wide without horizontal scroll, safe areas on every edge.
