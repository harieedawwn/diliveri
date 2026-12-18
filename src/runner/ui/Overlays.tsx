// Stamps (delivered, crash) and the pause panel.
import { VI } from '../../content/vi';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { sound } from '../../audio/sound';

const T = VI.runner;

export function DeliveredStamp() {
  const s = useRunStore((x) => x.stamp);
  if (!s) return null;
  return (
    <div className="rn-delivered" key={s.key} data-testid="delivered">
      <div className="dl-stamp dl-stamp-ok rn-bigstamp">{T.delivered}<small>{T.deliveredLine(s.amount, s.mult)}</small></div>
    </div>
  );
}

export function CrashStamp() {
  const { crashReason, pending, cancelled } = useRunStore();
  return (
    <div className="rn-center" data-testid="crash">
      <div className="dl-stamp rn-bigstamp">
        {crashReason ? T.crashed[crashReason] : ''}
        <small>{cancelled ? T.cancelled : pending ? T.dented : ''}</small>
      </div>
    </div>
  );
}

export function PauseScreen({ game, onToMain }: { game: Game; onToMain: () => void }) {
  const soundOn = useRunStore((s) => s.soundOn);
  const mapPos = useRunStore((s) => s.minimapPos);
  const patch = useRunStore.getState().patch;
  const toggle = () => { sound.setMuted(soundOn); patch({ soundOn: !soundOn }); try { localStorage.setItem('diliveri.runner.sound', soundOn ? '0' : '1'); } catch { /* private mode */ } };
  return (
    <div className="rn-modal" data-testid="pause-panel">
      <div className="rn-panel dl-paper-hi dl-clip" style={{ boxShadow: 'var(--shadow-lift)', borderRadius: 'var(--radius-plate)' }}>
        <h2 className="dl-head">{T.pauseTitle}</h2>
        <button type="button" className="dl-btn dl-btn-primary" data-testid="resume" onClick={() => { game.sfx('button'); patch({ paused: false }); }}>{T.resume}</button>
        <button type="button" className="dl-btn dl-btn-ghost" data-testid="to-main" onClick={() => { game.sfx('button'); onToMain(); }}>{T.toMain}</button>
        <button type="button" className="dl-btn dl-btn-ghost" data-testid="sound" aria-pressed={soundOn} onClick={toggle}>{soundOn ? T.soundOn : T.soundOff}</button>
        <button type="button" className="dl-btn dl-btn-ghost" data-testid="map-pos" aria-pressed={mapPos === 'bl'} onClick={() => { game.sfx('button'); game.setMinimapPos(mapPos === 'tl' ? 'bl' : 'tl'); }}>
          {T.settings.minimap}: {mapPos === 'tl' ? T.settings.mapTop : T.settings.mapBottom}
        </button>
      </div>
    </div>
  );
}
