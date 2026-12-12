import { isCharacterId } from '../characters';
import { resolveCharacterPlayerParams } from '../player/stats';
import { DT } from '../config';
import { cloneEquipment, mergeEquipment } from '../items/equipment';
import { spawnManualGiftBox } from '../items/giftBox';
import { clearGiftBoxSilently } from '../items/giftBox';
import { clearSlowMoPowerups, isItemId, isRuleset } from '../items/powerups';
import { sanitizeShuttleTypeForMode } from '../physics/shuttle';
import type {
  CharacterId,
  DifficultyPreset,
  Equipment,
  ItemId,
  MatchConfig,
  PlayerIndex,
  ReadonlyVec3,
  Ruleset,
  ShuttleType,
  SimEvent,
} from '../types';
import { changePhase, resumeMatch } from './matchFlow';
import { applyMatchConfig, otherPlayer, type MatchState } from './matchState';
import {
  setRallyPlayerParams,
  setRallyPlayerPos,
  setRallyPlayerX,
  setRallySeed,
  setRallyShuttleType,
  spawnRallyShuttle,
  tossPracticeShuttle,
} from './rallySim';
import { PAUSABLE_PHASES, canTransition } from './stateMachine';

const DIFFICULTIES: readonly DifficultyPreset[] = ['easy', 'normal', 'hard'];

/**
 * Pause the match (GAME_SPEC §7.4): only from MATCH_INTRO..GAME_END and never in an `online` match.
 * Silent when pausing is not possible, so a tab-hide handler may call it in any phase.
 *
 * @returns `true` when the match is now PAUSED.
 */
export function pauseMatch(m: MatchState): boolean {
  if (m.cfg.mode === 'online' || !PAUSABLE_PHASES.includes(m.phase)) {
    return false;
  }
  return changePhase(m, 'PAUSED');
}

/**
 * Pause an authoritative online match when a player disconnects mid-match (GAME_SPEC §9.4).
 * Unlike `pauseMatch`, this is invoked only by the server during an active pausable phase.
 *
 * @returns `true` when the match entered PAUSED.
 */
export function pauseForDisconnect(m: MatchState): boolean {
  if (!PAUSABLE_PHASES.includes(m.phase)) {
    return false;
  }
  return changePhase(m, 'PAUSED');
}

/**
 * End an active online match due to opponent forfeit/disconnect timeout (GAME_SPEC §9.4).
 * Awards the match to `otherPlayer(loser)`, emits `rallyEnd` (`FORFEIT`) + `matchEnd`, and moves to `MATCH_END`.
 *
 * @returns Reused `m.rally.events` containing the emitted forfeit events (empty if MENU/MATCH_END).
 */
export function forfeitMatch(m: MatchState, loser: PlayerIndex): readonly SimEvent[] {
  const out = m.rally.events;
  out.length = 0;
  if (m.phase === 'MENU' || m.phase === 'MATCH_END') {
    return out;
  }
  const winner = otherPlayer(loser);
  const tick = m.rally.tick;
  m.lastRallyWinner = winner;
  m.matchWinner = winner;
  if (m.games[winner] < m.rules.gamesToWin) {
    m.games[winner] = m.rules.gamesToWin;
  }
  m.phase = 'MATCH_END';
  m.pausedFrom = null;
  m.phaseTicks = 0;
  m.phaseDurationTicks = 0;
  m.rally.hitsEnabled = false;
  m.shuttleHeld = false;
  m.serveInPlay = false;
  m.pendingForcedLandX = null;
  m.pendingForcedLandZ = 0;
  clearGiftBoxSilently(m.giftBox);
  clearSlowMoPowerups(m.powerups);
  out.push({ type: 'rallyEnd', tick, winner, reason: 'FORFEIT' });
  out.push({
    type: 'matchEnd',
    tick,
    winner,
    games: [m.games[0], m.games[1]],
  });
  return out;
}

/** Pause a running match or resume a paused one. @returns `true` when the phase changed. */
export function togglePause(m: MatchState): boolean {
  return m.phase === 'PAUSED' ? resumeMatch(m) : pauseMatch(m);
}

/** Move to MATCH_INTRO (a fresh match) after applying `cfg`; a refused move leaves `cfg` alone. */
function enterMatchIntro(m: MatchState, cfg?: Readonly<Partial<MatchConfig>>): boolean {
  if (!canTransition(m.phase, 'MATCH_INTRO', m.pausedFrom)) {
    return changePhase(m, 'MATCH_INTRO');
  }
  if (cfg !== undefined) {
    applyMatchConfig(m, cfg);
  }
  return changePhase(m, 'MATCH_INTRO');
}

