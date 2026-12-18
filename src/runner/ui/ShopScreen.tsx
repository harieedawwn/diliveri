// NÂNG CẤP tab: one card per power-up: large kit art, name, note, level pips, seconds, price button.
import { formatMoney, VI } from '../../content/vi';
import { PICKUPS } from '../config/tuning';
import type { Game } from '../systems/Game';
import { useRunStore } from '../state/store';
import { Btn, ScreenTitle } from './Kit';
import { KitIcon } from './KitIcon';

const T = VI.runner;
const KINDS = ['shield', 'flash', 'slowmo'] as const;
const ART = { shield: 'pu_shield', flash: 'pu_flash', slowmo: 'pu_slowmo' } as const;
const SECONDS = { shield: PICKUPS.shield.seconds, flash: PICKUPS.flash.seconds, slowmo: PICKUPS.slowmo.seconds };
const TIERS = PICKUPS.upgradePrices.length;

export function ShopScreen({ game }: { game: Game }) {
  const { cash, upgrades } = useRunStore();
  const buy = (fn: () => boolean) => { if (fn()) game.sfx('pickup'); else game.sfx('graze'); };
  return (
    <div className="ui-screen" data-testid="shop-panel">
      <div className="ui-head"><ScreenTitle title={T.shopTitle} backLabel={T.back} onBack={() => { game.sfx('button'); game.openTab('main'); }} /></div>
      <span className="ui-sr" data-testid="shop-cash">{formatMoney(cash)}</span>
      <div className="ui-scroll mo-stagger">
        {KINDS.map((k, i) => {
          const tier = upgrades[k], price = game.upgradePrice(k);
          return (
            <div className="ui-card ui-up" key={k} data-testid={`up-${k}`} data-kind={k} style={{ ['--i' as string]: i }}>
              <span className="ui-up-art"><KitIcon name={ART[k]} size={76} /></span>
              <div className="ui-up-text">
                <h3 className="ui-h ui-h3">{T.upgrade[k].name}</h3>
                <p>{T.upgrade[k].note}</p>
                <span className="ui-up-lv">
                  <span className="ui-pips" aria-label={T.tier(tier)}>{Array.from({ length: TIERS }, (_, d) => <i key={d} className={d < tier ? 'on' : ''} />)}</span>
                  <small className="ui-num">{T.seconds(SECONDS[k][tier])}{price !== null ? ` → ${SECONDS[k][tier + 1]}` : ''}</small>
                </span>
              </div>
              <Btn size="sm" className="ui-price" disabled={price === null || cash < price} onClick={() => buy(() => game.buyUpgrade(k))}
                icon={price === null ? undefined : <KitIcon name="ic_cash" size={20} />}>
                {price === null ? T.maxed : <span className="ui-num">{formatMoney(price)}</span>}
              </Btn>
            </div>
          );
        })}
      </div>
    </div>
  );
}
