import { motion } from 'motion/react';
import { VI, formatMoney } from '../content/vi';
import { hasAnyAffordablePurchase } from '../game/rules';
import { useGameStore } from '../game/store';

export function ResultModal() {
  const result = useGameStore((s) => s.lastResult);
  const activeZone = useGameStore((s) => s.activeZone);
  const money = useGameStore((s) => s.money);
  const reputation = useGameStore((s) => s.reputation);
  const unlockedTiers = useGameStore((s) => s.unlockedTiers);
  const purchasedUpgrades = useGameStore((s) => s.purchasedUpgrades);
  const nextTrip = useGameStore((s) => s.nextTrip);
  const openUpgradeModal = useGameStore((s) => s.openUpgradeModal);

  if (!result) return null;

  const isMulti = result.items.length > 1;
  const canUpgradeNow =
    activeZone !== 'flight_test' &&
    hasAnyAffordablePurchase({ money, reputation, unlockedTiers, purchasedUpgrades });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] } }}
      className="fixed inset-0 z-30 flex items-center justify-center p-2 dl-scrim"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={isMulti ? VI.result.multiTitle : VI.result.title}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] },
        }}
        exit={{
          opacity: 0,
          scale: 0.96,
          y: 6,
          transition: { duration: 0.17, ease: [0.23, 1, 0.32, 1] },
        }}
        className="w-full max-w-[420px] [@media(max-height:430px)]:max-w-[560px] max-h-[calc(100dvh-16px)] overflow-y-auto dl-paper bg-paper-lo rounded-plate px-4 pt-2 pb-4"
      >
        <div className="font-display font-bold text-[22px] text-center text-ink-3/70 leading-tight [@media(max-height:430px)]:hidden">{VI.brand}</div>
        <div className="dl-receipt px-5 pt-5 pb-5 mt-1 [@media(max-height:430px)]:pt-3 [@media(max-height:430px)]:pb-3 [@media(max-height:430px)]:mt-2">
          <div className="flex items-start justify-between gap-3">
            <span className="dl-stamp text-[clamp(16px,3.4vh,22px)] mt-1 shrink-0">
              {isMulti ? VI.result.multiTitle : VI.result.title}
            </span>
            <div className="text-right min-w-0">
              <h2 className="dl-head text-[clamp(22px,5vh,30px)]">
                {isMulti ? `${result.items.length} ${VI.result.stopsCompleted}` : result.order.itemName}
              </h2>
              <p className="font-display font-semibold uppercase tracking-[0.06em] text-[13px] text-ink-2 mt-1">
                {(result.wasIntact ? VI.warnings.parcelIntact : VI.warnings.parcelCracked)} · {result.integrity}%
              </p>
            </div>
          </div>
          {!isMulti && (
            <p className="text-[12px] text-ink-3 text-right mt-0.5 truncate [@media(max-height:430px)]:hidden">{result.order.destinationName}</p>
          )}

          {isMulti && (
            <div className="mt-3 space-y-1 text-[13px]">
              {result.items.map((line) => (
                <div key={line.order.id} className="dl-leader text-ink-2 tabular-nums">
                  <span className="truncate font-body">{line.order.itemName}</span>
                  <span aria-hidden="true" />
                  <span>{line.integrity}%</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 pt-3 [@media(max-height:430px)]:mt-2 [@media(max-height:430px)]:pt-2 dl-dash space-y-[clamp(4px,1.2vh,10px)] text-[clamp(13px,2.4vh,16px)] tabular-nums text-ink">
            <Row label={VI.result.basePay} value={formatMoney(result.basePay)} />
            <Row label={VI.result.intactBonus} value={bonus(result.intactBonus)} />
            {(result.timeBonus > 0 || result.items.some((i) => typeof i.order.timeLimitSec === 'number')) && (
              <Row label={VI.result.timeBonus} value={bonus(result.timeBonus)} />
            )}
            {(isMulti || result.comboBonus > 0) && <Row label={VI.result.comboBonus} value={bonus(result.comboBonus)} />}
            <Row label={VI.result.reputationGain} value={`+${result.reputationGain}`} />
          </div>
          <div className="mt-3 pt-3 [@media(max-height:430px)]:mt-2 [@media(max-height:430px)]:pt-2 dl-dash">
            <div className="dl-leader font-bold text-[clamp(16px,3.2vh,21px)] tabular-nums">
              <span className="uppercase">{VI.result.total}</span>
              <span aria-hidden="true" />
              <span>{formatMoney(result.totalPay)}</span>
            </div>
          </div>
        </div>

        <div className={`flex items-center gap-3 mt-4 [@media(max-height:430px)]:mt-2 ${canUpgradeNow ? 'flex-row' : 'flex-col'}`}>
          {canUpgradeNow && (
            <button type="button" onClick={openUpgradeModal} className="dl-btn dl-btn-ghost flex-1 min-h-[48px] px-4 text-[19px]">
              {VI.buttons.upgrade}
            </button>
          )}
          <button
            type="button"
            onClick={nextTrip}
            className={`${canUpgradeNow ? 'flex-1' : 'w-full'} dl-btn dl-btn-primary min-h-[48px] px-4 text-[21px]`}
          >
            {VI.buttons.nextTrip}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function bonus(n: number) {
  return n > 0 ? `+${formatMoney(n)}` : formatMoney(0);
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="dl-leader">
      <span className="uppercase">{label}</span>
      <span aria-hidden="true" />
      <span>{value}</span>
    </div>
  );
}
