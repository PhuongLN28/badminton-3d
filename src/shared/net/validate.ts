import { isCharacterId, sanitizeJerseyIndex } from '../characters';
import {
  DEFAULT_MATCH_CONFIG,
  DEFAULT_RULESET,
  DEFAULT_SHUTTLE_TYPE,
  NET_MAX_INPUTS_PER_SEC,
  NET_MAX_MESSAGE_BYTES,
  NET_RATE_WINDOW_MS,
  NET_ROOM_CODE_ALPHABET,
  NET_ROOM_CODE_LENGTH,
} from '../config';
import {
  DEFAULT_EQUIPMENT,
  cloneEquipment,
  isHeadbandId,
  isRacketId,
  isShoeId,
} from '../items/equipment';
import { isItemId, isRuleset } from '../items/powerups';
import type { SeededRng } from '../math/rng';
import { isShuttleType } from '../physics/shuttle';
import type {
  AimDirection,
  CharacterId,
  Equipment,
  GamesToWin,
  ItemId,
  PlayerIndex,
  PointsToWin,
  Ruleset,
  ShuttleType,
  SwingButton,
} from '../types';
import { utf8ByteLength, type ClientInputMsg, type ClientPingMsg } from './protocol';

/** Validated lobby configuration for one seat. */
export interface OnlinePlayerLobbyConfig {
  character: CharacterId;
  jersey: number;
  equipment: Equipment;
}

/** Authoritative online room lobby state validated on the server. */
export interface OnlineLobbyState {
  players: [OnlinePlayerLobbyConfig, OnlinePlayerLobbyConfig];
  ruleset: Ruleset;
  pointsToWin: PointsToWin;
  gamesToWin: GamesToWin;
  shuttleType: ShuttleType;
}

/** Result of applying a raw `lobby` message to `OnlineLobbyState`. */
export interface LobbyValidationResult {
  state: OnlineLobbyState;
  changed: boolean;
  rejectedFields: string[];
}

/** Sliding-window + monotonic-sequence input validator for one client seat. */
export interface InputGate {
  /** Return `true` when `seq` is strictly newer than previous and within 120 inputs/s. */
  accept(seq: number, nowMs: number): boolean;
  /** Highest accepted input sequence so far (`0` initially). */
  lastSeq(): number;
  /** Reset sequence and rate-limiter history. */
  reset(): void;
}

function clampUnit(value: number): number {
  if (value < -1) return -1;
  if (value > 1) return 1;
  return value === 0 ? 0 : value;
}

function parseAim(value: unknown): AimDirection | null {
  if (value === -1 || value === 0 || value === 1) {
    return value;
  }
  return null;
}

function parseSwingButton(value: unknown): SwingButton | undefined {
  if (value === null || value === 'high' || value === 'soft') {
    return value;
  }
  return undefined;
}

/** Check whether a raw client payload respects the 256-byte cap (`GAME_SPEC §9.2`). */
export function checkMessageByteSize(raw: unknown): boolean {
  try {
    const serialized = typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (typeof serialized !== 'string') {
      return false;
    }
    return utf8ByteLength(serialized) <= NET_MAX_MESSAGE_BYTES;
  } catch {
    return false;
  }
}

/**
 * Validate and clamp an untrusted `ClientInputMsg` (`GAME_SPEC §9.2`, `§15.22`).
 * Returns `null` if any field has an invalid type, is non-finite (`NaN`/`Infinity`), or uses an invalid enum.
 */
export function validateClientInput(raw: unknown): ClientInputMsg | null {
  if (raw === null || typeof raw !== 'object') {
    return null;
  }
  if (!checkMessageByteSize(raw)) {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.s !== 'number' ||
    !Number.isInteger(rec.s) ||
    rec.s < 0 ||
    typeof rec.mx !== 'number' ||
    !Number.isFinite(rec.mx) ||
    typeof rec.mz !== 'number' ||
    !Number.isFinite(rec.mz) ||
    typeof rec.j !== 'boolean' ||
    typeof rec.sp !== 'boolean'
  ) {
    return null;
  }
  const sw = parseSwingButton(rec.sw);
  if (sw === undefined) {
    return null;
  }
  const a = parseAim(rec.a);
  const as = parseAim(rec.as);
  if (a === null || as === null) {
    return null;
  }

  let mx = clampUnit(rec.mx);
  let mz = clampUnit(rec.mz);
  const lenSq = mx * mx + mz * mz;
  if (lenSq > 1) {
    const invLen = 1 / Math.sqrt(lenSq);
    mx *= invLen;
    mz *= invLen;
  }

  return {
    s: rec.s,
    mx,
    mz,
    j: rec.j,
    sw,
    a,
    as,
    sp: rec.sp,
  };
}

