import { stepGiftBox } from '../items/giftBox';
import {
  activeMagnetMult,
  activeNetShieldMask,
  activeShuttleTimeScale,
  activeSlowMoRemainingTicks,
  consumeFireball,
  consumeNetShield,
  hasFireball,
  tickPowerups,
} from '../items/powerups';
import { judgeHit, judgeLanding } from '../rules/rallyJudge';
import type {
  CharacterId,
  DifficultyPreset,
  Equipment,
  InputFrame,
  ItemId,
  MatchConfig,
  PlayerIndex,
  ReadonlyVec3,
  Ruleset,
  ShuttleType,
  SimEvent,
} from '../types';
import {
  forfeitMatch,
  forceLanding,
  pauseForDisconnect,
  pauseMatch,
  quitToMenu,
  rematch,
  restartMatch,
  sandboxSetCharacter,
  sandboxSetEquipment,
  sandboxSetPlayerPos,
  sandboxSetPlayerX,
  sandboxSetSeed,
  sandboxSetShuttleType,
  sandboxSpawnShuttle,
  sandboxToss,
  setDifficulty,
  setGameSpeed,
  setRuleset,
  spawnGiftBox,
  startMatch,
  togglePause,
} from './matchControl';
import { advanceTimedPhase, endRally, resumeMatch } from './matchFlow';
import {
  NEUTRAL_INPUTS,
  copyInputFrame,
  createMatchState,
  holdShuttle,
  otherPlayer,
  type MatchState,
} from './matchState';
import { recordMatchHit } from './matchStats';
import { stepRally } from './rallySim';
import { stepAwaitServe } from './servePhase';

export { changePhase, endRally } from './matchFlow';
export type { MatchState } from './matchState';

type HitEvent = Extract<SimEvent, { type: 'hit' }>;
type LandEvent = Extract<SimEvent, { type: 'land' }>;

/** Input of both players for one tick. */
export type InputPair = readonly [Readonly<InputFrame>, Readonly<InputFrame>];

/**
 * The match: rules, score and phase flow around the rally (GAME_SPEC §7, AGENTS §5.2).
 * Rendering and UI only read `state`; every change goes through `step` and the control methods.
 */
export interface MatchSim {
  /** Live state. Read only for render and HUD code; the same objects stay valid for the whole match. */
  readonly state: Readonly<MatchState>;
  /**
   * Advance one tick (`state.stepDtS` seconds). Never throws. While PAUSED nothing moves and no event
   * is produced.
   * @returns The events of this tick in an array that is reused by the next call; copy what must be kept.
   */
  step(inputs: InputPair): readonly SimEvent[];
  /** MENU or MATCH_END -> MATCH_INTRO; from PAUSED restarts; from another pausable phase pauses and restarts. */
  startMatch(cfg?: Readonly<Partial<MatchConfig>>): boolean;
  /** Pause from MATCH_INTRO..GAME_END (not `online`); silent `false` otherwise. */
  pause(): boolean;
  /** Server-only pause on player disconnect in an active online match. */
  pauseForDisconnect(): boolean;
  /** Server-only forfeit ending an active online match in favor of `otherPlayer(loser)`. */
  forfeit(loser: PlayerIndex): readonly SimEvent[];
  /** PAUSED -> the phase it was paused from; silent `false` when not paused. */
  resume(): boolean;
  /** Pause a running match or resume a paused one. */
  togglePause(): boolean;
  /** PAUSED -> MATCH_INTRO (pause menu "Chơi lại"). */
  restart(cfg?: Readonly<Partial<MatchConfig>>): boolean;
  /** PAUSED or MATCH_END -> MENU. */
  quitToMenu(): boolean;
  /** MATCH_END -> MATCH_INTRO (result screen "Chơi lại"). */
  rematch(cfg?: Readonly<Partial<MatchConfig>>): boolean;
  /** Make the shuttle land at `(x, z)` (m) on the next step; RALLY only (D-031). */
  forceLanding(x: number, z?: number): boolean;
  /** Set the game speed multiplier (dimensionless). */
  setGameSpeed(speed: number): boolean;
  /** Sandbox, MENU only (D-025): launch the shuttle at `p` (m) with velocity `v` (m/s). */
  spawnShuttle(p: ReadonlyVec3, v: ReadonlyVec3): boolean;
  /** Sandbox, MENU only: practice toss from the hand of `player`. */
  toss(player: PlayerIndex): boolean;
  /** Sandbox, MENU only: teleport `player` to `(x, z)` (m). */
  setPlayerPos(player: PlayerIndex, x: number, z: number): boolean;
  /** Sandbox, MENU only: teleport `player` to `x` (m) at `z = 0`. */
  setPlayerX(player: PlayerIndex, x: number): boolean;
  /** Sandbox, MENU only: reseed the RNG and the seed of the next match. */
  setSeed(seed: number): boolean;
  /** Sandbox, MENU only: set the AI difficulty preset for the next match. */
  setDifficulty(difficulty: DifficultyPreset): boolean;
  /** Sandbox, MENU only: override `player` character (`'minh' | 'lan'`). */
  setCharacter(player: PlayerIndex, character: CharacterId): boolean;
  /** Sandbox, MENU only: override `player` equipment loadout (GAME_SPEC §15.21). */
  setEquipment(player: PlayerIndex, eq: Readonly<Partial<Equipment>>): boolean;
  /** Sandbox, MENU only: switch shuttlecock type (`'feather' | 'plastic'`) for Practice mode (D-063). */
  setShuttleType(type: ShuttleType): boolean;
  /** Sandbox, MENU only: set the match ruleset (`'competitive' | 'fun'`, Phase 11). */
  setRuleset(ruleset: Ruleset): boolean;
  /** Fun-mode RALLY only: drop a gift box at `(x, z)` (GAME_SPEC §15.21). */
  spawnGiftBox(x: number, z: number, item: ItemId): boolean;
}

