// Main tab: logo, last-run line and the big BẮT ĐẦU button. It opens the order choice (2 tickets); picking one starts the run.
import { useState } from 'react';
import { formatMoney, VI } from '../../content/vi';
import type { Order, OrderKind } from '../systems/types';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Icon } from './icons';
import { Btn } from './Kit';

const T = VI.runner;

/** Compact kraft ticket: icon, kind, base pay tag, distance and trait. */
export function MiniTicket({ o }: { o: Order }) {
  return (
    <>
      <Icon name={o.kind === 'hard' ? 'scooter' : 'box'} size={40} />
      <b className="rn-tk-name">{T.ticket[o.kind]}</b>
      <span className={`rn-price ${o.kind === 'hard' ? 'hard' : ''}`}>{formatMoney(o.base)}</span>
      <small className="rn-tk-sub">{T.blocksN(o.blocks)}{o.trait !== 'standard' ? ` · ${T.trait[o.trait]}` : ''}</small>
    </>
  );
}

export function MainScreen({ game }: { game: Game }) {
  const { tickets, lastRun } = useRunStore();
  const [choosing, setChoosing] = useState(false);
  const noTicket = !tickets.standard && !tickets.hard;
  const start = (k: OrderKind) => { game.sfx('button'); game.startRun(k); };
  return (
    <div className="rn-screen" data-testid="main">
      <div className="rn-head">
        <Btn tone="navy" size="sm" icon="gear" className="gm-square" aria-label={T.tabs.settings} onClick={() => { game.sfx('button'); game.openTab('settings'); }} />
      </div>
      <h1 className="gm-out rn-logo">{VI.brand}</h1>
      {choosing ? (
        <div className="mo-stagger rn-tickets" data-testid="order-choice">
          <h3 className="gm-out rn-sub" style={{ ['--i' as string]: 0 }}>{T.chooseOrder}</h3>
          {(['standard', 'hard'] as const).map((k, i) => tickets[k] && (
            <button key={k} type="button" className={`dl-ticket rn-tk ${tickets[k]!.trait !== 'standard' ? 'dl-ticket-note' : ''}`} style={{ ['--i' as string]: i + 1 }}
              data-testid={`ticket-${k}`} onClick={() => start(k)}>
              <MiniTicket o={tickets[k]!} />
            </button>
          ))}
          {noTicket && <p className="rn-note">{T.noTicket}</p>}
        </div>
      ) : null}
      <div className="rn-spacer" />
      {!choosing && lastRun && lastRun.earned > 0 && (
        <button type="button" className="rn-lastrun gm-pill" data-testid="last-run" onClick={() => { game.sfx('button'); game.openTab('orders'); }}>
          {T.lastRunLine(lastRun.earned, lastRun.delivered)}
        </button>
      )}
      <div className="rn-cta">
        {choosing
          ? <Btn tone="navy" size="md" data-testid="order-back" onClick={() => { game.sfx('button'); setChoosing(false); }}>{T.back}</Btn>
          : <Btn size="xl" icon="play" iconAfter data-testid="run" disabled={noTicket} onClick={() => { game.sfx('button'); setChoosing(true); }}>{T.start}</Btn>}
      </div>
    </div>
  );
}
