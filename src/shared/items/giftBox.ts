import {
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH_SINGLES,
  GIFT_DROP_HEIGHT_M,
  GIFT_FALL_S,
  GIFT_LIFETIME_S,
  GIFT_LINE_MARGIN_M,
  GIFT_NET_MARGIN_M,
  GIFT_PICKUP_RADIUS_M,
  GIFT_RNG_SEED_XOR,
  GIFT_SPAWN_CHANCE,
  GIFT_SPAWN_DELAY_MAX_S,
  GIFT_SPAWN_DELAY_MIN_S,
} from '../config';
import { createRng, type SeededRng } from '../math/rng';
import type { GiftBoxSnapshot, ItemId, PlayerIndex, SimEvent } from '../types';
import {
  ITEM_IDS,
  activatePowerup,
  isItemId,
  type MatchPowerupState,
} from './powerups';

/** Legal minimum |x| from the net for spawned gift boxes (m), per GAME_SPEC §15.17. */
export const GIFT_MIN_ABS_X = GIFT_NET_MARGIN_M;

/** Legal maximum |x| inside the singles baseline for spawned gift boxes (m), per GAME_SPEC §15.17. */
export const GIFT_MAX_ABS_X = COURT_HALF_LENGTH - GIFT_LINE_MARGIN_M;

/** Legal maximum |z| inside the singles sidelines for spawned gift boxes (m), per GAME_SPEC §15.17. */
export const GIFT_MAX_ABS_Z = COURT_HALF_WIDTH_SINGLES - GIFT_LINE_MARGIN_M;

const PICKUP_RADIUS_SQ = GIFT_PICKUP_RADIUS_M * GIFT_PICKUP_RADIUS_M;

/** Mutable single-slot active gift box state (max 1 active box on court). */
export interface GiftBoxSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  item: ItemId;
  state: 'falling' | 'grounded';
  fallTotalTicks: number;
  fallRemainingTicks: number;
  ttlTicks: number;
  spawnEventPending: boolean;
}

/** Scheduled per-rally gift box spawn awaiting its post-serve delay. */
export interface PendingGiftSpawn {
  scheduled: boolean;
  delayTicks: number;
  x: number;
  z: number;
  item: ItemId;
}

/** Deterministic Fun-mode gift box manager with its own isolated seeded RNG. */
export interface GiftBoxManagerState {
  rng: SeededRng;
  seed: number;
  readonly box: GiftBoxSlot;
  readonly pending: PendingGiftSpawn;
}

function giftRngSeed(matchSeed: number): number {
  return ((matchSeed >>> 0) ^ GIFT_RNG_SEED_XOR) >>> 0;
}

function clampAbsRange(val: number, minAbs: number, maxAbs: number): number {
  const sign = val < 0 ? -1 : 1;
  const abs = val < 0 ? -val : val;
  const clamped = abs < minAbs ? minAbs : abs > maxAbs ? maxAbs : abs;
  return sign * clamped;
}

function clampZ(val: number): number {
  if (val < -GIFT_MAX_ABS_Z) return -GIFT_MAX_ABS_Z;
  if (val > GIFT_MAX_ABS_Z) return GIFT_MAX_ABS_Z;
  return val;
}

function activateSlot(
  box: GiftBoxSlot,
  x: number,
  z: number,
  item: ItemId,
  stepDtS: number,
  spawnEventPending: boolean,
): void {
  const dt = Number.isFinite(stepDtS) && stepDtS > 0 ? stepDtS : 1 / 120;
  const fallTicksRaw = Math.round(GIFT_FALL_S / dt);
  const fallTotalTicks = fallTicksRaw > 1 ? fallTicksRaw : 1;
  const ttlTicksRaw = Math.round(GIFT_LIFETIME_S / dt);
  const ttlTicks = ttlTicksRaw > 1 ? ttlTicksRaw : 1;

  box.active = true;
  box.x = x;
  box.y = GIFT_DROP_HEIGHT_M;
  box.z = z;
  box.item = item;
  box.state = 'falling';
  box.fallTotalTicks = fallTotalTicks;
  box.fallRemainingTicks = fallTotalTicks;
  box.ttlTicks = ttlTicks;
  box.spawnEventPending = spawnEventPending;
}

