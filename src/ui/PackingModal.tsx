import { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Flame, Lock, Shield, Trash2, Unlock, Wind, X } from 'lucide-react';
import { sound } from '../audio/sound';
import {
  GEAR_LIST,
  evaluateGridInteractions,
  getGearDef,
  getGridColumns,
} from '../cargo/gear';
import { VI } from '../content/vi';
import { getUpgradeBonuses } from '../game/rules';
import { useGameStore } from '../game/store';
import type { GearId, OrderOffer, PackingSlotItem } from '../game/types';

type DragSource =
  | { from: 'slot'; index: number; item: PackingSlotItem }
  | { from: 'tray-order'; orderId: string }
  | { from: 'tray-gear'; gearId: GearId };

interface ActiveDrag {
  source: DragSource;
  label: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
  hoverSlot: number | null;
}

function getSlotLabel(index: number, cols: number): string {
  const row = Math.floor(index / cols) + 1;
  const col = index % cols;
  if (cols === 4) {
    return `${row}.${col + 1}`;
  }
  if (cols === 2) {
    return `${col === 0 ? VI.packing.slotLeft : VI.packing.slotRight} ${row}`;
  }
  const colLabel =
    col === 0 ? VI.packing.slotLeft : col === 1 ? VI.packing.slotMid : VI.packing.slotRight;
  return `${colLabel} ${row}`;
}

/**
 * "Xếp lên khoang" packing screen (4-6 slots on foot/bike/moto, 8-slot 4x2 van cargo bay with latch).
 * Supports smooth pointer drag-and-drop (mouse AND touch) AND instant tap-to-place/swap,
 * engineered so all slots, 4 gear items, live adjacency status, and "Xuất phát" fit
 * simultaneously with zero scrolling at 800x360 landscape phone viewports.
 */
