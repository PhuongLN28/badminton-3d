import { ANIM_IDLE_CYCLE_S, ANIM_RUN_CYCLE_S } from '@shared/config';
import { plushPose } from './plushPoseHelpers';
import type { AnimClip, PlayerAnimState } from './types';

export type PlushLocomotionState = Extract<
  PlayerAnimState,
  'idle' | 'run_forward' | 'run_back' | 'run_side_left' | 'run_side_right' | 'jump' | 'disappointed'
>;

export const READY_CHIBI = plushPose({
  hipOffsetY: -0.025,
  torsoLeanZ: -0.08,
  torsoTwistY: 0.06,
  leftShoulderZ: 0.26,
  leftShoulderX: -0.16,
  leftElbowZ: 0.58,
  rightShoulderZ: 0.34,
  rightShoulderX: 0.16,
  rightElbowZ: 0.88,
  wristZ: 0.3,
});

const IDLE_BREATHE_CHIBI = plushPose({
  ...READY_CHIBI,
  hipOffsetY: -0.01,
  torsoLeanZ: -0.05,
  leftShoulderZ: 0.32,
  rightShoulderZ: 0.4,
});

const RUN_FWD_A = plushPose({
  hipOffsetY: -0.04,
  torsoLeanZ: -0.18,
  torsoTwistY: 0.12,
  leftShoulderZ: -0.45,
  leftShoulderX: -0.16,
  leftElbowZ: 0.85,
  rightShoulderZ: 0.62,
  rightShoulderX: 0.16,
  rightElbowZ: 0.82,
  wristZ: 0.25,
  leftHipZ: 0.58,
  leftKneeZ: -0.38,
  rightHipZ: -0.52,
  rightKneeZ: -0.78,
});

const RUN_FWD_MID = plushPose({
  hipOffsetY: -0.015,
  torsoLeanZ: -0.14,
  torsoTwistY: 0,
  leftShoulderZ: 0.15,
  leftShoulderX: -0.15,
  leftElbowZ: 0.72,
  rightShoulderZ: 0.25,
  rightShoulderX: 0.15,
  rightElbowZ: 0.88,
  wristZ: 0.28,
  leftHipZ: 0.04,
  leftKneeZ: -0.2,
  rightHipZ: 0.04,
  rightKneeZ: -0.4,
});

const RUN_FWD_B = plushPose({
  hipOffsetY: -0.04,
  torsoLeanZ: -0.18,
  torsoTwistY: -0.12,
  leftShoulderZ: 0.55,
  leftShoulderX: -0.16,
  leftElbowZ: 0.8,
  rightShoulderZ: -0.18,
  rightShoulderX: 0.16,
  rightElbowZ: 0.92,
  wristZ: 0.3,
  leftHipZ: -0.52,
  leftKneeZ: -0.78,
  rightHipZ: 0.58,
  rightKneeZ: -0.38,
});

const RUN_BACK_A = plushPose({
  hipOffsetY: -0.035,
  torsoLeanZ: 0.06,
  torsoTwistY: -0.08,
  leftShoulderZ: 0.42,
  leftShoulderX: -0.15,
  rightShoulderZ: 0.28,
  rightShoulderX: 0.15,
  leftHipZ: -0.42,
  leftKneeZ: -0.35,
  rightHipZ: 0.42,
  rightKneeZ: -0.58,
});

const RUN_BACK_B = plushPose({
  hipOffsetY: -0.035,
  torsoLeanZ: 0.06,
  torsoTwistY: 0.08,
  leftShoulderZ: 0.18,
  leftShoulderX: -0.15,
  rightShoulderZ: 0.52,
  rightShoulderX: 0.15,
  leftHipZ: 0.42,
  leftKneeZ: -0.58,
  rightHipZ: -0.42,
  rightKneeZ: -0.35,
});

const RUN_SIDE_RIGHT_A = plushPose({
  hipOffsetY: -0.05,
  torsoLeanZ: -0.12,
  torsoTwistY: -0.36,
  leftShoulderX: -0.24,
  rightShoulderX: 0.28,
  leftHipZ: 0.34,
  leftKneeZ: -0.44,
  rightHipZ: -0.34,
  rightKneeZ: -0.38,
});

