import { motion } from 'motion/react';
import { VI, formatMoney } from '../content/vi';
import { useGameStore } from '../game/store';

export function StartScreen() {
  const startShift = useGameStore((s) => s.startShift);
  const money = useGameStore((s) => s.money);
  const completedOrders = useGameStore((s) => s.completedOrders);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      className="fixed inset-0 z-20 flex flex-col justify-between safe-pad pointer-events-none"
      style={{
        background:
          'linear-gradient(95deg, rgba(40,31,26,0.52) 0%, rgba(40,31,26,0.22) 42%, rgba(40,31,26,0.0) 72%)',
      }}
    >
      <div />

      {/* Left-third lockup over calm negative space */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
        className="pointer-events-auto max-w-sm pl-2 sm:pl-8"
      >
        {/* Custom inline SVG Diliveri emblem + wordmark */}
        <div className="flex items-center gap-3.5 mb-3">
          <svg
            width="48"
            height="48"
            viewBox="0 0 48 48"
            fill="none"
            aria-hidden="true"
            className="shrink-0 drop-shadow-sm"
          >
            <rect x="4" y="8" width="40" height="32" rx="9" fill="#F5EDE0" />
            <path d="M4 20H44V28H4V20Z" fill="#DF6B4E" />
            <path
              d="M32 24C37 24 41.5 21 44 17V25C41 28.5 36.5 30 32 30H18V24H32Z"
              fill="#C45339"
            />
            <rect x="12" y="13" width="12" height="4" rx="2" fill="#3B3E46" />
          </svg>
          <div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#fdf9f2] leading-none">
              {VI.brand}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-[#f2e4d3] mt-1.5">
              {VI.hud.startSubtitle}
            </p>
          </div>
        </div>

        {completedOrders > 0 && (
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#f7ebd9] mb-4 tabular-nums">
            <span>
              {VI.hud.ordersDone}: {completedOrders}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatMoney(money)}</span>
          </div>
        )}

        <div className="mt-5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              startShift();
            }}
            className="min-h-[48px] px-8 py-3 rounded-xl bg-[#df6b4e] hover:bg-[#cf5c40] active:scale-[0.97] text-[#fdf9f2] font-semibold text-base tracking-wide shadow-md transition-[transform,background-color] duration-150 ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fdf9f2]"
          >
            {VI.buttons.startShift}
          </button>
        </div>
      </motion.div>

      {/* Bottom quiet single-line control hint */}
      <div className="pl-2 sm:pl-8 pb-1">
        <p className="text-xs text-[#f6ece0]/90 font-normal hidden sm:block">
          {VI.hud.controlHint}
        </p>
      </div>
    </motion.div>
  );
}
