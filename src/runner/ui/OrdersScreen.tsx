// ĐƠN tab: the tickets in full (pay, tip, trait note) and the last run's receipt (delivered-receipt.jpg, kraft).
import { formatMoney, VI } from '../../content/vi';
import type { Order } from '../systems/types';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { ScreenTitle } from './Kit';

const T = VI.runner;

function TicketDetail({ o }: { o: Order }) {
  return (
    <>
      <h3>{T.ticket[o.kind]}</h3>
      <span className="rn-mono">{T.blocksN(o.blocks)}</span>
      <p>{T.base} {formatMoney(o.base)} · {T.tip} {formatMoney(o.tipMax)}</p>
      {o.trait !== 'standard' && <p><span className={`dl-stamp rn-trait ${o.trait === 'hot' ? '' : 'dl-stamp-ok'}`}>{T.trait[o.trait]}</span> {T.traitNote[o.trait]}</p>}
    </>
  );
}

export function OrdersScreen({ game }: { game: Game }) {
  const { tickets, pending, lastRun, chosen } = useRunStore();
  const R = T.receipt;
  const rows: Array<[string, string]> = lastRun ? [
    [R.delivered, String(lastRun.delivered)],
    [R.orders, `+${formatMoney(lastRun.orderCash)}`],
    [R.coins, `+${formatMoney(lastRun.coinCash)}`],
    [R.chain, `x${lastRun.bestMult}`],
  ] : [];
  return (
    <div className="rn-screen" data-testid="orders-panel">
      <div className="rn-head"><ScreenTitle title={T.tabs.orders} backLabel={T.back} onBack={() => { game.sfx('button'); game.openTab('main'); }} /></div>
      <div className="rn-scroll mo-stagger">
        <h3 className="gm-out rn-sub" style={{ ['--i' as string]: 0 }}>{pending ? T.pendingTitle : T.ordersTitle}</h3>
        {pending ? (
          <div className="dl-ticket rn-ticket" style={{ ['--i' as string]: 1 }}><TicketDetail o={pending.order} /><p>{T.continuesLeft(pending.continuesLeft)}</p></div>
        ) : (['standard', 'hard'] as const).map((k, i) => tickets[k] && (
          <button key={k} type="button" className={`dl-ticket rn-ticket ${tickets[k]!.trait !== 'standard' ? 'dl-ticket-note' : ''}`} aria-pressed={chosen === k}
            style={{ ['--i' as string]: i + 1 }} onClick={() => { game.sfx('button'); useRunStore.getState().patch({ chosen: k }); }}>
            <TicketDetail o={tickets[k]!} />
          </button>
        ))}
        <div className="dl-receipt rn-receipt" data-testid="receipt" style={{ ['--i' as string]: 3 }}>
          <h3>{R.title}</h3>
          {lastRun ? (
            <>
              {rows.map(([a, b]) => <div className="dl-leader" key={a}><span>{a}</span><i /><b>{b}</b></div>)}
              <div className="rn-total"><span>{R.total}</span><b className="gm-num">+{formatMoney(lastRun.earned)}</b></div>
            </>
          ) : <p>{R.none}</p>}
        </div>
      </div>
    </div>
  );
}
