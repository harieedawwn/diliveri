// Minimal text HUD for the greybox slice: speed, blocks to the test destination, U-turn pips, fps,
// draw calls. Replaced by the real HUD in P09.
import { VI } from '../../content/vi';
import { BUDGET, UTURN } from '../config/tuning';
import { useRunStore } from '../state/store';

const T = VI.runner;
export function DebugHud() {
  const h = useRunStore((s) => s.hud);
  const pips = Array.from({ length: UTURN.maxCharges }, (_, k) => (k < h.charges ? '●' : '○')).join(' ');
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: 'var(--font-mono)', color: 'var(--color-ink)' }}>
      <div data-testid="hud" style={{ position: 'absolute', top: 'max(8px, env(safe-area-inset-top))', left: 8, right: 8, display: 'flex', justifyContent: 'space-between', fontSize: 13, lineHeight: 1.35 }}>
        <div style={{ background: 'var(--color-paper)', padding: '4px 8px', borderRadius: 'var(--radius-xs)', boxShadow: 'var(--shadow-paper)' }}>
          <div>{T.speed} {h.speed.toFixed(1)} m/s</div>
          <div>{T.blocks} {Number.isFinite(h.blocks) ? h.blocks : '–'} {T.blockUnit}</div>
          <div style={{ color: h.pipsFlash ? 'var(--color-stamp)' : undefined }}>{T.uturn} {pips}</div>
        </div>
        <div style={{ background: 'var(--color-paper)', padding: '4px 8px', borderRadius: 'var(--radius-xs)', textAlign: 'right', boxShadow: 'var(--shadow-paper)' }}>
          <div>{h.fps.toFixed(0)} fps</div>
          <div style={{ color: h.calls > BUDGET.maxDrawCalls ? 'var(--color-stamp)' : undefined }}>{h.calls} dc</div>
          <div>{(h.tris / 1000).toFixed(0)}k tri</div>
        </div>
      </div>
      {h.uturnHint && (
        <div style={{ position: 'absolute', top: 96, left: 0, right: 0, textAlign: 'center' }}>
          <span className="uturn-hint" style={{ background: 'var(--color-stamp)', color: 'var(--color-paper-hi)', padding: '4px 10px', borderRadius: 'var(--radius-tag)', fontFamily: 'var(--font-body)', fontWeight: 700 }}>↶ {T.uturnHint}</span>
        </div>
      )}
    </div>
  );
}
