// NÂNG CẤP tab (upgrades.jpg): one navy card per pickup: icon tile, name, note, tier dots, yellow price button.
import { formatMoney, VI } from '../../content/vi';
import { PICKUPS } from '../config/tuning';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Icon } from './icons';
import { Btn, ScreenTitle } from './Kit';

const T = VI.runner;
const KINDS = ['shield', 'flash', 'slowmo'] as const;
const SECONDS = { shield: PICKUPS.shield.seconds, flash: PICKUPS.flash.seconds, slowmo: PICKUPS.slowmo.seconds };
const TIERS = PICKUPS.upgradePrices.length;

export function ShopScreen({ game }: { game: Game }) {
  const { cash, upgrades } = useRunStore();
  const buy = (fn: () => boolean) => { if (fn()) game.sfx('pickup'); else game.sfx('graze'); };
  return (
    <div className="rn-screen" data-testid="shop-panel">
      <div className="rn-head"><ScreenTitle title={T.shopTitle} backLabel={T.back} onBack={() => { game.sfx('button'); game.openTab('main'); }} /></div>
      <span className="rn-sr" data-testid="shop-cash">{formatMoney(cash)}</span>
      <div className="rn-scroll mo-stagger">
        {KINDS.map((k, i) => {
          const tier = upgrades[k], price = game.upgradePrice(k);
          return (
            <div className="gm-card rn-up" key={k} data-testid={`up-${k}`} data-kind={k} style={{ ['--i' as string]: i }}>
              <span className="gm-tile"><Icon name={k} size={38} /></span>
              <div className="rn-up-text">
                <h3 className="gm-out">{T.upgrade[k].name}</h3>
                <p>{T.upgrade[k].note}</p>
                <span className="rn-dots" aria-label={T.tier(tier)}>
                  {Array.from({ length: TIERS }, (_, d) => <i key={d} className={d < tier ? 'on' : ''} />)}
                  <small>{T.seconds(SECONDS[k][tier])}{price !== null ? ` → ${SECONDS[k][tier + 1]}` : ''}</small>
                </span>
              </div>
              <Btn size="sm" className={price === null ? '' : 'gm-money'} disabled={price === null || cash < price} onClick={() => buy(() => game.buyUpgrade(k))}>
                {price === null ? T.maxed : formatMoney(price)}
              </Btn>
            </div>
          );
        })}
      </div>
    </div>
  );
}
