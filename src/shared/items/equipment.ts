import {
  DEFAULT_RACKET_ID,
  EQUIP_ENDURANCE_BAND_REGEN_BONUS,
  EQUIP_FEATHER_RACKET_HEAD_SCALE,
  EQUIP_FEATHER_RACKET_POWER,
  EQUIP_FEATHER_RACKET_REACH_BONUS,
  EQUIP_JUMP_SHOES_JUMP,
  EQUIP_JUMP_SHOES_SOLE_HEIGHT_SCALE,
  EQUIP_RACKET_DEFAULT_HEAD_SCALE,
  EQUIP_SPEED_SHOES_SOLE_HEIGHT_SCALE,
  EQUIP_SPEED_SHOES_SPEED,
  EQUIP_THUNDER_RACKET_POWER,
  EQUIP_THUNDER_RACKET_SWING_SPEED,
  EQUIP_WIND_RACKET_CONTROL,
} from '../config';
import type { Equipment, HeadbandId, RacketId, ShoeId } from '../types';

/** Ordered list of selectable rackets, per GAME_SPEC §15.16. */
export const RACKET_IDS: readonly RacketId[] = ['light_breeze', 'thunder', 'feather_light'];

/** Ordered list of selectable shoes, per GAME_SPEC §15.16. */
export const SHOE_IDS: readonly ShoeId[] = ['speed_shoes', 'jump_shoes'];

/** Ordered list of selectable headbands, per GAME_SPEC §15.16. */
export const HEADBAND_IDS: readonly HeadbandId[] = ['endurance_band'];

/** Default pre-match equipment loadout (Vợt Gió Nhẹ, no optional shoe/headband). */
export const DEFAULT_EQUIPMENT: Readonly<Equipment> = Object.freeze({
  racket: DEFAULT_RACKET_ID,
  shoe: null,
  headband: null,
});

/** Empty/unequipped loadout used by neutral baseline tests (`P10-U01`, `P10-U02`). */
export const NO_EQUIPMENT: Readonly<{
  readonly racket: null;
  readonly shoe: null;
  readonly headband: null;
}> = Object.freeze({
  racket: null,
  shoe: null,
  headband: null,
});

/** Additive stat and percentage modifiers granted by a single equipment item. */
export interface EquipmentModifiers {
  readonly power: number;
  readonly speed: number;
  readonly jump: number;
  readonly control: number;
  readonly swingSpeed: number;
  readonly hitboxReachBonus: number;
  readonly staminaRegenBonus: number;
}

/** Racket specification including stat modifiers and 3D appearance overrides. */
export interface RacketSpec {
  readonly id: RacketId;
  readonly modifiers: Readonly<EquipmentModifiers>;
  readonly frameHex: string;
  readonly accentHex: string | null;
  readonly headScale: number;
}

/** Shoe specification including stat modifiers and 3D appearance overrides. */
export interface ShoeSpec {
  readonly id: ShoeId;
  readonly modifiers: Readonly<EquipmentModifiers>;
  readonly upperHex: string;
  readonly soleHex: string;
  readonly soleHeightScale: number;
}

/** Headband specification including stat modifiers and 3D appearance overrides. */
export interface HeadbandSpec {
  readonly id: HeadbandId;
  readonly modifiers: Readonly<EquipmentModifiers>;
  readonly colorHex: string;
}

const ZERO_MODS: EquipmentModifiers = {
  power: 0,
  speed: 0,
  jump: 0,
  control: 0,
  swingSpeed: 0,
  hitboxReachBonus: 0,
  staminaRegenBonus: 0,
};

/** Authoritative catalog of rackets, per GAME_SPEC §15.16 and PDF p.4. */
export const RACKET_SPECS: Readonly<Record<RacketId, RacketSpec>> = {
  light_breeze: {
    id: 'light_breeze',
    modifiers: { ...ZERO_MODS, control: EQUIP_WIND_RACKET_CONTROL },
    frameHex: '#257DE0',
    accentHex: null,
    headScale: EQUIP_RACKET_DEFAULT_HEAD_SCALE,
  },
  thunder: {
    id: 'thunder',
    modifiers: {
      ...ZERO_MODS,
      power: EQUIP_THUNDER_RACKET_POWER,
      swingSpeed: EQUIP_THUNDER_RACKET_SWING_SPEED,
    },
    frameHex: '#DC2626',
    accentHex: '#FACC15',
    headScale: EQUIP_RACKET_DEFAULT_HEAD_SCALE,
  },
  feather_light: {
    id: 'feather_light',
    modifiers: {
      ...ZERO_MODS,
      power: EQUIP_FEATHER_RACKET_POWER,
      hitboxReachBonus: EQUIP_FEATHER_RACKET_REACH_BONUS,
    },
    frameHex: '#0F766E',
    accentHex: null,
    headScale: EQUIP_FEATHER_RACKET_HEAD_SCALE,
  },
};

