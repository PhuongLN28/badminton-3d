import type {
  DifficultyPreset,
  GiftBoxSnapshot,
  InputFrame,
  MatchPhase,
  PlayerIndex,
  PlayerParams,
  PlayerSnapshot,
  ShotType,
  ShuttleSnapshot,
  SimEvent,
  SwingKind,
} from '../types';

/** Swing kinds the AI may trigger during a rally (serve is handled separately). */
export type AiSwingKind = Exclude<SwingKind, 'serve'>;

/** Predicted shuttle intercept option along the bot's side of the court. */
export interface InterceptCandidate {
  /** Swing kind matching the intercept height band. */
  kind: AiSwingKind;
  /** Time from prediction start until the shuttle reaches the target point (s). */
  t: number;
  /** Shuttle X coordinate at the candidate point (m). */
  x: number;
  /** Shuttle Y coordinate at the candidate point (m). */
  y: number;
  /** Shuttle Z coordinate at the candidate point (m). */
  z: number;
  /** Optimal racket contact time from prediction start (s). */
  tContact: number;
  /** True when the candidate requires a jump to reach overhead height. */
  jump: boolean;
}

/** Result of predicting the shuttle trajectory for AI planning. */
export interface FlightPrediction {
  /** Feasible height-band intercept points on the bot's side. */
  candidates: InterceptCandidate[];
  /** Predicted floor landing X coordinate (m), or null if not reached within horizon. */
  landX: number | null;
  /** Predicted floor landing Z coordinate (m), or null if not reached within horizon. */
  landZ: number | null;
  /** Predicted flight time to floor landing (s), or null if not reached within horizon. */
  tLand: number | null;
  /** True when the predicted path collides with the net. */
  hitsNet: boolean;
  /** True when the shuttle enters or is already on the bot's side of the net. */
  crossesToBot: boolean;
}

/** Public match state visible to the bot for one simulation tick (no hidden internals). */
export interface BotObservation {
  /** Current simulation tick counter (ticks). */
  readonly tick: number;
  /** Duration of one simulation step (s). */
  readonly stepDtS: number;
  /** Current match state machine phase. */
  readonly phase: MatchPhase;
  /** Player index designated to serve the current rally. */
  readonly server: PlayerIndex;
  /** Read-only snapshot of the bot player. */
  readonly self: Readonly<PlayerSnapshot>;
  /** Pre-resolved physical/timing parameters of the bot player (Phase 10, GAME_SPEC §15.15). */
  readonly selfParams?: Readonly<PlayerParams>;
  /** Read-only snapshot of the opponent player. */
  readonly opponent: Readonly<PlayerSnapshot>;
  /** Read-only snapshot of the shuttlecock. */
  readonly shuttle: Readonly<ShuttleSnapshot>;
  /** Current game points and match game counts. */
  readonly score: {
    readonly points: readonly [number, number];
    readonly games: readonly [number, number];
  };
  /** Simulation events emitted on the previous tick. */
  readonly events: readonly SimEvent[];
  /** Active Fun-mode gift boxes visible on court (Phase 11). */
  readonly items?: readonly GiftBoxSnapshot[] | undefined;
}

/** High-level AI state machine mode exposed for debug overlays and tests. */
export type BotBehaviorState =
  | 'IDLE'
  | 'SERVING'
  | 'REACTING'
  | 'INTERCEPT'
  | 'LEAVE'
  | 'RETURN_BASE'
  | 'PICKUP_ITEM';

/** Diagnostic snapshot of the bot's current decision and targets. */
export interface BotDebugPlan {
  /** Current high-level AI state. */
  state: BotBehaviorState;
  /** Active difficulty preset. */
  difficulty: DifficultyPreset;
  /** Target standing X coordinate (m), or null when idle. */
  standX: number | null;
  /** Target standing Z coordinate (m), or null when idle. */
  standZ: number | null;
  /** Target shuttle intercept position (m), or null when not intercepting. */
  intercept: { x: number; y: number; z: number } | null;
  /** Predicted shuttle landing X coordinate (m), or null when unavailable. */
  predictedLandX: number | null;
  /** Predicted shuttle landing Z coordinate (m), or null when unavailable. */
  predictedLandZ: number | null;
  /** Selected swing kind for the planned intercept, or null. */
  candidateKind: AiSwingKind | null;
  /** Intended shot type for the planned intercept, or null. */
  intendedShot: ShotType | null;
  /** True when the bot plans to jump smash. */
  jumpSmash: boolean;
  /** Planning stage: 0 = none, 1 = initial reaction plan, 2 = net-cross replan. */
  planStage: 0 | 1 | 2;
}

/** Stateful deterministic AI controller outputting one InputFrame per tick. */
export interface BotController {
  /** Player slot controlled by this bot. */
  readonly player: PlayerIndex;
  /** Active difficulty preset. */
  readonly difficulty: DifficultyPreset;
  /** Compute the bot's input for the current tick from public observation only. */
  update(obs: BotObservation): Readonly<InputFrame>;
  /** Reset internal plan state and optionally reseed or switch difficulty. */
  reset(seed?: number, difficulty?: DifficultyPreset): void;
  /** Return read-only debug plan details for overlays and assertions. */
  getDebugPlan(): Readonly<BotDebugPlan>;
}
