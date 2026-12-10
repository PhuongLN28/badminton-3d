import {
  DT,
  JUMP_V0,
  PLAYER_ACCEL,
  PLAYER_AIR_CONTROL,
  PLAYER_BACK_LIMIT,
  PLAYER_DECEL,
  PLAYER_GRAVITY,
  PLAYER_GROUND_EPSILON,
  PLAYER_INITIAL_X,
  PLAYER_MAX_SPEED,
  PLAYER_NET_MARGIN,
  PLAYER_SIDE_LIMIT,
  PLAYER_SQUEAK_COOLDOWN_S,
  PLAYER_SQUEAK_MIN_SPEED_MS,
  STAMINA_MAX,
  TIME_EPSILON_S,
} from '@shared/config';
import type {
  CharacterId,
  Equipment,
  InputFrame,
  PlayerIndex,
  PlayerSnapshot,
  PlayerStats,
} from '@shared/types';
import {
  DEFAULT_STAMINA_CONFIG,
  sanitizeStamina,
  stepStamina,
  type StaminaConfig,
} from './stamina';

/** Mutable authoritative simulation state for a single player. */
export interface PlayerState {
  playerIndex: PlayerIndex;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  grounded: boolean;
  swingState: PlayerSnapshot['swingState'];
  /** Remaining shoe squeak cooldown (s); not exposed in `PlayerSnapshot`. */
  squeakCooldownS: number;
  /** Normalized sprint stamina in `[0, 1]`, per GAME_SPEC §15.13. */
  stamina: number;
  /** True after stamina reaches zero until it recovers to `STAMINA_SPRINT_RESUME`. */
  sprintLocked: boolean;
  /** Active plush character id when assigned by MatchState, or `null` for neutral baseline tests. */
  character: CharacterId | null;
  /** Effective stats in [1, 10] when assigned by MatchState, or `null` for neutral baseline tests. */
  stats: PlayerStats | null;
  /** Active equipment loadout when assigned by MatchState, or `null` for neutral baseline tests. */
  equipment: Equipment | null;
}

/** Tunable horizontal and vertical movement parameters for `stepPlayer`. */
export interface PlayerPhysicsConfig {
  readonly maxSpeed: number;
  readonly accel: number;
  readonly decel: number;
  readonly airControl: number;
  readonly jumpV0: number;
  readonly gravity: number;
  readonly netMargin: number;
  readonly backLimit: number;
  readonly sideLimit: number;
  readonly groundEpsilon: number;
  readonly squeakMinSpeed: number;
  readonly squeakCooldownS: number;
  readonly stamina: Readonly<StaminaConfig>;
}

/** Default player physics constants sourced from `src/shared/config.ts`. */
export const DEFAULT_PLAYER_PHYSICS_CONFIG: Readonly<PlayerPhysicsConfig> = {
  maxSpeed: PLAYER_MAX_SPEED,
  accel: PLAYER_ACCEL,
  decel: PLAYER_DECEL,
  airControl: PLAYER_AIR_CONTROL,
  jumpV0: JUMP_V0,
  gravity: PLAYER_GRAVITY,
  netMargin: PLAYER_NET_MARGIN,
  backLimit: PLAYER_BACK_LIMIT,
  sideLimit: PLAYER_SIDE_LIMIT,
  groundEpsilon: PLAYER_GROUND_EPSILON,
  squeakMinSpeed: PLAYER_SQUEAK_MIN_SPEED_MS,
  squeakCooldownS: PLAYER_SQUEAK_COOLDOWN_S,
  stamina: DEFAULT_STAMINA_CONFIG,
};

function clampPlayerX(
  x: number,
  playerIndex: PlayerIndex,
  cfg: Readonly<PlayerPhysicsConfig>,
): number {
  const minX = playerIndex === 0 ? -cfg.backLimit : cfg.netMargin;
  const maxX = playerIndex === 0 ? -cfg.netMargin : cfg.backLimit;
  if (x < minX) {
    return minX;
  }
  if (x > maxX) {
    return maxX;
  }
  return x;
}

/**
 * Create an initial grounded player state on their court half.
 *
 * @param playerIndex `0` for P1 (left, x < 0), `1` for P2 (right, x > 0).
 * @param initialX Optional starting X position (m); clamped to legal court limits.
 */
export function createPlayerState(playerIndex: PlayerIndex, initialX?: number): PlayerState {
  const defaultX = playerIndex === 0 ? -PLAYER_INITIAL_X : PLAYER_INITIAL_X;
  const rawX = initialX !== undefined && Number.isFinite(initialX) ? initialX : defaultX;

  return {
    playerIndex,
    x: clampPlayerX(rawX, playerIndex, DEFAULT_PLAYER_PHYSICS_CONFIG),
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: playerIndex === 0 ? 1 : -1,
    grounded: true,
    swingState: 'READY',
    squeakCooldownS: 0,
    stamina: STAMINA_MAX,
    sprintLocked: false,
    character: null,
    stats: null,
    equipment: null,
  };
}

