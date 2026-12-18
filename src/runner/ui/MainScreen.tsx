// Main screen: cash, two order tickets (or the pending one), courier picker, Chạy / Cửa hàng.
import { useState } from 'react';
import { formatMoney, VI } from '../../content/vi';
import type { Order, OrderKind } from '../systems/types';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';

const T = VI.runner;

export function TicketBody({ o, dented }: { o: Order; dented?: boolean }) {
  return (
    <>
      <h3>{T.ticket[o.kind]}</h3>
      <span className="rn-mono">{T.blocksN(o.blocks)}</span>
      <p>{T.base} {formatMoney(o.base)} · {T.tip} {formatMoney(o.tipMax)}</p>
      {o.trait !== 'standard' && <span className={`dl-stamp rn-trait ${o.trait === 'hot' ? '' : 'dl-stamp-ok'}`}>{T.trait[o.trait]}</span>}
      {o.trait !== 'standard' && <p>{T.traitNote[o.trait]}</p>}
      {dented && <span className="dl-stamp rn-stampdent">{T.dented}</span>}
    </>
  );
}

export function MainScreen({ game }: { game: Game }) {
  const { cash, tickets, pending, courier } = useRunStore();
  const [kind, setKind] = useState<OrderKind>('standard');
  const pick = (k: OrderKind) => { setKind(k); game.sfx('button'); };
  const noTicket = !tickets.standard && !tickets.hard;
  const chosen: OrderKind = tickets[kind] ? kind : tickets.standard ? 'standard' : 'hard';
  return (
    <div className="rn-layer" data-testid="main">
      <div className="rn-scrim" />
      <div className="rn-cash dl-paper-hi">
        <span className="dl-label">{T.cash}</span><b data-testid="cash">{formatMoney(cash)}</b>
      </div>
      <div className="rn-spacer" />
      {pending ? (
        <div className="dl-ticket rn-ticket rn-static" data-testid="pending-ticket">
          <TicketBody o={pending.order} dented />
          <p>{T.continuesLeft(pending.continuesLeft)}</p>
        </div>
      ) : (
        <div className="rn-tickets">
          {(['standard', 'hard'] as const).map((k) => tickets[k] && (
            <button key={k} type="button" className={`dl-ticket rn-ticket ${tickets[k]!.trait !== 'standard' ? 'dl-ticket-note' : ''}`}
              aria-pressed={chosen === k} data-testid={`ticket-${k}`} onClick={() => pick(k)}>
              <TicketBody o={tickets[k]!} />
            </button>
          ))}
          {noTicket && <p className="rn-note">{T.noTicket}</p>}
        </div>
      )}
      <div className="rn-actions">
        {pending ? (
          <>
            <button type="button" className="dl-btn dl-btn-primary" data-testid="continue" onClick={() => { game.sfx('button'); game.startPending(); }}>{T.continueOrder}</button>
            <button type="button" className="dl-btn dl-btn-ghost rn-small rn-ghost" data-testid="new-order" onClick={() => { game.sfx('button'); game.dropPending(); }}>{T.newOrder}</button>
          </>
        ) : (
          <>
            <button type="button" className="dl-btn dl-btn-primary" data-testid="run" disabled={noTicket} onClick={() => { game.sfx('button'); game.startRun(chosen); }}>{T.run}</button>
            <button type="button" className="dl-btn dl-btn-ghost rn-small rn-ghost" data-testid="shop" onClick={() => { game.sfx('button'); game.openShop(true); }}>{T.shop}</button>
          </>
        )}
      </div>
      <div className="rn-couriers" data-testid="couriers" role="radiogroup" aria-label={T.courierPick}>
        {(['female', 'male'] as const).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={courier === c} data-testid={`courier-${c}`} className="dl-paper-hi rn-courier"
            onClick={() => { game.sfx('button'); game.selectCourier(c); }}>
            <span className="rn-avatar" aria-hidden="true" data-c={c} />
            <span><b>{T.courier[c]}</b><small>{courier === c ? T.picked : T.courierSub[c]}</small></span>
          </button>
        ))}
      </div>
      {pending && <div style={{ marginTop: 6 }}><button type="button" className="dl-btn dl-btn-ghost rn-small rn-ghost" style={{ width: '100%' }} onClick={() => { game.sfx('button'); game.openShop(true); }}>{T.shop}</button></div>}
    </div>
  );
}
