import type { CharacterId } from '@shared/types';
import { ANIM_CLIPS } from './keyframes';
import { LAN_CELEBRATE_EARS_CLIP, buildLanClips } from './lanClips';
import { MINH_CELEBRATE_BELLY_CLIP, buildMinhClips } from './minhClips';
import type { AnimClip, PlayerAnimState } from './types';

export {
  type EarTargetAngles,
  PLUSH_T_CONTACT,
  applyLateralReachOut,
  computeRacketHeadForRigOut,
  evaluateEarTargetOut,
  getEffectiveSwingContactTimeS,
  mapSwingAnimTimeS,
} from './plushPoseHelpers';

/** Plush short-limb clips for bear Minh (including `celebrate_belly`). */
export const MINH_ANIM_CLIPS: Readonly<Record<PlayerAnimState, AnimClip>> = buildMinhClips(
  LAN_CELEBRATE_EARS_CLIP,
);

/** Plush short-limb clips for rabbit Lan (including `celebrate_ears`). */
export const LAN_ANIM_CLIPS: Readonly<Record<PlayerAnimState, AnimClip>> = buildLanClips(
  MINH_CELEBRATE_BELLY_CLIP,
);

/** Return the clip registry matching `character` (defaults to stick-figure `ANIM_CLIPS`). */
export function getClipsForCharacter(
  character?: CharacterId | null,
): Readonly<Record<PlayerAnimState, AnimClip>> {
  if (character === 'minh') return MINH_ANIM_CLIPS;
  if (character === 'lan') return LAN_ANIM_CLIPS;
  return ANIM_CLIPS;
}
