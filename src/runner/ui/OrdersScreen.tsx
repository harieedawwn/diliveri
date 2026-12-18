// ĐƠN tab: the tickets in full (pay, tip, trait note) and the last run's receipt.
import { formatMoney, VI } from '../../content/vi';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { ScreenTitle } from './Kit';
import { KitIcon } from './KitIcon';
import { TicketBody } from './MainScreen';

const T = VI.runner;

export function OrdersScreen({ game }: { game: Game }) {
  const { tickets, lastRun } = useRunStore();
  const R = T.receipt;
  const rows: Array<[string, string]> = lastRun ? [
    [R.delivered, String(lastRun.delivered)],
    [R.orders, `+${formatMoney(lastRun.orderCash)}`],
    [R.coins, `+${formatMoney(lastRun.coinCash)}`],
    [R.chain, `x${lastRun.bestMult}`],
  ] : [];
  return (
    <div className="ui-screen" data-testid="orders-panel">
      <div className="ui-head"><ScreenTitle title={T.tabs.orders} backLabel={T.back} onBack={() => { game.sfx('button'); game.openTab('main'); }} /></div>
      <div className="ui-scroll mo-stagger">
        <h3 className="ui-label" style={{ ['--i' as string]: 0 }}>{T.ordersTitle}</h3>
        {(['standard', 'hard'] as const).map((k, i) => tickets[k] && (
          <div key={k} className={`ui-card ui-order ${k}`} style={{ ['--i' as string]: i + 1 }}>
            <TicketBody o={tickets[k]!} />
            <p className="ui-order-note">{T.tip} {formatMoney(tickets[k]!.tipMax)}{tickets[k]!.trait !== 'standard' ? ` · ${T.traitNote[tickets[k]!.trait]}` : ''}</p>
          </div>
        ))}
        <div className="ui-card ui-receipt" data-testid="receipt" style={{ ['--i' as string]: 3 }}>
          <h3 className="ui-h ui-h3">{R.title}</h3>
          {lastRun ? (
            <>
              {rows.map(([a, b]) => <div className="ui-row" key={a}><span>{a}</span><b className="ui-num">{b}</b></div>)}
              <div className="ui-total"><span>{R.total}</span><span className="ui-total-v"><KitIcon name="ic_cash" size={26} /><b className="ui-num">+{formatMoney(lastRun.earned)}</b></span></div>
            </>
          ) : <p className="ui-muted">{R.none}</p>}
        </div>
      </div>
    </div>
  );
}
