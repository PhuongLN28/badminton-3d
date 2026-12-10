import { ANIM_BELLY_PAT_CYCLE_S } from '@shared/config';
import { PLUSH_LOCOMOTION_CLIPS } from './plushLocomotionClips';
import { plushPose } from './plushPoseHelpers';
import { PLUSH_SWING_CLIPS } from './plushSwingClips';
import type { AnimClip, PlayerAnimState } from './types';

/** Bear Minh belly-pat celebration clip (`GAME_SPEC §15.14`, `P9-U05`). */
export const MINH_CELEBRATE_BELLY_CLIP: AnimClip = {
  state: 'celebrate_belly',
  durationS: ANIM_BELLY_PAT_CYCLE_S,
  loop: true,
  keyframes: [
    {
      timeS: 0,
      pose: plushPose({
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
      pose: plushPose({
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
      pose: plushPose({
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

/** Assemble Minh's full plush animation clip registry. */
export function buildMinhClips(earsClip: AnimClip): Readonly<Record<PlayerAnimState, AnimClip>> {
  return {
    ...PLUSH_LOCOMOTION_CLIPS,
    ...PLUSH_SWING_CLIPS,
    celebrate: MINH_CELEBRATE_BELLY_CLIP,
    celebrate_belly: MINH_CELEBRATE_BELLY_CLIP,
    celebrate_ears: earsClip,
  };
}
