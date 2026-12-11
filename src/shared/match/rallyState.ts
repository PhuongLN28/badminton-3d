import {
  DEBUG_AUTO_RETURN,
  DEFAULT_RNG_SEED,
  PLAYER_SIDE_LIMIT,
  PRACTICE_TOSS_VY,
  SERVE_CONTACT_OFFSET_X,
  SERVE_CONTACT_Y,
} from '../config';
import { createRng, type SeededRng } from '../math/rng';
import { initialShuttleOrientation } from '../physics/orientation';
import {
  DEFAULT_PHYSICS_CONFIG,
  createShuttleScratch,
  createShuttleState,
  shuttleVtForType,
  spawnShuttleState,
  type PhysicsConfig,
  type ShuttleScratch,
  type ShuttleState,
} from '../physics/shuttle';
import { createPlayerState, type PlayerState } from '../player/playerSim';
import { resetStamina } from '../player/stamina';
import {
  NEUTRAL_PLAYER_PARAMS,
  createMutablePlayerPhysicsConfig,
  syncPlayerPhysicsConfig,
  type MutablePlayerPhysicsConfig,
} from '../player/stats';
import { createSwingState, type SwingState, type SwingTicks } from '../player/swing';
import type {
  Equipment,
  InputFrame,
  PlayerIndex,
  PlayerParams,
  ReadonlyVec3,
  ShuttleType,
  SimEvent,
  Vec3,
} from '../types';

/** `PhysicsConfig` with writable fields, so debug tools can flip drag, gravity and net collision. */
export type MutablePhysicsConfig = {
  -readonly [K in keyof PhysicsConfig]: PhysicsConfig[K];
};

/**
 * Mutable state of one rally without rules or score (precursor of `MatchSim`, Phase 4):
 * two players with swing state machines, one shuttle, a seeded RNG and the double-hit lock.
 */
export interface RallyState {
  /** Ticks simulated so far (count). */
  tick: number;
  /** P1 (index 0, x < 0) and P2 (index 1, x > 0). */
  players: [PlayerState, PlayerState];
  /** Swing state machine of each player. */
  swings: [SwingState, SwingState];
  /** Swing phase lengths for each player (ticks), refreshed every `stepRally`. */
  playerTicks: [SwingTicks, SwingTicks];
  /** Pre-resolved physical/timing parameters of each player (Phase 10, GAME_SPEC §15.15). */
  playerParams: [PlayerParams, PlayerParams];
  /** Pre-allocated player physics configs derived from `playerParams` (allocation-free in `stepRally`). */
  playerPhysicsCfg: [MutablePlayerPhysicsConfig, MutablePlayerPhysicsConfig];
  /** The shuttle. */
  shuttle: ShuttleState;
  /** Scratch buffers of `stepShuttle`; `prevPos` holds the shuttle position before the last step. */
  shuttleScratch: ShuttleScratch;
  /** Physics parameters used by `stepShuttle`, `predictSwingKind` and `spawnRallyShuttle`. */
  physicsCfg: MutablePhysicsConfig;
  /** Seeded RNG feeding the timing noise. */
  rng: SeededRng;
  /** Seed of `rng` (32-bit unsigned integer). */
  seed: number;
  /** Last player who hit the shuttle; that player cannot hit again until the opponent hits or it lands. */
  lastHitter: PlayerIndex | null;
  /** True while the shuttle currently in flight was launched by a Fireball SMASH (Phase 11). */
  shuttleFireball: boolean;
  /**
   * Whether rackets can hit the shuttle. `MatchSim` turns it off outside MENU and RALLY (D-032);
   * the default `true` keeps the free-practice behavior of Phase 3.
   */
  hitsEnabled: boolean;
  /** Whether each player may start a jump (serve lock, D-032); a jump already under way is not cut short. */
  canJump: [boolean, boolean];
  /** Temporary Phase 2 bounce off the player boxes, used by the debug lab only. */
  autoReturnEnabled: boolean;
  /** Events of the latest `stepRally`; the array is reused, so copy what must be kept. */
  events: SimEvent[];
  /** Movement input handed to `stepPlayer` (swing slowdown applied), reused every tick. */
  moveInputs: [InputFrame, InputFrame];
  /** Contact point of the best hit candidate this tick (m), reused. */
  bestContact: Vec3;
  /** Contact point of the candidate under test (m), reused. */
  candidateContact: Vec3;
}

/**
 * Create a rally with both players at their start positions and an idle shuttle.
 *
 * @param seed 32-bit seed of the timing-noise RNG.
 */
export function createRallyState(seed: number = DEFAULT_RNG_SEED): RallyState {
  const safeSeed = seed >>> 0;
  return {
    tick: 0,
    players: [createPlayerState(0), createPlayerState(1)],
    swings: [createSwingState(), createSwingState()],
    playerTicks: [
      { windup: 0, active: 0, recovery: 0 },
      { windup: 0, active: 0, recovery: 0 },
    ],
    playerParams: [NEUTRAL_PLAYER_PARAMS, NEUTRAL_PLAYER_PARAMS],
    playerPhysicsCfg: [
      createMutablePlayerPhysicsConfig(NEUTRAL_PLAYER_PARAMS),
      createMutablePlayerPhysicsConfig(NEUTRAL_PLAYER_PARAMS),
    ],
    shuttle: createShuttleState(),
    shuttleScratch: createShuttleScratch(),
    physicsCfg: { ...DEFAULT_PHYSICS_CONFIG },
    rng: createRng(safeSeed),
    seed: safeSeed,
    lastHitter: null,
    shuttleFireball: false,
    hitsEnabled: true,
    canJump: [true, true],
    autoReturnEnabled: DEBUG_AUTO_RETURN,
    events: [],
    moveInputs: [
      { moveX: 0, moveZ: 0, jump: false, swing: null, aim: 0, aimSide: 0, sprint: false },
      { moveX: 0, moveZ: 0, jump: false, swing: null, aim: 0, aimSide: 0, sprint: false },
    ],
    bestContact: { x: 0, y: 0, z: 0 },
    candidateContact: { x: 0, y: 0, z: 0 },
  };
}

