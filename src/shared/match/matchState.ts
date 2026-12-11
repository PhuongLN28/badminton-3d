import {
  CHARACTER_SPECS,
  isCharacterId,
  resolveMatchCharacters,
  sanitizeJerseyIndex,
} from '../characters';
import { DEFAULT_MATCH_CONFIG, DT, PLAYER_INITIAL_X } from '../config';
import { cloneEquipment, isHeadbandId, isRacketId, isShoeId } from '../items/equipment';
import {
  clearGiftBoxSilently,
  createGiftBoxState,
  resetGiftBoxForMatch,
  type GiftBoxManagerState,
} from '../items/giftBox';
import {
  clearAllPowerups,
  clearSlowMoPowerups,
  createMatchPowerupState,
  isRuleset,
  type MatchPowerupState,
} from '../items/powerups';
import { isShuttleType, sanitizeShuttleTypeForMode } from '../physics/shuttle';
import { NEUTRAL_PLAYER_PARAMS, resolveCharacterPlayerParams } from '../player/stats';
import { scoringRulesFor } from '../rules/scoring';
import { drawFirstServer, serveContactOut, serveStartX, serveStartZ, serviceCourtSide } from '../rules/serve';
import type {
  AimDirection,
  DifficultyPreset,
  GameMode,
  GamesToWin,
  InputFrame,
  MatchConfig,
  MatchPhase,
  MatchStats,
  PlayerIndex,
  PointsToWin,
  PressedSwingButton,
  ScoringRules,
  Vec3,
} from '../types';
import { createMatchStats, resetMatchStats } from './matchStats';
import {
  createRallyState,
  resetRallyForServe,
  setRallyPlayerParams,
  setRallyPlayerPos,
  setRallyPlayerX,
  setRallySeed,
  setRallyShuttleType,
  type RallyPowerupModifiers,
  type RallyState,
} from './rallySim';

/** Serve in progress during AWAIT_SERVE: the button pressed and how long the racket has been winding up. */
export interface ServeProgress {
  /** True from the press until the automatic racket contact. */
  pending: boolean;
  /** Button that started the serve, or null while nothing is pending. */
  button: PressedSwingButton | null;
  /** Aim captured at the press. */
  aim: AimDirection;
  /** Lateral aim captured at the press. */
  aimSide: AimDirection;
  /** Ticks since the press tick (ticks); the press tick has value 0. */
  windupTicks: number;
  /** Length of this serve's wind-up (ticks), fixed at the press so a game speed change cannot alter it (D-036). */
  windupTotalTicks: number;
}

/**
 * Mutable state of a whole match: the rally plus rules, score and the phase machine (GAME_SPEC §7.4).
 * `MatchSim` keeps exactly one `RallyState` for its lifetime and resets it in place, because the client
 * holds references to `rally`, `rally.shuttle` and the players.
 */
export interface MatchState {
  /** The only rally state: players, swings, shuttle, RNG, tick counter and the latest events. */
  rally: RallyState;
  /** Match configuration (mutated in place by `applyMatchConfig`). */
  cfg: MatchConfig;
  /** Scoring rules derived from `cfg` (points to win, lead, cap, games). */
  rules: ScoringRules;
  /** Current phase of the match flow. */
  phase: MatchPhase;
  /** Phase the match was paused from, or null while not paused. */
  pausedFrom: MatchPhase | null;
  /** Ticks spent in the current phase (ticks); 0 on entering it, kept while paused. */
  phaseTicks: number;
  /** Length of the current phase (ticks), 0 when the phase has no time limit. */
  phaseDurationTicks: number;
  /** Step duration (s): `DT * gameSpeed`. */
  stepDtS: number;
  /** Points of P1 and P2 in the current game (points). */
  score: [number, number];
  /** Games won by P1 and P2 (games). */
  games: [number, number];
  /** Number of the game in progress, starting at 1. */
  gameNumber: number;
  /** Final score of every finished game, in order (points); allocated only when a game ends. */
  gameScores: Array<[number, number]>;
  /** Player who serves the next rally; the other one receives. */
  server: PlayerIndex;
  /** Server's z-side (`+1` or `-1`) for the current/next serve (GAME_SPEC §15.9). */
  serveServerSide: 1 | -1;
  /** True while the server holds the shuttle in hand (the shuttle state stays `idle`, D-028). */
  shuttleHeld: boolean;
  /** Serve being wound up during AWAIT_SERVE. */
  serve: ServeProgress;
  /** True while the shuttle is the serve and the receiver has not touched it yet. */
  serveInPlay: boolean;
  /** Last player who hit the shuttle in this rally; unlike `rally.lastHitter` it survives a landing. */
  lastHitter: PlayerIndex | null;
  /** True when the shuttle touched the net since the most recent hit. */
  netTouched: boolean;
  /** Rallies finished in the current game; always equals `score[0] + score[1]`. */
  ralliesInGame: number;
  /** Winner of the match once MATCH_END is reached, otherwise null. */
  matchWinner: PlayerIndex | null;
  /** Winner of the most recently ended rally (used for celebrate/disappointed animations), cleared at SERVE_SETUP/MENU. */
  lastRallyWinner: PlayerIndex | null;
  /** Per-match statistics displayed on the result screen, per GAME_SPEC §11. */
  stats: MatchStats;
  /** Landing x (m) requested by `forceLanding`, applied on the next RALLY step. */
  pendingForcedLandX: number | null;
  /** Landing z (m) requested by `forceLanding`, applied alongside `pendingForcedLandX`. */
  pendingForcedLandZ: number;
  /** Inputs handed to the rally with swing and jump filters applied; preallocated and reused. */
  maskedInputs: [InputFrame, InputFrame];
  /** Racket contact point of the serve under construction (m), reused. */
  serveContact: Vec3;
  /** Fun-mode gift box manager (isolated RNG, max 1 box on court). */
  giftBox: GiftBoxManagerState;
  /** Fun-mode active item effects for P1 and P2. */
  powerups: MatchPowerupState;
  /** Pre-allocated scratch modifiers passed into `stepRally` in Fun mode. */
  powerupMods: RallyPowerupModifiers;
}

