// The only code-built glyphs (owner decision, docs/spec/ui-kit.md): pause, sound on, sound off. Primitives only
// (rounded rects, a trapezoid, two arcs, a cross), styled like the kit: cream fill, 2 px warm-brown outline,
// soft top-left shading. Everything else is a kit image.
const INK = '#2B2118';
const Shade = ({ id }: { id: string }) => (
  <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFDF7" /><stop offset="1" stopColor="#F3E2C4" /></linearGradient></defs>
);
const line = { fill: 'none', stroke: INK, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export type GlyphName = 'pause' | 'sound_on' | 'sound_off';

function Speaker({ g }: { g: string }) {
  return (
    <>
      <rect x="3" y="9" width="6" height="8" rx="1.6" fill={`url(#${g})`} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <polygon points="8.5,9 14,4.5 14,21.5 8.5,17" fill={`url(#${g})`} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </>
  );
}

export function Glyph({ name, size = 26 }: { name: GlyphName; size?: number }) {
  const g = `gl-${name}`;
  return (
    <svg viewBox="0 0 26 26" width={size} height={size} aria-hidden="true" focusable="false" className="glyph">
      <Shade id={g} />
      {name === 'pause' && (
        <>
          <rect x="6" y="4.5" width="5" height="17" rx="2.2" fill={`url(#${g})`} stroke={INK} strokeWidth="2" />
          <rect x="15" y="4.5" width="5" height="17" rx="2.2" fill={`url(#${g})`} stroke={INK} strokeWidth="2" />
        </>
      )}
      {name !== 'pause' && <Speaker g={g} />}
      {name === 'sound_on' && (
        <>
          {/* two arcs = circle strokes clipped to their right quarter by a dash pattern */}
          <circle cx="14" cy="13" r="4.5" {...line} strokeDasharray="7.07 21.2" strokeDashoffset="3.53" />
          <circle cx="14" cy="13" r="8.5" {...line} strokeDasharray="13.35 40.06" strokeDashoffset="6.68" />
        </>
      )}
      {name === 'sound_off' && (
        <>
          <line x1="17" y1="10" x2="23" y2="16" {...line} strokeWidth="2.4" />
          <line x1="23" y1="10" x2="17" y2="16" {...line} strokeWidth="2.4" />
        </>
      )}
    </svg>
  );
}
