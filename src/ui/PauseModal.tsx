import { useState } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, Volume2, VolumeX, Wrench } from 'lucide-react';
import { VI } from '../content/vi';
import { useGameStore } from '../game/store';
import type { QualitySetting, QualityTier } from '../game/types';

const QUALITY_OPTIONS: Array<{ id: QualitySetting; label: string }> = [
  { id: 'auto', label: VI.hud.qualityAuto },
  { id: 'low', label: VI.hud.qualityLow },
  { id: 'medium', label: VI.hud.qualityMedium },
  { id: 'high', label: VI.hud.qualityHigh },
];

const TIER_LABEL: Record<QualityTier, string> = {
  low: VI.hud.qualityLow,
  medium: VI.hud.qualityMedium,
  high: VI.hud.qualityHigh,
};

export function PauseModal() {
  const [confirmReset, setConfirmReset] = useState(false);
  const muted = useGameStore((s) => s.muted);
  const qualitySetting = useGameStore((s) => s.qualitySetting);
  const effectiveQuality = useGameStore((s) => s.effectiveQuality);
  const devMode = useGameStore((s) => s.devMode);
  const setPaused = useGameStore((s) => s.setPaused);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const setQualitySetting = useGameStore((s) => s.setQualitySetting);
  const toggleDevMode = useGameStore((s) => s.toggleDevMode);
  const endShift = useGameStore((s) => s.endShift);
  const resetProgress = useGameStore((s) => s.resetProgress);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] } }}
      className="fixed inset-0 z-30 flex items-center justify-center p-3 dl-scrim"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.hud.pauseTitle}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{
          opacity: 1,
          scale: 1,
          transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] },
        }}
        exit={{
          opacity: 0,
          scale: 0.96,
          transition: { duration: 0.16, ease: [0.23, 1, 0.32, 1] },
        }}
        className="relative dl-clip w-full max-w-[340px] [@media(max-height:430px)]:max-w-[520px] max-h-[calc(100dvh-24px)] rounded-plate bg-metal p-2.5 pt-4 shadow-lift"
      >
        <div className="dl-paper overflow-y-auto max-h-[calc(100dvh-60px)] px-5 pt-6 pb-4 [@media(max-height:430px)]:pt-3 [@media(max-height:430px)]:pb-2">
        <h2 className="dl-head text-[30px] text-center pb-2 mb-3 dl-rule [@media(max-height:430px)]:text-[22px] [@media(max-height:430px)]:pb-1 [@media(max-height:430px)]:mb-2">{VI.hud.pauseTitle}</h2>

        <div className="flex flex-col gap-3 [@media(max-height:430px)]:gap-1.5">
          {/* Primary action — coral reserved strictly here */}
          <button
            type="button"
            onClick={() => setPaused(false)}
            className="dl-btn dl-btn-primary w-full min-h-[48px] px-4 text-[22px] [@media(max-height:430px)]:min-h-[44px] [@media(max-height:430px)]:text-[19px]"
          >
            {VI.buttons.resume}
          </button>

          {/* Quality tier selector (Auto / Low / Medium / High) */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="dl-label text-ink">{VI.hud.qualityLabel}</span>
              {qualitySetting === 'auto' && (
                <span className="text-[11px] text-ink-2">{TIER_LABEL[effectiveQuality]}</span>
              )}
            </div>
            <div
              role="group"
              aria-label={VI.hud.qualityLabel}
              className="dl-seg grid-cols-4"
            >
              {QUALITY_OPTIONS.map((opt) => {
                const active = qualitySetting === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQualitySetting(opt.id)}
                    className={`dl-btn min-h-[44px] px-1 text-[15px] whitespace-nowrap ${active ? '' : 'text-ink-3 hover:text-ink'}`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            className="dl-btn w-full px-4 text-[17px] text-ink flex items-center justify-center gap-2 border-y border-dashed border-rule-dk hover:bg-paper-lo"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-ink-2" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-ink" aria-hidden="true" />
            )}
            <span>{muted ? VI.buttons.soundOff : VI.buttons.soundOn}</span>
          </button>

          {/* Dev Mode (Sandbox / Unlock All) toggle */}
          <button
            type="button"
            data-testid="toggle-dev-mode"
            onClick={() => {
              const turningOn = !devMode;
              toggleDevMode();
              if (turningOn) setPaused(false);
            }}
            className={`dl-btn w-full px-1 text-[17px] flex items-center justify-between gap-2 ${devMode ? 'text-stamp-ink' : 'text-ink'}`}
          >
            <span className="flex items-center gap-2">
              <Wrench
                className={`w-4 h-4 ${devMode ? 'text-stamp' : 'text-ink-2'}`}
                aria-hidden="true"
              />
              <span>{devMode ? VI.devMode.toggleOn : VI.devMode.toggleOff}</span>
            </span>
            <span className="flex items-center gap-2"><span className="dl-key">F9</span><span aria-hidden="true" className={`relative inline-block w-[46px] h-[24px] rounded-full border-2 border-ink ${devMode ? 'bg-stamp' : 'bg-paper-lo'}`}><span className={`absolute top-[2px] w-[16px] h-[16px] rounded-full bg-ink transition-[left] duration-150 ${devMode ? 'left-[24px]' : 'left-[2px]'}`} /></span></span>
          </button>

          <button
            type="button"
            onClick={endShift}
            className="dl-btn dl-btn-ghost w-full min-h-[48px] px-4 text-[22px] [@media(max-height:430px)]:min-h-[44px] [@media(max-height:430px)]:text-[19px]"
          >
            {VI.buttons.endShift}
          </button>

          {/* Inline 2-step Save Reset (no window.confirm) */}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              data-testid="reset-save-btn"
              className="dl-btn w-full px-3 text-stamp text-[14px] hover:text-stamp-ink flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{VI.buttons.resetSave}</span>
            </button>
          ) : (
            <div
              data-testid="reset-confirm-box"
              className="dl-ticket dl-ticket-note p-3 pt-5 space-y-2.5"
            >
              <p className="text-xs text-stamp-ink leading-snug">{VI.hud.resetConfirmText}</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="dl-btn dl-btn-ghost px-3 text-[15px]"
                >
                  {VI.buttons.cancel}
                </button>
                <button
                  type="button"
                  data-testid="confirm-reset-btn"
                  onClick={() => {
                    setConfirmReset(false);
                    resetProgress();
                  }}
                  className="dl-btn dl-btn-primary px-3 text-[15px]"
                >
                  {VI.buttons.confirmReset}
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="mt-3 flex justify-end [@media(max-height:430px)]:hidden">
          <span className="dl-stamp dl-stamp-ink text-[13px]">{VI.brand}</span>
        </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
