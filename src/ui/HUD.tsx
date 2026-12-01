import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize2, Minimize2, Pause, RotateCcw, Smartphone } from 'lucide-react';
import { VI, formatMoney } from '../content/vi';
import { runtimeState, useGameStore } from '../game/store';
import type { ActiveParcel } from '../game/types';
import {
  FLIGHT_LANDING_PAD,
  FLIGHT_RINGS,
  FLIGHT_THERMALS,
  FLOATING_ISLANDS,
} from '../world/flightZoneData';
import {
  BUILDINGS,
  DEPOT_POINT,
  DESTINATIONS,
  ROAD_RECTS,
  WORLD_HALF_SIZE,
} from '../world/neighbourhoodData';

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
  ctx.fill();
}

/**
 * Computes a greedy nearest-neighbour multi-stop route order from the courier's current position.
 */
function orderStopsByNearest(
  parcels: ReadonlyArray<ActiveParcel>,
  startX: number,
  startZ: number,
): ActiveParcel[] {
  const remaining = parcels.filter((p) => !p.delivered);
  const ordered: ActiveParcel[] = [];
  let cx = startX;
  let cz = startZ;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = DESTINATIONS[remaining[i].order.destinationId];
      const dSq = (d.x - cx) ** 2 + (d.z - cz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    const picked = remaining.splice(bestIdx, 1)[0];
    ordered.push(picked);
    const dest = DESTINATIONS[picked.order.destinationId];
    cx = dest.x;
    cz = dest.z;
  }

  return ordered;
}

