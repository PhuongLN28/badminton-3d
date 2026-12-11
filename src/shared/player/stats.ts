import { CHARACTER_SPECS, isCharacterId } from '../characters';
import {
  JUMP_V0,
  PLAYER_ACCEL,
  PLAYER_AIR_CONTROL,
  PLAYER_BACK_LIMIT,
  PLAYER_DECEL,
  PLAYER_GRAVITY,
  PLAYER_GROUND_EPSILON,
  PLAYER_MAX_SPEED,
  PLAYER_NET_MARGIN,
  PLAYER_SIDE_LIMIT,
  PLAYER_SQUEAK_COOLDOWN_S,
  PLAYER_SQUEAK_MIN_SPEED_MS,
  SHOT_PARAMS,
  SMASH_BASE_SPEED,
  SPRINT_DRAIN_PER_S,
  SPRINT_SPEED_MULT,
  STAMINA_MAX,
  STAMINA_REGEN_PER_S,
  STAMINA_SPRINT_RESUME,
  STAT_CONTROL_MIN_SIGMA_MULT,
  STAT_CONTROL_PER_POINT,
  STAT_JUMP_PER_POINT,
  STAT_MAX,
  STAT_MIN,
  STAT_POWER_PER_POINT,
  STAT_REF,
  STAT_SPEED_PER_POINT,
  STAT_SWING_WINDUP_PENALTY_S,
  SWING_WINDUP,
} from '../config';
import {
  HEADBAND_SPECS,
  RACKET_SPECS,
  SHOE_SPECS,
  isHeadbandId,
  isRacketId,
  isShoeId,
} from '../items/equipment';
import type {
  CharacterId,
  HeadbandId,
  PlayerParams,
  PlayerStats,
  RacketId,
  ShoeId,
} from '../types';
import type { PlayerPhysicsConfig } from './playerSim';
import type { StaminaConfig } from './stamina';

export type { PlayerParams, PlayerStats } from '../types';

/** Neutral 6/6/6/6 stats producing exact Phase 0–8 constants (D-060, P10-U01). */
export const NEUTRAL_PLAYER_STATS: Readonly<PlayerStats> = Object.freeze({
  power: STAT_REF,
  speed: STAT_REF,
  jump: STAT_REF,
  control: STAT_REF,
});

/** Equipment-like input where even `racket` may be null/undefined for unequipped checks (`P10-U01`, `P10-U02`). */
export interface EquipmentInput {
  readonly racket?: RacketId | null | undefined;
  readonly shoe?: ShoeId | null | undefined;
  readonly headband?: HeadbandId | null | undefined;
}

/** Clamp a raw stat value to an integer in `[STAT_MIN, STAT_MAX]` (`[1, 10]`). */
export function clampStat(value: number): number {
  if (!Number.isFinite(value)) {
    return STAT_REF;
  }
  const rounded = Math.round(value);
  if (rounded < STAT_MIN) return STAT_MIN;
  if (rounded > STAT_MAX) return STAT_MAX;
  return rounded;
}

/**
 * Sum base character stats and equipped item bonuses, clamping each attribute into `[1, 10]`.
 * Pass `null` or `undefined` equipment for unequipped base stats.
 */
export function applyEquipmentToStats(
  baseStats: Readonly<PlayerStats>,
  equipment?: Readonly<EquipmentInput> | null,
): PlayerStats {
  let power = baseStats.power;
  let speed = baseStats.speed;
  let jump = baseStats.jump;
  let control = baseStats.control;

  if (equipment) {
    if (isRacketId(equipment.racket)) {
      const m = RACKET_SPECS[equipment.racket].modifiers;
      power += m.power;
      speed += m.speed;
      jump += m.jump;
      control += m.control;
    }
    if (isShoeId(equipment.shoe)) {
      const m = SHOE_SPECS[equipment.shoe].modifiers;
      power += m.power;
      speed += m.speed;
      jump += m.jump;
      control += m.control;
    }
    if (isHeadbandId(equipment.headband)) {
      const m = HEADBAND_SPECS[equipment.headband].modifiers;
      power += m.power;
      speed += m.speed;
      jump += m.jump;
      control += m.control;
    }
  }

  return {
    power: clampStat(power),
    speed: clampStat(speed),
    jump: clampStat(jump),
    control: clampStat(control),
  };
}

