// Menu shell (spec v4 UI direction v2): cash pill top-right, one tab screen at a time (cross-switch), floating bottom
// dock with kit tab icons. The couriers tab shows a 3D portrait of the selected courier. The 3D street shows through.
import { ReactNode, useEffect } from 'react';
import { VI } from '../../content/vi';
import type { Game } from '../systems/Game';
import { Tab, useRunStore } from '../state/store';
import { useCourierPortrait } from './courierPortrait';
import { CashPill } from './Kit';
import { KitIcon } from './KitIcon';
import type { KitName } from './kitManifest';
import { MainScreen } from './MainScreen';
import { panelMoving } from './menuSync';
import { OrdersScreen } from './OrdersScreen';
import { PickerScreen } from './PickerScreen';
import { ScreenSwitch } from './Presence';
import { SettingsScreen } from './SettingsScreen';
import { ShopScreen } from './ShopScreen';

const T = VI.runner;
const TABS: Array<{ id: Tab; icon: KitName | 'portrait'; testid: string }> = [
  { id: 'orders', icon: 'tab_orders', testid: 'tab-orders' },
  { id: 'picker', icon: 'portrait', testid: 'tab-picker' },
  { id: 'main', icon: 'tab_start', testid: 'tab-main' },
  { id: 'shop', icon: 'tab_upgrades', testid: 'shop' },
  { id: 'settings', icon: 'tab_settings', testid: 'tab-settings' },
];
const SCREENS: Record<Tab, (p: { game: Game }) => ReactNode> = {
  main: MainScreen, orders: OrdersScreen, picker: PickerScreen, shop: ShopScreen, settings: SettingsScreen,
};

function Portrait() {
  const courier = useRunStore((s) => s.courier);
  const src = useCourierPortrait(courier);
  return <span className="ui-portrait">{src && <img src={src} alt="" draggable={false} />}</span>;
}

export function Shell({ game, tab, state }: { game: Game; tab: Tab; state: 'enter' | 'exit' }) {
  const cash = useRunStore((s) => s.cash);
  const counting = useRunStore((s) => s.endRun !== null);
  useEffect(() => { panelMoving(); }, [tab]);
  const go = (t: Tab) => { if (t !== tab) { game.sfx('button'); game.openTab(t); } };
  return (
    <div className="ui-layer ui-shell" data-mo={state} data-testid="shell">
      <div className="ui-cashslot"><CashPill amount={cash} testid="cash" hidden={counting} /></div>
      <div className="ui-stage">
        <ScreenSwitch id={tab} render={(id) => { const S = SCREENS[id as Tab]; return <S game={game} />; }} />
      </div>
      <nav className="ui-dock" aria-label={T.tabs.main}>
        {TABS.map((t) => (
          <button key={t.id} type="button" className="ui-tab" aria-current={tab === t.id ? 'page' : undefined} data-testid={t.testid} onClick={() => go(t.id)}>
            {t.icon === 'portrait' ? <Portrait /> : <KitIcon name={t.icon} size={34} />}
            <span>{T.tabs[t.id]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
