import { EQUIPMENT_STORAGE_KEY } from '@shared/config';
import {
  DEFAULT_EQUIPMENT,
  cloneEquipment,
  sanitizeEquipment,
} from '@shared/items/equipment';
import type { CharacterId, Equipment, GameMode } from '@shared/types';
import type { StorageLike } from './settingsStore';

/** Persisted per-character equipment loadouts for P1 and P2. */
export interface EquipmentSelection {
  p1: Record<CharacterId, Equipment>;
  p2: Record<CharacterId, Equipment>;
}

/** Default equipment selection (Vợt Gió Nhẹ, no optional shoe/headband). */
export const DEFAULT_EQUIPMENT_SELECTION: Readonly<EquipmentSelection> = {
  p1: {
    minh: cloneEquipment(DEFAULT_EQUIPMENT),
    lan: cloneEquipment(DEFAULT_EQUIPMENT),
  },
  p2: {
    minh: cloneEquipment(DEFAULT_EQUIPMENT),
    lan: cloneEquipment(DEFAULT_EQUIPMENT),
  },
};

function cloneSelection(src: Readonly<EquipmentSelection>): EquipmentSelection {
  return {
    p1: {
      minh: cloneEquipment(src.p1.minh),
      lan: cloneEquipment(src.p1.lan),
    },
    p2: {
      minh: cloneEquipment(src.p2.minh),
      lan: cloneEquipment(src.p2.lan),
    },
  };
}

function sanitizeSlotMap(raw: unknown): Record<CharacterId, Equipment> {
  if (raw === null || typeof raw !== 'object') {
    return {
      minh: cloneEquipment(DEFAULT_EQUIPMENT),
      lan: cloneEquipment(DEFAULT_EQUIPMENT),
    };
  }
  const obj = raw as Record<string, unknown>;
  return {
    minh: sanitizeEquipment(obj.minh),
    lan: sanitizeEquipment(obj.lan),
  };
}

/** Sanitize untrusted/parsed equipment selection back into valid loadouts. */
export function sanitizeEquipmentSelection(raw: unknown): EquipmentSelection {
  if (raw === null || typeof raw !== 'object') {
    return cloneSelection(DEFAULT_EQUIPMENT_SELECTION);
  }
  const obj = raw as Record<string, unknown>;
  return {
    p1: sanitizeSlotMap(obj.p1),
    p2: sanitizeSlotMap(obj.p2),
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
 * Load equipment selection from `storage` (defaults to `window.localStorage`). Never throws.
 */
export function loadEquipmentSelection(
  storage: StorageLike | undefined = browserStorage(),
): EquipmentSelection {
  if (!storage) {
    return cloneSelection(DEFAULT_EQUIPMENT_SELECTION);
  }
  try {
    const rawText = storage.getItem(EQUIPMENT_STORAGE_KEY);
    if (rawText === null || rawText.length === 0) {
      return cloneSelection(DEFAULT_EQUIPMENT_SELECTION);
    }
    return sanitizeEquipmentSelection(JSON.parse(rawText) as unknown);
  } catch {
    return cloneSelection(DEFAULT_EQUIPMENT_SELECTION);
  }
}

/**
 * Persist sanitized equipment selection to `storage`. Never throws.
 */
export function saveEquipmentSelection(
  selection: Readonly<EquipmentSelection>,
  storage: StorageLike | undefined = browserStorage(),
): boolean {
  if (!storage) {
    return false;
  }
  try {
    const clean = sanitizeEquipmentSelection(selection);
    storage.setItem(EQUIPMENT_STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

/**
 * Convert UI equipment selection into `MatchConfig.equipment` tuple `[P1, P2]` for `mode`.
 * In `'pve'`, the bot uses default equipment (`Vợt Gió Nhẹ`) per `GAME_SPEC §15.16` and `P10-U08`.
 */
export function equipmentSelectionToMatchConfig(
  selection: Readonly<EquipmentSelection>,
  characters: readonly [CharacterId, CharacterId],
  mode: GameMode,
): [Equipment, Equipment] {
  const eq0 = cloneEquipment(selection.p1[characters[0]]);
  const eq1 =
    mode === 'pve'
      ? cloneEquipment(DEFAULT_EQUIPMENT)
      : cloneEquipment(selection.p2[characters[1]]);
  return [eq0, eq1];
}
