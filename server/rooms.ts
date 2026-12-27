import crypto from 'crypto';
import type { WebSocket } from 'ws';
import {
  generateMapEntities,
  MAPS,
  MAP_ORDER,
} from '../src/shared/maps';
import { ClientMessage, ServerMessage } from '../src/shared/protocol';
import {
  CHARACTERS,
  CharacterId,
  GamePhase,
  InventoryItem,
  ItemKind,
  MapId,
  MAX_PLAYERS_PER_ROOM,
  MonsterAIState,
  MonsterNetState,
  MonsterType,
  PublicRoomSummary,
  RoomStateSnapshot,
  ScaryEventPayload,
} from '../src/shared/types';

interface ServerPlayer {
  id: string;
  socket: WebSocket | null;
  nickname: string;
  characterId: CharacterId;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  crouching: boolean;
  sprinting: boolean;
  flashlightOn: boolean;
  battery: number;
  health: number;
  stamina: number;
  hydration: number;
  hunger: number;
  downed: boolean;
  escaped: boolean;
  speaking: boolean;
  noiseLevel: number;
  lastHurtAt: number;
  inventory: InventoryItem[];
}

interface ServerMonster {
  id: string;
  type: MonsterType;
  name: string;
  aiState: MonsterAIState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetPlayerId: string | null;
  alertLevel: number;
  patrolIndex: number;
  stateTimer: number;
  searchPos: { x: number; z: number } | null;
  attackCooldown: number;
  screamCooldown: number;
  mimicText?: string;
}

interface RoomInstance {
  code: string;
  isPrivate: boolean;
  mapId: MapId;
  phase: GamePhase;
  hostId: string;
  players: Map<string, ServerPlayer>;
  monsters: ServerMonster[];
  items: ReturnType<typeof generateMapEntities>['items'];
  doors: ReturnType<typeof generateMapEntities>['doors'];
  generators: ReturnType<typeof generateMapEntities>['generators'];
  terminals: ReturnType<typeof generateMapEntities>['terminals'];
  dualSwitch: ReturnType<typeof generateMapEntities>['dualSwitch'];
  keypadCode: string;
  keypadSolved: boolean;
  audioClueFound: boolean;
  powerOnline: boolean;
  blackoutTimer: number;
  elapsedTime: number;
  fearTimer: number;
  fearEventsCount: number;
  seed: number;
  matchResultReason?: string;
  lastBroadcast: number;
}

