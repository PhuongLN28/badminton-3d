import {
  AUDIO_DEFAULT_MASTER_VOLUME,
  AUDIO_DEFAULT_SFX_VOLUME,
  DEFAULT_CAMERA_MODE,
  DEFAULT_MATCH_CONFIG,
  GAME_SPEED_PRESETS,
  SETTINGS_STORAGE_KEY,
} from '@shared/config';
import type { CameraMode, GameSpeedPreset, GamesToWin, PointsToWin } from '@shared/types';

/** Persisted user settings, per GAME_SPEC §11 and §15.19. */
export interface GameSettings {
  pointsToWin: PointsToWin;
  gamesToWin: GamesToWin;
  gameSpeed: GameSpeedPreset;
  /** Master volume in `[0, 1]`. */
  masterVolume: number;
  /** Sound effects volume in `[0, 1]`. */
  sfxVolume: number;
  shadowsEnabled: boolean;
  debugEnabled: boolean;
  cameraMode: CameraMode;
}

/** Minimal storage interface allowing deterministic unit tests without DOM globals. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Default settings matching GAME_SPEC §3, §7.1, §11, §12. */
export const DEFAULT_GAME_SETTINGS: Readonly<GameSettings> = {
  pointsToWin: DEFAULT_MATCH_CONFIG.pointsToWin,
  gamesToWin: DEFAULT_MATCH_CONFIG.gamesToWin,
  gameSpeed: 1.0,
  masterVolume: AUDIO_DEFAULT_MASTER_VOLUME,
  sfxVolume: AUDIO_DEFAULT_SFX_VOLUME,
  shadowsEnabled: true,
  debugEnabled: false,
  cameraMode: DEFAULT_CAMERA_MODE,
};

const VALID_POINTS: readonly PointsToWin[] = [5, 11, 21];
const VALID_GAMES: readonly GamesToWin[] = [1, 2];

function isCameraMode(val: unknown): val is CameraMode {
  return val === 'chase' || val === 'side';
}

function clamp01(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return fallback;
  }
  if (val < 0) return 0;
  if (val > 1) return 1;
  return val;
}

function isPointsPreset(val: unknown): val is PointsToWin {
  return typeof val === 'number' && (VALID_POINTS as readonly number[]).includes(val);
}

function isGamesPreset(val: unknown): val is GamesToWin {
  return typeof val === 'number' && (VALID_GAMES as readonly number[]).includes(val);
}

function isSpeedPreset(val: unknown): val is GameSpeedPreset {
  return typeof val === 'number' && (GAME_SPEED_PRESETS as readonly number[]).includes(val);
}

/** Sanitize an untrusted/parsed settings payload back into a valid `GameSettings` object. */
export function sanitizeSettings(raw: unknown): GameSettings {
  if (raw === null || typeof raw !== 'object') {
    return { ...DEFAULT_GAME_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    pointsToWin: isPointsPreset(obj.pointsToWin)
      ? obj.pointsToWin
      : DEFAULT_GAME_SETTINGS.pointsToWin,
    gamesToWin: isGamesPreset(obj.gamesToWin) ? obj.gamesToWin : DEFAULT_GAME_SETTINGS.gamesToWin,
    gameSpeed: isSpeedPreset(obj.gameSpeed) ? obj.gameSpeed : DEFAULT_GAME_SETTINGS.gameSpeed,
    masterVolume: clamp01(obj.masterVolume, DEFAULT_GAME_SETTINGS.masterVolume),
    sfxVolume: clamp01(obj.sfxVolume, DEFAULT_GAME_SETTINGS.sfxVolume),
    shadowsEnabled:
      typeof obj.shadowsEnabled === 'boolean'
        ? obj.shadowsEnabled
        : DEFAULT_GAME_SETTINGS.shadowsEnabled,
    debugEnabled:
      typeof obj.debugEnabled === 'boolean'
        ? obj.debugEnabled
        : DEFAULT_GAME_SETTINGS.debugEnabled,
    cameraMode: isCameraMode(obj.cameraMode)
      ? obj.cameraMode
      : DEFAULT_GAME_SETTINGS.cameraMode,
  };
}

function browserStorage(): StorageLike | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Load settings from `storage` (defaults to `window.localStorage`). Never throws: returns
 * `DEFAULT_GAME_SETTINGS` when storage is unavailable, throws, or contains corrupt JSON.
 */
export function loadSettings(storage: StorageLike | undefined = browserStorage()): GameSettings {
  if (!storage) {
    return { ...DEFAULT_GAME_SETTINGS };
  }
  try {
    const rawText = storage.getItem(SETTINGS_STORAGE_KEY);
    if (rawText === null || rawText.length === 0) {
      return { ...DEFAULT_GAME_SETTINGS };
    }
    return sanitizeSettings(JSON.parse(rawText) as unknown);
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

/**
 * Persist sanitized `settings` to `storage` (defaults to `window.localStorage`). Never throws.
 * @returns `true` if saved, `false` if storage was unavailable or threw an error.
 */
export function saveSettings(
  settings: Readonly<GameSettings>,
  storage: StorageLike | undefined = browserStorage(),
): boolean {
  if (!storage) {
    return false;
  }
  try {
    const clean = sanitizeSettings(settings);
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}
