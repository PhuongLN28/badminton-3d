/** 3D vector in SI meters (or m/s). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Immutable 3D vector view. */
export interface ReadonlyVec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Unit quaternion representing 3D orientation. */
export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** Swing action button requested in an input frame (GAME_SPEC §15.2, §15.3). */
export type SwingButton = 'high' | 'soft' | null;

/** Swing action button that is actually pressed (never null). */
export type PressedSwingButton = Exclude<SwingButton, null>;

/** Aim direction along court depth (-1 back, 0 neutral, +1 forward toward net) or side (-1 left, 0 neutral, +1 right). */
export type AimDirection = -1 | 0 | 1;

/** Per-tick player input snapshot emitted by keyboard, AI, or network (GAME_SPEC §15.2). */
export interface InputFrame {
  /** World X movement intent in [-1, 1] (along court depth). */
  moveX: number;
  /** World Z movement intent in [-1, 1] (across court width). */
  moveZ: number;
  /** True while jump is pressed. */
  jump: boolean;
  /** Swing button pressed on this tick, or null. */
  swing: SwingButton;
  /** Aim modifier along court depth (+1 toward net, -1 deeper). */
  aim: AimDirection;
  /** Lateral aim modifier relative to hitter (+1 hitter's right when facing the net). */
  aimSide: AimDirection;
  /** True while sprint is held (Phase 8 effect; read-only in Phase 7). */
  sprint: boolean;
}

/** Pre-allocated neutral 7-field `InputFrame`. */
export const IDLE_INPUT_FRAME: Readonly<InputFrame> = Object.freeze({
  moveX: 0,
  moveZ: 0,
  jump: false,
  swing: null,
  aim: 0,
  aimSide: 0,
  sprint: false,
});

function clampFiniteUnit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  if (value < -1) return -1;
  if (value > 1) return 1;
  return value === 0 ? 0 : value;
}

function normalizeAimDir(value: unknown): AimDirection {
  return value === -1 ? -1 : value === 1 ? 1 : 0;
}

/**
 * Fill missing fields with defaults, clamp `moveX`/`moveZ` into `[-1, 1]`, and normalize `(moveX, moveZ)`
 * to unit length when its Euclidean norm exceeds 1, per GAME_SPEC §15.2.
 */
export function normalizeInputFrame(partial: Readonly<Partial<InputFrame>>): InputFrame {
  let moveX = clampFiniteUnit(partial.moveX);
  let moveZ = clampFiniteUnit(partial.moveZ);
  const lenSq = moveX * moveX + moveZ * moveZ;
  if (lenSq > 1) {
    const invLen = 1 / Math.sqrt(lenSq);
    moveX *= invLen;
    moveZ *= invLen;
  }
  return {
    moveX,
    moveZ,
    jump: Boolean(partial.jump),
    swing: partial.swing === 'high' || partial.swing === 'soft' ? partial.swing : null,
    aim: normalizeAimDir(partial.aim),
    aimSide: normalizeAimDir(partial.aimSide),
    sprint: Boolean(partial.sprint),
  };
}

/** Shot classification types, per GAME_SPEC §5.3. */
export type ShotType =
  | 'CLEAR'
  | 'LIFT'
  | 'SMASH'
  | 'DRIVE'
  | 'DROP'
  | 'BLOCK'
  | 'NET_SHOT'
  | 'HIGH_SERVE'
  | 'LOW_SERVE';

/** Swing animation / hitbox plane kind, per GAME_SPEC §5.2. */
export type SwingKind = 'overhead' | 'mid' | 'underhand' | 'serve';

/** Timing grade around center of ACTIVE swing window, per GAME_SPEC §5.6. */
export type TimingGrade = 'PERFECT' | 'GOOD' | 'OK';

/** Swing state machine phase, per GAME_SPEC §5.1. */
export type SwingPhase = 'READY' | 'WINDUP' | 'ACTIVE' | 'RECOVERY';

/** Racket hitbox sphere relative to the player feet, per GAME_SPEC §5.2. */
export interface HitboxSpec {
  /** Forward offset of the sphere center along the facing direction (m). */
  offsetX: number;
  /** Height of the sphere center above the player feet (m). */
  offsetY: number;
  /** Sphere radius (m). */
  radius: number;
}

/** Shot solver strategy, per GAME_SPEC §5.4. */
export type SolveMode = 'FIXED_ELEV' | 'FIXED_SPEED' | 'TWO_POINT';

