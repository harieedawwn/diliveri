import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Flame,
  Navigation,
  Power,
  RefreshCw,
  Shield,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import { VI } from '../content/vi';
import {
  ALL_TIER_IDS,
  DEV_TELEPORT_SPOTS,
  type DevCheatFlags,
} from '../game/devMode';
import { useGameStore } from '../game/store';

const CHEAT_ITEMS: Array<{
  key: keyof DevCheatFlags;
  label: string;
  icon: typeof Shield;
}> = [
  { key: 'godCargo', label: VI.devMode.cheats.godCargo, icon: Shield },
  { key: 'infiniteEnergy', label: VI.devMode.cheats.infiniteEnergy, icon: Flame },
  { key: 'superSpeed', label: VI.devMode.cheats.superSpeed, icon: Zap },
  { key: 'freeFly', label: VI.devMode.cheats.freeFly, icon: Wind },
];

export function DevModePanel() {
  const [expanded, setExpanded] = useState(true);

  const locomotionId = useGameStore((s) => s.locomotionId);
  const activeZone = useGameStore((s) => s.activeZone);
  const activeRun = useGameStore((s) => s.activeRun);
  const devCheats = useGameStore((s) => s.devCheats);

  const devSetTier = useGameStore((s) => s.devSetTier);
  const toggleDevCheat = useGameStore((s) => s.toggleDevCheat);
  const devTeleport = useGameStore((s) => s.devTeleport);
  const devTeleportToNextStop = useGameStore((s) => s.devTeleportToNextStop);
  const devInstantDeliverAll = useGameStore((s) => s.devInstantDeliverAll);
  const devAddWealth = useGameStore((s) => s.devAddWealth);
  const devRerollOrders = useGameStore((s) => s.devRerollOrders);
  const debugTriggerIncident = useGameStore((s) => s.debugTriggerIncident);
  const enterFlightTestZone = useGameStore((s) => s.enterFlightTestZone);
  const exitFlightTestZone = useGameStore((s) => s.exitFlightTestZone);
  const disableDevMode = useGameStore((s) => s.disableDevMode);

  if (!expanded) {
    return (
      <div className="fixed right-3 top-[66px] z-20 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          data-testid="dev-panel-toggle"
          onClick={(e) => {
            e.currentTarget.blur();
            setExpanded(true);
          }}
          className="min-h-[40px] px-3 rounded-xl bg-[#2c2a2e] hover:bg-[#3d3a40] active:scale-[0.97] border border-[#524b47] text-[#fdf9f2] text-xs font-bold shadow-md flex items-center gap-1.5 transition-transform duration-150 cursor-pointer"
        >
          <Wrench className="w-3.5 h-3.5 text-[#f09b7f]" aria-hidden="true" />
          <span>{VI.devMode.shortBadge}</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <aside
      data-testid="dev-mode-panel"
      aria-label={VI.devMode.title}
      className="fixed right-3 top-[66px] z-20 w-[280px] sm:w-[296px] max-h-[calc(100dvh-84px)] flex flex-col rounded-2xl bg-[#f7f1e6] border-2 border-[#cbbba7] shadow-lg text-[#2c2a2e] pointer-events-auto overflow-hidden"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#2c2a2e] text-[#fdf9f2] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Wrench className="w-3.5 h-3.5 text-[#f09b7f] shrink-0" aria-hidden="true" />
          <span className="text-xs font-bold tracking-tight truncate">{VI.devMode.title}</span>
          <span className="text-[10px] text-[#c8beb5] shrink-0">· F9</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="dev-panel-toggle"
            aria-label={VI.buttons.close}
            onClick={(e) => {
              e.currentTarget.blur();
              setExpanded(false);
            }}
            className="w-7 h-7 rounded-lg bg-[#3e3b41] hover:bg-[#4e4a52] active:scale-[0.97] flex items-center justify-center text-[#fdf9f2] cursor-pointer"
          >
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="p-2.5 space-y-2 overflow-y-auto text-[11px]">
        {/* Section 1: Instant Switch Any Movement Tier */}
        <section>
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#6b625a] mb-1">
            {VI.devMode.sectionTiers}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {ALL_TIER_IDS.map((tierId) => {
              const active = locomotionId === tierId;
              return (
                <button
                  key={tierId}
                  type="button"
                  tabIndex={-1}
                  data-testid={`dev-tier-${tierId}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    devSetTier(tierId);
                  }}
                  className={`min-h-[32px] px-1 py-1 rounded-lg text-[11px] font-semibold transition-transform duration-150 active:scale-[0.97] cursor-pointer truncate ${
                    active
                      ? 'bg-[#df6b4e] text-[#fdf9f2] shadow-xs'
                      : 'bg-[#fdf9f2] hover:bg-[#ece2d2] border border-[#d6c8b6] text-[#2c2a2e]'
                  }`}
                >
                  {VI.devMode.tierShort[tierId]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 2: Sandbox Cheats */}
        <section>
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#6b625a] mb-1.5">
            {VI.devMode.sectionCheats}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {CHEAT_ITEMS.map(({ key, label, icon: Icon }) => {
              const on = devCheats[key];
              return (
                <button
                  key={key}
                  type="button"
                  tabIndex={-1}
                  aria-pressed={on}
                  data-testid={`dev-cheat-${key}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleDevCheat(key);
                  }}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 text-left leading-tight transition-transform duration-150 active:scale-[0.97] cursor-pointer ${
                    on
                      ? 'bg-[#2c2a2e] text-[#fdf9f2]'
                      : 'bg-[#fdf9f2] hover:bg-[#ece2d2] border border-[#d6c8b6] text-[#453f3a]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${on ? 'text-[#f09b7f]' : 'text-[#7b7168]'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
          {devCheats.freeFly && (
            <p className="mt-1.5 px-2 py-1 rounded-lg bg-[#ece2d2] text-[10px] text-[#4c453f] leading-snug">
              {VI.devMode.freeFlyHint}
            </p>
          )}
        </section>

        {/* Section 3: Instant Teleports */}
        <section>
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#6b625a] mb-1.5">
            {VI.devMode.sectionTeleports}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {Object.values(DEV_TELEPORT_SPOTS).map((spot) => (
              <button
                key={spot.id}
                type="button"
                tabIndex={-1}
                data-testid={`dev-tp-${spot.id}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  devTeleport(spot.id);
                }}
                className="min-h-[34px] px-2 py-1 rounded-lg bg-[#fdf9f2] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-[11px] font-medium flex items-center gap-1.5 text-left transition-transform duration-150 cursor-pointer"
              >
                <Compass className="w-3 h-3 text-[#7a6f65] shrink-0" aria-hidden="true" />
                <span className="truncate">{VI.devMode.teleports[spot.id]}</span>
              </button>
            ))}

            <button
              type="button"
              tabIndex={-1}
              data-testid="dev-tp-flight_test"
              onClick={(e) => {
                e.currentTarget.blur();
                if (activeZone === 'flight_test') exitFlightTestZone();
                else enterFlightTestZone();
              }}
              className="min-h-[34px] px-2 py-1 rounded-lg bg-[#e6edf0] hover:bg-[#d8e3e8] active:scale-[0.97] border border-[#bcccd3] text-[#2c3a40] text-[11px] font-semibold flex items-center gap-1.5 text-left transition-transform duration-150 cursor-pointer"
            >
              <Wind className="w-3 h-3 text-[#4a6f7d] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {activeZone === 'flight_test'
                  ? VI.devMode.teleports.back_city
                  : VI.devMode.teleports.flight_test}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              disabled={!activeRun}
              data-testid="dev-tp-next_stop"
              onClick={(e) => {
                e.currentTarget.blur();
                devTeleportToNextStop();
              }}
              className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 text-left transition-transform duration-150 ${
                activeRun
                  ? 'bg-[#faece4] hover:bg-[#f5dfd3] active:scale-[0.97] border border-[#e2b49e] text-[#8d3c26] cursor-pointer'
                  : 'bg-[#ede5d8] border border-[#ddd1c0] text-[#9b9187] cursor-not-allowed'
              }`}
            >
              <Navigation className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{VI.devMode.teleports.next_stop}</span>
            </button>
          </div>
        </section>

        {/* Section 4: Instant Actions */}
        <section>
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#6b625a] mb-1.5">
            {VI.devMode.sectionActions}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {activeRun && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="dev-action-deliver"
                onClick={(e) => {
                  e.currentTarget.blur();
                  devInstantDeliverAll();
                }}
                className="col-span-2 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#df6b4e] hover:bg-[#ce5a3e] active:scale-[0.97] text-[#fdf9f2] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-transform duration-150 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{VI.devMode.actions.instantDeliver}</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              data-testid="dev-action-wealth"
              onClick={(e) => {
                e.currentTarget.blur();
                devAddWealth();
              }}
              className="min-h-[34px] px-2 py-1 rounded-lg bg-[#fdf9f2] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Coins className="w-3 h-3 text-[#b57a3c] shrink-0" aria-hidden="true" />
              <span className="truncate">{VI.devMode.actions.addWealth}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="dev-action-reroll"
              onClick={(e) => {
                e.currentTarget.blur();
                devRerollOrders();
              }}
              className="min-h-[34px] px-2 py-1 rounded-lg bg-[#fdf9f2] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#2c2a2e] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 text-[#635b55] shrink-0" aria-hidden="true" />
              <span className="truncate">{VI.devMode.actions.rerollOrders}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="dev-action-incident"
              onClick={(e) => {
                e.currentTarget.blur();
                debugTriggerIncident();
              }}
              className="min-h-[34px] px-2 py-1 rounded-lg bg-[#fdf9f2] hover:bg-[#ece2d2] active:scale-[0.97] border border-[#d6c8b6] text-[#6d3726] text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3 h-3 text-[#b85a3a] shrink-0" aria-hidden="true" />
              <span className="truncate">{VI.devMode.actions.triggerIncident}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="dev-action-disable"
              onClick={(e) => {
                e.currentTarget.blur();
                disableDevMode();
              }}
              className="min-h-[34px] px-2 py-1 rounded-lg bg-[#ede2d2] hover:bg-[#e2d3be] active:scale-[0.97] border border-[#d0bfaa] text-[#594b42] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Power className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{VI.devMode.actions.disableDev}</span>
            </button>
          </div>
        </section>
      </div>
    </aside>
  );
}
