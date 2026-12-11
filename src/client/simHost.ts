import { createBotController } from '@shared/ai/bot';
import type { BotDebugPlan, BotObservation } from '@shared/ai/types';
import { DEBUG_AUTO_RETURN, MAX_STORED_EVENTS } from '@shared/config';
import { toGiftBoxSnapshots } from '@shared/items/giftBox';
import { toActiveEffectSnapshots } from '@shared/items/powerups';
import { createMatchSim, type MatchSim } from '@shared/match/matchSim';
import type { RallyState } from '@shared/match/rallySim';
import {
  DEFAULT_PHYSICS_CONFIG,
  copyShuttleState,
  createShuttleState,
  shuttleVtForType,
  toShuttleSnapshot,
  type PhysicsConfig,
  type ShuttleState,
} from '@shared/physics/shuttle';
import {
  copyPlayerState,
  createPlayerState,
  toPlayerSnapshot,
  type PlayerState,
} from '@shared/player/playerSim';
import {
  IDLE_INPUT_FRAME,
  normalizeInputFrame,
  type CharacterId,
  type DifficultyPreset,
  type Equipment,
  type GiftBoxSnapshot,
  type InputFrame,
  type ItemId,
  type MatchConfig,
  type MatchPhase,
  type PlayerIndex,
  type PlayerParams,
  type PlayerSnapshot,
  type ReadonlyVec3,
  type Ruleset,
  type ShuttleSnapshot,
  type ShuttleType,
  type SimEvent,
  type TestSnapshot,
} from '@shared/types';

/** A scripted input held for a number of ticks; it wins over the keyboard (test hook `setInput`). */
interface InputOverride {
  remainingTicks: number;
  readonly frame: InputFrame;
}

/**
 * Whether entering `phase` can teleport the players and the shuttle (new match, back to the menu, next serve).
 * Render code must not interpolate across such a jump and should drop the trail of the old flight.
 */
export function isTeleportPhase(phase: MatchPhase): boolean {
  return phase === 'MENU' || phase === 'MATCH_INTRO' || phase === 'SERVE_SETUP';
}

/**
 * Client-side owner of the match simulation: one `MatchSim`, the previous-tick copies used for render
 * interpolation, the scripted-input overrides, the event history and the seed policy.
 * Holds no game rules; every rule lives in `@shared/match`.
 */
