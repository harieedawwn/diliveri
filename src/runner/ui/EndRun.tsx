// End of run = money count, nothing else (spec v3 "End of run"). The courier falls and the HUD fades (RunnerApp);
// then a money line shows the wallet before this run, `+earned` slides in under it, travels up into the wallet while
// it counts up, and the whole line moves into the main screen's wallet slot as the menu fades in underneath.
import { useEffect, useRef } from 'react';
import { formatMoney } from '../../content/vi';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { KitIcon } from './KitIcon';
import { animate, countUp, EASE_IN, EASE_OUT, MO, reducedMotion, wait } from './motion';

const START_SCALE = 1.5;
const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export function EndRun({ game }: { game: Game }) {
  const end = useRunStore((s) => s.endRun);
  const line = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const num = useRef<HTMLElement>(null);
  const plus = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!end) return;
    let alive = true;
    const go = async () => {
      const L = line.current!, P = plus.current, W = pill.current!;
      L.style.transformOrigin = `50% ${W.offsetTop + W.offsetHeight / 2}px`; // scale around the wallet so the move lands it exactly
      await wait(MO.endStart); if (!alive) return;
      await animate(L, [{ opacity: 0, transform: `translateY(14px) scale(${START_SCALE})` }, { opacity: 1, transform: `scale(${START_SCALE})` }], MO.endAppear);
      if (end.earned > 0 && P) {
        await wait(MO.endPlusDelay); if (!alive) return;
        await animate(P, [{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], MO.endAppear);
        await wait(MO.endHold); if (!alive) return;
        const rise = W.offsetHeight + 8;
        void animate(P, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${-rise}px) scale(0.7)` }], 420, EASE_IN);
        await wait(240); if (!alive) return;
        await countUp(num.current, end.before, end.before + end.earned, MO.countUp, () => game.sfx('tick'));
        await wait(MO.endSettle);
      } else await wait(MO.endHold);
      if (!alive) return;
      game.toMain();
      await nextFrame(); await nextFrame(); if (!alive) return;
      const to = document.querySelector('[data-testid=shell] .ui-cash');
      if (to && !reducedMotion()) {
        const a = center(W.getBoundingClientRect()), b = center(to.getBoundingClientRect());
        await animate(L, [{ transform: `scale(${START_SCALE})` }, { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(1)` }], MO.endMoveUp, EASE_OUT);
      } else await animate(L, [{ opacity: 1 }, { opacity: 0 }], MO.exit, EASE_IN);
      if (alive) useRunStore.getState().patch({ endRun: null });
    };
    void go();
    return () => { alive = false; };
  }, [end, game]);

  if (!end) return null;
  return (
    <div className="ui-endrun" data-testid="crash" aria-live="polite">
      <div className="ui-endline" ref={line} style={{ opacity: 0 }}>
        <div className="ui-pill ui-cash" ref={pill}><KitIcon name="ic_cash" size={28} /><b className="ui-num" ref={num} data-testid="end-wallet">{formatMoney(end.before)}</b></div>
        {end.earned > 0 && <div className="ui-endplus" ref={plus} style={{ opacity: 0 }}><b className="ui-num" data-testid="end-plus">+{formatMoney(end.earned)}</b></div>}
      </div>
    </div>
  );
}
