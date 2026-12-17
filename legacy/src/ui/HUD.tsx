import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpCircle, Map, Maximize2, Minimize2, Pause, RotateCcw, Smartphone } from 'lucide-react';
import { VI, formatMoney } from '../content/vi';
import { hasAnyAffordablePurchase } from '../game/rules';
import { runtimeState, useGameStore } from '../game/store';
import type { ActiveParcel } from '../game/types';
import {
  DISTRICT_BUILDINGS,
  DISTRICT_ROAD_RECTS,
  EAST_CANAL,
  MARKET_STALLS,
} from '../world/districtData';
import {
  FLIGHT_LANDING_PAD,
  FLIGHT_RINGS,
  FLIGHT_THERMALS,
  FLOATING_ISLANDS,
} from '../world/flightZoneData';
import { MOUNTAIN_MAP_RECTS } from '../world/mountainZoneData';
import {
  BUILDINGS,
  DEPOT_POINT,
  DESTINATIONS,
  ROAD_RECTS,
} from '../world/neighbourhoodData';
import { ELEVATED_MAP_RECTS } from '../world/skateZoneData';
import { INDUSTRIAL_BUILDINGS, VAN_ZONE_ROAD_RECTS } from '../world/vanZonesData';
import { PAL } from './palette';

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
      const storeState = useGameStore.getState();
      if (
        storeState.phase !== 'playing' ||
        storeState.orderAppOpen ||
        storeState.packingOpen ||
        storeState.upgradeOpen ||
        storeState.mapOpen
      ) {
        return;
      }
      const w = canvas.width;
      const h = canvas.height;
      const pad = 10;
      const mapW = w - pad * 2;
      const mapH = h - pad * 2;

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

        ctx.fillStyle = PAL.sky;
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
            isl.kind === 'spire_pad' ? PAL.stamp : isl.kind === 'start' ? PAL.green : PAL.rule;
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
        ctx.fillStyle = PAL.kraft;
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
          ctx.strokeStyle = PAL.stamp;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.restore();

          ctx.strokeStyle = PAL.stamp;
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
        ctx.strokeStyle = PAL.paperHi;
        ctx.stroke();
        ctx.fillStyle = PAL.ink;
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = PAL.ok;
        ctx.font = '700 13px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('B', w * 0.5, 4);
        return;
      }

      // Smooth player-centered scrolling view (±62m) spanning Neighbourhood + Quận Ven Sông + Sông Chiều
      const viewHalf = 62;
      const cx = runtimeState.playerX;
      const cz = runtimeState.playerZ;
      const toX = (wx: number) => pad + ((wx - (cx - viewHalf)) / (viewHalf * 2)) * mapW;
      const toY = (wz: number) => pad + ((wz - (cz - viewHalf)) / (viewHalf * 2)) * mapH;
      const scale = mapW / (viewHalf * 2);

      // Opaque warm-ivory paper background
      ctx.fillStyle = PAL.paper;
      ctx.fillRect(0, 0, w, h);

      // Sông Chiều river strip on the east edge (x > 186) & East Canal water strip (x = 48.4..54.6)
      const riverLeft = toX(186);
      if (riverLeft < w) {
        ctx.fillStyle = PAL.water;
        ctx.fillRect(Math.max(0, riverLeft), 0, w - Math.max(0, riverLeft), h);
      }
      const canalLeft = toX(EAST_CANAL.minX);
      const canalW = (EAST_CANAL.maxX - EAST_CANAL.minX) * scale;
      if (canalLeft + canalW > 0 && canalLeft < w) {
        ctx.fillStyle = PAL.water;
        ctx.fillRect(canalLeft, toY(-12), Math.max(4, canalW), 24 * scale);
      }

      // Roads & plazas from both Neighbourhood and Quận Ven Sông
      const drawRoadList = (list: typeof ROAD_RECTS) => {
        for (const r of list) {
          if (r.kind === 'road') {
            ctx.fillStyle = PAL.paperLo;
          } else if (r.kind === 'alley' || r.kind === 'plaza') {
            ctx.fillStyle = PAL.stampTint;
          } else {
            continue;
          }
          const rx = toX(r.x - r.w * 0.5);
          const ry = toY(r.z - r.d * 0.5);
          const rw = Math.max(3, r.w * scale);
          const rd = Math.max(3, r.d * scale);
          if (rx + rw < 0 || rx > w || ry + rd < 0 || ry > h) continue;
          fillRoundedRect(ctx, rx, ry, rw, rd, 3);
        }
      };
      drawRoadList(ROAD_RECTS);
      drawRoadList(DISTRICT_ROAD_RECTS);
      drawRoadList(VAN_ZONE_ROAD_RECTS);

      // Elevated rooftop skate decks & overpass (warm sunlit sandstone accent)
      ctx.fillStyle = PAL.rule;
      for (const deck of ELEVATED_MAP_RECTS) {
        const dx0 = toX(deck.x - deck.w * 0.5);
        const dy0 = toY(deck.z - deck.d * 0.5);
        const dw = Math.max(4, deck.w * scale);
        const dd = Math.max(4, deck.d * scale);
        if (dx0 + dw < 0 || dx0 > w || dy0 + dd < 0 || dy0 > h) continue;
        fillRoundedRect(ctx, dx0, dy0, dw, dd, 3);
      }

      // Mountain mesas & high Wind Station tower pad
      for (const m of MOUNTAIN_MAP_RECTS) {
        ctx.fillStyle = m.kind === 'tower' ? PAL.stamp : m.kind === 'pad' ? PAL.ruleDk : PAL.rule;
        const mx0 = toX(m.x - m.w * 0.5);
        const my0 = toY(m.z - m.d * 0.5);
        const mw = Math.max(5, m.w * scale);
        const md = Math.max(5, m.d * scale);
        if (mx0 + mw < 0 || mx0 > w || my0 + md < 0 || my0 > h) continue;
        fillRoundedRect(ctx, mx0, my0, mw, md, m.kind === 'tower' ? 4 : 5);
      }

      // Market canopies as warm terracotta/sage dots
      ctx.fillStyle = PAL.kraft;
      for (const st of MARKET_STALLS) {
        const sx = toX(st.x - st.w * 0.5);
        const sy = toY(st.z - st.d * 0.5);
        const sw = Math.max(3, st.w * scale);
        const sd = Math.max(3, st.d * scale);
        if (sx + sw < 0 || sx > w || sy + sd < 0 || sy > h) continue;
        fillRoundedRect(ctx, sx, sy, sw, sd, 2);
      }

      // Softly rounded warm-slate building blocks from all city zones
      ctx.fillStyle = PAL.rule;
      const drawBuildings = (list: typeof BUILDINGS) => {
        for (const b of list) {
          const bx = toX(b.x - b.w * 0.5);
          const by = toY(b.z - b.d * 0.5);
          const bw = Math.max(4, b.w * scale);
          const bd = Math.max(4, b.d * scale);
          if (bx + bw < 0 || bx > w || by + bd < 0 || by > h) continue;
          fillRoundedRect(ctx, bx, by, bw, bd, 3);
        }
      };
      drawBuildings(BUILDINGS);
      drawBuildings(DISTRICT_BUILDINGS);
      drawBuildings(INDUSTRIAL_BUILDINGS);

      // Depot rounded marker
      const dx = toX(DEPOT_POINT.x);
      const dy = toY(DEPOT_POINT.z);
      if (dx > -10 && dx < w + 10 && dy > -10 && dy < h + 10) {
        ctx.fillStyle = PAL.paperHi;
        fillRoundedRect(ctx, dx - 6, dy - 6, 12, 12, 3);
        ctx.fillStyle = PAL.ruleDk;
        fillRoundedRect(ctx, dx - 4.5, dy - 4.5, 9, 9, 2);
      }

      // Owned parked bicycle, motorbike & van markers (when unlocked & not mounted)
      if (
        storeState.unlockedTiers.includes('tier_1_bike') &&
        storeState.mountedVehicle !== 'bike'
      ) {
        const bx = toX(runtimeState.vehicles.bike.x);
        const by = toY(runtimeState.vehicles.bike.z);
        if (bx > 4 && bx < w - 4 && by > 4 && by < h - 4) {
          ctx.fillStyle = PAL.waterDk;
          ctx.beginPath();
          ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (
        storeState.unlockedTiers.includes('tier_2_moto') &&
        storeState.mountedVehicle !== 'moto'
      ) {
        const mx = toX(runtimeState.vehicles.moto.x);
        const my = toY(runtimeState.vehicles.moto.z);
        if (mx > 4 && mx < w - 4 && my > 4 && my < h - 4) {
          ctx.fillStyle = PAL.stamp;
          ctx.beginPath();
          ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (
        storeState.unlockedTiers.includes('tier_3_van') &&
        storeState.mountedVehicle !== 'van'
      ) {
        const vx = toX(runtimeState.vehicles.van.x);
        const vy = toY(runtimeState.vehicles.van.z);
        if (vx > 4 && vx < w - 4 && vy > 4 && vy < h - 4) {
          ctx.fillStyle = PAL.ink;
          fillRoundedRect(ctx, vx - 6, vy - 4.5, 12, 9, 2.5);
          ctx.fillStyle = PAL.stamp;
          fillRoundedRect(ctx, vx - 4, vy - 2.5, 8, 5, 1.5);
        }
      }

      const px = toX(runtimeState.playerX);
      const py = toY(runtimeState.playerZ);

      // Multi-order route polyline + numbered stop pins (clamped to rim when off-edge)
      const activeRun = useGameStore.getState().activeRun;
      if (activeRun) {
        const orderedStops = orderStopsByNearest(
          activeRun.parcels,
          runtimeState.playerX,
          runtimeState.playerZ,
        );

        if (orderedStops.length > 0) {
          ctx.save();
          ctx.strokeStyle = PAL.stamp;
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
            const rawTx = toX(dest.x);
            const rawTy = toY(dest.z);
            const tx = Math.max(14, Math.min(w - 14, rawTx));
            const ty = Math.max(14, Math.min(h - 14, rawTy));

            if (idx === 0) {
              ctx.strokeStyle = PAL.stamp;
              ctx.lineWidth = 2.8;
              ctx.beginPath();
              ctx.arc(tx, ty, 11, 0, Math.PI * 2);
              ctx.stroke();
            }

            ctx.fillStyle = idx === 0 ? PAL.stamp : PAL.ink;
            ctx.beginPath();
            ctx.arc(tx, ty, 7.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = PAL.paperHi;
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
      ctx.strokeStyle = PAL.paperHi;
      ctx.stroke();
      ctx.fillStyle = PAL.ink;
      ctx.fill();
      ctx.restore();

      // Subtle North compass tick at top-center
      ctx.fillStyle = PAL.ink3;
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
    <button
      type="button"
      tabIndex={-1}
      onClick={(e) => {
        e.currentTarget.blur();
        useGameStore.getState().openMapModal();
      }}
      aria-label={VI.buttons.map}
      className="pointer-events-auto rounded-full overflow-hidden border-[3px] border-ink outline-[5px] outline-kraft -outline-offset-[1px] dl-press shadow-lift bg-paper w-[76px] h-[76px] lg:w-[116px] lg:h-[116px] m-[5px] shrink-0 cursor-pointer"
    >
      <canvas
        ref={canvasRef}
        width={232}
        height={232}
        className="w-full h-full block"
        aria-hidden="true"
      />
    </button>
  );
}

export function HUD() {
  const money = useGameStore((s) => s.money);
  const reputation = useGameStore((s) => s.reputation);
  const unlockedTiers = useGameStore((s) => s.unlockedTiers);
  const purchasedUpgrades = useGameStore((s) => s.purchasedUpgrades);
  const activeZone = useGameStore((s) => s.activeZone);
  const locomotionId = useGameStore((s) => s.locomotionId);
  const mountedVehicle = useGameStore((s) => s.mountedVehicle);
  const activeRun = useGameStore((s) => s.activeRun);
  const warningText = useGameStore((s) => s.warningText);
  const warningId = useGameStore((s) => s.warningId);
  const prompt = useGameStore((s) => s.prompt);
  const orderAppOpen = useGameStore((s) => s.orderAppOpen);
  const packingOpen = useGameStore((s) => s.packingOpen);
  const upgradeOpen = useGameStore((s) => s.upgradeOpen);
  const mapOpen = useGameStore((s) => s.mapOpen);

  const openOrderApp = useGameStore((s) => s.openOrderApp);
  const openUpgradeModal = useGameStore((s) => s.openUpgradeModal);
  const openMapModal = useGameStore((s) => s.openMapModal);
  const enterFlightTestZone = useGameStore((s) => s.enterFlightTestZone);
  const setPaused = useGameStore((s) => s.setPaused);
  const deliverStop = useGameStore((s) => s.deliverStop);
  const triggerCargoHandle = useGameStore((s) => s.triggerCargoHandle);
  const mountVehicle = useGameStore((s) => s.mountVehicle);
  const dismountVehicle = useGameStore((s) => s.dismountVehicle);
  const toggleGravBoots = useGameStore((s) => s.toggleGravBoots);
  const toggleVanRearDoors = useGameStore((s) => s.toggleVanRearDoors);
  const handleVanIncidentAction = useGameStore((s) => s.handleVanIncidentAction);
  const hasGravBoots = unlockedTiers.includes('tier_4_gravboots');
  const hasMech = unlockedTiers.includes('tier_5_mech');
  const hasBioWings = unlockedTiers.includes('tier_6_bio');
  const isWearingGravBoots = locomotionId === 'tier_4_gravboots';
  const isWearingMech = locomotionId === 'tier_5_mech';
  const isWearingBioWings = locomotionId === 'tier_6_bio';

  const canAffordUpgrade = hasAnyAffordablePurchase({
    money,
    reputation,
    unlockedTiers,
    purchasedUpgrades,
  });

  const [nextStopInfo, setNextStopInfo] = useState<{
    itemName: string;
    destinationName: string;
    distance: number;
    remainingCount: number;
    totalCount: number;
    minIntegrity: number;
    timeRemainingSec: number | null;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Low-frequency nearest-stop, distance & countdown readout (5 Hz)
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
      const elapsedSec = Math.max(0, (performance.now() - run.startedAt) / 1000);
      const timeRemainingSec =
        typeof first.order.timeLimitSec === 'number'
          ? Math.ceil(first.order.timeLimitSec - elapsedSec)
          : null;

      setNextStopInfo({
        itemName: first.order.itemName,
        destinationName: first.order.destinationName,
        distance: Math.round(dist),
        remainingCount: ordered.length,
        totalCount: run.parcels.length,
        minIntegrity: Math.round(minInt),
        timeRemainingSec,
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
    else if (prompt.type === 'mount' && prompt.vehicleKind) mountVehicle(prompt.vehicleKind);
    else if (prompt.type === 'dismount') dismountVehicle();
    else if (prompt.type === 'van_doors') toggleVanRearDoors();
    else if (prompt.type === 'van_incident') handleVanIncidentAction();
  };

  const modalVisible = orderAppOpen || packingOpen || upgradeOpen || mapOpen;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none safe-pad flex flex-col justify-between">
      {/* Top row: Left (minimap + current run, money & Uy tín) | Right (utility buttons) */}
      <div className="flex items-start justify-between gap-2 lg:gap-3">
        <div className="flex items-start gap-2 lg:gap-2.5 min-w-0 flex-1 max-w-[48vw] lg:max-w-[440px]">
          <MinimapCanvas />

          <div className="dl-tag px-2.5 py-1.5 lg:px-3.5 lg:py-2 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 lg:gap-3 text-[11px] lg:text-xs">
              <span className="font-display font-bold uppercase tracking-[0.04em] text-[14px] lg:text-[16px] text-ink truncate">
                {mountedVehicle === 'van'
                  ? VI.tiers.tier_3_van.name
                  : mountedVehicle === 'moto'
                    ? VI.tiers.tier_2_moto.name
                    : mountedVehicle === 'bike'
                      ? VI.tiers.tier_1_bike.name
                      : isWearingBioWings
                        ? VI.tiers.tier_6_bio.name
                        : isWearingMech
                          ? VI.tiers.tier_5_mech.name
                          : isWearingGravBoots
                            ? VI.tiers.tier_4_gravboots.name
                            : VI.brand}
              </span>
              <span className="flex items-center gap-2 font-mono font-bold text-ink-2 tabular-nums shrink-0">
                <span data-testid="hud-money">{formatMoney(money)}</span>
                <span aria-hidden="true" className="text-rule">
                  ·
                </span>
                <span data-testid="hud-reputation" className="text-ink-2">
                  {VI.hud.reputationLabel} {reputation}
                </span>
              </span>
            </div>

            {nextStopInfo ? (
              <div className="mt-1.5 pt-1.5 dl-dash" data-testid="hud-active-run">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-ink truncate">
                    {nextStopInfo.itemName}
                  </span>
                  {nextStopInfo.totalCount > 1 && (
                    <span className="text-[11px] font-semibold text-ink-2 tabular-nums shrink-0">
                      {VI.hud.remainingStops} {nextStopInfo.remainingCount}/{nextStopInfo.totalCount}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-ink-2 mt-0.5">
                  <span className="truncate">
                    {VI.hud.deliverTo}: {nextStopInfo.destinationName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums font-semibold text-ink shrink-0">
                    {nextStopInfo.distance} {VI.hud.distanceUnit}
                  </span>
                  {nextStopInfo.timeRemainingSec !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`tabular-nums font-semibold shrink-0 ${
                          nextStopInfo.timeRemainingSec > 0 ? 'text-stamp-ink' : 'text-ink-3'
                        }`}
                      >
                        {nextStopInfo.timeRemainingSec > 0
                          ? `${nextStopInfo.timeRemainingSec}s`
                          : '0s'}
                      </span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-1.5 pt-1.5 dl-dash text-[11px] sm:text-xs text-ink-2 leading-snug">
                {VI.hud.noOrder}
              </p>
            )}
          </div>
        </div>

        {/* Top-right opaque warm-ivory utility controls (>= 44px touch targets) */}
        <div className="flex items-center gap-1.5 lg:gap-2 pointer-events-auto shrink-0">
          {activeZone === 'flight_test' ? (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                enterFlightTestZone();
              }}
              aria-label={VI.flightTest.resetRun}
              className="min-h-[44px] px-3.5 dl-paper hover:bg-paper-hi dl-press text-ink font-display font-semibold uppercase tracking-[0.05em] text-[14px] lg:text-[16px] flex items-center gap-1.5 transition-transform duration-150 ease-out cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 text-ink-2" aria-hidden="true" />
              <span>{VI.flightTest.resetRun}</span>
            </button>
          ) : (
            <>
              {(hasGravBoots || hasMech || hasBioWings) && !mountedVehicle && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="toggle-gravboots"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleGravBoots();
                  }}
                  aria-label={
                    isWearingBioWings
                      ? VI.tiers.tier_6_bio.name
                      : isWearingMech
                        ? VI.buttons.equipMech
                        : isWearingGravBoots
                          ? VI.buttons.equipGravboots
                          : VI.buttons.equipFoot
                  }
                  className={`min-h-[44px] px-2.5 lg:px-3 rounded-tag dl-press border font-display font-semibold uppercase tracking-[0.04em] text-[13px] lg:text-[15px] flex items-center gap-1.5 transition-transform duration-150 ease-out cursor-pointer whitespace-nowrap ${
                    isWearingBioWings
                      ? 'bg-ok hover:bg-ok border-ok text-paper-hi'
                      : isWearingMech
                        ? 'dl-btn-primary border-stamp-dk text-paper-hi'
                        : isWearingGravBoots
                          ? 'bg-ink hover:bg-metal-2 border-ink-2 text-paper-hi'
                          : 'bg-paper hover:bg-paper-lo border-rule text-ink'
                  }`}
                >
                  <span>
                    {isWearingBioWings
                      ? VI.devMode.tierShort.tier_6_bio
                      : isWearingMech
                        ? VI.devMode.tierShort.tier_5_mech
                        : isWearingGravBoots
                          ? VI.devMode.tierShort.tier_4_gravboots
                          : VI.tiers.tier_0_foot.name}
                  </span>
                  <span className="dl-key hidden lg:inline-flex [@media(pointer:coarse)]:hidden">Q</span>
                </button>
              )}

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  openOrderApp();
                }}
                aria-label={VI.buttons.orders}
                className="min-h-[44px] px-2.5 lg:px-3.5 dl-paper hover:bg-paper-hi dl-press text-ink font-display font-semibold uppercase tracking-[0.05em] text-[14px] lg:text-[16px] flex items-center gap-1.5 transition-transform duration-150 ease-out cursor-pointer whitespace-nowrap"
              >
                <Smartphone className="w-4 h-4 text-ink-2" aria-hidden="true" />
                <span>{VI.buttons.orders}</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  openUpgradeModal();
                }}
                aria-label={VI.buttons.upgrade}
                className="relative min-h-[44px] px-2.5 lg:px-3.5 dl-paper hover:bg-paper-hi dl-press text-ink font-display font-semibold uppercase tracking-[0.05em] text-[14px] lg:text-[16px] flex items-center gap-1.5 transition-transform duration-150 ease-out cursor-pointer whitespace-nowrap"
              >
                <ArrowUpCircle className="w-4 h-4 text-ink-2" aria-hidden="true" />
                <span>{VI.buttons.upgrade}</span>
                {canAffordUpgrade && (
                  <span
                    className="w-2 h-2 rounded-full bg-stamp shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  openMapModal();
                }}
                aria-label={VI.buttons.map}
                className="w-[44px] h-[44px] dl-paper hover:bg-paper-hi dl-press text-ink flex items-center justify-center transition-transform duration-150 ease-out cursor-pointer"
              >
                <Map className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleFullscreen();
            }}
            aria-label={isFullscreen ? VI.buttons.exitFullscreen : VI.buttons.fullscreen}
            className="w-[44px] h-[44px] dl-paper hover:bg-paper-hi dl-press text-ink flex items-center justify-center transition-transform duration-150 ease-out cursor-pointer"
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
            className="w-[44px] h-[44px] dl-paper hover:bg-paper-hi dl-press text-ink flex items-center justify-center transition-transform duration-150 ease-out cursor-pointer"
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
              className="px-4 py-1.5 dl-paper border-l-4 border-stamp text-ink text-xs sm:text-sm font-medium -rotate-[0.6deg]"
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
              data-testid={`prompt-${prompt.type}`}
              className="pointer-events-auto relative overflow-hidden dl-btn dl-btn-primary min-h-[48px] px-5 py-2 flex items-center gap-2.5"
            >
              <span className="text-[19px]">{prompt.label}</span>
              <span className="dl-key hidden lg:inline-flex [@media(pointer:coarse)]:hidden">E</span>
              {typeof prompt.incidentProgress === 'number' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-1 bg-ink/25"
                >
                  <span
                    className="block h-full bg-paper-hi transition-[width] duration-150 ease-out"
                    style={{ width: `${Math.round(prompt.incidentProgress * 100)}%` }}
                  />
                </span>
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