export function PackingModal() {
  const offeredOrders = useGameStore((s) => s.offeredOrders);
  const selectedOrderIds = useGameStore((s) => s.selectedOrderIds);
  const packingSlots = useGameStore((s) => s.packingSlots);
  const purchasedUpgrades = useGameStore((s) => s.purchasedUpgrades);
  const unlockedTiers = useGameStore((s) => s.unlockedTiers);
  const vanLatchLocked = useGameStore((s) => s.vanLatchLocked);
  const toggleVanLatch = useGameStore((s) => s.toggleVanLatch);
  const setPackingSlots = useGameStore((s) => s.setPackingSlots);
  const closePackingToOrders = useGameStore((s) => s.closePackingToOrders);
  const closePacking = useGameStore((s) => s.closePacking);
  const departWithRun = useGameStore((s) => s.departWithRun);

  const hasVan = unlockedTiers.includes('tier_3_van');
  const slotCount = getUpgradeBonuses(purchasedUpgrades, unlockedTiers).totalSlots;
  const gridCols = getGridColumns(slotCount);

  const normalizedSlots = useMemo(() => {
    const out = packingSlots.slice(0, slotCount);
    while (out.length < slotCount) out.push(null);
    return out;
  }, [packingSlots, slotCount]);

  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const [selectedSource, setSelectedSource] = useState<DragSource | null>(null);
  const dragRef = useRef<ActiveDrag | null>(null);

  const ordersById = useMemo(() => {
    const map: Record<string, OrderOffer> = {};
    for (const o of offeredOrders) map[o.id] = o;
    return map;
  }, [offeredOrders]);

  const placedOrderIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of normalizedSlots) {
      if (s?.kind === 'order') set.add(s.orderId);
    }
    return set;
  }, [normalizedSlots]);

  const unpackedOrders = useMemo(
    () =>
      selectedOrderIds
        .filter((id) => !placedOrderIds.has(id))
        .map((id) => ordersById[id])
        .filter((o): o is OrderOffer => Boolean(o)),
    [selectedOrderIds, placedOrderIds, ordersById],
  );

  const gridAnalysis = useMemo(
    () => evaluateGridInteractions(normalizedSlots, ordersById),
    [normalizedSlots, ordersById],
  );

  const allOrdersPacked = unpackedOrders.length === 0 && selectedOrderIds.length > 0;

  const commitPlace = (source: DragSource, targetSlotIndex: number) => {
    const next = [...normalizedSlots];
    if (source.from === 'slot') {
      if (source.index === targetSlotIndex) return;
      const existingTarget = next[targetSlotIndex];
      next[targetSlotIndex] = next[source.index];
      next[source.index] = existingTarget;
    } else if (source.from === 'tray-order') {
      for (let i = 0; i < slotCount; i++) {
        const cur = next[i];
        if (cur && cur.kind === 'order' && cur.orderId === source.orderId) {
          next[i] = null;
        }
      }
      next[targetSlotIndex] = { kind: 'order', orderId: source.orderId };
    } else if (source.from === 'tray-gear') {
      next[targetSlotIndex] = { kind: 'gear', gearId: source.gearId };
    }
    sound.play('ui_tap');
    setPackingSlots(next);
    setSelectedSource(null);
  };

  const removeFromSlot = (index: number) => {
    if (!normalizedSlots[index]) return;
    const next = [...normalizedSlots];
    next[index] = null;
    sound.play('ui_tap');
    setPackingSlots(next);
    setSelectedSource(null);
  };

  const quickPlaceIntoFirstEmpty = (source: DragSource) => {
    const emptyIdx = normalizedSlots.findIndex((s) => s === null);
    if (emptyIdx !== -1) {
      commitPlace(source, emptyIdx);
      return;
    }
    setSelectedSource(source);
    sound.play('ui_tap');
  };

  const hitTestSlot = (clientX: number, clientY: number): number | null => {
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const attr = el.getAttribute?.('data-slot-index');
      if (attr !== null && attr !== undefined) {
        const parsed = Number(attr);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed < slotCount) {
          return parsed;
        }
      }
    }
    return null;
  };

  const beginPointerDrag = (
    e: React.PointerEvent,
    source: DragSource,
    label: string,
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const initial: ActiveDrag = {
      source,
      label,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      hoverSlot: hitTestSlot(e.clientX, e.clientY),
    };
    dragRef.current = initial;
    setDrag(initial);
  };

  const movePointerDrag = (e: React.PointerEvent) => {
    const curr = dragRef.current;
    if (!curr) return;
    const dist = Math.hypot(e.clientX - curr.startX, e.clientY - curr.startY);
    const moved = curr.moved || dist > 7;
    const hoverSlot = moved ? hitTestSlot(e.clientX, e.clientY) : curr.hoverSlot;
    const next: ActiveDrag = {
      ...curr,
      x: e.clientX,
      y: e.clientY,
      moved,
      hoverSlot,
    };
    dragRef.current = next;
    setDrag(next);
  };

  const endPointerDrag = (e: React.PointerEvent) => {
    const curr = dragRef.current;
    if (!curr) return;
    dragRef.current = null;
    setDrag(null);

    if (curr.moved) {
      const dropSlot = hitTestSlot(e.clientX, e.clientY);
      if (dropSlot !== null) {
        commitPlace(curr.source, dropSlot);
      } else if (curr.source.from === 'slot') {
        removeFromSlot(curr.source.index);
      }
      return;
    }

    if (curr.source.from === 'slot') {
      if (selectedSource) {
        commitPlace(selectedSource, curr.source.index);
      } else {
        setSelectedSource(curr.source);
        sound.play('ui_tap');
      }
    } else {
      quickPlaceIntoFirstEmpty(curr.source);
    }
  };

  const handleEmptySlotTap = (index: number) => {
    if (selectedSource) {
      commitPlace(selectedSource, index);
    }
  };

  // Prioritize the most urgent interaction note for the compact footer bar
  const primaryNote: { tone: 'warn' | 'good'; text: string } | null =
    gridAnalysis.hasHeatConflict
      ? { tone: 'warn', text: VI.packing.heatWarning }
      : gridAnalysis.hasFloatTiltWarning
        ? { tone: 'warn', text: VI.packing.tiltWarning }
        : gridAnalysis.hasHeatShieldActive
          ? { tone: 'good', text: VI.packing.heatShielded }
          : gridAnalysis.hasAnchorStrap
            ? { tone: 'good', text: VI.packing.floatAnchored }
            : gridAnalysis.hasShockFoam
              ? { tone: 'good', text: VI.packing.foamReady }
              : gridAnalysis.hasCalmingSpray
                ? { tone: 'good', text: VI.packing.sprayReady }
                : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] } }}
      className="fixed inset-0 z-30 flex items-center justify-center p-1.5 sm:p-3 bg-[#241e1b]/55"
      onClick={closePacking}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.packing.title}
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
          y: 5,
          transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] },
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[760px] max-h-[97dvh] flex flex-col rounded-2xl bg-[#f7f1e6] border-2 border-[#d6c8b6] shadow-xl overflow-hidden text-[#2c2a2e]"
      >
        {/* Compact Header (fits 800x360 cleanly) */}
        <div className="flex items-center justify-between px-3 py-1.5 sm:py-2 bg-[#ece2d2] border-b border-[#d6c8b6] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={closePackingToOrders}
              aria-label={VI.buttons.back}
              className="w-[44px] h-[44px] rounded-xl bg-[#f7f1e6] hover:bg-[#fdf9f2] active:scale-[0.97] border border-[#d6c8b6] flex items-center justify-center text-[#2c2a2e] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold leading-tight truncate">
                {VI.packing.title}
              </h2>
              <p className="text-[11px] text-[#635b55] truncate">{VI.packing.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePacking}
            aria-label={VI.buttons.close}
            className="w-[44px] h-[44px] rounded-xl bg-[#f7f1e6] hover:bg-[#fdf9f2] active:scale-[0.97] border border-[#d6c8b6] flex items-center justify-center text-[#2c2a2e] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Main 2-column Packing Body — zero vertical clipping at 800x360 */}
        <div className="px-2.5 py-2 sm:p-3 overflow-y-auto grid grid-cols-12 gap-2.5 items-start">
          {/* Left: Dynamic 4-8 Slot Carrying Grid (wider for 4x2 van cargo bay) */}
          <div className={`${gridCols === 4 ? 'col-span-7' : 'col-span-6'} flex flex-col gap-1.5`}>
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#635b55]">
              <span className="truncate">
                {hasVan ? VI.packing.vanBayTitle : VI.packing.gridTitlePrefix} ({slotCount} ô)
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {hasVan && (
                  <button
                    type="button"
                    data-testid="van-latch-toggle"
                    onClick={toggleVanLatch}
                    title={VI.packing.latchHint}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold cursor-pointer active:scale-[0.97] transition-colors ${
                      vanLatchLocked
                        ? 'bg-[#e7f0e6] border-[#adc4ae] text-[#2e5238]'
                        : 'bg-[#faece4] border-[#dfb5a0] text-[#8d3c26]'
                    }`}
                  >
                    {vanLatchLocked ? (
                      <Lock className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Unlock className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{vanLatchLocked ? VI.packing.latchLocked : VI.packing.latchOpen}</span>
                  </button>
                )}
                <span className="tabular-nums">
                  {normalizedSlots.filter(Boolean).length}/{slotCount}
                </span>
              </div>
            </div>

            <div
              className={`grid ${
                gridCols === 4
                  ? 'grid-cols-4'
                  : gridCols === 3
                    ? 'grid-cols-3'
                    : 'grid-cols-2'
              } gap-1.5`}
              data-testid="packing-grid"
            >
              {normalizedSlots.map((slot, index) => {
                const isHovered = drag?.moved && drag.hoverSlot === index;
                const isSelectedSlot =
                  selectedSource?.from === 'slot' && selectedSource.index === index;
                const isHeated = gridAnalysis.heatedSlots[index];
                const isShielded = gridAnalysis.shieldedSlots[index];
                const slotLabel = getSlotLabel(index, gridCols);

                const order = slot?.kind === 'order' ? ordersById[slot.orderId] : null;
                const gear = slot?.kind === 'gear' ? getGearDef(slot.gearId) : null;

                let borderClass = 'border-[#d6c8b6] bg-[#fdf9f2]';
                if (isHovered) {
                  borderClass = 'border-[#df6b4e] bg-[#f9ebe3]';
                } else if (isSelectedSlot) {
                  borderClass = 'border-[#2c2a2e] bg-[#fdf9f2]';
                } else if (isHeated && order) {
                  borderClass = 'border-[#c95c3c] bg-[#faece4]';
                } else if (isShielded && slot) {
                  borderClass = 'border-[#7c9984] bg-[#f3f7f2]';
                }

                if (!slot) {
                  return (
                    <button
                      key={index}
                      type="button"
                      data-slot-index={index}
                      data-testid={`pack-slot-${index}`}
                      onClick={() => handleEmptySlotTap(index)}
                      className={`${
                        gridCols === 4 ? 'h-[72px] md:h-[88px]' : 'h-[78px] md:h-[96px]'
                      } rounded-xl border-2 border-dashed p-1.5 flex flex-col items-center justify-center text-center transition-colors cursor-pointer ${
                        isHovered
                          ? 'border-[#df6b4e] bg-[#f9ebe3]'
                          : selectedSource
                            ? 'border-[#2c2a2e] bg-[#fdf9f2]'
                            : 'border-[#cbbca8] bg-[#f2e9da]'
                      }`}
                    >
                      <span className="text-[10px] font-semibold text-[#756b63]">
                        {slotLabel}
                      </span>
                      <span className="text-[10px] sm:text-[11px] text-[#8a7f74] mt-0.5">
                        {selectedSource ? VI.packing.tapToPlace : VI.packing.emptySlot}
                      </span>
                    </button>
                  );
                }

                const dragLabel = order ? order.itemName : gear ? gear.name : '';

                return (
                  <div
                    key={index}
                    data-slot-index={index}
                    data-testid={`pack-slot-${index}`}
                    style={{ touchAction: 'none' }}
                    onPointerDown={(e) => {
                      if ((e.target as HTMLElement).closest('button[data-remove="1"]')) return;
                      beginPointerDrag(e, { from: 'slot', index, item: slot }, dragLabel);
                    }}
                    onPointerMove={movePointerDrag}
                    onPointerUp={endPointerDrag}
                    onPointerCancel={endPointerDrag}
                    className={`relative ${
                      gridCols === 4 ? 'h-[72px] md:h-[88px]' : 'h-[78px] md:h-[96px]'
                    } rounded-xl border-2 px-1.5 sm:px-2 py-1.5 flex flex-col justify-between select-none cursor-grab active:cursor-grabbing ${borderClass}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-semibold text-[#756b63] leading-none">
                        {slotLabel}
                      </span>
                      <div className="flex items-center gap-1">
                        {isHeated && order && (
                          <Flame
                            className="w-3.5 h-3.5 text-[#c95c3c]"
                            aria-label={VI.packing.heatWarning}
                          />
                        )}
                        {isShielded && (
                          <Shield
                            className="w-3.5 h-3.5 text-[#4e7a5b]"
                            aria-label={VI.packing.heatShielded}
                          />
                        )}
                        {order?.tags.includes('float_leak') && !gridAnalysis.hasAnchorStrap && (
                          <Wind
                            className="w-3.5 h-3.5 text-[#3b6a7c]"
                            aria-label={VI.cargoTags.float_leak.label}
                          />
                        )}
                        <button
                          type="button"
                          data-remove="1"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFromSlot(index);
                          }}
                          aria-label={`${VI.buttons.clearSlot} ${dragLabel}`}
                          className="w-5 h-5 rounded-md bg-[#ece2d2] hover:bg-[#dfd2c0] flex items-center justify-center text-[#594e46] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {order ? (
                      <div>
                        <div className="text-[11px] sm:text-xs font-bold text-[#2c2a2e] leading-tight truncate">
                          {order.itemName}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {order.tags.map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.5 rounded bg-[#ece2d2] text-[#453e3a] text-[9px] sm:text-[10px] font-semibold leading-none"
                            >
                              {VI.cargoTags[t].label}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : gear ? (
                      <div>
                        <div className="text-[11px] sm:text-xs font-bold text-[#2c2a2e] leading-tight truncate">
                          {gear.name}
                        </div>
                        <div className="text-[9px] sm:text-[10px] text-[#635b55] leading-snug line-clamp-2 mt-0.5">
                          {gear.effect}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Unpacked Parcels + Gear Bench */}
          <div className={`${gridCols === 4 ? 'col-span-5' : 'col-span-6'} flex flex-col gap-1.5`}>
            {unpackedOrders.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold text-[#8d3c26] mb-1">
                  {VI.packing.trayTitle} ({unpackedOrders.length})
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {unpackedOrders.map((order) => {
                    const isSel =
                      selectedSource?.from === 'tray-order' &&
                      selectedSource.orderId === order.id;
                    return (
                      <button
                        key={order.id}
                        type="button"
                        style={{ touchAction: 'none' }}
                        onPointerDown={(e) =>
                          beginPointerDrag(
                            e,
                            { from: 'tray-order', orderId: order.id },
                            order.itemName,
                          )
                        }
                        onPointerMove={movePointerDrag}
                        onPointerUp={endPointerDrag}
                        onPointerCancel={endPointerDrag}
                        className={`text-left px-2 py-1.5 rounded-xl border-2 cursor-grab active:cursor-grabbing ${
                          isSel
                            ? 'bg-[#fdf9f2] border-[#2c2a2e]'
                            : 'bg-[#fdf9f2] border-[#dfd2c0] hover:border-[#b9a996]'
                        }`}
                      >
                        <div className="text-[11px] font-bold text-[#2c2a2e] truncate">
                          {order.itemName}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {order.tags.map((t) => (
                            <span
                              key={t}
                              className="px-1 py-0.5 rounded bg-[#ece2d2] text-[#453e3a] text-[9px] font-semibold leading-none"
                            >
                              {VI.cargoTags[t].label}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="text-[11px] font-semibold text-[#635b55] mb-1">
                {VI.packing.gearTitle}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {GEAR_LIST.map((gear) => {
                  const isSel =
                    selectedSource?.from === 'tray-gear' &&
                    selectedSource.gearId === gear.id;
                  return (
                    <button
                      key={gear.id}
                      type="button"
                      data-testid={`gear-item-${gear.id}`}
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) =>
                        beginPointerDrag(
                          e,
                          { from: 'tray-gear', gearId: gear.id },
                          gear.name,
                        )
                      }
                      onPointerMove={movePointerDrag}
                      onPointerUp={endPointerDrag}
                      onPointerCancel={endPointerDrag}
                      className={`text-left h-[78px] md:h-[96px] px-2 py-1.5 rounded-xl border-2 flex flex-col justify-between cursor-grab active:cursor-grabbing transition-colors ${
                        isSel
                          ? 'bg-[#fdf9f2] border-[#2c2a2e]'
                          : 'bg-[#fdf9f2] border-[#dfd2c0] hover:border-[#b9a996]'
                      }`}
                    >
                      <span className="text-[11px] sm:text-xs font-bold text-[#2c2a2e] leading-tight">
                        {gear.name}
                      </span>
                      <span className="text-[9px] sm:text-[10px] text-[#635b55] leading-snug line-clamp-2">
                        {gear.effect}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer: Live Adjacency Status + Coral Primary "Xuất phát" */}
        <div className="px-3 py-1.5 sm:py-2 bg-[#ece2d2] border-t border-[#d6c8b6] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold text-[#2c2a2e] shrink-0">
              {allOrdersPacked
                ? `${selectedOrderIds.length} ${VI.result.stopsCompleted}`
                : VI.packing.allPackedHint}
            </span>
            {primaryNote && (
              <span
                data-testid="packing-interaction-note"
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium border truncate ${
                  primaryNote.tone === 'warn'
                    ? 'bg-[#faece4] border-[#dfb5a0] text-[#8d3c26]'
                    : 'bg-[#edf3ec] border-[#bfd3c2] text-[#355a41]'
                }`}
              >
                {primaryNote.text}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={!allOrdersPacked}
            onClick={departWithRun}
            className="min-h-[44px] px-5 rounded-xl bg-[#df6b4e] hover:bg-[#ce5a3e] disabled:bg-[#d2c7b7] disabled:text-[#756c64] active:scale-[0.97] text-[#fdf9f2] text-xs sm:text-sm font-semibold transition-transform duration-150 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {VI.buttons.depart}
          </button>
        </div>
      </motion.div>

      {/* Floating drag preview under pointer (mouse & touch) */}
      {drag?.moved && (
        <div
          style={{
            transform: `translate3d(${drag.x - 56}px, ${drag.y - 24}px, 0)`,
          }}
          className="fixed top-0 left-0 z-50 pointer-events-none px-3 py-1.5 rounded-xl bg-[#2c2a2e] text-[#fdf9f2] text-xs font-semibold shadow-lg"
        >
          {drag.label}
        </div>
      )}
    </motion.div>
  );
}
