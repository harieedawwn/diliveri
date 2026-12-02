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
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#241e1b]/50"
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
        className="w-full max-w-[336px] rounded-2xl bg-[#f7f1e6] border-2 border-[#d6c8b6] shadow-xl p-5 text-[#2c2a2e]"
      >
        <h2 className="text-lg font-bold text-[#2c2a2e] mb-4">{VI.hud.pauseTitle}</h2>

        <div className="flex flex-col gap-3">
          {/* Primary action — coral reserved strictly here */}
          <button
            type="button"
            onClick={() => setPaused(false)}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] font-semibold text-sm transition-transform duration-150 cursor-pointer"
          >
            {VI.buttons.resume}
          </button>

          {/* Quality tier selector (Auto / Low / Medium / High) */}
          <div className="rounded-xl bg-[#fdf9f2] border border-[#dfd2c0] p-3">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-[#2c2a2e]">{VI.hud.qualityLabel}</span>
              {qualitySetting === 'auto' && (
                <span className="text-[11px] text-[#635b55]">{TIER_LABEL[effectiveQuality]}</span>
              )}
            </div>
            <div
              role="group"
              aria-label={VI.hud.qualityLabel}
              className="grid grid-cols-4 gap-1 bg-[#ece2d2] p-1 rounded-xl"
            >
              {QUALITY_OPTIONS.map((opt) => {
                const active = qualitySetting === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQualitySetting(opt.id)}
                    className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-semibold transition-transform duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#2c2a2e] text-[#fdf9f2]'
                        : 'text-[#544d48] hover:bg-[#f7f1e6]'
                    }`}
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
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#ece2d2] hover:bg-[#e3d6c2] active:scale-[0.97] text-[#2c2a2e] font-medium text-sm flex items-center justify-center gap-2 transition-transform duration-150 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#635b55]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#2c2a2e]" aria-hidden="true" />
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
            className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl active:scale-[0.97] font-semibold text-sm flex items-center justify-between gap-2 transition-transform duration-150 cursor-pointer ${
              devMode
                ? 'bg-[#2c2a2e] hover:bg-[#3d3a40] text-[#fdf9f2]'
                : 'bg-[#fdf9f2] hover:bg-[#ece2d2] border border-[#d6c8b6] text-[#2c2a2e]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Wrench
                className={`w-4 h-4 ${devMode ? 'text-[#f09b7f]' : 'text-[#635b55]'}`}
                aria-hidden="true"
              />
              <span>{devMode ? VI.devMode.toggleOn : VI.devMode.toggleOff}</span>
            </span>
            <span className={`text-[11px] font-medium ${devMode ? 'text-[#c8beb5]' : 'text-[#7b7168]'}`}>
              F9
            </span>
          </button>

          <button
            type="button"
            onClick={endShift}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#fdf9f2] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#4b4540] font-medium text-sm transition-transform duration-150 cursor-pointer"
          >
            {VI.buttons.endShift}
          </button>

          {/* Inline 2-step Save Reset (no window.confirm) */}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              data-testid="reset-save-btn"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl text-[#8d3c26] hover:bg-[#f5e4dc] active:scale-[0.97] font-medium text-xs flex items-center justify-center gap-1.5 transition-transform duration-150 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{VI.buttons.resetSave}</span>
            </button>
          ) : (
            <div
              data-testid="reset-confirm-box"
              className="rounded-xl bg-[#faece4] border border-[#dfb5a0] p-3 space-y-2.5"
            >
              <p className="text-xs text-[#6f2e1d] leading-snug">{VI.hud.resetConfirmText}</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-[#fdf9f2] hover:bg-[#ffffff] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-xs font-semibold cursor-pointer"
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
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-[#a8442a] hover:bg-[#8f3821] active:scale-[0.97] text-[#fdf9f2] text-xs font-semibold cursor-pointer"
                >
                  {VI.buttons.confirmReset}
                </button>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
