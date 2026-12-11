import { expireGiftBoxOnRallyEnd, scheduleGiftBoxForRally } from '../items/giftBox';
import { clearAllPowerups } from '../items/powerups';
import { awardRally, gameWinner, matchWinner } from '../rules/scoring';
import type { MatchPhase, PlayerIndex, RallyEndReason } from '../types';
import {
  placeForServe,
  resetForNewMatch,
  resetSandbox,
  type MatchState,
} from './matchState';
import { recordRallyEnd } from './matchStats';
import { phaseDurationTicks, tryTransition } from './stateMachine';

/**
 * Switch to `to` when the state machine allows it (GAME_SPEC §7.4); a refused move changes nothing and
 * logs one warning (`tryTransition`).
 *
 * - Into PAUSED: remembers the phase in `pausedFrom`; `phaseTicks` and the phase length stay as they are.
 * - Out of PAUSED to MENU or MATCH_INTRO (quit, restart): a normal entry, `pausedFrom` is cleared.
 * - Out of PAUSED to the phase it was paused from: a resume, no entry action (see `resumeMatch`).
 * - Any other move: `phaseTicks = 0`, the phase length is computed from `stepDtS` (D-036) and the entry
 *   action of the new phase runs.
 *
 * GAME_END and MATCH_END are refused while there is no game or match winner.
 *
 * @internal Used by `MatchSim` and by tests; game code goes through the `MatchSim` methods.
 * @returns `true` when the phase changed.
 */
export function changePhase(m: MatchState, to: MatchPhase): boolean {
  const from = m.phase;
  if (!tryTransition(from, to, m.pausedFrom)) {
    return false;
  }
  if (to === 'GAME_END' && gameWinner(m.score, m.rules) === null) {
    console.warn('matchFlow: GAME_END refused, nobody has won the game yet');
    return false;
  }
  if (to === 'MATCH_END' && matchWinner(m.games, m.rules.gamesToWin) === null) {
    console.warn('matchFlow: MATCH_END refused, nobody has won the match yet');
    return false;
  }
  if (to === 'PAUSED') {
    m.pausedFrom = from;
    m.phase = to;
    return true;
  }
  if (from === 'PAUSED' && to !== 'MENU' && to !== 'MATCH_INTRO') {
    return resumeMatch(m);
  }
  m.pausedFrom = null;
  m.phase = to;
  m.phaseTicks = 0;
  m.phaseDurationTicks = phaseDurationTicks(to, m.stepDtS);
  enterPhase(m, to, from);
  return true;
}

/**
 * Leave PAUSED for the phase the match was paused from. `phaseTicks`, the phase length and a serve
 * wind-up in progress are unchanged.
 *
 * @returns `false` (without a warning) when the match is not paused.
 */
export function resumeMatch(m: MatchState): boolean {
  const target = m.pausedFrom;
  if (m.phase !== 'PAUSED' || target === null) {
    return false;
  }
  if (!tryTransition('PAUSED', target, target)) {
    return false;
  }
  m.phase = target;
  m.pausedFrom = null;
  return true;
}

/** Entry action of `to`, run once by `changePhase` after the phase was switched. */
function enterPhase(m: MatchState, to: MatchPhase, from: MatchPhase): void {
  const rally = m.rally;
  switch (to) {
    case 'MENU':
      resetSandbox(m);
      break;
    case 'MATCH_INTRO':
      resetForNewMatch(m);
      break;
    case 'SERVE_SETUP':
      if (from === 'GAME_END') {
        startNextGame(m);
      }
      placeForServe(m);
      break;
    case 'AWAIT_SERVE':
      break;
    case 'RALLY':
      rally.hitsEnabled = true;
      rally.canJump[0] = true;
      rally.canJump[1] = true;
      m.shuttleHeld = false;
      if (m.cfg.ruleset === 'fun') {
        scheduleGiftBoxForRally(m.giftBox, m.stepDtS);
      }
      break;
    case 'POINT_END':
      rally.hitsEnabled = false;
      m.shuttleHeld = false;
      m.serveInPlay = false;
      if (m.cfg.ruleset === 'fun') {
        expireGiftBoxOnRallyEnd(m.giftBox, rally.tick, rally.events);
      }
      break;
    case 'GAME_END':
      finishGame(m);
      break;
    case 'MATCH_END':
      finishMatch(m);
      break;
    case 'PAUSED':
      break;
  }
}

