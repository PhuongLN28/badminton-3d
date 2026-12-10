import {
  DEFAULT_CHARACTER_ID,
  isCharacterId,
  resolveMatchCharacters,
  sanitizeJerseyIndex,
} from '@shared/characters';
import { CHARACTER_STORAGE_KEY } from '@shared/config';
import type { CharacterId, GameMode } from '@shared/types';
import type { StorageLike } from './settingsStore';

/** Persisted character and per-character jersey selections for P1 and P2. */
export interface CharacterSelection {
  p1Character: CharacterId;
  p2Character: CharacterId;
  p1Jerseys: Record<CharacterId, number>;
  p2Jerseys: Record<CharacterId, number>;
}

/** Default character selection matching GAME_SPEC §15.14 (P1 Minh #257DE0, P2 Lan #F47230). */
export const DEFAULT_CHARACTER_SELECTION: Readonly<CharacterSelection> = {
  p1Character: DEFAULT_CHARACTER_ID,
  p2Character: 'lan',
  p1Jerseys: { minh: 0, lan: 0 },
  p2Jerseys: { minh: 0, lan: 0 },
};

function cloneSelection(src: Readonly<CharacterSelection>): CharacterSelection {
  return {
    p1Character: src.p1Character,
    p2Character: src.p2Character,
    p1Jerseys: { ...src.p1Jerseys },
    p2Jerseys: { ...src.p2Jerseys },
  };
}

function sanitizeJerseyMap(raw: unknown): Record<CharacterId, number> {
  if (raw === null || typeof raw !== 'object') {
    return { minh: 0, lan: 0 };
  }
  const obj = raw as Record<string, unknown>;
  return {
    minh: sanitizeJerseyIndex('minh', obj.minh),
    lan: sanitizeJerseyIndex('lan', obj.lan),
  };
}

/** Sanitize an untrusted/parsed selection payload back into a valid `CharacterSelection`. */
export function sanitizeCharacterSelection(raw: unknown): CharacterSelection {
  if (raw === null || typeof raw !== 'object') {
    return cloneSelection(DEFAULT_CHARACTER_SELECTION);
  }
  const obj = raw as Record<string, unknown>;
  return {
    p1Character: isCharacterId(obj.p1Character)
      ? obj.p1Character
      : DEFAULT_CHARACTER_SELECTION.p1Character,
    p2Character: isCharacterId(obj.p2Character)
      ? obj.p2Character
      : DEFAULT_CHARACTER_SELECTION.p2Character,
    p1Jerseys: sanitizeJerseyMap(obj.p1Jerseys),
    p2Jerseys: sanitizeJerseyMap(obj.p2Jerseys),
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
 * Load character selection from `storage` (defaults to `window.localStorage`). Never throws:
 * returns `DEFAULT_CHARACTER_SELECTION` when storage is missing, throws, or contains corrupt JSON.
 */
export function loadCharacterSelection(
  storage: StorageLike | undefined = browserStorage(),
): CharacterSelection {
  if (!storage) {
    return cloneSelection(DEFAULT_CHARACTER_SELECTION);
  }
  try {
    const rawText = storage.getItem(CHARACTER_STORAGE_KEY);
    if (rawText === null || rawText.length === 0) {
      return cloneSelection(DEFAULT_CHARACTER_SELECTION);
    }
    return sanitizeCharacterSelection(JSON.parse(rawText) as unknown);
  } catch {
    return cloneSelection(DEFAULT_CHARACTER_SELECTION);
  }
}

/**
 * Persist sanitized `selection` to `storage`. Never throws.
 * @returns `true` if saved, `false` if storage was unavailable or threw an error.
 */
export function saveCharacterSelection(
  selection: Readonly<CharacterSelection>,
  storage: StorageLike | undefined = browserStorage(),
): boolean {
  if (!storage) {
    return false;
  }
  try {
    const clean = sanitizeCharacterSelection(selection);
    storage.setItem(CHARACTER_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

/**
 * Convert UI selection into `MatchConfig` character/jersey tuples for `mode`.
 * In `'pve'`, the bot takes the opposite character to P1 with its default jersey (0).
 */
export function selectionToMatchConfig(
  selection: Readonly<CharacterSelection>,
  mode: GameMode,
): { characters: [CharacterId, CharacterId]; jerseys: [number, number] } {
  const characters = resolveMatchCharacters(mode, [
    selection.p1Character,
    selection.p2Character,
  ]);
  const j0 = sanitizeJerseyIndex(characters[0], selection.p1Jerseys[characters[0]]);
  const j1 =
    mode === 'pve'
      ? 0
      : sanitizeJerseyIndex(characters[1], selection.p2Jerseys[characters[1]]);
  return {
    characters,
    jerseys: [j0, j1],
  };
}
