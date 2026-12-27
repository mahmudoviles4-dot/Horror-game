import React, { useRef, useState } from 'react';
import {
  Backpack,
  Flashlight,
  Hand,
  ArrowUp,
  ChevronDown,
  Mic,
  MicOff,
  Radio,
} from 'lucide-react';
import { ControlSettings } from '../shared/types';

interface MobileControlsProps {
  settings: ControlSettings;
  flashlightOn: boolean;
  crouching: boolean;
  hasInteract: boolean;
  onMove: (x: number, y: number, sprint: boolean) => void;
  onLook: (dx: number, dy: number) => void;
  onJump: () => void;
  onCrouch: () => void;
  onInteract: () => void;
  onFlashlight: () => void;
  onInventory: () => void;
  onToggleMic: () => void;
  onToggleWalkie: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  settings,
  flashlightOn,
  crouching,
  hasInteract,
  onMove,
  onLook,
  onJump,
  onCrouch,
  onInteract,
  onFlashlight,
  onInventory,
  onToggleMic,
  onToggleWalkie,
}) => {
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const lookPrev = useRef<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);

  const scale = settings.buttonScale || 1;
  const baseBtn =
    'flex items-center justify-center rounded-full border text-[#e5e2dc] active:scale-95 transition-transform nf-touch-none';

  const handleJoyStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    joyOrigin.current = { x: t.clientX, y: t.clientY };
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    if (!joyOrigin.current) return;
    const t = e.changedTouches[0];
    const maxR = 46 * scale;
    const dx = t.clientX - joyOrigin.current.x;
    const dy = t.clientY - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const nx = dist > 0 ? (dx / dist) * clamped : 0;
    const ny = dist > 0 ? (dy / dist) * clamped : 0;
    setKnob({ x: nx, y: ny });
    const sprintNow = dist > maxR * 0.82;
    setSprinting(sprintNow);
    onMove(nx / maxR, ny / maxR, sprintNow);
  };

  const handleJoyEnd = () => {
    joyOrigin.current = null;
    setKnob({ x: 0, y: 0 });
    setSprinting(false);
    onMove(0, 0, false);
  };

  const handleLookStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    lookPrev.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookMove = (e: React.TouchEvent) => {
    if (!lookPrev.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - lookPrev.current.x;
    const dy = t.clientY - lookPrev.current.y;
    lookPrev.current = { x: t.clientX, y: t.clientY };
    onLook(dx, dy);
  };

  const handleLookEnd = () => {
    lookPrev.current = null;
  };

  const joySide = settings.leftHanded ? 'right-5' : 'left-5';
  const actSide = settings.leftHanded ? 'left-5' : 'right-5';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 md:hidden">
      {/* Right half invisible touch-look surface */}
      <div
        className={`pointer-events-auto fixed inset-y-12 w-1/2 nf-touch-none ${
          settings.leftHanded ? 'left-0' : 'right-0'
        }`}
        onTouchStart={handleLookStart}
        onTouchMove={handleLookMove}
        onTouchEnd={handleLookEnd}
        onTouchCancel={handleLookEnd}
      />

      {/* Virtual Joystick */}
      <div
        className={`pointer-events-auto fixed bottom-5 ${joySide} nf-touch-none`}
        style={{
          transform: `translate(${settings.joystickOffset.x}px, ${settings.joystickOffset.y}px) scale(${scale})`,
        }}
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
        onTouchCancel={handleJoyEnd}
      >
        <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-white/20 bg-[#080a0c]/55">
          <span className="absolute top-2 text-[9px] font-medium tracking-wider text-white/40">
            {sprinting ? 'YUGURISH' : 'OLDINGA'}
          </span>
          <div
            className={`h-12 w-12 rounded-full border ${
              sprinting
                ? 'border-[#d9822b] bg-[#d9822b]/45'
                : 'border-white/40 bg-white/15'
            }`}
            style={{
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
          />
        </div>
      </div>

      {/* Action Buttons Cluster */}
      <div
        className={`pointer-events-auto fixed bottom-5 ${actSide} grid grid-cols-3 gap-2.5`}
        style={{
          transform: `translate(${settings.actionsOffset.x}px, ${settings.actionsOffset.y}px) scale(${scale})`,
        }}
      >
        <button
          type="button"
          aria-label="Ovozli chat"
          onClick={onToggleMic}
          className={`${baseBtn} h-11 w-11 ${
            settings.micEnabled
              ? 'border-[#52c48c] bg-[#143025]/85 text-[#86e3b3]'
              : 'border-white/20 bg-[#080a0c]/65'
          }`}
        >
          {settings.micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
        </button>

        <button
          type="button"
          aria-label="Walkie-talkie"
          onClick={onToggleWalkie}
          className={`${baseBtn} h-11 w-11 ${
            settings.walkieMode
              ? 'border-[#d9822b] bg-[#36220e]/85 text-[#f2be7e]'
              : 'border-white/20 bg-[#080a0c]/65'
          }`}
        >
          <Radio className="h-4 w-4" />
        </button>

        <button
          type="button"
          aria-label="Inventar"
          onClick={onInventory}
          className={`${baseBtn} h-11 w-11 border-white/20 bg-[#080a0c]/65`}
        >
          <Backpack className="h-4 w-4" />
        </button>

        <button
          type="button"
          aria-label="Egilish"
          onClick={onCrouch}
          className={`${baseBtn} h-12 w-12 ${
            crouching
              ? 'border-[#d9822b] bg-[#36220e]/85 text-[#f2be7e]'
              : 'border-white/20 bg-[#080a0c]/65'
          }`}
        >
          <ChevronDown className="h-5 w-5" />
        </button>

        <button
          type="button"
          aria-label="Sakrash"
          onClick={onJump}
          className={`${baseBtn} h-12 w-12 border-white/20 bg-[#080a0c]/65`}
        >
          <ArrowUp className="h-5 w-5" />
        </button>

        <button
          type="button"
          aria-label="Fonar"
          onClick={onFlashlight}
          className={`${baseBtn} h-12 w-12 ${
            flashlightOn
              ? 'border-[#f2c94c] bg-[#3a3010]/85 text-[#ffe794]'
              : 'border-white/20 bg-[#080a0c]/65'
          }`}
        >
          <Flashlight className="h-5 w-5" />
        </button>

        <button
          type="button"
          aria-label="Ta'sir"
          onClick={onInteract}
          className={`${baseBtn} col-span-3 h-12 w-full rounded-lg font-display text-base font-semibold tracking-wider ${
            hasInteract
              ? 'border-[#d9822b] bg-[#d9822b]/90 text-[#080a0c]'
              : 'border-white/20 bg-[#080a0c]/65 text-white/60'
          }`}
        >
          <Hand className="mr-1.5 h-4 w-4" />
          ISHLATISH
        </button>
      </div>
    </div>
  );
};
