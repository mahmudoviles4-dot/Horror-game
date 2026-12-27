import {
  CharacterId,
  ItemKind,
  MapId,
  PublicRoomSummary,
  RoomStateSnapshot,
  ScaryEventPayload,
} from './types';

export type ClientMessage =
  | {
      type: 'create_room';
      nickname: string;
      characterId: CharacterId;
      mapId: MapId;
      isPrivate: boolean;
    }
  | {
      type: 'join_room';
      code: string;
      nickname: string;
      characterId: CharacterId;
    }
  | {
      type: 'reconnect';
      code: string;
      playerId: string;
    }
  | {
      type: 'list_rooms';
    }
  | {
      type: 'leave_room';
    }
  | {
      type: 'select_character';
      characterId: CharacterId;
    }
  | {
      type: 'select_map';
      mapId: MapId;
    }
  | {
      type: 'set_ready';
      ready: boolean;
    }
  | {
      type: 'start_game';
    }
  | {
      type: 'restart_game';
    }
  | {
      type: 'player_input';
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
      stamina: number;
      speaking: boolean;
      noiseLevel: number;
    }
  | {
      type: 'pickup_item';
      itemId: string;
    }
  | {
      type: 'use_item';
      kind: ItemKind;
    }
  | {
      type: 'interact_door';
      doorId: string;
      code?: string;
    }
  | {
      type: 'interact_generator';
      generatorId: string;
      action: 'fuse' | 'wire_complete' | 'repair_tick';
    }
  | {
      type: 'activate_terminal';
      terminalId: string;
    }
  | {
      type: 'press_dual_switch';
      slot: 1 | 2;
    }
  | {
      type: 'revive_player';
      targetPlayerId: string;
    }
  | {
      type: 'chat_message';
      text: string;
    }
  | {
      type: 'webrtc_signal';
      targetPlayerId: string;
      signal: Record<string, unknown>;
    }
  | {
      type: 'ping';
      t: number;
    };

export type ServerMessage =
  | {
      type: 'welcome';
      playerId: string;
      room: RoomStateSnapshot;
    }
  | {
      type: 'room_list';
      rooms: PublicRoomSummary[];
    }
  | {
      type: 'state';
      room: RoomStateSnapshot;
    }
  | {
      type: 'error';
      message: string;
    }
  | {
      type: 'chat';
      id: string;
      senderId: string;
      senderName: string;
      text: string;
      timestamp: number;
      isSystem?: boolean;
    }
  | {
      type: 'scary_event';
      event: ScaryEventPayload;
    }
  | {
      type: 'note_unlocked';
      title: string;
      text: string;
      kind: 'document' | 'audio_tape';
    }
  | {
      type: 'webrtc_signal';
      fromPlayerId: string;
      signal: Record<string, unknown>;
    }
  | {
      type: 'pong';
      t: number;
      serverTime: number;
    };
