import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Flashlight,
  Mic,
  MicOff,
  Pause,
  Radio,
  RotateCw,
  Settings,
  Volume2,
  VolumeX,
  Droplets,
  Heart,
  Zap,
} from 'lucide-react';
import { LobbyView, ChatItem } from './components/LobbyView';
import { MenuModalId, MenuPanels } from './components/MenuPanels';
import { MobileControls } from './components/MobileControls';
import {
  InventoryModal,
  KeypadModal,
  NoteModal,
  WirePuzzleModal,
} from './components/PuzzleModals';
import { ConnectionStatus, MultiplayerClient } from './game/netClient';
import { HudSnapshot, NightfallEngine } from './game/NightfallEngine';
import { loadSaveData, persistSaveData } from './game/saveSystem';
import { ProximityVoiceChat } from './game/voiceChat';
import { MAPS } from './shared/maps';
import {
  CHARACTERS,
  CharacterId,
  ControlSettings,
  ItemKind,
  MapId,
  PlayerSaveData,
  PublicRoomSummary,
  RoomStateSnapshot,
} from './shared/types';

const INITIAL_HUD: HudSnapshot = {
  fps: 60,
  interactPrompt: null,
  interactAction: null,
  localX: 0,
  localY: 0,
  localZ: 30,
  localYaw: 0,
  localPitch: 0,
  battery: 100,
  stamina: 100,
  flashlightOn: true,
  crouching: false,
  sprinting: false,
  dangerLevel: 0,
  noiseLevel: 0,
  pointerLocked: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NightfallEngine | null>(null);
  const netRef = useRef<MultiplayerClient | null>(null);
  const voiceRef = useRef<ProximityVoiceChat | null>(null);
  const roomRef = useRef<RoomStateSnapshot | null>(null);
  const localIdRef = useRef<string>('');
  const pendingQuickStartRef = useRef(false);

  const [saveData, setSaveData] = useState<PlayerSaveData>(() => loadSaveData());
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('disconnected');
  const [connError, setConnError] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [activeModal, setActiveModal] = useState<MenuModalId>(null);

  const [room, setRoom] = useState<RoomStateSnapshot | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState('');
  const [chat, setChat] = useState<ChatItem[]>([]);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  const [toast, setToast] = useState<string | null>(null);
  const [scareFlash, setScareFlash] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [showInventory, setShowInventory] = useState(false);
  const [wireTarget, setWireTarget] = useState<{ id: string; label: string } | null>(null);
  const [keypadTarget, setKeypadTarget] = useState<{ id: string; label: string } | null>(null);
  const [notePopup, setNotePopup] = useState<{
    title: string;
    text: string;
    kind: 'document' | 'audio_tape';
  } | null>(null);

  const showToast = useCallback((msg: string, ms = 3200) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, ms);
  }, []);

  const updateSave = useCallback((patch: Partial<PlayerSaveData>) => {
    setSaveData((prev) => {
      const next = { ...prev, ...patch };
      persistSaveData(next);
      return next;
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<ControlSettings>) => {
    setSaveData((prev) => {
      const settings = { ...prev.settings, ...patch };
      const next = { ...prev, settings };
      persistSaveData(next);
      engineRef.current?.applyGraphicsPreset(settings);
      voiceRef.current?.setOptions(
        settings.micEnabled,
        settings.walkieMode,
        settings.voiceVolume,
      );
      return next;
    });
  }, []);

  // Keep refs updated
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    localIdRef.current = localPlayerId;
  }, [localPlayerId]);

  // Trigger map preview on menu when player changes selected map
  useEffect(() => {
    if (!room) {
      engineRef.current?.loadMap(saveData.lastMapId);
    }
  }, [saveData.lastMapId, room]);

  // Mount isolated 3D WebGL Engine & real WebSocket Multiplayer client ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const net = new MultiplayerClient();
    const voice = new ProximityVoiceChat(net);
    netRef.current = net;
    voiceRef.current = voice;

    const engine = new NightfallEngine(container, saveData.settings, {
      onHudUpdate: (snap) => {
        setHud(snap);
        const curRoom = roomRef.current;
        if (curRoom && curRoom.phase === 'playing') {
          voice.updateProximityVolumes(
            { x: snap.localX, z: snap.localZ },
            curRoom.players,
          );
        }
      },
      onSendInput: (payload) => {
        if (roomRef.current?.phase === 'playing') {
          net.send({ type: 'player_input', ...payload });
        }
      },
      onFlashlightToggle: () => {},
      onPointerLockChange: () => {},
    });
    engineRef.current = engine;
    engine.loadMap(saveData.lastMapId);

    net.onStatusChange = (status, detail) => {
      setConnStatus(status);
      if (detail) setConnError(detail);
      else if (status === 'connected') setConnError(null);
    };

    net.onMessage = (msg) => {
      if (msg.type === 'welcome') {
        setLocalPlayerId(msg.playerId);
        localIdRef.current = msg.playerId;
        voice.setLocalPlayerId(msg.playerId);
        setRoom(msg.room);
        roomRef.current = msg.room;
        setActiveModal(null);
        setChat([]);
        engine.applyRoomState(msg.room);
        voice.syncPeers(msg.room.players);

        if (pendingQuickStartRef.current) {
          pendingQuickStartRef.current = false;
          net.send({ type: 'start_game' });
        }
        return;
      }

      if (msg.type === 'room_list') {
        setPublicRooms(msg.rooms);
        return;
      }

      if (msg.type === 'state') {
        const prevPhase = roomRef.current?.phase;
        setRoom(msg.room);
        roomRef.current = msg.room;
        engine.applyRoomState(msg.room);
        voice.syncPeers(msg.room.players);

        if (msg.room.phase === 'playing' && prevPhase !== 'playing') {
          engine.setMode('playing', localIdRef.current);
          setPaused(false);
          setShowInventory(false);
          setWireTarget(null);
          setKeypadTarget(null);
          setSaveData((prev) => {
            const next = { ...prev, matchesPlayed: prev.matchesPlayed + 1 };
            persistSaveData(next);
            return next;
          });
        } else if (msg.room.phase !== 'playing' && prevPhase === 'playing') {
          engine.setMode('menu');
          engine.exitPointerLock();
          if (msg.room.phase === 'victory') {
            const me = msg.room.players.find((p) => p.id === localIdRef.current);
            if (me?.escaped) {
              setSaveData((prev) => {
                const next = { ...prev, escapes: prev.escapes + 1 };
                persistSaveData(next);
                return next;
              });
            }
          }
        }
        return;
      }

      if (msg.type === 'chat') {
        setChat((prev) => [
          ...prev.slice(-60),
          {
            id: msg.id,
            senderName: msg.senderName,
            text: msg.text,
            isSystem: msg.isSystem,
          },
        ]);
        return;
      }

      if (msg.type === 'scary_event') {
        engine.handleScaryEvent(msg.event);
        if (msg.event.kind === 'jumpscare') {
          setScareFlash(msg.event.message || 'MAXLUQ HUJUM QILDI!');
          window.setTimeout(() => setScareFlash(null), 950);
        } else if (msg.event.message) {
          showToast(msg.event.message, 3600);
        }
        return;
      }

      if (msg.type === 'note_unlocked') {
        engine.audio.playPickup();
        setNotePopup({ title: msg.title, text: msg.text, kind: msg.kind });
        setSaveData((prev) => {
          const next = {
            ...prev,
            documentsCollected: prev.documentsCollected + 1,
          };
          persistSaveData(next);
          return next;
        });
        return;
      }

      if (msg.type === 'webrtc_signal') {
        void voice.handleSignal(msg.fromPlayerId, msg.signal);
        return;
      }

      if (msg.type === 'error') {
        showToast(msg.message, 3800);
        setConnError(msg.message);
      }
    };

    void net.connect();

    return () => {
      voice.dispose();
      net.disconnect();
      engine.dispose();
      engineRef.current = null;
      netRef.current = null;
      voiceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Interaction action dispatcher (works for both [E] key and mobile button!)
  const triggerInteract = useCallback(() => {
    const action = hud.interactAction;
    if (!action || !netRef.current) return;
    engineRef.current?.audio.unlock();

    if (action.kind === 'pickup') {
      netRef.current.send({ type: 'pickup_item', itemId: action.id });
      engineRef.current?.audio.playPickup();
    } else if (action.kind === 'door') {
      if (action.isExit && action.locked) {
        setKeypadTarget({ id: action.id, label: action.label });
      } else {
        netRef.current.send({ type: 'interact_door', doorId: action.id });
        engineRef.current?.audio.playDoorCreak();
      }
    } else if (action.kind === 'generator') {
      if (action.requiresFuse && !action.fuseInserted) {
        netRef.current.send({
          type: 'interact_generator',
          generatorId: action.id,
          action: 'fuse',
        });
      } else if (!action.wireSolved) {
        setWireTarget({ id: action.id, label: action.label });
      } else {
        netRef.current.send({
          type: 'interact_generator',
          generatorId: action.id,
          action: 'repair_tick',
        });
        engineRef.current?.audio.playGeneratorStart();
      }
    } else if (action.kind === 'terminal') {
      netRef.current.send({ type: 'activate_terminal', terminalId: action.id });
    } else if (action.kind === 'dual_switch') {
      netRef.current.send({ type: 'press_dual_switch', slot: action.slot });
    } else if (action.kind === 'revive') {
      netRef.current.send({
        type: 'revive_player',
        targetPlayerId: action.playerId,
      });
    }
  }, [hud.interactAction]);

  // Global keyboard shortcuts during play
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (room?.phase !== 'playing') return;
      if (e.code === 'KeyE') {
        triggerInteract();
      } else if (e.code === 'KeyI' || e.code === 'Tab') {
        e.preventDefault();
        setShowInventory((v) => !v);
      } else if (e.code === 'Escape') {
        setWireTarget(null);
        setKeypadTarget(null);
        setNotePopup(null);
        setShowInventory(false);
        setPaused((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [room?.phase, triggerInteract]);

  const handleCreateRoom = async (mapId: MapId, isPrivate: boolean) => {
    const net = netRef.current;
    if (!net) return;
    const ok = await net.connect();
    if (!ok) {
      showToast('Multiplayer serverga ulanib bo‘lmadi!');
      return;
    }
    updateSave({ lastMapId: mapId });
    net.send({
      type: 'create_room',
      nickname: saveData.nickname,
      characterId: saveData.characterId,
      mapId,
      isPrivate,
    });
  };

  const handleQuickPlay = async () => {
    engineRef.current?.audio.unlock();
    pendingQuickStartRef.current = true;
    await handleCreateRoom(saveData.lastMapId, true);
  };

  const handleJoinRoom = async (code: string) => {
    const net = netRef.current;
    if (!net) return;
    const ok = await net.connect();
    if (!ok) {
      showToast('Multiplayer serverga ulanib bo‘lmadi!');
      return;
    }
    net.send({
      type: 'join_room',
      code,
      nickname: saveData.nickname,
      characterId: saveData.characterId,
    });
  };

  const handleRefreshRooms = async () => {
    const net = netRef.current;
    if (!net) return;
    const ok = await net.connect();
    if (ok) net.send({ type: 'list_rooms' });
  };

  const handleLeaveRoom = () => {
    netRef.current?.send({ type: 'leave_room' });
    setRoom(null);
    roomRef.current = null;
    setPaused(false);
    setShowInventory(false);
    engineRef.current?.setMode('menu');
    engineRef.current?.exitPointerLock();
  };

  const me = room?.players.find((p) => p.id === localPlayerId);
  const currentMapCfg = MAPS[room?.mapId || saveData.lastMapId];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#080a0c] text-[#e5e2dc]">
      {/* Isolated full-viewport 3D WebGL canvas */}
      <div
        ref={mountRef}
        className="fixed inset-0 z-0 h-full w-full"
        onDoubleClick={() => {
          if (room?.phase === 'playing' && !paused && !showInventory && !wireTarget && !keypadTarget && !notePopup) {
            engineRef.current?.requestPointerLock();
          }
        }}
      />

      {/* Subtle atmospheric vignette & grain (no backdrop-filter) */}
      <div className="pointer-events-none fixed inset-0 z-10 nf-vignette nf-film-grain" />

      {/* Danger blood vignette when monster is close */}
      {room?.phase === 'playing' && hud.dangerLevel > 0.25 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 nf-blood-vignette transition-opacity duration-200"
          style={{ opacity: Math.min(0.85, (hud.dangerLevel - 0.2) * 1.1) }}
        />
      )}

      {/* Portrait mobile rotation guard */}
      <div className="nf-portrait-guard fixed inset-0 z-50 flex-col items-center justify-center bg-[#080a0c]/95 p-6 text-center">
        <RotateCw className="mb-3 h-10 w-10 text-[#d9822b]" />
        <h2 className="font-display text-2xl font-semibold tracking-wider">
          EKRANNI GORIZONTAL (LANDSCAPE) QILING
        </h2>
        <p className="mt-2 max-w-xs text-xs text-[#8c959e]">
          NIGHTFALL: OXIRGI SIGNAL telefonlarda gorizontal ko‘rinishda qulay va to‘liq ishlaydi.
        </p>
      </div>

      {/* ========================= TITLE SCREEN ========================= */}
      {!room && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#080a0c]/92 via-[#080a0c]/58 to-transparent p-6 sm:p-10">
          {/* Top quiet header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 text-xs text-[#8c959e]">
              <span>1998-YIL MAXFIY ARXIV</span>
              <span aria-hidden="true">·</span>
              <span>{currentMapCfg.title}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  connStatus === 'connected' ? 'text-[#52c48c]' : 'text-[#d9822b]'
                }
              >
                {connStatus === 'connected'
                  ? 'Server ulangan'
                  : connStatus === 'connecting'
                    ? 'Ulanilmoqda...'
                    : 'Server offline'}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                updateSettings({ muted: !saveData.settings.muted })
              }
              className="pointer-events-auto flex h-9 w-9 items-center justify-center border border-white/15 bg-[#080a0c]/60 text-[#e5e2dc] hover:border-[#d9822b]"
            >
              {saveData.settings.muted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Center-left bespoke SVG lockup & primary menu buttons */}
          <div className="my-auto max-w-xl">
            <svg
              viewBox="0 0 540 120"
              className="mb-3 w-full max-w-[440px]"
              aria-label="NIGHTFALL: OXIRGI SIGNAL"
            >
              <line x1="0" y1="8" x2="110" y2="8" stroke="#d9822b" strokeWidth="2.5" />
              <text
                x="0"
                y="72"
                fill="#e5e2dc"
                fontFamily="Barlow Condensed, sans-serif"
                fontWeight="700"
                fontSize="76"
                letterSpacing="6"
              >
                NIGHTFALL
              </text>
              <text
                x="2"
                y="104"
                fill="#d9822b"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight="500"
                fontSize="18"
                letterSpacing="7"
              >
                OXIRGI SIGNAL
              </text>
            </svg>

            <p className="mb-6 max-w-md text-xs leading-relaxed text-[#b5bdc4] sm:text-sm">
              1998-yilda yopilgan tadqiqot markazidan uzilgan so‘nggi aloqa. 4 kishilik guruh bilan kiring, generatorlarni yoqing va tirik chiqing.
            </p>

            {/* Primary CTA + Full Horror Menu Grid */}
            <div className="pointer-events-auto flex flex-col gap-3">
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleQuickPlay()}
                  className="border border-[#d9822b] bg-[#d9822b] px-9 py-3 font-display text-2xl font-bold tracking-widest text-[#080a0c] transition-colors hover:bg-[#e5923d]"
                >
                  PLAY
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('create')}
                  className="border border-white/25 bg-[#0f1318]/85 px-5 py-3 font-display text-lg font-semibold tracking-wider text-[#e5e2dc] hover:border-[#d9822b]"
                >
                  CREATE ROOM
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleRefreshRooms();
                    setActiveModal('join');
                  }}
                  className="border border-white/25 bg-[#0f1318]/85 px-5 py-3 font-display text-lg font-semibold tracking-wider text-[#e5e2dc] hover:border-[#d9822b]"
                >
                  JOIN ROOM
                </button>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-xs font-medium tracking-wider text-[#b5bdc4]">
                <button
                  type="button"
                  onClick={() => setActiveModal('friends')}
                  className="hover:text-[#d9822b]"
                >
                  FRIENDS
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('character')}
                  className="hover:text-[#d9822b]"
                >
                  CHARACTER
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('inventory')}
                  className="hover:text-[#d9822b]"
                >
                  INVENTORY
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('maps')}
                  className="hover:text-[#d9822b]"
                >
                  MAP SELECTION
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('settings')}
                  className="hover:text-[#d9822b]"
                >
                  SETTINGS
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('credits')}
                  className="hover:text-[#d9822b]"
                >
                  CREDITS
                </button>
              </div>
            </div>
          </div>

          {/* Flat control-hint line */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8c959e]">
            <span>
              WASD Harakat · Shift Yugurish · C Egilish · F Fonar · E Ta’sir · Space Sakrash · Esc Pauza
            </span>
            <span>
              {CHARACTERS.find((c) => c.id === saveData.characterId)?.name} · {saveData.nickname}
            </span>
          </div>
        </div>
      )}

      {/* Menu Sub-Panels */}
      <MenuPanels
        activeModal={activeModal}
        saveData={saveData}
        connStatus={connStatus}
        connError={connError}
        publicRooms={publicRooms}
        onClose={() => setActiveModal(null)}
        onUpdateSave={updateSave}
        onUpdateSettings={updateSettings}
        onCreateRoom={(mId, priv) => void handleCreateRoom(mId, priv)}
        onJoinRoom={(code) => void handleJoinRoom(code)}
        onRefreshRooms={() => void handleRefreshRooms()}
      />

      {/* ========================= 4-PLAYER LOBBY ========================= */}
      {room && room.phase === 'lobby' && (
        <LobbyView
          room={room}
          localPlayerId={localPlayerId}
          micEnabled={saveData.settings.micEnabled}
          chat={chat}
          onToggleReady={() =>
            netRef.current?.send({ type: 'set_ready', ready: !me?.ready })
          }
          onStartGame={() => netRef.current?.send({ type: 'start_game' })}
          onSelectMap={(mapId) =>
            netRef.current?.send({ type: 'select_map', mapId })
          }
          onSelectCharacter={(charId) => {
            updateSave({ characterId: charId as CharacterId });
            netRef.current?.send({
              type: 'select_character',
              characterId: charId as CharacterId,
            });
          }}
          onSendChat={(text) =>
            netRef.current?.send({ type: 'chat_message', text })
          }
          onToggleMic={() => {
            const next = !saveData.settings.micEnabled;
            updateSettings({ micEnabled: next });
            engineRef.current?.setSpeaking(next);
          }}
          onLeave={handleLeaveRoom}
        />
      )}

      {/* ========================= ACTIVE GAME HUD ========================= */}
      {room && room.phase === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
          {/* Top HUD row */}
          <div className="flex items-start justify-between gap-4">
            {/* Vitals cluster */}
            <div className="w-48 space-y-1.5 border border-white/10 bg-[#080a0c]/75 p-2.5">
              <div className="flex items-center gap-2 text-xs">
                <Heart className="h-3.5 w-3.5 text-[#c4453c]" />
                <div className="h-1.5 flex-1 bg-white/10">
                  <div
                    className="h-full bg-[#c4453c]"
                    style={{ width: `${me?.health ?? 100}%` }}
                  />
                </div>
                <span className="w-7 text-right font-mono-num text-[11px]">
                  {me?.health ?? 100}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <Zap className="h-3.5 w-3.5 text-[#52c48c]" />
                <div className="h-1.5 flex-1 bg-white/10">
                  <div
                    className="h-full bg-[#52c48c]"
                    style={{ width: `${hud.stamina}%` }}
                  />
                </div>
                <span className="w-7 text-right font-mono-num text-[11px]">
                  {hud.stamina}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <Flashlight className="h-3.5 w-3.5 text-[#f2c94c]" />
                <div className="h-1.5 flex-1 bg-white/10">
                  <div
                    className="h-full bg-[#f2c94c]"
                    style={{ width: `${hud.battery}%` }}
                  />
                </div>
                <span className="w-7 text-right font-mono-num text-[11px]">
                  {hud.battery}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <Droplets className="h-3.5 w-3.5 text-[#62b0d9]" />
                <div className="h-1.5 flex-1 bg-white/10">
                  <div
                    className="h-full bg-[#62b0d9]"
                    style={{ width: `${me?.hydration ?? 100}%` }}
                  />
                </div>
                <span className="w-7 text-right font-mono-num text-[11px]">
                  {me?.hydration ?? 100}
                </span>
              </div>
            </div>

            {/* Mission Objectives & utility controls */}
            <div className="flex flex-col items-end gap-2">
              <div className="pointer-events-auto flex items-center gap-1.5">
                {saveData.settings.showFps && (
                  <span className="border border-white/10 bg-[#080a0c]/75 px-2 py-1 font-mono-num text-[11px] text-[#8c959e]">
                    {hud.fps} FPS · {netRef.current?.rttMs || 0}ms
                  </span>
                )}
                <button
                  type="button"
                  title="Ovozli chat"
                  onClick={() => {
                    const next = !saveData.settings.micEnabled;
                    updateSettings({ micEnabled: next });
                    engineRef.current?.setSpeaking(next);
                  }}
                  className={`flex h-8 w-8 items-center justify-center border bg-[#080a0c]/75 ${
                    saveData.settings.micEnabled
                      ? 'border-[#52c48c] text-[#86e3b3]'
                      : 'border-white/15 text-[#8c959e]'
                  }`}
                >
                  {saveData.settings.micEnabled ? (
                    <Mic className="h-3.5 w-3.5" />
                  ) : (
                    <MicOff className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  title="Walkie-talkie"
                  onClick={() =>
                    updateSettings({ walkieMode: !saveData.settings.walkieMode })
                  }
                  className={`flex h-8 w-8 items-center justify-center border bg-[#080a0c]/75 ${
                    saveData.settings.walkieMode
                      ? 'border-[#d9822b] text-[#f2be7e]'
                      : 'border-white/15 text-[#8c959e]'
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Inventar"
                  onClick={() => setShowInventory(true)}
                  className="flex h-8 w-8 items-center justify-center border border-white/15 bg-[#080a0c]/75 text-[#e5e2dc]"
                >
                  <Backpack className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Pauza"
                  onClick={() => {
                    engineRef.current?.exitPointerLock();
                    setPaused(true);
                  }}
                  className="flex h-8 w-8 items-center justify-center border border-white/15 bg-[#080a0c]/75 text-[#e5e2dc]"
                >
                  <Pause className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="border border-white/10 bg-[#080a0c]/75 px-3 py-2 text-right text-[11px] leading-relaxed">
                <div className="font-display text-sm tracking-wider text-[#d9822b]">
                  MISSIYA · #{room.code}
                </div>
                <div className="font-mono-num">
                  Generator: {room.objectives.generatorsOn}/{room.objectives.generatorsTotal}
                </div>
                <div className="font-mono-num">
                  Hujjatlar: {room.objectives.docsFound}/{room.objectives.docsTotal}
                </div>
                <div className="font-mono-num">
                  Terminal: {room.objectives.terminalsOn}/{room.objectives.terminalsTotal}
                </div>
                {room.objectives.requiresDualSwitch && (
                  <div className={room.objectives.dualSwitchDone ? 'text-[#52c48c]' : 'text-[#d9822b]'}>
                    Sinxron tugma: {room.objectives.dualSwitchDone ? 'TAYYOR' : 'KERAK'}
                  </div>
                )}
                {room.objectives.exitUnlocked && (
                  <div className="font-semibold text-[#52c48c]">
                    CHIQISH OCHIQ!
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Center reticle & interaction prompt */}
          <div className="flex flex-col items-center gap-2">
            {hud.interactPrompt && (
              <div className="pointer-events-auto border border-[#d9822b]/70 bg-[#080a0c]/88 px-4 py-1.5 font-display text-base tracking-wider text-[#f2be7e]">
                {hud.interactPrompt}
              </div>
            )}
            <div className="h-1.5 w-1.5 rounded-full bg-white/75" />
          </div>

          {/* Bottom teammates strip (desktop) */}
          <div className="hidden items-end justify-between md:flex">
            <div className="flex gap-2">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className="border border-white/10 bg-[#080a0c]/75 px-3 py-1.5 text-[11px]"
                >
                  <div className="font-medium text-[#e5e2dc]">
                    {p.nickname} {p.downed ? '(YIQILGAN)' : p.escaped ? '(CHIQDI)' : ''}
                  </div>
                  <div className="mt-1 h-1 w-24 bg-white/10">
                    <div
                      className="h-full bg-[#c4453c]"
                      style={{ width: `${p.health}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <span className="text-[11px] text-white/45">
              2x bosing: sichqonchani qulflash · Esc: pauza
            </span>
          </div>
        </div>
      )}

      {/* Mobile landscape controls */}
      {room && room.phase === 'playing' && !paused && !showInventory && !wireTarget && !keypadTarget && (
        <MobileControls
          settings={saveData.settings}
          flashlightOn={hud.flashlightOn}
          crouching={hud.crouching}
          hasInteract={Boolean(hud.interactAction)}
          onMove={(x, y, sp) => engineRef.current?.setTouchMove(x, y, sp)}
          onLook={(dx, dy) => engineRef.current?.applyLookDelta(dx, dy)}
          onJump={() => engineRef.current?.jump()}
          onCrouch={() => engineRef.current?.toggleCrouch()}
          onInteract={triggerInteract}
          onFlashlight={() => engineRef.current?.toggleFlashlight()}
          onInventory={() => setShowInventory(true)}
          onToggleMic={() => {
            const next = !saveData.settings.micEnabled;
            updateSettings({ micEnabled: next });
            engineRef.current?.setSpeaking(next);
          }}
          onToggleWalkie={() =>
            updateSettings({ walkieMode: !saveData.settings.walkieMode })
          }
        />
      )}

      {/* Jumpscare flash */}
      {scareFlash && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#6e0f0a]/65">
          <div className="border-y-2 border-[#ff5244] bg-black/80 px-10 py-5 font-display text-4xl font-bold tracking-[0.2em] text-[#ff877c]">
            {scareFlash}
          </div>
        </div>
      )}

      {/* Toast notifications */}
      {toast && (
        <div className="pointer-events-none fixed top-16 left-1/2 z-40 -translate-x-1/2 border border-[#d9822b]/70 bg-[#101418]/95 px-5 py-2 text-xs font-medium text-[#f2be7e]">
          {toast}
        </div>
      )}

      {/* Interactive Puzzle / Inventory / Note Modals */}
      {wireTarget && (
        <WirePuzzleModal
          generatorLabel={wireTarget.label}
          onComplete={() => {
            netRef.current?.send({
              type: 'interact_generator',
              generatorId: wireTarget.id,
              action: 'wire_complete',
            });
            engineRef.current?.audio.playGeneratorStart();
            setWireTarget(null);
          }}
          onClose={() => setWireTarget(null)}
        />
      )}

      {keypadTarget && (
        <KeypadModal
          doorLabel={keypadTarget.label}
          onSubmit={(code) => {
            netRef.current?.send({
              type: 'interact_door',
              doorId: keypadTarget.id,
              code,
            });
            setKeypadTarget(null);
          }}
          onClose={() => setKeypadTarget(null)}
        />
      )}

      {showInventory && (
        <InventoryModal
          items={me?.inventory || []}
          onUse={(kind: ItemKind) => {
            netRef.current?.send({ type: 'use_item', kind });
          }}
          onClose={() => setShowInventory(false)}
        />
      )}

      {notePopup && (
        <NoteModal
          title={notePopup.title}
          text={notePopup.text}
          kind={notePopup.kind}
          onClose={() => setNotePopup(null)}
        />
      )}

      {/* Pause Modal */}
      {paused && room?.phase === 'playing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-xs border border-white/15 bg-[#101418] p-6 text-center">
            <h2 className="mb-5 font-display text-3xl font-semibold tracking-wider">
              PAUZA
            </h2>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="w-full border border-[#d9822b] bg-[#d9822b] py-2.5 font-display text-lg font-semibold tracking-wider text-[#080a0c]"
              >
                DAVOM ETISH
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(false);
                  setActiveModal('settings');
                }}
                className="flex w-full items-center justify-center gap-2 border border-white/15 py-2.5 text-xs font-medium text-[#e5e2dc] hover:border-white/40"
              >
                <Settings className="h-4 w-4" /> SOZLAMALAR
              </button>
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="w-full border border-[#b83227]/60 bg-[#2a1412] py-2.5 text-xs font-medium text-[#f0aba5]"
              >
                XONADAN CHIQISH
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Game Over Modal */}
      {room && (room.phase === 'victory' || room.phase === 'gameover') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="w-full max-w-md border border-white/15 bg-[#101418] p-6 text-center">
            <h2
              className={`font-display text-4xl font-bold tracking-widest ${
                room.phase === 'victory' ? 'text-[#52c48c]' : 'text-[#c4453c]'
              }`}
            >
              {room.phase === 'victory' ? 'TIRIK CHIQDINGIZ' : 'SIGNAL UZILDI'}
            </h2>
            <p className="mt-2 text-sm text-[#8c959e]">
              {room.matchResultReason}
            </p>
            <div className="mt-4 border-y border-white/10 py-3 font-mono-num text-xs text-[#b5bdc4]">
              Vaqt: {Math.round(room.elapsedTime)}s · Hujjatlar:{' '}
              {room.objectives.docsFound}/{room.objectives.docsTotal} · Hodisalar:{' '}
              {room.fearEventsCount}
            </div>
            <div className="mt-5 flex gap-2.5">
              {me?.isHost && (
                <button
                  type="button"
                  onClick={() => netRef.current?.send({ type: 'restart_game' })}
                  className="flex-1 border border-[#d9822b] bg-[#d9822b] py-2.5 font-display text-lg font-semibold tracking-wider text-[#080a0c]"
                >
                  QAYTA O‘YNASH
                </button>
              )}
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="flex-1 border border-white/20 py-2.5 font-display text-lg font-semibold tracking-wider text-[#e5e2dc]"
              >
                ASOSIY MENYU
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
