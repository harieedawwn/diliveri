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
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#241e1b]/50"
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
        className="w-full max-w-[400px] max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#f7f1e6] border-2 border-[#d6c8b6] shadow-xl p-5 text-[#2c2a2e]"
      >
        <div className="text-xs font-medium text-[#635b55]">
          {isMulti ? VI.result.multiTitle : VI.result.title}
        </div>
        <h2 className="text-xl font-bold text-[#2c2a2e] mt-0.5">
          {isMulti
            ? `${result.items.length} ${VI.result.stopsCompleted}`
            : result.order.itemName}
        </h2>
        <p className="text-xs text-[#635b55] mt-0.5">
          {isMulti
            ? result.wasIntact
              ? VI.warnings.parcelIntact
              : VI.warnings.parcelCracked
            : `${result.order.destinationName} · ${
                result.wasIntact ? VI.warnings.parcelIntact : VI.warnings.parcelCracked
              }`}
        </p>

        {/* Compact per-parcel breakdown for multi-order runs */}
        {isMulti && (
          <div className="mt-3 space-y-1.5 rounded-xl bg-[#fdf9f2] border border-[#e3d7c6] p-2.5 text-xs">
            {result.items.map((line) => (
              <div
                key={line.order.id}
                className="flex items-center justify-between gap-2 tabular-nums"
              >
                <span className="truncate font-medium text-[#2c2a2e]">
                  {line.order.itemName}
                </span>
                <span className="text-[#635b55] shrink-0">{line.integrity}%</span>
              </div>
            ))}
          </div>
        )}

        {/* Exact bible breakdown: Độ nguyên vẹn, Tiền công, Thưởng giữ nguyên, Thưởng ghép đơn, Uy tín */}
        <div className="mt-4 space-y-2.5 text-sm border-y border-[#dfd2c0] py-3.5 tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[#635b55]">{VI.result.integrity}</span>
            <span className="font-semibold text-[#2c2a2e]">{result.integrity}%</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#635b55]">{VI.result.basePay}</span>
            <span className="font-semibold text-[#2c2a2e]">{formatMoney(result.basePay)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#635b55]">{VI.result.intactBonus}</span>
            <span className="font-semibold text-[#2c2a2e]">
              {result.intactBonus > 0 ? `+${formatMoney(result.intactBonus)}` : formatMoney(0)}
            </span>
          </div>
          {(result.timeBonus > 0 || result.items.some((i) => typeof i.order.timeLimitSec === 'number')) && (
            <div className="flex items-center justify-between">
              <span className="text-[#635b55]">{VI.result.timeBonus}</span>
              <span className="font-semibold text-[#2c2a2e]">
                {result.timeBonus > 0 ? `+${formatMoney(result.timeBonus)}` : formatMoney(0)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-[#635b55]">{VI.result.comboBonus}</span>
            <span className="font-semibold text-[#2c2a2e]">
              {result.comboBonus > 0 ? `+${formatMoney(result.comboBonus)}` : formatMoney(0)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#635b55]">{VI.result.reputationGain}</span>
            <span className="font-semibold text-[#3f6f4c]">+{result.reputationGain}</span>
          </div>
        </div>

        <div className="flex items-baseline justify-between mt-3.5 mb-5 tabular-nums">
          <span className="text-sm font-medium text-[#635b55]">{VI.result.total}</span>
          <span className="text-xl font-bold text-[#2c2a2e]">
            {formatMoney(result.totalPay)}
          </span>
        </div>

        <div className={`flex items-center gap-2 ${canUpgradeNow ? 'flex-row' : 'flex-col'}`}>
          {canUpgradeNow && (
            <button
              type="button"
              onClick={openUpgradeModal}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#ece2d2] hover:bg-[#e3d6c2] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] font-semibold text-sm transition-transform duration-150 cursor-pointer"
            >
              {VI.buttons.upgrade}
            </button>
          )}
          <button
            type="button"
            onClick={nextTrip}
            className={`${
              canUpgradeNow ? 'flex-1' : 'w-full'
            } min-h-[46px] px-4 py-2.5 rounded-xl bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] font-semibold text-sm transition-transform duration-150 cursor-pointer`}
          >
            {VI.buttons.nextTrip}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
