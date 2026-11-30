import { DT, GAME_END_S, MATCH_INTRO_S, POINT_END_S, SERVE_SETUP_S, SERVE_WINDUP } from '../config';
import type { MatchPhase } from '../types';

/** Phases the match may be paused from (GAME_SPEC §7.4: MATCH_INTRO to GAME_END). */
export const PAUSABLE_PHASES: readonly MatchPhase[] = [
  'MATCH_INTRO',
  'SERVE_SETUP',
  'AWAIT_SERVE',
  'RALLY',
  'POINT_END',
  'GAME_END',
];

/**
 * Legal moves of the match flow (GAME_SPEC §7.4). The pause moves are not listed here: any phase in
 * `PAUSABLE_PHASES` may enter PAUSED, and PAUSED leaves per `canTransition`.
 */
const FLOW_TARGETS: Readonly<Record<MatchPhase, readonly MatchPhase[]>> = {
  MENU: ['MATCH_INTRO'],
  MATCH_INTRO: ['SERVE_SETUP'],
  SERVE_SETUP: ['AWAIT_SERVE'],
  AWAIT_SERVE: ['RALLY', 'POINT_END'],
  RALLY: ['POINT_END'],
  POINT_END: ['SERVE_SETUP', 'GAME_END'],
  GAME_END: ['SERVE_SETUP', 'MATCH_END'],
  MATCH_END: ['MENU', 'MATCH_INTRO'],
  PAUSED: [],
};

/** Where PAUSED may go besides back to the phase it was paused from: quit and restart (D-026). */
const PAUSED_EXITS: readonly MatchPhase[] = ['MENU', 'MATCH_INTRO'];

/**
 * Whether the match flow allows the move `from -> to` (pure, no logging).
 *
 * @param pausedFrom Phase the match was paused from; only read when `from` is PAUSED. PAUSED may return
 *   to that phase only, plus MENU and MATCH_INTRO.
 */
export function canTransition(
  from: MatchPhase,
  to: MatchPhase,
  pausedFrom: MatchPhase | null = null,
): boolean {
  if (to === 'PAUSED') {
    return PAUSABLE_PHASES.includes(from);
  }
  if (from === 'PAUSED') {
    if (PAUSED_EXITS.includes(to)) {
      return true;
    }
    return pausedFrom !== null && to === pausedFrom && PAUSABLE_PHASES.includes(pausedFrom);
  }
  return FLOW_TARGETS[from].includes(to);
}

/**
 * Check a phase change and report a refused one. Holds no state: the caller switches phase only
 * when this returns `true`. A refused move logs exactly one `console.warn` and never throws.
 *
 * @param pausedFrom Phase the match was paused from; only read when `from` is PAUSED.
 * @returns `true` when the move is allowed.
 */
export function tryTransition(
  from: MatchPhase,
  to: MatchPhase,
  pausedFrom: MatchPhase | null = null,
): boolean {
  if (canTransition(from, to, pausedFrom)) {
    return true;
  }
  console.warn(`stateMachine: refused transition ${from} -> ${to}`);
  return false;
}

/** Ticks of a duration in seconds: `max(1, round(durationS / stepDtS))`; an invalid step falls back to `DT`. */
function secondsToTicks(durationS: number, stepDtS: number): number {
  const stepS = Number.isFinite(stepDtS) && stepDtS > 0 ? stepDtS : DT;
  const ticks = Math.round(durationS / stepS);
  return ticks < 1 ? 1 : ticks;
}

/**
 * Length of a timed phase in whole ticks (D-036): `max(1, round(S / stepDtS))`. At 120 Hz and game
 * speed 1: MATCH_INTRO 180, SERVE_SETUP 96, POINT_END 180, GAME_END 360.
 *
 * @param stepDtS Step duration (s), `1 / 120 s` times the game speed.
 * @returns The tick count, or 0 for a phase without a time limit.
 */
export function phaseDurationTicks(phase: MatchPhase, stepDtS: number): number {
  switch (phase) {
    case 'MATCH_INTRO':
      return secondsToTicks(MATCH_INTRO_S, stepDtS);
    case 'SERVE_SETUP':
      return secondsToTicks(SERVE_SETUP_S, stepDtS);
    case 'POINT_END':
      return secondsToTicks(POINT_END_S, stepDtS);
    case 'GAME_END':
      return secondsToTicks(GAME_END_S, stepDtS);
    default:
      return 0;
  }
}

/**
 * Ticks between pressing a serve button and the automatic racket contact (D-027): 18 at 120 Hz and
 * game speed 1.
 *
 * @param stepDtS Step duration (s), `1 / 120 s` times the game speed.
 */
export function serveWindupTicks(stepDtS: number): number {
  return secondsToTicks(SERVE_WINDUP, stepDtS);
}
