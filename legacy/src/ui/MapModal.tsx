import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Check, Lock, MapPin, Navigation, X } from 'lucide-react';
import { WORLD_ZONES, type WorldZoneDecl } from '../config/progression';
import { VI } from '../content/vi';
import type { DevTeleportId } from '../game/devMode';
import { runtimeState, useGameStore } from '../game/store';
import { sampleGroundHeight } from '../world/collision';
import { DISTRICT_ROAD_RECTS, EAST_CANAL } from '../world/districtData';
import { MOUNTAIN_MAP_RECTS, sampleMountainTopHeight } from '../world/mountainZoneData';
import { DEPOT_POINT, DESTINATIONS, ROAD_RECTS } from '../world/neighbourhoodData';
import { ELEVATED_MAP_RECTS, sampleElevatedTopHeight } from '../world/skateZoneData';
import { VAN_ZONE_ROAD_RECTS } from '../world/vanZonesData';
import { PAL } from './palette';

const ZONE_TO_TELEPORT: Record<WorldZoneDecl['id'], DevTeleportId | 'flight_test'> = {
  old_neighbourhood: 'depot',
  riverside_district: 'riverside',
  eastern_pass: 'pass_summit',
  industrial_ring: 'industrial',
  mountain_highway: 'tunnel_door',
  elevated_rooftops: 'rooftops',
  mountain_peaks: 'mountain_spawn',
  sky_archipelago: 'flight_test',
};

/**
 * Small schematic map screen showing unlocked vs locked world layers,
 * physical crossings (East Canal, Sông Chiều, Eastern Pass), player position,
 * active route stops, and available order destinations.
 */