/** A frame without any input; players stand still while it is applied. */
export const NEUTRAL_INPUT: Readonly<InputFrame> = Object.freeze({
  moveX: 0,
  moveZ: 0,
  jump: false,
  swing: null,
  aim: 0,
  aimSide: 0,
  sprint: false,
});

/** Both players idle (MATCH_INTRO and SERVE_SETUP). */
export const NEUTRAL_INPUTS: readonly [Readonly<InputFrame>, Readonly<InputFrame>] = [
  NEUTRAL_INPUT,
  NEUTRAL_INPUT,
];

const MODES: readonly GameMode[] = ['pve', 'local', 'online'];
const DIFFICULTIES: readonly DifficultyPreset[] = ['easy', 'normal', 'hard'];
const POINT_PRESETS: readonly PointsToWin[] = [5, 11, 21];
const GAME_COUNTS: readonly GamesToWin[] = [1, 2];

/** Copy `src` into `dst`, dropping the swing button unless `keepSwing`. Allocation free. */
export function copyInputFrame(dst: InputFrame, src: Readonly<InputFrame>, keepSwing: boolean): void {
  dst.moveX = src.moveX;
  dst.moveZ = src.moveZ;
  dst.jump = src.jump;
  dst.swing = keepSwing ? src.swing : null;
  dst.aim = src.aim;
  dst.aimSide = src.aimSide;
  dst.sprint = src.sprint;
}

/** The opponent of `player`. */
export function otherPlayer(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0;
}

/**
 * Merge `patch` into `cfg` in place. A field that is missing or invalid (unknown mode, preset, a
 * non-finite or non-positive game speed) is skipped with a warning, so the config stays valid.
 */
