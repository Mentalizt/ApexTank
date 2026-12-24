import React, { useEffect, useRef, useState } from 'react';

interface MobileControlsProps {
  onJoystickMove: (x: number, y: number) => void;
  onAimDelta?: (dx: number, dy: number) => void;
  onFireChange?: (firing: boolean) => void;
  onAimJoystick?: (x: number, y: number, active: boolean) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  onJoystickMove,
  onAimDelta,
  onFireChange,
  onAimJoystick,
}) => {
  const leftZoneRef = useRef<HTMLDivElement | null>(null);
  const aimPadRef = useRef<HTMLDivElement | null>(null);
  const fixedAimJoyRef = useRef<HTMLDivElement | null>(null);

  const joyTouchId = useRef<number | null>(null);
  const padTouchId = useRef<number | null>(null);
  const aimTouchId = useRef<number | null>(null);

  const joyPointerId = useRef<number | null>(null);
  const padPointerId = useRef<number | null>(null);
  const aimPointerId = useRef<number | null>(null);

  const joyAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const lastPadPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fixedAimJoyCenterRef = useRef<{ x: number; y: number } | null>(null);

  const [joyAnchor, setJoyAnchor] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const [aimKnobOffset, setAimKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [aimActive, setAimActive] = useState(false);

  const callbacksRef = useRef({ onJoystickMove, onAimDelta, onFireChange, onAimJoystick });
  callbacksRef.current = { onJoystickMove, onAimDelta, onFireChange, onAimJoystick };

  const JOY_RADIUS = 22;
  const AIM_JOY_RADIUS = 26;

  const getAimCenter = () => {
    if (fixedAimJoyRef.current) {
      const rect = fixedAimJoyRef.current.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return { x: window.innerWidth - 63, y: window.innerHeight - 79 };
  };

  // Zero out joysticks & firing on unmount (e.g. player death while finger is held)
  useEffect(() => {
    return () => {
      joyTouchId.current = null;
      padTouchId.current = null;
      aimTouchId.current = null;
      joyPointerId.current = null;
      padPointerId.current = null;
      aimPointerId.current = null;
      joyAnchorRef.current = null;
      fixedAimJoyCenterRef.current = null;
      setJoyAnchor(null);
      setAimActive(false);
      setAimKnobOffset({ x: 0, y: 0 });
      callbacksRef.current.onJoystickMove(0, 0);
      callbacksRef.current.onAimJoystick?.(0, 0, false);
      callbacksRef.current.onFireChange?.(false);
    };
  }, []);

  const updateLeftJoystickAt = (clientX: number, clientY: number) => {
    const anchor = joyAnchorRef.current;
    if (!anchor) return;
    let dx = clientX - anchor.x;
    let dy = clientY - anchor.y;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_RADIUS) {
      dx = (dx / dist) * JOY_RADIUS;
      dy = (dy / dist) * JOY_RADIUS;
    }
    setKnobOffset({ x: dx, y: dy });
    callbacksRef.current.onJoystickMove(dx / JOY_RADIUS, dy / JOY_RADIUS);
  };

  const updateAimJoystickAt = (clientX: number, clientY: number) => {
    const center = fixedAimJoyCenterRef.current || getAimCenter();
    let dx = clientX - center.x;
    let dy = clientY - center.y;
    const dist = Math.hypot(dx, dy);

    let clampedX = dx;
    let clampedY = dy;
    if (dist > AIM_JOY_RADIUS) {
      clampedX = (dx / dist) * AIM_JOY_RADIUS;
      clampedY = (dy / dist) * AIM_JOY_RADIUS;
    }
    setAimKnobOffset({ x: clampedX, y: clampedY });
    callbacksRef.current.onAimJoystick?.(clampedX / AIM_JOY_RADIUS, clampedY / AIM_JOY_RADIUS, true);
    callbacksRef.current.onFireChange?.(true);
  };

  const resetAimJoystick = () => {
    aimTouchId.current = null;
    aimPointerId.current = null;
    fixedAimJoyCenterRef.current = null;
    setAimActive(false);
    setAimKnobOffset({ x: 0, y: 0 });
    callbacksRef.current.onAimJoystick?.(0, 0, false);
    callbacksRef.current.onFireChange?.(false);
  };

  // Native non-passive TouchEvents guarantee independent multi-touch tracking on mobile browsers
  useEffect(() => {
    const leftEl = leftZoneRef.current;
    const padEl = aimPadRef.current;
    const aimEl = fixedAimJoyRef.current;

    const onLeftTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      if (joyTouchId.current !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      joyTouchId.current = t.identifier;
      const anchor = { x: t.clientX, y: t.clientY };
      joyAnchorRef.current = anchor;
      setJoyAnchor(anchor);
      setKnobOffset({ x: 0, y: 0 });
      callbacksRef.current.onJoystickMove(0, 0);
    };

    const onPadTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      if (padTouchId.current !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      padTouchId.current = t.identifier;
      lastPadPos.current = { x: t.clientX, y: t.clientY };
    };

    const onAimTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (aimTouchId.current !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      aimTouchId.current = t.identifier;
      fixedAimJoyCenterRef.current = getAimCenter();
      setAimActive(true);
      updateAimJoystickAt(t.clientX, t.clientY);
    };

    const onWindowTouchMove = (e: TouchEvent) => {
      let handled = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === joyTouchId.current) {
          updateLeftJoystickAt(t.clientX, t.clientY);
          handled = true;
        } else if (t.identifier === aimTouchId.current) {
          updateAimJoystickAt(t.clientX, t.clientY);
          handled = true;
        } else if (t.identifier === padTouchId.current) {
          const dx = t.clientX - lastPadPos.current.x;
          const dy = t.clientY - lastPadPos.current.y;
          lastPadPos.current = { x: t.clientX, y: t.clientY };
          callbacksRef.current.onAimDelta?.(dx, dy);
          handled = true;
        }
      }
      if (handled) e.preventDefault();
    };

    const onWindowTouchEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === joyTouchId.current) {
          joyTouchId.current = null;
          joyAnchorRef.current = null;
          setJoyAnchor(null);
          setKnobOffset({ x: 0, y: 0 });
          callbacksRef.current.onJoystickMove(0, 0);
        }
        if (t.identifier === aimTouchId.current) {
          resetAimJoystick();
        }
        if (t.identifier === padTouchId.current) {
          padTouchId.current = null;
        }
      }
    };

    leftEl?.addEventListener('touchstart', onLeftTouchStart, { passive: false });
    padEl?.addEventListener('touchstart', onPadTouchStart, { passive: false });
    aimEl?.addEventListener('touchstart', onAimTouchStart, { passive: false });
    window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
    window.addEventListener('touchend', onWindowTouchEnd, { passive: false });
    window.addEventListener('touchcancel', onWindowTouchEnd, { passive: false });

    return () => {
      leftEl?.removeEventListener('touchstart', onLeftTouchStart);
      padEl?.removeEventListener('touchstart', onPadTouchStart);
      aimEl?.removeEventListener('touchstart', onAimTouchStart);
      window.removeEventListener('touchmove', onWindowTouchMove);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', onWindowTouchEnd);
    };
  }, []);

  // Non-touch PointerEvent fallback (mouse / stylus testing)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (joyPointerId.current === e.pointerId) {
        updateLeftJoystickAt(e.clientX, e.clientY);
      } else if (aimPointerId.current === e.pointerId) {
        updateAimJoystickAt(e.clientX, e.clientY);
      } else if (padPointerId.current === e.pointerId) {
        const dx = e.clientX - lastPadPos.current.x;
        const dy = e.clientY - lastPadPos.current.y;
        lastPadPos.current = { x: e.clientX, y: e.clientY };
        callbacksRef.current.onAimDelta?.(dx, dy);
      }
    };

    const handlePointerEnd = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (joyPointerId.current === e.pointerId) {
        joyPointerId.current = null;
        joyAnchorRef.current = null;
        setJoyAnchor(null);
        setKnobOffset({ x: 0, y: 0 });
        callbacksRef.current.onJoystickMove(0, 0);
      }
      if (aimPointerId.current === e.pointerId) {
        resetAimJoystick();
      }
      if (padPointerId.current === e.pointerId) {
        padPointerId.current = null;
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, []);

  const handleLeftPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    const anchor = { x: e.clientX, y: e.clientY };
    joyAnchorRef.current = anchor;
    setJoyAnchor(anchor);
    setKnobOffset({ x: 0, y: 0 });
    callbacksRef.current.onJoystickMove(0, 0);
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (padPointerId.current !== null) return;
    padPointerId.current = e.pointerId;
    lastPadPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleAimPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    e.stopPropagation();
    if (aimPointerId.current !== null) return;
    aimPointerId.current = e.pointerId;
    fixedAimJoyCenterRef.current = getAimCenter();
    setAimActive(true);
    updateAimJoystickAt(e.clientX, e.clientY);
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none touch-surface">
      {/* Left Half: Floating Movement Joystick Activation Zone */}
      <div
        ref={leftZoneRef}
        role="application"
        data-testid="mobile-left-zone"
        aria-label="Tank movement area"
        onPointerDown={handleLeftPointerDown}
        className="pointer-events-auto fixed top-0 left-0 bottom-0 w-[45%] touch-surface"
      />

      {/* Dynamic Floating 64x64 Left Joystick (appears at pressed coordinates while held) */}
      {joyAnchor && (
        <div
          data-testid="mobile-joystick"
          style={{
            left: `${joyAnchor.x - 32}px`,
            top: `${joyAnchor.y - 32}px`,
          }}
          className="pointer-events-none fixed w-[64px] h-[64px] rounded-full bg-[#0d1522]/60 border border-white/35 flex items-center justify-center shadow-lg z-20"
        >
          <div
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
            className="w-[26px] h-[26px] rounded-full bg-[#00B2E1]/90 border border-white/80 shadow"
          />
        </div>
      )}

      {/* Right Half: Touch-Drag Aim Pad (allows swiping outside the fixed joystick) */}
      <div
        ref={aimPadRef}
        data-testid="mobile-aim-pad"
        role="application"
        aria-label="Aim swipe area"
        onPointerDown={handlePadPointerDown}
        className="pointer-events-auto fixed top-0 right-0 bottom-0 left-[45%] touch-surface"
      />

      {/* Right Bottom: Fixed & Always Visible Aim & Shoot Joystick */}
      <div
        ref={fixedAimJoyRef}
        data-testid="mobile-aim-joystick"
        role="button"
        tabIndex={0}
        aria-label="Fixed Aim and Fire Joystick"
        onPointerDown={handleAimPointerDown}
        className={`pointer-events-auto fixed bottom-[44px] right-[28px] z-20 w-[70px] h-[70px] min-w-[70px] min-h-[70px] rounded-full border flex items-center justify-center touch-surface select-none cursor-pointer transition-colors ${
          aimActive
            ? 'bg-[#0d1b2a]/85 border-[#00B2E1] shadow-[0_0_20px_rgba(0,178,225,0.55)]'
            : 'bg-[#0d1b2a]/65 border-[#00B2E1]/50 shadow-[0_4px_16px_rgba(0,0,0,0.5)] hover:border-[#00B2E1]/80'
        }`}
      >
        {/* Directional Guide Ring Ticks */}
        <div className="absolute inset-2 rounded-full border border-dashed border-white/20 pointer-events-none" />

        {/* Draggable Knob (centered inside fixed base when idle, follows thumb when dragging) */}
        <div
          style={{
            transform: `translate(${aimKnobOffset.x}px, ${aimKnobOffset.y}px)`,
          }}
          className={`w-[32px] h-[32px] rounded-full flex items-center justify-center text-white pointer-events-none select-none transition-shadow ${
            aimActive
              ? 'bg-[#00B2E1] border-2 border-white shadow-[0_0_14px_rgba(0,178,225,0.95)] scale-105'
              : 'bg-[#00B2E1]/75 border border-white/70 shadow'
          }`}
        >
          <div className="w-2 h-2 rounded-full bg-white/95" />
        </div>
      </div>
    </div>
  );
};