/**
 * Clean, rounded, at-a-glance Canvas2D minimap projecting real streets,
 * rounded building footprints, depot marker, multi-order route polyline,
 * numbered stop markers, and directional courier arrow.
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
      const pad = 10;
      const mapW = w - pad * 2;
      const mapH = h - pad * 2;
      const storeState = useGameStore.getState();

      if (storeState.activeZone === 'flight_test') {
        // Sky archipelago map: X in [-78..78], Z in [-150..26]
        const minX = -78;
        const span = 156;
        const minZ = -146;
        const spanZ = 172;
        const toX = (wx: number) => pad + ((wx - minX) / span) * mapW;
        const toY = (wz: number) => pad + ((wz - minZ) / spanZ) * mapH;
        const scaleX = mapW / span;
        const scaleZ = mapH / spanZ;

        ctx.fillStyle = '#e5eef3';
        ctx.fillRect(0, 0, w, h);

        // Warm thermal updraft circles
        for (const t of FLIGHT_THERMALS) {
          ctx.fillStyle = 'rgba(246, 198, 118, 0.42)';
          ctx.beginPath();
          ctx.arc(toX(t.x), toY(t.z), Math.max(6, t.radius * scaleX), 0, Math.PI * 2);
          ctx.fill();
        }

        // Floating island silhouettes
        for (const isl of FLOATING_ISLANDS) {
          ctx.fillStyle =
            isl.kind === 'spire_pad' ? '#df6b4e' : isl.kind === 'start' ? '#8ea878' : '#b7ab9a';
          ctx.beginPath();
          ctx.ellipse(
            toX(isl.x),
            toY(isl.z),
            Math.max(5, isl.radiusX * scaleX),
            Math.max(5, isl.radiusZ * scaleZ),
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }

        // Sky rings as subtle golden dots
        ctx.fillStyle = '#d49a4c';
        for (const r of FLIGHT_RINGS) {
          ctx.beginPath();
          ctx.arc(toX(r.x), toY(r.z), 3, 0, Math.PI * 2);
          ctx.fill();
        }

        const px = toX(runtimeState.playerX);
        const py = toY(runtimeState.playerZ);
        const tx = toX(FLIGHT_LANDING_PAD.x);
        const ty = toY(FLIGHT_LANDING_PAD.z);

        // Dashed route to high landing pad
        if (storeState.activeRun) {
          ctx.save();
          ctx.strokeStyle = '#df6b4e';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.restore();

          ctx.strokeStyle = '#df6b4e';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(tx, ty, 11, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Player directional chevron
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(-runtimeState.playerYaw + Math.PI);
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(7, 7);
        ctx.lineTo(0, 3.5);
        ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#fdf9f2';
        ctx.stroke();
        ctx.fillStyle = '#2c2a2e';
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#5a6b75';
        ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('B', w * 0.5, 4);
        return;
      }

      const half = WORLD_HALF_SIZE - 4;
      const toX = (wx: number) => pad + ((wx + half) / (half * 2)) * mapW;
      const toY = (wz: number) => pad + ((wz + half) / (half * 2)) * mapH;
      const scale = mapW / (half * 2);

      // Opaque warm-ivory paper background
      ctx.fillStyle = '#f2e9da';
      ctx.fillRect(0, 0, w, h);

      // Subtle plaza & road base layer
      for (const r of ROAD_RECTS) {
        if (r.kind === 'road') {
          ctx.fillStyle = '#d3c5b3';
        } else if (r.kind === 'alley' || r.kind === 'plaza') {
          ctx.fillStyle = '#e4d8c6';
        } else {
          continue;
        }
        fillRoundedRect(
          ctx,
          toX(r.x - r.w * 0.5),
          toY(r.z - r.d * 0.5),
          Math.max(4, r.w * scale),
          Math.max(4, r.d * scale),
          3,
        );
      }

      // Softly rounded warm-slate building blocks
      ctx.fillStyle = '#b9ab9a';
      for (const b of BUILDINGS) {
        fillRoundedRect(
          ctx,
          toX(b.x - b.w * 0.5),
          toY(b.z - b.d * 0.5),
          Math.max(5, b.w * scale),
          Math.max(5, b.d * scale),
          3,
        );
      }

      // Depot rounded marker
      const dx = toX(DEPOT_POINT.x);
      const dy = toY(DEPOT_POINT.z);
      ctx.fillStyle = '#fdf9f2';
      fillRoundedRect(ctx, dx - 6, dy - 6, 12, 12, 3);
      ctx.fillStyle = '#b87a4a';
      fillRoundedRect(ctx, dx - 4.5, dy - 4.5, 9, 9, 2);

      const px = toX(runtimeState.playerX);
      const py = toY(runtimeState.playerZ);

      // Multi-order route polyline + numbered stop pins
      const activeRun = useGameStore.getState().activeRun;
      if (activeRun) {
        const orderedStops = orderStopsByNearest(
          activeRun.parcels,
          runtimeState.playerX,
          runtimeState.playerZ,
        );

        if (orderedStops.length > 0) {
          ctx.save();
          ctx.strokeStyle = '#df6b4e';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(px, py);
          for (const stop of orderedStops) {
            const dest = DESTINATIONS[stop.order.destinationId];
            ctx.lineTo(toX(dest.x), toY(dest.z));
          }
          ctx.stroke();
          ctx.restore();

          orderedStops.forEach((stop, idx) => {
            const dest = DESTINATIONS[stop.order.destinationId];
            const tx = toX(dest.x);
            const ty = toY(dest.z);

            if (idx === 0) {
              ctx.strokeStyle = '#df6b4e';
              ctx.lineWidth = 2.8;
              ctx.beginPath();
              ctx.arc(tx, ty, 11, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.fillStyle = idx === 0 ? '#df6b4e' : '#2c2a2e';
            ctx.beginPath();
            ctx.arc(tx, ty, 7.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#fdf9f2';
            ctx.font = '700 10px "Be Vietnam Pro", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(idx + 1), tx, ty + 0.5);
          });
        }
      }

      // Player directional chevron with ivory halo
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-runtimeState.playerYaw + Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 7);
      ctx.lineTo(0, 3.5);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fdf9f2';
      ctx.stroke();
      ctx.fillStyle = '#2c2a2e';
      ctx.fill();
      ctx.restore();

      // Subtle North compass tick at top-center
      ctx.fillStyle = '#756b63';
      ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('B', w * 0.5, 4);
    };

    draw();
    const id = window.setInterval(draw, 90);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="rounded-2xl overflow-hidden border-2 border-[#d6c8b6] shadow-sm bg-[#f2e9da] w-[88px] h-[88px] sm:w-[116px] sm:h-[116px] shrink-0">
      <canvas
        ref={canvasRef}
        width={232}
        height={232}
        className="w-full h-full block"
        aria-label="Bản đồ khu phố"
      />
    </div>
  );
}

export function HUD() {
  const money = useGameStore((s) => s.money);
  const activeZone = useGameStore((s) => s.activeZone);
  const activeRun = useGameStore((s) => s.activeRun);
  const warningText = useGameStore((s) => s.warningText);
  const warningId = useGameStore((s) => s.warningId);
  const prompt = useGameStore((s) => s.prompt);
  const orderAppOpen = useGameStore((s) => s.orderAppOpen);
  const packingOpen = useGameStore((s) => s.packingOpen);

  const openOrderApp = useGameStore((s) => s.openOrderApp);
  const enterFlightTestZone = useGameStore((s) => s.enterFlightTestZone);
  const setPaused = useGameStore((s) => s.setPaused);
  const deliverStop = useGameStore((s) => s.deliverStop);
  const triggerCargoHandle = useGameStore((s) => s.triggerCargoHandle);

  const [nextStopInfo, setNextStopInfo] = useState<{
    itemName: string;
    destinationName: string;
    distance: number;
    remainingCount: number;
    totalCount: number;
    minIntegrity: number;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Low-frequency nearest-stop & distance readout (5 Hz)
  useEffect(() => {
    const updateNext = () => {
      const run = useGameStore.getState().activeRun;
      if (!run) {
        setNextStopInfo(null);
        return;
      }
      const ordered = orderStopsByNearest(
        run.parcels,
        runtimeState.playerX,
        runtimeState.playerZ,
      );
      if (ordered.length === 0) {
        setNextStopInfo(null);
        return;
      }
      const first = ordered[0];
      const target = DESTINATIONS[first.order.destinationId];
      const dist =
        first.order.destinationId === 'sky_pad'
          ? Math.hypot(
              runtimeState.playerX - FLIGHT_LANDING_PAD.x,
              runtimeState.playerY - FLIGHT_LANDING_PAD.y,
              runtimeState.playerZ - FLIGHT_LANDING_PAD.z,
            )
          : Math.hypot(
              runtimeState.playerX - target.x,
              runtimeState.playerZ - target.z,
            );
      let minInt = 100;
      for (const p of ordered) {
        if (p.integrity < minInt) minInt = p.integrity;
      }
      setNextStopInfo({
        itemName: first.order.itemName,
        destinationName: first.order.destinationName,
        distance: Math.round(dist),
        remainingCount: ordered.length,
        totalCount: run.parcels.length,
        minIntegrity: Math.round(minInt),
      });
    };

    updateNext();
    const id = window.setInterval(updateNext, 200);
    return () => window.clearInterval(id);
  }, [activeRun]);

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
    else if (prompt.type === 'deliver' && prompt.orderId) deliverStop(prompt.orderId);
    else if (prompt.type === 'handle') triggerCargoHandle();
  };

  const modalVisible = orderAppOpen || packingOpen;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none safe-pad flex flex-col justify-between">
      {/* Top row: Left (minimap + current run & money) | Right (utility buttons) */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 max-w-[66vw] sm:max-w-[440px]">
          <MinimapCanvas />

          <div className="bg-[#f7f1e6] border border-[#d6c8b6] rounded-2xl px-3.5 py-2.5 shadow-sm text-[#2c2a2e] min-w-[176px]">
            <div className="flex items-center justify-between gap-4 text-xs">
              <span className="font-bold tracking-tight text-[#2c2a2e]">{VI.brand}</span>
              <span className="font-semibold text-[#5a514a] tabular-nums" data-testid="hud-money">
                {formatMoney(money)}
              </span>
            </div>

            {nextStopInfo ? (
              <div className="mt-1.5 pt-1.5 border-t border-[#e3d7c6]" data-testid="hud-active-run">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[#2c2a2e] truncate">
                    {nextStopInfo.itemName}
                  </span>
                  {nextStopInfo.totalCount > 1 && (
                    <span className="text-[11px] font-semibold text-[#635b55] tabular-nums shrink-0">
                      {VI.hud.remainingStops} {nextStopInfo.remainingCount}/{nextStopInfo.totalCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#635b55] mt-0.5">
                  <span className="truncate">
                    {VI.hud.deliverTo}: {nextStopInfo.destinationName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-semibold text-[#2c2a2e] shrink-0">
                    {nextStopInfo.distance} {VI.hud.distanceUnit}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-1.5 pt-1.5 border-t border-[#e3d7c6] text-[11px] sm:text-xs text-[#635b55] leading-snug">
                {VI.hud.noOrder}
              </p>
            )}
          </div>
        </div>

        {/* Top-right opaque warm-ivory utility controls (>= 44px touch targets) */}
        <div className="flex items-center gap-2 pointer-events-auto shrink-0">
          {activeZone === 'flight_test' ? (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                enterFlightTestZone();
              }}
              aria-label={VI.flightTest.resetRun}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#f7f1e6] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm transition-transform duration-150 ease-out cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 text-[#5a514a]" aria-hidden="true" />
              <span>{VI.flightTest.resetRun}</span>
            </button>
          ) : (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                openOrderApp();
              }}
              aria-label={VI.buttons.orders}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#f7f1e6] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm transition-transform duration-150 ease-out cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4 text-[#5a514a]" aria-hidden="true" />
              <span>{VI.buttons.orders}</span>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleFullscreen();
            }}
            aria-label={isFullscreen ? VI.buttons.exitFullscreen : VI.buttons.fullscreen}
            className="w-[44px] h-[44px] rounded-xl bg-[#f7f1e6] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] flex items-center justify-center shadow-sm transition-transform duration-150 ease-out cursor-pointer"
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
            className="w-[44px] h-[44px] rounded-xl bg-[#f7f1e6] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] flex items-center justify-center shadow-sm transition-transform duration-150 ease-out cursor-pointer"
          >
            <Pause className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Center-top single-line warning from docs/bible.md */}
      <div className="flex flex-col items-center gap-2 mb-auto mt-3">
        <AnimatePresence mode="wait">
          {warningText && (
            <motion.div
              key={warningId}
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
              }}
              exit={{
                opacity: 0,
                y: -4,
                scale: 0.96,
                transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] },
              }}
              role="status"
              className="px-4 py-1.5 rounded-lg bg-[#2c2a2e] text-[#fdf9f2] text-xs sm:text-sm font-medium shadow-md border border-[#524b47]"
            >
              {warningText}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom-center contextual primary action prompt (Deliver / Vỗ thùng / Xả áp / Bảng đơn) */}
      <div className="flex justify-center pb-1 sm:pb-3">
        <AnimatePresence>
          {prompt && !modalVisible && (
            <motion.button
              key={`${prompt.type}_${prompt.label}`}
              type="button"
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
              }}
              exit={{
                opacity: 0,
                y: 6,
                scale: 0.96,
                transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] },
              }}
              onClick={(e) => {
                e.currentTarget.blur();
                handleContextualAction();
              }}
              className="pointer-events-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] shadow-md flex items-center gap-2.5 cursor-pointer transition-transform duration-150 ease-out"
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
