// Run HUD: one kraft strip on top (blocks left, tip bar, trait, U-turn pips, cash), pause top-right,
// pickup timer chips, pulsing U-turn hint.
import { formatMoney, VI } from '../../content/vi';
import { BUDGET, UTURN } from '../config/tuning';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Minimap } from './Minimap';
import { TurnCard } from './TurnCard';

const T = VI.runner;
const fill = (v: number, max: number) => ({ transform: `scaleX(${Math.max(0, Math.min(1, max > 0 ? v / max : 0))})` });

export function Hud({ game, debug }: { game: Game; debug: boolean }) {
  const h = useRunStore((s) => s.hud);
  const pos = useRunStore((s) => s.minimapPos);
  const low = h.tip / h.tipMax < 0.25;
  const pips = Array.from({ length: UTURN.maxCharges }, (_, k) => <i key={k} className={`rn-pip ${k < h.charges ? 'on' : ''}`} />);
  const chips = ([['shield', h.shield, h.shieldMax], ['flash', h.flash, h.flashMax], ['slowmo', h.slow, h.slowMax]] as const).filter((c) => c[1] > 0);
  return (
    <div className="rn-layer" data-testid="hud" data-map={pos} style={{ pointerEvents: 'none' }}>
      <div className="rn-hud">
        <div className="rn-strip dl-paper" style={{ boxShadow: 'var(--shadow-paper)' }}>
          <div className="rn-row">
            <span data-testid="blocks">{Number.isFinite(h.blocks) ? T.blocksN(h.blocks) : '–'}</span>
            <span data-testid="tip">{T.tip} {formatMoney(Math.ceil(h.tip))}</span>
          </div>
          <div className={`rn-bar ${low ? 'low' : ''}`}><i style={fill(h.tip, h.tipMax)} /></div>
          <div className="rn-row">
            <span>
              {h.trait !== 'standard' && <b className={`dl-stamp ${h.trait === 'hot' ? '' : 'dl-stamp-ok'}`} style={{ fontSize: 12 }}>{T.trait[h.trait]}</b>}
              {h.chain > 0 && <b data-testid="chain" style={{ color: 'var(--color-stamp-ink)' }}>x{h.mult}</b>}
            </span>
            <span className={`rn-pips ${h.pipsFlash ? 'rn-flash' : ''}`} aria-label={T.uturn}>{pips}</span>
            <span data-testid="hud-cash">{formatMoney(h.cash)}</span>
          </div>
        </div>
        <button type="button" className="dl-btn dl-btn-ghost rn-ghost rn-pausebtn" aria-label={T.pause} data-testid="pause" style={{ pointerEvents: 'auto' }}
          onClick={() => { game.sfx('button'); useRunStore.getState().patch({ paused: true }); }}>{T.pause}</button>
      </div>
      <TurnCard game={game} />
      <Minimap game={game} />
      {chips.length > 0 && (
        <div className="rn-chips">
          {chips.map(([k, v, max]) => (
            <div key={k} className="rn-chip dl-paper-hi" style={{ boxShadow: 'var(--shadow-paper)' }}>{T.pickup[k]}<div className="rn-bar"><i style={fill(v, max)} /></div></div>
          ))}
        </div>
      )}
      {h.dropHint && <div className="rn-uturn" style={{ top: 178 }} data-testid="drop-hint"><span className="dl-stamp dl-stamp-ok">{T.dropSide[h.dropHint]}</span></div>}
      {h.uturnHint && <div className="rn-uturn"><span className="dl-stamp">{T.uturnHint}</span></div>}
      {debug && <div className="rn-note" style={{ marginTop: 'auto', color: h.calls > BUDGET.maxDrawCalls ? 'var(--color-stamp)' : undefined }}>{h.fps.toFixed(0)} fps · {h.calls} dc · {(h.tris / 1000).toFixed(0)}k tri</div>}
    </div>
  );
}
