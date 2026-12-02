import { motion } from 'motion/react';
import { VI, formatMoney } from '../content/vi';
import { useGameStore } from '../game/store';
import type { CourierGender } from '../game/types';

export function StartScreen() {
  const startShift = useGameStore((s) => s.startShift);
  const gender = useGameStore((s) => s.gender);
  const setGender = useGameStore((s) => s.setGender);
  const money = useGameStore((s) => s.money);
  const completedOrders = useGameStore((s) => s.completedOrders);

  const options: Array<{ id: CourierGender; label: string }> = [
    { id: 'female', label: VI.hud.genderFemale },
    { id: 'male', label: VI.hud.genderMale },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.24, ease: [0.23, 1, 0.32, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
      className="fixed inset-0 z-20 flex flex-col justify-between safe-pad pointer-events-none"
      style={{
        background:
          'linear-gradient(96deg, rgba(36,28,24,0.52) 0%, rgba(36,28,24,0.18) 38%, rgba(36,28,24,0.0) 64%)',
      }}
    >
      <div />

      {/* Left-third lockup + opaque warm-ivory gender selector + coral primary CTA */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: { duration: 0.26, ease: [0.23, 1, 0.32, 1] },
        }}
        exit={{
          opacity: 0,
          scale: 0.96,
          transition: { duration: 0.19, ease: [0.23, 1, 0.32, 1] },
        }}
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
            <rect x="4" y="8" width="40" height="32" rx="10" fill="#F7F1E6" />
            <path d="M4 20H44V28H4V20Z" fill="#DF6B4E" />
            <path
              d="M32 24C37 24 41.5 21 44 17V25C41 28.5 36.5 30 32 30H18V24H32Z"
              fill="#C45339"
            />
            <rect x="12" y="13" width="12" height="4" rx="2" fill="#2C2A2E" />
          </svg>
          <div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#fdf9f2] leading-none">
              {VI.brand}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-[#f5e9d9] mt-1.5">
              {VI.hud.startSubtitle}
            </p>
          </div>
        </div>

        {completedOrders > 0 && (
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm text-[#2c2a2e] bg-[#f7f1e6] border border-[#d6c8b6] rounded-xl px-3 py-1.5 mb-4 tabular-nums font-medium shadow-sm">
            <span>
              {VI.hud.ordersDone}: {completedOrders}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatMoney(money)}</span>
          </div>
        )}

        {/* Opaque warm-ivory Nam / Nữ character selector updating live 3D model */}
        <div className="mt-4">
          <div className="text-xs font-medium text-[#fdf9f2] mb-2">
            {VI.hud.chooseCourier}
          </div>
          <div
            role="group"
            aria-label={VI.hud.chooseCourier}
            className="inline-flex items-center p-1 rounded-xl bg-[#f7f1e6] border border-[#d6c8b6] shadow-sm gap-1"
          >
            {options.map((opt) => {
              const active = gender === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setGender(opt.id);
                  }}
                  className={`min-h-[42px] min-w-[84px] px-4 py-1.5 rounded-lg text-sm font-semibold transition-transform duration-150 ease-out active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#2c2a2e] text-[#fdf9f2]'
                      : 'text-[#544d48] hover:bg-[#ece2d2]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              startShift();
            }}
            className="min-h-[48px] px-8 py-3 rounded-xl bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] font-semibold text-base tracking-wide shadow-md transition-transform duration-150 ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fdf9f2]"
          >
            {VI.buttons.startShift}
          </button>
        </div>
      </motion.div>

      {/* Bottom quiet single-line control hint (desktop fine-pointer screens only) */}
      <div className="pl-2 sm:pl-8 pb-1">
        <p className="text-xs text-[#fdf9f2] font-normal hidden lg:block [@media(pointer:coarse)]:hidden drop-shadow-sm">
          {VI.hud.controlHint}
        </p>
      </div>
    </motion.div>
  );
}