/** Fields shared by every shot parameter set, per GAME_SPEC §5.4, §5.5 and §5.7. */
export interface ShotParamsBase {
  /** Default landing depth measured from the net toward the opponent (m). */
  defaultDepth: number;
  /** Allowed landing depth span [min, max] measured from the net (m). */
  depthRange: readonly [number, number];
  /** Minimum clearance above the net top required when assist is on (m). */
  minNetClearance: number;
  /** Landing depth shift applied per aim step, forward shortens and backward deepens (m). */
  aimDeltaM: number;
}

/** Shot parameters, discriminated by `solveMode`, per GAME_SPEC §5.4. */
export type ShotParams =
  | (ShotParamsBase & {
      solveMode: 'FIXED_ELEV';
      /** Fixed launch elevation (deg). */
      elevationDeg: number;
    })
  | (ShotParamsBase & {
      solveMode: 'FIXED_SPEED';
      /** Fixed launch speed (m/s). */
      speed: number;
    })
  | (ShotParamsBase & {
      solveMode: 'TWO_POINT';
      /** Target clearance above the net top (m). */
      clearance: number;
    });

/** Error model and speed factor of one timing grade, per GAME_SPEC §5.6. */
export interface TimingParams {
  /** Landing depth standard deviation (m). */
  targetSigmaM: number;
  /** Launch angle standard deviation (deg). */
  angleSigmaDeg: number;
  /** Net clearance standard deviation (m). */
  clearanceSigmaM: number;
  /** Launch speed multiplier (dimensionless). */
  speedFactor: number;
}

/** Supported game modes, per GAME_SPEC §1. */
export type GameMode = 'pve' | 'local' | 'online';

/** Camera perspective mode, per GAME_SPEC §15.12 and D-057. */
export type CameraMode = 'chase' | 'side';

/** Supported match rulesets (Phase 11, GAME_SPEC §15.17). */
export type Ruleset = 'competitive' | 'fun';

/** In-match Fun-mode power-up item identifiers (GAME_SPEC §15.17). */
export type ItemId = 'fireball' | 'slowmo' | 'net_shield' | 'magnet';

/** Active in-match item effect state exposed on player snapshots and HUD. */
export interface ActiveEffectSnapshot {
  readonly item: ItemId;
  /** Remaining active duration in simulation ticks (0 for charge-based items). */
  readonly remainingTicks: number;
  /** Remaining single-use charges (0 for timed items). */
  readonly charges: number;
}

/** Active gift box state exposed via test hooks and AI observations (GAME_SPEC §15.17, §15.21). */
export interface GiftBoxSnapshot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly item: ItemId;
  readonly state: 'falling' | 'grounded';
  readonly fallRemainingTicks: number;
  readonly ttlTicks: number;
}

/** Selectable plush character identifier, per GAME_SPEC §15.14. */
export type CharacterId = 'minh' | 'lan';

/** Selectable racket equipment identifiers, per GAME_SPEC §15.16. */
export type RacketId = 'light_breeze' | 'thunder' | 'feather_light';

/** Selectable shoe equipment identifiers, per GAME_SPEC §15.16. */
export type ShoeId = 'speed_shoes' | 'jump_shoes';

/** Selectable headband equipment identifiers, per GAME_SPEC §15.16. */
export type HeadbandId = 'endurance_band';

/** Pre-match equipment loadout for one player, per GAME_SPEC §15.16. */
export interface Equipment {
  readonly racket: RacketId;
  readonly shoe: ShoeId | null;
  readonly headband: HeadbandId | null;
}

/** Playable shuttlecock type, per GAME_SPEC §15.18. */
export type ShuttleType = 'feather' | 'plastic';

/** Base or effective character attribute scores in [1, 10], per GAME_SPEC §15.14–§15.15. */
export interface CharacterStats {
  readonly power: number;
  readonly speed: number;
  readonly jump: number;
  readonly control: number;
}

/** Attribute scores in [1, 10] after character + equipment resolution, per GAME_SPEC §15.15. */
export type PlayerStats = CharacterStats;

