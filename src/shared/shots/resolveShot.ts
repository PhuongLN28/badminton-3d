import { JUMP_SMASH_SPEED_MULT, KMH_PER_MS, SHUTTLE_TERMINAL_VELOCITY } from '../config';
import type { SeededRng } from '../math/rng';
import { length } from '../math/vec3';
import { simulateFlight, type FlightResult } from '../physics/flight';
import type {
  AimDirection,
  PlayerIndex,
  ReadonlyVec3,
  ShotParams,
  ShotType,
  SimEvent,
  SwingKind,
  TimingGrade,
  Vec3,
} from '../types';
import { solveShot, type ShotSolution } from './shotSolver';
import { getShotParams } from './shotTypes';
import {
  aimServeTargetSide,
  aimTargetDepth,
  aimTargetSide,
  gaussIrwinHall,
  getTimingParams,
  timingSpeedFactor,
} from './timing';

const DEG_TO_RAD = Math.PI / 180;

/** Inputs of `resolveShot`: everything the hit decided before the launch velocity is computed. */
export interface ShotContext {
  /** Shot type chosen by `classifyShot`. */
  shot: ShotType;
  /** Swing kind of the swing that made contact. */
  swingKind: SwingKind;
  /** Racket contact point (m). */
  contact: ReadonlyVec3;
  /** Hitting direction along x: +1 for P1, -1 for P2. */
  facing: 1 | -1;
  /** True when the hitter is in the air at contact (jump smash). */
  airborne: boolean;
  /** Aim captured at the swing press (-1 deeper, 0 neutral, +1 shorter). */
  aim: AimDirection;
  /** Lateral aim captured at the swing press (-1 hitter's left, 0 neutral, +1 hitter's right). */
  aimSide?: AimDirection;
  /** Own-half Z sign (+1 or -1) when serving, so serves target the legal diagonal service box. */
  serveServerSide?: 1 | -1;
  /** Active shuttle terminal velocity (m/s), defaults to `SHUTTLE_TERMINAL_VELOCITY`. */
  vt?: number;
  /** Power stat speed multiplier for SMASH and post-solve DRIVE (dimensionless, defaults to 1). */
  powerSpeedMult?: number;
  /** Extra SMASH speed multiplier from Fun-mode Cầu Lửa (dimensionless, applied after all other multipliers). */
  smashExtraSpeedMult?: number;
  /** Control stat multiplier applied to timing error sigmas (dimensionless, defaults to 1). */
  controlSigmaMult?: number;
  /** Timing grade of the contact. */
  grade: TimingGrade;
  /** Seeded RNG; every shot draws exactly 16 uniforms (4 normal samples), also for PERFECT. */
  rng: SeededRng;
  /** Simulation step the trial flights use (s). */
  dtS: number;
}

/** Result of `resolveShot`. */
export interface ShotOutcome {
  /** Launch velocity (m/s), after timing noise and speed factor. */
  v0: Vec3;
  /** Launch speed `|v0|` (m/s). */
  speed: number;
  /** Launch elevation above horizontal (deg), after timing noise. */
  elevationDeg: number;
  /** Ideal landing depth: after aim, clamping and assist, before timing noise (m from the net). */
  targetDepth: number;
  /** Landing depth aimed at after the timing noise was added (m from the net). */
  noisyTargetDepth: number;
  /** Ideal lateral Z coordinate before timing noise (m). */
  targetSide: number;
  /** Lateral Z coordinate aimed at after timing noise was added (m). */
  noisyTargetSide: number;
  /** True when the assist changed the angle or target of the ideal shot. */
  adjusted: boolean;
  /** True when the final solve reached its landing target within tolerance. */
  solved: boolean;
  /** Free flight (no net collision) of the final `v0`. */
  flight: FlightResult;
}

/** Speed-based modes scale the fixed speed before solving; the other modes scale `v0` after it. */
function scaledSpeedParams(params: ShotParams, speedMult: number): ShotParams {
  return params.solveMode === 'FIXED_SPEED'
    ? { ...params, speed: params.speed * speedMult }
    : params;
}

