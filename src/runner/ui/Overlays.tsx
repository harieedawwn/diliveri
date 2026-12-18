// Delivery toast (small "Đã giao" stamp + amount near the top, never stops the run) and the pause panel.
import { formatMoney, VI } from '../../content/vi';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Btn } from './Kit';
import { SettingsRows } from './SettingsScreen';

const T = VI.runner;

export function DeliveredToast() {
  const s = useRunStore((x) => x.stamp);
  if (!s) return null;
  return (
    <div className="rn-toast" key={s.key} data-testid="delivered">
      <span className="dl-stamp dl-stamp-ok rn-toast-stamp">{T.delivered}</span>
      <span className="gm-pill rn-toast-amt"><b className="gm-num">+{formatMoney(s.amount)}</b>{s.mult > 1 && <small>x{s.mult}</small>}</span>
    </div>
  );
}

export function PauseScreen({ game, onToMain }: { game: Game; onToMain: () => void }) {
  const patch = useRunStore.getState().patch;
  return (
    <div className="rn-modal" data-testid="pause-panel" data-mo="enter">
      <div className="rn-pause mo-stagger">
        <h2 className="gm-out gm-h2" style={{ ['--i' as string]: 0 }}>{T.pauseTitle}</h2>
        <Btn size="md" icon="play" iconAfter data-testid="resume" style={{ ['--i' as string]: 1 }} onClick={() => { game.sfx('button'); patch({ paused: false }); }}>{T.resume}</Btn>
        <SettingsRows game={game} from={2} />
        <Btn tone="navy" size="md" data-testid="to-main" style={{ ['--i' as string]: 4 }} onClick={() => { game.sfx('button'); onToMain(); }}>{T.toMain}</Btn>
      </div>
    </div>
  );
}
