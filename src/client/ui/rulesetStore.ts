import { DEFAULT_RULESET, RULESET_STORAGE_KEY } from '@shared/config';
import { isRuleset } from '@shared/items/powerups';
import type { Ruleset } from '@shared/types';
import type { StorageLike } from './settingsStore';

export { RULESET_STORAGE_KEY };

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Clamp and validate a raw ruleset value loaded from storage, falling back to `DEFAULT_RULESET`.
 */
export function sanitizeRuleset(raw: unknown): Ruleset {
  return isRuleset(raw) ? raw : DEFAULT_RULESET;
}

/**
 * Load the persisted match ruleset (`'competitive'` | `'fun'`) from `localStorage`.
 */
export function loadRuleset(storage: StorageLike | null = defaultStorage()): Ruleset {
  if (!storage) {
    return DEFAULT_RULESET;
  }
  try {
    const raw = storage.getItem(RULESET_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_RULESET;
    }
    return sanitizeRuleset(raw);
  } catch {
    return DEFAULT_RULESET;
  }
}

/**
 * Persist the selected match ruleset (`'competitive'` | `'fun'`) to `localStorage`.
 */
export function saveRuleset(
  ruleset: Ruleset,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(RULESET_STORAGE_KEY, sanitizeRuleset(ruleset));
  } catch {
    // Ignore quota or disabled-storage errors just like settingsStore.
  }
}