/** Create a gift-box manager with an isolated RNG seeded from `matchSeed`. */
export function createGiftBoxState(matchSeed: number): GiftBoxManagerState {
  const seed = giftRngSeed(matchSeed);
  return {
    rng: createRng(seed),
    seed,
    box: {
      active: false,
      x: 0,
      y: 0,
      z: 0,
      item: 'fireball',
      state: 'falling',
      fallTotalTicks: 120,
      fallRemainingTicks: 0,
      ttlTicks: 0,
      spawnEventPending: false,
    },
    pending: {
      scheduled: false,
      delayTicks: 0,
      x: 0,
      z: 0,
      item: 'fireball',
    },
  };
}

/** Clear active box and pending spawn without emitting events. */
export function clearGiftBoxSilently(gb: GiftBoxManagerState): void {
  gb.box.active = false;
  gb.box.spawnEventPending = false;
  gb.pending.scheduled = false;
  gb.pending.delayTicks = 0;
}

/** Reset RNG seed and clear gift box state when starting a fresh match. */
export function resetGiftBoxForMatch(gb: GiftBoxManagerState, matchSeed: number): void {
  gb.seed = giftRngSeed(matchSeed);
  gb.rng = createRng(gb.seed);
  clearGiftBoxSilently(gb);
}

/** Expire any active box and cancel any pending spawn when a rally ends. */
export function expireGiftBoxOnRallyEnd(
  gb: GiftBoxManagerState,
  tick: number,
  outEvents: SimEvent[],
): void {
  gb.pending.scheduled = false;
  gb.pending.delayTicks = 0;
  if (gb.box.active) {
    gb.box.active = false;
    gb.box.spawnEventPending = false;
    outEvents.push({
      type: 'itemExpire',
      tick,
      x: gb.box.x,
      z: gb.box.z,
      item: gb.box.item,
    });
  }
}

/**
 * Roll once per Fun-mode rally (at serve launch) to optionally schedule 1 gift box
 * at a uniform random position in either singles half-court, per GAME_SPEC §15.17.
 * @param stepDtS Simulation step duration (s).
 */
export function scheduleGiftBoxForRally(gb: GiftBoxManagerState, stepDtS: number): void {
  clearGiftBoxSilently(gb);
  if (gb.rng.next() >= GIFT_SPAWN_CHANCE) {
    return;
  }
  const dt = Number.isFinite(stepDtS) && stepDtS > 0 ? stepDtS : 1 / 120;
  const delayS =
    GIFT_SPAWN_DELAY_MIN_S + gb.rng.next() * (GIFT_SPAWN_DELAY_MAX_S - GIFT_SPAWN_DELAY_MIN_S);
  const delayTicksRaw = Math.round(delayS / dt);
  const side = gb.rng.next() < 0.5 ? -1 : 1;
  const absX = GIFT_MIN_ABS_X + gb.rng.next() * (GIFT_MAX_ABS_X - GIFT_MIN_ABS_X);
  const z = -GIFT_MAX_ABS_Z + gb.rng.next() * (2 * GIFT_MAX_ABS_Z);
  const itemIdx = gb.rng.int(0, ITEM_IDS.length - 1);

  gb.pending.scheduled = true;
  gb.pending.delayTicks = delayTicksRaw > 1 ? delayTicksRaw : 1;
  gb.pending.x = side * absX;
  gb.pending.z = z;
  gb.pending.item = ITEM_IDS[itemIdx] ?? 'fireball';
}

/**
 * Immediately place a falling gift box at clamped `(x, z)` for test hook `spawnGiftBox`.
 * Emits `itemSpawn` on the next `stepGiftBox` tick.
 */
