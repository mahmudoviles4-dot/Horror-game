/**
 * NIGHTFALL: OXIRGI SIGNAL — Shared Types & Constants
 * Used by both frontend client and authoritative Node.js WebSocket server.
 */

export type MapId =
  | 'dark_forest'
  | 'abandoned_lab'
  | 'underground_bunker'
  | 'poolrooms'
  | 'abandoned_village';

export type MonsterType = 'watcher' | 'crawler' | 'imitator';

export type MonsterAIState =
  | 'patrol'
  | 'investigation'
  | 'chase'
  | 'search'
  | 'attack'
  | 'retreat';

export type CharacterId = 'sardor' | 'malika' | 'jasur' | 'dilnoza';

export type ItemKind =
  | 'battery'
  | 'medkit'
  | 'water'
  | 'ration'
  | 'key'
  | 'fuse'
  | 'document'
  | 'audio_tape'
  | 'fuel_can';

export type GraphicsPreset = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  suitColor: string;
  accentColor: string;
  helmetColor: string;
  description: string;
  perk: string;
  staminaBonus: number;
  batteryBonus: number;
  healBonus: number;
  stealthBonus: number;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'sardor',
    name: 'Sardor Alimov',
    role: 'Ekspeditsiya rahbari',
    suitColor: '#3a4642',
    accentColor: '#d9822b',
    helmetColor: '#252c2b',
    description: '1998-yil arxiv hujjatlarini o‘rgangan sobiq muhandis.',
    perk: '+20% chidamlilik va tezroq generator ta’miri',
    staminaBonus: 1.2,
    batteryBonus: 1.0,
    healBonus: 1.0,
    stealthBonus: 1.0,
  },
  {
    id: 'malika',
    name: 'Malika Karimova',
    role: 'Biomedik shifokor',
    suitColor: '#434b52',
    accentColor: '#6ca0b8',
    helmetColor: '#2c343b',
    description: 'Biologik hodisalar va qutqaruv bo‘yicha mutaxassis.',
    perk: '+35% medkit samaradorligi va tez qutqarish',
    staminaBonus: 1.0,
    batteryBonus: 1.0,
    healBonus: 1.35,
    stealthBonus: 1.0,
  },
  {
    id: 'jasur',
    name: 'Jasur Rustamov',
    role: 'Elektr texnik',
    suitColor: '#4a4338',
    accentColor: '#c9a23f',
    helmetColor: '#2e2a23',
    description: 'Generator va aloqa tizimlari ustasi.',
    perk: '+25% fonar batareyasi va sim ulashda tezlik',
    staminaBonus: 1.0,
    batteryBonus: 1.25,
    healBonus: 1.0,
    stealthBonus: 1.0,
  },
  {
    id: 'dilnoza',
    name: 'Dilnoza Tursunova',
    role: 'Razvedkachi',
    suitColor: '#373942',
    accentColor: '#9c5a4f',
    helmetColor: '#22242a',
    description: 'Tungi kuzatuv va jim harakatlanish bo‘yicha tajribali.',
    perk: '-30% shovqin radiusi (maxluqlar kamroq sezadi)',
    staminaBonus: 1.1,
    batteryBonus: 1.0,
    healBonus: 1.0,
    stealthBonus: 0.7,
  },
];

export interface InventoryItem {
  id: string;
  kind: ItemKind;
  label: string;
  quantity: number;
  code?: string;
}

export interface PlayerNetState {
  id: string;
  nickname: string;
  characterId: CharacterId;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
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
  inventory: InventoryItem[];
}

export interface MonsterNetState {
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
  screamCooldown: number;
  mimicText?: string;
}

export interface WorldItemState {
  id: string;
  kind: ItemKind;
  label: string;
  x: number;
  y: number;
  z: number;
  picked: boolean;
  code?: string;
  noteText?: string;
}

export interface DoorState {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  width: number;
  height: number;
  open: boolean;
  locked: boolean;
  requiresKey?: boolean;
  keypadCode?: string;
  dualSwitchId?: string;
  isExit?: boolean;
}

export interface GeneratorState {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  progress: number; // 0..100
  running: boolean;
  requiresFuse: boolean;
  fuseInserted: boolean;
  wireSolved: boolean;
}

export interface DualSwitchState {
  id: string;
  label: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  active1: boolean;
  active2: boolean;
  completed: boolean;
  timer: number;
}

export interface TerminalState {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  activated: boolean;
  codeHint: string;
}

export interface MissionObjectives {
  generatorsOn: number;
  generatorsTotal: number;
  docsFound: number;
  docsTotal: number;
  terminalsOn: number;
  terminalsTotal: number;
  keypadSolved: boolean;
  exitUnlocked: boolean;
  keypadCode: string;
  dualSwitchDone: boolean;
  requiresDualSwitch: boolean;
  audioClueFound: boolean;
}

export type GamePhase = 'lobby' | 'playing' | 'victory' | 'gameover';

export interface RoomStateSnapshot {
  code: string;
  isPrivate: boolean;
  mapId: MapId;
  phase: GamePhase;
  hostId: string;
  players: PlayerNetState[];
  monsters: MonsterNetState[];
  items: WorldItemState[];
  doors: DoorState[];
  generators: GeneratorState[];
  terminals: TerminalState[];
  dualSwitch: DualSwitchState | null;
  objectives: MissionObjectives;
  powerOnline: boolean;
  blackoutTimer: number;
  elapsedTime: number;
  fearEventsCount: number;
  seed: number;
  matchResultReason?: string;
}

export interface ControlSettings {
  graphics: GraphicsPreset;
  sensitivity: number; // 0.3..2.5
  gyroscope: boolean;
  vibration: boolean;
  autoRun: boolean;
  masterVolume: number; // 0..1
  voiceVolume: number; // 0..1
  muted: boolean;
  micEnabled: boolean;
  walkieMode: boolean;
  buttonScale: number; // 0.75..1.35
  leftHanded: boolean;
  invertY: boolean;
  showFps: boolean;
  joystickOffset: { x: number; y: number };
  actionsOffset: { x: number; y: number };
  customizeControls: boolean;
}

export const DEFAULT_SETTINGS: ControlSettings = {
  graphics: 'HIGH',
  sensitivity: 1.0,
  gyroscope: false,
  vibration: true,
  autoRun: false,
  masterVolume: 0.85,
  voiceVolume: 0.9,
  muted: false,
  micEnabled: false,
  walkieMode: false,
  buttonScale: 1.0,
  leftHanded: false,
  invertY: false,
  showFps: true,
  joystickOffset: { x: 0, y: 0 },
  actionsOffset: { x: 0, y: 0 },
  customizeControls: false,
};

export interface PlayerSaveData {
  nickname: string;
  characterId: CharacterId;
  lastMapId: MapId;
  friends: string[];
  matchesPlayed: number;
  escapes: number;
  documentsCollected: number;
  settings: ControlSettings;
}

export interface PublicRoomSummary {
  code: string;
  mapId: MapId;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: GamePhase;
}

export interface ScaryEventPayload {
  kind:
    | 'scream'
    | 'whisper'
    | 'door_bang'
    | 'blackout'
    | 'watcher_glimpse'
    | 'imitator_call'
    | 'footstep_ghost'
    | 'jumpscare';
  x: number;
  y: number;
  z: number;
  message?: string;
  monsterType?: MonsterType;
  targetPlayerId?: string;
}

export const MAX_PLAYERS_PER_ROOM = 4;
export const PLAYER_EYE_HEIGHT = 1.68;
export const PLAYER_CROUCH_HEIGHT = 1.05;
export const PLAYER_RADIUS = 0.42;
