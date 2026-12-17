// Shop (§13): three pickup upgrade rows (tiers 1–3) and the second courier.
import { formatMoney, VI } from '../../content/vi';
import { PICKUPS, SHOP } from '../config/tuning';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';

const T = VI.runner;
const KINDS = ['shield', 'flash', 'slowmo'] as const;
const SECONDS = { shield: PICKUPS.shield.seconds, flash: PICKUPS.flash.seconds, slowmo: PICKUPS.slowmo.seconds };

export function ShopScreen({ game }: { game: Game }) {
  const { cash, upgrades, owned, courier } = useRunStore();
  const buy = (fn: () => boolean) => { if (fn()) game.sfx('pickup'); else game.sfx('graze'); };
  return (
    <div className="rn-modal" data-testid="shop-panel">
      <div className="rn-panel dl-paper-hi" style={{ boxShadow: 'var(--shadow-lift)', borderRadius: 'var(--radius-plate)' }}>
        <h2 className="dl-head">{T.shopTitle}</h2>
        <div className="rn-cash dl-paper" style={{ alignSelf: 'flex-start' }}><span className="dl-label">{T.cash}</span><b data-testid="shop-cash">{formatMoney(cash)}</b></div>
        {KINDS.map((k) => {
          const tier = upgrades[k], price = game.upgradePrice(k);
          return (
            <div className="rn-item" key={k} data-testid={`up-${k}`}>
              <div>
                <h3>{T.upgrade[k].name}</h3>
                <p>{T.upgrade[k].note}</p>
                <span className="rn-mono">{T.tier(tier)} · {T.seconds(SECONDS[k][tier])}{price !== null ? ` → ${T.seconds(SECONDS[k][tier + 1])}` : ''}</span>
              </div>
              <button type="button" className="dl-btn dl-btn-primary" disabled={price === null || cash < price} onClick={() => buy(() => game.buyUpgrade(k))}>
                {price === null ? T.maxed : `${T.buy} ${formatMoney(price)}`}
              </button>
            </div>
          );
        })}
        <div className="rn-item" data-testid="up-courier">
          <div><h3>{T.secondCourier}</h3><p>{T.secondCourierNote}</p></div>
          {owned.includes('male') ? (
            <button type="button" className="dl-btn dl-btn-ghost" onClick={() => game.selectCourier('male')} aria-pressed={courier === 'male'}>{courier === 'male' ? T.picked : T.pick}</button>
          ) : (
            <button type="button" className="dl-btn dl-btn-primary" disabled={cash < SHOP.secondCourierPrice} onClick={() => buy(() => game.buyCourier('male'))}>{T.buy} {formatMoney(SHOP.secondCourierPrice)}</button>
          )}
        </div>
        <button type="button" className="dl-btn dl-btn-ghost" data-testid="shop-back" onClick={() => { game.sfx('button'); game.openShop(false); }}>{T.back}</button>
      </div>
    </div>
  );
}
