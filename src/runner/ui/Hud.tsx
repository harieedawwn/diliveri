// Run HUD: top band = pause · tip pill with draining bar · cash pill; under it the minimap frame and the turn card,
// a status pill (blocks, chain, trait, U-turn pips) and power-up timers (kit art + draining bar) on the right edge.
import { formatMoney, VI } from '../../content/vi';
import { BUDGET, UTURN } from '../config/tuning';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Glyph } from './glyphs';
import { Btn, CashPill } from './Kit';
import { KitIcon } from './KitIcon';
import { Minimap } from './Minimap';
import { TurnCard } from './TurnCard';

const T = VI.runner;
const frac = (v: number, max: number) => Math.max(0, Math.min(1, max > 0 ? v / max : 0));
const PU = { shield: 'pu_shield', flash: 'pu_flash', slowmo: 'pu_slowmo' } as const;

export function Hud({ game, debug, state }: { game: Game; debug: boolean; state: 'enter' | 'exit' }) {
  const h = useRunStore((s) => s.hud);
  const pos = useRunStore((s) => s.minimapPos);
  const low = h.tip / h.tipMax < 0.25;
  const pips = Array.from({ length: UTURN.maxCharges }, (_, k) => <i key={k} className={k < h.charges ? 'on' : ''} />);
  const timers = ([['shield', h.shield, h.shieldMax], ['flash', h.flash, h.flashMax], ['slowmo', h.slow, h.slowMax]] as const).filter((c) => c[1] > 0);
  return (
    <div className="ui-layer ui-hudlayer" data-testid="hud" data-map={pos} data-mo={state === 'enter' ? 'hud' : 'hud-exit'} style={{ pointerEvents: 'none' }}>
      <div className="ui-hud">
        <Btn tone="sec" round className="ui-pausebtn" aria-label={T.pause} data-testid="pause" style={{ pointerEvents: 'auto' }}
          icon={<Glyph name="pause" size={24} />} onClick={() => { game.sfx('button'); useRunStore.getState().patch({ paused: true }); }} />
        <div className={`ui-pill ui-tip ${low ? 'low' : ''} ${h.tipPaused ? 'paused' : ''}`}>
          <span className="ui-tip-row"><span className="ui-tip-k">{T.tipShort}</span><b className="ui-num" data-testid="tip">+{formatMoney(Math.ceil(h.tip))}</b></span>
          <span className="ui-bar"><i style={{ transform: `scaleX(${frac(h.tip, h.tipMax)})` }} /></span>
        </div>
        <CashPill amount={h.cash} testid="hud-cash" />
      </div>
      <div className="ui-hud2">
        <TurnCard game={game} />
        <div className={`ui-pill ui-status ${h.pipsFlash ? 'flash' : ''}`}>
          <KitIcon name="ic_blocks" size={20} />
          <span className="ui-num" data-testid="blocks">{Number.isFinite(h.blocks) ? T.blocksN(h.blocks) : '–'}</span>
          {h.chain > 0 && <b className="ui-num ui-chain" data-testid="chain">x{h.mult}</b>}
          {h.trait !== 'standard' && <KitIcon name={h.trait === 'hot' ? 'trait_hot' : 'trait_fragile'} size={20} alt={T.trait[h.trait]} />}
          <span className="ui-upips" aria-label={T.uturn}>{pips}</span>
        </div>
      </div>
      <Minimap game={game} />
      {timers.length > 0 && (
        <div className="ui-timers">
          {timers.map(([k, v, max]) => (
            <div key={k} className="ui-timer" aria-label={T.pickup[k]}>
              <KitIcon name={PU[k]} size={34} />
              <span className="ui-bar"><i style={{ transform: `scaleX(${frac(v, max)})` }} /></span>
            </div>
          ))}
        </div>
      )}
      {h.dropHint && <div className="ui-hint" style={{ top: '30%' }} data-testid="drop-hint"><span className="ui-pill">{T.dropSide[h.dropHint]}</span></div>}
      {h.uturnHint && <div className="ui-hint"><span className="ui-pill ui-pulse"><KitIcon name="turn_uturn" size={26} />{T.uturnHint}</span></div>}
      {debug && <div className="ui-debug" style={{ color: h.calls > BUDGET.maxDrawCalls ? 'var(--color-tomato)' : undefined }}>{h.fps.toFixed(0)} fps · {h.calls} dc · {(h.tris / 1000).toFixed(0)}k tri</div>}
    </div>
  );
}