/** Shot parameters for the noisy re-solve: the noise terms that are solver inputs in that mode (D-013). */
function noisyParams(
  ideal: ShotParams,
  idealElevationDeg: number,
  angleNoiseDeg: number,
  clearanceNoiseM: number,
): ShotParams {
  switch (ideal.solveMode) {
    case 'FIXED_ELEV':
      return { ...ideal, elevationDeg: idealElevationDeg + angleNoiseDeg };
    case 'FIXED_SPEED':
      return ideal;
    case 'TWO_POINT':
      return { ...ideal, clearance: ideal.clearance + clearanceNoiseM };
  }
}

/**
 * Turn a racket contact into a 3D launch velocity, per GAME_SPEC §5.5–§5.7, §15.6–§15.7 and D-011..D-013.
 * Draws 4 normal samples per shot (16 uniforms): depth, lateral side, elevation angle, and net clearance.
 */
export function resolveShot(ctx: ShotContext): ShotOutcome {
  const baseParams = getShotParams(ctx.shot);
  const timing = getTimingParams(ctx.grade);
  const vt = ctx.vt ?? SHUTTLE_TERMINAL_VELOCITY;

  const jumpMult = ctx.shot === 'SMASH' && ctx.airborne ? JUMP_SMASH_SPEED_MULT : 1;
  const powerMult =
    (ctx.shot === 'SMASH' || ctx.shot === 'DRIVE') &&
    ctx.powerSpeedMult !== undefined &&
    Number.isFinite(ctx.powerSpeedMult) &&
    ctx.powerSpeedMult > 0
      ? ctx.powerSpeedMult
      : 1;
  const baseSpeedMult =
    powerMult === 1
      ? jumpMult * timingSpeedFactor(ctx.grade, ctx.shot)
      : jumpMult * powerMult * timingSpeedFactor(ctx.grade, ctx.shot);
  const extraSmashMult =
    ctx.shot === 'SMASH' &&
    ctx.smashExtraSpeedMult !== undefined &&
    Number.isFinite(ctx.smashExtraSpeedMult) &&
    ctx.smashExtraSpeedMult > 0
      ? ctx.smashExtraSpeedMult
      : 1;
  const speedMult = extraSmashMult === 1 ? baseSpeedMult : baseSpeedMult * extraSmashMult;
  const scalesBeforeSolve = baseParams.solveMode === 'FIXED_SPEED';
  const idealParams = scaledSpeedParams(baseParams, speedMult);
  const postSolveFactor = scalesBeforeSolve ? 1 : speedMult;

  const aimSide = ctx.aimSide ?? 0;
  const isServeShot = ctx.shot === 'HIGH_SERVE' || ctx.shot === 'LOW_SERVE';
  const targetSide =
    isServeShot && ctx.serveServerSide !== undefined
      ? aimServeTargetSide(ctx.serveServerSide, ctx.facing, aimSide)
      : aimTargetSide(ctx.facing, aimSide);

  const ideal = solveShot({
    shot: ctx.shot,
    contact: ctx.contact,
    facing: ctx.facing,
    targetDepth: aimTargetDepth(ctx.shot, baseParams.defaultDepth, ctx.aim),
    targetSide,
    params: idealParams,
    assist: true,
    dtS: ctx.dtS,
    vt,
  });

  // Exactly four normal samples per shot (16 uniforms) per GAME_SPEC §15.7.
  const sigmaMult =
    ctx.controlSigmaMult !== undefined &&
    Number.isFinite(ctx.controlSigmaMult) &&
    ctx.controlSigmaMult >= 0
      ? ctx.controlSigmaMult
      : 1;
  const targetSigmaM = sigmaMult === 1 ? timing.targetSigmaM : timing.targetSigmaM * sigmaMult;
  const angleSigmaDeg = sigmaMult === 1 ? timing.angleSigmaDeg : timing.angleSigmaDeg * sigmaMult;
  const clearanceSigmaM =
    sigmaMult === 1 ? timing.clearanceSigmaM : timing.clearanceSigmaM * sigmaMult;
  const targetNoiseM = targetSigmaM * gaussIrwinHall(ctx.rng);
  const sideNoiseM = targetSigmaM * gaussIrwinHall(ctx.rng);
  const angleNoiseDeg = angleSigmaDeg * gaussIrwinHall(ctx.rng);
  const clearanceNoiseM = clearanceSigmaM * gaussIrwinHall(ctx.rng);
  const noisyTargetDepth = ideal.targetDepth + targetNoiseM;
  const noisyTargetSide = targetSide + sideNoiseM;
  const hasNoise =
    targetNoiseM !== 0 || sideNoiseM !== 0 || angleNoiseDeg !== 0 || clearanceNoiseM !== 0;

  let solution: ShotSolution = ideal;
  let rotationDeg = 0;
  if (hasNoise) {
    const params = noisyParams(idealParams, ideal.elevationDeg, angleNoiseDeg, clearanceNoiseM);
    solution = solveShot({
      shot: ctx.shot,
      contact: ctx.contact,
      facing: ctx.facing,
      targetDepth: noisyTargetDepth,
      targetSide: noisyTargetSide,
      params,
      assist: false,
      dtS: ctx.dtS,
      vt,
    });
    rotationDeg = params.solveMode === 'FIXED_SPEED' ? angleNoiseDeg : 0;
  }

  const v0: Vec3 = { x: solution.v0.x, y: solution.v0.y, z: solution.v0.z };
  if (rotationDeg !== 0) {
    const rad = rotationDeg * DEG_TO_RAD;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    if (v0.z === 0) {
      // Exact 2D rotation preserved for z = 0 flights.
      const forward = v0.x * ctx.facing;
      v0.x = (forward * c - v0.y * s) * ctx.facing;
      v0.y = forward * s + v0.y * c;
    } else {
      // Rotate elevation inside the 3D vertical launch plane preserving total speed and horizontal azimuth.
      const horiz = Math.sqrt(v0.x * v0.x + v0.z * v0.z);
      if (horiz > 1e-9) {
        const ux = v0.x / horiz;
        const uz = v0.z / horiz;
        const newHoriz = horiz * c - v0.y * s;
        v0.y = horiz * s + v0.y * c;
        v0.x = newHoriz * ux;
        v0.z = newHoriz * uz;
      }
    }
  }
  if (postSolveFactor !== 1) {
    v0.x *= postSolveFactor;
    v0.y *= postSolveFactor;
    v0.z *= postSolveFactor;
  }
  const changed = rotationDeg !== 0 || postSolveFactor !== 1;

  return {
    v0,
    speed: changed ? length(v0) : solution.speed,
    elevationDeg: solution.elevationDeg + rotationDeg,
    targetDepth: ideal.targetDepth,
    noisyTargetDepth,
    targetSide,
    noisyTargetSide,
    adjusted: ideal.adjusted,
    solved: solution.solved,
    flight: changed
      ? simulateFlight(ctx.contact, v0, { collideNet: false, dt: ctx.dtS, vt })
      : solution.flight,
  };
}

/**
 * Build the `hit` event of GAME_SPEC §5.8 (plus `timingOffsetS`, D-018). `speedKmh = |v0| * KMH_PER_MS`.
 */
export function buildHitEvent(
  tick: number,
  hitter: PlayerIndex,
  ctx: ShotContext,
  outcome: ShotOutcome,
  timingOffsetS: number,
): Extract<SimEvent, { type: 'hit' }> {
  return {
    type: 'hit',
    tick,
    hitter,
    shot: ctx.shot,
    swing: ctx.swingKind,
    timing: ctx.grade,
    contact: { x: ctx.contact.x, y: ctx.contact.y, z: ctx.contact.z },
    v0: { x: outcome.v0.x, y: outcome.v0.y, z: outcome.v0.z },
    speedKmh: length(outcome.v0) * KMH_PER_MS,
    targetDepth: outcome.targetDepth,
    adjusted: outcome.adjusted,
    timingOffsetS,
  };
}
