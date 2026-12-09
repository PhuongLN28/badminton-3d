import {
  SPRINT_DRAIN_PER_S,
  SPRINT_SPEED_MULT,
  STAMINA_EPSILON,
  STAMINA_MAX,
  STAMINA_REGEN_PER_S,
  STAMINA_SPRINT_RESUME,
} from '../config';

/** Mutable authoritative stamina and exhaustion lock state for one player. */
export interface StaminaState {
  /** Normalized stamina in `[0, max]` (dimensionless). */
  stamina: number;
  /** True after reaching zero until stamina recovers to `sprintResume`. */
  sprintLocked: boolean;
}

/** Tunable stamina & sprint parameters sourced from `src/shared/config.ts`. */
export interface StaminaConfig {
  readonly max: number;
  readonly drainPerS: number;
  readonly regenPerS: number;
  readonly sprintResume: number;
  readonly sprintSpeedMult: number;
}

/** Default stamina constants per GAME_SPEC §15.13. */
export const DEFAULT_STAMINA_CONFIG: Readonly<StaminaConfig> = {
  max: STAMINA_MAX,
  drainPerS: SPRINT_DRAIN_PER_S,
  regenPerS: STAMINA_REGEN_PER_S,
  sprintResume: STAMINA_SPRINT_RESUME,
  sprintSpeedMult: SPRINT_SPEED_MULT,
};

/** Restore stamina to full capacity and clear any exhaustion lock. */
export function resetStamina(
  state: StaminaState,
  cfg: Readonly<StaminaConfig> = DEFAULT_STAMINA_CONFIG,
): void {
  state.stamina = cfg.max;
  state.sprintLocked = false;
}

/** Clamp stamina into `[0, cfg.max]` and recover cleanly from non-finite values. */
export function sanitizeStamina(
  state: StaminaState,
  cfg: Readonly<StaminaConfig> = DEFAULT_STAMINA_CONFIG,
): void {
  if (!Number.isFinite(state.stamina)) {
    state.stamina = cfg.max;
    state.sprintLocked = false;
    return;
  }
  if (state.stamina <= STAMINA_EPSILON) {
    state.stamina = 0;
    state.sprintLocked = true;
    return;
  }
  if (state.stamina > cfg.max) {
    state.stamina = cfg.max;
  }
  if (state.sprintLocked && state.stamina + STAMINA_EPSILON >= cfg.sprintResume) {
    state.sprintLocked = false;
  }
}

/** Whether a player may apply sprint speed and drain stamina on this tick. */
export function canPlayerSprint(
  state: Readonly<StaminaState>,
  grounded: boolean,
  hasMoveInput: boolean,
  wantsSprint: boolean,
): boolean {
  return (
    grounded &&
    hasMoveInput &&
    wantsSprint &&
    !state.sprintLocked &&
    state.stamina > STAMINA_EPSILON
  );
}

/**
 * Advance stamina by `dtS` seconds using only `+ - * /` and comparisons.
 *
 * @param state Player stamina state mutated in place.
 * @param grounded Whether the player is standing on the floor.
 * @param hasMoveInput Whether horizontal movement input `(moveX, moveZ)` is non-zero.
 * @param wantsSprint Whether the sprint input flag is held.
 * @param dtS Fixed simulation step duration (s).
 * @param cfg Stamina tuning parameters.
 * @returns Horizontal max-speed multiplier (`cfg.sprintSpeedMult` while sprinting, else `1`).
 */
export function stepStamina(
  state: StaminaState,
  grounded: boolean,
  hasMoveInput: boolean,
  wantsSprint: boolean,
  dtS: number,
  cfg: Readonly<StaminaConfig> = DEFAULT_STAMINA_CONFIG,
): number {
  sanitizeStamina(state, cfg);
  if (!Number.isFinite(dtS) || dtS <= 0) {
    return 1;
  }

  if (canPlayerSprint(state, grounded, hasMoveInput, wantsSprint)) {
    state.stamina -= cfg.drainPerS * dtS;
    if (state.stamina <= STAMINA_EPSILON) {
      state.stamina = 0;
      state.sprintLocked = true;
    }
    return cfg.sprintSpeedMult;
  }

  state.stamina += cfg.regenPerS * dtS;
  if (state.stamina >= cfg.max) {
    state.stamina = cfg.max;
  }
  if (state.sprintLocked && state.stamina + STAMINA_EPSILON >= cfg.sprintResume) {
    state.sprintLocked = false;
  }
  return 1;
}