function mergeConfigInto(cfg: MatchConfig, patch: Readonly<Partial<MatchConfig>>): void {
  if (patch.mode !== undefined) {
    if (MODES.includes(patch.mode)) cfg.mode = patch.mode;
    else console.warn(`matchState: unknown mode ${String(patch.mode)} ignored`);
  }
  if (patch.difficulty !== undefined) {
    if (DIFFICULTIES.includes(patch.difficulty)) cfg.difficulty = patch.difficulty;
    else console.warn(`matchState: unknown difficulty ${String(patch.difficulty)} ignored`);
  }
  if (patch.pointsToWin !== undefined) {
    if (POINT_PRESETS.includes(patch.pointsToWin)) cfg.pointsToWin = patch.pointsToWin;
    else console.warn(`matchState: unknown pointsToWin ${String(patch.pointsToWin)} ignored`);
  }
  if (patch.gamesToWin !== undefined) {
    if (GAME_COUNTS.includes(patch.gamesToWin)) cfg.gamesToWin = patch.gamesToWin;
    else console.warn(`matchState: unknown gamesToWin ${String(patch.gamesToWin)} ignored`);
  }
  if (patch.gameSpeed !== undefined) {
    if (Number.isFinite(patch.gameSpeed) && patch.gameSpeed > 0) cfg.gameSpeed = patch.gameSpeed;
    else console.warn(`matchState: invalid gameSpeed ${String(patch.gameSpeed)} ignored`);
  }
  if (patch.seed !== undefined) {
    if (Number.isFinite(patch.seed)) cfg.seed = patch.seed >>> 0;
    else console.warn(`matchState: invalid seed ${String(patch.seed)} ignored`);
  }
  if (patch.characters !== undefined) {
    if (Array.isArray(patch.characters) && patch.characters.length === 2) {
      const c0 = patch.characters[0];
      const c1 = patch.characters[1];
      if (isCharacterId(c0)) cfg.characters[0] = c0;
      else console.warn(`matchState: unknown character ${String(c0)} ignored`);
      if (isCharacterId(c1)) cfg.characters[1] = c1;
      else console.warn(`matchState: unknown character ${String(c1)} ignored`);
    } else {
      console.warn('matchState: invalid characters array ignored');
    }
  }
  cfg.characters = resolveMatchCharacters(cfg.mode, cfg.characters);
  if (patch.jerseys !== undefined) {
    if (Array.isArray(patch.jerseys) && patch.jerseys.length === 2) {
      for (let i = 0; i < 2; i += 1) {
        const raw = patch.jerseys[i];
        const charId = cfg.characters[i]!;
        const count = CHARACTER_SPECS[charId].jerseys.length;
        if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < count) {
          cfg.jerseys[i] = raw;
        } else {
          console.warn(`matchState: invalid jersey ${String(raw)} ignored`);
        }
      }
    } else {
      console.warn('matchState: invalid jerseys array ignored');
    }
  }
  cfg.jerseys = [
    sanitizeJerseyIndex(cfg.characters[0], cfg.jerseys[0]),
    sanitizeJerseyIndex(cfg.characters[1], cfg.jerseys[1]),
  ];
  if (patch.equipment !== undefined) {
    if (Array.isArray(patch.equipment) && patch.equipment.length === 2) {
      for (let i = 0; i < 2; i += 1) {
        const raw = patch.equipment[i];
        if (raw === null || typeof raw !== 'object') {
          console.warn(`matchState: invalid equipment slot ${i} ignored`);
          continue;
        }
        const curr = cfg.equipment[i]!;
        let nextRacket = curr.racket;
        let nextShoe = curr.shoe;
        let nextHeadband = curr.headband;
        if (raw.racket !== undefined) {
          if (isRacketId(raw.racket)) nextRacket = raw.racket;
          else console.warn(`matchState: unknown racket ${String(raw.racket)} ignored`);
        }
        if (raw.shoe !== undefined) {
          if (raw.shoe === null || isShoeId(raw.shoe)) nextShoe = raw.shoe;
          else console.warn(`matchState: unknown shoe ${String(raw.shoe)} ignored`);
        }
        if (raw.headband !== undefined) {
          if (raw.headband === null || isHeadbandId(raw.headband)) nextHeadband = raw.headband;
          else console.warn(`matchState: unknown headband ${String(raw.headband)} ignored`);
        }
        cfg.equipment[i] = { racket: nextRacket, shoe: nextShoe, headband: nextHeadband };
      }
    } else {
      console.warn('matchState: invalid equipment array ignored');
    }
  }
  if (patch.shuttleType !== undefined) {
    if (isShuttleType(patch.shuttleType)) {
      cfg.shuttleType = patch.shuttleType;
    } else {
      console.warn(`matchState: unknown shuttleType ${String(patch.shuttleType)} ignored`);
    }
  }
  if (patch.ruleset !== undefined) {
    if (isRuleset(patch.ruleset)) {
      cfg.ruleset = patch.ruleset;
    } else {
      console.warn(`matchState: unknown ruleset ${String(patch.ruleset)} ignored`);
    }
  }
}

/** Sync characters, resolved `PlayerParams`, and active shuttle type onto `m.rally`. */
export function syncMatchParams(m: MatchState): void {
  for (let i = 0 as PlayerIndex; i <= 1; i = (i + 1) as PlayerIndex) {
    const charId = m.cfg.characters[i];
    const eq = cloneEquipment(m.cfg.equipment[i]);
    m.rally.players[i].character = charId;
    setRallyPlayerParams(m.rally, i, resolveCharacterPlayerParams(charId, eq), eq);
  }
  setRallyShuttleType(m.rally, m.cfg.shuttleType);
}

