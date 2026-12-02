import { motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import { TUNING } from '../config/tuning';
import { VI, formatMoney } from '../content/vi';
import { getUpgradeBonuses } from '../game/rules';
import { useGameStore } from '../game/store';
import type { CargoTagId } from '../game/types';

function tagToneClass(tag: CargoTagId): string {
  switch (tag) {
    case 'temp_spike':
      return 'bg-[#f4dfd4] text-[#8d3c26] border-[#dfb5a0]';
    case 'restless':
      return 'bg-[#f2e2ce] text-[#7a4b21] border-[#d8be9e]';
    case 'float_leak':
      return 'bg-[#dde8ee] text-[#335464] border-[#b7ccd7]';
    case 'fragile':
      return 'bg-[#ece4d8] text-[#594b40] border-[#d5c5b2]';
    case 'keep_moving':
      return 'bg-[#e7e6dc] text-[#4c4d39] border-[#cbc9b6]';
    case 'weight_shift':
      return 'bg-[#e4dfd9] text-[#454140] border-[#c8c0b8]';
  }
}

/**
 * In-game Diliveri Order App: select 1–4 orders (with live Thưởng ghép đơn preview)
 * then open the 4-slot "Xếp lên khoang" packing screen.
 */
export function OrderAppModal() {
  const offeredOrders = useGameStore((s) => s.offeredOrders);
  const selectedOrderIds = useGameStore((s) => s.selectedOrderIds);
  const purchasedUpgrades = useGameStore((s) => s.purchasedUpgrades);
  const unlockedTiers = useGameStore((s) => s.unlockedTiers);
  const activeRun = useGameStore((s) => s.activeRun);
  const toggleSelectOrder = useGameStore((s) => s.toggleSelectOrder);
  const openPacking = useGameStore((s) => s.openPacking);
  const closeOrderApp = useGameStore((s) => s.closeOrderApp);

  const maxSlots = getUpgradeBonuses(purchasedUpgrades, unlockedTiers).totalSlots;
  const selectedCount = selectedOrderIds.length;
  const comboPreview =
    selectedCount >= 2 ? (selectedCount - 1) * TUNING.comboBonusPerExtraOrder : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] } }}
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-5 bg-[#241e1b]/50"
      onClick={closeOrderApp}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.hud.orderAppTitle}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
          transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] },
        }}
        exit={{
          opacity: 0,
          scale: 0.96,
          y: 6,
          transition: { duration: 0.17, ease: [0.23, 1, 0.32, 1] },
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] max-h-[94dvh] flex flex-col rounded-2xl bg-[#f7f1e6] border-2 border-[#d6c8b6] shadow-xl overflow-hidden"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-2.5 sm:py-3 bg-[#ece2d2] border-b border-[#d6c8b6] shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#2c2a2e] leading-tight">
              {VI.brand} · {VI.hud.orderAppTitle}
            </h2>
            <p className="text-[11px] sm:text-xs text-[#635b55] mt-0.5">
              {activeRun ? VI.hud.activeOrderLocked : VI.hud.orderAppSub}
            </p>
          </div>
          <button
            type="button"
            onClick={closeOrderApp}
            aria-label={VI.buttons.close}
            className="w-[44px] h-[44px] rounded-xl bg-[#f7f1e6] hover:bg-[#fdf9f2] active:scale-[0.97] border border-[#d6c8b6] flex items-center justify-center text-[#2c2a2e] cursor-pointer transition-transform duration-150"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Order cards (2-column grid for fast scanning on both 800x360 landscape and desktop) */}
        <div className="p-2.5 sm:p-3.5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {offeredOrders.map((order) => {
            const selected = selectedOrderIds.includes(order.id);
            const atCap = !selected && selectedCount >= maxSlots;
            const disabled = Boolean(activeRun) || atCap;

            return (
              <button
                key={order.id}
                type="button"
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => toggleSelectOrder(order.id)}
                data-special={order.isSpecial ? '1' : undefined}
                className={`text-left flex flex-col justify-between rounded-xl p-3 border-2 transition-transform duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  selected
                    ? 'bg-[#fdf9f2] border-[#2c2a2e] shadow-sm'
                    : order.isSpecial
                      ? 'bg-[#fcf4ea] border-[#d98a64] hover:border-[#c96f4a]'
                      : 'bg-[#fdf9f2] border-[#dfd2c0] hover:border-[#b9a996]'
                }`}
              >
                <div>
                  {(order.isSpecial || order.mechOnly) && (
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide mb-0.5">
                      {order.isSpecial && (
                        <span className="text-[#9a462b]">{VI.hud.specialBadge}</span>
                      )}
                      {order.mechOnly && (
                        <span className="text-[#4c5b63]">{VI.hud.mechOnlyBadge}</span>
                      )}
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#2c2a2e] leading-snug">
                      {order.itemName}
                    </h3>
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                        selected
                          ? 'bg-[#2c2a2e] border-[#2c2a2e] text-[#fdf9f2]'
                          : 'bg-[#f7f1e6] border-[#c8b9a5] text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#635b55] mt-0.5">
                    <span className="truncate">
                      {order.destinationName} · {order.destinationAddress}
                    </span>
                    <span className="tabular-nums shrink-0 font-medium">
                      {order.weightKg.toFixed(1)} {VI.hud.weightUnit}
                    </span>
                  </div>

                  {order.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {order.tags.map((tagId) => (
                        <span
                          key={tagId}
                          title={VI.cargoTags[tagId].note}
                          className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold leading-tight ${tagToneClass(tagId)}`}
                        >
                          {VI.cargoTags[tagId].label}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-[#3f3a38] leading-snug mt-2">
                    “{order.customerNote}”
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-[#e7dccb] flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums">
                  <span className="font-bold text-[#2c2a2e] text-sm">
                    {formatMoney(order.basePay)}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-medium text-[#635b55]">
                    {typeof order.timeLimitSec === 'number' && typeof order.timeBonus === 'number' && (
                      <span className="text-[#8d3c26] font-semibold">
                        {order.timeLimitSec}s · +{formatMoney(order.timeBonus)}
                      </span>
                    )}
                    <span>
                      {VI.result.intactBonus}: +{formatMoney(order.intactBonus)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Sticky action bar: selection counter + combo bonus preview + coral "Xếp lên khoang" */}
        <div className="px-4 py-2.5 bg-[#ece2d2] border-t border-[#d6c8b6] flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#2c2a2e] flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
            <span className="font-semibold">
              {VI.hud.selectedCount}: {selectedCount}/{maxSlots}
            </span>
            {comboPreview > 0 ? (
              <span className="font-semibold text-[#8d3c26]">
                {VI.result.comboBonus}: +{formatMoney(comboPreview)}
              </span>
            ) : (
              <span className="text-[#635b55]">
                {VI.hud.maxSlotsPrefix} {maxSlots} {VI.hud.maxSlotsSuffix}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={Boolean(activeRun) || selectedCount === 0}
            onClick={openPacking}
            className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#df6b4e] hover:bg-[#ce5a3e] disabled:bg-[#d2c7b7] disabled:text-[#756c64] active:scale-[0.97] text-[#fdf9f2] text-xs sm:text-sm font-semibold transition-transform duration-150 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {VI.buttons.loadCargo}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
