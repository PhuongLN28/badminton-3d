import {
  ANIM_CELEBRATE_CYCLE_S,
  ANIM_IDLE_CYCLE_S,
  ANIM_RUN_CYCLE_S,
  ANIM_SWING_CONTACT_TIME_S,
  ANIM_SWING_TOTAL_S,
  RACKET_HANDLE_LENGTH_M,
  RACKET_HEAD_HEIGHT_M,
  RIG_FOREARM_LENGTH_M,
  RIG_HIP_HEIGHT_M,
  RIG_SHOULDER_OFFSET_Y_M,
  RIG_SHOULDER_OFFSET_Z_M,
  RIG_UPPER_ARM_LENGTH_M,
} from '@shared/config';
import type { Vec3 } from '@shared/types';
import type { AnimClip, PlayerAnimState, RigPose } from './types';

function pose(partial: Partial<RigPose>): RigPose {
  return {
    hipOffsetY: partial.hipOffsetY ?? 0,
    torsoLeanZ: partial.torsoLeanZ ?? 0,
    torsoTwistY: partial.torsoTwistY ?? 0,
    headPitchZ: partial.headPitchZ ?? 0,
    leftShoulderZ: partial.leftShoulderZ ?? 0.25,
    leftShoulderX: partial.leftShoulderX ?? 0,
    leftElbowZ: partial.leftElbowZ ?? 0.55,
    rightShoulderZ: partial.rightShoulderZ ?? 0.35,
    rightShoulderX: partial.rightShoulderX ?? 0,
    rightElbowZ: partial.rightElbowZ ?? 0.75,
    wristZ: partial.wristZ ?? 0.3,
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

/** Allocate a zero-initialized `RigPose` for reuse in controllers and tests. */
export function createZeroPose(): RigPose {
  return {
    hipOffsetY: 0,
    torsoLeanZ: 0,
    torsoTwistY: 0,
    headPitchZ: 0,
    leftShoulderZ: 0,
    leftShoulderX: 0,
    leftElbowZ: 0,
    rightShoulderZ: 0,
    rightShoulderX: 0,
    rightElbowZ: 0,
    wristZ: 0,
    leftHipZ: 0,
    leftKneeZ: 0,
    rightHipZ: 0,
    rightKneeZ: 0,
    leftEarZ: 0,
    leftEarX: 0,
    rightEarZ: 0,
    rightEarX: 0,
  };
}

/** Copy all fields of `src` into `dst` without allocating. */
export function copyPose(dst: RigPose, src: Readonly<RigPose>): void {
  dst.hipOffsetY = src.hipOffsetY;
  dst.torsoLeanZ = src.torsoLeanZ;
  dst.torsoTwistY = src.torsoTwistY;
  dst.headPitchZ = src.headPitchZ;
  dst.leftShoulderZ = src.leftShoulderZ;
  dst.leftShoulderX = src.leftShoulderX;
  dst.leftElbowZ = src.leftElbowZ;
  dst.rightShoulderZ = src.rightShoulderZ;
  dst.rightShoulderX = src.rightShoulderX;
  dst.rightElbowZ = src.rightElbowZ;
  dst.wristZ = src.wristZ;
  dst.leftHipZ = src.leftHipZ;
  dst.leftKneeZ = src.leftKneeZ;
  dst.rightHipZ = src.rightHipZ;
  dst.rightKneeZ = src.rightKneeZ;
  dst.leftEarZ = src.leftEarZ;
  dst.leftEarX = src.leftEarX;
  dst.rightEarZ = src.rightEarZ;
  dst.rightEarX = src.rightEarX;
}

/** Linearly blend `a` and `b` at factor `t` in `[0, 1]` into `out` without allocating. */
export function blendPoseOut(
  a: Readonly<RigPose>,
  b: Readonly<RigPose>,
  t: number,
  out: RigPose,
): void {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  out.hipOffsetY = a.hipOffsetY + (b.hipOffsetY - a.hipOffsetY) * u;
  out.torsoLeanZ = a.torsoLeanZ + (b.torsoLeanZ - a.torsoLeanZ) * u;
  out.torsoTwistY = a.torsoTwistY + (b.torsoTwistY - a.torsoTwistY) * u;
  out.headPitchZ = a.headPitchZ + (b.headPitchZ - a.headPitchZ) * u;
  out.leftShoulderZ = a.leftShoulderZ + (b.leftShoulderZ - a.leftShoulderZ) * u;
  out.leftShoulderX = a.leftShoulderX + (b.leftShoulderX - a.leftShoulderX) * u;
  out.leftElbowZ = a.leftElbowZ + (b.leftElbowZ - a.leftElbowZ) * u;
  out.rightShoulderZ = a.rightShoulderZ + (b.rightShoulderZ - a.rightShoulderZ) * u;
  out.rightShoulderX = a.rightShoulderX + (b.rightShoulderX - a.rightShoulderX) * u;
  out.rightElbowZ = a.rightElbowZ + (b.rightElbowZ - a.rightElbowZ) * u;
  out.wristZ = a.wristZ + (b.wristZ - a.wristZ) * u;
  out.leftHipZ = a.leftHipZ + (b.leftHipZ - a.leftHipZ) * u;
  out.leftKneeZ = a.leftKneeZ + (b.leftKneeZ - a.leftKneeZ) * u;
  out.rightHipZ = a.rightHipZ + (b.rightHipZ - a.rightHipZ) * u;
  out.rightKneeZ = a.rightKneeZ + (b.rightKneeZ - a.rightKneeZ) * u;
  out.leftEarZ = a.leftEarZ + (b.leftEarZ - a.leftEarZ) * u;
  out.leftEarX = a.leftEarX + (b.leftEarX - a.leftEarX) * u;
  out.rightEarZ = a.rightEarZ + (b.rightEarZ - a.rightEarZ) * u;
  out.rightEarX = a.rightEarX + (b.rightEarX - a.rightEarX) * u;
}

const READY_BASE = pose({
  hipOffsetY: -0.04,
  torsoLeanZ: -0.1,
  torsoTwistY: 0.08,
  leftShoulderZ: 0.35,
  leftElbowZ: 0.75,
  rightShoulderZ: 0.45,
  rightElbowZ: 0.9,
  wristZ: 0.35,
});

const IDLE_BREATHE_UP = pose({
  ...READY_BASE,
  hipOffsetY: -0.02,
  torsoLeanZ: -0.07,
  leftShoulderZ: 0.4,
  rightShoulderZ: 0.5,
});

const RUN_FWD_A = pose({
  hipOffsetY: -0.07,
  torsoLeanZ: -0.22,
  torsoTwistY: 0.14,
  leftShoulderZ: -0.45,
  leftElbowZ: 1.0,
  rightShoulderZ: 0.75,
  rightElbowZ: 0.95,
  wristZ: 0.3,
  leftHipZ: 0.65,
  leftKneeZ: -0.42,
  rightHipZ: -0.58,
  rightKneeZ: -0.85,
});

const RUN_FWD_MID = pose({
  hipOffsetY: -0.03,
  torsoLeanZ: -0.18,
  torsoTwistY: 0,
  leftShoulderZ: 0.15,
  leftElbowZ: 0.9,
  rightShoulderZ: 0.25,
  rightElbowZ: 1.0,
  wristZ: 0.3,
  leftHipZ: 0.05,
  leftKneeZ: -0.22,
  rightHipZ: 0.05,
  rightKneeZ: -0.45,
});

const RUN_FWD_B = pose({
  hipOffsetY: -0.07,
  torsoLeanZ: -0.22,
  torsoTwistY: -0.14,
  leftShoulderZ: 0.65,
  leftElbowZ: 0.95,
  rightShoulderZ: -0.2,
  rightElbowZ: 1.05,
  wristZ: 0.35,
  leftHipZ: -0.58,
  leftKneeZ: -0.85,
  rightHipZ: 0.65,
  rightKneeZ: -0.42,
});

const RUN_BACK_A = pose({
  hipOffsetY: -0.06,
  torsoLeanZ: 0.06,
  torsoTwistY: -0.1,
  leftShoulderZ: 0.5,
  leftElbowZ: 0.85,
  rightShoulderZ: 0.35,
  rightElbowZ: 1.05,
  wristZ: 0.35,
  leftHipZ: -0.45,
  leftKneeZ: -0.4,
  rightHipZ: 0.45,
  rightKneeZ: -0.65,
});

const RUN_BACK_B = pose({
  hipOffsetY: -0.06,
  torsoLeanZ: 0.06,
  torsoTwistY: 0.1,
  leftShoulderZ: 0.2,
  leftElbowZ: 0.85,
  rightShoulderZ: 0.6,
  rightElbowZ: 1.0,
  wristZ: 0.35,
  leftHipZ: 0.45,
  leftKneeZ: -0.65,
  rightHipZ: -0.45,
  rightKneeZ: -0.4,
});

const RUN_SIDE_RIGHT_A = pose({
  hipOffsetY: -0.08,
  torsoLeanZ: -0.14,
  torsoTwistY: -0.42,
  leftShoulderZ: 0.45,
  leftShoulderX: -0.25,
  leftElbowZ: 0.9,
  rightShoulderZ: 0.4,
  rightShoulderX: 0.28,
  rightElbowZ: 0.85,
  wristZ: 0.3,
  leftHipZ: 0.36,
  leftKneeZ: -0.48,
  rightHipZ: -0.36,
  rightKneeZ: -0.42,
});

const RUN_SIDE_RIGHT_B = pose({
  hipOffsetY: -0.05,
  torsoLeanZ: -0.1,
  torsoTwistY: -0.22,
  leftShoulderZ: 0.2,
  leftShoulderX: -0.12,
  leftElbowZ: 0.85,
  rightShoulderZ: 0.55,
  rightShoulderX: 0.14,
  rightElbowZ: 0.9,
  wristZ: 0.3,
  leftHipZ: -0.18,
  leftKneeZ: -0.35,
  rightHipZ: 0.24,
  rightKneeZ: -0.58,
});

const RUN_SIDE_LEFT_A = pose({
  hipOffsetY: -0.08,
  torsoLeanZ: -0.14,
  torsoTwistY: 0.42,
  leftShoulderZ: 0.4,
  leftShoulderX: -0.28,
  leftElbowZ: 0.85,
  rightShoulderZ: 0.45,
  rightShoulderX: 0.22,
  rightElbowZ: 0.9,
  wristZ: 0.3,
  leftHipZ: -0.36,
  leftKneeZ: -0.42,
  rightHipZ: 0.36,
  rightKneeZ: -0.48,
});

const RUN_SIDE_LEFT_B = pose({
  hipOffsetY: -0.05,
  torsoLeanZ: -0.1,
  torsoTwistY: 0.22,
  leftShoulderZ: 0.55,
  leftShoulderX: -0.14,
  leftElbowZ: 0.9,
  rightShoulderZ: 0.2,
  rightShoulderX: 0.12,
  rightElbowZ: 0.85,
  wristZ: 0.3,
  leftHipZ: 0.24,
  leftKneeZ: -0.58,
  rightHipZ: -0.18,
  rightKneeZ: -0.35,
});

const JUMP_POSE = pose({
  hipOffsetY: 0.04,
  torsoLeanZ: 0.08,
  torsoTwistY: 0.12,
  leftShoulderZ: 1.2,
  leftElbowZ: 0.6,
  rightShoulderZ: 2.35,
  rightElbowZ: 0.85,
  wristZ: 0.15,
  leftHipZ: 0.42,
  leftKneeZ: -0.95,
  rightHipZ: 0.2,
  rightKneeZ: -0.85,
});

// Swing clips share total duration 0.50 s and contact time 0.15 s (center of ACTIVE).
const T_WINDUP = 0.05;
const T_CONTACT = ANIM_SWING_CONTACT_TIME_S;
const T_FOLLOW = 0.28;
const T_END = ANIM_SWING_TOTAL_S;

const OVERHEAD_CONTACT = pose({
  hipOffsetY: 0,
  torsoLeanZ: -0.05,
  torsoTwistY: 0.1,
  headPitchZ: 0.18,
  leftShoulderZ: 0.65,
  leftElbowZ: 0.85,
  rightShoulderZ: 2.85,
  rightShoulderX: 0.12,
  rightElbowZ: 0.15,
  wristZ: -0.05,
  leftHipZ: 0.2,
  leftKneeZ: -0.18,
  rightHipZ: -0.18,
  rightKneeZ: -0.22,
});

const MID_CONTACT = pose({
  hipOffsetY: -0.05,
  torsoLeanZ: -0.15,
  torsoTwistY: 0.25,
  leftShoulderZ: -0.2,
  leftElbowZ: 0.8,
  rightShoulderZ: 0.3,
  rightShoulderX: 0.15,
  rightElbowZ: 1.9,
  wristZ: 0.15,
  leftHipZ: 0.3,
  leftKneeZ: -0.42,
  rightHipZ: -0.22,
  rightKneeZ: -0.32,
});

const UNDERHAND_CONTACT = pose({
  hipOffsetY: -0.22,
  torsoLeanZ: -0.35,
  torsoTwistY: 0.1,
  headPitchZ: 0.15,
  leftShoulderZ: -0.35,
  leftElbowZ: 0.6,
  rightShoulderZ: 0.4,
  rightShoulderX: 0.14,
  rightElbowZ: 0.55,
  wristZ: 0.55,
  leftHipZ: 0.72,
  leftKneeZ: -0.88,
  rightHipZ: -0.62,
  rightKneeZ: -0.52,
});

const LUNGE_CONTACT = pose({
  hipOffsetY: -0.3,
  torsoLeanZ: -0.48,
  torsoTwistY: 0.16,
  headPitchZ: 0.22,
  leftShoulderZ: -0.55,
  leftElbowZ: 0.55,
  rightShoulderZ: 0.52,
  rightShoulderX: 0.12,
  rightElbowZ: 0.42,
  wristZ: 0.5,
  leftHipZ: -0.78,
  leftKneeZ: -0.45,
  rightHipZ: 0.92,
  rightKneeZ: -1.1,
});

const SERVE_CONTACT = pose({
  hipOffsetY: -0.06,
  torsoLeanZ: -0.12,
  torsoTwistY: 0.15,
  leftShoulderZ: 0.55,
  leftElbowZ: 0.45,
  rightShoulderZ: -0.45,
  rightShoulderX: 0.18,
  rightElbowZ: 1.55,
  wristZ: 0.45,
  leftHipZ: 0.26,
  leftKneeZ: -0.32,
  rightHipZ: -0.26,
  rightKneeZ: -0.24,
});

/** Registry of all 10 procedural animation clips, keyed by `PlayerAnimState`. */
export const ANIM_CLIPS: Readonly<Record<PlayerAnimState, AnimClip>> = {
  idle: {
    state: 'idle',
    durationS: ANIM_IDLE_CYCLE_S,
    loop: true,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      { timeS: ANIM_IDLE_CYCLE_S * 0.5, pose: IDLE_BREATHE_UP },
      { timeS: ANIM_IDLE_CYCLE_S, pose: READY_BASE },
    ],
  },
  run_forward: {
    state: 'run_forward',
    durationS: ANIM_RUN_CYCLE_S,
    loop: true,
    keyframes: [
      { timeS: 0, pose: RUN_FWD_A },
      { timeS: ANIM_RUN_CYCLE_S * 0.25, pose: RUN_FWD_MID },
      { timeS: ANIM_RUN_CYCLE_S * 0.5, pose: RUN_FWD_B },
      { timeS: ANIM_RUN_CYCLE_S * 0.75, pose: RUN_FWD_MID },
      { timeS: ANIM_RUN_CYCLE_S, pose: RUN_FWD_A },
    ],
  },
  run_back: {
    state: 'run_back',
    durationS: ANIM_RUN_CYCLE_S,
    loop: true,
    keyframes: [
      { timeS: 0, pose: RUN_BACK_A },
      { timeS: ANIM_RUN_CYCLE_S * 0.25, pose: READY_BASE },
      { timeS: ANIM_RUN_CYCLE_S * 0.5, pose: RUN_BACK_B },
      { timeS: ANIM_RUN_CYCLE_S * 0.75, pose: READY_BASE },
      { timeS: ANIM_RUN_CYCLE_S, pose: RUN_BACK_A },
    ],
  },
  run_side_left: {
    state: 'run_side_left',
    durationS: ANIM_RUN_CYCLE_S,
    loop: true,
    keyframes: [
      { timeS: 0, pose: RUN_SIDE_LEFT_A },
      { timeS: ANIM_RUN_CYCLE_S * 0.25, pose: RUN_SIDE_LEFT_B },
      { timeS: ANIM_RUN_CYCLE_S * 0.5, pose: RUN_SIDE_LEFT_A },
      { timeS: ANIM_RUN_CYCLE_S * 0.75, pose: RUN_SIDE_LEFT_B },
      { timeS: ANIM_RUN_CYCLE_S, pose: RUN_SIDE_LEFT_A },
    ],
  },
  run_side_right: {
    state: 'run_side_right',
    durationS: ANIM_RUN_CYCLE_S,
    loop: true,
    keyframes: [
      { timeS: 0, pose: RUN_SIDE_RIGHT_A },
      { timeS: ANIM_RUN_CYCLE_S * 0.25, pose: RUN_SIDE_RIGHT_B },
      { timeS: ANIM_RUN_CYCLE_S * 0.5, pose: RUN_SIDE_RIGHT_A },
      { timeS: ANIM_RUN_CYCLE_S * 0.75, pose: RUN_SIDE_RIGHT_B },
      { timeS: ANIM_RUN_CYCLE_S, pose: RUN_SIDE_RIGHT_A },
    ],
  },
  jump: {
    state: 'jump',
    durationS: 0.5,
    loop: false,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      { timeS: 0.14, pose: JUMP_POSE },
      { timeS: 0.5, pose: JUMP_POSE },
    ],
  },
  swing_overhead: {
    state: 'swing_overhead',
    durationS: T_END,
    loop: false,
    contactTimeS: T_CONTACT,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      {
        timeS: T_WINDUP,
        pose: pose({
          hipOffsetY: -0.06,
          torsoLeanZ: 0.26,
          torsoTwistY: -0.35,
          headPitchZ: 0.22,
          leftShoulderZ: 1.5,
          leftElbowZ: 0.55,
          rightShoulderZ: 2.35,
          rightElbowZ: 1.65,
          wristZ: -0.5,
        }),
      },
      { timeS: T_CONTACT, pose: OVERHEAD_CONTACT, isContact: true },
      {
        timeS: T_FOLLOW,
        pose: pose({
          hipOffsetY: -0.05,
          torsoLeanZ: -0.24,
          torsoTwistY: 0.42,
          leftShoulderZ: -0.25,
          leftElbowZ: 0.7,
          rightShoulderZ: 1.05,
          rightElbowZ: 0.35,
          wristZ: 0.45,
        }),
      },
      { timeS: T_END, pose: READY_BASE },
    ],
  },
  swing_mid: {
    state: 'swing_mid',
    durationS: T_END,
    loop: false,
    contactTimeS: T_CONTACT,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      {
        timeS: T_WINDUP,
        pose: pose({
          hipOffsetY: -0.08,
          torsoLeanZ: -0.05,
          torsoTwistY: -0.35,
          leftShoulderZ: 0.45,
          rightShoulderZ: -0.45,
          rightElbowZ: 1.45,
          wristZ: -0.25,
        }),
      },
      { timeS: T_CONTACT, pose: MID_CONTACT, isContact: true },
      {
        timeS: T_FOLLOW,
        pose: pose({
          hipOffsetY: -0.06,
          torsoLeanZ: -0.18,
          torsoTwistY: 0.48,
          rightShoulderZ: 1.35,
          rightShoulderX: 0.25,
          rightElbowZ: 0.9,
          wristZ: 0.45,
        }),
      },
      { timeS: T_END, pose: READY_BASE },
    ],
  },
  swing_underhand: {
    state: 'swing_underhand',
    durationS: T_END,
    loop: false,
    contactTimeS: T_CONTACT,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      {
        timeS: T_WINDUP,
        pose: pose({
          hipOffsetY: -0.16,
          torsoLeanZ: -0.25,
          torsoTwistY: -0.25,
          rightShoulderZ: -0.45,
          rightElbowZ: 0.9,
          wristZ: -0.2,
          leftHipZ: 0.55,
          leftKneeZ: -0.7,
          rightHipZ: -0.45,
          rightKneeZ: -0.45,
        }),
      },
      { timeS: T_CONTACT, pose: UNDERHAND_CONTACT, isContact: true },
      {
        timeS: T_FOLLOW,
        pose: pose({
          hipOffsetY: -0.14,
          torsoLeanZ: -0.18,
          torsoTwistY: 0.28,
          rightShoulderZ: 1.45,
          rightElbowZ: 0.65,
          wristZ: 0.55,
          leftHipZ: 0.55,
          leftKneeZ: -0.68,
          rightHipZ: -0.42,
          rightKneeZ: -0.4,
        }),
      },
      { timeS: T_END, pose: READY_BASE },
    ],
  },
  lunge: {
    state: 'lunge',
    durationS: T_END,
    loop: false,
    contactTimeS: T_CONTACT,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      {
        timeS: T_WINDUP,
        pose: pose({
          hipOffsetY: -0.2,
          torsoLeanZ: -0.32,
          torsoTwistY: -0.2,
          rightShoulderZ: -0.35,
          rightElbowZ: 0.75,
          wristZ: -0.15,
          leftHipZ: -0.55,
          leftKneeZ: -0.4,
          rightHipZ: 0.72,
          rightKneeZ: -0.88,
        }),
      },
      { timeS: T_CONTACT, pose: LUNGE_CONTACT, isContact: true },
      {
        timeS: T_FOLLOW,
        pose: pose({
          hipOffsetY: -0.22,
          torsoLeanZ: -0.28,
          torsoTwistY: 0.26,
          rightShoulderZ: 1.35,
          rightElbowZ: 0.6,
          wristZ: 0.5,
          leftHipZ: -0.55,
          leftKneeZ: -0.4,
          rightHipZ: 0.68,
          rightKneeZ: -0.8,
        }),
      },
      { timeS: T_END, pose: READY_BASE },
    ],
  },
  serve: {
    state: 'serve',
    durationS: T_END,
    loop: false,
    contactTimeS: T_CONTACT,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      {
        timeS: T_WINDUP,
        pose: pose({
          hipOffsetY: -0.05,
          torsoLeanZ: -0.08,
          torsoTwistY: -0.22,
          leftShoulderZ: 0.72,
          leftElbowZ: 0.35,
          rightShoulderZ: -0.65,
          rightElbowZ: 0.8,
          wristZ: -0.2,
        }),
      },
      { timeS: T_CONTACT, pose: SERVE_CONTACT, isContact: true },
      {
        timeS: T_FOLLOW,
        pose: pose({
          hipOffsetY: -0.04,
          torsoLeanZ: -0.1,
          torsoTwistY: 0.25,
          rightShoulderZ: 0.95,
          rightElbowZ: 1.1,
          wristZ: 0.55,
        }),
      },
      { timeS: T_END, pose: READY_BASE },
    ],
  },
  celebrate: {
    state: 'celebrate',
    durationS: ANIM_CELEBRATE_CYCLE_S,
    loop: true,
    keyframes: [
      {
        timeS: 0,
        pose: pose({
          hipOffsetY: -0.04,
          torsoLeanZ: 0.05,
          leftShoulderZ: 2.35,
          leftElbowZ: 0.35,
          rightShoulderZ: 2.55,
          rightElbowZ: 0.3,
          wristZ: 0.1,
          leftHipZ: 0.12,
          leftKneeZ: -0.25,
          rightHipZ: -0.12,
          rightKneeZ: -0.25,
        }),
      },
      {
        timeS: ANIM_CELEBRATE_CYCLE_S * 0.5,
        pose: pose({
          hipOffsetY: 0.06,
          torsoLeanZ: 0.1,
          leftShoulderZ: 2.75,
          leftElbowZ: 0.15,
          rightShoulderZ: 2.85,
          rightElbowZ: 0.15,
          wristZ: 0.05,
          leftHipZ: 0.08,
          leftKneeZ: -0.12,
          rightHipZ: -0.08,
          rightKneeZ: -0.12,
        }),
      },
      {
        timeS: ANIM_CELEBRATE_CYCLE_S,
        pose: pose({
          hipOffsetY: -0.04,
          torsoLeanZ: 0.05,
          leftShoulderZ: 2.35,
          leftElbowZ: 0.35,
          rightShoulderZ: 2.55,
          rightElbowZ: 0.3,
          wristZ: 0.1,
          leftHipZ: 0.12,
          leftKneeZ: -0.25,
          rightHipZ: -0.12,
          rightKneeZ: -0.25,
        }),
      },
    ],
  },
  celebrate_belly: {
    state: 'celebrate_belly',
    durationS: ANIM_CELEBRATE_CYCLE_S,
    loop: true,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      { timeS: ANIM_CELEBRATE_CYCLE_S * 0.5, pose: IDLE_BREATHE_UP },
      { timeS: ANIM_CELEBRATE_CYCLE_S, pose: READY_BASE },
    ],
  },
  celebrate_ears: {
    state: 'celebrate_ears',
    durationS: ANIM_CELEBRATE_CYCLE_S,
    loop: true,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      { timeS: ANIM_CELEBRATE_CYCLE_S * 0.5, pose: IDLE_BREATHE_UP },
      { timeS: ANIM_CELEBRATE_CYCLE_S, pose: READY_BASE },
    ],
  },
  disappointed: {
    state: 'disappointed',
    durationS: 1.0,
    loop: false,
    keyframes: [
      { timeS: 0, pose: READY_BASE },
      {
        timeS: 0.35,
        pose: pose({
          hipOffsetY: -0.08,
          torsoLeanZ: -0.32,
          headPitchZ: -0.35,
          leftShoulderZ: 0.15,
          leftElbowZ: 0.2,
          rightShoulderZ: 0.1,
          rightElbowZ: 0.2,
          wristZ: 0.1,
          leftHipZ: 0.15,
          leftKneeZ: -0.3,
          rightHipZ: -0.15,
          rightKneeZ: -0.3,
        }),
      },
      {
        timeS: 1.0,
        pose: pose({
          hipOffsetY: -0.08,
          torsoLeanZ: -0.32,
          headPitchZ: -0.35,
          leftShoulderZ: 0.15,
          leftElbowZ: 0.2,
          rightShoulderZ: 0.1,
          rightElbowZ: 0.2,
          wristZ: 0.1,
          leftHipZ: 0.15,
          leftKneeZ: -0.3,
          rightHipZ: -0.15,
          rightKneeZ: -0.3,
        }),
      },
    ],
  },
};

