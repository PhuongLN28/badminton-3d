import { ANIM_CELEBRATE_CYCLE_S } from '@shared/config';
import { PLUSH_LOCOMOTION_CLIPS } from './plushLocomotionClips';
import { plushPose } from './plushPoseHelpers';
import { PLUSH_SWING_CLIPS } from './plushSwingClips';
import type { AnimClip, PlayerAnimState } from './types';

/** Rabbit Lan ear-wiggle jump celebration clip (`GAME_SPEC §15.14`, `P9-U05`). */
export const LAN_CELEBRATE_EARS_CLIP: AnimClip = {
  state: 'celebrate_ears',
  durationS: ANIM_CELEBRATE_CYCLE_S,
  loop: true,
  keyframes: [
    {
      timeS: 0,
      pose: plushPose({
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
      pose: plushPose({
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
      pose: plushPose({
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

/** Assemble Lan's full plush animation clip registry. */
export function buildLanClips(bellyClip: AnimClip): Readonly<Record<PlayerAnimState, AnimClip>> {
  return {
    ...PLUSH_LOCOMOTION_CLIPS,
    ...PLUSH_SWING_CLIPS,
    celebrate: LAN_CELEBRATE_EARS_CLIP,
    celebrate_belly: bellyClip,
    celebrate_ears: LAN_CELEBRATE_EARS_CLIP,
  };
}
