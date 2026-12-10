import {
  ANIM_BELLY_PAT_CYCLE_S,
  ANIM_CELEBRATE_CYCLE_S,
  ANIM_EAR_CELEBRATE_CYCLE_S,
  ANIM_EAR_WIGGLE_CYCLE_S,
  ANIM_IDLE_CYCLE_S,
  ANIM_RUN_CYCLE_S,
  ANIM_SWING_CONTACT_TIME_S,
  ANIM_SWING_TOTAL_S,
  RACKET_HANDLE_LENGTH_M,
  RACKET_HEAD_HEIGHT_M,
} from '@shared/config';
import type { CharacterId, Vec3 } from '@shared/types';
import type { RigDimensions } from '../render/characters/rigTypes';
import { ANIM_CLIPS } from './keyframes';
import type { AnimClip, EarAnimState, PlayerAnimState, RigPose } from './types';

function pose(partial: Partial<RigPose>): RigPose {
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

const T_WINDUP = 0.05;
const T_CONTACT = ANIM_SWING_CONTACT_TIME_S;
const T_FOLLOW = 0.28;
const T_END = ANIM_SWING_TOTAL_S;

const READY_CHIBI = pose({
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

const IDLE_BREATHE_CHIBI = pose({
  ...READY_CHIBI,
  hipOffsetY: -0.01,
  torsoLeanZ: -0.05,
  leftShoulderZ: 0.32,
  rightShoulderZ: 0.4,
});

const RUN_FWD_A = pose({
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

const RUN_FWD_MID = pose({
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

const RUN_FWD_B = pose({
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

const RUN_BACK_A = pose({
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

const RUN_BACK_B = pose({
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

const RUN_SIDE_RIGHT_A = pose({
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

const RUN_SIDE_RIGHT_B = pose({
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

const RUN_SIDE_LEFT_A = pose({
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

const RUN_SIDE_LEFT_B = pose({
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

const JUMP_CHIBI = pose({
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

// Short-limb contact poses tuned so FK racket head reaches each character's hitbox without head clipping.
const OVERHEAD_CONTACT_CHIBI = pose({
  hipOffsetY: 0.12,
  torsoLeanZ: -0.04,
  torsoTwistY: 0.12,
  headPitchZ: 0.14,
  leftShoulderZ: 0.52,
  leftShoulderX: -0.2,
  leftElbowZ: 0.65,
  rightShoulderZ: 2.95,
  rightShoulderX: 0.12,
  rightElbowZ: 0.1,
  wristZ: -0.05,
  leftHipZ: 0.15,
  leftKneeZ: -0.14,
  rightHipZ: -0.15,
  rightKneeZ: -0.18,
});

const MID_CONTACT_CHIBI = pose({
  hipOffsetY: 0.02,
  torsoLeanZ: -0.1,
  torsoTwistY: 0.22,
  leftShoulderZ: -0.18,
  leftShoulderX: -0.18,
  leftElbowZ: 0.65,
  rightShoulderZ: 1.75,
  rightShoulderX: 0.18,
  rightElbowZ: 0.72,
  wristZ: 0.12,
  leftHipZ: 0.26,
  leftKneeZ: -0.36,
  rightHipZ: -0.2,
  rightKneeZ: -0.28,
});

const UNDERHAND_CONTACT_CHIBI = pose({
  hipOffsetY: -0.12,
  torsoLeanZ: -0.26,
  torsoTwistY: 0.1,
  headPitchZ: 0.14,
  leftShoulderZ: -0.25,
  leftShoulderX: -0.18,
  leftElbowZ: 0.5,
  rightShoulderZ: 0.45,
  rightShoulderX: 0.16,
  rightElbowZ: 0.65,
  wristZ: 0.45,
  leftHipZ: 0.6,
  leftKneeZ: -0.78,
  rightHipZ: -0.52,
  rightKneeZ: -0.45,
});

const LUNGE_CONTACT_CHIBI = pose({
  hipOffsetY: -0.16,
  torsoLeanZ: -0.36,
  torsoTwistY: 0.14,
  headPitchZ: 0.18,
  leftShoulderZ: -0.42,
  leftShoulderX: -0.2,
  leftElbowZ: 0.45,
  rightShoulderZ: 0.55,
  rightShoulderX: 0.14,
  rightElbowZ: 0.52,
  wristZ: 0.42,
  leftHipZ: -0.68,
  leftKneeZ: -0.4,
  rightHipZ: 0.82,
  rightKneeZ: -0.95,
});

const SERVE_CONTACT_CHIBI = pose({
  hipOffsetY: -0.02,
  torsoLeanZ: -0.1,
  torsoTwistY: 0.14,
  leftShoulderZ: 0.5,
  leftShoulderX: -0.14,
  leftElbowZ: 0.42,
  rightShoulderZ: -0.45,
  rightShoulderX: 0.16,
  rightElbowZ: 1.95,
  wristZ: 0.55,
  leftHipZ: 0.22,
  leftKneeZ: -0.28,
  rightHipZ: -0.22,
  rightKneeZ: -0.22,
});

function buildChibiClips(celebrateState: 'celebrate_belly' | 'celebrate_ears'): Readonly<Record<PlayerAnimState, AnimClip>> {
  const bellyClip: AnimClip = {
    state: 'celebrate_belly',
    durationS: ANIM_BELLY_PAT_CYCLE_S,
    loop: true,
    keyframes: [
      {
        timeS: 0,
        pose: pose({
          hipOffsetY: -0.02,
          torsoLeanZ: 0.14,
          headPitchZ: 0.08,
          leftShoulderZ: 0.55,
          leftShoulderX: 0.52,
          leftElbowZ: 1.35,
          rightShoulderZ: 0.55,
          rightShoulderX: 0.28,
          rightElbowZ: 0.85,
          wristZ: 0.2,
        }),
      },
      {
        timeS: ANIM_BELLY_PAT_CYCLE_S * 0.5,
        pose: pose({
          hipOffsetY: 0.04,
          torsoLeanZ: 0.2,
          headPitchZ: 0.14,
          leftShoulderZ: 0.82,
          leftShoulderX: 0.62,
          leftElbowZ: 1.68,
          rightShoulderZ: 1.15,
          rightShoulderX: 0.34,
          rightElbowZ: 0.72,
          wristZ: 0.15,
        }),
      },
      {
        timeS: ANIM_BELLY_PAT_CYCLE_S,
        pose: pose({
          hipOffsetY: -0.02,
          torsoLeanZ: 0.14,
          headPitchZ: 0.08,
          leftShoulderZ: 0.55,
          leftShoulderX: 0.52,
          leftElbowZ: 1.35,
          rightShoulderZ: 0.55,
          rightShoulderX: 0.28,
          rightElbowZ: 0.85,
          wristZ: 0.2,
        }),
      },
    ],
  };

  const earsClip: AnimClip = {
    state: 'celebrate_ears',
    durationS: ANIM_CELEBRATE_CYCLE_S,
    loop: true,
    keyframes: [
      {
        timeS: 0,
        pose: pose({
          hipOffsetY: -0.02,
          torsoLeanZ: 0.05,
          leftShoulderZ: 2.15,
          leftShoulderX: -0.22,
          leftElbowZ: 0.35,
          rightShoulderZ: 2.25,
          rightShoulderX: 0.22,
          rightElbowZ: 0.32,
          wristZ: 0.1,
        }),
      },
      {
        timeS: ANIM_CELEBRATE_CYCLE_S * 0.5,
        pose: pose({
          hipOffsetY: 0.08,
          torsoLeanZ: 0.1,
          leftShoulderZ: 2.65,
          leftShoulderX: -0.28,
          leftElbowZ: 0.2,
          rightShoulderZ: 2.7,
          rightShoulderX: 0.28,
          rightElbowZ: 0.2,
          wristZ: 0.05,
          leftKneeZ: -0.1,
          rightKneeZ: -0.1,
        }),
      },
      {
        timeS: ANIM_CELEBRATE_CYCLE_S,
        pose: pose({
          hipOffsetY: -0.02,
          torsoLeanZ: 0.05,
          leftShoulderZ: 2.15,
          leftShoulderX: -0.22,
          leftElbowZ: 0.35,
          rightShoulderZ: 2.25,
          rightShoulderX: 0.22,
          rightElbowZ: 0.32,
          wristZ: 0.1,
        }),
      },
    ],
  };

  return {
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
    swing_overhead: {
      state: 'swing_overhead',
      durationS: T_END,
      loop: false,
      contactTimeS: T_CONTACT,
      keyframes: [
        { timeS: 0, pose: READY_CHIBI },
        {
          timeS: T_WINDUP,
          pose: pose({
            hipOffsetY: 0.02,
            torsoLeanZ: 0.2,
            torsoTwistY: -0.32,
            headPitchZ: 0.16,
            leftShoulderZ: 1.25,
            leftShoulderX: -0.22,
            rightShoulderZ: 2.35,
            rightShoulderX: 0.24,
            rightElbowZ: 1.45,
            wristZ: -0.45,
          }),
        },
        { timeS: T_CONTACT, pose: OVERHEAD_CONTACT_CHIBI, isContact: true },
        {
          timeS: T_FOLLOW,
          pose: pose({
            hipOffsetY: -0.02,
            torsoLeanZ: -0.2,
            torsoTwistY: 0.36,
            leftShoulderZ: -0.2,
            leftShoulderX: -0.18,
            rightShoulderZ: 1.0,
            rightShoulderX: 0.2,
            rightElbowZ: 0.35,
            wristZ: 0.4,
          }),
        },
        { timeS: T_END, pose: READY_CHIBI },
      ],
    },
    swing_mid: {
      state: 'swing_mid',
      durationS: T_END,
      loop: false,
      contactTimeS: T_CONTACT,
      keyframes: [
        { timeS: 0, pose: READY_CHIBI },
        {
          timeS: T_WINDUP,
          pose: pose({
            hipOffsetY: -0.02,
            torsoLeanZ: -0.04,
            torsoTwistY: -0.32,
            rightShoulderZ: -0.4,
            rightShoulderX: 0.22,
            rightElbowZ: 1.25,
            wristZ: -0.25,
          }),
        },
        { timeS: T_CONTACT, pose: MID_CONTACT_CHIBI, isContact: true },
        {
          timeS: T_FOLLOW,
          pose: pose({
            hipOffsetY: -0.02,
            torsoLeanZ: -0.16,
            torsoTwistY: 0.42,
            rightShoulderZ: 1.45,
            rightShoulderX: 0.24,
            rightElbowZ: 0.78,
            wristZ: 0.4,
          }),
        },
        { timeS: T_END, pose: READY_CHIBI },
      ],
    },
    swing_underhand: {
      state: 'swing_underhand',
      durationS: T_END,
      loop: false,
      contactTimeS: T_CONTACT,
      keyframes: [
        { timeS: 0, pose: READY_CHIBI },
        {
          timeS: T_WINDUP,
          pose: pose({
            hipOffsetY: -0.1,
            torsoLeanZ: -0.2,
            torsoTwistY: -0.22,
            rightShoulderZ: -0.4,
            rightShoulderX: 0.2,
            rightElbowZ: 0.85,
            wristZ: -0.2,
            leftHipZ: 0.45,
            leftKneeZ: -0.6,
            rightHipZ: -0.38,
            rightKneeZ: -0.4,
          }),
        },
        { timeS: T_CONTACT, pose: UNDERHAND_CONTACT_CHIBI, isContact: true },
        {
          timeS: T_FOLLOW,
          pose: pose({
            hipOffsetY: -0.08,
            torsoLeanZ: -0.14,
            torsoTwistY: 0.25,
            rightShoulderZ: 1.35,
            rightShoulderX: 0.18,
            rightElbowZ: 0.6,
            wristZ: 0.48,
            leftHipZ: 0.45,
            leftKneeZ: -0.58,
            rightHipZ: -0.36,
            rightKneeZ: -0.35,
          }),
        },
        { timeS: T_END, pose: READY_CHIBI },
      ],
    },
    lunge: {
      state: 'lunge',
      durationS: T_END,
      loop: false,
      contactTimeS: T_CONTACT,
      keyframes: [
        { timeS: 0, pose: READY_CHIBI },
        {
          timeS: T_WINDUP,
          pose: pose({
            hipOffsetY: -0.12,
            torsoLeanZ: -0.26,
            torsoTwistY: -0.18,
            rightShoulderZ: -0.32,
            rightShoulderX: 0.18,
            rightElbowZ: 0.72,
            wristZ: -0.15,
            leftHipZ: -0.48,
            leftKneeZ: -0.35,
            rightHipZ: 0.65,
            rightKneeZ: -0.78,
          }),
        },
        { timeS: T_CONTACT, pose: LUNGE_CONTACT_CHIBI, isContact: true },
        {
          timeS: T_FOLLOW,
          pose: pose({
            hipOffsetY: -0.14,
            torsoLeanZ: -0.22,
            torsoTwistY: 0.24,
            rightShoulderZ: 1.25,
            rightShoulderX: 0.18,
            rightElbowZ: 0.56,
            wristZ: 0.45,
            leftHipZ: -0.48,
            leftKneeZ: -0.35,
            rightHipZ: 0.62,
            rightKneeZ: -0.72,
          }),
        },
        { timeS: T_END, pose: READY_CHIBI },
      ],
    },
    serve: {
      state: 'serve',
      durationS: T_END,
      loop: false,
      contactTimeS: T_CONTACT,
      keyframes: [
        { timeS: 0, pose: READY_CHIBI },
        {
          timeS: T_WINDUP,
          pose: pose({
            hipOffsetY: -0.02,
            torsoLeanZ: -0.06,
            torsoTwistY: -0.2,
            leftShoulderZ: 0.65,
            leftElbowZ: 0.35,
            rightShoulderZ: -0.65,
            rightShoulderX: 0.18,
            rightElbowZ: 0.8,
            wristZ: -0.2,
          }),
        },
        { timeS: T_CONTACT, pose: SERVE_CONTACT_CHIBI, isContact: true },
        {
          timeS: T_FOLLOW,
          pose: pose({
            hipOffsetY: -0.02,
            torsoLeanZ: -0.08,
            torsoTwistY: 0.22,
            rightShoulderZ: 0.9,
            rightShoulderX: 0.16,
            rightElbowZ: 1.0,
            wristZ: 0.48,
          }),
        },
        { timeS: T_END, pose: READY_CHIBI },
      ],
    },
    celebrate: celebrateState === 'celebrate_belly' ? bellyClip : earsClip,
    celebrate_belly: bellyClip,
    celebrate_ears: earsClip,
    disappointed: {
      state: 'disappointed',
      durationS: 1.0,
      loop: false,
      keyframes: [
        { timeS: 0, pose: READY_CHIBI },
        {
          timeS: 0.35,
          pose: pose({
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
          pose: pose({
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
}

/** Plush short-limb clips for bear Minh (including `celebrate_belly`). */
export const MINH_ANIM_CLIPS: Readonly<Record<PlayerAnimState, AnimClip>> = buildChibiClips('celebrate_belly');

/** Plush short-limb clips for rabbit Lan (including `celebrate_ears`). */
export const LAN_ANIM_CLIPS: Readonly<Record<PlayerAnimState, AnimClip>> = buildChibiClips('celebrate_ears');

/** Return the clip registry matching `character` (defaults to stick-figure `ANIM_CLIPS`). */
export function getClipsForCharacter(
  character?: CharacterId | null,
): Readonly<Record<PlayerAnimState, AnimClip>> {
  if (character === 'minh') return MINH_ANIM_CLIPS;
  if (character === 'lan') return LAN_ANIM_CLIPS;
  return ANIM_CLIPS;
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
  const env = Math.max(0, 1 - Math.abs(swingTimeS - T_CONTACT) / Math.max(0.05, T_CONTACT));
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