export function MapModal() {
  const unlockedTiers = useGameStore((s) => s.unlockedTiers);
  const activeRun = useGameStore((s) => s.activeRun);
  const offeredOrders = useGameStore((s) => s.offeredOrders);
  const devMode = useGameStore((s) => s.devMode);
  const closeMapModal = useGameStore((s) => s.closeMapModal);
  const devTeleport = useGameStore((s) => s.devTeleport);
  const devTeleportToCoords = useGameStore((s) => s.devTeleportToCoords);
  const enterFlightTestZone = useGameStore((s) => s.enterFlightTestZone);

  const teleportToDestination = (destId: keyof typeof DESTINATIONS, label: string) => {
    const dest = DESTINATIONS[destId];
    if (!dest) return;
    const mountainY = sampleMountainTopHeight(dest.x, dest.z);
    const elevatedY = sampleElevatedTopHeight(dest.x, dest.z);
    const y = mountainY ?? elevatedY ?? sampleGroundHeight(dest.x, dest.z, 2.0, 2.0);
    devTeleportToCoords(dest.x, y + 0.15, dest.z, 0, label);
  };

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const pad = 22;

    // World bounds projected onto schematic canvas: X in [-58..304], Z in [-138..152]
    const minX = -58;
    const maxX = 304;
    const minZ = -138;
    const maxZ = 152;
    const toX = (wx: number) => pad + ((wx - minX) / (maxX - minX)) * (w - pad * 2);
    const toY = (wz: number) => pad + ((wz - minZ) / (maxZ - minZ)) * (h - pad * 2);
    const scaleX = (w - pad * 2) / (maxX - minX);
    const scaleZ = (h - pad * 2) / (maxZ - minZ);

    // Warm parchment background
    ctx.fillStyle = PAL.paper;
    ctx.fillRect(0, 0, w, h);

    // Draw zone layers (unlocked = crisp warm ivory, locked = muted sand with dashed border)
    for (const z of WORLD_ZONES) {
      const unlocked = unlockedTiers.includes(z.requiredTier);
      const x0 = toX(z.mapBounds.minX);
      const y0 = toY(z.mapBounds.minZ);
      const zw = (z.mapBounds.maxX - z.mapBounds.minX) * scaleX;
      const zh = (z.mapBounds.maxZ - z.mapBounds.minZ) * scaleZ;

      ctx.save();
      ctx.fillStyle = unlocked ? PAL.paperHi : PAL.paper;
      ctx.strokeStyle = unlocked ? PAL.land : PAL.rule;
      ctx.lineWidth = unlocked ? 2 : 1.5;
      if (!unlocked) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.roundRect(x0, y0, zw, zh, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // East Canal water strip (physical barrier at x = 48.4..54.6)
    ctx.fillStyle = PAL.water;
    ctx.fillRect(
      toX(EAST_CANAL.minX),
      toY(-44),
      Math.max(5, (EAST_CANAL.maxX - EAST_CANAL.minX) * scaleX),
      88 * scaleZ,
    );

    // Sông Chiều river strip (x = 186..198 running south under the elevated highway viaduct)
    ctx.fillStyle = PAL.water;
    ctx.fillRect(toX(186), toY(-54), 12 * scaleX, 198 * scaleZ);

    // Road network lines inside implemented zones
    const drawRoads = (rects: typeof ROAD_RECTS) => {
      ctx.fillStyle = PAL.paperLo;
      for (const r of rects) {
        if (r.kind !== 'road') continue;
        const rx = toX(r.x - r.w * 0.5);
        const ry = toY(r.z - r.d * 0.5);
        const rw = Math.max(2.5, r.w * scaleX);
        const rd = Math.max(2.5, r.d * scaleZ);
        ctx.fillRect(rx, ry, rw, rd);
      }
    };
    drawRoads(ROAD_RECTS);
    drawRoads(DISTRICT_ROAD_RECTS);
    drawRoads(VAN_ZONE_ROAD_RECTS);

    // Elevated skate decks & overpass inside Tầng mái & Cầu vượt
    ctx.fillStyle = PAL.rule;
    for (const d of ELEVATED_MAP_RECTS) {
      const rx = toX(d.x - d.w * 0.5);
      const ry = toY(d.z - d.d * 0.5);
      const rw = Math.max(3, d.w * scaleX);
      const rd = Math.max(3, d.d * scaleZ);
      ctx.fillRect(rx, ry, rw, rd);
    }

    // Mountain mesas & high Wind Station tower inside Dãy núi cao & Trạm gió
    for (const m of MOUNTAIN_MAP_RECTS) {
      ctx.fillStyle = m.kind === 'tower' ? PAL.stamp : m.kind === 'pad' ? PAL.ruleDk : PAL.rule;
      const rx = toX(m.x - m.w * 0.5);
      const ry = toY(m.z - m.d * 0.5);
      const rw = Math.max(4, m.w * scaleX);
      const rd = Math.max(4, m.d * scaleZ);
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rd, 3);
      ctx.fill();
    }

    // Zone name tags drawn ABOVE roads & rivers with subtle parchment backing for crisp legibility
    ctx.font = '700 15px "Barlow Condensed", "Be Vietnam Pro", sans-serif';
    ctx.textBaseline = 'middle';
    for (const z of WORLD_ZONES) {
      const unlocked = unlockedTiers.includes(z.requiredTier);
      const label = VI.zones[z.id].name.toUpperCase();
      const x0 = toX(z.mapBounds.minX);
      const y0 = toY(z.mapBounds.minZ);
      const zw = (z.mapBounds.maxX - z.mapBounds.minX) * scaleX;
      const zh = (z.mapBounds.maxZ - z.mapBounds.minZ) * scaleZ;
      const tw = ctx.measureText(label).width;
      const pillW = tw + 12;
      const pillH = 20;

      // Keep zone labels clear of top-edge destination dots (mountain peaks, rooftops, eastern pass)
      const lx = z.id === 'eastern_pass' ? x0 + zw * 0.5 - pillW * 0.5 - 12 : x0 + 6;
      const ly =
        z.id === 'eastern_pass' || z.id === 'mountain_peaks' || z.id === 'elevated_rooftops'
          ? y0 + zh - pillH - 3
          : y0 + 6;

      ctx.save();
      ctx.fillStyle = unlocked ? 'rgba(253, 249, 242, 0.94)' : 'rgba(235, 225, 210, 0.94)';
      ctx.beginPath();
      ctx.roundRect(lx, ly, pillW, pillH, 2);
      ctx.fill();
      ctx.fillStyle = unlocked ? PAL.ink : PAL.ink3;
      ctx.textAlign = 'left';
      ctx.fillText(label, lx + 6, ly + pillH * 0.5 + 0.5);
      ctx.restore();
    }

    // Depot marker
    const dx = toX(DEPOT_POINT.x);
    const dy = toY(DEPOT_POINT.z);
    ctx.fillStyle = PAL.ruleDk;
    ctx.fillRect(dx - 5, dy - 5, 10, 10);

    // Available order destination dots (offeredOrders)
    const activeIds = new Set(
      activeRun ? activeRun.parcels.filter((p) => !p.delivered).map((p) => p.order.destinationId) : [],
    );

    for (const o of offeredOrders) {
      if (activeIds.has(o.destinationId)) continue;
      const dest = DESTINATIONS[o.destinationId];
      if (!dest) continue;
      const ox = toX(dest.x);
      const oy = toY(dest.z);
      ctx.fillStyle = o.isSpecial ? PAL.stamp : PAL.waterDk;
      ctx.beginPath();
      ctx.arc(ox, oy, o.isSpecial ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (o.isSpecial) {
        ctx.strokeStyle = PAL.paperHi;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Active run route + numbered pins
    const px = toX(runtimeState.playerX);
    const py = toY(runtimeState.playerZ);

    if (activeRun) {
      const remaining = activeRun.parcels.filter((p) => !p.delivered);
      if (remaining.length > 0) {
        ctx.save();
        ctx.strokeStyle = PAL.stamp;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (const p of remaining) {
          const dest = DESTINATIONS[p.order.destinationId];
          if (dest) ctx.lineTo(toX(dest.x), toY(dest.z));
        }
        ctx.stroke();
        ctx.restore();

        remaining.forEach((p, idx) => {
          const dest = DESTINATIONS[p.order.destinationId];
          if (!dest) return;
          const tx = toX(dest.x);
          const ty = toY(dest.z);
          ctx.fillStyle = PAL.stamp;
          ctx.beginPath();
          ctx.arc(tx, ty, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = PAL.paperHi;
          ctx.font = '700 11px "Be Vietnam Pro", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(idx + 1), tx, ty + 0.5);
        });
      }
    }

    // Player chevron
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
  }, [unlockedTiers, activeRun, offeredOrders]);

  const activeStops = activeRun ? activeRun.parcels.filter((p) => !p.delivered) : [];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] } }}
      className="fixed inset-0 z-30 flex items-center justify-center p-1.5 sm:p-4 dl-scrim"
      onClick={closeMapModal}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.mapScreen.title}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
        }}
        exit={{
          opacity: 0,
          scale: 0.96,
          y: 6,
          transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] },
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[900px] max-h-[calc(100dvh-8px)] flex flex-col dl-kraft overflow-hidden text-ink"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3 pt-2 pb-0.5 shrink-0">
          <div>
            <h2 className="dl-head text-[clamp(20px,4.4vh,28px)]">{VI.mapScreen.title}</h2>
            <p className="text-[11px] text-ink-2 mt-0.5">
              {devMode ? VI.devMode.mapTeleportHint : VI.mapScreen.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={closeMapModal}
            aria-label={VI.buttons.close}
            className="dl-btn dl-btn-ghost w-[44px] h-[44px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body: Schematic Canvas + Zone / Destination Legend */}
        <div className="px-2.5 pb-3 pt-1.5 sm:px-4 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-7">
            <div className="dl-paper p-2 -rotate-[0.4deg] bg-[linear-gradient(90deg,transparent_49.6%,rgb(38_33_29/0.10)_50%,transparent_50.4%),linear-gradient(transparent_49.4%,rgb(38_33_29/0.10)_50%,transparent_50.6%)]"><div className="border-[1.5px] border-ink/70 overflow-hidden">
              <canvas
                ref={canvasRef}
                width={640}
                height={380}
                className="w-full h-auto block"
                data-testid="world-map-canvas"
                aria-label={VI.mapScreen.title}
              />
            </div>
            </div>
          </div>

          <div className="md:col-span-5 space-y-3 dl-paper dl-paper-hi relative dl-clip p-3 pt-5">
            {/* Zones status list */}
            <div>
              <h3 className="dl-head text-[18px] pb-1 mb-2 dl-rule">
                {VI.mapScreen.zonesHeading}
              </h3>
              <div className="space-y-1.5">
                {WORLD_ZONES.map((z) => {
                  const unlocked = unlockedTiers.includes(z.requiredTier);
                  const copy = VI.zones[z.id];
                  return (
                    <button
                      key={z.id}
                      type="button"
                      disabled={!devMode}
                      data-testid={`map-zone-${z.id}`}
                      onClick={() => {
                        if (!devMode) return;
                        const target = ZONE_TO_TELEPORT[z.id];
                        if (target === 'flight_test') {
                          closeMapModal();
                          enterFlightTestZone();
                        } else {
                          devTeleport(target);
                        }
                      }}
                      className={`w-full text-left border-b border-dashed px-1 py-1.5 flex items-start justify-between gap-2 transition-transform duration-150 ${
                        unlocked
                          ? 'border-rule-dk'
                          : 'border-rule-dk text-ink-3'
                      } ${devMode ? 'hover:bg-paper-hi hover:border-stamp dl-press cursor-pointer' : 'cursor-default'}`}
                    >
                      <div className="min-w-0">
                        <div className="font-display font-bold uppercase text-[15px] tracking-[0.03em] leading-tight flex items-center gap-1.5">
                          <span>{copy.name}</span>
                          {devMode && (
                            <Navigation className="w-3 h-3 text-stamp shrink-0" aria-hidden="true" />
                          )}
                        </div>
                        <div className="text-[11px] text-ink-2 leading-snug mt-0.5">
                          {copy.note}
                        </div>
                      </div>
                      <span
                        style={{ transform: "rotate(-1.5deg)" }}
                        className={`dl-stamp inline-flex items-center gap-1 text-[12px] shrink-0 ${
                          unlocked ? 'dl-stamp-ok' : 'dl-stamp-ink'
                        }`}
                      >
                        {unlocked ? (
                          <>
                            <Check className="w-3 h-3" aria-hidden="true" />
                            {VI.mapScreen.unlockedLabel}
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            {VI.mapScreen.lockedPrefix} {VI.tiers[z.requiredTier].name}
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active or offered destinations */}
            <div>
              <h3 className="dl-head text-[18px] pb-1 mb-2 dl-rule">
                {activeStops.length > 0
                  ? VI.mapScreen.activeStopsHeading
                  : VI.mapScreen.availableStopsHeading}
              </h3>
              <div className="space-y-1">
                {activeStops.length > 0
                  ? activeStops.map((p, idx) => (
                      <button
                        key={p.order.id}
                        type="button"
                        disabled={!devMode}
                        onClick={() => {
                          if (devMode) {
                            teleportToDestination(p.order.destinationId, p.order.destinationName);
                          }
                        }}
                        className={`w-full text-left border-b border-dashed border-rule-dk px-1 py-1.5 flex items-center gap-2 text-xs ${
                          devMode
                            ? 'hover:bg-stamp-tint hover:border-stamp dl-press cursor-pointer'
                            : 'cursor-default'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-stamp text-paper-hi text-[10px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold truncate">{p.order.destinationName}</div>
                          <div className="text-[10px] text-ink-2 truncate">
                            {p.order.itemName}
                          </div>
                        </div>
                        {devMode && (
                          <Navigation className="w-3.5 h-3.5 text-stamp shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    ))
                  : offeredOrders.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        disabled={!devMode}
                        onClick={() => {
                          if (devMode) {
                            teleportToDestination(o.destinationId, o.destinationName);
                          }
                        }}
                        className={`w-full text-left border-b border-dashed border-rule-dk px-1 py-1.5 flex items-center gap-2 text-xs ${
                          devMode
                            ? 'hover:bg-stamp-tint hover:border-stamp dl-press cursor-pointer'
                            : 'cursor-default'
                        }`}
                      >
                        <MapPin
                          className={`w-3.5 h-3.5 shrink-0 ${
                            o.isSpecial ? 'text-stamp' : 'text-metal-hi'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold truncate">{o.destinationName}</div>
                          <div className="text-[10px] text-ink-2 truncate">{o.itemName}</div>
                        </div>
                        {devMode && (
                          <Navigation className="w-3.5 h-3.5 text-stamp shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    ))}
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
