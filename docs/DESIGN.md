# Diliveri UI design (v2, P21: modern, warm, clean)

Direction (spec v4 "UI direction v2"): cream surfaces floating over the warm 3D street, soft layered shadows, hairline
borders, one tangerine primary. Not a Subway-style runner UI: no text strokes, no hard drop shadows, no bevels, no navy.
Text stays plain and short (no exclamations, no mascot speech, no crash headlines).
Source of truth: `src/styles/tokens.css` (`@theme` + radii/shadows/motion vars), `kit.css` (`ui-*` parts + motion),
`screens.css` (menu screens), `hud.css` (run HUD). No raw hex in `src/runner/ui/**` except the kit-matching glyph colours.

## Art: the Gemini kit only (`docs/spec/ui-kit.md`)
- `art-src/ui/*.png` → `npm run ui-kit` (`tools/ui-kit/build.py`, Pillow) → `public/assets/ui/<name>.webp` + `@2x` +
  `manifest.json`, and `src/runner/ui/kitManifest.ts` (typed names). Draw with `<KitIcon name size>` (size = height px).
- Code never draws icons, logos or ticket art. Exceptions (owner): `ui/glyphs.tsx` pause / sound on / sound off from
  primitives; the couriers tab is a 3D portrait render of the selected courier (`ui/courierPortrait.ts`).

## Palette
| Token | Hex | Use |
|---|---|---|
| cream / cream-2 / cream-3 | #FFF6E8 / #F6E8D2 / #EAD7B9 | surfaces / sunk wells, segmented track / empty pips, bar track |
| ink / ink-2 | #2B2118 / #6B5A4A | text / secondary text |
| tangerine / -2 / -ink | #FF7A3D / #F2652A / #7A2E0C | primary button (ink label: white fails contrast), active tab tint, chain |
| teal / teal-2 | #1F6F6B / #175955 | money values, tip + timer bars, filled pips, focus ring, `+earned` |
| butter | #FFD36E | spare accent |
| tomato | #E8452C | warnings only (low tip) |
| scrim | #1B1410 @ 55 % | overlays on the 3D scene (pause) |

## Type
Be Vietnam Pro only, self-hosted via `@fontsource` (latin + vietnamese subsets; 500/600/800/900). Display 800/900 with
tight tracking (-0.01 to -0.02 em); body 500/600; all money and counters `.ui-num` (tabular).

## Shapes and depth
Radii 14 / 18 / 22 / 24 px, pills full. Hairline `1.5px` ink @ 12 %. Shadows `--sh-1..3` (soft, layered). Primary
button: tangerine gradient with a top highlight; pressed = 2 px down. Secondary: cream with hairline.

## Layout (390×844 reference, 360 px minimum)
Menu: cash pill top-right, screen content, floating 5-tab dock (Đơn · Nhân vật · Chạy · Nâng cấp · Cài đặt). The middle
stays clear for the 3D menu scene. `BẮT ĐẦU` opens a bottom sheet with two tickets. HUD: pause · tip pill · cash pill;
minimap frame + turn card; status pill; power-up timers on the right edge.

## Motion (spec v3)
Enter 420 ms ease-out rise + fade, exit 280 ms ease-in, children staggered 70 ms; sheets 480 ms; count-ups 950 ms.
Transform and opacity only. Reduced motion: crossfades only. While a panel moves, `useMenu.panelBusy` is true
(`ui/menuSync.ts`) so the 3D menu camera does not cut.
