// UI icons: a registry of small SVG drawings on a 24 grid (no emoji, no icon font). Stroke icons use currentColor;
// filled parts use the `fill` attribute given here so a dark outline always surrounds them.
import type { ReactNode } from 'react';

const O = 'var(--color-outline)';
const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const ICONS = {
  cash: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="2" fill="var(--color-bill)" stroke={O} strokeWidth="1.8" />
      <rect x="4.5" y="8.5" width="15" height="7" rx="1.2" fill="none" stroke="var(--color-bill-dk)" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="2.4" fill="var(--color-bill-hi)" stroke="var(--color-bill-dk)" strokeWidth="1.2" />
    </>
  ),
  gear: <><circle cx="12" cy="12" r="3.2" {...s} /><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5" {...s} /><circle cx="12" cy="12" r="6.3" {...s} /></>,
  back: <path d="M19 12H6M11 6l-6 6 6 6" {...s} strokeWidth={3} />,
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />,
  pause: <><rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" /></>,
  orders: <><rect x="5" y="4" width="14" height="17" rx="2" {...s} /><path d="M9 3h6v3H9zM8.5 10.5h7M8.5 14h7M8.5 17.5h4" {...s} /></>,
  courier: <><circle cx="12" cy="8" r="3.6" {...s} /><path d="M7.6 6.6a4.6 4.6 0 0 1 8.8 0M4.8 21c.6-4 3.4-6.2 7.2-6.2s6.6 2.2 7.2 6.2" {...s} /></>,
  run: <path d="M3 17.5h7l2-3 3 1.5c1.6.8 3.4.7 5 0l1 2.8c-2.6 1.7-6 2.2-9 1.2L3 21zM9.5 9.5l2.5-3.5 3 2.6" {...s} />,
  upgrade: <><path d="M12 20V6M6 11.5 12 5.5l6 6" {...s} strokeWidth={2.8} /><path d="M5 20h14" {...s} /></>,
  shield: <path d="M12 3 4.5 6v5.5c0 4.7 3.2 8 7.5 9.5 4.3-1.5 7.5-4.8 7.5-9.5V6z" fill="var(--color-sky)" stroke={O} strokeWidth="1.8" strokeLinejoin="round" />,
  flash: <path d="M13.5 2.5 5 13.5h6l-1.5 8 8.5-11h-6z" fill="var(--color-cta)" stroke={O} strokeWidth="1.8" strokeLinejoin="round" />,
  slowmo: <><circle cx="12" cy="13.5" r="7.5" fill="var(--color-cream)" stroke={O} strokeWidth="1.8" /><path d="M12 13.5V9.5M12 13.5l2.8 1.8M10 3h4M12 3v2.8" fill="none" stroke={O} strokeWidth="1.8" strokeLinecap="round" /><circle cx="12" cy="13.5" r="1.2" fill="var(--color-tomato)" /></>,
  box: <><path d="M3.5 8 12 4l8.5 4v9L12 21l-8.5-4z" fill="var(--color-cardboard)" stroke={O} strokeWidth="1.6" strokeLinejoin="round" /><path d="M3.5 8 12 12l8.5-4M12 12v9" fill="none" stroke={O} strokeWidth="1.4" /></>,
  scooter: <><circle cx="6" cy="17" r="2.8" fill="none" stroke={O} strokeWidth="1.8" /><circle cx="18" cy="17" r="2.8" fill="none" stroke={O} strokeWidth="1.8" /><path d="M6 17h7l2-6h3M15 11l-2-5h-2" fill="none" stroke={O} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><rect x="5" y="9" width="6" height="5" rx="1" fill="var(--color-tomato)" stroke={O} strokeWidth="1.4" /></>,
  sound: <><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" {...s} /></>,
  map: <><path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" {...s} /><path d="M9 4.5v13M15 6.5v13" {...s} strokeWidth={1.8} /></>,
} satisfies Record<string, ReactNode>;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={className} focusable="false">{ICONS[name]}</svg>;
}
