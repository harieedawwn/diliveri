// Turn card (spec v2 §6): big arrow + distance to the next junction, chained turn underneath. React state changes only
// when the action or the 10 m distance step changes; the frame loop below is plain rAF reading the sim.
import { useEffect, useState } from 'react';
import { VI } from '../../content/vi';
import { navFor } from '../nav/feed';
import type { NavAction } from '../nav/route';
import type { Game } from '../systems/Game';

const T = VI.runner.nav;
// Arrow paths in a 24x24 box, drawn pointing up / left / right / u-turn.
const ARROW: Record<NavAction, string> = {
  straight: 'M12 21V5M5 11l7-7 7 7',
  left: 'M19 21v-8a4 4 0 0 0-4-4H5M10 4 4 9l6 5',
  right: 'M5 21v-8a4 4 0 0 1 4-4h10M14 4l6 5-6 5',
  uturn: 'M7 21V9a5 5 0 0 1 10 0v6M13 11l4 5 4-5',
};
const Arrow = ({ a, size }: { a: NavAction; size: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ARROW[a]} /></svg>
);
interface Shown { action: NavAction; chained: NavAction | null; m: number }

export function TurnCard({ game }: { game: Game }) {
  const [v, setV] = useState<Shown>({ action: 'straight', chained: null, m: 0 });
  useEffect(() => {
    const feed = navFor(game.sim);
    let raf = 0, cur: Shown = v;
    const loop = () => {
      const p = feed.refresh(), m = feed.meters();
      if (p.action !== cur.action || p.chained !== cur.chained || m !== cur.m) { cur = { action: p.action, chained: p.chained, m }; setV(cur); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);
  const title = T[v.action];
  return (
    <div className="rn-turn dl-paper-hi" data-testid="turn-card" data-action={v.action} aria-live="off" style={{ boxShadow: 'var(--shadow-paper)' }}>
      <span className="rn-turn-arrow"><Arrow a={v.action} size={34} /></span>
      <span className="rn-turn-text">
        <b data-testid="turn-title">{title}</b>
        {v.action !== 'straight' && <i data-testid="turn-dist">{T.meters(v.m)}</i>}
        {v.chained && <small data-testid="turn-then">{T.then[v.chained as 'left' | 'right' | 'uturn']}</small>}
      </span>
    </div>
  );
}