/** Return the timestamp (s) of the contact keyframe in `clip`, or `null` for non-swing clips. */
export function getClipContactTimeS(clip: Readonly<AnimClip>): number | null {
  for (const kf of clip.keyframes) {
    if (kf.isContact) {
      return kf.timeS;
    }
  }
  return clip.contactTimeS ?? null;
}

/** Sample `clip` at `timeS` (s) into `out` without allocating. */
export function sampleClipPoseOut(clip: Readonly<AnimClip>, timeS: number, out: RigPose): void {
  const frames = clip.keyframes;
  const count = frames.length;
  if (count === 0) {
    return;
  }
  if (count === 1) {
    copyPose(out, frames[0]!.pose);
    return;
  }

  let t = Number.isFinite(timeS) ? timeS : 0;
  if (clip.loop && clip.durationS > 0) {
    t = ((t % clip.durationS) + clip.durationS) % clip.durationS;
  } else {
    if (t < 0) t = 0;
    if (t > clip.durationS) t = clip.durationS;
  }

  for (let i = 0; i < count - 1; i += 1) {
    const k0 = frames[i]!;
    const k1 = frames[i + 1]!;
    if (t <= k1.timeS || i === count - 2) {
      const span = k1.timeS - k0.timeS;
      const frac = span > 1e-9 ? (t - k0.timeS) / span : 0;
      blendPoseOut(k0.pose, k1.pose, frac, out);
      return;
    }
  }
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
 * matching `stickFigure.ts` joint hierarchy and Euler `'XYZ'` order. Zero allocations.
 */
export function computeRacketHeadLocalOut(poseVal: Readonly<RigPose>, out: Vec3): void {
  // Start at racket head center in racketPivot space (-Y along handle + half head height).
  out.x = 0;
  out.y = -(RACKET_HANDLE_LENGTH_M + RACKET_HEAD_HEIGHT_M * 0.5);
  out.z = 0;

  // racketPivot rotation (0, 0, wristZ) + translation (0, -forearm, 0)
  rotateZ(out, poseVal.wristZ);
  out.y -= RIG_FOREARM_LENGTH_M;

  // rightElbowPivot rotation (0, 0, rightElbowZ) + translation (0, -upperArm, 0)
  rotateZ(out, poseVal.rightElbowZ);
  out.y -= RIG_UPPER_ARM_LENGTH_M;

  // rightShoulderPivot rotation Euler XYZ (rightShoulderX, 0, rightShoulderZ) = Rx * Rz
  rotateZ(out, poseVal.rightShoulderZ);
  rotateX(out, poseVal.rightShoulderX);
  out.y += RIG_SHOULDER_OFFSET_Y_M;
  out.z += RIG_SHOULDER_OFFSET_Z_M;

  // torsoPivot rotation Euler XYZ (0, torsoTwistY, torsoLeanZ) = Ry * Rz
  rotateZ(out, poseVal.torsoLeanZ);
  rotateY(out, poseVal.torsoTwistY);

  // pelvisPivot translation (0, RIG_HIP_HEIGHT_M + hipOffsetY, 0)
  out.y += RIG_HIP_HEIGHT_M + poseVal.hipOffsetY;
}