/**
 * Start a new match (test hook `startMatch`, menu button) with `cfg` over the current configuration.
 * From MENU and MATCH_END it enters MATCH_INTRO; from PAUSED it restarts; from any other pausable phase it
 * pauses first and then restarts. Not possible in an `online` match.
 *
 * @returns `true` when MATCH_INTRO was entered.
 */
export function startMatch(m: MatchState, cfg?: Readonly<Partial<MatchConfig>>): boolean {
  if (m.phase !== 'MENU' && m.phase !== 'MATCH_END' && m.phase !== 'PAUSED' && !pauseMatch(m)) {
    console.warn(`matchControl: startMatch refused in phase ${m.phase}`);
    return false;
  }
  return enterMatchIntro(m, cfg);
}

/** Restart the match from the pause menu (D-026): PAUSED -> MATCH_INTRO, keeping the configuration unless `cfg` changes it. */
export function restartMatch(m: MatchState, cfg?: Readonly<Partial<MatchConfig>>): boolean {
  if (m.phase !== 'PAUSED') {
    console.warn(`matchControl: restart refused in phase ${m.phase}, only a paused match restarts`);
    return false;
  }
  return enterMatchIntro(m, cfg);
}

/** Play again from the result screen: MATCH_END -> MATCH_INTRO. */
export function rematch(m: MatchState, cfg?: Readonly<Partial<MatchConfig>>): boolean {
  if (m.phase !== 'MATCH_END') {
    console.warn(`matchControl: rematch refused in phase ${m.phase}, only a finished match has one`);
    return false;
  }
  return enterMatchIntro(m, cfg);
}

/** Back to the MENU sandbox from the pause menu or the result screen; any other phase is refused with a warning. */
export function quitToMenu(m: MatchState): boolean {
  return changePhase(m, 'MENU');
}

/**
 * Ask for the shuttle to land at `(x, z)` (m) on the next RALLY step, as if it fell there (D-031).
 * The landing goes through the normal judging. Only valid in RALLY; other phases warn and ignore it.
 */
export function forceLanding(m: MatchState, x: number, z = 0): boolean {
  if (m.phase !== 'RALLY') {
    console.warn(`matchControl: forceLanding ignored in phase ${m.phase}, only RALLY has a rally`);
    return false;
  }
  if (!Number.isFinite(x) || !Number.isFinite(z)) {
    console.warn('matchControl: forceLanding ignored, x or z is not finite');
    return false;
  }
  m.pendingForcedLandX = x;
  m.pendingForcedLandZ = z;
  return true;
}

/** Change the game speed (dimensionless multiplier); a phase already running keeps its length (D-036). */
export function setGameSpeed(m: MatchState, speed: number): boolean {
  if (!Number.isFinite(speed) || speed <= 0) {
    console.warn(`matchControl: invalid game speed ${String(speed)} ignored`);
    return false;
  }
  m.cfg.gameSpeed = speed;
  m.stepDtS = DT * speed;
  return true;
}

/** The sandbox actions exist only in MENU (D-025); anywhere else they warn and do nothing. */
function sandboxOnly(m: MatchState, action: string): boolean {
  if (m.phase === 'MENU') {
    return true;
  }
  console.warn(`matchControl: ${action} ignored in phase ${m.phase}, it only works in MENU`);
  return false;
}

/** Sandbox: launch the shuttle at `p` (m) with velocity `v` (m/s). */
export function sandboxSpawnShuttle(m: MatchState, p: ReadonlyVec3, v: ReadonlyVec3): boolean {
  if (!sandboxOnly(m, 'spawnShuttle')) return false;
  spawnRallyShuttle(m.rally, p, v);
  return true;
}

/** Sandbox: practice toss from the hand of `player`. */
export function sandboxToss(m: MatchState, player: PlayerIndex): boolean {
  if (!sandboxOnly(m, 'toss')) return false;
  tossPracticeShuttle(m.rally, player);
  return true;
}

/** Sandbox: teleport `player` to `(x, z)` (m) at rest on the ground. */
export function sandboxSetPlayerPos(
  m: MatchState,
  player: PlayerIndex,
  x: number,
  z: number,
): boolean {
  if (!sandboxOnly(m, 'setPlayerPos')) return false;
  setRallyPlayerPos(m.rally, player, x, z);
  return true;
}

/** Sandbox: teleport `player` to `x` (m) at `z = 0` at rest on the ground. */
export function sandboxSetPlayerX(m: MatchState, player: PlayerIndex, x: number): boolean {
  if (!sandboxOnly(m, 'setPlayerX')) return false;
  setRallyPlayerX(m.rally, player, x);
  return true;
}

