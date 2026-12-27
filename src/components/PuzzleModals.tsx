import React, { useState } from 'react';
import { X, FileText, Volume2, Zap, KeyRound, BatteryCharging, HeartPulse, Droplets, Package } from 'lucide-react';
import { InventoryItem, ItemKind } from '../shared/types';

export const WirePuzzleModal: React.FC<{
  generatorLabel: string;
  onComplete: () => void;
  onClose: () => void;
}> = ({ generatorLabel, onComplete, onClose }) => {
  const wires = [
    { id: 'red', label: 'QIZIL (+12V)', color: '#c43a31' },
    { id: 'amber', label: 'SARIQ (GND)', color: '#d9822b' },
    { id: 'blue', label: 'KO‘K (SIG)', color: '#3b82b8' },
    { id: 'green', label: 'YASHIL (AUX)', color: '#45a874' },
  ];
  const [rightOrder] = useState(() =>
    [...wires].sort(() => Math.random() - 0.5),
  );
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [connected, setConnected] = useState<string[]>([]);

  const handleRightClick = (id: string) => {
    if (!selectedLeft || connected.includes(id)) return;
    if (selectedLeft === id) {
      const next = [...connected, id];
      setConnected(next);
      setSelectedLeft(null);
      if (next.length === wires.length) {
        window.setTimeout(onComplete, 260);
      }
    } else {
      setSelectedLeft(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md border border-white/15 bg-[#101418] p-5 text-[#e5e2dc]">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#d9822b]" />
            <div>
              <h3 className="font-display text-xl font-semibold tracking-wide">
                Elektr simlarini ulang
              </h3>
              <p className="text-xs text-[#8c959e]">{generatorLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border border-white/15 text-[#8c959e] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-xs text-[#8c959e]">
          Chap tomondan rangni tanlab, o‘ng tomondagi mos klemmaga ulang.
        </p>

        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2.5">
            {wires.map((w) => {
              const done = connected.includes(w.id);
              const active = selectedLeft === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={done}
                  onClick={() => setSelectedLeft(w.id)}
                  className={`flex w-full items-center justify-between border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                    done
                      ? 'border-[#45a874] bg-[#163024] text-[#9de3be]'
                      : active
                        ? 'border-white bg-white/15'
                        : 'border-white/15 bg-[#161b20] hover:border-white/40'
                  }`}
                >
                  <span>{w.label}</span>
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: w.color }}
                  />
                </button>
              );
            })}
          </div>

          <div className="space-y-2.5">
            {rightOrder.map((w) => {
              const done = connected.includes(w.id);
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={done}
                  onClick={() => handleRightClick(w.id)}
                  className={`flex w-full items-center justify-between border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                    done
                      ? 'border-[#45a874] bg-[#163024] text-[#9de3be]'
                      : 'border-white/15 bg-[#161b20] hover:border-white/40'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: w.color }}
                  />
                  <span>{done ? 'ULANGAN' : 'KLEMMA'}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const KeypadModal: React.FC<{
  doorLabel: string;
  onSubmit: (code: string) => void;
  onClose: () => void;
}> = ({ doorLabel, onSubmit, onClose }) => {
  const [digits, setDigits] = useState('');

  const press = (d: string) => {
    if (digits.length < 4) setDigits((prev) => prev + d);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-xs border border-white/15 bg-[#101418] p-5 text-[#e5e2dc]">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#d9822b]" />
            <h3 className="font-display text-xl font-semibold tracking-wide">
              Xavfsizlik kodi
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border border-white/15 text-[#8c959e] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mb-3 text-xs text-[#8c959e]">{doorLabel}</p>

        <div className="mb-3 flex h-12 items-center justify-center border border-white/20 bg-[#080a0c] font-mono-num text-2xl tracking-[0.45em] text-[#f2be7e]">
          {digits.padEnd(4, '_')}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => press(n)}
              className="h-11 border border-white/15 bg-[#161b20] font-mono-num text-lg hover:bg-white/10"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setDigits('')}
            className="h-11 border border-white/15 bg-[#2a1715] text-xs font-medium text-[#e0938c]"
          >
            TOZA
          </button>
          <button
            type="button"
            onClick={() => press('0')}
            className="h-11 border border-white/15 bg-[#161b20] font-mono-num text-lg hover:bg-white/10"
          >
            0
          </button>
          <button
            type="button"
            disabled={digits.length !== 4}
            onClick={() => onSubmit(digits)}
            className="h-11 border border-[#d9822b] bg-[#d9822b] text-xs font-semibold text-[#080a0c] disabled:opacity-40"
          >
            OCHISH
          </button>
        </div>
      </div>
    </div>
  );
};

export const InventoryModal: React.FC<{
  items: InventoryItem[];
  onUse: (kind: ItemKind) => void;
  onClose: () => void;
}> = ({ items, onUse, onClose }) => {
  const usable: ItemKind[] = ['battery', 'medkit', 'water', 'ration'];
  const iconFor = (kind: ItemKind) => {
    if (kind === 'battery') return <BatteryCharging className="h-4 w-4 text-[#f2c94c]" />;
    if (kind === 'medkit') return <HeartPulse className="h-4 w-4 text-[#52c48c]" />;
    if (kind === 'water') return <Droplets className="h-4 w-4 text-[#62b0d9]" />;
    if (kind === 'key') return <KeyRound className="h-4 w-4 text-[#f2c94c]" />;
    return <Package className="h-4 w-4 text-[#d9822b]" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md border border-white/15 bg-[#101418] p-5 text-[#e5e2dc]">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="font-display text-2xl font-semibold tracking-wide">
            Inventar
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border border-white/15 text-[#8c959e] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#8c959e]">
            Inventaringiz bo‘sh. Atrofdan batareya, medkit, kalit va hujjatlar toping.
          </p>
        ) : (
          <div className="nf-scroll max-h-64 space-y-2 overflow-y-auto pr-1">
            {items.map((it) => (
              <div
                key={it.id}
                className="flex items-center justify-between border border-white/10 bg-[#151a1f] px-3 py-2.5"
              >
                <div className="flex items-center gap-3">
                  {iconFor(it.kind)}
                  <div>
                    <div className="text-sm font-medium">{it.label}</div>
                    <div className="font-mono-num text-xs text-[#8c959e]">
                      Soni: {it.quantity}
                    </div>
                  </div>
                </div>
                {usable.includes(it.kind) && (
                  <button
                    type="button"
                    onClick={() => onUse(it.kind)}
                    className="border border-[#d9822b] px-3 py-1.5 text-xs font-medium text-[#f2be7e] hover:bg-[#d9822b] hover:text-[#080a0c]"
                  >
                    Ishlatish
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const NoteModal: React.FC<{
  title: string;
  text: string;
  kind: 'document' | 'audio_tape';
  onClose: () => void;
}> = ({ title, text, kind, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
    <div className="w-full max-w-md border border-[#d9822b]/45 bg-[#101418] p-5 text-[#e5e2dc]">
      <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          {kind === 'audio_tape' ? (
            <Volume2 className="h-5 w-5 text-[#d9822b]" />
          ) : (
            <FileText className="h-5 w-5 text-[#d9822b]" />
          )}
          <h3 className="font-display text-xl font-semibold tracking-wide">
            {title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center border border-white/15 text-[#8c959e] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mb-5 font-mono-num text-sm leading-relaxed text-[#dfd5bc]">
        {text}
      </p>
      <button
        type="button"
        onClick={onClose}
        className="w-full border border-[#d9822b] bg-[#d9822b] py-2 text-xs font-semibold tracking-wider text-[#080a0c]"
      >
        YOPISH VA DAVOM ETISH
      </button>
    </div>
  </div>
);
