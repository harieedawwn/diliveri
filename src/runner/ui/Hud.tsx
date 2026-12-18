// Run HUD (hud.jpg): top band = yellow pause · tip pill with draining bar · cash pill; under it the minimap square and
// the turn card (P15 logic, restyled), a small status pill (blocks, chain, U-turn pips) and power-up rings on the right edge.
import { formatMoney, VI } from '../../content/vi';
import { BUDGET, UTURN } from '../config/tuning';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Icon } from './icons';
import { Btn, CashPill } from './Kit';
import { Minimap } from './Minimap';
import { TurnCard } from './TurnCard';

const T = VI.runner;
const frac = (v: number, max: number) => Math.max(0, Math.min(1, max > 0 ? v / max : 0));
const RING = 2 * Math.PI * 19;

export function Hud({ game, debug, state }: { game: Game; debug: boolean; state: 'enter' | 'exit' }) {
  const h = useRunStore((s) => s.hud);
  const pos = useRunStore((s) => s.minimapPos);
  const low = h.tip / h.tipMax < 0.25;
  const pips = Array.from({ length: UTURN.maxCharges }, (_, k) => <i key={k} className={`rn-pip ${k < h.charges ? 'on' : ''}`} />);
  const rings = ([['shield', h.shield, h.shieldMax], ['flash', h.flash, h.flashMax], ['slowmo', h.slow, h.slowMax]] as const).filter((c) => c[1] > 0);
  return (
    <div className="rn-layer rn-hudlayer" data-testid="hud" data-map={pos} data-mo={state === 'enter' ? 'hud' : 'hud-exit'} style={{ pointerEvents: 'none' }}>
      <div className="rn-hud">
        <Btn size="sm" icon="pause" className="gm-square rn-pausebtn" aria-label={T.pause} data-testid="pause" style={{ pointerEvents: 'auto' }}
          onClick={() => { game.sfx('button'); useRunStore.getState().patch({ paused: true }); }} />
        <div className={`gm-pill rn-tip ${low ? 'low' : ''}`}>
          <span className="rn-tip-row"><span className="rn-tip-k">{T.tipShort}</span><b className="gm-num" data-testid="tip">+{formatMoney(Math.ceil(h.tip))}</b></span>
          <span className="rn-bar"><i style={{ transform: `scaleX(${frac(h.tip, h.tipMax)})` }} /></span>
        </div>
        <CashPill amount={h.cash} testid="hud-cash" />
      </div>
      <div className="rn-hud2">
        <TurnCard game={game} />
        <div className={`gm-pill rn-status ${h.pipsFlash ? 'rn-flash' : ''}`}>
          <span data-testid="blocks">{Number.isFinite(h.blocks) ? T.blocksN(h.blocks) : '–'}</span>
          {h.chain > 0 && <b data-testid="chain">x{h.mult}</b>}
          {h.trait !== 'standard' && <b className={`rn-trait-${h.trait}`}>{T.trait[h.trait]}</b>}
          <span className="rn-pips" aria-label={T.uturn}>{pips}</span>
        </div>
      </div>
      <Minimap game={game} />
      {rings.length > 0 && (
        <div className="rn-rings">
          {rings.map(([k, v, max]) => (
            <div key={k} className="rn-ring" aria-label={T.pickup[k]}>
              <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" className="bg" /><circle cx="22" cy="22" r="19" className="fg" style={{ strokeDasharray: RING, strokeDashoffset: RING * (1 - frac(v, max)) }} /></svg>
              <Icon name={k} size={24} />
            </div>
          ))}
        </div>
      )}
      {h.dropHint && <div className="rn-hint" style={{ top: '30%' }} data-testid="drop-hint"><span className="gm-pill">{T.dropSide[h.dropHint]}</span></div>}
      {h.uturnHint && <div className="rn-hint"><span className="gm-pill rn-pulse">{T.uturnHint}</span></div>}
      {debug && <div className="rn-note" style={{ marginTop: 'auto', color: h.calls > BUDGET.maxDrawCalls ? 'var(--color-tomato)' : undefined }}>{h.fps.toFixed(0)} fps · {h.calls} dc · {(h.tris / 1000).toFixed(0)}k tri</div>}
    </div>
  );
}