/** Pre-resolved physical/timing parameters derived from stats + equipment once at match start (GAME_SPEC §15.15). */
export interface PlayerParams {
  readonly stats: Readonly<PlayerStats>;
  /** Multiplier applied to SMASH speed and post-solve DRIVE velocity (dimensionless, 1 at P=6). */
  readonly powerSpeedMult: number;
  /** Base SMASH launch speed before jump/timing multipliers (m/s, 60 at P=6). */
  readonly smashSpeed: number;
  /** Maximum horizontal run speed on the ground (m/s, 5.0 at S=6). */
  readonly maxSpeed: number;
  /** Horizontal run acceleration (m/s^2, 30.0 at S=6). */
  readonly accel: number;
  /** Horizontal deceleration when braking (m/s^2, 40.0 at S=6). */
  readonly decel: number;
  /** Initial vertical jump velocity (m/s, 4.2 at J=6). */
  readonly jumpV0: number;
  /** Multiplier applied to timing noise standard deviations (dimensionless, 1 at C=6, floor 0.4). */
  readonly controlSigmaMult: number;
  /** Integer swing speed modifier from equipment (0 default, -1 for Vợt Sấm Sét). */
  readonly swingSpeedDelta: number;
  /** Swing wind-up duration (s, 0.05 default, 0.06 for Vợt Sấm Sét). */
  readonly swingWindupS: number;
  /** Hitbox radius and lateral half-length multiplier (dimensionless, 1.0 default, 1.15 for Vợt Lông Vũ). */
  readonly hitboxScale: number;
  /** Stamina regeneration rate while not sprinting (1/s, 0.15 default, 0.18 for Băng Đầu Bền Bỉ). */
  readonly staminaRegenPerS: number;
}

/** AI difficulty presets, per GAME_SPEC §8.4. */
export type DifficultyPreset = 'easy' | 'normal' | 'hard';

/** Tunable AI behavioral parameters per difficulty preset, per GAME_SPEC §8.4. */
export interface AiDifficultyParams {
  /** Delay before reacting after opponent hits the shuttle (ms). */
  reactionMs: number;
  /** Standard deviation of Plan #1 prediction noise (m). */
  predictNoiseM: number;
  /** Maximum movement speed multiplier relative to PLAYER_MAX_SPEED (0..1). */
  speedFactor: number;
  /** Standard deviation of swing timing offset around optimal contact (s). */
  timingSigmaS: number;
  /** Margin outside court boundary required to leave the shuttle untouched (m; Infinity = never leave). */
  leaveMarginM: number;
  /** Multiplier applied to base SMASH selection weight (dimensionless). */
  smashWeightMult: number;
  /** Probability of choosing the smart aim away from opponent (0..1). */
  aimSmart: number;
  /** Probability of opting for a jump smash when overhead candidate qualifies (0..1). */
  jumpSmashChance: number;
  /** Whether the bot prefers the latest feasible candidate instead of the earliest/highest one. */
  preferLatestCandidate: boolean;
  /** Whether the bot may hold sprint when normal speed is late and stamina permits (Phase 8). */
  canSprint: boolean;
  /** Whether the bot chases reachable own-court gift boxes when waiting in Fun mode (Phase 11). */
  chasesItems: boolean;
}

/** Match state machine phases, per GAME_SPEC §7.4. */
export type MatchPhase =
  | 'MENU'
  | 'MATCH_INTRO'
  | 'SERVE_SETUP'
  | 'AWAIT_SERVE'
  | 'RALLY'
  | 'POINT_END'
  | 'GAME_END'
  | 'MATCH_END'
  | 'PAUSED';

/** Rally end fault/win reason codes, per GAME_SPEC §7.2 and §15.9. */
export type RallyEndReason =
  | 'IN'
  | 'OUT'
  | 'NET'
  | 'SERVE_SHORT'
  | 'SERVE_FAULT'
  | 'SERVE_WRONG_COURT'
  | 'SERVE_TOO_HIGH'
  | 'DOUBLE_HIT'
  | 'REACH_OVER'
  | 'FORFEIT';

/** Player index (0 = P1 left, 1 = P2 right). */
export type PlayerIndex = 0 | 1;

