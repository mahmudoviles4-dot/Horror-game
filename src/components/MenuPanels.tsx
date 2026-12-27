import React, { useState } from 'react';
import {
  X,
  Download,
  RefreshCw,
  UserPlus,
  Trash2,
  Lock,
  Globe,
  Check,
} from 'lucide-react';
import { MAP_IMAGES } from '../game/mapAssets';
import { MAPS, MAP_ORDER } from '../shared/maps';
import {
  CHARACTERS,
  CharacterId,
  ControlSettings,
  GraphicsPreset,
  MapId,
  PlayerSaveData,
  PublicRoomSummary,
} from '../shared/types';
import { ConnectionStatus } from '../game/netClient';

export type MenuModalId =
  | null
  | 'create'
  | 'join'
  | 'friends'
  | 'character'
  | 'inventory'
  | 'maps'
  | 'settings'
  | 'credits';

interface MenuPanelsProps {
  activeModal: MenuModalId;
  saveData: PlayerSaveData;
  connStatus: ConnectionStatus;
  connError: string | null;
  publicRooms: PublicRoomSummary[];
  onClose: () => void;
  onUpdateSave: (patch: Partial<PlayerSaveData>) => void;
  onUpdateSettings: (patch: Partial<ControlSettings>) => void;
  onCreateRoom: (mapId: MapId, isPrivate: boolean) => void;
  onJoinRoom: (code: string) => void;
  onRefreshRooms: () => void;
}

