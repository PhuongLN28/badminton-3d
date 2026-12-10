import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { CHARACTER_STORAGE_KEY } from '@shared/config';
import { createMatchSim } from '@shared/match/matchSim';
import {
  DEFAULT_CHARACTER_SELECTION,
  loadCharacterSelection,
  sanitizeCharacterSelection,
  saveCharacterSelection,
  selectionToMatchConfig,
  type CharacterSelection,
} from '../../../src/client/ui/characterStore';
import type { StorageLike } from '../../../src/client/ui/settingsStore';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

let warn: MockInstance;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Chọn nhân vật và lưu trữ (P9-U08)', () => {
  it('P9-U08 Chọn nhân vật: MatchConfig nhận characters/jerseys, PvE bot nhận nhân vật còn lại, localStorage bền và tự hồi phục khi hỏng', () => {
    // 1. MatchConfig accepts characters and jerseys; PvE enforces opposite character for bot
    const pveLan = createMatchSim();
    expect(
      pveLan.startMatch({
        mode: 'pve',
        characters: ['lan', 'lan'],
        jerseys: [2, 3],
      }),
    ).toBe(true);
    expect(pveLan.state.cfg.characters).toEqual(['lan', 'minh']);
    expect(pveLan.state.cfg.jerseys).toEqual([2, 3]);
    expect(pveLan.state.rally.players[0].character).toBe('lan');
    expect(pveLan.state.rally.players[1].character).toBe('minh');

    const pveMinh = createMatchSim();
    pveMinh.startMatch({ mode: 'pve', characters: ['minh', 'minh'], jerseys: [1, 0] });
    expect(pveMinh.state.cfg.characters).toEqual(['minh', 'lan']);

    // Local mode allows same or different characters on both sides
    const localMirror = createMatchSim();
    localMirror.startMatch({ mode: 'local', characters: ['lan', 'lan'], jerseys: [1, 3] });
    expect(localMirror.state.cfg.characters).toEqual(['lan', 'lan']);
    expect(localMirror.state.cfg.jerseys).toEqual([1, 3]);
    expect(warn).not.toHaveBeenCalled();

    // 2. localStorage persistence round-trip
    const storage = createMemoryStorage();
    const custom: CharacterSelection = {
      p1Character: 'lan',
      p2Character: 'minh',
      p1Jerseys: { minh: 2, lan: 3 },
      p2Jerseys: { minh: 1, lan: 2 },
    };
    expect(saveCharacterSelection(custom, storage)).toBe(true);
    expect(loadCharacterSelection(storage)).toEqual(custom);
    expect(selectionToMatchConfig(custom, 'pve')).toEqual({
      characters: ['lan', 'minh'],
      jerseys: [3, 0],
    });
    expect(selectionToMatchConfig(custom, 'local')).toEqual({
      characters: ['lan', 'minh'],
      jerseys: [3, 1],
    });

    // 3. Corrupt JSON or out-of-range / wrong-type values fall back safely to defaults (Minh, jersey 0)
    const brokenJson = createMemoryStorage({
      [CHARACTER_STORAGE_KEY]: '{not valid json',
    });
    expect(loadCharacterSelection(brokenJson)).toEqual(DEFAULT_CHARACTER_SELECTION);

    const weirdValues = createMemoryStorage({
      [CHARACTER_STORAGE_KEY]: JSON.stringify({
        p1Character: 'unknown_char',
        p2Character: 42,
        p1Jerseys: { minh: -1, lan: 99 },
        p2Jerseys: { minh: Number.NaN, lan: 'bad' },
      }),
    });
    expect(loadCharacterSelection(weirdValues)).toEqual(DEFAULT_CHARACTER_SELECTION);

    // 4. Throwing / missing storage never throws and returns defaults
    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(loadCharacterSelection(throwingStorage)).toEqual(DEFAULT_CHARACTER_SELECTION);
    expect(saveCharacterSelection(custom, throwingStorage)).toBe(false);
    expect(loadCharacterSelection(undefined)).toEqual(DEFAULT_CHARACTER_SELECTION);
    expect(sanitizeCharacterSelection(null)).toEqual(DEFAULT_CHARACTER_SELECTION);
  });
});