/** Discrete events produced by MatchSim.step(). */
export type SimEvent =
  | {
      type: 'hit';
      tick: number;
      hitter: PlayerIndex;
      shot: ShotType;
      swing: SwingKind;
      timing: TimingGrade;
      contact: Vec3;
      v0: Vec3;
      speedKmh: number;
      targetDepth: number;
      adjusted: boolean;
      /** Contact time minus ACTIVE span center (s); negative means early, positive means late. */
      timingOffsetS: number;
    }
  | {
      type: 'netHit';
      tick: number;
      heightM: number;
      fromSide: PlayerIndex;
    }
  | {
      type: 'land';
      tick: number;
      x: number;
      z: number;
      subTickFraction: number;
    }
  | {
      type: 'rallyEnd';
      tick: number;
      winner: PlayerIndex;
      reason: RallyEndReason;
    }
  | {
      type: 'score';
      tick: number;
      scores: [number, number];
      games: [number, number];
      server: PlayerIndex;
    }
  | {
      type: 'gameEnd';
      tick: number;
      winner: PlayerIndex;
      scores: [number, number];
    }
  | {
      type: 'matchEnd';
      tick: number;
      winner: PlayerIndex;
      games: [number, number];
    }
  | {
      type: 'squeak';
      tick: number;
      player: PlayerIndex;
      x: number;
    }
  | {
      type: 'swing';
      tick: number;
      player: PlayerIndex;
      kind: SwingKind;
      button: PressedSwingButton;
    }
  | {
      type: 'serve';
      tick: number;
      server: PlayerIndex;
      shot: 'HIGH_SERVE' | 'LOW_SERVE';
    }
  | {
      type: 'itemSpawn';
      tick: number;
      x: number;
      z: number;
      item: ItemId;
    }
  | {
      type: 'itemPickup';
      tick: number;
      player: PlayerIndex;
      item: ItemId;
    }
  | {
      type: 'itemUse';
      tick: number;
      player: PlayerIndex;
      item: ItemId;
    }
  | {
      type: 'itemExpire';
      tick: number;
      x: number;
      z: number;
      item: ItemId;
    };

/** Points needed to win a game (points), per GAME_SPEC §7.1: quick, default and BWF presets. */
export type PointsToWin = 5 | 11 | 21;

/** Games needed to win a match (games), per GAME_SPEC §7.1: single game or best of three. */
export type GamesToWin = 1 | 2;

/** Service court the server stands in and serves from, per GAME_SPEC §7.3 (used by the 3D mode, Phase 8a). */
export type ServiceCourt = 'right' | 'left';

/** Game scoring preset, per GAME_SPEC §7.1. */
export interface ScoringPreset {
  /** Points needed to win a game when the lead is large enough (points). */
  pointsToWin: number;
  /** Minimum point lead needed to win a game (points). */
  winBy: number;
  /** Score where the first player to reach it wins regardless of the lead (points). */
  cap: number;
}

/** Complete scoring rules of a match: one game preset plus the games needed to win, per GAME_SPEC §7.1. */
export interface ScoringRules extends ScoringPreset {
  /** Games needed to win the match (games). */
  gamesToWin: GamesToWin;
}

/** Match rules and mode configuration, per GAME_SPEC §1 & §7.1. */
export interface MatchConfig {
  mode: GameMode;
  difficulty: DifficultyPreset;
  pointsToWin: PointsToWin;
  gamesToWin: GamesToWin;
  gameSpeed: number;
  seed: number;
  /** Selected character for [P1, P2] (Phase 9, GAME_SPEC §15.14). */
  characters: [CharacterId, CharacterId];
  /** Selected jersey color index in `0..3` for [P1, P2] (Phase 9). */
  jerseys: [number, number];
  /** Selected pre-match equipment for [P1, P2] (Phase 10, GAME_SPEC §15.16). */
  equipment: [Equipment, Equipment];
  /** Active shuttlecock type (Phase 10, GAME_SPEC §15.18). */
  shuttleType: ShuttleType;
  /** Match ruleset: standard competitive or Fun mode with items (Phase 11, GAME_SPEC §15.17). */
  ruleset: Ruleset;
}

/** Read-only player snapshot exposed via test hooks. */
export interface PlayerSnapshot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: 1 | -1;
  grounded: boolean;
  swingState: SwingPhase;
  /** Normalized remaining sprint stamina in `[0, 1]` (Phase 8, GAME_SPEC §15.13). */
  stamina: number;
  /** Active character id when assigned by MatchState (Phase 9); `null` or absent for the neutral character. */
  character?: CharacterId | null | undefined;
  /** Effective stats in [1, 10] when assigned by MatchState (Phase 10, GAME_SPEC §15.15). */
  stats?: Readonly<PlayerStats> | undefined;
  /** Active equipment loadout when assigned by MatchState (Phase 10, GAME_SPEC §15.16). */
  equipment?: Readonly<Equipment> | undefined;
  /** Active Fun-mode power-up effects on this player (Phase 11, GAME_SPEC §15.21). */
  effects?: readonly ActiveEffectSnapshot[] | undefined;
}

