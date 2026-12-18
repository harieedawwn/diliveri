// Turn card (spec v2 §6): kit turn icon + distance to the next junction, chained turn underneath. React state changes only
// when the action or the 10 m distance step changes; the frame loop below is plain rAF reading the sim.
import { useEffect, useState } from 'react';
import { VI } from '../../content/vi';
import { navFor } from '../nav/feed';
import type { NavAction } from '../nav/route';
import type { Game } from '../systems/Game';
import { KitIcon } from './KitIcon';

const T = VI.runner.nav;
const ICON = { straight: 'turn_straight', left: 'turn_left', right: 'turn_right', uturn: 'turn_uturn' } as const satisfies Record<NavAction, string>;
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
    <div className="ui-turn" data-testid="turn-card" data-action={v.action} aria-live="off">
      <KitIcon name={ICON[v.action]} size={44} className="ui-turn-ic" key={v.action} />
      <span className="ui-turn-text">
        <b data-testid="turn-title">{title}</b>
        {v.action !== 'straight' && <i className="ui-num" data-testid="turn-dist">{T.meters(v.m)}</i>}
        {v.chained && <small data-testid="turn-then">{T.then[v.chained as 'left' | 'right' | 'uturn']}</small>}
      </span>
    </div>
  );
}