/**
 * Judge the events of one RALLY tick (GAME_SPEC §7.2) and end the rally on the first decisive one:
 * - `netHit` marks the net as touched since the latest hit;
 * - `hit` is checked by `judgeHit` (DOUBLE_HIT, REACH_OVER) and otherwise becomes the new last hit;
 * - `land` is judged by `judgeLanding`.
 * Events after the rally ended are ignored (D-032). Events produced here (`rallyEnd`, `score`) are
 * appended to `m.rally.events`, so `events` may be that same array.
 *
 * @internal Called by `stepMatch`; exported so tests can inject synthetic events.
 */
export function applyRallyEvents(m: MatchState, events: readonly SimEvent[]): void {
  const count = events.length;
  for (let i = 0; i < count; i += 1) {
    if (m.phase !== 'RALLY') {
      return;
    }
    const ev = events[i];
    if (ev === undefined) {
      continue;
    }
    switch (ev.type) {
      case 'netHit':
        m.netTouched = true;
        break;
      case 'hit':
        judgeContact(m, ev);
        break;
      case 'land':
        judgeFloor(m, ev);
        break;
      default:
        break;
    }
  }
}

/** A racket contact: a fault ends the rally on this tick, a legal one becomes the last hit. */
function judgeContact(m: MatchState, ev: HitEvent): void {
  const facing = m.rally.players[ev.hitter].facing;
  const fault = judgeHit(ev.hitter, m.lastHitter, ev.contact.x, facing);
  if (fault !== null) {
    endRally(m, otherPlayer(ev.hitter), fault, ev.tick);
    return;
  }
  m.lastHitter = ev.hitter;
  m.netTouched = false;
  if (ev.hitter !== m.server) {
    m.serveInPlay = false;
  }
  recordMatchHit(m.stats, ev);
}

/** The shuttle reached the floor: decide the rally. */
function judgeFloor(m: MatchState, ev: LandEvent): void {
  const verdict = judgeLanding({
    x: ev.x,
    z: ev.z,
    lastHitter: m.lastHitter,
    server: m.server,
    serveInPlay: m.serveInPlay,
    netTouched: m.netTouched,
    ...(m.serveInPlay ? { serverSide: m.serveServerSide } : {}),
  });
  endRally(m, verdict.winner, verdict.reason, ev.tick);
}

/** Pending `forceLanding`: put the shuttle on the floor at `(x, z)` and return x, else `null`. */
function takeForcedLanding(m: MatchState): number | null {
  const x = m.pendingForcedLandX;
  if (x === null) {
    return null;
  }
  const z = m.pendingForcedLandZ;
  m.pendingForcedLandX = null;
  m.pendingForcedLandZ = 0;
  const shuttle = m.rally.shuttle;
  shuttle.pos.x = x;
  shuttle.pos.y = 0;
  shuttle.pos.z = z;
  shuttle.vel.x = 0;
  shuttle.vel.y = 0;
  shuttle.vel.z = 0;
  shuttle.state = 'grounded';
  m.rally.lastHitter = null;
  return x;
}

/** Copy both inputs into the reusable masked pair without the swing buttons (the rally is over). */
function stripSwings(m: MatchState, inputs: InputPair): readonly [InputFrame, InputFrame] {
  copyInputFrame(m.maskedInputs[0], inputs[0], false);
  copyInputFrame(m.maskedInputs[1], inputs[1], false);
  return m.maskedInputs;
}

/**
 * Advance the match by one tick (GAME_SPEC §7.4, plan section 1.4). Per phase:
 * - MENU: free practice, `stepRally` with the real inputs and no rules;
 * - MATCH_INTRO, SERVE_SETUP: players stand still, the shuttle stays in the hand of the server;
 * - AWAIT_SERVE: `stepAwaitServe` (serve wind-up and automatic contact);
 * - RALLY: forced landing if requested, `stepRally`, then the rules judge the events;
 * - POINT_END, GAME_END, MATCH_END: players may move but not swing, rackets cannot hit;
 * - PAUSED: nothing moves, no event.
 * Afterwards a timed phase that has run out moves on. Never throws: a failure logs a warning and the
 * tick returns no events. Allocates only the event objects.
 *
 * @returns The events of this tick in the reused array `state.rally.events`.
 */
