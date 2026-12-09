import {
  AI_DIFFICULTY_PARAMS,
  AI_OVERHEAD_FAR_M,
  AI_SHOT_WEIGHTS,
  NET_SHOT_MAX_HITTER_DIST,
  SHOT_PARAMS,
  SMASH_MIN_CONTACT_Y,
} from '../config';
import type { SeededRng } from '../math/rng';
import { aimServeTargetSide, aimTargetDepth, aimTargetSide } from '../shots/timing';
import type {
  AiDifficultyParams,
  AimDirection,
  DifficultyPreset,
  PressedSwingButton,
  ShotType,
} from '../types';
import type { AiSwingKind } from './types';

const AIM_DIRECTIONS: readonly [AimDirection, AimDirection, AimDirection] = [-1, 0, 1];

const SHOT_TO_SWING_BUTTON: Readonly<Record<ShotType, PressedSwingButton>> = {
  CLEAR: 'high',
  LIFT: 'high',
  HIGH_SERVE: 'high',
  SMASH: 'high',
  DRIVE: 'high',
  DROP: 'soft',
  BLOCK: 'soft',
  NET_SHOT: 'soft',
  LOW_SERVE: 'soft',
};

function getBaseShotWeights(
  kind: AiSwingKind,
  absX: number,
  willJump = false,
): Partial<Record<ShotType, number>> {
  const distM = Math.abs(absX);
  switch (kind) {
    case 'overhead':
      if (willJump) return AI_SHOT_WEIGHTS.overheadJump;
      return distM > AI_OVERHEAD_FAR_M
        ? AI_SHOT_WEIGHTS.overheadStandFar
        : AI_SHOT_WEIGHTS.overheadStandNear;
    case 'mid':
      return AI_SHOT_WEIGHTS.mid;
    case 'underhand':
      return distM <= NET_SHOT_MAX_HITTER_DIST
        ? AI_SHOT_WEIGHTS.underhandNear
        : AI_SHOT_WEIGHTS.underhandFar;
  }
}

/**
 * Return the behavioral parameter preset for an AI difficulty level, per GAME_SPEC §8.4.
 * @param difficulty difficulty preset ('easy' | 'normal' | 'hard')
 */
export function getDifficultyParams(difficulty: DifficultyPreset): Readonly<AiDifficultyParams> {
  return AI_DIFFICULTY_PARAMS[difficulty];
}

/**
 * Compute normalized shot selection probabilities (dimensionless, summing to 1) for a contact situation,
 * per GAME_SPEC §8.3. Applies `smashWeightMult` to SMASH and suppresses SMASH below `SMASH_MIN_CONTACT_Y`.
 * @param kind swing kind ('overhead' | 'mid' | 'underhand')
 * @param absX distance of the contact from the net (m)
 * @param contactY height of the contact above the floor (m)
 * @param smashWeightMult difficulty multiplier applied to base SMASH weight (dimensionless)
 */
export function getNormalizedShotWeights(
  kind: AiSwingKind,
  absX: number,
  contactY: number,
  smashWeightMult: number,
  willJump = false,
): Partial<Record<ShotType, number>> {
  const baseWeights = getBaseShotWeights(kind, absX, willJump);
  const raw: Partial<Record<ShotType, number>> = {};
  let total = 0;

  for (const [shot, baseWeight] of Object.entries(baseWeights) as [
    ShotType,
    number | undefined,
  ][]) {
    if (baseWeight === undefined) continue;
    let weight = baseWeight;
    if (shot === 'SMASH') {
      weight =
        !willJump || contactY < SMASH_MIN_CONTACT_Y ? 0 : baseWeight * Math.max(0, smashWeightMult);
    }
    raw[shot] = weight;
    total += weight;
  }

  if (total <= 0) return raw;

  const normalized: Partial<Record<ShotType, number>> = {};
  for (const [shot, weight] of Object.entries(raw) as [ShotType, number | undefined][]) {
    if (weight === undefined) continue;
    normalized[shot] = weight / total;
  }
  return normalized;
}

/**
 * Sample a shot type using normalized situation weights and a deterministic RNG, per GAME_SPEC §15.10.
 * @param kind swing kind ('overhead' | 'mid' | 'underhand')
 * @param absX distance of the contact from the net (m)
 * @param contactY height of the contact above the floor (m)
 * @param smashWeightMult difficulty multiplier applied to base SMASH weight (dimensionless)
 * @param rng deterministic seeded RNG
 * @param willJump whether the hitter jumps (eligible for SMASH when contactY >= 2.2 m)
 */
