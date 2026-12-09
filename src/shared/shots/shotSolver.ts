import {
  DT,
  NET_HEIGHT_CENTER,
  SHUTTLE_MAX_SPEED,
  SHUTTLE_TERMINAL_VELOCITY,
} from '../config';
import { simulateFlight, type FlightResult } from '../physics/flight';
import type { ReadonlyVec3, ShotParams, ShotType, Vec3 } from '../types';
import { setProbeVt } from './flightProbe';
import { launchP0 } from './solverSearch';
import { solveFixedElev, solveFixedSpeed, solveTwoPoint, type Candidate } from './solverModes';

const DEG_TO_RAD = Math.PI / 180;

/** Input of `solveShot`, positions in meters, `facing` is +1 for P1 and -1 for P2. */
export interface ShotRequest {
  /** Shot being solved (informational, the numbers come from `params`). */
  shot: ShotType;
  /** Racket contact point (m). */
  contact: ReadonlyVec3;
  /** Hitting direction along x, +1 toward +x (P1) or -1 toward -x (P2). */
  facing: 1 | -1;
  /** Desired landing depth measured from the net toward the opponent (m). */
  targetDepth: number;
  /** Desired lateral world Z landing coordinate (m), defaults to 0 (centerline). */
  targetSide?: number;
  /** Solve mode and parameters, see `SHOT_PARAMS`. */
  params: ShotParams;
  /** True: lift or deepen the shot until it clears the net by `params.minNetClearance`. */
  assist: boolean;
  /** Fixed physics step (s), defaults to `DT`. */
  dtS?: number;
  /** Shuttle terminal velocity (m/s), defaults to `SHUTTLE_TERMINAL_VELOCITY`. */
  vt?: number;
}

/** Result of `solveShot`. */
export interface ShotSolution {
  /** Launch velocity at the contact point (m/s). */
  v0: Vec3;
  /** Launch speed (m/s). */
  speed: number;
  /** Launch elevation above horizontal (deg), including any assist lift. */
  elevationDeg: number;
  /** Free flight (no net collision) of the final solution, from `simulateFlight`. */
  flight: FlightResult;
  /** True when the assist changed the angle, target or clearance. */
  adjusted: boolean;
  /** Landing depth actually solved for, after any assist push (m from the net). */
  targetDepth: number;
  /** False when the target was not reached within tolerance or the assist could not clear the net. */
  solved: boolean;
}

function pickCandidate(
  req: ShotRequest,
  xLocal: number,
  yContact: number,
  zContact: number,
  targetSide: number,
  dtS: number,
): Candidate {
  const { params, assist, targetDepth } = req;
  const minNetY = NET_HEIGHT_CENTER + params.minNetClearance;
  launchP0.x = xLocal;
  launchP0.y = yContact;
  launchP0.z = zContact;
  switch (params.solveMode) {
    case 'FIXED_ELEV':
      return solveFixedElev(params.elevationDeg, targetDepth, minNetY, assist, dtS, targetSide);
    case 'FIXED_SPEED':
      return solveFixedSpeed(
        Math.min(params.speed, SHUTTLE_MAX_SPEED),
        targetDepth,
        minNetY,
        assist,
        dtS,
        targetSide,
      );
    case 'TWO_POINT':
      return solveTwoPoint(
        params.clearance,
        targetDepth,
        params.minNetClearance,
        assist,
        dtS,
        targetSide,
      );
  }
}

/**
 * Solve the 3D launch velocity of a shot in the vertical plane containing `contact` and `(facing * targetDepth, targetSide)`
 * per GAME_SPEC §5.5 and §15.6.
 * When `contact.z === 0` and `targetSide === 0`, the calculation matches the 2D Phase 3 solver bit-for-bit.
 *
 * @param req Shot request, positions in m, depth in m from the net, lateral `targetSide` in world Z.
 * @returns Launch velocity in m/s with flight summary.
 */
export function solveShot(req: ShotRequest): ShotSolution {
  const dtS = req.dtS !== undefined && Number.isFinite(req.dtS) && req.dtS > 0 ? req.dtS : DT;
  const vt =
    req.vt !== undefined && Number.isFinite(req.vt) && req.vt > 0 ? req.vt : SHUTTLE_TERMINAL_VELOCITY;
  const targetSide = req.targetSide ?? 0;
  const facing = req.facing;
  const { contact } = req;
  const finiteInput =
    Number.isFinite(contact.x) &&
    Number.isFinite(contact.y) &&
    Number.isFinite(contact.z) &&
    Number.isFinite(req.targetDepth) &&
    Number.isFinite(targetSide);
  if (!finiteInput) {
    const zero: Vec3 = { x: 0, y: 0, z: 0 };
    return {
      v0: zero,
      speed: 0,
      elevationDeg: 0,
      flight: simulateFlight({ x: 0, y: 0, z: 0 }, zero, { collideNet: false, dt: dtS, vt }),
      adjusted: false,
      targetDepth: 0,
      solved: false,
    };
  }

  setProbeVt(vt);
  const xLocal = contact.x * facing;
  const cand = pickCandidate(req, xLocal, contact.y, contact.z, targetSide, dtS);
  const angleRad = cand.angleDeg * DEG_TO_RAD;

  let v0: Vec3;
  if (contact.z === 0 && targetSide === 0) {
    // Exact Phase 3 path preserved bit-for-bit when contact and target lie on z = 0 (GAME_SPEC §15.6).
    v0 = {
      x: cand.speed * Math.cos(angleRad) * facing,
      y: cand.speed * Math.sin(angleRad),
      z: 0,
    };
  } else {
    const dx = cand.depth - xLocal;
    const dz = targetSide - contact.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const ux = dist > 1e-9 ? dx / dist : 1;
    const uz = dist > 1e-9 ? dz / dist : 0;
    const horiz = cand.speed * Math.cos(angleRad);
    v0 = {
      x: horiz * ux * facing,
      y: cand.speed * Math.sin(angleRad),
      z: horiz * uz,
    };
  }

  const flight = simulateFlight(contact, v0, { collideNet: false, dt: dtS, vt });
  const netOk =
    !req.assist ||
    req.params.solveMode === 'TWO_POINT' ||
    (flight.netCross !== null &&
      flight.netCross.y >= NET_HEIGHT_CENTER + req.params.minNetClearance);
  return {
    v0,
    speed: cand.speed,
    elevationDeg: cand.angleDeg,
    flight,
    adjusted: cand.adjusted,
    targetDepth: cand.depth,
    solved: cand.status === 'OK' && cand.netOk && netOk,
  };
}