/** Validate an untrusted `ping` message. */
export function validatePing(raw: unknown): ClientPingMsg | null {
  if (raw === null || typeof raw !== 'object' || !checkMessageByteSize(raw)) {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (typeof rec.c !== 'number' || !Number.isFinite(rec.c)) {
    return null;
  }
  return { c: rec.c };
}

/** Validate `debug:forceLanding` payload (used only when `NODE_ENV === 'test'`). */
export function validateDebugForceLanding(raw: unknown): { x: number; z: number } | null {
  if (raw === null || typeof raw !== 'object') {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (typeof rec.x !== 'number' || !Number.isFinite(rec.x)) {
    return null;
  }
  const z = rec.z === undefined ? 0 : rec.z;
  if (typeof z !== 'number' || !Number.isFinite(z)) {
    return null;
  }
  return { x: rec.x, z };
}

/** Validate `debug:spawnGiftBox` payload (used only when `NODE_ENV === 'test'`). */
export function validateDebugSpawnGiftBox(
  raw: unknown,
): { x: number; z: number; item: ItemId } | null {
  if (raw === null || typeof raw !== 'object') {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.x !== 'number' ||
    !Number.isFinite(rec.x) ||
    typeof rec.z !== 'number' ||
    !Number.isFinite(rec.z) ||
    !isItemId(rec.item)
  ) {
    return null;
  }
  return { x: rec.x, z: rec.z, item: rec.item };
}

/**
 * Create a per-client sequence & rate-limit gate (`GAME_SPEC §9.2`).
 * Accepts strictly increasing integer `seq` and caps accepted packets to `NET_MAX_INPUTS_PER_SEC` (120) per 1000 ms.
 */
export function createInputGate(): InputGate {
  let highestSeq = 0;
  const timestamps: number[] = [];

  return {
    accept(seq: number, nowMs: number): boolean {
      if (!Number.isInteger(seq) || seq <= highestSeq || !Number.isFinite(nowMs)) {
        return false;
      }
      const cutoff = nowMs - NET_RATE_WINDOW_MS;
      while (timestamps.length > 0 && timestamps[0]! <= cutoff) {
        timestamps.shift();
      }
      if (timestamps.length >= NET_MAX_INPUTS_PER_SEC) {
        return false;
      }
      timestamps.push(nowMs);
      highestSeq = seq;
      return true;
    },
    lastSeq(): number {
      return highestSeq;
    },
    reset(): void {
      highestSeq = 0;
      timestamps.length = 0;
    },
  };
}

/** Check whether `code` is a valid 5-character room code in `NET_ROOM_CODE_ALPHABET`. */
export function isValidRoomCode(code: unknown): code is string {
  if (typeof code !== 'string' || code.length !== NET_ROOM_CODE_LENGTH) {
    return false;
  }
  for (let i = 0; i < code.length; i += 1) {
    if (!NET_ROOM_CODE_ALPHABET.includes(code[i]!)) {
      return false;
    }
  }
  return true;
}

/** Trim and uppercase a user-entered room code; returns `null` if invalid. */
export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const clean = raw.trim().toUpperCase();
  return isValidRoomCode(clean) ? clean : null;
}

/**
 * Generate a collision-free 5-character room code using `rng` from `NET_ROOM_CODE_ALPHABET` (GAME_SPEC §9.4).
 */
export function generateRoomCode(rng: SeededRng, existingCodes: ReadonlySet<string>): string {
  const maxAttempts = 256;
  const len = NET_ROOM_CODE_ALPHABET.length;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let code = '';
    for (let i = 0; i < NET_ROOM_CODE_LENGTH; i += 1) {
      const idx = rng.int(0, len - 1);
      code += NET_ROOM_CODE_ALPHABET[idx] ?? 'A';
    }
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  // Deterministic fallback probe if RNG is heavily collided
  for (let idx = 0; idx < len * len; idx += 1) {
    let n = idx;
    let code = '';
    for (let i = 0; i < NET_ROOM_CODE_LENGTH; i += 1) {
      code += NET_ROOM_CODE_ALPHABET[n % len] ?? 'A';
      n = Math.floor(n / len);
    }
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  return 'AAAAA';
}

/** Create default online lobby state (`minh` vs `lan`, competitive, 11 points, 1 game, feather). */
export function createDefaultLobbyState(): OnlineLobbyState {
  return {
    players: [
      { character: 'minh', jersey: 0, equipment: cloneEquipment(DEFAULT_EQUIPMENT) },
      { character: 'lan', jersey: 0, equipment: cloneEquipment(DEFAULT_EQUIPMENT) },
    ],
    ruleset: DEFAULT_RULESET,
    pointsToWin: DEFAULT_MATCH_CONFIG.pointsToWin,
    gamesToWin: DEFAULT_MATCH_CONFIG.gamesToWin,
    shuttleType: DEFAULT_SHUTTLE_TYPE,
  };
}

function cloneLobbyState(src: Readonly<OnlineLobbyState>): OnlineLobbyState {
  return {
    players: [
      {
        character: src.players[0].character,
        jersey: src.players[0].jersey,
        equipment: cloneEquipment(src.players[0].equipment),
      },
      {
        character: src.players[1].character,
        jersey: src.players[1].jersey,
        equipment: cloneEquipment(src.players[1].equipment),
      },
    ],
    ruleset: src.ruleset,
    pointsToWin: src.pointsToWin,
    gamesToWin: src.gamesToWin,
    shuttleType: src.shuttleType,
  };
}

function isValidPointsToWin(value: unknown): value is PointsToWin {
  return value === 5 || value === 11 || value === 21;
}

function isValidGamesToWin(value: unknown): value is GamesToWin {
  return value === 1 || value === 2;
}

/**
 * Validate and apply an untrusted `lobby` update for `seat`, preserving previous valid values for any
 * rejected field (`P12-U06`). Enforces competitive shuttle restriction (`'plastic'` rejected unless `fun`).
 */
export function validateLobbyUpdate(
  current: Readonly<OnlineLobbyState>,
  seat: PlayerIndex,
  raw: unknown,
  allowRoomRules: boolean,
): LobbyValidationResult {
  const next = cloneLobbyState(current);
  const rejectedFields: string[] = [];
  if (raw === null || typeof raw !== 'object' || !checkMessageByteSize(raw)) {
    return { state: next, changed: false, rejectedFields: ['payload'] };
  }
  const rec = raw as Record<string, unknown>;
  const p = next.players[seat];
  let changed = false;

  if (rec.character !== undefined) {
    if (isCharacterId(rec.character)) {
      if (p.character !== rec.character) {
        p.character = rec.character;
        p.jersey = sanitizeJerseyIndex(p.character, p.jersey);
        changed = true;
      }
    } else {
      rejectedFields.push('character');
    }
  }

  if (rec.jersey !== undefined) {
    if (
      typeof rec.jersey === 'number' &&
      Number.isInteger(rec.jersey) &&
      rec.jersey >= 0 &&
      rec.jersey < 4
    ) {
      const sanitized = sanitizeJerseyIndex(p.character, rec.jersey);
      if (p.jersey !== sanitized) {
        p.jersey = sanitized;
        changed = true;
      }
    } else {
      rejectedFields.push('jersey');
    }
  }

  if (rec.equipment !== undefined) {
    if (rec.equipment !== null && typeof rec.equipment === 'object') {
      const eq = rec.equipment as Record<string, unknown>;
      let nextRacket = p.equipment.racket;
      let nextShoe = p.equipment.shoe;
      let nextHeadband = p.equipment.headband;
      if (eq.racket !== undefined) {
        if (isRacketId(eq.racket)) nextRacket = eq.racket;
        else rejectedFields.push('equipment.racket');
      }
      if (eq.shoe !== undefined) {
        if (eq.shoe === null || isShoeId(eq.shoe)) nextShoe = eq.shoe;
        else rejectedFields.push('equipment.shoe');
      }
      if (eq.headband !== undefined) {
        if (eq.headband === null || isHeadbandId(eq.headband)) nextHeadband = eq.headband;
        else rejectedFields.push('equipment.headband');
      }
      if (
        nextRacket !== p.equipment.racket ||
        nextShoe !== p.equipment.shoe ||
        nextHeadband !== p.equipment.headband
      ) {
        p.equipment = { racket: nextRacket, shoe: nextShoe, headband: nextHeadband };
        changed = true;
      }
    } else {
      rejectedFields.push('equipment');
    }
  }

  if (rec.ruleset !== undefined) {
    if (!allowRoomRules || !isRuleset(rec.ruleset)) {
      rejectedFields.push('ruleset');
    } else if (next.ruleset !== rec.ruleset) {
      next.ruleset = rec.ruleset;
      changed = true;
      if (next.ruleset === 'competitive' && next.shuttleType !== 'feather') {
        next.shuttleType = 'feather';
      }
    }
  }

  if (rec.pointsToWin !== undefined) {
    if (!allowRoomRules || !isValidPointsToWin(rec.pointsToWin)) {
      rejectedFields.push('pointsToWin');
    } else if (next.pointsToWin !== rec.pointsToWin) {
      next.pointsToWin = rec.pointsToWin;
      changed = true;
    }
  }

  if (rec.gamesToWin !== undefined) {
    if (!allowRoomRules || !isValidGamesToWin(rec.gamesToWin)) {
      rejectedFields.push('gamesToWin');
    } else if (next.gamesToWin !== rec.gamesToWin) {
      next.gamesToWin = rec.gamesToWin;
      changed = true;
    }
  }

  if (rec.shuttleType !== undefined) {
    if (
      !allowRoomRules ||
      !isShuttleType(rec.shuttleType) ||
      (rec.shuttleType === 'plastic' && next.ruleset !== 'fun')
    ) {
      rejectedFields.push('shuttleType');
    } else if (next.shuttleType !== rec.shuttleType) {
      next.shuttleType = rec.shuttleType;
      changed = true;
    }
  }

  return { state: next, changed, rejectedFields };
}
