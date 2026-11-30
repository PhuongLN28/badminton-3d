import { DEFAULT_MATCH_CONFIG, SCORING_PRESETS } from '../config';
import type { GamesToWin, MatchConfig, PlayerIndex, ScoringPreset, ScoringRules } from '../types';

/**
 * Build the scoring rules of a match from its configuration, per GAME_SPEC §7.1.
 * An unknown `pointsToWin` (corrupt data) falls back to the default preset and logs a warning.
 * @param cfg points per game (points) and games needed to win the match (games)
 */
export function scoringRulesFor(
  cfg: Pick<MatchConfig, 'pointsToWin' | 'gamesToWin'>,
): ScoringRules {
  let preset: ScoringPreset | undefined = SCORING_PRESETS[cfg.pointsToWin];
  if (preset === undefined) {
    console.warn(`scoringRulesFor: unknown pointsToWin ${String(cfg.pointsToWin)}, using default`);
    preset = SCORING_PRESETS[DEFAULT_MATCH_CONFIG.pointsToWin];
  }
  return {
    pointsToWin: preset.pointsToWin,
    winBy: preset.winBy,
    cap: preset.cap,
    gamesToWin: cfg.gamesToWin,
  };
}

/**
 * Winner of the game in progress, per GAME_SPEC §7.1.
 * A player wins on reaching `pointsToWin` with a lead of at least `winBy`, or on reaching `cap` first.
 * @param score points of P1 and P2 in the current game (points)
 * @param rules scoring preset of the match
 * @returns the winner, or null while the game goes on
 */
export function gameWinner(
  score: readonly [number, number],
  rules: ScoringPreset,
): PlayerIndex | null {
  const a = score[0];
  const b = score[1];
  if (a >= rules.cap && a > b) return 0;
  if (b >= rules.cap && b > a) return 1;
  if (a >= rules.pointsToWin && a - b >= rules.winBy) return 0;
  if (b >= rules.pointsToWin && b - a >= rules.winBy) return 1;
  return null;
}

/**
 * Winner of the match, per GAME_SPEC §7.1.
 * @param games games won by P1 and P2 (games)
 * @param gamesToWin games needed to win the match (games)
 * @returns the winner, or null while the match goes on
 */
export function matchWinner(
  games: readonly [number, number],
  gamesToWin: GamesToWin,
): PlayerIndex | null {
  if (games[0] >= gamesToWin && games[0] > games[1]) return 0;
  if (games[1] >= gamesToWin && games[1] > games[0]) return 1;
  return null;
}

/**
 * Award the rally to `winner`: +1 point, mutating the caller-owned score in place (no allocation).
 * The winner of a rally serves next, so the new server is the winner.
 * @param score points of P1 and P2 in the current game (points), modified in place
 * @param winner player who won the rally
 * @returns the player who serves the next rally
 */
export function awardRally(score: [number, number], winner: PlayerIndex): PlayerIndex {
  score[winner] += 1;
  return winner;
}
