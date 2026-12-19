// Delivery toast (kit "Đã giao" stamp + amount near the top, never stops the run) and the pause panel.
import { formatMoney, VI } from '../../content/vi';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Btn } from './Kit';
import { KitIcon } from './KitIcon';
import { FullscreenButton } from './FullscreenButton';
import { SettingsRows } from './SettingsScreen';

const T = VI.runner;

export function DeliveredToast() {
  const s = useRunStore((x) => x.stamp);
  if (!s) return null;
  return (
    <div className="ui-toast" key={s.key} data-testid="delivered" aria-label={T.delivered}>
      <KitIcon name="stamp_delivered" size={64} alt={T.delivered} className="ui-toast-stamp" />
      <span className="ui-pill ui-toast-amt"><b className="ui-num">+{formatMoney(s.amount)}</b>{s.mult > 1 && <small className="ui-num">x{s.mult}</small>}</span>
    </div>
  );
}

export function PauseScreen({ game, onToMain }: { game: Game; onToMain: () => void }) {
  const patch = useRunStore.getState().patch;
  return (
    <div className="ui-modal" data-testid="pause-panel" data-mo="enter">
      <div className="ui-pause ui-card mo-stagger">
        <h2 className="ui-h ui-h2" style={{ ['--i' as string]: 0 }}>{T.pauseTitle}</h2>
        <Btn size="xl" className="ui-wide" data-testid="resume" style={{ ['--i' as string]: 1 }} onClick={() => { game.sfx('button'); patch({ paused: false }); }}>{T.resume}</Btn>
        <SettingsRows game={game} from={2} />
        <FullscreenButton style={{ ['--i' as string]: 3 }} />
        <Btn tone="sec" className="ui-wide" data-testid="to-main" style={{ ['--i' as string]: 4 }} onClick={() => { game.sfx('button'); onToMain(); }}>{T.toMain}</Btn>
      </div>
    </div>
  );
}