/** Assign resolved `PlayerParams` and optional `Equipment` to one rally player without per-tick allocation. */
export function setRallyPlayerParams(
  s: RallyState,
  player: PlayerIndex,
  params: PlayerParams,
  equipment: Equipment | null = null,
): void {
  s.playerParams[player] = params;
  syncPlayerPhysicsConfig(s.playerPhysicsCfg[player], params);
  s.players[player].stats = params.stats;
  s.players[player].equipment = equipment;
}

/** Update the active shuttlecock type (`'feather' | 'plastic'`) and terminal velocity `physicsCfg.vt`. */
export function setRallyShuttleType(s: RallyState, type: ShuttleType): void {
  s.shuttle.type = type;
  s.physicsCfg.vt = shuttleVtForType(type);
}

/** Reseed the timing-noise RNG; the next shot draws from the new stream. */
export function setRallySeed(s: RallyState, seed: number): void {
  s.seed = seed >>> 0;
  s.rng = createRng(s.seed);
}

/**
 * Launch the shuttle at `p` (m) with velocity `v` (m/s) using `s.physicsCfg`, orient the nose along
 * `v` and release the double-hit lock. Swing states are left alone.
 */
export function spawnRallyShuttle(s: RallyState, p: ReadonlyVec3, v: ReadonlyVec3): void {
  spawnShuttleState(s.shuttle, p, v, s.physicsCfg);
  initialShuttleOrientation(s.shuttle.vel, s.shuttle.quat);
  s.lastHitter = null;
  s.shuttleFireball = false;
}

/**
 * Temporary practice toss (ROADMAP Phase 3 item 8): launch the shuttle straight up from the hand of
 * `player`, `SERVE_CONTACT_OFFSET_X` in front of the feet and `SERVE_CONTACT_Y` above them.
 */
export function tossPracticeShuttle(s: RallyState, player: PlayerIndex): void {
  const owner = s.players[player];
  spawnRallyShuttle(
    s,
    {
      x: owner.x + owner.facing * SERVE_CONTACT_OFFSET_X,
      y: owner.y + SERVE_CONTACT_Y,
      z: owner.z,
    },
    { x: 0, y: PRACTICE_TOSS_VY, z: 0 },
  );
}

/**
 * Get both players ready for a serve without allocating: both swings back to READY (button, kind and
 * `hasHit` cleared, mirrored into `PlayerState.swingState`), the shuttle idle at rest where it is and
 * the double-hit lock released. `swing.ts` is untouched; the caller owns positions and the flags
 * `hitsEnabled` / `canJump`. Everything is reset in place because callers hold references to `s`,
 * `s.shuttle` and the swing objects.
 */
export function resetRallyForServe(s: RallyState): void {
  for (const swing of s.swings) {
    swing.phase = 'READY';
    swing.elapsedTicks = 0;
    swing.button = null;
    swing.kind = null;
    swing.aim = 0;
    swing.aimSide = 0;
    swing.hasHit = false;
  }
  s.players[0].swingState = 'READY';
  s.players[1].swingState = 'READY';
  s.players[0].squeakCooldownS = 0;
  s.players[1].squeakCooldownS = 0;
  resetStamina(s.players[0], s.playerPhysicsCfg[0].stamina);
  resetStamina(s.players[1], s.playerPhysicsCfg[1].stamina);
  const shuttle = s.shuttle;
  shuttle.state = 'idle';
  shuttle.vel.x = 0;
  shuttle.vel.y = 0;
  shuttle.vel.z = 0;
  s.lastHitter = null;
  s.shuttleFireball = false;
}

/**
 * Teleport `player` to `x` (m) at rest on the ground, clamped to the legal range of that side
 * (test and debug use). A non-finite `x` falls back to the start position.
 */
export function setRallyPlayerPos(
  s: RallyState,
  player: PlayerIndex,
  x: number,
  z = 0,
): void {
  const target = s.players[player];
  const created = createPlayerState(player, x);
  target.x = created.x;
  target.y = 0;
  const rawZ = Number.isFinite(z) ? z : 0;
  target.z =
    rawZ < -PLAYER_SIDE_LIMIT ? -PLAYER_SIDE_LIMIT : rawZ > PLAYER_SIDE_LIMIT ? PLAYER_SIDE_LIMIT : rawZ;
  target.vx = 0;
  target.vy = 0;
  target.vz = 0;
  target.grounded = true;
  target.squeakCooldownS = 0;
}

/**
 * Teleport `player` to `x` (m) at `z = 0` on the ground, clamped to the legal range of that side
 * (test and debug use). A non-finite `x` falls back to the start position.
 */
export function setRallyPlayerX(s: RallyState, player: PlayerIndex, x: number): void {
  setRallyPlayerPos(s, player, x, 0);
}