export interface SimHost {
  /** The match simulation; read `match.state` for phase, score and serve. */
  readonly match: MatchSim;
  /** Live rally state (the same object for the whole life of the host). Render may read it, never write it. */
  readonly rally: RallyState;
  /** Player states before the latest tick (interpolation source). */
  readonly prevPlayers: readonly [PlayerState, PlayerState];
  /** Shuttle state before the latest tick (interpolation source). */
  readonly prevShuttle: ShuttleState;
  /**
   * Advance one tick of `match.state.stepDtS` and record its events in the history.
   * @param keyboardFrames Keyboard input of P1 and P2, used unless a scripted override is active.
   * @returns Events of this tick; the array is reused by the next call.
   */
  step(keyboardFrames: readonly [InputFrame, InputFrame]): readonly SimEvent[];
  /** Set the game speed multiplier (dimensionless). */
  setGameSpeed(speed: number): void;
  /**
   * Start a match with `cfg`. A `cfg.seed` wins for this match; otherwise the test seed (after `setSeed`) or a fresh
   * random seed is used (D-037). Clears the event history and restores default physics.
   * @returns `true` when the match intro began.
   */
  startMatch(cfg?: Readonly<Partial<MatchConfig>>): boolean;
  /** Pause the match (silent `false` when it cannot pause here). */
  pause(): boolean;
  /** Resume a paused match. */
  resume(): boolean;
  /** Pause a running match or resume a paused one. */
  togglePause(): boolean;
  /**
   * Pause menu "Chơi lại": restart the match. The seed is the test seed if one was set, else the seed explicitly
   * given to the latest `startMatch`, else a new random one.
   */
  restart(): boolean;
  /** Pause menu or result screen "Về menu". */
  quitToMenu(): boolean;
  /** Result screen "Chơi lại": new match; the seed follows the same rule as `restart`. */
  rematch(): boolean;
  /** Test hook: make the shuttle land at `(x, z)` (m) on the next RALLY step. */
  forceLanding(x: number, z?: number): boolean;
  /**
   * MENU sandbox: launch the shuttle with default physics plus `cfg` and clear the event history.
   * @param p Start position (m).
   * @param v Start velocity (m/s).
   * @param cfg Physics flags to override for this flight.
   * @returns `false` (nothing changed) outside MENU.
   */
  spawnShuttle(p: ReadonlyVec3, v: ReadonlyVec3, cfg?: Readonly<Partial<PhysicsConfig>>): boolean;
  /** MENU sandbox: toss the practice shuttle from the hand of `player`; `false` outside MENU. */
  toss(player: PlayerIndex): boolean;
  /** Hold `input` for `ticks` ticks (count) for `player`, replacing the keyboard. */
  setInput(player: PlayerIndex, input: Partial<InputFrame>, ticks?: number): void;
  /** MENU sandbox: teleport `player` to `x` (m) at `z = 0` at rest on the ground. */
  setPlayerX(player: PlayerIndex, x: number): boolean;
  /** MENU sandbox: teleport `player` to `(x, z)` (m) at rest on the ground. */
  setPlayerPos(player: PlayerIndex, x: number, z: number): boolean;
  /** MENU sandbox (debug lab): flip the velocity of the flying shuttle; `false` (nothing changed) otherwise or outside MENU. */
  reverseShuttle(): boolean;
  /** MENU sandbox (debug lab): switch the temporary bounce off the player boxes; `false` (nothing changed) outside MENU. */
  setAutoReturn(enabled: boolean): boolean;
  /** MENU sandbox: reseed the timing-noise RNG; the seed is also used by the next matches (test use). */
  setSeed(seed: number): boolean;
  /** MENU sandbox: set the AI difficulty preset for the next match. */
  setDifficulty(difficulty: DifficultyPreset): boolean;
  /** MENU sandbox: override `player` character (`'minh' | 'lan'`). */
  setCharacter(player: PlayerIndex, character: CharacterId): boolean;
  /** MENU sandbox: override `player` equipment loadout (Phase 10, GAME_SPEC §15.21). */
  setEquipment(player: PlayerIndex, eq: Readonly<Partial<Equipment>>): boolean;
  /** MENU sandbox: set active shuttlecock type (`'feather' | 'plastic'`) for Practice/MENU. */
  setShuttleType(shuttleType: ShuttleType): boolean;
  /** MENU sandbox: set match ruleset (`'competitive' | 'fun'`, Phase 11). */
  setRuleset(ruleset: Ruleset): boolean;
  /** Fun-mode RALLY only: drop a gift box at `(x, z)` (GAME_SPEC §15.21). */
  spawnGiftBox(x: number, z: number, item: ItemId): boolean;
  /** Current AI bot decision plan in PvE mode outside MENU, or `null` otherwise. */
  getAiDebugPlan(): Readonly<BotDebugPlan> | null;
  /** Stored events (the latest `MAX_STORED_EVENTS`) with `tick >= sinceTick`. */
  getEvents(sinceTick?: number): SimEvent[];
  /** Read-only snapshot for the test hooks. */
  snapshot(): TestSnapshot;
}

function createInputOverride(): InputOverride {
  return {
    remainingTicks: 0,
    frame: { ...IDLE_INPUT_FRAME },
  };
}

/** Input of one player for this tick: the scripted override while it lasts, else the keyboard. */
function resolvePlayerInput(
  index: PlayerIndex,
  keyboardFrames: readonly [InputFrame, InputFrame],
  overrides: readonly [InputOverride, InputOverride],
): Readonly<InputFrame> {
  const override = overrides[index];
  if (override.remainingTicks > 0) {
    override.remainingTicks -= 1;
    return override.frame;
  }
  return keyboardFrames[index];
}

