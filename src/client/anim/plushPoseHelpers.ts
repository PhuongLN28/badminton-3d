import {
  ANIM_EAR_CELEBRATE_CYCLE_S,
  ANIM_EAR_WIGGLE_CYCLE_S,
  ANIM_SWING_CONTACT_TIME_S,
  ANIM_SWING_TOTAL_S,
  RACKET_HANDLE_LENGTH_M,
  RACKET_HEAD_HEIGHT_M,
  SWING_ACTIVE,
  SWING_WINDUP,
} from '@shared/config';
import type { CharacterId, Vec3 } from '@shared/types';
import type { RigDimensions } from '../render/characters/rigTypes';
import type { EarAnimState, RigPose } from './types';

export const PLUSH_T_WINDUP = 0.05;
export const PLUSH_T_CONTACT = ANIM_SWING_CONTACT_TIME_S;
export const PLUSH_T_FOLLOW = 0.28;
export const PLUSH_T_END = ANIM_SWING_TOTAL_S;

/**
 * Effective ACTIVE center time (s) from swing start for a given `swingWindupS`.
 * Defaults to `ANIM_SWING_CONTACT_TIME_S` (`0.14 s`) when `swingWindupS === SWING_WINDUP` (`0.05 s`).
 */
export function getEffectiveSwingContactTimeS(swingWindupS: number = SWING_WINDUP): number {
  return swingWindupS === SWING_WINDUP ? PLUSH_T_CONTACT : swingWindupS + SWING_ACTIVE * 0.5;
}

/**
 * Piecewise-linearly time-warp elapsed simulation swing time `swingTimeS` so that
 * `[0, effectiveContactS] -> [0, PLUSH_T_CONTACT]` and `[effectiveContactS, effectiveEndS] -> [PLUSH_T_CONTACT, PLUSH_T_END]`.
 * Preserves exact identity when `swingWindupS === SWING_WINDUP`.
 */
export function mapSwingAnimTimeS(
  swingTimeS: number,
  swingWindupS: number = SWING_WINDUP,
): number {
  if (!Number.isFinite(swingTimeS) || swingWindupS === SWING_WINDUP) {
    return swingTimeS;
  }
  if (swingTimeS <= 0) {
    return 0;
  }
  const effectiveContactS = getEffectiveSwingContactTimeS(swingWindupS);
  const deltaWindupS = swingWindupS - SWING_WINDUP;
  const effectiveEndS = Math.max(effectiveContactS + 0.01, PLUSH_T_END + deltaWindupS);
  if (swingTimeS <= effectiveContactS) {
    return (swingTimeS / effectiveContactS) * PLUSH_T_CONTACT;
  }
  const postDurS = effectiveEndS - effectiveContactS;
  const frac = postDurS > 0 ? Math.min(1, (swingTimeS - effectiveContactS) / postDurS) : 1;
  return PLUSH_T_CONTACT + frac * (PLUSH_T_END - PLUSH_T_CONTACT);
}

/** Construct a full `RigPose` with chibi plush default arm/leg neutral angles. */
export function plushPose(partial: Partial<RigPose>): RigPose {
  return {
    hipOffsetY: partial.hipOffsetY ?? 0,
    torsoLeanZ: partial.torsoLeanZ ?? 0,
    torsoTwistY: partial.torsoTwistY ?? 0,
    headPitchZ: partial.headPitchZ ?? 0,
    leftShoulderZ: partial.leftShoulderZ ?? 0.22,
    leftShoulderX: partial.leftShoulderX ?? -0.14,
    leftElbowZ: partial.leftElbowZ ?? 0.45,
    rightShoulderZ: partial.rightShoulderZ ?? 0.3,
    rightShoulderX: partial.rightShoulderX ?? 0.14,
    rightElbowZ: partial.rightElbowZ ?? 0.72,
    wristZ: partial.wristZ ?? 0.28,
    leftHipZ: partial.leftHipZ ?? 0.14,
    leftKneeZ: partial.leftKneeZ ?? -0.24,
    rightHipZ: partial.rightHipZ ?? -0.14,
    rightKneeZ: partial.rightKneeZ ?? -0.24,
    leftEarZ: partial.leftEarZ ?? 0,
    leftEarX: partial.leftEarX ?? 0,
    rightEarZ: partial.rightEarZ ?? 0,
    rightEarX: partial.rightEarX ?? 0,
  };
}

/** Scratch target returned by `evaluateEarTargetOut` without allocating. */
export interface EarTargetAngles {
  leftEarZ: number;
  leftEarX: number;
  rightEarZ: number;
  rightEarX: number;
}

/**
 * Compute target ear joint angles (rad) for the independent ear channel (`GAME_SPEC §15.14`), zero allocations.
 */
