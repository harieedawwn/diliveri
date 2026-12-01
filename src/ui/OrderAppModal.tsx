import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { VI, formatMoney } from '../content/vi';
import { useGameStore } from '../game/store';

/**
 * In-game Diliveri phone app overlay: 1 screen, 3 everyday orders with item name,
 * customer note, destination, reward, and "Nhận đơn".
 */
export function OrderAppModal() {
  const offeredOrders = useGameStore((s) => s.offeredOrders);
  const activeDelivery = useGameStore((s) => s.activeDelivery);
  const acceptOrder = useGameStore((s) => s.acceptOrder);
  const closeOrderApp = useGameStore((s) => s.closeOrderApp);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-[#241e1b]/48"
      onClick={closeOrderApp}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.hud.orderAppTitle}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 6 }}
        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[680px] max-h-[92dvh] flex flex-col rounded-2xl bg-[#f7f1e7] border-2 border-[#393330]/20 shadow-xl overflow-hidden"
      >
        {/* Phone app top bar */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-[#efe5d6] border-b border-[#2b2726]/10 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#2b2726] leading-tight">
              {VI.brand} · {VI.hud.orderAppTitle}
            </h2>
            <p className="text-xs text-[#695d54] mt-0.5">
              {activeDelivery ? VI.hud.activeOrderLocked : VI.hud.orderAppSub}
            </p>
          </div>
          <button
            type="button"
            onClick={closeOrderApp}
            aria-label={VI.buttons.close}
            className="w-[44px] h-[44px] rounded-xl hover:bg-[#2b2726]/8 active:scale-[0.97] flex items-center justify-center text-[#2b2726] cursor-pointer transition-transform duration-150"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* 3 Order cards — responsive horizontal grid in landscape phone & desktop */}
        <div className="p-3 sm:p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
          {offeredOrders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col justify-between rounded-xl bg-[#fcf8f2] border border-[#2b2726]/10 p-3 sm:p-3.5"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#2b2726] leading-snug">
                    {order.itemName}
                  </h3>
                </div>
                <p className="text-[11px] text-[#6d6057] mt-1">
                  {order.destinationName} · {order.destinationAddress}
                </p>
                <p className="text-xs text-[#3b342f] leading-relaxed mt-2.5">
                  “{order.customerNote}”
                </p>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[#2b2726]/8">
                <div className="flex items-baseline justify-between text-xs tabular-nums mb-2.5">
                  <span className="font-semibold text-[#b84f36] text-sm">
                    {formatMoney(order.basePay)}
                  </span>
                  <span className="text-[11px] text-[#6d6057]">
                    +{formatMoney(order.intactBonus)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={Boolean(activeDelivery)}
                  onClick={() => acceptOrder(order.id)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#df6b4e] hover:bg-[#cf5c40] disabled:bg-[#cfc5b9] disabled:text-[#786e66] active:scale-[0.97] text-[#fdf9f2] text-xs sm:text-sm font-semibold transition-[transform,background-color] duration-150 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {VI.buttons.acceptOrder}
                </button>
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