/** Random 32-bit seed for a normal (non-test) match; the client may use `Math.random`, `src/shared` may not. */
function randomSeed(): number {
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

/** Mutable observation object updated in place before `bot.update` to avoid per-tick allocations. */
interface MutableBotObservation {
  tick: number;
  stepDtS: number;
  phase: MatchPhase;
  server: PlayerIndex;
  readonly self: PlayerSnapshot;
  readonly opponent: PlayerSnapshot;
  readonly shuttle: ShuttleSnapshot;
  selfParams?: Readonly<PlayerParams>;
  items?: readonly GiftBoxSnapshot[] | undefined;
  readonly score: {
    readonly points: [number, number];
    readonly games: [number, number];
  };
  readonly events: readonly SimEvent[];
}

function syncPlayerSnapshot(dst: PlayerSnapshot, src: Readonly<PlayerState>): void {
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  dst.vx = src.vx;
  dst.vy = src.vy;
  dst.vz = src.vz;
  dst.facing = src.facing;
  dst.grounded = src.grounded;
  dst.swingState = src.swingState;
  dst.stamina = src.stamina;
  dst.character = src.character;
  dst.stats = src.stats ?? undefined;
  dst.equipment = src.equipment ?? undefined;
}

function syncShuttleSnapshot(dst: ShuttleSnapshot, src: Readonly<ShuttleState>): void {
  dst.x = src.pos.x;
  dst.y = src.pos.y;
  dst.z = src.pos.z;
  dst.vx = src.vel.x;
  dst.vy = src.vel.y;
  dst.vz = src.vel.z;
  dst.state = src.state;
  dst.type = src.type;
}

/**
 * Create the simulation host: a match in the MENU sandbox with both players at their start positions.
 * @param cfg Configuration over the match defaults.
 */
export function createSimHost(cfg?: Readonly<Partial<MatchConfig>>): SimHost {
  const match = createMatchSim(cfg);
  const rally = match.state.rally;
  // The bot XORs its own per-player mask into the seed, so it gets the raw match seed (never XOR it here too).
  const bot = createBotController(1, match.state.cfg.difficulty, match.state.cfg.seed);
  const prevPlayers: [PlayerState, PlayerState] = [createPlayerState(0), createPlayerState(1)];
  const prevShuttle = createShuttleState();
  const history: SimEvent[] = [];
  const lastEvents: SimEvent[] = [];
  const botSelfSnap: PlayerSnapshot = toPlayerSnapshot(rally.players[1]);
  const botOppSnap: PlayerSnapshot = toPlayerSnapshot(rally.players[0]);
  const botShuttleSnap: ShuttleSnapshot = toShuttleSnapshot(rally.shuttle);
  const botScores: [number, number] = [match.state.score[0], match.state.score[1]];
  const botGames: [number, number] = [match.state.games[0], match.state.games[1]];
  const botObs: MutableBotObservation = {
    tick: rally.tick,
    stepDtS: match.state.stepDtS,
    phase: match.state.phase,
    server: match.state.server,
    self: botSelfSnap,
    opponent: botOppSnap,
    shuttle: botShuttleSnap,
    score: {
      points: botScores,
      games: botGames,
    },
    events: lastEvents,
  };
  const overrides: [InputOverride, InputOverride] = [createInputOverride(), createInputOverride()];
  const resolved: [Readonly<InputFrame>, Readonly<InputFrame>] = [
    overrides[0].frame,
    overrides[1].frame,
  ];
  // Seed given through the `setSeed` hook; once set, every match uses it so tests stay deterministic.
  let testSeed: number | null = null;
  // Seed explicitly passed to the latest `startMatch`; restart and rematch replay it. Null for a match started
  // without one (the main menu), which draws a new random seed every time.
  let startedSeed: number | null = null;

  /** Seed of a match started without an explicit seed. */
  const freshSeed = (): number => testSeed ?? randomSeed();
  /** Seed of a restart or rematch. */
  const repeatSeed = (): number => testSeed ?? startedSeed ?? randomSeed();

  /** Copy current match/rally telemetry into the pre-allocated `botObs` without allocating. */
  const syncBotObservation = (): void => {
    const s = match.state;
    botObs.tick = rally.tick;
    botObs.stepDtS = s.stepDtS;
    botObs.phase = s.phase;
    botObs.server = s.server;
    syncPlayerSnapshot(botSelfSnap, rally.players[1]);
    syncPlayerSnapshot(botOppSnap, rally.players[0]);
    botSelfSnap.effects =
      s.cfg.ruleset === 'fun' ? toActiveEffectSnapshots(s.powerups.players[1]) : undefined;
    botOppSnap.effects =
      s.cfg.ruleset === 'fun' ? toActiveEffectSnapshots(s.powerups.players[0]) : undefined;
    syncShuttleSnapshot(botShuttleSnap, rally.shuttle);
    botObs.selfParams = rally.playerParams[1];
    botObs.items = s.cfg.ruleset === 'fun' ? toGiftBoxSnapshots(s.giftBox) : undefined;
    botScores[0] = s.score[0];
    botScores[1] = s.score[1];
    botGames[0] = s.games[0];
    botGames[1] = s.games[1];
  };

  /** Make the previous-tick copies equal to the present state, so the next frame does not blend across a jump. */
  const syncPrev = (): void => {
    copyPlayerState(prevPlayers[0], rally.players[0]);
    copyPlayerState(prevPlayers[1], rally.players[1]);
    copyShuttleState(prevShuttle, rally.shuttle);
  };

  const resetPhysics = (physics?: Readonly<Partial<PhysicsConfig>>): void => {
    Object.assign(rally.physicsCfg, DEFAULT_PHYSICS_CONFIG);
    rally.physicsCfg.vt = shuttleVtForType(match.state.cfg.shuttleType);
    if (physics !== undefined) {
      Object.assign(rally.physicsCfg, physics);
    }
  };

  /** A new match plays with default physics and no debug bounce, whatever the lab GUI left behind. */
  const prepareMatch = (): void => {
    history.length = 0;
    lastEvents.length = 0;
    resetPhysics();
    rally.autoReturnEnabled = DEBUG_AUTO_RETURN;
    bot.reset(match.state.cfg.seed, match.state.cfg.difficulty);
  };

  const control = (ok: boolean): boolean => {
    syncPrev();
    return ok;
  };

  const startNewMatch = (run: () => boolean): boolean => {
    const ok = run();
    if (ok) {
      prepareMatch();
    }
    return control(ok);
  };

  const inSandbox = (): boolean => match.state.phase === 'MENU';

  const host: SimHost = {
    match,
    rally,
    prevPlayers,
    prevShuttle,

    step(keyboardFrames) {
      const phaseBefore = match.state.phase;
      copyPlayerState(prevPlayers[0], rally.players[0]);
      copyPlayerState(prevPlayers[1], rally.players[1]);
      copyShuttleState(prevShuttle, rally.shuttle);
      resolved[0] = resolvePlayerInput(0, keyboardFrames, overrides);
      // The MENU sandbox is free practice (D-025): even after a PvE match P2 is on the keyboard there.
      if (
        match.state.cfg.mode === 'pve' &&
        match.state.phase !== 'MENU' &&
        overrides[1].remainingTicks === 0
      ) {
        syncBotObservation();
        resolved[1] = bot.update(botObs as BotObservation);
      } else {
        resolved[1] = resolvePlayerInput(1, keyboardFrames, overrides);
      }
      const events = match.step(resolved);
      lastEvents.length = 0;
      for (const ev of events) {
        lastEvents.push(ev);
        history.push(ev);
        if (history.length > MAX_STORED_EVENTS) {
          history.shift();
        }
      }
      const phaseAfter = match.state.phase;
      if (phaseAfter !== phaseBefore && isTeleportPhase(phaseAfter)) {
        syncPrev();
      }
      return events;
    },

    setGameSpeed(speed) {
      match.setGameSpeed(speed);
    },

    startMatch(next) {
      const explicitSeed = next?.seed ?? null;
      const ok = startNewMatch(() =>
        match.startMatch({ ...next, seed: explicitSeed ?? freshSeed() }),
      );
      if (ok) {
        startedSeed = explicitSeed;
      }
      return ok;
    },

    pause: () => control(match.pause()),
    resume: () => control(match.resume()),
    togglePause: () => control(match.togglePause()),
    restart: () => startNewMatch(() => match.restart({ seed: repeatSeed() })),
    quitToMenu() {
      const ok = match.quitToMenu();
      if (ok) {
        lastEvents.length = 0;
        bot.reset(match.state.cfg.seed, match.state.cfg.difficulty);
      }
      return control(ok);
    },
    rematch: () => startNewMatch(() => match.rematch({ seed: repeatSeed() })),
    forceLanding: (x, z = 0) => match.forceLanding(x, z),

    spawnShuttle(p, v, physics) {
      if (!inSandbox()) {
        return match.spawnShuttle(p, v);
      }
      history.length = 0;
      resetPhysics(physics);
      return control(match.spawnShuttle(p, v));
    },

    toss(player) {
      if (!inSandbox()) {
        return match.toss(player);
      }
      history.length = 0;
      resetPhysics();
      return control(match.toss(player));
    },

    setInput(player, input, ticks = 1) {
      const target = overrides[player];
      target.remainingTicks = Number.isFinite(ticks) && ticks > 0 ? Math.floor(ticks) : 0;
      const normalized = normalizeInputFrame(input);
      target.frame.moveX = normalized.moveX;
      target.frame.moveZ = normalized.moveZ;
      target.frame.jump = normalized.jump;
      target.frame.swing = normalized.swing;
      target.frame.aim = normalized.aim;
      target.frame.aimSide = normalized.aimSide;
      target.frame.sprint = normalized.sprint;
    },

    reverseShuttle() {
      const shuttle = rally.shuttle;
      if (!inSandbox()) {
        console.warn(`simHost: reverseShuttle ignored in phase ${match.state.phase}, it only works in MENU`);
        return false;
      }
      if (shuttle.state !== 'flying') {
        return false;
      }
      // `+ 0` turns -0 into 0 so a resting component stays a clean zero.
      shuttle.vel.x = -shuttle.vel.x + 0;
      shuttle.vel.y = -shuttle.vel.y + 0;
      shuttle.vel.z = -shuttle.vel.z + 0;
      prevShuttle.vel.x = -prevShuttle.vel.x + 0;
      prevShuttle.vel.y = -prevShuttle.vel.y + 0;
      prevShuttle.vel.z = -prevShuttle.vel.z + 0;
      return true;
    },

    setAutoReturn(enabled) {
      if (!inSandbox()) {
        console.warn(`simHost: setAutoReturn ignored in phase ${match.state.phase}, it only works in MENU`);
        return false;
      }
      rally.autoReturnEnabled = enabled;
      return true;
    },

    setPlayerX: (player, x) => control(match.setPlayerX(player, x)),
    setPlayerPos: (player, x, z) => control(match.setPlayerPos(player, x, z)),

    setSeed(nextSeedValue) {
      const ok = match.setSeed(nextSeedValue);
      if (ok) {
        testSeed = nextSeedValue >>> 0;
      }
      return ok;
    },

    setDifficulty(difficulty) {
      const ok = match.setDifficulty(difficulty);
      if (ok) {
        bot.reset(undefined, match.state.cfg.difficulty);
      }
      return ok;
    },

    setCharacter: (player, character) => control(match.setCharacter(player, character)),

    setEquipment: (player, eq) => control(match.setEquipment(player, eq)),

    setShuttleType: (shuttleType) => control(match.setShuttleType(shuttleType)),
    setRuleset: (ruleset) => control(match.setRuleset(ruleset)),
    spawnGiftBox: (x, z, item) => control(match.spawnGiftBox(x, z, item)),

    getAiDebugPlan() {
      if (match.state.cfg.mode === 'pve' && match.state.phase !== 'MENU') {
        return bot.getDebugPlan();
      }
      return null;
    },

    getEvents(sinceTick = 0) {
      return history.filter((ev) => ev.tick >= sinceTick);
    },

    snapshot() {
      const s = match.state;
      const p0Snap = toPlayerSnapshot(rally.players[0]);
      const p1Snap = toPlayerSnapshot(rally.players[1]);
      if (s.cfg.ruleset === 'fun') {
        p0Snap.effects = toActiveEffectSnapshots(s.powerups.players[0]);
        p1Snap.effects = toActiveEffectSnapshots(s.powerups.players[1]);
      }
      return {
        phase: s.phase,
        mode: s.cfg.mode,
        difficulty: s.cfg.difficulty,
        tick: rally.tick,
        players: [p0Snap, p1Snap],
        shuttle: toShuttleSnapshot(rally.shuttle),
        score: { points: [s.score[0], s.score[1]], games: [s.games[0], s.games[1]] },
        server: s.server,
        pausedFrom: s.pausedFrom,
        matchWinner: s.matchWinner,
        gameNumber: s.gameNumber,
        ruleset: s.cfg.ruleset,
        items: s.cfg.ruleset === 'fun' ? toGiftBoxSnapshots(s.giftBox) : [],
        lastEvents: [...history],
      };
    },
  };

  return host;
}