export function spawnManualGiftBox(
  gb: GiftBoxManagerState,
  x: number,
  z: number,
  item: ItemId,
  stepDtS: number,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !isItemId(item)) {
    return false;
  }
  gb.pending.scheduled = false;
  gb.pending.delayTicks = 0;
  const clampedX = clampAbsRange(x, GIFT_MIN_ABS_X, GIFT_MAX_ABS_X);
  const clampedZ = clampZ(z);
  activateSlot(gb.box, clampedX, clampedZ, item, stepDtS, true);
  return true;
}

/**
 * Advance scheduled spawn, gift-box fall, grounded pickup check, and TTL expiry by 1 tick.
 * Uses only `+ - * /` (no trig/pow/exp).
 */
export function stepGiftBox(
  gb: GiftBoxManagerState,
  powerups: MatchPowerupState,
  players: readonly [Readonly<{ x: number; z: number }>, Readonly<{ x: number; z: number }>],
  tick: number,
  stepDtS: number,
  outEvents: SimEvent[],
): void {
  const box = gb.box;
  if (box.active && box.spawnEventPending) {
    box.spawnEventPending = false;
    outEvents.push({ type: 'itemSpawn', tick, x: box.x, z: box.z, item: box.item });
  }

  if (gb.pending.scheduled) {
    gb.pending.delayTicks -= 1;
    if (gb.pending.delayTicks <= 0) {
      gb.pending.scheduled = false;
      gb.pending.delayTicks = 0;
      if (!box.active) {
        activateSlot(box, gb.pending.x, gb.pending.z, gb.pending.item, stepDtS, false);
        outEvents.push({ type: 'itemSpawn', tick, x: box.x, z: box.z, item: box.item });
      }
    }
  }

  if (!box.active) {
    return;
  }

  let justLanded = false;
  if (box.state === 'falling') {
    box.fallRemainingTicks -= 1;
    if (box.fallRemainingTicks <= 0) {
      box.fallRemainingTicks = 0;
      box.y = 0;
      box.state = 'grounded';
      justLanded = true;
    } else {
      const frac = 1 - box.fallRemainingTicks / box.fallTotalTicks;
      box.y = GIFT_DROP_HEIGHT_M * (1 - frac * frac);
    }
  }

  if (box.state === 'grounded') {
    const dx0 = players[0].x - box.x;
    const dz0 = players[0].z - box.z;
    const d0Sq = dx0 * dx0 + dz0 * dz0;
    const dx1 = players[1].x - box.x;
    const dz1 = players[1].z - box.z;
    const d1Sq = dx1 * dx1 + dz1 * dz1;

    const p0Hit = d0Sq <= PICKUP_RADIUS_SQ;
    const p1Hit = d1Sq <= PICKUP_RADIUS_SQ;
    if (p0Hit || p1Hit) {
      const picker: PlayerIndex = p0Hit && (!p1Hit || d0Sq <= d1Sq) ? 0 : 1;
      box.active = false;
      activatePowerup(powerups, picker, box.item, stepDtS);
      outEvents.push({ type: 'itemPickup', tick, player: picker, item: box.item });
      return;
    }

    if (!justLanded) {
      box.ttlTicks -= 1;
      if (box.ttlTicks <= 0) {
        box.ttlTicks = 0;
        box.active = false;
        outEvents.push({ type: 'itemExpire', tick, x: box.x, z: box.z, item: box.item });
      }
    }
  }
}

/** Export active gift boxes as a snapshot array (0 or 1 element). */
export function toGiftBoxSnapshots(gb: Readonly<GiftBoxManagerState>): GiftBoxSnapshot[] {
  const b = gb.box;
  if (!b.active) {
    return [];
  }
  return [
    {
      x: b.x,
      y: b.y,
      z: b.z,
      item: b.item,
      state: b.state,
      fallRemainingTicks: b.fallRemainingTicks,
      ttlTicks: b.ttlTicks,
    },
  ];
}
