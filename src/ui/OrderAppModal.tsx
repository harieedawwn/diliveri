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
    case 'restless':
    case 'fragile':
      return '';
    case 'float_leak':
    case 'keep_moving':
      return 'dl-stamp-ok';
    case 'weight_shift':
      return 'dl-stamp-ink';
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
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-5 dl-scrim"
      onClick={closeOrderApp}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.hud.orderAppTitle}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease: [0.23, 1, 0.32, 1] } }}
        exit={{ opacity: 0, scale: 0.96, y: 6, transition: { duration: 0.17, ease: [0.23, 1, 0.32, 1] } }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[780px] max-h-[calc(100dvh-12px)] flex flex-col dl-metal border-[6px] border-kraft-dk"
      >
        {/* Header plate */}
        <div className="relative flex items-center justify-center px-14 pt-2.5 pb-1 shrink-0">
          <div className="text-center min-w-0">
            <h2 className="dl-head text-paper text-[clamp(20px,4.4vh,30px)]">
              {VI.brand} · {VI.hud.orderAppTitle}
            </h2>
            <p className="text-[12px] text-paper/70 mt-0.5 truncate">
              {activeRun ? VI.hud.activeOrderLocked : VI.hud.orderAppSub}
            </p>
          </div>
          <button
            type="button"
            onClick={closeOrderApp}
            aria-label={VI.buttons.close}
            className="dl-btn dl-metal-key absolute right-2 top-2 w-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Pinned tickets */}
        <div className="px-3 pt-3 pb-2 sm:px-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4">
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
                className={`dl-ticket ${order.isSpecial ? 'dl-ticket-note' : ''} text-left flex flex-col justify-between px-3.5 pt-5 pb-2.5 dl-press cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                  selected ? 'shadow-[inset_0_0_0_3px_var(--color-stamp)] -rotate-[0.6deg]' : 'hover:-translate-y-0.5'
                }`}
              >
                <div>
                  {(order.isSpecial || order.mechOnly) && (
                    <div className="flex items-center gap-2 -mx-1.5 mb-1.5 px-1.5 py-0.5 bg-stamp text-paper-hi font-display font-bold uppercase tracking-[0.08em] text-[13px] justify-center">
                      {order.isSpecial && <span>{VI.hud.specialBadge}</span>}
                      {order.mechOnly && <span className={order.isSpecial ? 'opacity-80' : ''}>{VI.hud.mechOnlyBadge}</span>}
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="dl-head text-[clamp(19px,3.6vh,24px)] leading-tight">{order.itemName}</h3>
                    <span
                      className={`w-6 h-6 rounded-xs border-2 flex items-center justify-center shrink-0 ${
                        selected ? 'bg-stamp border-stamp text-paper-hi' : 'border-ink-3 text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="w-4 h-4" strokeWidth={3} />
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-ink-2 mt-0.5">
                    <span className="truncate">
                      {order.destinationName} · {order.destinationAddress}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {order.weightKg.toFixed(1)} {VI.hud.weightUnit}
                    </span>
                  </div>

                  {order.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2 pl-0.5">
                      {order.tags.map((tagId, i) => (
                        <span
                          key={tagId}
                          title={VI.cargoTags[tagId].note}
                          className={`dl-stamp text-[14px] ${tagToneClass(tagId)}`}
                          style={{ transform: `rotate(${i % 2 ? 3 : -4}deg)` }}
                        >
                          {VI.cargoTags[tagId].label}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-[12px] text-ink-2 leading-snug mt-2 italic">“{order.customerNote}”</p>
                </div>

                <div className="mt-2 pt-1.5 dl-dash flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-ink-2">
                    {typeof order.timeLimitSec === 'number' && typeof order.timeBonus === 'number' && (
                      <span className="text-stamp-ink font-semibold">
                        {order.timeLimitSec}s · +{formatMoney(order.timeBonus)}
                      </span>
                    )}
                    <span>
                      {VI.result.intactBonus}: +{formatMoney(order.intactBonus)}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-ink text-[clamp(16px,3.2vh,20px)] underline decoration-2 underline-offset-4">
                    {formatMoney(order.basePay)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer: tape label counter + stamped "Xếp lên khoang" */}
        <div className="px-3 sm:px-5 pt-1 pb-3 flex items-center justify-between gap-3 shrink-0">
          <div className="dl-paper -rotate-1 px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 tabular-nums">
            <span className="font-display font-bold uppercase tracking-[0.06em] text-[15px]">
              {VI.hud.selectedCount} {selectedCount}/{maxSlots}
            </span>
            {comboPreview > 0 ? (
              <span className="text-[12px] font-semibold text-stamp-ink">
                {VI.result.comboBonus}: +{formatMoney(comboPreview)}
              </span>
            ) : (
              <span className="text-[12px] text-ink-2">
                {VI.hud.maxSlotsPrefix} {maxSlots} {VI.hud.maxSlotsSuffix}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={Boolean(activeRun) || selectedCount === 0}
            onClick={openPacking}
            className="dl-btn dl-btn-primary min-h-[48px] px-5 sm:px-7 text-[clamp(17px,3.6vh,24px)] whitespace-nowrap shrink-0"
          >
            {VI.buttons.loadCargo}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