/**
 * Copy all player state fields into an existing object without allocating memory.
 */
export function copyPlayerState(dst: PlayerState, src: Readonly<PlayerState>): void {
  dst.playerIndex = src.playerIndex;
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  dst.vx = src.vx;
  dst.vy = src.vy;
  dst.vz = src.vz;
  dst.facing = src.facing;
  dst.grounded = src.grounded;
  dst.swingState = src.swingState;
  dst.squeakCooldownS = src.squeakCooldownS;
  dst.stamina = src.stamina;
  dst.sprintLocked = src.sprintLocked;
  dst.character = src.character;
  dst.stats = src.stats;
  dst.equipment = src.equipment;
}

/**
 * Convert a `PlayerState` into a read-only `PlayerSnapshot`.
 */
export function toPlayerSnapshot(state: Readonly<PlayerState>): PlayerSnapshot {
  return {
    x: state.x,
    y: state.y,
    z: state.z,
    vx: state.vx,
    vy: state.vy,
    vz: state.vz,
    facing: state.facing,
    grounded: state.grounded,
    swingState: state.swingState,
    stamina: state.stamina,
    ...(state.character !== null ? { character: state.character } : {}),
    ...(state.stats !== null ? { stats: state.stats } : {}),
    ...(state.equipment !== null ? { equipment: state.equipment } : {}),
  };
}

function clampPlayerZ(z: number, sideLimit: number): number {
  if (z < -sideLimit) {
    return -sideLimit;
  }
  if (z > sideLimit) {
    return sideLimit;
  }
  return z;
}

function sanitizePlayerState(state: PlayerState, cfg: Readonly<PlayerPhysicsConfig>): void {
  if (!Number.isFinite(state.x)) {
    state.x = state.playerIndex === 0 ? -PLAYER_INITIAL_X : PLAYER_INITIAL_X;
  }
  if (!Number.isFinite(state.y) || state.y < 0) {
    state.y = 0;
  }
  if (!Number.isFinite(state.z)) {
    state.z = 0;
  }
  if (!Number.isFinite(state.vx)) {
    state.vx = 0;
  }
  if (!Number.isFinite(state.vy)) {
    state.vy = 0;
  }
  if (!Number.isFinite(state.vz)) {
    state.vz = 0;
  }
  if (!Number.isFinite(state.squeakCooldownS) || state.squeakCooldownS < 0) {
    state.squeakCooldownS = 0;
  }
  state.x = clampPlayerX(state.x, state.playerIndex, cfg);
  state.z = clampPlayerZ(state.z, cfg.sideLimit);
  sanitizeStamina(state, cfg.stamina);
}

/**
 * Advance one player's movement and jump physics by `dtS` seconds in-place.
 * Uses only `+ - * /` and comparisons to guarantee cross-engine determinism.
 *
 * @param state Player state mutated in place.
 * @param input Per-tick input frame (`moveX` in `[-1, 1]`, `jump`).
 * @param dtS Fixed simulation step duration (s), defaults to `1/120 s`.
 * @param cfg Player physics parameters.
 * @param canJump Set `false` during serve lock (Phase 4+); defaults to `true`.
 * @returns `true` if a grounded direction reversal triggered a shoe squeak on this step.
 */
