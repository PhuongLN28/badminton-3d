import { describe, expect, it } from 'vitest';
import { SETTINGS_STORAGE_KEY } from '@shared/config';
import {
  DEFAULT_GAME_SETTINGS,
  loadSettings,
  sanitizeSettings,
  saveSettings,
  type GameSettings,
  type StorageLike,
} from '../../../src/client/ui/settingsStore';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('Cài đặt người chơi (settingsStore)', () => {
  it('P6-U06 Cài đặt: lưu và đọc lại từ localStorage; localStorage lỗi → dùng mặc định', () => {
    const storage = createMemoryStorage();

    // 1. Lưu và đọc lại đủ 7 trường
    const custom: GameSettings = {
      pointsToWin: 21,
      gamesToWin: 2,
      gameSpeed: 1.15,
      masterVolume: 0.45,
      sfxVolume: 0.7,
      shadowsEnabled: false,
      debugEnabled: true,
      cameraMode: 'side',
    };
    expect(saveSettings(custom, storage)).toBe(true);
    expect(loadSettings(storage)).toEqual(custom);

    // 2. Dữ liệu JSON hỏng hoặc sai kiểu -> trả mặc định / chuẩn hóa an toàn
    const brokenJsonStorage = createMemoryStorage({
      [SETTINGS_STORAGE_KEY]: '{not valid json',
    });
    expect(loadSettings(brokenJsonStorage)).toEqual(DEFAULT_GAME_SETTINGS);

    const weirdValuesStorage = createMemoryStorage({
      [SETTINGS_STORAGE_KEY]: JSON.stringify({
        pointsToWin: 99,
        gamesToWin: 5,
        gameSpeed: 9.9,
        masterVolume: -0.5,
        sfxVolume: 4.2,
        shadowsEnabled: 'yes',
        debugEnabled: 123,
        cameraMode: 'birds-eye',
      }),
    });
    expect(loadSettings(weirdValuesStorage)).toEqual({
      pointsToWin: DEFAULT_GAME_SETTINGS.pointsToWin,
      gamesToWin: DEFAULT_GAME_SETTINGS.gamesToWin,
      gameSpeed: DEFAULT_GAME_SETTINGS.gameSpeed,
      masterVolume: 0,
      sfxVolume: 1,
      shadowsEnabled: DEFAULT_GAME_SETTINGS.shadowsEnabled,
      debugEnabled: DEFAULT_GAME_SETTINGS.debugEnabled,
      cameraMode: DEFAULT_GAME_SETTINGS.cameraMode,
    });

    // 3. localStorage ném lỗi (vd. chế độ riêng tư bị chặn) -> không ném lỗi, dùng mặc định
    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(loadSettings(throwingStorage)).toEqual(DEFAULT_GAME_SETTINGS);
    expect(saveSettings(custom, throwingStorage)).toBe(false);

    // 4. Thiếu storage hoàn toàn -> mặc định
    expect(loadSettings(undefined)).toEqual(DEFAULT_GAME_SETTINGS);
    expect(sanitizeSettings(null)).toEqual(DEFAULT_GAME_SETTINGS);
  });
});
