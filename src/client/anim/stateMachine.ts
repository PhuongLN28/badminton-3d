import {
  ANIM_LUNGE_MAX_SHUTTLE_Y_M,
  ANIM_LUNGE_MIN_DIST_M,
  ANIM_RUN_SPEED_THRESHOLD_MS,
} from '@shared/config';
import type { SwingKind } from '@shared/types';
import type { AnimStateInput, EarAnimState, EarStateInput, PlayerAnimState } from './types';

function shouldUseLunge(input: Readonly<AnimStateInput>): boolean {
  return (
    input.grounded &&
    input.swingKind === 'underhand' &&
    input.shuttleY !== undefined &&
    input.shuttleHorizDistM !== undefined &&
    Number.isFinite(input.shuttleY) &&
    Number.isFinite(input.shuttleHorizDistM) &&
    input.shuttleY <= ANIM_LUNGE_MAX_SHUTTLE_Y_M &&
    input.shuttleHorizDistM >= ANIM_LUNGE_MIN_DIST_M
  );
}

function swingKindToAnimState(input: Readonly<AnimStateInput>): PlayerAnimState {
  const kind: SwingKind | null = input.swingKind;
  switch (kind) {
    case 'overhead':
      return 'swing_overhead';
    case 'underhand':
      return shouldUseLunge(input) ? 'lunge' : 'swing_underhand';
    case 'serve':
      return 'serve';
    case 'mid':
    default:
      return 'swing_mid';
  }
}

function isPostRallyPhase(phase: AnimStateInput['matchPhase']): boolean {
  return phase === 'POINT_END' || phase === 'GAME_END' || phase === 'MATCH_END';
}

/**
 * Pure mapping from read-only simulation state to a `PlayerAnimState`, per GAME_SPEC §6.3 and §15.14.
 * Priority: active swing (even while airborne) > airborne jump > running (fwd/back/side) > post-rally > idle.
 */
export function resolvePlayerAnimState(input: Readonly<AnimStateInput>): PlayerAnimState {
  if (input.swingPhase !== 'READY') {
    return swingKindToAnimState(input);
  }
  if (!input.grounded) {
    return 'jump';
  }
  const vz = input.vz ?? 0;
  const speed2d = Math.hypot(input.vx, vz);
  if (speed2d >= ANIM_RUN_SPEED_THRESHOLD_MS) {
    const vForward = input.vx * input.facing;
    const vRight = vz * input.facing;
    if (Math.abs(vRight) > Math.abs(vForward)) {
      return vRight > 0 ? 'run_side_right' : 'run_side_left';
    }
    return vForward < 0 ? 'run_back' : 'run_forward';
  }
  if (isPostRallyPhase(input.matchPhase)) {
    if (input.outcome === 'win') {
      if (input.character === 'minh') return 'celebrate_belly';
      if (input.character === 'lan') return 'celebrate_ears';
      return 'celebrate';
    }
    if (input.outcome === 'lose') {
      return 'disappointed';
    }
  }
  return 'idle';
}

/**
 * Pure mapping for the independent plush ear animation channel, per GAME_SPEC §15.14 (`P9-U04`):
 * - `RALLY` or active swing -> `ears_up` (alert/perked)
 * - Rally lost, only while `POINT_END` lasts (ROADMAP `P9-U04`) -> `ears_down` (drooped)
 * - Everything else -> `ears_idle` (gentle wiggle)
 */
export function resolveEarAnimState(input: Readonly<EarStateInput>): EarAnimState {
  if (input.swingPhase !== 'READY' || input.matchPhase === 'RALLY') {
    return 'ears_up';
  }
  if (input.matchPhase === 'POINT_END' && input.outcome === 'lose') {
    return 'ears_down';
  }
  return 'ears_idle';
}