export function stepPlayer(
  state: PlayerState,
  input: Readonly<InputFrame>,
  dtS: number = DT,
  cfg: Readonly<PlayerPhysicsConfig> = DEFAULT_PLAYER_PHYSICS_CONFIG,
  canJump = true,
): boolean {
  if (!Number.isFinite(dtS) || dtS <= 0) {
    return false;
  }

  sanitizePlayerState(state, cfg);

  state.squeakCooldownS -= dtS;
  if (state.squeakCooldownS < 0) {
    state.squeakCooldownS = 0;
  }

  if (state.grounded && input.jump && canJump) {
    state.vy = cfg.jumpV0;
    state.grounded = false;
  }

  const rawMoveX = Number.isFinite(input.moveX) ? input.moveX : 0;
  let moveX = rawMoveX < -1 ? -1 : rawMoveX > 1 ? 1 : rawMoveX;
  const rawMoveZ = Number.isFinite(input.moveZ) ? input.moveZ : 0;
  let moveZ = rawMoveZ < -1 ? -1 : rawMoveZ > 1 ? 1 : rawMoveZ;
  const hasMoveInput = moveX !== 0 || moveZ !== 0;
  const sprintMult = stepStamina(state, state.grounded, hasMoveInput, input.sprint, dtS, cfg.stamina);
  const effectiveMaxSpeed = sprintMult === 1 ? cfg.maxSpeed : cfg.maxSpeed * sprintMult;
  const airFactor = state.grounded ? 1 : cfg.airControl;

  let squeaked: boolean;
  if (moveZ === 0 && state.vz === 0) {
    // Exact 1D path preserved bit-for-bit from Phase 1 (GAME_SPEC §15.4).
    const targetVx = moveX * effectiveMaxSpeed;
    const vxOld = state.vx;
    const absVxOld = vxOld < 0 ? -vxOld : vxOld;
    const absTargetVx = targetVx < 0 ? -targetVx : targetVx;
    const isAccelerating = moveX !== 0 && vxOld * moveX >= 0 && absVxOld <= absTargetVx;
    const rate = (isAccelerating ? cfg.accel : cfg.decel) * airFactor;

    const diff = targetVx - vxOld;
    squeaked =
      state.grounded &&
      absVxOld > cfg.squeakMinSpeed &&
      vxOld * diff < 0 &&
      state.squeakCooldownS <= TIME_EPSILON_S;
    if (squeaked) {
      state.squeakCooldownS = cfg.squeakCooldownS;
    }
    const absDiff = diff < 0 ? -diff : diff;
    const maxDeltaV = rate * dtS;

    let vxNew: number;
    let dx: number;
    if (absDiff <= maxDeltaV) {
      const tSub = rate > 0 ? absDiff / rate : 0;
      vxNew = targetVx;
      dx = 0.5 * (vxOld + vxNew) * tSub + vxNew * (dtS - tSub);
    } else {
      vxNew = vxOld + (diff > 0 ? maxDeltaV : -maxDeltaV);
      dx = 0.5 * (vxOld + vxNew) * dtS;
    }

    state.x += dx;
    state.vx = vxNew;
  } else {
    // 2D horizontal vector acceleration/deceleration using only +, -, *, / and Math.sqrt.
    const moveSq = moveX * moveX + moveZ * moveZ;
    if (moveSq > 1) {
      const invMoveLen = 1 / Math.sqrt(moveSq);
      moveX *= invMoveLen;
      moveZ *= invMoveLen;
    }
    const hasInput = moveX !== 0 || moveZ !== 0;
    const targetVx = moveX * effectiveMaxSpeed;
    const targetVz = moveZ * effectiveMaxSpeed;

    const vxOld = state.vx;
    const vzOld = state.vz;
    const vDotMove = vxOld * moveX + vzOld * moveZ;
    const vSq = vxOld * vxOld + vzOld * vzOld;
    const targetSq = targetVx * targetVx + targetVz * targetVz;
    const isAccelerating = hasInput && vDotMove >= 0 && vSq <= targetSq;
    const rate = (isAccelerating ? cfg.accel : cfg.decel) * airFactor;

    const diffX = targetVx - vxOld;
    const diffZ = targetVz - vzOld;
    squeaked =
      state.grounded &&
      vSq > cfg.squeakMinSpeed * cfg.squeakMinSpeed &&
      vxOld * diffX + vzOld * diffZ < 0 &&
      state.squeakCooldownS <= TIME_EPSILON_S;
    if (squeaked) {
      state.squeakCooldownS = cfg.squeakCooldownS;
    }

    const diffMag = Math.sqrt(diffX * diffX + diffZ * diffZ);
    const maxDeltaV = rate * dtS;

    let vxNew: number;
    let vzNew: number;
    let dx: number;
    let dz: number;
    if (diffMag <= maxDeltaV) {
      const tSub = rate > 0 ? diffMag / rate : 0;
      vxNew = targetVx;
      vzNew = targetVz;
      dx = 0.5 * (vxOld + vxNew) * tSub + vxNew * (dtS - tSub);
      dz = 0.5 * (vzOld + vzNew) * tSub + vzNew * (dtS - tSub);
    } else {
      const stepScale = maxDeltaV / diffMag;
      vxNew = vxOld + diffX * stepScale;
      vzNew = vzOld + diffZ * stepScale;
      dx = 0.5 * (vxOld + vxNew) * dtS;
      dz = 0.5 * (vzOld + vzNew) * dtS;
    }

    state.x += dx;
    state.z += dz;
    state.vx = vxNew;
    state.vz = vzNew;
  }

  const minX = state.playerIndex === 0 ? -cfg.backLimit : cfg.netMargin;
  const maxX = state.playerIndex === 0 ? -cfg.netMargin : cfg.backLimit;
  if (state.x < minX) {
    state.x = minX;
    if (state.vx < 0) {
      state.vx = 0;
    }
  } else if (state.x > maxX) {
    state.x = maxX;
    if (state.vx > 0) {
      state.vx = 0;
    }
  }

  if (state.z < -cfg.sideLimit) {
    state.z = -cfg.sideLimit;
    if (state.vz < 0) {
      state.vz = 0;
    }
  } else if (state.z > cfg.sideLimit) {
    state.z = cfg.sideLimit;
    if (state.vz > 0) {
      state.vz = 0;
    }
  }

  if (!state.grounded) {
    state.y += state.vy * dtS - 0.5 * cfg.gravity * dtS * dtS;
    state.vy -= cfg.gravity * dtS;

    if (state.y <= cfg.groundEpsilon && state.vy <= 0) {
      state.y = 0;
      state.vy = 0;
      state.grounded = true;
    }
  }

  return squeaked;
}
