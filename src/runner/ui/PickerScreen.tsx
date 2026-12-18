// NHÂN VẬT tab (courier-picker.jpg): two portrait cards, the chosen one gold with a stamp; Xác nhận returns to the main tab.
// Selecting swaps the 3D courier at once (Game.selectCourier). Portraits are flat SVG busts coloured from runner.css.
import { VI } from '../../content/vi';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Btn, ScreenTitle } from './Kit';

const T = VI.runner;
type Courier = 'female' | 'male';

function Bust({ c }: { c: Courier }) {
  return (
    <svg viewBox="0 0 120 150" className={`rn-bust rn-bust-${c}`} aria-hidden="true">
      <path className="cloth" d="M14 150c2-34 18-52 46-52s44 18 46 52z" />
      <path className="trim" d="M52 98h16l-3 52h-10z" />
      <rect className="skin" x="51" y="80" width="18" height="18" rx="6" />
      <ellipse className="skin" cx="60" cy="62" rx="22" ry="25" />
      {c === 'female' ? (
        <>
          <path className="hat" d="M36 58c0-20 10-32 24-32s24 12 24 32c-6-6-14-8-24-8s-18 2-24 8z" />
          <circle className="hat" cx="60" cy="24" r="7" />
          <path className="scarf" d="M38 92c8 8 36 8 44 0l4 10c-10 10-42 10-52 0zM74 100l10 30-12 2-6-26z" />
        </>
      ) : (
        <>
          <path className="hat" d="M37 56c0-18 10-28 23-28s23 10 23 28z" />
          <path className="hat" d="M60 50h32c2 6-2 9-8 9H60z" />
          <path className="strap" d="M24 112l14-14M96 112l-14-14" />
        </>
      )}
      <circle className="eye" cx="52" cy="66" r="2.4" /><circle className="eye" cx="68" cy="66" r="2.4" />
      <path className="eye-line" d="M53 76q7 5 14 0" />
    </svg>
  );
}

export function PickerScreen({ game }: { game: Game }) {
  const courier = useRunStore((s) => s.courier);
  const back = () => { game.sfx('button'); game.openTab('main'); };
  return (
    <div className="rn-screen" data-testid="picker-panel">
      <div className="rn-head"><ScreenTitle title={T.tabs.picker} backLabel={T.back} onBack={back} /></div>
      <div className="rn-cards mo-stagger" role="radiogroup" aria-label={T.courierPick} data-testid="couriers">
        {(['female', 'male'] as const).map((c, i) => (
          <button key={c} type="button" role="radio" aria-checked={courier === c} data-testid={`courier-${c}`} className="rn-pcard" style={{ ['--i' as string]: i }}
            onClick={() => { if (courier !== c) { game.sfx('button'); game.selectCourier(c); } }}>
            <Bust c={c} />
            <span className="gm-out rn-pname">{T.courier[c]}</span>
            {courier === c ? <span className="dl-stamp dl-stamp-ok rn-pstamp">{T.picked}</span> : <span className="rn-pick">{T.pick}</span>}
          </button>
        ))}
      </div>
      <div className="rn-spacer" />
      <div className="rn-cta"><Btn tone="mint" size="md" data-testid="picker-ok" onClick={back}>{T.confirm}</Btn></div>
    </div>
  );
}
