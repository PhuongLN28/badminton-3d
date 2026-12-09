import {
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH_SINGLES,
  SERVE_MAX_CONTACT_Y,
  SHORT_SERVICE_LINE,
} from '../config';
import type { PlayerIndex, RallyEndReason } from '../types';

/** Outcome of a rally decision: who wins the rally and why the other side lost it. */
export interface RallyVerdict {
  /** Player who wins the rally and the point. */
  winner: PlayerIndex;
  /** Reason the rally ended. */
  reason: RallyEndReason;
}

/** Everything `judgeLanding` needs to know about the shuttle touching the floor. */
export interface LandingInput {
  /** Landing x along the court, net at 0 (m). */
  x: number;
  /** Landing z across the court (m); always 0 in the 2.5D mode. */
  z: number;
  /** Player who last hit the shuttle; null only if the match flow lost track of it. */
  lastHitter: PlayerIndex | null;
  /** Current server. */
  server: PlayerIndex;
  /** True while the shuttle is the serve and the receiver has not touched it yet. */
  serveInPlay: boolean;
  /** True if the shuttle touched the net since the most recent hit. */
  netTouched: boolean;
  /** Server's z-side (+1 or -1) during serve; target box is the opposite half. */
  serverSide?: 1 | -1;
}

/**
 * Check whether `(x, z)` (m) lies within the singles court boundaries (lines belong to the court).
 * Used both by `judgeLanding` and by the MENU practice landing ring.
 */
export function isInBounds(x: number, z = 0): boolean {
  const absX = x < 0 ? -x : x;
  const absZ = z < 0 ? -z : z;
  return absX <= COURT_HALF_LENGTH && absZ <= COURT_HALF_WIDTH_SINGLES;
}

/**
 * Decide who wins the rally when the shuttle lands, per GAME_SPEC §7.2.
 * The line belongs to the court: `|x| <= COURT_HALF_LENGTH` and `|z| <= COURT_HALF_WIDTH_SINGLES` is IN.
 * A missing `lastHitter` (should not happen) falls back to the server and logs a warning.
 * @param input landing position (m) and rally context
 */
export function judgeLanding(input: LandingInput): RallyVerdict {
  const { x, z, server, serveInPlay, netTouched } = input;
  const absX = x < 0 ? -x : x;
  const owner: PlayerIndex = x < 0 ? 0 : 1;
  const inBounds = isInBounds(x, z);

  let lastHitter: PlayerIndex = server;
  if (input.lastHitter === null) {
    console.warn('judgeLanding: lastHitter is null, falling back to the server');
  } else {
    lastHitter = input.lastHitter;
  }

  if (serveInPlay) {
    // Serve that the receiver has not touched yet
    if (owner === server) {
      return { winner: otherPlayer(server), reason: netTouched ? 'NET' : 'SERVE_FAULT' };
    }
    if (absX < SHORT_SERVICE_LINE) {
      return { winner: otherPlayer(server), reason: 'SERVE_SHORT' };
    }
    if (!inBounds) {
      return { winner: otherPlayer(server), reason: 'OUT' };
    }
    if (input.serverSide !== undefined && z * input.serverSide > 0) {
      return { winner: otherPlayer(server), reason: 'SERVE_WRONG_COURT' };
    }
    return { winner: server, reason: 'IN' };
  }

  if (inBounds) {
    // The owner of the court where the shuttle lands loses the rally
    const reason: RallyEndReason = netTouched && owner === lastHitter ? 'NET' : 'IN';
    return { winner: otherPlayer(owner), reason };
  }
  return { winner: otherPlayer(lastHitter), reason: 'OUT' };
}

/**
 * Check a racket contact for an immediate fault, per GAME_SPEC §7.2 (safety net, normal play prevents both).
 * The hitter always loses on a fault. DOUBLE_HIT has priority over REACH_OVER.
 * @param hitter player who made the contact
 * @param lastHitter player who touched the shuttle before, or null on the first contact of a rally
 * @param contactX contact x along the court, net at 0 (m)
 * @param facing hitter facing along x: +1 for P1, -1 for P2
 * @returns the fault reason, or null when the contact is legal
 */
export function judgeHit(
  hitter: PlayerIndex,
  lastHitter: PlayerIndex | null,
  contactX: number,
  facing: 1 | -1,
): RallyEndReason | null {
  if (lastHitter !== null && hitter === lastHitter) return 'DOUBLE_HIT';
  if (contactX * facing > 0) return 'REACH_OVER';
  return null;
}

/**
 * Check the height of a serve contact, per GAME_SPEC §7.2 and DECISIONS D-004.
 * @param contactY shuttle height at racket contact (m)
 * @returns `SERVE_TOO_HIGH` when above `SERVE_MAX_CONTACT_Y`, otherwise null (the limit itself is legal)
 */
export function judgeServeContact(contactY: number): RallyEndReason | null {
  return contactY > SERVE_MAX_CONTACT_Y ? 'SERVE_TOO_HIGH' : null;
}

/** The opponent of `player`. */
function otherPlayer(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0;
}
