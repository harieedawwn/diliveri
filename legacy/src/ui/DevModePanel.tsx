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
          className="dl-btn dl-metal min-h-[44px] px-3 text-[15px] flex items-center gap-1.5"
        >
          <Wrench className="w-3.5 h-3.5 text-stamp-tint" aria-hidden="true" />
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
      className="fixed right-3 top-[66px] z-20 w-[304px] sm:w-[336px] max-h-[calc(100dvh-76px)] flex flex-col dl-metal border-[5px] p-2 pointer-events-auto overflow-hidden"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-1 dl-paper border-b-[3px] border-stamp shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Wrench className="w-4 h-4 text-stamp shrink-0" aria-hidden="true" />
          <span className="dl-head text-[22px] truncate">{VI.devMode.title}</span>
          <span className="dl-key shrink-0">F9</span>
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
            className="dl-btn dl-metal-key w-[44px] h-[44px] flex items-center justify-center"
          >
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="mt-2 p-2.5 space-y-3 overflow-y-auto text-[11px] rounded-tag bg-metal border border-metal-3 shadow-[inset_0_2px_6px_rgb(0_0_0/0.6)]">
        {/* Section 1: Instant Switch Any Movement Tier */}
        <section>
          <div className="dl-head text-paper text-[17px] pb-1 mb-1.5 border-b border-metal-3">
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
                  className={`dl-btn dl-metal-key min-h-[44px] px-1 text-[12px] whitespace-nowrap ${
                    active ? '' : ''
                  }`}
                  aria-pressed={active}
                >
                  {VI.devMode.tierShort[tierId]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 2: Sandbox Cheats */}
        <section>
          <div className="dl-head text-paper text-[17px] pb-1 mb-1.5 border-b border-metal-3">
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
                  className={`min-h-[44px] px-1 font-display font-semibold uppercase tracking-[0.03em] text-[12px] flex items-center gap-1 text-left leading-tight cursor-pointer ${
                    on ? 'text-stamp' : 'text-paper/85'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${on ? 'text-stamp' : 'text-metal-hi'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate flex-1">{label}</span>
                  <span aria-hidden="true" className={`relative w-[30px] h-[16px] rounded-full border border-metal-hi shrink-0 ${on ? 'bg-stamp' : 'bg-metal-2'}`}>
                    <span className={`absolute top-[2px] w-[10px] h-[10px] rounded-full bg-paper ${on ? 'left-[16px]' : 'left-[2px]'}`} />
                  </span>
                </button>
              );
            })}
          </div>
          {devCheats.freeFly && (
            <p className="mt-1.5 px-2 py-1 dl-paper text-[10px] text-ink-2 leading-snug">
              {VI.devMode.freeFlyHint}
            </p>
          )}
        </section>

        {/* Section 3: Instant Teleports */}
        <section>
          <div className="dl-head text-paper text-[17px] pb-1 mb-1.5 border-b border-metal-3">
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
                className="dl-btn dl-metal-key min-h-[44px] px-2 normal-case tracking-normal text-ink text-[11px] font-medium flex items-center gap-1.5 text-left transition-transform duration-150 cursor-pointer"
              >
                <Compass className="w-3 h-3 text-ink-3 shrink-0" aria-hidden="true" />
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
              className="dl-btn dl-metal-key min-h-[44px] px-2 normal-case tracking-normal text-ok text-[11px] font-semibold flex items-center gap-1.5 text-left transition-transform duration-150 cursor-pointer"
            >
              <Wind className="w-3 h-3 text-ok shrink-0" aria-hidden="true" />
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
              className={`min-h-[44px] px-2 rounded-tag text-[11px] font-semibold flex items-center gap-1.5 text-left transition-transform duration-150 ${
                activeRun
                  ? 'dl-metal-key dl-press text-stamp-ink cursor-pointer'
                  : 'bg-metal-2 text-metal-hi cursor-not-allowed'
              }`}
            >
              <Navigation className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{VI.devMode.teleports.next_stop}</span>
            </button>
          </div>
        </section>

        {/* Section 4: Instant Actions */}
        <section>
          <div className="dl-head text-paper text-[17px] pb-1 mb-1.5 border-b border-metal-3">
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
                className="col-span-2 dl-btn dl-btn-primary min-h-[44px] px-2.5 text-[15px] flex items-center justify-center gap-1.5 transition-transform duration-150 cursor-pointer"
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
              className="dl-btn dl-metal-key min-h-[44px] px-2 normal-case tracking-normal text-ink text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Coins className="w-3 h-3 text-stamp shrink-0" aria-hidden="true" />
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
              className="dl-btn dl-metal-key min-h-[44px] px-2 normal-case tracking-normal text-ink text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 text-ink-2 shrink-0" aria-hidden="true" />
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
              className="dl-btn dl-metal-key min-h-[44px] px-2 normal-case tracking-normal text-stamp-ink text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3 h-3 text-stamp shrink-0" aria-hidden="true" />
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
              className="dl-btn dl-metal-key min-h-[44px] px-2 normal-case tracking-normal text-ink-2 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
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
