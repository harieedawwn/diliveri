import { useEffect, useState } from 'react';
import { TUNING, TUNING_SLIDERS, resetTuning, type TuningConfig } from '../config/tuning';
import { VI } from '../content/vi';
import { runtimeState } from '../game/store';

/**
 * Lazily-loaded ?debug overlay showing FPS, draw calls, triangles,
 * and live tuning sliders bound directly to src/config/tuning.ts.
 */
export default function DebugOverlay() {
  const [stats, setStats] = useState(() => ({ ...runtimeState.debugStats }));
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<TuningConfig>(() => ({ ...TUNING }));

  useEffect(() => {
    const id = window.setInterval(() => {
      setStats({ ...runtimeState.debugStats });
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const handleChange = (key: keyof TuningConfig, nextVal: number) => {
    TUNING[key] = nextVal;
    setValues((prev) => ({ ...prev, [key]: nextVal }));
  };

  const handleReset = () => {
    resetTuning();
    setValues({ ...TUNING });
  };

  return (
    <div
      className="fixed top-[68px] right-3 z-40 pointer-events-auto text-xs text-[#f6efe4] select-none"
      data-testid="debug-overlay"
    >
      <div className="rounded-xl bg-[#241f1d]/90 border border-[#f6efe4]/15 shadow-lg overflow-hidden min-w-[272px]">
        <div className="flex items-center justify-between px-3 py-2 gap-2 tabular-nums">
          <div className="flex items-center gap-2.5 font-mono text-[11px] whitespace-nowrap">
            <span>
              {VI.debug.fps}: <strong className="text-[#ffd29d]">{stats.fps}</strong>
            </span>
            <span>
              {VI.debug.drawCalls}:{' '}
              <strong className={stats.drawCalls <= 150 ? 'text-[#a5d6a7]' : 'text-[#ff8a65]'}>
                {stats.drawCalls}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="px-2 py-1 rounded bg-[#f6efe4]/12 hover:bg-[#f6efe4]/20 text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            {VI.debug.title}
          </button>
        </div>

        <div className="px-3 pb-2 text-[11px] text-[#d3c5b8] font-mono tabular-nums">
          {VI.debug.triangles}: {stats.triangles.toLocaleString('vi-VN')}
        </div>

        {open && (
          <div className="border-t border-[#f6efe4]/12 px-3 py-2.5 max-h-[45dvh] overflow-y-auto space-y-2">
            {TUNING_SLIDERS.map((slider) => (
              <label key={slider.key} className="block">
                <div className="flex items-center justify-between text-[11px] mb-0.5 tabular-nums">
                  <span className="text-[#e8dbcd]">{slider.label}</span>
                  <span className="font-mono text-[#ffd29d]">
                    {Number(values[slider.key]).toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={values[slider.key]}
                  onChange={(e) => handleChange(slider.key, parseFloat(e.target.value))}
                  className="w-full accent-[#df6b4e]"
                />
              </label>
            ))}

            <button
              type="button"
              onClick={handleReset}
              className="w-full mt-1 py-1.5 rounded-lg bg-[#df6b4e]/85 hover:bg-[#df6b4e] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer"
            >
              {VI.debug.reset}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
