import { motion } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import { VI } from '../content/vi';
import { useGameStore } from '../game/store';

export function PauseModal() {
  const muted = useGameStore((s) => s.muted);
  const setPaused = useGameStore((s) => s.setPaused);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const endShift = useGameStore((s) => s.endShift);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#241e1b]/48"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.hud.pauseTitle}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
        className="w-full max-w-[300px] rounded-2xl bg-[#f7f1e7] border border-[#2b2726]/14 shadow-xl p-5 text-[#2b2726]"
      >
        <h2 className="text-lg font-bold text-[#2b2726] mb-4">{VI.hud.pauseTitle}</h2>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setPaused(false)}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#df6b4e] hover:bg-[#cf5c40] active:scale-[0.97] text-[#fdf9f2] font-semibold text-sm transition-[transform,background-color] duration-150 cursor-pointer"
          >
            {VI.buttons.resume}
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#ece2d2] hover:bg-[#e3d6c2] active:scale-[0.97] text-[#2b2726] font-medium text-sm flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#6d6057]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#df6b4e]" aria-hidden="true" />
            )}
            <span>{muted ? VI.buttons.soundOff : VI.buttons.soundOn}</span>
          </button>

          <button
            type="button"
            onClick={endShift}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-transparent hover:bg-[#2b2726]/6 active:scale-[0.97] border border-[#2b2726]/16 text-[#4b423c] font-medium text-sm transition-[transform,background-color] duration-150 cursor-pointer"
          >
            {VI.buttons.endShift}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
