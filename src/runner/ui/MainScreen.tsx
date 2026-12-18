// Main tab (main.jpg): logo, two order tickets (or the pending order), last-run line, big CHẠY above the dock.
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
  const { tickets, pending, lastRun, chosen } = useRunStore();
  const patch = useRunStore.getState().patch;
  const pick = (k: OrderKind) => { patch({ chosen: k }); game.sfx('button'); };
  const noTicket = !tickets.standard && !tickets.hard;
  const kind: OrderKind = tickets[chosen] ? chosen : tickets.standard ? 'standard' : 'hard';
  return (
    <div className="rn-screen" data-testid="main">
      <div className="rn-head">
        <Btn tone="navy" size="sm" icon="gear" className="gm-square" aria-label={T.tabs.settings} onClick={() => { game.sfx('button'); game.openTab('settings'); }} />
      </div>
      <h1 className="gm-out rn-logo">{VI.brand}</h1>
      <div className="mo-stagger rn-tickets">
        {pending ? (
          <div className="dl-ticket rn-tk rn-tk-pending" data-testid="pending-ticket" style={{ ['--i' as string]: 0 }}>
            <span className="rn-tk-kicker">{T.pendingTitle}</span>
            <MiniTicket o={pending.order} />
            <span className="rn-tk-left">{T.continuesLeft(pending.continuesLeft)}</span>
          </div>
        ) : (['standard', 'hard'] as const).map((k, i) => tickets[k] && (
          <button key={k} type="button" className={`dl-ticket rn-tk ${tickets[k]!.trait !== 'standard' ? 'dl-ticket-note' : ''}`} style={{ ['--i' as string]: i }}
            aria-pressed={kind === k} data-testid={`ticket-${k}`} onClick={() => pick(k)}>
            <MiniTicket o={tickets[k]!} />
          </button>
        ))}
        {!pending && noTicket && <p className="rn-note">{T.noTicket}</p>}
      </div>
      <div className="rn-spacer" />
      {lastRun && lastRun.earned > 0 && !pending && (
        <button type="button" className="rn-lastrun gm-pill" data-testid="last-run" onClick={() => { game.sfx('button'); game.openTab('orders'); }}>
          {T.lastRunLine(lastRun.earned, lastRun.delivered)}
        </button>
      )}
      <div className="rn-cta">
        {pending ? (
          <>
            <Btn size="md" icon="play" iconAfter data-testid="continue" onClick={() => { game.sfx('button'); game.startPending(); }}>{T.continueOrder}</Btn>
            <Btn tone="navy" size="md" data-testid="new-order" onClick={() => { game.sfx('button'); game.dropPending(); }}>{T.newOrder}</Btn>
          </>
        ) : (
          <Btn size="xl" icon="play" iconAfter data-testid="run" disabled={noTicket} onClick={() => { game.sfx('button'); game.startRun(kind); }}>{T.run}</Btn>
        )}
      </div>
    </div>
  );
}