/** Authoritative catalog of shoes, per GAME_SPEC §15.16 and PDF p.4. */
export const SHOE_SPECS: Readonly<Record<ShoeId, ShoeSpec>> = {
  speed_shoes: {
    id: 'speed_shoes',
    modifiers: { ...ZERO_MODS, speed: EQUIP_SPEED_SHOES_SPEED },
    upperHex: '#257DE0',
    soleHex: '#1E293B',
    soleHeightScale: EQUIP_SPEED_SHOES_SOLE_HEIGHT_SCALE,
  },
  jump_shoes: {
    id: 'jump_shoes',
    modifiers: { ...ZERO_MODS, jump: EQUIP_JUMP_SHOES_JUMP },
    upperHex: '#F47230',
    soleHex: '#F8FAFC',
    soleHeightScale: EQUIP_JUMP_SHOES_SOLE_HEIGHT_SCALE,
  },
};

/** Authoritative catalog of headbands, per GAME_SPEC §15.16 and PDF p.4. */
export const HEADBAND_SPECS: Readonly<Record<HeadbandId, HeadbandSpec>> = {
  endurance_band: {
    id: 'endurance_band',
    modifiers: { ...ZERO_MODS, staminaRegenBonus: EQUIP_ENDURANCE_BAND_REGEN_BONUS },
    colorHex: '#7C3AED',
  },
};

/** Type guard for valid `RacketId`. */
export function isRacketId(value: unknown): value is RacketId {
  return value === 'light_breeze' || value === 'thunder' || value === 'feather_light';
}

/** Type guard for valid `ShoeId`. */
export function isShoeId(value: unknown): value is ShoeId {
  return value === 'speed_shoes' || value === 'jump_shoes';
}

/** Type guard for valid `HeadbandId`. */
export function isHeadbandId(value: unknown): value is HeadbandId {
  return value === 'endurance_band';
}

/** Clone an `Equipment` object cleanly. */
export function cloneEquipment(src: Readonly<Equipment>): Equipment {
  return {
    racket: src.racket,
    shoe: src.shoe,
    headband: src.headband,
  };
}

/** Check shallow structural equality of two `Equipment` loadouts. */
export function equipmentEquals(
  a: Readonly<Equipment> | null | undefined,
  b: Readonly<Equipment> | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.racket === b.racket && a.shoe === b.shoe && a.headband === b.headband;
}

/**
 * Sanitize untrusted/raw equipment data into a valid `Equipment` loadout,
 * falling back slot-by-slot to `fallback` (defaults to `DEFAULT_EQUIPMENT`).
 */
export function sanitizeEquipment(
  raw: unknown,
  fallback: Readonly<Equipment> = DEFAULT_EQUIPMENT,
): Equipment {
  if (raw === null || typeof raw !== 'object') {
    return cloneEquipment(fallback);
  }
  const obj = raw as Record<string, unknown>;
  const racket: RacketId = isRacketId(obj.racket) ? obj.racket : fallback.racket;
  const shoe: ShoeId | null =
    obj.shoe === null ? null : isShoeId(obj.shoe) ? obj.shoe : obj.shoe === undefined ? fallback.shoe : null;
  const headband: HeadbandId | null =
    obj.headband === null
      ? null
      : isHeadbandId(obj.headband)
        ? obj.headband
        : obj.headband === undefined
          ? fallback.headband
          : null;
  return { racket, shoe, headband };
}

/**
 * Merge a partial equipment patch onto `base`, logging a warning and ignoring invalid slot IDs.
 */
export function mergeEquipment(
  base: Readonly<Equipment>,
  patch: Readonly<Partial<Equipment>>,
): Equipment {
  let racket = base.racket;
  if (patch.racket !== undefined) {
    if (isRacketId(patch.racket)) {
      racket = patch.racket;
    } else {
      console.warn(`equipment: unknown racket ${String(patch.racket)} ignored`);
    }
  }
  let shoe = base.shoe;
  if (patch.shoe !== undefined) {
    if (patch.shoe === null || isShoeId(patch.shoe)) {
      shoe = patch.shoe;
    } else {
      console.warn(`equipment: unknown shoe ${String(patch.shoe)} ignored`);
    }
  }
  let headband = base.headband;
  if (patch.headband !== undefined) {
    if (patch.headband === null || isHeadbandId(patch.headband)) {
      headband = patch.headband;
    } else {
      console.warn(`equipment: unknown headband ${String(patch.headband)} ignored`);
    }
  }
  return { racket, shoe, headband };
}
