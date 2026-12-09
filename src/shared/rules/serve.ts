import {
  FIRST_SERVER_P1_PROBABILITY,
  RECEIVER_X,
  SERVE_CONTACT_OFFSET_X,
  SERVE_CONTACT_Y,
  SERVER_MAX_ABS_X,
  SERVER_MAX_ABS_Z,
  SERVER_MIN_ABS_X,
  SERVER_X,
  SERVER_Z,
} from '../config';
import { createRng } from '../math/rng';
import type { PlayerIndex, ServiceCourt, Vec3 } from '../types';

/**
 * Service court the server serves from, per GAME_SPEC §7.3 (used by the 3D mode in Phase 8a).
 * @param serverPoints points of the server in the current game (points); even is the right court, odd the left
 */
export function serviceCourt(serverPoints: number): ServiceCourt {
  return serverPoints % 2 === 0 ? 'right' : 'left';
}

/**
 * Draw who serves first from a dedicated seeded RNG (exactly one draw), per GAME_SPEC §7.1 and DECISIONS D-037.
 * @param seed 32-bit match seed
 * @returns 0 (P1) when the draw is below `FIRST_SERVER_P1_PROBABILITY`, otherwise 1 (P2)
 */
export function drawFirstServer(seed: number): PlayerIndex {
  return createRng(seed).next() < FIRST_SERVER_P1_PROBABILITY ? 0 : 1;
}

/**
 * Standing x of a player at SERVE_SETUP, per GAME_SPEC §7.3.
 * P1 stands on the negative side and P2 on the positive side of the net.
 * @param player player index
 * @param role 'server' stands `SERVER_X` from the net, 'receiver' stands `RECEIVER_X`
 * @returns x (m)
 */
export function serveStartX(player: PlayerIndex, role: 'server' | 'receiver'): number {
  const distance = role === 'server' ? SERVER_X : RECEIVER_X;
  return player === 0 ? -distance : distance;
}

/**
 * Keep the server inside the serving area of their own half, per GAME_SPEC §7.3.
 * The distance from the net is clamped to `[SERVER_MIN_ABS_X, SERVER_MAX_ABS_X]`.
 * @param player server index
 * @param x desired x (m)
 * @returns clamped x (m)
 */
export function clampServerX(player: PlayerIndex, x: number): number {
  if (player === 0) {
    if (x > -SERVER_MIN_ABS_X) return -SERVER_MIN_ABS_X;
    if (x < -SERVER_MAX_ABS_X) return -SERVER_MAX_ABS_X;
    return x;
  }
  if (x < SERVER_MIN_ABS_X) return SERVER_MIN_ABS_X;
  if (x > SERVER_MAX_ABS_X) return SERVER_MAX_ABS_X;
  return x;
}

/**
 * Z-half (`+1` or `-1`) the server stands on in the current game, per GAME_SPEC §15.9:
 * - P1 (at `x < 0` facing `+x`): even = right court (`+1`), odd = left court (`-1`).
 * - P2 (at `x > 0` facing `-x`): even = right court (`-1`), odd = left court (`+1`).
 * @param serverPoints points of the server in the current game (points)
 */
export function serviceCourtSide(server: PlayerIndex, serverPoints: number): 1 | -1 {
  const rightSide = serverPoints % 2 === 0 ? 1 : -1;
  return server === 0 ? rightSide : ((-rightSide) as 1 | -1);
}

/**
 * Initial z coordinate (m) before a serve for the server or diagonal receiver (GAME_SPEC §15.9).
 * @param serverPoints points of the server in the current game (points)
 */
export function serveStartZ(
  server: PlayerIndex,
  serverPoints: number,
  role: 'server' | 'receiver',
): number {
  const serverSide = serviceCourtSide(server, serverPoints);
  return (role === 'server' ? serverSide : -serverSide) * SERVER_Z;
}

/**
 * Clamp `z` (m) inside the server's lateral half-court during AWAIT_SERVE: `[0, 2.59]` when
 * `serverSide === 1`, or `[-2.59, 0]` when `serverSide === -1`.
 */
export function clampServerZ(z: number, serverSide: 1 | -1): number {
  const minZ = serverSide > 0 ? 0 : -SERVER_MAX_ABS_Z;
  const maxZ = serverSide > 0 ? SERVER_MAX_ABS_Z : 0;
  if (z < minZ) {
    return minZ;
  }
  if (z > maxZ) {
    return maxZ;
  }
  return z;
}

/**
 * Racket contact point of a serve, which is also where the held shuttle sits, per GAME_SPEC §7.3.
 * Writes `(x + facing * SERVE_CONTACT_OFFSET_X, y + SERVE_CONTACT_Y, playerZ)` into `out`; allocation free.
 * @param playerX server x (m)
 * @param playerY server feet height (m)
 * @param facing +1 for P1, -1 for P2
 * @param out vector receiving the contact point (m)
 * @param playerZ server z (m), defaults to `0`
 * @returns `out`
 */
export function serveContactOut(
  playerX: number,
  playerY: number,
  facing: 1 | -1,
  out: Vec3,
  playerZ = 0,
): Vec3 {
  out.x = playerX + facing * SERVE_CONTACT_OFFSET_X;
  out.y = playerY + SERVE_CONTACT_Y;
  out.z = playerZ;
  return out;
}