export function evaluateEarTargetOut(
  earState: EarAnimState,
  elapsedS: number,
  character: CharacterId | null | undefined,
  isCelebrateEars: boolean,
  out: EarTargetAngles,
): void {
  const isRabbit = character === 'lan';
  if (isCelebrateEars) {
    const phase = (elapsedS / ANIM_EAR_CELEBRATE_CYCLE_S) * Math.PI * 2;
    const wave = Math.sin(phase);
    out.leftEarZ = 0.12 * wave;
    out.rightEarZ = -0.12 * wave;
    out.leftEarX = -(isRabbit ? 0.22 : 0.1) + 0.18 * Math.cos(phase);
    out.rightEarX = (isRabbit ? 0.22 : 0.1) + 0.18 * Math.cos(phase);
    return;
  }
  if (earState === 'ears_up') {
    out.leftEarZ = 0.08;
    out.rightEarZ = 0.08;
    out.leftEarX = isRabbit ? -0.06 : -0.04;
    out.rightEarX = isRabbit ? 0.06 : 0.04;
    return;
  }
  if (earState === 'ears_down') {
    out.leftEarZ = isRabbit ? -0.62 : -0.25;
    out.rightEarZ = isRabbit ? -0.62 : -0.25;
    out.leftEarX = isRabbit ? -0.35 : -0.14;
    out.rightEarX = isRabbit ? 0.35 : 0.14;
    return;
  }
  // ears_idle: gentle alternating plush ear wiggle
  const phase = (elapsedS / ANIM_EAR_WIGGLE_CYCLE_S) * Math.PI * 2;
  const s = Math.sin(phase);
  out.leftEarZ = (isRabbit ? 0.1 : 0.04) * s;
  out.rightEarZ = (isRabbit ? -0.1 : -0.04) * s;
  out.leftEarX = (isRabbit ? -0.08 : -0.04) + 0.05 * Math.cos(phase);
  out.rightEarX = (isRabbit ? 0.08 : 0.04) - 0.05 * Math.cos(phase);
}

/**
 * Blend subtle forehand/backhand lateral reach onto a swing pose based on shuttle Z offset relative to facing
 * (`+` = right/forehand, `-` = left/backhand, GAME_SPEC §15.8). Zero allocations.
 */
export function applyLateralReachOut(
  poseOut: RigPose,
  swingTimeS: number | null,
  shuttleRelRightM: number | undefined,
): void {
  if (
    swingTimeS === null ||
    shuttleRelRightM === undefined ||
    !Number.isFinite(shuttleRelRightM)
  ) {
    return;
  }
  const env = Math.max(0, 1 - Math.abs(swingTimeS - PLUSH_T_CONTACT) / Math.max(0.05, PLUSH_T_CONTACT));
  const clamped = Math.max(-0.8, Math.min(0.8, shuttleRelRightM));
  poseOut.torsoTwistY -= clamped * 0.35 * env;
  poseOut.rightShoulderX += clamped * 0.25 * env;
}

function rotateX(v: Vec3, a: number): void {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const y = v.y * c - v.z * s;
  const z = v.y * s + v.z * c;
  v.y = y;
  v.z = z;
}

function rotateY(v: Vec3, a: number): void {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = v.x * c + v.z * s;
  const z = -v.x * s + v.z * c;
  v.x = x;
  v.z = z;
}

function rotateZ(v: Vec3, a: number): void {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = v.x * c - v.y * s;
  const y = v.x * s + v.y * c;
  v.x = x;
  v.y = y;
}

/**
 * Forward kinematics of the racket head center in local player space (`+X` forward, `+Y` up)
 * for any articulated `RigDimensions` (`bear.ts`, `rabbit.ts`, `stickFigure.ts`). Zero allocations.
 */
export function computeRacketHeadForRigOut(
  poseVal: Readonly<RigPose>,
  dims: Readonly<RigDimensions>,
  out: Vec3,
): void {
  out.x = 0;
  out.y = -(RACKET_HANDLE_LENGTH_M + RACKET_HEAD_HEIGHT_M * 0.5);
  out.z = 0;

  rotateZ(out, poseVal.wristZ);
  out.y -= dims.forearmLengthM;

  rotateZ(out, poseVal.rightElbowZ);
  out.y -= dims.upperArmLengthM;

  rotateZ(out, poseVal.rightShoulderZ);
  rotateX(out, poseVal.rightShoulderX);
  out.y += dims.shoulderOffsetYM;
  out.z += dims.shoulderOffsetZM;

  rotateZ(out, poseVal.torsoLeanZ);
  rotateY(out, poseVal.torsoTwistY);

  out.y += dims.hipHeightM + poseVal.hipOffsetY;
}
