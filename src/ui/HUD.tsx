import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize2, Minimize2, Pause, Smartphone } from 'lucide-react';
import { VI, formatMoney } from '../content/vi';
import { runtimeState, useGameStore } from '../game/store';
import {
  BUILDINGS,
  DEPOT_POINT,
  DESTINATIONS,
  ROAD_RECTS,
  WORLD_HALF_SIZE,
} from '../world/neighbourhoodData';

/**
 * Compact Canvas2D minimap projecting real neighbourhood streets, buildings, depot,
 * active target pin, and player facing arrow without React re-renders.
 */
function MinimapCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      const half = WORLD_HALF_SIZE - 4;
      const toX = (wx: number) => ((wx + half) / (half * 2)) * w;
      const toY = (wz: number) => ((wz + half) / (half * 2)) * h;
      const scale = w / (half * 2);

      // Warm cream map ground
      ctx.fillStyle = '#efe5d6';
      ctx.fillRect(0, 0, w, h);

      // Roads & alleys
      for (const r of ROAD_RECTS) {
        if (r.kind === 'road') ctx.fillStyle = '#cfc3b4';
        else if (r.kind === 'alley') ctx.fillStyle = '#ddd1c0';
        else continue;
        ctx.fillRect(
          toX(r.x - r.w * 0.5),
          toY(r.z - r.d * 0.5),
          Math.max(2, r.w * scale),
          Math.max(2, r.d * scale),
        );
      }

      // Buildings footprints
      ctx.fillStyle = '#b9aa97';
      for (const b of BUILDINGS) {
        ctx.fillRect(
          toX(b.x - b.w * 0.5),
          toY(b.z - b.d * 0.5),
          Math.max(2, b.w * scale),
          Math.max(2, b.d * scale),
        );
      }

      // Depot square marker
      const dx = toX(DEPOT_POINT.x);
      const dy = toY(DEPOT_POINT.z);
      ctx.fillStyle = '#d98a4e';
      ctx.fillRect(dx - 3.5, dy - 3.5, 7, 7);

      // Active target marker (depot if not picked up, destination if carrying)
      const active = useGameStore.getState().activeDelivery;
      if (active) {
        const tx = active.pickedUp
          ? toX(DESTINATIONS[active.order.destinationId].x)
          : dx;
        const ty = active.pickedUp
          ? toY(DESTINATIONS[active.order.destinationId].z)
          : dy;

        ctx.strokeStyle = '#df6b4e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#df6b4e';
        ctx.beginPath();
        ctx.arc(tx, ty, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Player directional arrow
      const px = toX(runtimeState.playerX);
      const py = toY(runtimeState.playerZ);
      ctx.save();
      ctx.translate(px, py);
      // yaw = atan2(vx, vz) -> forward vector is (sin(yaw), cos(yaw))
      ctx.rotate(-runtimeState.playerYaw + Math.PI);
      ctx.fillStyle = '#2b2726';
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(4, 4.5);
      ctx.lineTo(0, 2.2);
      ctx.lineTo(-4, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    draw();
    const id = window.setInterval(draw, 90);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="rounded-xl overflow-hidden border border-[#2b2726]/15 shadow-sm bg-[#efe5d6] w-[84px] h-[84px] sm:w-[112px] sm:h-[112px] shrink-0">
      <canvas
        ref={canvasRef}
        width={112}
        height={112}
        className="w-full h-full block"
        aria-label="Bản đồ khu phố"
      />
    </div>
  );
}

export function HUD() {
  const money = useGameStore((s) => s.money);
  const activeDelivery = useGameStore((s) => s.activeDelivery);
  const warningText = useGameStore((s) => s.warningText);
  const warningId = useGameStore((s) => s.warningId);
  const prompt = useGameStore((s) => s.prompt);
  const orderAppOpen = useGameStore((s) => s.orderAppOpen);

  const openOrderApp = useGameStore((s) => s.openOrderApp);
  const setPaused = useGameStore((s) => s.setPaused);
  const pickupParcel = useGameStore((s) => s.pickupParcel);
  const completeDelivery = useGameStore((s) => s.completeDelivery);

  const [distanceMeters, setDistanceMeters] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Low-frequency distance readout (5 Hz)
  useEffect(() => {
    const updateDist = () => {
      const active = useGameStore.getState().activeDelivery;
      if (!active) {
        setDistanceMeters(0);
        return;
      }
      const target = active.pickedUp
        ? DESTINATIONS[active.order.destinationId]
        : DEPOT_POINT;
      const d = Math.hypot(
        runtimeState.playerX - target.x,
        runtimeState.playerZ - target.z,
      );
      setDistanceMeters(Math.round(d));
    };

    updateDist();
    const id = window.setInterval(updateDist, 200);
    return () => window.clearInterval(id);
  }, [activeDelivery]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleContextualAction = () => {
    if (!prompt) return;
    if (prompt.type === 'orders') openOrderApp();
    else if (prompt.type === 'pickup') pickupParcel();
    else if (prompt.type === 'deliver') completeDelivery();
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none safe-pad flex flex-col justify-between">
      {/* Top row: Left (minimap + current order & money) | Right (utility buttons) */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 max-w-[66vw] sm:max-w-[420px]">
          <MinimapCanvas />

          <div className="bg-[#f6efe4]/92 border border-[#2b2726]/12 rounded-xl px-3 py-2 shadow-sm text-[#2b2726] min-w-[160px]">
            <div className="flex items-center justify-between gap-3 text-xs text-[#6a5d54]">
              <span className="font-semibold text-[#2b2726]">{VI.brand}</span>
              <span className="font-semibold text-[#b84f36] tabular-nums" data-testid="hud-money">
                {formatMoney(money)}
              </span>
            </div>

            {activeDelivery ? (
              <div className="mt-1">
                <div className="text-xs sm:text-sm font-semibold text-[#2b2726] truncate">
                  {activeDelivery.order.itemName}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#5d524a] mt-0.5">
                  <span className="truncate">
                    {activeDelivery.pickedUp
                      ? `${VI.hud.deliverTo}: ${activeDelivery.order.destinationName}`
                      : VI.hud.goToDepot}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-medium shrink-0">
                    {distanceMeters} {VI.hud.distanceUnit}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-1 text-[11px] sm:text-xs text-[#5d524a] leading-snug">
                {VI.hud.noOrder}
              </p>
            )}
          </div>
        </div>

        {/* Top-right compact utility controls (>= 44px touch targets) */}
        <div className="flex items-center gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              openOrderApp();
            }}
            aria-label={VI.buttons.orders}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#f6efe4]/95 hover:bg-[#efe4d3] active:scale-[0.97] border border-[#2b2726]/14 text-[#2b2726] text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm transition-transform duration-150 ease-out cursor-pointer whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4 text-[#df6b4e]" aria-hidden="true" />
            <span>{VI.buttons.orders}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleFullscreen();
            }}
            aria-label={isFullscreen ? VI.buttons.exitFullscreen : VI.buttons.fullscreen}
            className="w-[44px] h-[44px] rounded-xl bg-[#f6efe4]/95 hover:bg-[#efe4d3] active:scale-[0.97] border border-[#2b2726]/14 text-[#2b2726] flex items-center justify-center shadow-sm transition-transform duration-150 ease-out cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setPaused(true);
            }}
            aria-label={VI.buttons.pause}
            className="w-[44px] h-[44px] rounded-xl bg-[#f6efe4]/95 hover:bg-[#efe4d3] active:scale-[0.97] border border-[#2b2726]/14 text-[#2b2726] flex items-center justify-center shadow-sm transition-transform duration-150 ease-out cursor-pointer"
          >
            <Pause className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Center-top single-line warning from docs/bible.md (shown only when needed) */}
      <div className="flex flex-col items-center gap-2 mb-auto mt-3">
        <AnimatePresence mode="wait">
          {warningText && (
            <motion.div
              key={warningId}
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              role="status"
              className="px-4 py-1.5 rounded-lg bg-[#2f2724]/92 text-[#fce8d5] text-xs sm:text-sm font-medium shadow-md border border-[#df6b4e]/40"
            >
              {warningText}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom-center contextual action prompt (pickup / deliver / open orders) */}
      <div className="flex justify-center pb-1 sm:pb-3">
        <AnimatePresence>
          {prompt && !orderAppOpen && (
            <motion.button
              key={prompt.type}
              type="button"
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              onClick={(e) => {
                e.currentTarget.blur();
                handleContextualAction();
              }}
              className="pointer-events-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-[#df6b4e] hover:bg-[#cf5c40] active:scale-[0.97] text-[#fdf9f2] shadow-md flex items-center gap-2.5 cursor-pointer transition-transform duration-150 ease-out"
            >
              <span className="font-semibold text-sm">{prompt.label}</span>
              <span className="text-xs text-[#fde7dc] hidden sm:inline">· E</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