/** Reset MENU sandbox to Phase 3 neutral baseline params while keeping character visuals and shuttle type. */
function syncSandboxNeutralParams(m: MatchState): void {
  m.rally.players[0].character = m.cfg.characters[0];
  m.rally.players[1].character = m.cfg.characters[1];
  setRallyPlayerParams(m.rally, 0, NEUTRAL_PLAYER_PARAMS, null);
  setRallyPlayerParams(m.rally, 1, NEUTRAL_PLAYER_PARAMS, null);
  m.rally.players[0].stats = null;
  m.rally.players[1].stats = null;
  m.rally.players[0].equipment = null;
  m.rally.players[1].equipment = null;
  setRallyShuttleType(m.rally, m.cfg.shuttleType);
}

/**
 * Apply a configuration patch in place and refresh the derived `rules`, `stepDtS`, and `PlayerParams`.
 * The length of the phase already running is not changed (D-036).
 */
export function applyMatchConfig(m: MatchState, patch: Readonly<Partial<MatchConfig>>): void {
  mergeConfigInto(m.cfg, patch);
  Object.assign(m.rules, scoringRulesFor(m.cfg));
  m.stepDtS = DT * m.cfg.gameSpeed;
  if (m.phase !== 'MENU' || patch.equipment !== undefined) {
    syncMatchParams(m);
  } else {
    syncSandboxNeutralParams(m);
  }
}

/**
 * Create a match in MENU (free practice sandbox, D-025) with both players at their start spots.
 *
 * @param cfg Configuration over `DEFAULT_MATCH_CONFIG`; invalid fields are ignored with a warning.
 * @param seed 32-bit seed of the rally RNG for the sandbox; defaults to `cfg.seed`.
 */
export function createMatchState(cfg: Readonly<Partial<MatchConfig>> = {}, seed?: number): MatchState {
  const config: MatchConfig = {
    ...DEFAULT_MATCH_CONFIG,
    characters: [...DEFAULT_MATCH_CONFIG.characters],
    jerseys: [...DEFAULT_MATCH_CONFIG.jerseys],
    equipment: [
      cloneEquipment(DEFAULT_MATCH_CONFIG.equipment[0]),
      cloneEquipment(DEFAULT_MATCH_CONFIG.equipment[1]),
    ],
  };
  mergeConfigInto(config, cfg);
  const rules = scoringRulesFor(config);
  const rally = createRallyState(seed ?? config.seed);
  const state: MatchState = {
    rally,
    cfg: config,
    rules,
    phase: 'MENU',
    pausedFrom: null,
    phaseTicks: 0,
    phaseDurationTicks: 0,
    stepDtS: DT * config.gameSpeed,
    score: [0, 0],
    games: [0, 0],
    gameNumber: 1,
    gameScores: [],
    server: 0,
    serveServerSide: 1,
    shuttleHeld: false,
    serve: { pending: false, button: null, aim: 0, aimSide: 0, windupTicks: 0, windupTotalTicks: 0 },
    serveInPlay: false,
    lastHitter: null,
    netTouched: false,
    ralliesInGame: 0,
    matchWinner: null,
    lastRallyWinner: null,
    stats: createMatchStats(),
    pendingForcedLandX: null,
    pendingForcedLandZ: 0,
    maskedInputs: [
      { moveX: 0, moveZ: 0, jump: false, swing: null, aim: 0, aimSide: 0, sprint: false },
      { moveX: 0, moveZ: 0, jump: false, swing: null, aim: 0, aimSide: 0, sprint: false },
    ],
    serveContact: { x: 0, y: 0, z: 0 },
    giftBox: createGiftBoxState(seed ?? config.seed),
    powerups: createMatchPowerupState(),
    powerupMods: {
      shuttleTimeScale: 1,
      slowMoRemainingTicks: 0,
      netShieldMask: 0,
      magnetMult: [1, 1],
      fireballReady: [false, false],
      fireballUsedBy: null,
      netShieldUsedBy: null,
    },
  };
  if (cfg.equipment !== undefined) {
    syncMatchParams(state);
  } else {
    syncSandboxNeutralParams(state);
  }
  return state;
}

/** Clear the serve wind-up bookkeeping. */
export function clearServe(serve: ServeProgress): void {
  serve.pending = false;
  serve.button = null;
  serve.aim = 0;
  serve.aimSide = 0;
  serve.windupTicks = 0;
  serve.windupTotalTicks = 0;
}