const RUN_SIDE_RIGHT_B = plushPose({
  hipOffsetY: -0.03,
  torsoLeanZ: -0.08,
  torsoTwistY: -0.18,
  leftShoulderX: -0.14,
  rightShoulderX: 0.16,
  leftHipZ: -0.18,
  leftKneeZ: -0.32,
  rightHipZ: 0.22,
  rightKneeZ: -0.52,
});

const RUN_SIDE_LEFT_A = plushPose({
  hipOffsetY: -0.05,
  torsoLeanZ: -0.12,
  torsoTwistY: 0.36,
  leftShoulderX: -0.28,
  rightShoulderX: 0.24,
  leftHipZ: -0.34,
  leftKneeZ: -0.38,
  rightHipZ: 0.34,
  rightKneeZ: -0.44,
});

const RUN_SIDE_LEFT_B = plushPose({
  hipOffsetY: -0.03,
  torsoLeanZ: -0.08,
  torsoTwistY: 0.18,
  leftShoulderX: -0.16,
  rightShoulderX: 0.14,
  leftHipZ: 0.22,
  leftKneeZ: -0.52,
  rightHipZ: -0.18,
  rightKneeZ: -0.32,
});

const JUMP_CHIBI = plushPose({
  hipOffsetY: 0.04,
  torsoLeanZ: 0.08,
  torsoTwistY: 0.1,
  leftShoulderZ: 1.05,
  leftShoulderX: -0.22,
  leftElbowZ: 0.45,
  rightShoulderZ: 2.35,
  rightShoulderX: 0.22,
  rightElbowZ: 0.72,
  wristZ: 0.15,
  leftHipZ: 0.38,
  leftKneeZ: -0.82,
  rightHipZ: 0.18,
  rightKneeZ: -0.75,
});

/** Shared plush locomotion, idle, jump, and disappointed clips reused by Minh & Lan. */
export const PLUSH_LOCOMOTION_CLIPS: Readonly<Record<PlushLocomotionState, AnimClip>> = {
  idle: {
    state: 'idle',
    durationS: ANIM_IDLE_CYCLE_S,
    loop: true,
    keyframes: [
      { timeS: 0, pose: READY_CHIBI },
      { timeS: ANIM_IDLE_CYCLE_S * 0.5, pose: IDLE_BREATHE_CHIBI },
      { timeS: ANIM_IDLE_CYCLE_S, pose: READY_CHIBI },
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
      { timeS: ANIM_RUN_CYCLE_S * 0.25, pose: READY_CHIBI },
      { timeS: ANIM_RUN_CYCLE_S * 0.5, pose: RUN_BACK_B },
      { timeS: ANIM_RUN_CYCLE_S * 0.75, pose: READY_CHIBI },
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
      { timeS: 0, pose: READY_CHIBI },
      { timeS: 0.14, pose: JUMP_CHIBI },
      { timeS: 0.5, pose: JUMP_CHIBI },
    ],
  },
  disappointed: {
    state: 'disappointed',
    durationS: 1.0,
    loop: false,
    keyframes: [
      { timeS: 0, pose: READY_CHIBI },
      {
        timeS: 0.35,
        pose: plushPose({
          hipOffsetY: -0.05,
          torsoLeanZ: -0.24,
          headPitchZ: -0.28,
          leftShoulderZ: 0.12,
          leftShoulderX: -0.14,
          leftElbowZ: 0.2,
          rightShoulderZ: 0.1,
          rightShoulderX: 0.14,
          rightElbowZ: 0.2,
          wristZ: 0.1,
        }),
      },
      {
        timeS: 1.0,
        pose: plushPose({
          hipOffsetY: -0.05,
          torsoLeanZ: -0.24,
          headPitchZ: -0.28,
          leftShoulderZ: 0.12,
          leftShoulderX: -0.14,
          leftElbowZ: 0.2,
          rightShoulderZ: 0.1,
          rightShoulderX: 0.14,
          rightElbowZ: 0.2,
          wristZ: 0.1,
        }),
      },
    ],
  },
};
