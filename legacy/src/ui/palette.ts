// Canvas-side mirror of src/styles/tokens.css (canvas can't read Tailwind classes).
// Keep in sync with tokens.css; docs/DESIGN.md lists both.
export const PAL = {
  paperHi: '#f8f1e2',
  paper: '#efe4cd',
  paperLo: '#e2d2b3',
  kraft: '#c49a6c',
  rule: '#c8b48f',
  ruleDk: '#a08b68',
  ink: '#26211d',
  ink2: '#5a4e44',
  ink3: '#8a7a69',
  stamp: '#cf5a34',
  stampTint: '#f2d6c2',
  ok: '#3d6b5f',
  // map-only
  water: '#7fa8a8',
  waterDk: '#5f8c8f',
  land: '#d8c39f',
  green: '#8ea878',
  sky: '#e3e6dc',
} as const;
