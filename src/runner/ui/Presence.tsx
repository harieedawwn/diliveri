// Mount/unmount with an exit animation, and a keyed screen switch that lets the old screen leave while the new one
// enters. The look of each state is CSS (`[data-mo]` in styles/motion.css): transform + opacity only.
import { ReactNode, useEffect, useRef, useState } from 'react';
import { MO } from './motion';

/** Renders children while `show`, plus `exitMs` after it turns false (data-mo="exit" during that time). */
export function Presence({ show, exitMs = MO.exit, children }: { show: boolean; exitMs?: number; children: (state: 'enter' | 'exit') => ReactNode }) {
  const [mounted, setMounted] = useState(show);
  useEffect(() => {
    if (show) { setMounted(true); return; }
    const t = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(t);
  }, [show, exitMs]);
  return mounted ? <>{children(show ? 'enter' : 'exit')}</> : null;
}

/** Cross-switch between keyed screens: the old one exits (ease-in) while the new one enters (ease-out, slight delay). */
export function ScreenSwitch({ id, render }: { id: string; render: (id: string) => ReactNode }) {
  const [leaving, setLeaving] = useState<string | null>(null);
  const shown = useRef(id);
  useEffect(() => {
    if (id === shown.current) return;
    setLeaving(shown.current); shown.current = id;
    const t = window.setTimeout(() => setLeaving(null), MO.exit);
    return () => window.clearTimeout(t);
  }, [id]);
  return (
    <>
      {leaving && leaving !== id && <div className="mo-screen" data-mo="exit" key={`x-${leaving}`} aria-hidden="true">{render(leaving)}</div>}
      <div className="mo-screen" data-mo="enter" data-delay={leaving ? '1' : '0'} key={id}>{render(id)}</div>
    </>
  );
}
