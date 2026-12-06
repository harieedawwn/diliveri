import { motion } from 'motion/react';
import { VI, formatMoney } from '../content/vi';
import { useGameStore } from '../game/store';

const EASE = [0.23, 1, 0.32, 1] as const;

/** Title: dark left gradient over the live 3D street, condensed wordmark, ticket-tab menu. */
export function StartScreen() {
  const startShift = useGameStore((s) => s.startShift);
  const gender = useGameStore((s) => s.gender);
  const setGender = useGameStore((s) => s.setGender);
  const money = useGameStore((s) => s.money);
  const completedOrders = useGameStore((s) => s.completedOrders);

  const genderLabel = gender === 'male' ? VI.hud.genderMale : VI.hud.genderFemale;
  const item =
    'dl-btn relative w-full text-left pl-[max(20px,6vw)] pr-6 py-1.5 text-[clamp(22px,4.4vh,34px)] leading-none';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.24, ease: EASE } }}
      exit={{ opacity: 0, transition: { duration: 0.18, ease: EASE } }}
      className="fixed inset-0 z-20 flex flex-col pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgb(28 21 17 / 0.92) 0%, rgb(28 21 17 / 0.78) 26%, rgb(28 21 17 / 0.32) 46%, rgb(28 21 17 / 0) 62%)',
      }}
    >
      <div className="flex-1 flex flex-col justify-center gap-[clamp(14px,5vh,48px)] max-w-[min(520px,58vw)] pt-[max(12px,env(safe-area-inset-top))]">
        {/* Wordmark lockup */}
        <div className="pl-[max(20px,6vw)] pr-4">
          <h1
            className="font-display font-bold uppercase leading-[0.86] text-paper-hi text-[clamp(52px,15vh,128px)] tracking-[0.01em]"
            style={{ textShadow: '0 3px 0 rgb(0 0 0 / 0.25)' }}
          >
            {VI.brand}
          </h1>
          <div className="h-[5px] bg-stamp mt-[1.6vh] w-full max-w-[420px] shadow-paper" aria-hidden="true" />
          <p className="font-display font-medium uppercase text-paper text-[clamp(14px,3.2vh,24px)] tracking-[0.32em] mt-[1.4vh]">
            {VI.hud.startSubtitle}
          </p>
        </div>

        {/* Menu: orange ticket tab marks the focused item */}
        <nav className="pointer-events-auto flex flex-col gap-1.5" aria-label={VI.brand}>
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              startShift();
            }}
            className={`${item} text-paper-hi`}
            style={{
              background: 'linear-gradient(90deg, var(--color-stamp) 0%, var(--color-stamp) 82%, rgb(207 90 52 / 0.0) 100%)',
              boxShadow: 'inset 0 -2px 0 rgb(0 0 0 / 0.18)',
            }}
          >
            {VI.buttons.startShift}
          </button>
          <button
            type="button"
            aria-label={`${VI.hud.chooseCourier}: ${genderLabel}`}
            onClick={(e) => {
              e.currentTarget.blur();
              setGender(gender === 'male' ? 'female' : 'male');
            }}
            className={`${item} text-paper hover:text-paper-hi hover:bg-[linear-gradient(90deg,rgb(207_90_52/0.35),transparent)]`}
          >
            {VI.hud.chooseCourier} · <span className="text-stamp-tint">{genderLabel}</span>
          </button>
        </nav>

        {completedOrders > 0 && (
          <p className="pl-[max(20px,6vw)] font-mono text-[13px] text-paper/80 tabular-nums">
            {VI.hud.ordersDone} {completedOrders} · {formatMoney(money)}
          </p>
        )}
      </div>

      {/* Keycap hint (desktop fine pointer only) */}
      <div className="pl-[max(20px,6vw)] pb-[max(14px,env(safe-area-inset-bottom))] hidden lg:flex [@media(pointer:coarse)]:hidden items-center gap-2 text-[13px] text-paper/75">
        <span className="dl-key">Enter</span>
        <span>{VI.buttons.startShift}</span>
      </div>
    </motion.div>
  );
}
