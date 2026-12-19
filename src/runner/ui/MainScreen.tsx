// Main tab: kit logo, last-run line and the big BẮT ĐẦU button. It opens the order choice sheet (2 tickets);
// picking one starts the run.
import { useState } from 'react';
import { formatMoney, VI } from '../../content/vi';
import type { Order, OrderKind } from '../systems/types';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Btn } from './Kit';
import { KitIcon } from './KitIcon';
import { panelMoving } from './menuSync';
import { MO } from './motion';
import { InAppBanner, IosHint } from './InAppBanner';
import { isIOS, isStandalone } from '../platform/env';

const T = VI.runner;

/** Order ticket: kit art, kind, payout, distance, trait badge. Used in the choice sheet and the ĐƠN tab. */
export function TicketBody({ o }: { o: Order }) {
  return (
    <>
      <KitIcon name={o.kind === 'hard' ? 'order_hard' : 'order_standard'} size={64} className="ui-tk-art" />
      <b className="ui-tk-name">{T.ticket[o.kind]}</b>
      <span className="ui-tk-pay"><KitIcon name="ic_cash" size={20} /><b className="ui-num">{formatMoney(o.base)}</b></span>
      <span className="ui-tk-meta"><KitIcon name="ic_blocks" size={18} />{T.blocksN(o.blocks)}</span>
      {o.trait !== 'standard' && (
        <span className={`ui-badge ${o.trait}`}><KitIcon name={o.trait === 'hot' ? 'trait_hot' : 'trait_fragile'} size={18} />{T.trait[o.trait]}</span>
      )}
    </>
  );
}

export function MainScreen({ game }: { game: Game }) {
  const { tickets, lastRun } = useRunStore();
  const [choosing, setChoosing] = useState(false);
  const [closing, setClosing] = useState(false);
  const noTicket = !tickets.standard && !tickets.hard;
  const start = (k: OrderKind) => { game.sfx('button'); game.startRun(k); };
  const open = () => { game.sfx('button'); panelMoving(); setChoosing(true); };
  const close = () => {
    game.sfx('button'); panelMoving(); setClosing(true);
    window.setTimeout(() => { setChoosing(false); setClosing(false); }, MO.exit);
  };
  return (
    <div className="ui-screen" data-testid="main">
      <div className="ui-banners"><InAppBanner /><IosHint show={!!lastRun && isIOS() && !isStandalone()} /></div>
      <div className="ui-logo"><KitIcon name="logo" size={150} alt={VI.brand} /></div>
      <div className="ui-spacer" />
      {choosing ? (
        <div className="ui-sheet mo-sheet" data-out={closing ? '1' : '0'} data-testid="order-choice">
          <h3 className="ui-h ui-h3">{T.chooseOrder}</h3>
          <div className="ui-tickets mo-stagger">
            {(['standard', 'hard'] as const).map((k, i) => tickets[k] && (
              <button key={k} type="button" className={`ui-tk ${k}`} style={{ ['--i' as string]: i }} data-testid={`ticket-${k}`} onClick={() => start(k)}>
                <TicketBody o={tickets[k]!} />
              </button>
            ))}
          </div>
          {noTicket && <p className="ui-note">{T.noTicket}</p>}
          <Btn tone="sec" data-testid="order-back" className="ui-sheet-back" icon={<KitIcon name="ic_back" size={20} />} onClick={close}>{T.back}</Btn>
        </div>
      ) : (
        <div className="ui-maincta mo-stagger">
          {lastRun && lastRun.earned > 0 && (
            <button type="button" className="ui-pill ui-lastrun" style={{ ['--i' as string]: 0 }} data-testid="last-run" onClick={() => { game.sfx('button'); game.openTab('orders'); }}>
              <KitIcon name="ic_check" size={22} /><span>{T.lastRunLine(lastRun.earned, lastRun.delivered)}</span>
            </button>
          )}
          <Btn size="xl" className="caps ui-start" style={{ ['--i' as string]: 1 }} data-testid="run" disabled={noTicket} onClick={open}>{T.start}</Btn>
        </div>
      )}
    </div>
  );
}
