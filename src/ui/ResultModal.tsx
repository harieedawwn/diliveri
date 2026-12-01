import { motion } from 'motion/react';
import { VI, formatMoney } from '../content/vi';
import { useGameStore } from '../game/store';

export function ResultModal() {
  const result = useGameStore((s) => s.lastResult);
  const nextTrip = useGameStore((s) => s.nextTrip);

  if (!result) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#241e1b]/46"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.result.title}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
        className="w-full max-w-[380px] rounded-2xl bg-[#f7f1e7] border border-[#2b2726]/14 shadow-xl p-5 text-[#2b2726]"
      >
        <div className="text-xs font-medium text-[#6e6158]">{VI.result.title}</div>
        <h2 className="text-xl font-bold text-[#2b2726] mt-0.5">{result.order.itemName}</h2>
        <p className="text-xs text-[#6e6158] mt-0.5">
          {result.order.destinationName} ·{' '}
          {result.wasIntact ? VI.warnings.parcelIntact : VI.warnings.parcelCracked}
        </p>

        <div className="mt-4 space-y-2.5 text-sm border-y border-[#2b2726]/10 py-3.5 tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[#5e5249]">{VI.result.integrity}</span>
            <span className="font-semibold">{result.integrity}%</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5e5249]">{VI.result.basePay}</span>
            <span className="font-semibold">{formatMoney(result.basePay)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5e5249]">{VI.result.intactBonus}</span>
            <span className="font-semibold text-[#b84f36]">
              {result.intactBonus > 0 ? `+${formatMoney(result.intactBonus)}` : formatMoney(0)}
            </span>
          </div>
        </div>

        <div className="flex items-baseline justify-between mt-3.5 mb-5 tabular-nums">
          <span className="text-sm font-medium text-[#5e5249]">{VI.result.total}</span>
          <span className="text-xl font-bold text-[#2b2726]">
            {formatMoney(result.totalPay)}
          </span>
        </div>

        <button
          type="button"
          onClick={nextTrip}
          className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#df6b4e] hover:bg-[#cf5c40] active:scale-[0.97] text-[#fdf9f2] font-semibold text-sm transition-[transform,background-color] duration-150 cursor-pointer"
        >
          {VI.buttons.nextTrip}
        </button>
      </motion.div>
    </motion.div>
  );
}
