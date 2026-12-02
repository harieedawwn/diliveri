import { useEffect, useState } from 'react';
import { TUNING, TUNING_SLIDERS, resetTuning, type TuningConfig } from '../config/tuning';
import { VI } from '../content/vi';
import { runtimeState, useGameStore } from '../game/store';
import type { QualityTier } from '../game/types';

const TIER_LABEL: Record<QualityTier, string> = {
  low: VI.hud.qualityLow,
  medium: VI.hud.qualityMedium,
  high: VI.hud.qualityHigh,
};

/**
 * Lazily-loaded ?debug overlay showing FPS, draw calls, triangles, active quality tier,
 * and live tuning sliders bound directly to src/config/tuning.ts.
 */
export default function DebugOverlay() {
  const [stats, setStats] = useState(() => ({ ...runtimeState.debugStats }));
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<TuningConfig>(() => ({ ...TUNING }));
  const effectiveQuality = useGameStore((s) => s.effectiveQuality);
  const activeZone = useGameStore((s) => s.activeZone);
  const enterFlightTestZone = useGameStore((s) => s.enterFlightTestZone);
  const exitFlightTestZone = useGameStore((s) => s.exitFlightTestZone);
  const debugGrantProgress = useGameStore((s) => s.debugGrantProgress);
  const debugUnlockVan = useGameStore((s) => s.debugUnlockVan);
  const debugTriggerIncident = useGameStore((s) => s.debugTriggerIncident);
  const debugUnlockGravBoots = useGameStore((s) => s.debugUnlockGravBoots);
  const debugWarpRooftops = useGameStore((s) => s.debugWarpRooftops);
  const debugUnlockMech = useGameStore((s) => s.debugUnlockMech);
  const debugWarpMountains = useGameStore((s) => s.debugWarpMountains);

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
      className="fixed top-[68px] right-3 z-40 pointer-events-auto text-xs text-[#2c2a2e] select-none"
      data-testid="debug-overlay"
    >
      <div className="rounded-xl bg-[#f7f1e6] border border-[#d6c8b6] shadow-lg overflow-hidden min-w-[276px]">
        <div className="flex items-center justify-between px-3 py-2 gap-2 tabular-nums bg-[#ece2d2]">
          <div className="flex items-center gap-2.5 font-mono text-[11px] whitespace-nowrap">
            <span>
              {VI.debug.fps}: <strong className="text-[#2c2a2e]">{stats.fps}</strong>
            </span>
            <span>
              {VI.debug.drawCalls}:{' '}
              <strong className={stats.drawCalls <= 150 ? 'text-[#396b45]' : 'text-[#c24b32]'}>
                {stats.drawCalls}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="px-2.5 py-1 rounded-lg bg-[#fdf9f2] hover:bg-[#ffffff] border border-[#d6c8b6] text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {VI.debug.title}
          </button>
        </div>

        <div className="px-3 py-1.5 text-[11px] text-[#5c554f] font-mono tabular-nums flex items-center justify-between">
          <span>
            {VI.debug.triangles}: {stats.triangles.toLocaleString('vi-VN')}
          </span>
          <span>
            {VI.hud.qualityLabel}: {TIER_LABEL[effectiveQuality]}
          </span>
        </div>

        {/* Flight prototype zone switch & van/incident test buttons (reachable only via ?debug) */}
        <div className="px-3 pb-2 flex flex-col gap-1.5">
          {activeZone === 'neighbourhood' ? (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    enterFlightTestZone();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer transition-transform duration-150"
                >
                  {VI.debug.flightZoneBtn}
                </button>
                <button
                  type="button"
                  data-testid="debug-grant-progress"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    debugGrantProgress();
                  }}
                  className="py-1.5 px-2.5 rounded-lg bg-[#fdf9f2] hover:bg-[#ffffff] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-[11px] font-semibold cursor-pointer transition-transform duration-150 whitespace-nowrap"
                >
                  {VI.debug.grantProgressBtn}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="debug-unlock-van"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    debugUnlockVan();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#2c2a2e] hover:bg-[#3f3c42] active:scale-[0.97] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer transition-transform duration-150 whitespace-nowrap"
                >
                  {VI.debug.unlockVanBtn}
                </button>
                <button
                  type="button"
                  data-testid="debug-trigger-incident"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    debugTriggerIncident();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#fdf9f2] hover:bg-[#ffffff] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-[11px] font-semibold cursor-pointer transition-transform duration-150 whitespace-nowrap"
                >
                  {VI.debug.triggerIncidentBtn}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="debug-unlock-grav"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    debugUnlockGravBoots();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#2c2a2e] hover:bg-[#3f3c42] active:scale-[0.97] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer transition-transform duration-150 whitespace-nowrap"
                >
                  {VI.debug.unlockGravBtn}
                </button>
                <button
                  type="button"
                  data-testid="debug-warp-rooftops"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    debugWarpRooftops();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer transition-transform duration-150 whitespace-nowrap"
                >
                  {VI.debug.warpRooftopsBtn}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="debug-unlock-mech"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    debugUnlockMech();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#2c2a2e] hover:bg-[#3f3c42] active:scale-[0.97] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer transition-transform duration-150 whitespace-nowrap"
                >
                  {VI.debug.unlockMechBtn}
                </button>
                <button
                  type="button"
                  data-testid="debug-warp-mountains"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    debugWarpMountains();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer transition-transform duration-150 whitespace-nowrap"
                >
                  {VI.debug.warpMountainsBtn}
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  exitFlightTestZone();
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#2c2a2e] hover:bg-[#3f3c42] active:scale-[0.97] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer transition-transform duration-150"
              >
                {VI.debug.cityZoneBtn}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  enterFlightTestZone();
                }}
                className="py-1.5 px-2.5 rounded-lg bg-[#fdf9f2] hover:bg-[#ffffff] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-[11px] font-semibold cursor-pointer transition-transform duration-150"
              >
                {VI.flightTest.resetRun}
              </button>
            </div>
          )}
        </div>

        {open && (
          <div className="border-t border-[#dfd2c0] px-3 py-2.5 max-h-[44dvh] overflow-y-auto space-y-2">
            {TUNING_SLIDERS.map((slider) => (
              <label key={slider.key} className="block">
                <div className="flex items-center justify-between text-[11px] mb-0.5 tabular-nums">
                  <span className="text-[#2c2a2e] font-medium">{slider.label}</span>
                  <span className="font-mono text-[#635b55]">
                    {Number(values[slider.key]).toFixed(2)}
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
              className="w-full mt-1 py-2 rounded-lg bg-[#df6b4e] hover:bg-[#ce5a3e] text-[#fdf9f2] text-[11px] font-semibold cursor-pointer active:scale-[0.97]"
            >
              {VI.debug.reset}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