/** Read-only shuttle snapshot exposed via test hooks. */
export interface ShuttleSnapshot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  state: 'idle' | 'flying' | 'grounded';
  /** Active shuttlecock type (`'feather'` | `'plastic'`, Phase 10, GAME_SPEC §15.18). */
  type?: ShuttleType | undefined;
}

/** Read-only scoreboard snapshot exposed via test hooks. */
export interface ScoreSnapshot {
  points: [number, number];
  games: [number, number];
}

/** Deterministic snapshot exposed by BadmintonTestHooks.getState(), per GAME_SPEC §13.2. */
export interface TestSnapshot {
  phase: MatchPhase;
  mode: GameMode;
  difficulty: DifficultyPreset;
  tick: number;
  players: [PlayerSnapshot, PlayerSnapshot];
  shuttle: ShuttleSnapshot;
  score: ScoreSnapshot;
  server: PlayerIndex;
  /** Phase the match was in before it was paused, or null when not paused. */
  pausedFrom: MatchPhase | null;
  /** Winner of the match once MATCH_END is reached, otherwise null. */
  matchWinner: PlayerIndex | null;
  /** Number of the game in progress, starting at 1 (games). */
  gameNumber: number;
  /** Active match ruleset (`'competitive'` | `'fun'`, Phase 11, GAME_SPEC §15.21). */
  ruleset: Ruleset;
  /** Active gift boxes on court in Fun mode (Phase 11, GAME_SPEC §15.21). */
  items: readonly GiftBoxSnapshot[];
  lastEvents: SimEvent[];
}

/** Automated testing API attached on client when DEV or ?test=1 is active, per GAME_SPEC §13.2. */
export interface BadmintonTestHooks {
  getState(): TestSnapshot;
  getEvents(sinceTick?: number): SimEvent[];
  pause(): void;
  resume(): void;
  step(ticks: number): void;
  setSeed(seed: number): void;
  startMatch(cfg: Partial<MatchConfig>): void;
  spawnShuttle(p: Vec3, v: Vec3): void;
  /** Toss the practice shuttle from the hand of `player` (same as the temporary `T` key, Phase 3). */
  tossShuttle(player: PlayerIndex): void;
  /** Teleport `player` to `x` (m) at `z = 0` on the ground, clamped to the legal range (legacy alias). */
  setPlayerX(player: PlayerIndex, x: number): void;
  /** Teleport `player` to `(x, z)` (m) at rest on the ground, clamped to the legal 3D range (test only). */
  setPlayerPos(player: PlayerIndex, x: number, z: number): void;
  forceLanding(x: number, z?: number): void;
  setInput(player: PlayerIndex, input: Partial<InputFrame>, ticks?: number): void;
  /** Read current Web Audio context state without monkey-patching globals (Phase 6, D-051). */
  getAudioState?(): AudioContextStatus;
  /** Read active gameplay camera mode (`'chase'` or `'side'`, Phase 8, GAME_SPEC §15.21). */
  getCameraMode?(): CameraMode;
  /** Override `player` equipment in the MENU sandbox (Phase 10, GAME_SPEC §15.21). */
  setEquipment?(player: PlayerIndex, eq: Partial<Equipment>): void;
  /** Spawn a gift box at `(x, z)` in Fun-mode RALLY (Phase 11, GAME_SPEC §15.21). */
  spawnGiftBox?(x: number, z: number, item: ItemId): boolean;
}

/** Supported game speed multipliers selectable in Settings, per GAME_SPEC §3 and §11. */
export type GameSpeedPreset = 1 | 1.15 | 1.3;

/** Per-player match statistics displayed on the result screen, per GAME_SPEC §11. */
export interface PlayerMatchStats {
  /** Non-serve hits made by this player (count). */
  totalHits: number;
  /** Number of SMASH hits made by this player (count). */
  smashCount: number;
  /** Fastest SMASH speed recorded for this player (km/h). */
  fastestSmashKmh: number;
  /** Non-serve hits graded PERFECT (count). */
  perfectHits: number;
}

/** Whole-match statistics tracked in MatchState, per GAME_SPEC §11. */
export interface MatchStats {
  players: [PlayerMatchStats, PlayerMatchStats];
  /** Total hits (including serve) in the ongoing rally (count). */
  currentRallyHits: number;
  /** Highest hit count reached in any completed rally of the match (count). */
  longestRallyHits: number;
}

/** Runtime status of the browser Web Audio context for diagnostics and E2E checks (D-051). */
export type AudioContextStatus =
  | 'uninitialized'
  | 'suspended'
  | 'running'
  | 'closed'
  | 'unavailable';
