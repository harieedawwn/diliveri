import { motion } from 'motion/react';
import { Check, Lock, X } from 'lucide-react';
import { MAX_CARRY_SLOTS, SMALL_UPGRADES, TIER_PROGRESSION } from '../config/progression';
import { VI, formatMoney } from '../content/vi';
import {
  canBuyTier,
  canBuyUpgrade,
  getReputationRank,
  getUpgradeBonuses,
} from '../game/rules';
import { useGameStore } from '../game/store';
import type { UpgradeEffectKind } from '../game/types';

function formatEffectLabel(kind: UpgradeEffectKind, value: number): string {
  if (kind === 'slots') return VI.upgradesScreen.effectSlots;
  if (kind === 'grip') {
    return `${VI.upgradesScreen.effectGripPrefix}${Math.round(value * 100)}${VI.upgradesScreen.effectGripSuffix}`;
  }
  return `${VI.upgradesScreen.effectScarfPrefix}${Math.round(value * 100)}${VI.upgradesScreen.effectScarfSuffix}`;
}

/**
 * "Nâng cấp" screen: movement tier progression in strict bible order
 * + per-tier small upgrades (extra slots, better grip, more scarf energy).
 * Every number is shown plainly; copy follows docs/bible.md voice.
 */
export function UpgradeModal() {
  const money = useGameStore((s) => s.money);
  const reputation = useGameStore((s) => s.reputation);
  const unlockedTiers = useGameStore((s) => s.unlockedTiers);
  const purchasedUpgrades = useGameStore((s) => s.purchasedUpgrades);
  const buyTier = useGameStore((s) => s.buyTier);
  const buyUpgrade = useGameStore((s) => s.buyUpgrade);
  const closeUpgradeModal = useGameStore((s) => s.closeUpgradeModal);

  const rank = getReputationRank(reputation);
  const bonuses = getUpgradeBonuses(purchasedUpgrades, unlockedTiers);
  const stateSnap = { money, reputation, unlockedTiers, purchasedUpgrades };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] } }}
      className="fixed inset-0 z-30 flex items-center justify-center p-1.5 sm:p-4 bg-[#241e1b]/55"
      onClick={closeUpgradeModal}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={VI.upgradesScreen.title}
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
        className="w-full max-w-[820px] max-h-[95dvh] flex flex-col rounded-2xl bg-[#f7f1e6] border-2 border-[#d6c8b6] shadow-xl overflow-hidden text-[#2c2a2e]"
      >
        {/* Header with current balance, Uy tín & rank */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#ece2d2] border-b border-[#d6c8b6] shrink-0 gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 className="text-sm sm:text-base font-bold leading-tight">
                {VI.upgradesScreen.title}
              </h2>
              <span className="text-xs font-medium text-[#635b55]">
                {VI.ranks[rank.labelKey]}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] sm:text-xs text-[#544d48] mt-0.5 tabular-nums">
              <span className="font-bold text-[#2c2a2e]" data-testid="upgrade-money">
                {formatMoney(money)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#2c2a2e]" data-testid="upgrade-reputation">
                {VI.hud.reputationLabel}: {reputation}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden sm:inline text-[#635b55]">
                {VI.upgradesScreen.currentSlots}: {bonuses.totalSlots}/{MAX_CARRY_SLOTS}
                {' · '}
                {VI.upgradesScreen.currentGrip}: +{Math.round((bonuses.gripMultiplier - 1) * 100)}%
                {' · '}
                {VI.upgradesScreen.currentScarf}: +
                {Math.round((bonuses.scarfEnergyMultiplier - 1) * 100)}%
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={closeUpgradeModal}
            aria-label={VI.buttons.close}
            className="w-[44px] h-[44px] rounded-xl bg-[#f7f1e6] hover:bg-[#fdf9f2] active:scale-[0.97] border border-[#d6c8b6] flex items-center justify-center text-[#2c2a2e] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Two-column scrollable body: Movement Tiers (left) + Per-Tier Small Upgrades (right) */}
        <div className="p-2.5 sm:p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Column 1: Movement tiers in strict bible order */}
          <section aria-label={VI.upgradesScreen.tiersHeading} className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#635b55] px-0.5">
              {VI.upgradesScreen.tiersHeading}
            </h3>

            {TIER_PROGRESSION.map((tier) => {
              const owned = unlockedTiers.includes(tier.id);
              const check = canBuyTier(tier.id, stateSnap);
              const copy = VI.tiers[tier.id];

              let statusText = '';
              if (check.reason === 'requires_tier' && check.missingTier) {
                statusText = `${VI.upgradesScreen.needTier} ${VI.tiers[check.missingTier].name}`;
              } else if (check.reason === 'reputation') {
                statusText = `${VI.upgradesScreen.needReputation} ${tier.minReputation}`;
              } else if (check.reason === 'money') {
                statusText = VI.upgradesScreen.needMoney;
              } else if (check.reason === 'pending') {
                statusText = VI.upgradesScreen.routePending;
              }

              return (
                <div
                  key={tier.id}
                  data-testid={`tier-card-${tier.id}`}
                  className={`rounded-xl border p-3 flex flex-col gap-2 ${
                    owned
                      ? 'bg-[#f4f7f2] border-[#c2d2c0]'
                      : check.ok
                        ? 'bg-[#fdf9f2] border-[#df6b4e]'
                        : 'bg-[#fdf9f2] border-[#dfd2c0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#2c2a2e] leading-snug">
                        {copy.name}
                      </div>
                      <p className="text-[11px] text-[#5c554f] leading-snug mt-0.5">
                        {copy.desc}
                      </p>
                    </div>

                    {owned ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#e4eee2] text-[#355a41] text-[11px] font-semibold shrink-0">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        {VI.buttons.owned}
                      </span>
                    ) : check.ok ? (
                      <button
                        type="button"
                        onClick={() => buyTier(tier.id)}
                        className="min-h-[44px] px-4 rounded-lg bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] text-xs font-semibold cursor-pointer transition-transform duration-150 shrink-0"
                      >
                        {VI.buttons.buy}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#ece2d2] text-[#6d645d] text-[11px] font-medium shrink-0">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        {statusText}
                      </span>
                    )}
                  </div>

                  {!owned && (
                    <div className="flex items-center justify-between text-[11px] text-[#635b55] pt-1.5 border-t border-[#e8dece] tabular-nums">
                      <span className="font-bold text-[#2c2a2e]">{formatMoney(tier.price)}</span>
                      <span>
                        {VI.hud.reputationLabel} {tier.minReputation}+
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {/* Column 2: Per-tier small upgrades (slots, grip, scarf energy) */}
          <section aria-label={VI.upgradesScreen.perksHeading} className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#635b55] px-0.5">
              {VI.upgradesScreen.perksHeading}
            </h3>

            {SMALL_UPGRADES.map((upg) => {
              const owned = purchasedUpgrades.includes(upg.id);
              const check = canBuyUpgrade(upg.id, stateSnap);
              const copy = VI.upgrades[upg.id];
              const tierName = VI.tiers[upg.tierId].name;

              let statusText = '';
              if (check.reason === 'requires_tier') {
                statusText = `${VI.upgradesScreen.needTier} ${tierName}`;
              } else if (check.reason === 'reputation') {
                statusText = `${VI.upgradesScreen.needReputation} ${upg.minReputation}`;
              } else if (check.reason === 'money') {
                statusText = VI.upgradesScreen.needMoney;
              }

              return (
                <div
                  key={upg.id}
                  data-testid={`upgrade-card-${upg.id}`}
                  className={`rounded-xl border p-3 flex flex-col gap-1.5 ${
                    owned
                      ? 'bg-[#f4f7f2] border-[#c2d2c0]'
                      : check.ok
                        ? 'bg-[#fdf9f2] border-[#df6b4e]'
                        : 'bg-[#fdf9f2] border-[#dfd2c0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[#2c2a2e] leading-snug">
                          {copy.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#ece2d2] text-[#4c453f] text-[10px] font-semibold tabular-nums">
                          {formatEffectLabel(upg.effectKind, upg.effectValue)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5c554f] leading-snug mt-0.5">
                        {copy.desc}
                      </p>
                    </div>

                    {owned ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#e4eee2] text-[#355a41] text-[11px] font-semibold shrink-0">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        {VI.buttons.owned}
                      </span>
                    ) : check.ok ? (
                      <button
                        type="button"
                        onClick={() => buyUpgrade(upg.id)}
                        className="min-h-[44px] px-4 rounded-lg bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] text-xs font-semibold cursor-pointer transition-transform duration-150 shrink-0"
                      >
                        {VI.buttons.buy}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#ece2d2] text-[#6d645d] text-[11px] font-medium shrink-0">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        {statusText}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#635b55] pt-1 border-t border-[#e8dece] tabular-nums">
                    <span>{tierName}</span>
                    {!owned && (
                      <span className="flex items-center gap-2">
                        <strong className="text-[#2c2a2e]">{formatMoney(upg.price)}</strong>
                        <span>·</span>
                        <span>
                          {VI.hud.reputationLabel} {upg.minReputation}+
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      </motion.div>
    </motion.div>
  );
}