export function chooseShotType(
  kind: AiSwingKind,
  absX: number,
  contactY: number,
  smashWeightMult: number,
  rng: SeededRng,
  willJump = false,
): ShotType {
  const weights = getNormalizedShotWeights(kind, absX, contactY, smashWeightMult, willJump);
  const roll = rng.next();
  let cumulative = 0;
  let lastPositive: ShotType | null = null;

  for (const [shot, weight] of Object.entries(weights) as [ShotType, number | undefined][]) {
    if (weight === undefined || weight <= 0) continue;
    lastPositive = shot;
    cumulative += weight;
    if (roll < cumulative) return shot;
  }

  return lastPositive ?? 'CLEAR';
}

/**
 * Map a target shot type to the corresponding player swing button, per GAME_SPEC §5.3.
 * @param shot target shot type
 */
export function shotToSwingButton(shot: ShotType): PressedSwingButton {
  return SHOT_TO_SWING_BUTTON[shot];
}

/**
 * Choose an aim direction (-1 deep, 0 neutral, +1 short) for a shot, per GAME_SPEC §8.3.
 * With probability `aimSmart`, picks the aim that maximizes landing distance from `opponentAbsX`;
 * otherwise picks uniformly from [-1, 0, 1].
 * @param shot planned shot type
 * @param opponentAbsX opponent distance from the net (m)
 * @param aimSmart probability of using smart aim (0..1)
 * @param rng deterministic seeded RNG
 */
export function chooseAim(
  shot: ShotType,
  opponentAbsX: number,
  aimSmart: number,
  rng: SeededRng,
): AimDirection {
  if (rng.next() < aimSmart) {
    const oppDistM = Math.abs(opponentAbsX);
    const baseDepthM = SHOT_PARAMS[shot].defaultDepth;
    let bestAim: AimDirection = AIM_DIRECTIONS[0];
    let bestDistM = -1;

    for (const aim of AIM_DIRECTIONS) {
      const depthM = aimTargetDepth(shot, baseDepthM, aim);
      const distM = Math.abs(depthM - oppDistM);
      if (distM > bestDistM) {
        bestDistM = distM;
        bestAim = aim;
      }
    }
    return bestAim;
  }

  return AIM_DIRECTIONS[rng.int(0, AIM_DIRECTIONS.length - 1)] ?? 0;
}

/**
 * Choose `(aim, aimSide)` maximizing 2D landing distance from `(opponentAbsX, opponentZ)`
 * with probability `aimSmart`, otherwise uniformly in `[-1, 0, 1]^2` (GAME_SPEC §15.10).
 * Writes into `out` without allocating. Pass `serveServerSide` when aiming a serve.
 */
export function chooseAim2D(
  shot: ShotType,
  opponentAbsX: number,
  opponentZ: number,
  hitterFacing: 1 | -1,
  aimSmart: number,
  rng: SeededRng,
  out: { aim: AimDirection; aimSide: AimDirection },
  serveServerSide?: 1 | -1,
): void {
  if (rng.next() < aimSmart) {
    const oppDistM = Math.abs(opponentAbsX);
    const baseDepthM = SHOT_PARAMS[shot].defaultDepth;
    let bestAim: AimDirection = AIM_DIRECTIONS[0];
    let bestAimSide: AimDirection = AIM_DIRECTIONS[0];
    let bestDistSq = -1;

    for (const aim of AIM_DIRECTIONS) {
      const depthM = aimTargetDepth(shot, baseDepthM, aim);
      const dx = depthM - oppDistM;
      for (const aimSide of AIM_DIRECTIONS) {
        const targetZ =
          serveServerSide !== undefined
            ? aimServeTargetSide(serveServerSide, hitterFacing, aimSide)
            : aimTargetSide(hitterFacing, aimSide);
        const dz = targetZ - opponentZ;
        const distSq = dx * dx + dz * dz;
        if (distSq > bestDistSq) {
          bestDistSq = distSq;
          bestAim = aim;
          bestAimSide = aimSide;
        }
      }
    }

    out.aim = bestAim;
    out.aimSide = bestAimSide;
    return;
  }

  out.aim = AIM_DIRECTIONS[rng.int(0, AIM_DIRECTIONS.length - 1)] ?? 0;
  out.aimSide = AIM_DIRECTIONS[rng.int(0, AIM_DIRECTIONS.length - 1)] ?? 0;
}
