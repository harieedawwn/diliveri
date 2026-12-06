import { useEffect, useRef, useState } from 'react';
import { VI } from '../content/vi';
import { inputManager } from '../game/input';
import { useGameStore } from '../game/store';

const STICK_RADIUS = 44;

/**
 * Landscape mobile touch controls:
 * - Left: virtual thumbstick (Group 1: Di chuyển và điều hướng)
 * - Right: 3 buttons matching the bible's control groups
 *   (Chạy hold = Kiểm soát đà, Nhảy = Bật nhảy, Tương tác = Xử lý / Lấy hàng / Bàn giao)
 */
export function TouchControls() {
  const [visible, setVisible] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const [jumping, setJumping] = useState(false);

  const stickRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef({ x: 0, y: 0 });

  const prompt = useGameStore((s) => s.prompt);
  const locomotionId = useGameStore((s) => s.locomotionId);
  const openOrderApp = useGameStore((s) => s.openOrderApp);
  const deliverStop = useGameStore((s) => s.deliverStop);
  const triggerCargoHandle = useGameStore((s) => s.triggerCargoHandle);
  const mountVehicle = useGameStore((s) => s.mountVehicle);
  const dismountVehicle = useGameStore((s) => s.dismountVehicle);
  const toggleVanRearDoors = useGameStore((s) => s.toggleVanRearDoors);
  const handleVanIncidentAction = useGameStore((s) => s.handleVanIncidentAction);
  const isBioFlight = locomotionId === 'tier_6_bio';
  const isMechFlight = locomotionId === 'tier_5_mech';
  const isVehicle =
    locomotionId === 'tier_1_bike' ||
    locomotionId === 'tier_2_moto' ||
    locomotionId === 'tier_3_van' ||
    locomotionId === 'tier_4_gravboots';

  useEffect(() => {
    const check = () => {
      const hasTouch =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.matchMedia('(pointer: coarse)').matches;
      const isCompact = window.innerWidth <= 960 || window.innerHeight <= 500;
      setVisible(hasTouch || isCompact);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  if (!visible) return null;

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - originRef.current.x;
    const dy = clientY - originRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, STICK_RADIUS);
    const nx = dist > 0.001 ? (dx / dist) * clamped : 0;
    const ny = dist > 0.001 ? (dy / dist) * clamped : 0;

    if (knobRef.current) {
      knobRef.current.style.transition = 'none';
      knobRef.current.style.transform = `translate3d(${nx}px, ${ny}px, 0) scale(0.96)`;
    }
    inputManager.setTouchMove(nx / STICK_RADIUS, -ny / STICK_RADIUS);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    if (knobRef.current) {
      knobRef.current.style.transition = 'transform 140ms cubic-bezier(0.23, 1, 0.32, 1)';
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
    }
    inputManager.setTouchMove(0, 0);
  };

  const handleActionPress = () => {
    if (prompt) {
      if (prompt.type === 'orders') openOrderApp();
      else if (prompt.type === 'deliver' && prompt.orderId) deliverStop(prompt.orderId);
      else if (prompt.type === 'handle') triggerCargoHandle();
      else if (prompt.type === 'mount' && prompt.vehicleKind) mountVehicle(prompt.vehicleKind);
      else if (prompt.type === 'dismount') dismountVehicle();
      else if (prompt.type === 'van_doors') toggleVanRearDoors();
      else if (prompt.type === 'van_incident') handleVanIncidentAction();
    } else {
      inputManager.triggerInteract();
    }
  };

  const actionLabel = prompt ? prompt.label : VI.buttons.interact;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-15 pointer-events-none safe-pad flex items-end justify-between"
      data-testid="touch-controls"
    >
      {/* Left Virtual Joystick */}
      <div
        ref={stickRef}
        role="group"
        aria-label="Cần di chuyển"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerIdRef.current = e.pointerId;
          const rect = e.currentTarget.getBoundingClientRect();
          originRef.current = {
            x: rect.left + rect.width * 0.5,
            y: rect.top + rect.height * 0.5,
          };
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={resetStick}
        style={{ touchAction: 'none' }}
        className="pointer-events-auto relative w-[112px] h-[112px] rounded-full bg-ink/30 border-[3px] border-dashed border-paper/80 flex items-center justify-center"
      >
        <div
          ref={knobRef}
          style={{ transform: 'translate3d(0px, 0px, 0) scale(1)' }}
          className="w-[46px] h-[46px] rounded-full bg-paper-hi border-2 border-ink shadow-paper will-change-transform"
        />
      </div>

      {/* Right 3 Action Buttons (<= 3 buttons, >= 48px hit area, opaque warm-ivory) */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        <button
          type="button"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setSprinting(true);
            inputManager.setTouchSprint(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setSprinting(false);
            inputManager.setTouchSprint(false);
          }}
          onPointerCancel={() => {
            setSprinting(false);
            inputManager.setTouchSprint(false);
          }}
          className={`min-w-[58px] h-[54px] px-3 rounded-plate font-display font-bold uppercase tracking-[0.04em] text-[15px] border-2 shadow-[0_4px_0_rgb(38_33_29/0.6)] transition-transform duration-100 select-none whitespace-nowrap ${
            sprinting
              ? 'bg-ink text-paper-hi border-ink translate-y-[3px] shadow-none'
              : 'bg-paper-hi text-ink border-ink/70'
          }`}
        >
          {isBioFlight
            ? VI.buttons.dive
            : isMechFlight
              ? VI.buttons.thrustBurst
              : isVehicle
                ? VI.buttons.brake
                : VI.buttons.run}
        </button>

        <button
          type="button"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            setJumping(true);
            inputManager.setTouchJump(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            setJumping(false);
            inputManager.setTouchJump(false);
          }}
          onPointerCancel={() => {
            setJumping(false);
            inputManager.setTouchJump(false);
          }}
          className={`min-w-[60px] h-[56px] px-3 rounded-plate font-display font-bold uppercase tracking-[0.04em] text-[15px] border-2 shadow-[0_4px_0_rgb(38_33_29/0.6)] transition-transform duration-100 select-none whitespace-nowrap ${
            jumping
              ? 'bg-ink text-paper-hi border-ink translate-y-[3px] shadow-none'
              : 'bg-paper-hi text-ink border-ink/70'
          }`}
        >
          {isBioFlight ? VI.buttons.flap : VI.buttons.jump}
        </button>

        <button
          type="button"
          style={{ touchAction: 'none' }}
          onClick={(e) => {
            e.stopPropagation();
            handleActionPress();
          }}
          className={`min-w-[64px] h-[64px] px-3 rounded-plate font-display font-bold uppercase tracking-[0.04em] text-[15px] border-2 shadow-[0_4px_0_rgb(38_33_29/0.6)] dl-press transition-transform duration-100 select-none ${
            prompt
              ? 'bg-stamp text-paper-hi border-stamp-dk'
              : 'bg-metal text-paper-hi border-metal-3'
          }`}
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
}