export function stepMatch(m: MatchState, inputs: InputPair): readonly SimEvent[] {
  const out = m.rally.events;
  try {
    if (m.phase === 'PAUSED') {
      out.length = 0;
      return out;
    }
    m.phaseTicks += 1;
    switch (m.phase) {
      case 'MENU':
        stepRally(m.rally, inputs, m.stepDtS);
        break;
      case 'MATCH_INTRO':
      case 'SERVE_SETUP':
        stepRally(m.rally, NEUTRAL_INPUTS, m.stepDtS);
        holdShuttle(m);
        break;
      case 'AWAIT_SERVE':
        stepAwaitServe(m, inputs);
        break;
      case 'RALLY': {
        const forcedX = takeForcedLanding(m);
        const forcedZ = m.rally.shuttle.pos.z;
        if (m.cfg.ruleset === 'fun') {
          const mods = m.powerupMods;
          mods.shuttleTimeScale = activeShuttleTimeScale(m.powerups);
          mods.slowMoRemainingTicks = activeSlowMoRemainingTicks(m.powerups);
          mods.netShieldMask = activeNetShieldMask(m.powerups, m.rally.lastHitter);
          mods.magnetMult[0] = activeMagnetMult(m.powerups, 0);
          mods.magnetMult[1] = activeMagnetMult(m.powerups, 1);
          mods.fireballReady[0] = hasFireball(m.powerups, 0);
          mods.fireballReady[1] = hasFireball(m.powerups, 1);
          stepRally(m.rally, inputs, m.stepDtS, mods);
          if (mods.fireballUsedBy !== null) {
            consumeFireball(m.powerups, mods.fireballUsedBy);
          }
          if (mods.netShieldUsedBy !== null) {
            consumeNetShield(m.powerups, mods.netShieldUsedBy);
          }
          tickPowerups(m.powerups);
          if (forcedX !== null) {
            out.push({ type: 'land', tick: m.rally.tick, x: forcedX, z: forcedZ, subTickFraction: 0 });
          }
          applyRallyEvents(m, out);
          if (m.phase === 'RALLY') {
            stepGiftBox(m.giftBox, m.powerups, m.rally.players, m.rally.tick, m.stepDtS, out);
          }
        } else {
          stepRally(m.rally, inputs, m.stepDtS);
          if (forcedX !== null) {
            out.push({ type: 'land', tick: m.rally.tick, x: forcedX, z: forcedZ, subTickFraction: 0 });
          }
          applyRallyEvents(m, out);
        }
        break;
      }
      default:
        stepRally(m.rally, stripSwings(m, inputs), m.stepDtS);
        break;
    }
    advanceTimedPhase(m);
  } catch (error) {
    console.warn('stepMatch: step failed', error);
    out.length = 0;
  }
  return out;
}

/**
 * Create a match in the MENU sandbox.
 *
 * @param cfg Configuration over `DEFAULT_MATCH_CONFIG`; `startMatch` may change it later.
 * @param seed 32-bit seed of the rally RNG until a match starts; defaults to `cfg.seed`.
 */
export function createMatchSim(cfg?: Readonly<Partial<MatchConfig>>, seed?: number): MatchSim {
  const m = createMatchState(cfg, seed);
  return {
    state: m,
    step: (inputs) => stepMatch(m, inputs),
    startMatch: (next) => startMatch(m, next),
    pause: () => pauseMatch(m),
    pauseForDisconnect: () => pauseForDisconnect(m),
    forfeit: (loser) => forfeitMatch(m, loser),
    resume: () => resumeMatch(m),
    togglePause: () => togglePause(m),
    restart: (next) => restartMatch(m, next),
    quitToMenu: () => quitToMenu(m),
    rematch: (next) => rematch(m, next),
    forceLanding: (x, z = 0) => forceLanding(m, x, z),
    setGameSpeed: (speed) => setGameSpeed(m, speed),
    spawnShuttle: (p, v) => sandboxSpawnShuttle(m, p, v),
    toss: (player) => sandboxToss(m, player),
    setPlayerPos: (player, x, z) => sandboxSetPlayerPos(m, player, x, z),
    setPlayerX: (player, x) => sandboxSetPlayerX(m, player, x),
    setSeed: (next) => sandboxSetSeed(m, next),
    setDifficulty: (difficulty) => setDifficulty(m, difficulty),
    setCharacter: (player, character) => sandboxSetCharacter(m, player, character),
    setEquipment: (player, eq) => sandboxSetEquipment(m, player, eq),
    setShuttleType: (type) => sandboxSetShuttleType(m, type),
    setRuleset: (ruleset) => setRuleset(m, ruleset),
    spawnGiftBox: (x, z, item) => spawnGiftBox(m, x, z, item),
  };
}