const IMITATOR_CALLS = [
  '«Yordam bering! Bu yerdaman!»',
  '«Tezroq keling, eshik ochiq!»',
  '«Hey, meni eshityapsizmi?»',
  '«Generator yonida kimdir bor!»',
  '«Qochmang, bu menman!»',
];

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function generateRoomCode(existing: Map<string, RoomInstance>): string {
  for (let i = 0; i < 40; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!existing.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function dist2D(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

function monsterDisplayName(type: MonsterType): string {
  if (type === 'watcher') return 'The Watcher';
  if (type === 'crawler') return 'The Crawler';
  return 'The Imitator';
}

function isValidMapId(value: unknown): value is MapId {
  return typeof value === 'string' && (MAP_ORDER as string[]).includes(value);
}

function isValidCharId(value: unknown): value is CharacterId {
  return typeof value === 'string' && CHARACTERS.some((c) => c.id === value);
}

export class MultiplayerRoomManager {
  private rooms = new Map<string, RoomInstance>();
  private socketIndex = new Map<WebSocket, { roomCode: string; playerId: string }>();
  private tickHandle: NodeJS.Timeout | null = null;
  private lastTick = Date.now();

  start() {
    if (this.tickHandle) return;
    this.lastTick = Date.now();
    this.tickHandle = setInterval(() => this.tick(), 100); // 10 Hz authoritative simulation
  }

  stop() {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  getPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      if (room.phase !== 'lobby') continue;
      const connectedCount = Array.from(room.players.values()).filter(
        (p) => p.connected,
      ).length;
      if (connectedCount === 0) continue;
      const host = room.players.get(room.hostId);
      list.push({
        code: room.code,
        mapId: room.mapId,
        hostName: host?.nickname ?? 'Noma’lum',
        playerCount: room.players.size,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        phase: room.phase,
      });
    }
    return list;
  }

  getStats() {
    let totalPlayers = 0;
    for (const room of this.rooms.values()) {
      for (const p of room.players.values()) {
        if (p.connected) totalPlayers++;
      }
    }
    return {
      rooms: this.rooms.size,
      onlinePlayers: totalPlayers,
    };
  }

  private send(socket: WebSocket | null, msg: ServerMessage) {
    if (!socket || socket.readyState !== 1) return;
    try {
      socket.send(JSON.stringify(msg));
    } catch {
      // Ignore closed socket errors
    }
  }

  private broadcast(room: RoomInstance, msg: ServerMessage, excludeId?: string) {
    const serialized = JSON.stringify(msg);
    for (const p of room.players.values()) {
      if (excludeId && p.id === excludeId) continue;
      if (p.socket && p.socket.readyState === 1) {
        try {
          p.socket.send(serialized);
        } catch {
          // Ignore send failures
        }
      }
    }
  }

  private buildSnapshot(room: RoomInstance): RoomStateSnapshot {
    const players = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      characterId: p.characterId,
      isHost: p.isHost,
      ready: p.ready,
      connected: p.connected,
      x: Number(p.x.toFixed(2)),
      y: Number(p.y.toFixed(2)),
      z: Number(p.z.toFixed(2)),
      yaw: Number(p.yaw.toFixed(3)),
      pitch: Number(p.pitch.toFixed(3)),
      vx: Number(p.vx.toFixed(2)),
      vz: Number(p.vz.toFixed(2)),
      crouching: p.crouching,
      sprinting: p.sprinting,
      flashlightOn: p.flashlightOn,
      battery: Math.round(p.battery),
      health: Math.round(p.health),
      stamina: Math.round(p.stamina),
      hydration: Math.round(p.hydration),
      hunger: Math.round(p.hunger),
      downed: p.downed,
      escaped: p.escaped,
      speaking: p.speaking,
      inventory: p.inventory,
    }));

    const monsters: MonsterNetState[] = room.monsters.map((m) => ({
      id: m.id,
      type: m.type,
      name: m.name,
      aiState: m.aiState,
      x: Number(m.x.toFixed(2)),
      y: Number(m.y.toFixed(2)),
      z: Number(m.z.toFixed(2)),
      yaw: Number(m.yaw.toFixed(3)),
      targetPlayerId: m.targetPlayerId,
      alertLevel: Number(m.alertLevel.toFixed(2)),
      screamCooldown: Number(m.screamCooldown.toFixed(1)),
      mimicText: m.mimicText,
    }));

    const generatorsOn = room.generators.filter((g) => g.running).length;
    const docsTotal = room.items.filter((i) => i.kind === 'document').length;
    const docsFound = room.items.filter(
      (i) => i.kind === 'document' && i.picked,
    ).length;
    const terminalsOn = room.terminals.filter((t) => t.activated).length;
    const exitDoor = room.doors.find((d) => d.isExit);

    return {
      code: room.code,
      isPrivate: room.isPrivate,
      mapId: room.mapId,
      phase: room.phase,
      hostId: room.hostId,
      players,
      monsters,
      items: room.items,
      doors: room.doors,
      generators: room.generators,
      terminals: room.terminals,
      dualSwitch: room.dualSwitch,
      objectives: {
        generatorsOn,
        generatorsTotal: room.generators.length,
        docsFound,
        docsTotal,
        terminalsOn,
        terminalsTotal: room.terminals.length,
        keypadSolved: room.keypadSolved,
        exitUnlocked: Boolean(exitDoor && !exitDoor.locked),
        keypadCode: room.keypadCode,
        dualSwitchDone: room.dualSwitch ? room.dualSwitch.completed : true,
        requiresDualSwitch: Boolean(room.dualSwitch),
        audioClueFound: room.audioClueFound,
      },
      powerOnline: room.powerOnline,
      blackoutTimer: Number(room.blackoutTimer.toFixed(1)),
      elapsedTime: Number(room.elapsedTime.toFixed(1)),
      fearEventsCount: room.fearEventsCount,
      seed: room.seed,
      matchResultReason: room.matchResultReason,
    };
  }

  private pushState(room: RoomInstance) {
    this.broadcast(room, { type: 'state', room: this.buildSnapshot(room) });
    room.lastBroadcast = Date.now();
  }

  private systemChat(room: RoomInstance, text: string) {
    this.broadcast(room, {
      type: 'chat',
      id: crypto.randomUUID(),
      senderId: 'system',
      senderName: 'Tizim',
      text,
      timestamp: Date.now(),
      isSystem: true,
    });
  }

  private createMonstersForMap(mapId: MapId): ServerMonster[] {
    const cfg = MAPS[mapId];
    return cfg.monsterTypes.map((type, idx) => {
      const sp = cfg.monsterSpawns[idx % cfg.monsterSpawns.length];
      return {
        id: `mon_${type}_${idx}`,
        type,
        name: monsterDisplayName(type),
        aiState: 'patrol',
        x: sp.x,
        y: 0,
        z: sp.z,
        yaw: 0,
        targetPlayerId: null,
        alertLevel: 0,
        patrolIndex: idx % cfg.patrolPoints.length,
        stateTimer: 0,
        searchPos: null,
        attackCooldown: 0,
        screamCooldown: 8 + Math.random() * 12,
      };
    });
  }

  private resetMatchEntities(room: RoomInstance) {
    const seed = Math.floor(Math.random() * 900000) + 100000;
    const entities = generateMapEntities(room.mapId, seed);
    room.seed = seed;
    room.items = entities.items;
    room.doors = entities.doors;
    room.generators = entities.generators;
    room.terminals = entities.terminals;
    room.dualSwitch = entities.dualSwitch;
    room.keypadCode = entities.keypadCode;
    room.keypadSolved = false;
    room.audioClueFound = false;
    room.powerOnline = false;
    room.blackoutTimer = 0;
    room.elapsedTime = 0;
    room.fearTimer = 18;
    room.fearEventsCount = 0;
    room.matchResultReason = undefined;
    room.monsters = this.createMonstersForMap(room.mapId);

    const spawns = MAPS[room.mapId].spawnPoints;
    let i = 0;
    for (const p of room.players.values()) {
      const sp = spawns[i % spawns.length];
      p.x = sp.x;
      p.y = sp.y;
      p.z = sp.z;
      p.yaw = 0;
      p.pitch = 0;
      p.vx = 0;
      p.vz = 0;
      p.crouching = false;
      p.sprinting = false;
      p.flashlightOn = true;
      p.battery = 100;
      p.health = 100;
      p.stamina = 100;
      p.hydration = 100;
      p.hunger = 100;
      p.downed = false;
      p.escaped = false;
      p.noiseLevel = 0;
      p.lastHurtAt = 0;
      p.inventory = [];
      i++;
    }
  }

  handleMessage(socket: WebSocket, raw: string) {
    if (raw.length > 16384) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw) as ClientMessage;
    } catch {
      this.send(socket, { type: 'error', message: 'Noto‘g‘ri xabar formati.' });
      return;
    }

    if (msg.type === 'ping') {
      this.send(socket, { type: 'pong', t: msg.t, serverTime: Date.now() });
      return;
    }

    if (msg.type === 'list_rooms') {
      this.send(socket, { type: 'room_list', rooms: this.getPublicRooms() });
      return;
    }

    if (msg.type === 'create_room') {
      this.leaveCurrentSocket(socket);
      const mapId: MapId = isValidMapId(msg.mapId) ? msg.mapId : 'dark_forest';
      const characterId: CharacterId = isValidCharId(msg.characterId)
        ? msg.characterId
        : 'sardor';
      const nickname = sanitizeText(msg.nickname, 18) || 'Tadqiqotchi';
      const code = generateRoomCode(this.rooms);
      const playerId = crypto.randomUUID().slice(0, 12);
      const seed = Math.floor(Math.random() * 900000) + 100000;
      const entities = generateMapEntities(mapId, seed);
      const sp = MAPS[mapId].spawnPoints[0];

      const player: ServerPlayer = {
        id: playerId,
        socket,
        nickname,
        characterId,
        isHost: true,
        ready: true,
        connected: true,
        disconnectedAt: null,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vz: 0,
        crouching: false,
        sprinting: false,
        flashlightOn: true,
        battery: 100,
        health: 100,
        stamina: 100,
        hydration: 100,
        hunger: 100,
        downed: false,
        escaped: false,
        speaking: false,
        noiseLevel: 0,
        lastHurtAt: 0,
        inventory: [],
      };

      const room: RoomInstance = {
        code,
        isPrivate: Boolean(msg.isPrivate),
        mapId,
        phase: 'lobby',
        hostId: playerId,
        players: new Map([[playerId, player]]),
        monsters: this.createMonstersForMap(mapId),
        items: entities.items,
        doors: entities.doors,
        generators: entities.generators,
        terminals: entities.terminals,
        dualSwitch: entities.dualSwitch,
        keypadCode: entities.keypadCode,
        keypadSolved: false,
        audioClueFound: false,
        powerOnline: false,
        blackoutTimer: 0,
        elapsedTime: 0,
        fearTimer: 18,
        fearEventsCount: 0,
        seed,
        lastBroadcast: Date.now(),
      };

      this.rooms.set(code, room);
      this.socketIndex.set(socket, { roomCode: code, playerId });
      this.send(socket, {
        type: 'welcome',
        playerId,
        room: this.buildSnapshot(room),
      });
      this.systemChat(room, `${nickname} xona yaratdi (#${code}).`);
      return;
    }

    if (msg.type === 'join_room') {
      const code = sanitizeText(msg.code, 6).replace(/[^0-9]/g, '');
      const room = this.rooms.get(code);
      if (!room) {
        this.send(socket, {
          type: 'error',
          message: `Xona topilmadi: #${code}. Kodni tekshiring.`,
        });
        return;
      }
      if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
        this.send(socket, {
          type: 'error',
          message: 'Bu xona to‘lgan (4/4 o‘yinchi).',
        });
        return;
      }
      if (room.phase !== 'lobby') {
        this.send(socket, {
          type: 'error',
          message: 'O‘yin allaqachon boshlangan.',
        });
        return;
      }

      this.leaveCurrentSocket(socket);
      const characterId: CharacterId = isValidCharId(msg.characterId)
        ? msg.characterId
        : 'malika';
      const nickname = sanitizeText(msg.nickname, 18) || 'O‘yinchi';
      const playerId = crypto.randomUUID().slice(0, 12);
      const sp = MAPS[room.mapId].spawnPoints[room.players.size % 4];

      const player: ServerPlayer = {
        id: playerId,
        socket,
        nickname,
        characterId,
        isHost: false,
        ready: false,
        connected: true,
        disconnectedAt: null,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vz: 0,
        crouching: false,
        sprinting: false,
        flashlightOn: true,
        battery: 100,
        health: 100,
        stamina: 100,
        hydration: 100,
        hunger: 100,
        downed: false,
        escaped: false,
        speaking: false,
        noiseLevel: 0,
        lastHurtAt: 0,
        inventory: [],
      };

      room.players.set(playerId, player);
      this.socketIndex.set(socket, { roomCode: code, playerId });
      this.send(socket, {
        type: 'welcome',
        playerId,
        room: this.buildSnapshot(room),
      });
      this.systemChat(room, `${nickname} xonaga qo‘shildi.`);
      this.pushState(room);
      return;
    }

    if (msg.type === 'reconnect') {
      const code = sanitizeText(msg.code, 6).replace(/[^0-9]/g, '');
      const room = this.rooms.get(code);
      if (!room) {
        this.send(socket, {
          type: 'error',
          message: 'Qayta ulanish amalga oshmadi: xona yopilgan.',
        });
        return;
      }
      const existing = room.players.get(msg.playerId);
      if (!existing) {
        this.send(socket, {
          type: 'error',
          message: 'Sessiya muddati tugagan.',
        });
        return;
      }
      existing.socket = socket;
      existing.connected = true;
      existing.disconnectedAt = null;
      this.socketIndex.set(socket, { roomCode: code, playerId: existing.id });
      this.send(socket, {
        type: 'welcome',
        playerId: existing.id,
        room: this.buildSnapshot(room),
      });
      this.systemChat(room, `${existing.nickname} qayta ulandi.`);
      this.pushState(room);
      return;
    }

    const ref = this.socketIndex.get(socket);
    if (!ref) return;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.get(ref.playerId);
    if (!player) return;

    switch (msg.type) {
      case 'leave_room':
        this.removePlayer(room, player.id, true);
        this.socketIndex.delete(socket);
        break;

      case 'select_character':
        if (isValidCharId(msg.characterId)) {
          player.characterId = msg.characterId;
          this.pushState(room);
        }
        break;

      case 'select_map':
        if (player.isHost && room.phase === 'lobby' && isValidMapId(msg.mapId)) {
          room.mapId = msg.mapId;
          this.resetMatchEntities(room);
          this.systemChat(room, `Xarita tanlandi: ${MAPS[msg.mapId].title}`);
          this.pushState(room);
        }
        break;

      case 'set_ready':
        player.ready = Boolean(msg.ready);
        this.pushState(room);
        break;

      case 'start_game':
      case 'restart_game':
        if (player.isHost) {
          this.resetMatchEntities(room);
          room.phase = 'playing';
          this.systemChat(
            room,
            `Missiya boshlandi! Generatorlarni yoqing va chiqish kodini toping.`,
          );
          this.pushState(room);
        }
        break;

      case 'player_input': {
        if (room.phase !== 'playing' || player.downed || player.escaped) return;
        const limit = MAPS[room.mapId].arenaSize;
        if (
          Number.isFinite(msg.x) &&
          Number.isFinite(msg.z) &&
          Number.isFinite(msg.yaw) &&
          Number.isFinite(msg.pitch)
        ) {
          player.x = Math.max(-limit, Math.min(limit, msg.x));
          player.y = Math.max(0, Math.min(4, msg.y));
          player.z = Math.max(-limit, Math.min(limit, msg.z));
          player.yaw = msg.yaw;
          player.pitch = Math.max(-1.4, Math.min(1.4, msg.pitch));
          player.vx = Number.isFinite(msg.vx) ? msg.vx : 0;
          player.vz = Number.isFinite(msg.vz) ? msg.vz : 0;
          player.crouching = Boolean(msg.crouching);
          player.sprinting = Boolean(msg.sprinting);
          player.flashlightOn = Boolean(msg.flashlightOn);
          player.battery = Math.max(0, Math.min(100, msg.battery));
          player.stamina = Math.max(0, Math.min(100, msg.stamina));
          player.speaking = Boolean(msg.speaking);
          player.noiseLevel = Math.max(0, Math.min(1, msg.noiseLevel || 0));

          // Check exit zone escape
          const exitDoor = room.doors.find((d) => d.isExit);
          const ez = MAPS[room.mapId].exitZone;
          if (
            exitDoor &&
            !exitDoor.locked &&
            dist2D(player.x, player.z, ez.x, ez.z) <= ez.radius
          ) {
            player.escaped = true;
            this.systemChat(room, `${player.nickname} tirik chiqdi!`);
            this.checkMatchOutcome(room);
            this.pushState(room);
          }
        }
        break;
      }

      case 'pickup_item': {
        if (room.phase !== 'playing' || player.downed) return;
        const item = room.items.find((it) => it.id === msg.itemId && !it.picked);
        if (!item) return;
        if (dist2D(player.x, player.z, item.x, item.z) > 4.2) return;
        item.picked = true;
        this.addInventoryItem(player, item.kind, item.label, item.code);

        if (item.kind === 'document' || item.kind === 'audio_tape') {
          if (item.kind === 'audio_tape') {
            room.audioClueFound = true;
          }
          this.broadcast(room, {
            type: 'note_unlocked',
            title: item.label,
            text: item.noteText || 'Maxfiy ma’lumot saqlandi.',
            kind: item.kind,
          });
          this.systemChat(room, `${player.nickname} topdi: ${item.label}`);
        } else {
          this.systemChat(room, `${player.nickname} oldi: ${item.label}`);
        }
        this.pushState(room);
        break;
      }

      case 'use_item': {
        if (room.phase !== 'playing' || player.downed) return;
        const inv = player.inventory.find((i) => i.kind === msg.kind && i.quantity > 0);
        if (!inv) return;
        const charDef = CHARACTERS.find((c) => c.id === player.characterId);

        if (msg.kind === 'battery') {
          player.battery = Math.min(100, player.battery + 80 * (charDef?.batteryBonus ?? 1));
          inv.quantity--;
        } else if (msg.kind === 'medkit') {
          player.health = Math.min(100, player.health + 55 * (charDef?.healBonus ?? 1));
          inv.quantity--;
        } else if (msg.kind === 'water') {
          player.hydration = Math.min(100, player.hydration + 50);
          player.stamina = Math.min(100, player.stamina + 30);
          inv.quantity--;
        } else if (msg.kind === 'ration') {
          player.hunger = Math.min(100, player.hunger + 55);
          player.health = Math.min(100, player.health + 15);
          inv.quantity--;
        }
        player.inventory = player.inventory.filter((i) => i.quantity > 0);
        this.pushState(room);
        break;
      }

      case 'interact_door': {
        if (room.phase !== 'playing' || player.downed) return;
        const door = room.doors.find((d) => d.id === msg.doorId);
        if (!door) return;
        if (dist2D(player.x, player.z, door.x, door.z) > 5.0) return;

        if (door.locked) {
          if (door.requiresKey) {
            const hasKey = player.inventory.some((i) => i.kind === 'key');
            if (!hasKey) {
              this.send(socket, {
                type: 'error',
                message: 'Bu eshik uchun kalit kerak!',
              });
              return;
            }
            door.locked = false;
            door.open = true;
            this.systemChat(room, `${player.nickname} kalit bilan eshikni ochdi.`);
          } else if (door.isExit) {
            if (!room.powerOnline) {
              this.send(socket, {
                type: 'error',
                message: 'Avval barcha generatorlarni yoqing!',
              });
              return;
            }
            if (room.dualSwitch && !room.dualSwitch.completed) {
              this.send(socket, {
                type: 'error',
                message: 'Avval ikki kishilik sinxron tugmalarni bosing!',
              });
              return;
            }
            if (msg.code === door.keypadCode || room.keypadSolved) {
              room.keypadSolved = true;
              door.locked = false;
              door.open = true;
              this.systemChat(
                room,
                'CHIQISH DARVOZASI OCHILDI! Tezroq evakuatsiya nuqtasiga yuguring!',
              );
            } else {
              this.send(socket, {
                type: 'error',
                message: 'Xato kod! Hujjatlar yoki audio yozuvdan kodni toping.',
              });
              return;
            }
          }
        } else {
          door.open = !door.open;
        }
        this.pushState(room);
        break;
      }

      case 'interact_generator': {
        if (room.phase !== 'playing' || player.downed) return;
        const gen = room.generators.find((g) => g.id === msg.generatorId);
        if (!gen || gen.running) return;
        if (dist2D(player.x, player.z, gen.x, gen.z) > 5.0) return;

        if (msg.action === 'fuse' && gen.requiresFuse && !gen.fuseInserted) {
          const fuseIdx = player.inventory.findIndex((i) => i.kind === 'fuse');
          if (fuseIdx === -1) {
            this.send(socket, {
              type: 'error',
              message: 'Sig‘im (Fuse) kerak!',
            });
            return;
          }
          player.inventory[fuseIdx].quantity--;
          player.inventory = player.inventory.filter((i) => i.quantity > 0);
          gen.fuseInserted = true;
          this.systemChat(room, `${player.nickname} generatorga sig‘im o‘rnatdi.`);
        } else if (msg.action === 'wire_complete') {
          if (gen.requiresFuse && !gen.fuseInserted) return;
          gen.wireSolved = true;
          gen.progress = Math.min(100, gen.progress + 50);
          if (gen.progress >= 100) {
            this.finishGenerator(room, gen, player.nickname);
          }
        } else if (msg.action === 'repair_tick') {
          if (gen.requiresFuse && !gen.fuseInserted) return;
          gen.progress = Math.min(100, gen.progress + 20);
          player.noiseLevel = 1;
          if (gen.progress >= 100) {
            this.finishGenerator(room, gen, player.nickname);
          }
        }
        this.pushState(room);
        break;
      }

      case 'activate_terminal': {
        if (room.phase !== 'playing' || player.downed) return;
        const term = room.terminals.find((t) => t.id === msg.terminalId);
        if (!term || term.activated) return;
        if (dist2D(player.x, player.z, term.x, term.z) > 4.5) return;
        if (!room.powerOnline) {
          this.send(socket, {
            type: 'error',
            message: 'Terminal uchun generatorlarni yoqish kerak.',
          });
          return;
        }
        term.activated = true;
        this.broadcast(room, {
          type: 'note_unlocked',
          title: 'Terminal #1998 — Faollashtirildi',
          text: `Xavfsizlik eshigi kodi tasdiqlandi: ${room.keypadCode}. Chiqish eshigida kiriting!`,
          kind: 'document',
        });
        this.systemChat(
          room,
          `${player.nickname} markaziy terminalni ishga tushirdi!`,
        );
        this.pushState(room);
        break;
      }

      case 'press_dual_switch': {
        if (room.phase !== 'playing' || player.downed || !room.dualSwitch) return;
        const ds = room.dualSwitch;
        if (ds.completed) return;
        if (msg.slot === 1 && dist2D(player.x, player.z, ds.x1, ds.z1) <= 4.5) {
          ds.active1 = true;
          ds.timer = 6.0;
        } else if (
          msg.slot === 2 &&
          dist2D(player.x, player.z, ds.x2, ds.z2) <= 4.5
        ) {
          ds.active2 = true;
          ds.timer = 6.0;
        }
        if (ds.active1 && ds.active2) {
          ds.completed = true;
          this.systemChat(
            room,
            'Sinxron tugmalar bir vaqtda bosildi! Chiqish qulfi ochildi.',
          );
        }
        this.pushState(room);
        break;
      }

      case 'revive_player': {
        if (room.phase !== 'playing' || player.downed) return;
        const target = room.players.get(msg.targetPlayerId);
        if (!target || !target.downed) return;
        if (dist2D(player.x, player.z, target.x, target.z) > 4.0) return;
        target.downed = false;
        target.health = 50;
        this.systemChat(
          room,
          `${player.nickname} ${target.nickname}ni qutqarib qoldi!`,
        );
        this.pushState(room);
        break;
      }

      case 'chat_message': {
        const text = sanitizeText(msg.text, 160);
        if (!text) return;
        this.broadcast(room, {
          type: 'chat',
          id: crypto.randomUUID(),
          senderId: player.id,
          senderName: player.nickname,
          text,
          timestamp: Date.now(),
        });
        break;
      }

      case 'webrtc_signal': {
        const target = room.players.get(msg.targetPlayerId);
        if (!target || !target.socket) return;
        this.send(target.socket, {
          type: 'webrtc_signal',
          fromPlayerId: player.id,
          signal: msg.signal,
        });
        break;
      }
    }
  }

  private finishGenerator(
    room: RoomInstance,
    gen: RoomInstance['generators'][number],
    byName: string,
  ) {
    gen.running = true;
    gen.progress = 100;
    this.systemChat(room, `${byName} ${gen.label} ni ishga tushirdi!`);
    if (room.generators.every((g) => g.running)) {
      room.powerOnline = true;
      this.systemChat(
        room,
        'ELEKTR TIZIMI YONDI! Terminalni faollashtiring va chiqish darvozasiga boring.',
      );
    }
  }

  private addInventoryItem(
    player: ServerPlayer,
    kind: ItemKind,
    label: string,
    code?: string,
  ) {
    const existing = player.inventory.find((i) => i.kind === kind);
    if (existing) {
      existing.quantity++;
      return;
    }
    player.inventory.push({
      id: `${kind}_${Date.now()}`,
      kind,
      label,
      quantity: 1,
      code,
    });
  }

  handleDisconnect(socket: WebSocket) {
    const ref = this.socketIndex.get(socket);
    if (!ref) return;
    this.socketIndex.delete(socket);
    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.get(ref.playerId);
    if (!player) return;

    if (room.phase === 'lobby') {
      this.removePlayer(room, player.id, false);
    } else {
      player.connected = false;
      player.socket = null;
      player.disconnectedAt = Date.now();
      this.systemChat(
        room,
        `${player.nickname} aloqani yo‘qotdi (qayta ulanish kutilmoqda...).`,
      );
      this.pushState(room);
    }
  }

  private leaveCurrentSocket(socket: WebSocket) {
    const ref = this.socketIndex.get(socket);
    if (!ref) return;
    const room = this.rooms.get(ref.roomCode);
    this.socketIndex.delete(socket);
    if (room) {
      this.removePlayer(room, ref.playerId, true);
    }
  }

  private removePlayer(room: RoomInstance, playerId: string, voluntary: boolean) {
    const p = room.players.get(playerId);
    if (!p) return;
    room.players.delete(playerId);
    this.systemChat(
      room,
      voluntary
        ? `${p.nickname} xonadan chiqdi.`
        : `${p.nickname} aloqadan uzildi.`,
    );

    if (room.players.size === 0) {
      this.rooms.delete(room.code);
      return;
    }

    if (room.hostId === playerId) {
      const nextHost = room.players.values().next().value;
      if (nextHost) {
        nextHost.isHost = true;
        nextHost.ready = true;
        room.hostId = nextHost.id;
        this.systemChat(room, `${nextHost.nickname} yangi xona rahbari.`);
      }
    }
    this.checkMatchOutcome(room);
    this.pushState(room);
  }

  private checkMatchOutcome(room: RoomInstance) {
    if (room.phase !== 'playing') return;
    const alive = Array.from(room.players.values()).filter((p) => p.connected || Date.now() - (p.disconnectedAt || 0) < 30000);
    if (alive.length === 0) return;

    const active = alive.filter((p) => !p.downed && !p.escaped);
    const escaped = alive.filter((p) => p.escaped);

    if (active.length === 0) {
      if (escaped.length > 0) {
        room.phase = 'victory';
        room.matchResultReason = `${escaped.length} nafar tadqiqotchi tirik chiqdi!`;
      } else {
        room.phase = 'gameover';
        room.matchResultReason = 'Barcha tadqiqotchilar halok bo‘ldi.';
      }
    }
  }

  private tick() {
    const now = Date.now();
    const dt = Math.min(0.25, (now - this.lastTick) / 1000);
    this.lastTick = now;

    for (const room of this.rooms.values()) {
      // Cleanup expired disconnected players
      for (const p of Array.from(room.players.values())) {
        if (!p.connected && p.disconnectedAt && now - p.disconnectedAt > 45000) {
          this.removePlayer(room, p.id, false);
        }
      }
      if (!this.rooms.has(room.code)) continue;

      if (room.phase === 'playing') {
        room.elapsedTime += dt;

        // Dual switch timer decay
        if (room.dualSwitch && !room.dualSwitch.completed && room.dualSwitch.timer > 0) {
          room.dualSwitch.timer -= dt;
          if (room.dualSwitch.timer <= 0) {
            room.dualSwitch.active1 = false;
            room.dualSwitch.active2 = false;
          }
        }

        // Blackout decay
        if (room.blackoutTimer > 0) {
          room.blackoutTimer = Math.max(0, room.blackoutTimer - dt);
        }

        // Survival decay
        for (const p of room.players.values()) {
          if (!p.connected || p.downed || p.escaped) continue;
          p.hydration = Math.max(0, p.hydration - dt * 0.25);
          p.hunger = Math.max(0, p.hunger - dt * 0.16);
          p.noiseLevel = Math.max(0, p.noiseLevel - dt * 0.9);
          if (p.hydration <= 0 || p.hunger <= 0) {
            p.health = Math.max(0, p.health - dt * 0.8);
            if (p.health <= 0) {
              p.downed = true;
              this.systemChat(room, `${p.nickname} holdan toyib yiqildi!`);
              this.checkMatchOutcome(room);
            }
          }
        }

        // Update authoritative Monster AI
        this.updateMonsters(room, dt, now);

        // Random horror events (faster if players are alone!)
        this.updateHorrorEvents(room, dt);
      }

      if (now - room.lastBroadcast >= 100) {
        this.pushState(room);
      }
    }
  }

  private updateMonsters(room: RoomInstance, dt: number, now: number) {
    const cfg = MAPS[room.mapId];
    const targets = Array.from(room.players.values()).filter(
      (p) => p.connected && !p.downed && !p.escaped,
    );

    for (const m of room.monsters) {
      m.attackCooldown = Math.max(0, m.attackCooldown - dt);
      m.screamCooldown = Math.max(0, m.screamCooldown - dt);
      m.stateTimer += dt;

      // Detection ranges depend on monster type and player stealth/noise
      let bestTarget: ServerPlayer | null = null;
      let bestDist = Infinity;

      for (const p of targets) {
        const d = dist2D(m.x, m.z, p.x, p.z);
        const charDef = CHARACTERS.find((c) => c.id === p.characterId);
        const stealth = (charDef?.stealthBonus ?? 1) * (p.crouching ? 0.55 : 1);
        const sightRange =
          m.type === 'watcher'
            ? (p.flashlightOn ? 22 : 13) * stealth
            : m.type === 'crawler'
              ? 12 * stealth
              : 16 * stealth;
        const hearRange =
          (m.type === 'crawler' ? 24 : 15) * (0.4 + p.noiseLevel * 0.9) * stealth;

        if ((d < sightRange || d < hearRange) && d < bestDist) {
          bestDist = d;
          bestTarget = p;
        }
      }

      // State transitions (Patrol -> Investigation -> Chase -> Search -> Attack -> Retreat)
      if (m.aiState === 'retreat') {
        m.alertLevel = Math.max(0, m.alertLevel - dt * 0.4);
        if (m.stateTimer > 5.5) {
          m.aiState = 'patrol';
          m.stateTimer = 0;
        }
      } else if (bestTarget && bestDist < 2.15 && m.attackCooldown <= 0) {
        m.aiState = 'attack';
        m.targetPlayerId = bestTarget.id;
        m.stateTimer = 0;
        m.attackCooldown = 2.6;
        if (now - bestTarget.lastHurtAt > 1500) {
          bestTarget.lastHurtAt = now;
          const dmg = m.type === 'watcher' ? 32 : m.type === 'crawler' ? 26 : 22;
          bestTarget.health = Math.max(0, bestTarget.health - dmg);
          const ev: ScaryEventPayload = {
            kind: 'jumpscare',
            x: m.x,
            y: 1.5,
            z: m.z,
            monsterType: m.type,
            targetPlayerId: bestTarget.id,
            message: `${m.name} sizga hujum qildi!`,
          };
          this.send(bestTarget.socket, { type: 'scary_event', event: ev });
          if (bestTarget.health <= 0) {
            bestTarget.downed = true;
            this.systemChat(
              room,
              `${bestTarget.nickname} yiqildi! Uni qutqarish uchun yoniga boring.`,
            );
            this.checkMatchOutcome(room);
          }
          m.aiState = 'retreat';
          m.stateTimer = 0;
        }
      } else if (bestTarget) {
        const wasIdle = m.aiState === 'patrol' || m.aiState === 'search';
        if (bestDist < 12 || (m.type === 'watcher' && bestDist < 18)) {
          m.aiState = 'chase';
          m.alertLevel = 1;
          m.targetPlayerId = bestTarget.id;
          m.searchPos = { x: bestTarget.x, z: bestTarget.z };
          if (wasIdle && m.screamCooldown <= 0) {
            m.screamCooldown = 14;
            this.broadcast(room, {
              type: 'scary_event',
              event: {
                kind: 'scream',
                x: m.x,
                y: 1.6,
                z: m.z,
                monsterType: m.type,
                message: `${m.name} sizni sezdi!`,
              },
            });
          }
        } else {
          m.aiState = 'investigation';
          m.alertLevel = Math.min(0.8, m.alertLevel + dt * 0.5);
          m.searchPos = { x: bestTarget.x, z: bestTarget.z };
        }
      } else if (m.aiState === 'chase' || m.aiState === 'investigation') {
        m.aiState = 'search';
        m.stateTimer = 0;
        m.targetPlayerId = null;
      } else if (m.aiState === 'search' && m.stateTimer > 6.5) {
        m.aiState = 'patrol';
        m.stateTimer = 0;
        m.searchPos = null;
      }

      // Movement vector
      let goalX = m.x;
      let goalZ = m.z;
      let speed = 2.4;

      if (m.aiState === 'patrol') {
        const pt = cfg.patrolPoints[m.patrolIndex % cfg.patrolPoints.length];
        goalX = pt.x;
        goalZ = pt.z;
        speed = m.type === 'crawler' ? 3.1 : 2.3;
        if (dist2D(m.x, m.z, goalX, goalZ) < 1.8) {
          m.patrolIndex = (m.patrolIndex + 1 + Math.floor(Math.random() * 2)) % cfg.patrolPoints.length;
        }
      } else if (m.aiState === 'investigation') {
        if (m.searchPos) {
          goalX = m.searchPos.x;
          goalZ = m.searchPos.z;
        }
        speed = 3.2;
      } else if (m.aiState === 'chase' && bestTarget) {
        goalX = bestTarget.x;
        goalZ = bestTarget.z;
        speed = m.type === 'watcher' ? 4.35 : m.type === 'crawler' ? 4.65 : 4.1;
      } else if (m.aiState === 'search' && m.searchPos) {
        goalX = m.searchPos.x + Math.sin(m.stateTimer * 1.4) * 5;
        goalZ = m.searchPos.z + Math.cos(m.stateTimer * 1.1) * 5;
        speed = 2.7;
      } else if (m.aiState === 'retreat') {
        const sp = cfg.monsterSpawns[0];
        goalX = sp.x;
        goalZ = sp.z;
        speed = 5.4;
      }

      const dx = goalX - m.x;
      const dz = goalZ - m.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.25) {
        const step = Math.min(d, speed * dt);
        m.x += (dx / d) * step;
        m.z += (dz / d) * step;
        m.yaw = Math.atan2(dx, dz);
      }

      // Clamp to arena
      const lim = cfg.arenaSize - 1.5;
      m.x = Math.max(-lim, Math.min(lim, m.x));
      m.z = Math.max(-lim, Math.min(lim, m.z));

      // The Imitator periodically emits false help cries
      if (m.type === 'imitator' && m.screamCooldown <= 0 && m.aiState === 'patrol') {
        m.screamCooldown = 16 + Math.random() * 14;
        const call = IMITATOR_CALLS[Math.floor(Math.random() * IMITATOR_CALLS.length)];
        m.mimicText = call;
        this.broadcast(room, {
          type: 'scary_event',
          event: {
            kind: 'imitator_call',
            x: m.x,
            y: 1.5,
            z: m.z,
            monsterType: 'imitator',
            message: call,
          },
        });
      }
    }
  }

  private updateHorrorEvents(room: RoomInstance, dt: number) {
    const alive = Array.from(room.players.values()).filter(
      (p) => p.connected && !p.downed && !p.escaped,
    );
    if (alive.length === 0) return;

    // Check if any player is isolated (>14m from teammates)
    let someoneAlone = alive.length === 1;
    if (!someoneAlone) {
      for (const p of alive) {
        const nearTeam = alive.some(
          (other) => other.id !== p.id && dist2D(p.x, p.z, other.x, other.z) < 14,
        );
        if (!nearTeam) {
          someoneAlone = true;
          break;
        }
      }
    }

    room.fearTimer -= dt * (someoneAlone ? 1.45 : 1.0);
    if (room.fearTimer > 0) return;

    room.fearTimer = 18 + Math.random() * 20;
    room.fearEventsCount++;
    const victim = alive[Math.floor(Math.random() * alive.length)];
    const roll = Math.random();
    const angle = Math.random() * Math.PI * 2;
    const dist = 7 + Math.random() * 10;

    if (roll < 0.22) {
      room.blackoutTimer = 5.5;
      this.broadcast(room, {
        type: 'scary_event',
        event: {
          kind: 'blackout',
          x: victim.x,
          y: 2,
          z: victim.z,
          message: 'Chiroqlar to‘satdan o‘chdi!',
        },
      });
    } else if (roll < 0.45) {
      this.broadcast(room, {
        type: 'scary_event',
        event: {
          kind: 'whisper',
          x: victim.x + Math.cos(angle) * dist,
          y: 1.5,
          z: victim.z + Math.sin(angle) * dist,
          message: 'Orqangizdan g‘alati shivirlash eshitildi...',
        },
      });
    } else if (roll < 0.68) {
      this.broadcast(room, {
        type: 'scary_event',
        event: {
          kind: 'door_bang',
          x: victim.x + Math.cos(angle) * dist,
          y: 1.5,
          z: victim.z + Math.sin(angle) * dist,
          message: 'Eshik ortidan qattiq zarba eshitildi!',
        },
      });
    } else if (roll < 0.85) {
      this.broadcast(room, {
        type: 'scary_event',
        event: {
          kind: 'scream',
          x: victim.x + Math.cos(angle) * (dist + 6),
          y: 1.8,
          z: victim.z + Math.sin(angle) * (dist + 6),
          message: 'Uzoqdan dahshatli qichqiriq eshitildi...',
        },
      });
    } else {
      this.broadcast(room, {
        type: 'scary_event',
        event: {
          kind: 'watcher_glimpse',
          x: victim.x + Math.cos(angle) * 14,
          y: 1.8,
          z: victim.z + Math.sin(angle) * 14,
          monsterType: 'watcher',
          message: 'Qorong‘ulikda kimdir sizni kuzatyapti...',
        },
      });
    }
  }
}
