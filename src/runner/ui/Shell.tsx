// Menu shell (spec v3 UI): cash pill top-right, one tab screen at a time (cross-switch), bottom 5-tab dock.
// The 3D street with the idle courier shows through; the centre of the screen stays clear.
import { VI } from '../../content/vi';
import type { Game } from '../systems/Game';
import { Tab, useRunStore } from '../state/store';
import { Icon, IconName } from './icons';
import { CashPill } from './Kit';
import { MainScreen } from './MainScreen';
import { OrdersScreen } from './OrdersScreen';
import { PickerScreen } from './PickerScreen';
import { ScreenSwitch } from './Presence';
import { SettingsScreen } from './SettingsScreen';
import { ShopScreen } from './ShopScreen';

const T = VI.runner;
const TABS: Array<{ id: Tab; icon: IconName; testid: string }> = [
  { id: 'orders', icon: 'orders', testid: 'tab-orders' },
  { id: 'picker', icon: 'courier', testid: 'tab-picker' },
  { id: 'main', icon: 'run', testid: 'tab-main' },
  { id: 'shop', icon: 'upgrade', testid: 'shop' },
  { id: 'settings', icon: 'gear', testid: 'tab-settings' },
];
const SCREENS: Record<Tab, (p: { game: Game }) => React.ReactNode> = {
  main: MainScreen, orders: OrdersScreen, picker: PickerScreen, shop: ShopScreen, settings: SettingsScreen,
};

export function Shell({ game, tab, state }: { game: Game; tab: Tab; state: 'enter' | 'exit' }) {
  const cash = useRunStore((s) => s.cash);
  const counting = useRunStore((s) => s.endRun !== null);
  const go = (t: Tab) => { if (t !== tab) { game.sfx('button'); game.openTab(t); } };
  return (
    <div className="rn-layer rn-shell" data-mo={state} data-testid="shell">
      <div className="rn-cashslot"><CashPill amount={cash} testid="cash" hidden={counting} /></div>
      <div className="rn-stage">
        <ScreenSwitch id={tab} render={(id) => { const S = SCREENS[id as Tab]; return <S game={game} />; }} />
      </div>
      <nav className="gm-dock" aria-label={T.tabs.main}>
        {TABS.map((t) => (
          <button key={t.id} type="button" className="gm-tab" aria-current={tab === t.id ? 'page' : undefined} data-testid={t.testid} onClick={() => go(t.id)}>
            <Icon name={t.icon} size={26} /><span>{T.tabs[t.id]}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
