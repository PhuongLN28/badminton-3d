import { ANIM_RUN_SPEED_THRESHOLD_MS } from '@shared/config';
import type { SwingKind } from '@shared/types';
import type { AnimStateInput, PlayerAnimState } from './types';

function swingKindToAnimState(kind: SwingKind | null): PlayerAnimState {
  switch (kind) {
    case 'overhead':
      return 'swing_overhead';
    case 'underhand':
      return 'swing_underhand';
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
 * Pure mapping from read-only simulation state to a `PlayerAnimState`, per GAME_SPEC §6.3.
 * Priority: active swing (even while airborne) > airborne jump > running > post-rally reaction > idle.
 */
export function resolvePlayerAnimState(input: Readonly<AnimStateInput>): PlayerAnimState {
  if (input.swingPhase !== 'READY') {
    return swingKindToAnimState(input.swingKind);
  }
  if (!input.grounded) {
    return 'jump';
  }
  const speed2d = Math.hypot(input.vx, input.vz ?? 0);
  if (speed2d >= ANIM_RUN_SPEED_THRESHOLD_MS) {
    return input.vx * input.facing <= -ANIM_RUN_SPEED_THRESHOLD_MS ? 'run_back' : 'run_forward';
  }
  if (isPostRallyPhase(input.matchPhase)) {
    if (input.outcome === 'win') {
      return 'celebrate';
    }
    if (input.outcome === 'lose') {
      return 'disappointed';
    }
  }
  return 'idle';
}