/** Entry of GAME_END: credit the game, record its score and emit `gameEnd`. */
function finishGame(m: MatchState): void {
  const winner = gameWinner(m.score, m.rules);
  if (winner === null) {
    return;
  }
  m.games[winner] += 1;
  m.gameScores.push([m.score[0], m.score[1]]);
  m.rally.events.push({
    type: 'gameEnd',
    tick: m.rally.tick,
    winner,
    scores: [m.score[0], m.score[1]],
  });
}

/** Entry of MATCH_END: store the winner and emit `matchEnd`. */
function finishMatch(m: MatchState): void {
  const winner = matchWinner(m.games, m.rules.gamesToWin);
  if (winner === null) {
    return;
  }
  m.matchWinner = winner;
  m.rally.events.push({
    type: 'matchEnd',
    tick: m.rally.tick,
    winner,
    games: [m.games[0], m.games[1]],
  });
}

/** Start the next game of the match (D-035): the score goes back to 0-0 and a `score` event says so. */
function startNextGame(m: MatchState): void {
  m.score[0] = 0;
  m.score[1] = 0;
  m.gameNumber += 1;
  m.ralliesInGame = 0;
  clearAllPowerups(m.powerups);
  m.rally.events.push({
    type: 'score',
    tick: m.rally.tick,
    scores: [0, 0],
    games: [m.games[0], m.games[1]],
    server: m.server,
  });
}

/**
 * End the rally in favor of `winner`: emit `rallyEnd`, add the point, hand the serve to the winner,
 * emit `score` and move to POINT_END (D-035). Works from RALLY and from AWAIT_SERVE (a serve fault).
 * The events go to `m.rally.events`, the array `MatchSim.step` returns.
 *
 * @param tick Tick stamped on the events; defaults to the current tick.
 */
export function endRally(
  m: MatchState,
  winner: PlayerIndex,
  reason: RallyEndReason,
  tick: number = m.rally.tick,
): void {
  const out = m.rally.events;
  out.push({ type: 'rallyEnd', tick, winner, reason });
  m.lastRallyWinner = winner;
  recordRallyEnd(m.stats);
  m.server = awardRally(m.score, winner);
  m.ralliesInGame += 1;
  out.push({
    type: 'score',
    tick,
    scores: [m.score[0], m.score[1]],
    games: [m.games[0], m.games[1]],
    server: m.server,
  });
  changePhase(m, 'POINT_END');
}

/**
 * Leave the current timed phase once `phaseTicks` has reached its length (GAME_SPEC §7.4):
 * MATCH_INTRO -> SERVE_SETUP -> AWAIT_SERVE; POINT_END -> GAME_END when someone won the game, else
 * SERVE_SETUP; GAME_END -> MATCH_END when someone won the match, else SERVE_SETUP.
 * Phases without a time limit (length 0) are left alone.
 */
export function advanceTimedPhase(m: MatchState): void {
  if (m.phaseDurationTicks <= 0 || m.phaseTicks < m.phaseDurationTicks) {
    return;
  }
  switch (m.phase) {
    case 'MATCH_INTRO':
      changePhase(m, 'SERVE_SETUP');
      break;
    case 'SERVE_SETUP':
      changePhase(m, 'AWAIT_SERVE');
      break;
    case 'POINT_END':
      changePhase(m, gameWinner(m.score, m.rules) !== null ? 'GAME_END' : 'SERVE_SETUP');
      break;
    case 'GAME_END':
      changePhase(m, matchWinner(m.games, m.rules.gamesToWin) !== null ? 'MATCH_END' : 'SERVE_SETUP');
      break;
    default:
      break;
  }
}
