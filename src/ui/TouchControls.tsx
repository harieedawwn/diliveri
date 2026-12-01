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
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const [sprinting, setSprinting] = useState(false);
  const [jumping, setJumping] = useState(false);

  const stickRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef({ x: 0, y: 0 });

  const prompt = useGameStore((s) => s.prompt);
  const openOrderApp = useGameStore((s) => s.openOrderApp);
  const pickupParcel = useGameStore((s) => s.pickupParcel);
  const completeDelivery = useGameStore((s) => s.completeDelivery);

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

    setKnob({ x: nx, y: ny, active: true });
    // Screen Y down is backward, screen Y up is forward (+moveY)
    inputManager.setTouchMove(nx / STICK_RADIUS, -ny / STICK_RADIUS);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    inputManager.setTouchMove(0, 0);
  };

  const handleActionPress = () => {
    if (prompt) {
      if (prompt.type === 'orders') openOrderApp();
      else if (prompt.type === 'pickup') pickupParcel();
      else if (prompt.type === 'deliver') completeDelivery();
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
        className="pointer-events-auto relative w-[112px] h-[112px] rounded-full bg-[#2b2726]/22 border-2 border-[#f6efe4]/55 flex items-center justify-center"
      >
        <div
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0) scale(${knob.active ? 0.96 : 1})`,
          }}
          className="w-[46px] h-[46px] rounded-full bg-[#f6efe4]/92 border border-[#2b2726]/20 shadow-md transition-transform duration-75"
        />
      </div>

      {/* Right 3 Action Buttons (<= 3 buttons, >= 48px hit area) */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        <button
          type="button"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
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
          onPointerLeave={() => {
            setSprinting(false);
            inputManager.setTouchSprint(false);
          }}
          className={`min-w-[54px] h-[54px] px-3 rounded-full font-semibold text-xs border shadow-md transition-transform duration-100 select-none ${
            sprinting
              ? 'bg-[#df6b4e] text-[#fdf9f2] border-[#fdf9f2]/70 scale-[0.96]'
              : 'bg-[#f6efe4]/90 text-[#2b2726] border-[#2b2726]/18'
          }`}
        >
          {VI.buttons.run}
        </button>

        <button
          type="button"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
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
          className={`min-w-[56px] h-[56px] px-3 rounded-full font-semibold text-xs border shadow-md transition-transform duration-100 select-none ${
            jumping
              ? 'bg-[#df6b4e] text-[#fdf9f2] border-[#fdf9f2]/70 scale-[0.96]'
              : 'bg-[#f6efe4]/90 text-[#2b2726] border-[#2b2726]/18'
          }`}
        >
          {VI.buttons.jump}
        </button>

        <button
          type="button"
          style={{ touchAction: 'none' }}
          onClick={(e) => {
            e.stopPropagation();
            handleActionPress();
          }}
          className={`min-w-[64px] h-[64px] px-3 rounded-full font-semibold text-xs border shadow-md active:scale-[0.97] transition-transform duration-100 select-none ${
            prompt
              ? 'bg-[#df6b4e] text-[#fdf9f2] border-[#fdf9f2]/80'
              : 'bg-[#3b3e46]/88 text-[#f6efe4] border-[#f6efe4]/35'
          }`}
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
}