/**
 * Put the shuttle in the hand of the server: at the serve contact point, at rest, state `idle` (D-028).
 * Allocation free.
 */
export function holdShuttle(m: MatchState): void {
  const rally = m.rally;
  const holder = rally.players[m.server];
  const shuttle = rally.shuttle;
  serveContactOut(holder.x, holder.y, holder.facing, shuttle.pos, holder.z);
  shuttle.vel.x = 0;
  shuttle.vel.y = 0;
  shuttle.vel.z = 0;
  shuttle.state = 'idle';
}

/** Clear the per-rally rule bookkeeping (who hit last, serve in play, net contact, forced landing). */
function clearRallyFlags(m: MatchState): void {
  clearServe(m.serve);
  m.serveInPlay = false;
  m.lastHitter = null;
  m.netTouched = false;
  m.pendingForcedLandX = null;
  m.pendingForcedLandZ = 0;
}

/**
 * Teleport both players to their diagonal service spots and get the serve ready (D-029, §15.9): the
 * server stands at `(serveStartX, serveStartZ)`, the receiver diagonally opposite at `(RECEIVER_X, -serverZ)`,
 * both at rest on the ground with READY swings.
 */
export function placeForServe(m: MatchState): void {
  const rally = m.rally;
  const server = m.server;
  const receiver = otherPlayer(server);
  const serverPoints = m.score[server];
  m.serveServerSide = serviceCourtSide(server, serverPoints);
  setRallyPlayerPos(rally, server, serveStartX(server, 'server'), serveStartZ(server, serverPoints, 'server'));
  setRallyPlayerPos(rally, receiver, serveStartX(receiver, 'receiver'), serveStartZ(server, serverPoints, 'receiver'));
  resetRallyForServe(rally);
  rally.hitsEnabled = false;
  rally.canJump[server] = false;
  rally.canJump[receiver] = true;
  m.shuttleHeld = true;
  m.lastRallyWinner = null;
  clearGiftBoxSilently(m.giftBox);
  clearSlowMoPowerups(m.powerups);
  clearRallyFlags(m);
  holdShuttle(m);
}

/** Zero the score, games, game counter and the winner (a new match or a return to MENU). */
function resetScoreboard(m: MatchState): void {
  m.score[0] = 0;
  m.score[1] = 0;
  m.games[0] = 0;
  m.games[1] = 0;
  m.gameNumber = 1;
  m.gameScores.length = 0;
  m.ralliesInGame = 0;
  m.matchWinner = null;
  m.lastRallyWinner = null;
  resetMatchStats(m.stats);
}

/**
 * Entry action of MENU (D-025): the free practice sandbox of Phase 3. Players stand at the start spots
 * `-PLAYER_INITIAL_X` and `PLAYER_INITIAL_X` and may jump, swings are READY, the shuttle rests idle, rackets can hit
 * and no rule or score applies.
 */
export function resetSandbox(m: MatchState): void {
  const rally = m.rally;
  setRallyPlayerX(rally, 0, -PLAYER_INITIAL_X);
  setRallyPlayerX(rally, 1, PLAYER_INITIAL_X);
  resetRallyForServe(rally);
  syncSandboxNeutralParams(m);
  rally.hitsEnabled = true;
  rally.canJump[0] = true;
  rally.canJump[1] = true;
  m.shuttleHeld = false;
  m.server = 0;
  m.pausedFrom = null;
  clearGiftBoxSilently(m.giftBox);
  clearAllPowerups(m.powerups);
  clearRallyFlags(m);
  resetScoreboard(m);
}

/**
 * Entry action of MATCH_INTRO: a fresh match with the current `cfg`. Scores and games go to zero, the
 * rally RNG is reseeded with `cfg.seed`, the first server is drawn from that seed (D-037), competitive
 * shuttle rules are enforced (`'plastic'` normalized to `'feather'`), `PlayerParams` are resolved once
 * for the match (GAME_SPEC §15.15), and the players are placed for the first serve.
 */
export function resetForNewMatch(m: MatchState): void {
  if (m.cfg.shuttleType !== 'feather') {
    m.cfg.shuttleType = sanitizeShuttleTypeForMode(m.cfg.shuttleType, m.cfg.ruleset);
  }
  syncMatchParams(m);
  resetScoreboard(m);
  resetGiftBoxForMatch(m.giftBox, m.cfg.seed);
  clearAllPowerups(m.powerups);
  setRallySeed(m.rally, m.cfg.seed);
  m.server = drawFirstServer(m.cfg.seed);
  placeForServe(m);
}
