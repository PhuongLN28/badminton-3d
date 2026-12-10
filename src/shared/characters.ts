import { CHARACTER_REF_HEIGHT_M, HITBOX_OVERHEAD } from './config';
import type { CharacterId, CharacterStats, GameMode } from './types';

/** Ordered list of playable plush characters, per GAME_SPEC §15.14. */
export const CHARACTER_IDS: readonly CharacterId[] = ['minh', 'lan'];

/** Default character assigned when storage is missing or corrupt. */
export const DEFAULT_CHARACTER_ID: CharacterId = 'minh';

/** Default match character pair `[P1, P2]`. */
export const DEFAULT_MATCH_CHARACTERS: readonly [CharacterId, CharacterId] = ['minh', 'lan'];

/** Default jersey index pair `[P1, P2]` (index 0 = default color). */
export const DEFAULT_MATCH_JERSEYS: readonly [number, number] = [0, 0];

/** One selectable jersey color option for a character. */
export interface JerseyOption {
  readonly id: string;
  readonly hex: string;
  /** High-contrast variant used for HUD accents on dark backgrounds. */
  readonly hudAccentHex: string;
}

/** Complete plush character palette from GAME_SPEC §15.14 and PDF pages 2–3. */
export interface CharacterColors {
  readonly fur: string;
  readonly muzzle: string;
  readonly earInner: string;
  readonly jersey: string;
  readonly bottom: string;
  readonly racketFrame: string;
  readonly shoe: string;
}

/** Pure data specification for one playable character. */
export interface CharacterSpec {
  readonly id: CharacterId;
  readonly heightM: number;
  readonly baseStats: Readonly<CharacterStats>;
  readonly jerseyNumber: string;
  readonly backLabel: string;
  readonly colors: Readonly<CharacterColors>;
  readonly jerseys: readonly [JerseyOption, JerseyOption, JerseyOption, JerseyOption];
}

/** Authoritative character specs for Minh and Lan, per GAME_SPEC §15.14. */
export const CHARACTER_SPECS: Readonly<Record<CharacterId, CharacterSpec>> = {
  minh: {
    id: 'minh',
    heightM: 1.75,
    baseStats: { power: 8, speed: 6, jump: 7, control: 5 },
    jerseyNumber: '07',
    backLabel: 'MINH',
    colors: {
      fur: '#B07A4F',
      muzzle: '#EBCDA6',
      earInner: '#D5A77B',
      jersey: '#257DE0',
      bottom: '#1B2A41',
      racketFrame: '#14202E',
      shoe: '#F4F6F8',
    },
    jerseys: [
      { id: 'blue', hex: '#257DE0', hudAccentHex: '#257DE0' },
      { id: 'green', hex: '#2E7D4E', hudAccentHex: '#34D399' },
      { id: 'black', hex: '#14202E', hudAccentHex: '#94A3B8' },
      { id: 'yellow', hex: '#FACC15', hudAccentHex: '#FACC15' },
    ],
  },
  lan: {
    id: 'lan',
    heightM: 1.65,
    baseStats: { power: 6, speed: 8, jump: 6, control: 8 },
    jerseyNumber: '12',
    backLabel: 'LAN',
    colors: {
      fur: '#F4ECE2',
      muzzle: '#F4ECE2',
      earInner: '#F6B8C4',
      jersey: '#F47230',
      bottom: '#FFFFFF',
      racketFrame: '#5B2A86',
      shoe: '#F4F6F8',
    },
    jerseys: [
      { id: 'orange', hex: '#F47230', hudAccentHex: '#F47230' },
      { id: 'pink', hex: '#DB2777', hudAccentHex: '#F472B6' },
      { id: 'purple', hex: '#7C3AED', hudAccentHex: '#A78BFA' },
      { id: 'teal', hex: '#0F766E', hudAccentHex: '#2DD4BF' },
    ],
  },
};

/** Type guard for valid `CharacterId` values. */
export function isCharacterId(value: unknown): value is CharacterId {
  return value === 'minh' || value === 'lan';
}

/** Return the specification for `id` (`id` must be a valid `CharacterId`; use `isCharacterId` to validate raw input first). */
export function getCharacterSpec(id: CharacterId): CharacterSpec {
  return CHARACTER_SPECS[id];
}

/** Return the opposite character (`'minh' <-> 'lan'`). */
export function otherCharacter(id: CharacterId): CharacterId {
  return id === 'minh' ? 'lan' : 'minh';
}

/** Clamp/sanitize a jersey index to `0..3`, falling back to `0`. */
export function sanitizeJerseyIndex(charId: CharacterId, rawIndex: unknown): number {
  if (typeof rawIndex !== 'number' || !Number.isInteger(rawIndex)) {
    return 0;
  }
  const count = CHARACTER_SPECS[charId].jerseys.length;
  return rawIndex >= 0 && rawIndex < count ? rawIndex : 0;
}

/** Return the CSS/Three hex string for a character's jersey slot (falls back to default index 0). */
export function getJerseyHex(charId: CharacterId, jerseyIndex: number): string {
  const spec = CHARACTER_SPECS[charId];
  const idx = sanitizeJerseyIndex(charId, jerseyIndex);
  return spec.jerseys[idx]?.hex ?? spec.colors.jersey;
}

/** Return the high-contrast HUD accent hex string for a character's jersey slot. */
export function getJerseyHudAccentHex(charId: CharacterId, jerseyIndex: number): string {
  const spec = CHARACTER_SPECS[charId];
  const idx = sanitizeJerseyIndex(charId, jerseyIndex);
  return spec.jerseys[idx]?.hudAccentHex ?? spec.colors.jersey;
}

/**
 * Resolve match `[P1, P2]` characters: in `'pve'`, the bot always takes the opposite character
 * to P1 (`GAME_SPEC §15.19`); in `'local'` and `'online'`, both picks are preserved.
 */
export function resolveMatchCharacters(
  mode: GameMode,
  rawChars: readonly [CharacterId, CharacterId],
): [CharacterId, CharacterId] {
  const p1 = isCharacterId(rawChars[0]) ? rawChars[0] : DEFAULT_CHARACTER_ID;
  if (mode === 'pve') {
    return [p1, otherCharacter(p1)];
  }
  const p2 = isCharacterId(rawChars[1]) ? rawChars[1] : otherCharacter(p1);
  return [p1, p2];
}

/**
 * Compute height-scaled overhead hitbox center Y offset above feet (m), per D-059:
 * `HITBOX_OVERHEAD.offsetY * (heightM / 1.75)` (Minh: `2.30 m`, Lan: `2.169 m`).
 * Neutral (`null`/`undefined`) returns `HITBOX_OVERHEAD.offsetY` untouched.
 */
export function overheadOffsetYForCharacter(character?: CharacterId | null): number {
  if (character === undefined || character === null || !isCharacterId(character)) {
    return HITBOX_OVERHEAD.offsetY;
  }
  const heightM = CHARACTER_SPECS[character].heightM;
  if (heightM === CHARACTER_REF_HEIGHT_M) {
    return HITBOX_OVERHEAD.offsetY;
  }
  return (HITBOX_OVERHEAD.offsetY * heightM) / CHARACTER_REF_HEIGHT_M;
}