export const MenuPanels: React.FC<MenuPanelsProps> = ({
  activeModal,
  saveData,
  connStatus,
  connError,
  publicRooms,
  onClose,
  onUpdateSave,
  onUpdateSettings,
  onCreateRoom,
  onJoinRoom,
  onRefreshRooms,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [selectedMap, setSelectedMap] = useState<MapId>(saveData.lastMapId);
  const [friendName, setFriendName] = useState('');

  if (!activeModal) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col border border-white/15 bg-[#101418] text-[#e5e2dc]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="font-display text-2xl font-semibold tracking-wider text-[#e5e2dc]">
            {activeModal === 'create' && 'XONA YARATISH'}
            {activeModal === 'join' && 'XONAGA QO‘SHILISH'}
            {activeModal === 'friends' && 'DO‘STLAR VA TAKLIF'}
            {activeModal === 'character' && 'TADQIQOTCHI TANLASH'}
            {activeModal === 'inventory' && 'OMBOR VA STATISTIKA'}
            {activeModal === 'maps' && 'XARITALAR (5 TA HUDUD)'}
            {activeModal === 'settings' && 'SOZLAMALAR VA BOSHQARUV'}
            {activeModal === 'credits' && 'LOYIHA HAQIDA VA YUKLAB OLISH'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center border border-white/15 text-[#8c959e] hover:border-white/40 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="nf-scroll flex-1 overflow-y-auto p-6">
          {/* Server status notice if offline */}
          {(activeModal === 'create' || activeModal === 'join') &&
            connStatus !== 'connected' && (
              <div className="mb-4 border border-[#b83227]/60 bg-[#2a1412] px-4 py-2.5 text-xs text-[#f0aba5]">
                {connStatus === 'connecting'
                  ? 'Multiplayer serverga ulanilmoqda...'
                  : connError ||
                    'Multiplayer server hozir ulanmagan. Server ishga tushganda avtomatik ulanadi.'}
              </div>
            )}

          {activeModal === 'create' && (
            <div className="space-y-5">
              <div>
                <label className="mb-1.5 block text-xs text-[#8c959e]">
                  Ismingiz (Nickname)
                </label>
                <input
                  value={saveData.nickname}
                  maxLength={18}
                  onChange={(e) => onUpdateSave({ nickname: e.target.value })}
                  className="w-full border border-white/15 bg-[#080a0c] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#d9822b]"
                />
              </div>

              <div>
                <span className="mb-2 block text-xs text-[#8c959e]">
                  Boshlang‘ich xarita
                </span>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {MAP_ORDER.map((id) => {
                    const m = MAPS[id];
                    const active = selectedMap === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedMap(id)}
                        className={`relative overflow-hidden border text-left transition-colors ${
                          active
                            ? 'border-[#d9822b]'
                            : 'border-white/10 hover:border-white/30'
                        }`}
                      >
                        <img
                          src={MAP_IMAGES[id]}
                          alt={m.title}
                          referrerPolicy="no-referrer"
                          className="h-20 w-full object-cover opacity-75"
                        />
                        <div className="bg-[#0b0e12] px-2.5 py-1.5">
                          <div className="truncate text-xs font-medium">
                            {m.number}. {m.title}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`flex flex-1 items-center justify-center gap-2 border py-2.5 text-xs font-medium ${
                    !isPrivate
                      ? 'border-[#d9822b] bg-[#d9822b]/15 text-[#f2be7e]'
                      : 'border-white/15 text-[#8c959e]'
                  }`}
                >
                  <Globe className="h-4 w-4" /> Ochiq xona
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={`flex flex-1 items-center justify-center gap-2 border py-2.5 text-xs font-medium ${
                    isPrivate
                      ? 'border-[#d9822b] bg-[#d9822b]/15 text-[#f2be7e]'
                      : 'border-white/15 text-[#8c959e]'
                  }`}
                >
                  <Lock className="h-4 w-4" /> Maxfiy (Private)
                </button>
              </div>

              <button
                type="button"
                onClick={() => onCreateRoom(selectedMap, isPrivate)}
                className="w-full border border-[#d9822b] bg-[#d9822b] py-3 font-display text-lg font-semibold tracking-wider text-[#080a0c] hover:bg-[#e5923d]"
              >
                XONA YARATISH (4 O‘YINCHI)
              </button>
            </div>
          )}

          {activeModal === 'join' && (
            <div className="space-y-6">
              <div>
                <label className="mb-1.5 block text-xs text-[#8c959e]">
                  Ismingiz (Nickname)
                </label>
                <input
                  value={saveData.nickname}
                  maxLength={18}
                  onChange={(e) => onUpdateSave({ nickname: e.target.value })}
                  className="mb-4 w-full border border-white/15 bg-[#080a0c] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#d9822b]"
                />
                <label className="mb-1.5 block text-xs text-[#8c959e]">
                  6 xonali xona kodi
                </label>
                <div className="flex gap-2">
                  <input
                    value={joinCode}
                    maxLength={6}
                    placeholder="123456"
                    onChange={(e) =>
                      setJoinCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                    }
                    className="flex-1 border border-white/15 bg-[#080a0c] px-4 py-2.5 font-mono-num text-lg tracking-[0.25em] text-white outline-none focus:border-[#d9822b]"
                  />
                  <button
                    type="button"
                    disabled={joinCode.length !== 6}
                    onClick={() => onJoinRoom(joinCode)}
                    className="border border-[#d9822b] bg-[#d9822b] px-6 font-display text-base font-semibold tracking-wider text-[#080a0c] disabled:opacity-40"
                  >
                    KIRISH
                  </button>
                </div>
              </div>

              <div className="border-t border-white/10 pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs text-[#8c959e]">
                    Ochiq online xonalar
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshRooms}
                    className="flex items-center gap-1.5 border border-white/15 px-3 py-1 text-xs text-[#e5e2dc] hover:border-[#d9822b]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Yangilash
                  </button>
                </div>

                {publicRooms.length === 0 ? (
                  <p className="border border-white/10 bg-[#0b0e12] py-6 text-center text-xs text-[#8c959e]">
                    Hozircha ochiq xonalar yo‘q. Yangi xona yarating va do‘stlarga 6 xonali kodni yuboring.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {publicRooms.map((r) => (
                      <div
                        key={r.code}
                        className="flex items-center justify-between border border-white/10 bg-[#151a1f] px-4 py-3"
                      >
                        <div>
                          <div className="text-sm font-medium">
                            {MAPS[r.mapId].title}{' '}
                            <span className="font-mono-num text-[#d9822b]">
                              #{r.code}
                            </span>
                          </div>
                          <div className="text-xs text-[#8c959e]">
                            Host: {r.hostName} · {r.playerCount}/{r.maxPlayers} o‘yinchi
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJoinRoom(r.code)}
                          className="border border-[#d9822b] px-4 py-1.5 text-xs font-medium text-[#f2be7e] hover:bg-[#d9822b] hover:text-[#080a0c]"
                        >
                          Qo‘shilish
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeModal === 'friends' && (
            <div className="space-y-5">
              <div className="flex gap-2">
                <input
                  value={friendName}
                  placeholder="Do‘stingiz nickname'i"
                  onChange={(e) => setFriendName(e.target.value)}
                  className="flex-1 border border-white/15 bg-[#080a0c] px-3.5 py-2 text-sm text-white outline-none focus:border-[#d9822b]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = friendName.trim();
                    if (!clean || saveData.friends.includes(clean)) return;
                    onUpdateSave({ friends: [...saveData.friends, clean] });
                    setFriendName('');
                  }}
                  className="flex items-center gap-1.5 border border-[#d9822b] bg-[#d9822b] px-4 text-xs font-semibold text-[#080a0c]"
                >
                  <UserPlus className="h-4 w-4" /> Qo‘shish
                </button>
              </div>
              {saveData.friends.length === 0 ? (
                <p className="border border-white/10 bg-[#0b0e12] py-8 text-center text-xs text-[#8c959e]">
                  Do‘stlar ro‘yxati bo‘sh. Do‘stingizni qo‘shing va xona kodini ulashib birga o‘ynang.
                </p>
              ) : (
                <div className="space-y-2">
                  {saveData.friends.map((f) => (
                    <div
                      key={f}
                      className="flex items-center justify-between border border-white/10 bg-[#151a1f] px-4 py-2.5"
                    >
                      <span className="text-sm font-medium">{f}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSave({
                            friends: saveData.friends.filter((n) => n !== f),
                          })
                        }
                        className="text-[#8c959e] hover:text-[#e06c64]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeModal === 'character' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {CHARACTERS.map((c) => {
                const selected = saveData.characterId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdateSave({ characterId: c.id as CharacterId })}
                    className={`border p-4 text-left transition-colors ${
                      selected
                        ? 'border-[#d9822b] bg-[#1a1814]'
                        : 'border-white/10 bg-[#14181d] hover:border-white/30'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-2.5">
                        <span
                          className="h-4 w-4 rounded-sm"
                          style={{ backgroundColor: c.accentColor }}
                        />
                        <span className="font-display text-xl font-semibold">
                          {c.name}
                        </span>
                      </span>
                      {selected && <Check className="h-4 w-4 text-[#d9822b]" />}
                    </div>
                    <div className="mb-1.5 text-xs text-[#d9822b]">{c.role}</div>
                    <p className="mb-2 text-xs text-[#8c959e]">{c.description}</p>
                    <div className="border-t border-white/10 pt-2 text-xs text-[#e5e2dc]">
                      {c.perk}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {activeModal === 'inventory' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="border border-white/10 bg-[#14181d] p-4">
                  <div className="font-mono-num text-2xl font-semibold text-[#e5e2dc]">
                    {saveData.matchesPlayed}
                  </div>
                  <div className="text-xs text-[#8c959e]">O‘yinlar</div>
                </div>
                <div className="border border-white/10 bg-[#14181d] p-4">
                  <div className="font-mono-num text-2xl font-semibold text-[#52c48c]">
                    {saveData.escapes}
                  </div>
                  <div className="text-xs text-[#8c959e]">Tirik chiqishlar</div>
                </div>
                <div className="border border-white/10 bg-[#14181d] p-4">
                  <div className="font-mono-num text-2xl font-semibold text-[#d9822b]">
                    {saveData.documentsCollected}
                  </div>
                  <div className="text-xs text-[#8c959e]">Hujjatlar</div>
                </div>
              </div>
              <p className="border border-white/10 bg-[#0b0e12] p-4 text-xs leading-relaxed text-[#8c959e]">
                O‘yin davomida har bir o‘yinchining alohida inventari bo‘ladi: fonar batareyasi, medkit, suv, oziq-ovqat, kalitlar, sig‘im (Fuse), maxfiy hujjatlar va 1998-yil audio yozuvlari.
              </p>
            </div>
          )}

          {activeModal === 'maps' && (
            <div className="space-y-3">
              {MAP_ORDER.map((id) => {
                const m = MAPS[id];
                const selected = saveData.lastMapId === id;
                return (
                  <div
                    key={id}
                    className={`flex flex-col overflow-hidden border sm:flex-row ${
                      selected ? 'border-[#d9822b]' : 'border-white/10'
                    }`}
                  >
                    <img
                      src={MAP_IMAGES[id]}
                      alt={m.title}
                      referrerPolicy="no-referrer"
                      className="h-36 w-full object-cover sm:h-auto sm:w-52"
                    />
                    <div className="flex flex-1 flex-col justify-between bg-[#14181d] p-4">
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <h3 className="font-display text-xl font-semibold">
                            {m.number}. {m.title}
                          </h3>
                          <span className="text-xs text-[#d9822b]">
                            {m.difficulty}
                          </span>
                        </div>
                        <p className="mb-2 text-xs leading-relaxed text-[#8c959e]">
                          {m.description}
                        </p>
                        <div className="text-xs text-[#b5bdc4]">
                          Maxluqlar: {m.monsterLabel}
                        </div>
                      </div>
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateSave({ lastMapId: id });
                            onClose();
                          }}
                          className={`border px-4 py-1.5 text-xs font-medium ${
                            selected
                              ? 'border-[#d9822b] bg-[#d9822b] text-[#080a0c]'
                              : 'border-white/20 text-[#e5e2dc] hover:border-[#d9822b]'
                          }`}
                        >
                          {selected ? 'Tanlangan' : 'Tanlash'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeModal === 'settings' && (
            <div className="space-y-5">
              <div>
                <div className="mb-2 text-xs text-[#8c959e]">Grafika sifati</div>
                <div className="grid grid-cols-4 gap-2">
                  {(['LOW', 'MEDIUM', 'HIGH', 'ULTRA'] as GraphicsPreset[]).map(
                    (preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onUpdateSettings({ graphics: preset })}
                        className={`border py-2 text-xs font-semibold ${
                          saveData.settings.graphics === preset
                            ? 'border-[#d9822b] bg-[#d9822b] text-[#080a0c]'
                            : 'border-white/15 bg-[#14181d] text-[#8c959e]'
                        }`}
                      >
                        {preset}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 flex justify-between text-[#8c959e]">
                    <span>Kamera sezgirligi</span>
                    <span className="font-mono-num text-white">
                      {saveData.settings.sensitivity.toFixed(1)}x
                    </span>
                  </span>
                  <input
                    type="range"
                    min="0.3"
                    max="2.5"
                    step="0.1"
                    value={saveData.settings.sensitivity}
                    onChange={(e) =>
                      onUpdateSettings({ sensitivity: Number(e.target.value) })
                    }
                    className="w-full accent-[#d9822b]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 flex justify-between text-[#8c959e]">
                    <span>Tugmalar o‘lchami (Mobil)</span>
                    <span className="font-mono-num text-white">
                      {Math.round(saveData.settings.buttonScale * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min="0.75"
                    max="1.3"
                    step="0.05"
                    value={saveData.settings.buttonScale}
                    onChange={(e) =>
                      onUpdateSettings({ buttonScale: Number(e.target.value) })
                    }
                    className="w-full accent-[#d9822b]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 flex justify-between text-[#8c959e]">
                    <span>Ovoz balandligi</span>
                    <span className="font-mono-num text-white">
                      {Math.round(saveData.settings.masterVolume * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={saveData.settings.masterVolume}
                    onChange={(e) =>
                      onUpdateSettings({ masterVolume: Number(e.target.value) })
                    }
                    className="w-full accent-[#d9822b]"
                  />
                </label>

                <label className="block text-xs">
                  <span className="mb-1 flex justify-between text-[#8c959e]">
                    <span>Voice Chat ovozi</span>
                    <span className="font-mono-num text-white">
                      {Math.round(saveData.settings.voiceVolume * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={saveData.settings.voiceVolume}
                    onChange={(e) =>
                      onUpdateSettings({ voiceVolume: Number(e.target.value) })
                    }
                    className="w-full accent-[#d9822b]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[
                  { key: 'gyroscope', label: 'Gyroscope' },
                  { key: 'vibration', label: 'Vibratsiya' },
                  { key: 'autoRun', label: 'Auto-run' },
                  { key: 'leftHanded', label: 'Chap qo‘l joylashuv' },
                  { key: 'invertY', label: 'Invert Y' },
                  { key: 'showFps', label: 'FPS ko‘rsatish' },
                  { key: 'muted', label: 'Ovozni o‘chirish' },
                  { key: 'walkieMode', label: 'Walkie-talkie' },
                ].map((opt) => {
                  const val = saveData.settings[opt.key as keyof ControlSettings] as boolean;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ [opt.key]: !val } as Partial<ControlSettings>)
                      }
                      className={`border px-3 py-2 text-xs font-medium ${
                        val
                          ? 'border-[#d9822b] bg-[#d9822b]/18 text-[#f2be7e]'
                          : 'border-white/15 bg-[#14181d] text-[#8c959e]'
                      }`}
                    >
                      {opt.label}: {val ? 'ON' : 'OFF'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeModal === 'credits' && (
            <div className="space-y-4">
              <div className="border border-white/10 bg-[#14181d] p-4">
                <h3 className="font-display text-xl font-semibold text-[#d9822b]">
                  NIGHTFALL: OXIRGI SIGNAL
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#b5bdc4]">
                  1998-yilda yopilgan maxfiy tadqiqot markazidagi voqealar asosida yaratilgan 4 kishilik 3D online multiplayer horror survival o‘yini.
                </p>
                <div className="mt-3 text-xs text-[#8c959e]">
                  Texnologiyalar: Three.js WebGL PBR · GLTF/GLB Skinned 3D Modellar · Node.js + WebSocket Authoritative Server · WebRTC Proximity Voice Chat · Procedural 3D Spatial Audio.
                </div>
                <div className="mt-2 text-xs text-[#6f7882]">
                  3D modellar va teksturalar: Three.js (MIT — Soldier), Quaternius (CC0 — Houses, Buildings, Survival, Nature, Modular Sci-Fi, Dungeon, Interior, Spider), Grab3D / OpenGameArt (CC0 — maxluqlar), Khronos (CesiumMilkTruck), Poly Haven (CC0 — 1K fotoskanerlangan PBR teksturalar va tungi HDRI).
                </div>
              </div>

              <a
                href="/api/download-project"
                download="nightfall-oxirgi-signal.zip"
                className="flex w-full items-center justify-center gap-2 border border-[#d9822b] bg-[#d9822b] py-3 font-display text-lg font-semibold tracking-wider text-[#080a0c] hover:bg-[#e5923d]"
              >
                <Download className="h-5 w-5" />
                LOYIHANI ZIP QILIB YUKLAB OLISH
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