/** Sandbox: reseed the rally RNG and make `seed` the seed of the next match (the first server draws from it, D-037). */
export function sandboxSetSeed(m: MatchState, seed: number): boolean {
  if (!sandboxOnly(m, 'setSeed')) return false;
  if (!Number.isFinite(seed)) {
    console.warn('matchControl: setSeed ignored, seed is not finite');
    return false;
  }
  m.cfg.seed = seed >>> 0;
  setRallySeed(m.rally, seed);
  return true;
}

/** Sandbox: set the AI difficulty preset for the next match (MENU only). */
export function setDifficulty(m: MatchState, difficulty: DifficultyPreset): boolean {
  if (!sandboxOnly(m, 'setDifficulty')) return false;
  if (!DIFFICULTIES.includes(difficulty)) {
    console.warn(`matchControl: unknown difficulty ${String(difficulty)} ignored`);
    return false;
  }
  m.cfg.difficulty = difficulty;
  return true;
}

/** Sandbox: set equipment loadout for `player` (MENU only, GAME_SPEC §15.21). */
export function sandboxSetEquipment(
  m: MatchState,
  player: PlayerIndex,
  eq: Readonly<Partial<Equipment>>,
): boolean {
  if (!sandboxOnly(m, 'setEquipment')) return false;
  if (player !== 0 && player !== 1) {
    console.warn(`matchControl: invalid player index ${String(player)} ignored`);
    return false;
  }
  const merged = mergeEquipment(m.cfg.equipment[player], eq);
  m.cfg.equipment[player] = merged;
  const charId = m.cfg.characters[player];
  m.rally.players[player].character = charId;
  setRallyPlayerParams(
    m.rally,
    player,
    resolveCharacterPlayerParams(charId, merged),
    cloneEquipment(merged),
  );
  return true;
}

/** Sandbox: select shuttlecock type (`'feather' | 'plastic'`) in Practice/MENU (MENU only, D-063). */
export function sandboxSetShuttleType(m: MatchState, type: ShuttleType): boolean {
  if (!sandboxOnly(m, 'setShuttleType')) return false;
  const clean = sanitizeShuttleTypeForMode(type, 'practice');
  m.cfg.shuttleType = clean;
  setRallyShuttleType(m.rally, clean);
  return true;
}

/** Sandbox: assign character id (`'minh' | 'lan'`) for `player` in Practice/MENU (MENU only). */
export function sandboxSetCharacter(
  m: MatchState,
  player: PlayerIndex,
  character: CharacterId,
): boolean {
  if (!sandboxOnly(m, 'setCharacter')) return false;
  if (player !== 0 && player !== 1) {
    console.warn(`matchControl: invalid player index ${String(player)} ignored`);
    return false;
  }
  if (!isCharacterId(character)) {
    console.warn(`matchControl: unknown character ${String(character)} ignored`);
    return false;
  }
  m.cfg.characters[player] = character;
  m.rally.players[player].character = character;
  if (m.rally.players[player].equipment !== null) {
    const eq = m.cfg.equipment[player];
    setRallyPlayerParams(
      m.rally,
      player,
      resolveCharacterPlayerParams(character, eq),
      cloneEquipment(eq),
    );
  }
  return true;
}

/** Sandbox: set the ruleset (`'competitive' | 'fun'`) for the next match (MENU only). */
export function setRuleset(m: MatchState, ruleset: Ruleset): boolean {
  if (!sandboxOnly(m, 'setRuleset')) return false;
  if (!isRuleset(ruleset)) {
    console.warn(`matchControl: unknown ruleset ${String(ruleset)} ignored`);
    return false;
  }
  m.cfg.ruleset = ruleset;
  return true;
}

/** Fun-mode RALLY only: manually drop a gift box at `(x, z)` (GAME_SPEC §15.21). */
export function spawnGiftBox(m: MatchState, x: number, z: number, item: ItemId): boolean {
  if (m.cfg.ruleset !== 'fun') {
    console.warn('matchControl: spawnGiftBox ignored, only available when ruleset is fun');
    return false;
  }
  if (m.phase !== 'RALLY') {
    console.warn(`matchControl: spawnGiftBox ignored in phase ${m.phase}, only works in RALLY`);
    return false;
  }
  if (!Number.isFinite(x) || !Number.isFinite(z) || !isItemId(item)) {
    console.warn('matchControl: spawnGiftBox ignored, invalid coordinates or item id');
    return false;
  }
  return spawnManualGiftBox(m.giftBox, x, z, item, m.stepDtS);
}
