// NHÂN VẬT tab: UI only. The 3D couriers stand in the street (P22 reads useMenu: mode 'picker' + preview).
// Tapping a name plate previews; the select button saves the choice and returns to the main tab.
import { useEffect } from 'react';
import { VI } from '../../content/vi';
import { useMenu } from '../scene/menu/menuState';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Btn, ScreenTitle } from './Kit';
import { KitIcon } from './KitIcon';

const T = VI.runner;
const COURIERS = ['male', 'female'] as const; // Evan, Navy

export function PickerScreen({ game }: { game: Game }) {
  const courier = useRunStore((s) => s.courier);
  const preview = useMenu((s) => s.preview);
  useEffect(() => { useMenu.getState().setPreview(courier); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => { game.sfx('button'); game.openTab('main'); };
  const choose = () => { if (preview !== courier) game.selectCourier(preview); back(); };
  return (
    <div className="ui-screen" data-testid="picker-panel">
      <div className="ui-head"><ScreenTitle title={T.tabs.picker} backLabel={T.back} onBack={back} /></div>
      <div className="ui-spacer" />
      <div className="ui-picker mo-stagger">
        <div className="ui-plates" role="radiogroup" aria-label={T.courierPick} data-testid="couriers" style={{ ['--i' as string]: 0 }}>
          {COURIERS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={preview === c} data-testid={`courier-${c}`} className="ui-plate"
              onClick={() => { if (preview !== c) { game.sfx('button'); useMenu.getState().setPreview(c); } }}>
              <b>{T.courier[c]}</b>
              <small>{courier === c ? T.picked : T.courierSub[c]}</small>
            </button>
          ))}
        </div>
        <Btn size="xl" className="ui-wide" style={{ ['--i' as string]: 1 }} data-testid="picker-ok" onClick={choose}
          icon={preview === courier ? <KitIcon name="ic_check" size={26} /> : undefined}>
          {preview === courier ? T.picked : `${T.pick} ${T.courier[preview]}`}
        </Btn>
      </div>
    </div>
  );
}
