import React, { useState } from 'react';
import { Copy, Check, Send, Mic, MicOff, LogOut, Play } from 'lucide-react';
import { MAP_IMAGES } from '../game/mapAssets';
import { MAPS, MAP_ORDER } from '../shared/maps';
import { CHARACTERS, MapId, RoomStateSnapshot } from '../shared/types';

export interface ChatItem {
  id: string;
  senderName: string;
  text: string;
  isSystem?: boolean;
}

interface LobbyViewProps {
  room: RoomStateSnapshot;
  localPlayerId: string;
  micEnabled: boolean;
  chat: ChatItem[];
  onToggleReady: () => void;
  onStartGame: () => void;
  onSelectMap: (mapId: MapId) => void;
  onSelectCharacter: (charId: string) => void;
  onSendChat: (text: string) => void;
  onToggleMic: () => void;
  onLeave: () => void;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  room,
  localPlayerId,
  micEnabled,
  chat,
  onToggleReady,
  onStartGame,
  onSelectMap,
  onSelectCharacter,
  onSendChat,
  onToggleMic,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState('');

  const me = room.players.find((p) => p.id === localPlayerId);
  const isHost = Boolean(me?.isHost);
  const mapCfg = MAPS[room.mapId];

  const handleCopy = () => {
    void navigator.clipboard?.writeText(room.code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#080a0c]/92 p-4 sm:p-6">
      {/* Top Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-1.5 border border-white/15 px-3 py-1.5 text-xs text-[#8c959e] hover:border-white/40 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" /> Chiqish
          </button>
          <div>
            <div className="font-display text-2xl font-semibold tracking-wider text-[#e5e2dc]">
              LOBBY — {mapCfg.title}
            </div>
            <div className="text-xs text-[#8c959e]">
              {room.players.length}/4 tadqiqotchi ·{' '}
              {room.isPrivate ? 'Maxfiy xona' : 'Ochiq xona'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMic}
            className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-medium ${
              micEnabled
                ? 'border-[#52c48c] bg-[#143025] text-[#86e3b3]'
                : 'border-white/15 text-[#8c959e]'
            }`}
          >
            {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            Voice
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-2 border border-[#d9822b] bg-[#1c1610] px-4 py-2 font-mono-num text-sm tracking-[0.2em] text-[#f2be7e]"
          >
            #{room.code}
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main 4-slot grid + sidebar */}
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-3">
        {/* Left: 4 Player Slots */}
        <div className="flex flex-col gap-4 lg:col-span-2">
          <div className="grid grid-cols-2 gap-3">
            {[0, 1, 2, 3].map((slotIdx) => {
              const p = room.players[slotIdx];
              if (!p) {
                return (
                  <div
                    key={slotIdx}
                    className="flex h-36 flex-col items-center justify-center border border-dashed border-white/15 bg-[#0e1216] text-[#5e6873]"
                  >
                    <span className="font-display text-lg tracking-wider">
                      BO‘SH O‘RIN #{slotIdx + 1}
                    </span>
                    <span className="mt-1 text-xs">
                      Do‘stni kod bilan taklif qiling
                    </span>
                  </div>
                );
              }
              const charDef =
                CHARACTERS.find((c) => c.id === p.characterId) || CHARACTERS[0];
              return (
                <div
                  key={p.id}
                  className={`flex h-36 flex-col justify-between border p-4 ${
                    p.id === localPlayerId
                      ? 'border-[#d9822b] bg-[#16181c]'
                      : 'border-white/15 bg-[#12161b]'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-display text-xl font-semibold text-[#e5e2dc]">
                        {p.nickname}
                      </div>
                      <div className="text-xs text-[#8c959e]">
                        {charDef.name} · {charDef.role}
                      </div>
                    </div>
                    <span
                      className="h-3.5 w-3.5 rounded-sm"
                      style={{ backgroundColor: charDef.accentColor }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8c959e]">
                      {p.isHost ? 'XONA RAHBARI' : 'O‘YINCHI'}
                    </span>
                    <span
                      className={
                        p.ready ? 'font-semibold text-[#52c48c]' : 'text-[#d9822b]'
                      }
                    >
                      {p.ready ? 'TAYYOR' : 'KUTILMOQDA'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Character picker row */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CHARACTERS.map((c) => {
              const active = me?.characterId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCharacter(c.id)}
                  className={`border px-3 py-2 text-left text-xs ${
                    active
                      ? 'border-[#d9822b] bg-[#211a12] text-[#f2be7e]'
                      : 'border-white/10 bg-[#12161b] text-[#8c959e] hover:border-white/30'
                  }`}
                >
                  <div className="font-semibold text-[#e5e2dc]">{c.name}</div>
                  <div className="truncate text-[11px]">{c.role}</div>
                </button>
              );
            })}
          </div>

          {/* Map strip for host */}
          {isHost && (
            <div className="grid grid-cols-5 gap-2">
              {MAP_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectMap(id)}
                  className={`overflow-hidden border text-left ${
                    room.mapId === id
                      ? 'border-[#d9822b]'
                      : 'border-white/10 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={MAP_IMAGES[id]}
                    alt={MAPS[id].title}
                    referrerPolicy="no-referrer"
                    className="h-14 w-full object-cover"
                  />
                  <div className="truncate bg-[#101418] px-1.5 py-1 text-[10px]">
                    {MAPS[id].title}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Chat & Start controls */}
        <div className="flex min-h-0 flex-col border border-white/10 bg-[#0e1216] p-3">
          <div className="mb-2 border-b border-white/10 pb-2 text-xs text-[#8c959e]">
            Xona chati
          </div>
          <div className="nf-scroll flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {chat.map((c) => (
              <div
                key={c.id}
                className={c.isSystem ? 'text-[#d9822b]' : 'text-[#e5e2dc]'}
              >
                {!c.isSystem && (
                  <span className="font-semibold text-[#8cb8bf]">
                    {c.senderName}:{' '}
                  </span>
                )}
                {c.text}
              </div>
            ))}
          </div>
          <form
            className="mt-2 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              onSendChat(draft.trim());
              setDraft('');
            }}
          >
            <input
              value={draft}
              maxLength={140}
              placeholder="Xabar yozing..."
              onChange={(e) => setDraft(e.target.value)}
              className="flex-1 border border-white/15 bg-[#080a0c] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#d9822b]"
            />
            <button
              type="submit"
              className="flex h-8 w-8 items-center justify-center border border-[#d9822b] bg-[#d9822b] text-[#080a0c]"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-3 flex flex-col gap-2">
            {!isHost && (
              <button
                type="button"
                onClick={onToggleReady}
                className={`w-full border py-2.5 font-display text-lg font-semibold tracking-wider ${
                  me?.ready
                    ? 'border-[#52c48c] bg-[#163628] text-[#9de3be]'
                    : 'border-[#d9822b] bg-[#d9822b] text-[#080a0c]'
                }`}
              >
                {me?.ready ? 'TAYYOR (BEKOR QILISH)' : 'TAYYORMAN'}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                onClick={onStartGame}
                className="flex w-full items-center justify-center gap-2 border border-[#d9822b] bg-[#d9822b] py-3 font-display text-xl font-semibold tracking-wider text-[#080a0c] hover:bg-[#e5923d]"
              >
                <Play className="h-5 w-5" /> O‘YINNI BOSHLASH
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
