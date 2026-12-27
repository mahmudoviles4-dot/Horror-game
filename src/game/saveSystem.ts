import { DEFAULT_SETTINGS, PlayerSaveData } from '../shared/types';

const STORAGE_KEY = 'nightfall_oxirgi_signal_save_v1';

export function loadSaveData(): PlayerSaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultSave();
    }
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    return {
      nickname: parsed.nickname || `Operativ_${Math.floor(100 + Math.random() * 899)}`,
      characterId: parsed.characterId || 'sardor',
      lastMapId: parsed.lastMapId || 'dark_forest',
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      matchesPlayed: Number(parsed.matchesPlayed) || 0,
      escapes: Number(parsed.escapes) || 0,
      documentsCollected: Number(parsed.documentsCollected) || 0,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        joystickOffset: parsed.settings?.joystickOffset || { x: 0, y: 0 },
        actionsOffset: parsed.settings?.actionsOffset || { x: 0, y: 0 },
      },
    };
  } catch {
    return createDefaultSave();
  }
}

export function createDefaultSave(): PlayerSaveData {
  return {
    nickname: `Operativ_${Math.floor(100 + Math.random() * 899)}`,
    characterId: 'sardor',
    lastMapId: 'dark_forest',
    friends: [],
    matchesPlayed: 0,
    escapes: 0,
    documentsCollected: 0,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function persistSaveData(data: PlayerSaveData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues
  }
}