/**
 * Resolve effective physics/timing parameters from base stats and equipment, per GAME_SPEC §15.15.
 * Neutral `(6/6/6/6, null)` returns bit-for-bit identical values to `config.ts` constants (`P10-U01`).
 */
export function resolvePlayerParams(
  baseStats: Readonly<PlayerStats>,
  equipment?: Readonly<EquipmentInput> | null,
): PlayerParams {
  const stats = applyEquipmentToStats(baseStats, equipment);

  let swingSpeedDelta = 0;
  let reachBonus = 0;
  let regenBonus = 0;

  if (equipment) {
    if (isRacketId(equipment.racket)) {
      const m = RACKET_SPECS[equipment.racket].modifiers;
      swingSpeedDelta += m.swingSpeed;
      reachBonus += m.hitboxReachBonus;
      regenBonus += m.staminaRegenBonus;
    }
    if (isShoeId(equipment.shoe)) {
      const m = SHOE_SPECS[equipment.shoe].modifiers;
      swingSpeedDelta += m.swingSpeed;
      reachBonus += m.hitboxReachBonus;
      regenBonus += m.staminaRegenBonus;
    }
    if (isHeadbandId(equipment.headband)) {
      const m = HEADBAND_SPECS[equipment.headband].modifiers;
      swingSpeedDelta += m.swingSpeed;
      reachBonus += m.hitboxReachBonus;
      regenBonus += m.staminaRegenBonus;
    }
  }

  const powerSpeedMult =
    stats.power === STAT_REF ? 1 : 1 + STAT_POWER_PER_POINT * (stats.power - STAT_REF);
  const baseSmashSpeed =
    SHOT_PARAMS.SMASH.solveMode === 'FIXED_SPEED' ? SHOT_PARAMS.SMASH.speed : SMASH_BASE_SPEED;
  const smashSpeed = powerSpeedMult === 1 ? baseSmashSpeed : baseSmashSpeed * powerSpeedMult;

  const speedMult =
    stats.speed === STAT_REF ? 1 : 1 + STAT_SPEED_PER_POINT * (stats.speed - STAT_REF);
  const maxSpeed = speedMult === 1 ? PLAYER_MAX_SPEED : PLAYER_MAX_SPEED * speedMult;
  const accel = speedMult === 1 ? PLAYER_ACCEL : PLAYER_ACCEL * speedMult;
  const decel = speedMult === 1 ? PLAYER_DECEL : PLAYER_DECEL * speedMult;

  const jumpMult =
    stats.jump === STAT_REF ? 1 : 1 + STAT_JUMP_PER_POINT * (stats.jump - STAT_REF);
  const jumpV0 = jumpMult === 1 ? JUMP_V0 : JUMP_V0 * jumpMult;

  const controlSigmaMult =
    stats.control === STAT_REF
      ? 1
      : Math.max(
          STAT_CONTROL_MIN_SIGMA_MULT,
          1 - STAT_CONTROL_PER_POINT * (stats.control - STAT_REF),
        );

  const swingWindupS =
    swingSpeedDelta < 0
      ? SWING_WINDUP + -swingSpeedDelta * STAT_SWING_WINDUP_PENALTY_S
      : SWING_WINDUP;
  const hitboxScale = reachBonus === 0 ? 1 : 1 + reachBonus;
  const staminaRegenPerS =
    regenBonus === 0 ? STAMINA_REGEN_PER_S : STAMINA_REGEN_PER_S * (1 + regenBonus);

  return {
    stats,
    powerSpeedMult,
    smashSpeed,
    maxSpeed,
    accel,
    decel,
    jumpV0,
    controlSigmaMult,
    swingSpeedDelta,
    swingWindupS,
    hitboxScale,
    staminaRegenPerS,
  };
}

