import type { MatchStats, PlayerMatchStats, SimEvent } from '../types';

type HitEvent = Extract<SimEvent, { type: 'hit' }>;

function createPlayerMatchStats(): PlayerMatchStats {
  return {
    totalHits: 0,
    smashCount: 0,
    fastestSmashKmh: 0,
    perfectHits: 0,
  };
}

function resetPlayerMatchStats(p: PlayerMatchStats): void {
  p.totalHits = 0;
  p.smashCount = 0;
  p.fastestSmashKmh = 0;
  p.perfectHits = 0;
}

/** Allocate a zeroed `MatchStats` object (reused across the match lifetime). */
export function createMatchStats(): MatchStats {
  return {
    players: [createPlayerMatchStats(), createPlayerMatchStats()],
    currentRallyHits: 0,
    longestRallyHits: 0,
  };
}

/** Reset all per-match and per-rally statistics in place without allocating. */
export function resetMatchStats(stats: MatchStats): void {
  resetPlayerMatchStats(stats.players[0]);
  resetPlayerMatchStats(stats.players[1]);
  stats.currentRallyHits = 0;
  stats.longestRallyHits = 0;
}

/**
 * Record a racket contact (`hit` event). Serves count toward rally length (`currentRallyHits`)
 * but do not count toward non-serve timing accuracy (`totalHits` / `perfectHits`).
 */
export function recordMatchHit(stats: MatchStats, ev: Readonly<HitEvent>): void {
  stats.currentRallyHits += 1;
  if (stats.currentRallyHits > stats.longestRallyHits) {
    stats.longestRallyHits = stats.currentRallyHits;
  }
  if (ev.swing === 'serve') {
    return;
  }
  const pStats = stats.players[ev.hitter];
  pStats.totalHits += 1;
  if (ev.timing === 'PERFECT') {
    pStats.perfectHits += 1;
  }
  if (ev.shot === 'SMASH') {
    pStats.smashCount += 1;
    if (ev.speedKmh > pStats.fastestSmashKmh) {
      pStats.fastestSmashKmh = ev.speedKmh;
    }
  }
}

/** Commit the finished rally hit count to `longestRallyHits` and zero `currentRallyHits`. */
export function recordRallyEnd(stats: MatchStats): void {
  if (stats.currentRallyHits > stats.longestRallyHits) {
    stats.longestRallyHits = stats.currentRallyHits;
  }
  stats.currentRallyHits = 0;
}

/**
 * Return rounded PERFECT percentage (`0..100`) for one player, or `null` when the player made
 * zero non-serve hits.
 */
export function perfectRatePercent(pStats: Readonly<PlayerMatchStats>): number | null {
  if (pStats.totalHits <= 0) {
    return null;
  }
  return Math.round((pStats.perfectHits / pStats.totalHits) * 100);
}