/** Pre-computed neutral `PlayerParams` matching Phase 0–8 constants bit-for-bit. */
export const NEUTRAL_PLAYER_PARAMS: Readonly<PlayerParams> = Object.freeze(
  resolvePlayerParams(NEUTRAL_PLAYER_STATS, null),
);

/**
 * Resolve `PlayerParams` for a character (`'minh' | 'lan'` or `null` for neutral) and equipment.
 */
export function resolveCharacterPlayerParams(
  character: CharacterId | null | undefined,
  equipment?: Readonly<EquipmentInput> | null,
): PlayerParams {
  const baseStats =
    character !== undefined && character !== null && isCharacterId(character)
      ? CHARACTER_SPECS[character].baseStats
      : NEUTRAL_PLAYER_STATS;
  return resolvePlayerParams(baseStats, equipment);
}

/** Mutable version of `StaminaConfig` so `syncPlayerPhysicsConfig` updates in place without allocating. */
export interface MutableStaminaConfig {
  max: number;
  drainPerS: number;
  regenPerS: number;
  sprintResume: number;
  sprintSpeedMult: number;
}

/** Mutable version of `PlayerPhysicsConfig` updated when `PlayerParams` change. */
export interface MutablePlayerPhysicsConfig {
  maxSpeed: number;
  accel: number;
  decel: number;
  airControl: number;
  jumpV0: number;
  gravity: number;
  netMargin: number;
  backLimit: number;
  sideLimit: number;
  groundEpsilon: number;
  squeakMinSpeed: number;
  squeakCooldownS: number;
  stamina: MutableStaminaConfig;
}

/** Allocate a mutable `PlayerPhysicsConfig` initialized from `params`. */
export function createMutablePlayerPhysicsConfig(
  params: Readonly<PlayerParams> = NEUTRAL_PLAYER_PARAMS,
): MutablePlayerPhysicsConfig {
  const stamina: MutableStaminaConfig = {
    max: STAMINA_MAX,
    drainPerS: SPRINT_DRAIN_PER_S,
    regenPerS: params.staminaRegenPerS,
    sprintResume: STAMINA_SPRINT_RESUME,
    sprintSpeedMult: SPRINT_SPEED_MULT,
  };
  return {
    maxSpeed: params.maxSpeed,
    accel: params.accel,
    decel: params.decel,
    airControl: PLAYER_AIR_CONTROL,
    jumpV0: params.jumpV0,
    gravity: PLAYER_GRAVITY,
    netMargin: PLAYER_NET_MARGIN,
    backLimit: PLAYER_BACK_LIMIT,
    sideLimit: PLAYER_SIDE_LIMIT,
    groundEpsilon: PLAYER_GROUND_EPSILON,
    squeakMinSpeed: PLAYER_SQUEAK_MIN_SPEED_MS,
    squeakCooldownS: PLAYER_SQUEAK_COOLDOWN_S,
    stamina,
  };
}

/** Copy resolved `PlayerParams` into a pre-allocated `PlayerPhysicsConfig` in place. */
export function syncPlayerPhysicsConfig(
  dst: MutablePlayerPhysicsConfig,
  params: Readonly<PlayerParams>,
): PlayerPhysicsConfig {
  dst.maxSpeed = params.maxSpeed;
  dst.accel = params.accel;
  dst.decel = params.decel;
  dst.jumpV0 = params.jumpV0;
  dst.stamina.regenPerS = params.staminaRegenPerS;
  return dst as PlayerPhysicsConfig & { readonly stamina: Readonly<StaminaConfig> };
}
