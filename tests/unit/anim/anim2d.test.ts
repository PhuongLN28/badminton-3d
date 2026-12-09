import { describe, expect, it } from 'vitest';
import {
  ANIM_LUNGE_MAX_SHUTTLE_Y_M,
  ANIM_LUNGE_MIN_DIST_M,
  ANIM_RUN_SPEED_THRESHOLD_MS,
  DT,
  HITBOX_UNDERHAND,
  SWING_ACTIVE,
  SWING_WINDUP,
} from '@shared/config';
import {
  ANIM_CLIPS,
  computeRacketHeadLocalOut,
  createZeroPose,
  getClipContactTimeS,
  sampleClipPoseOut,
} from '../../../src/client/anim/keyframes';
import { resolvePlayerAnimState } from '../../../src/client/anim/stateMachine';
import type { AnimStateInput } from '../../../src/client/anim/types';

function makeInput(partial: Partial<AnimStateInput> = {}): AnimStateInput {
  return {
    grounded: partial.grounded ?? true,
    vx: partial.vx ?? 0,
    vz: partial.vz ?? 0,
    facing: partial.facing ?? 1,
    swingPhase: partial.swingPhase ?? 'READY',
    swingKind: partial.swingKind ?? null,
    matchPhase: partial.matchPhase ?? 'RALLY',
    outcome: partial.outcome ?? null,
    ...(partial.shuttleY !== undefined ? { shuttleY: partial.shuttleY } : {}),
    ...(partial.shuttleHorizDistM !== undefined
      ? { shuttleHorizDistM: partial.shuttleHorizDistM }
      : {}),
  };
}

describe('Animation 2D & Lunge (GAME_SPEC §15.14, Phase 8)', () => {
  it('P8-U10 Ánh xạ animation 2D: idle, run_forward, run_back, run_side_left/right theo facing, lunge khi vung thấp xa tầm với', () => {
    // 1. Standing still -> idle
    expect(resolvePlayerAnimState(makeInput({ vx: 0, vz: 0, facing: 1 }))).toBe('idle');
    expect(
      resolvePlayerAnimState(
        makeInput({ vx: ANIM_RUN_SPEED_THRESHOLD_MS * 0.4, vz: ANIM_RUN_SPEED_THRESHOLD_MS * 0.4, facing: -1 }),
      ),
    ).toBe('idle');

    // 2. Dominant forward / backward component relative to facing
    expect(resolvePlayerAnimState(makeInput({ vx: 4.0, vz: 1.0, facing: 1 }))).toBe('run_forward');
    expect(resolvePlayerAnimState(makeInput({ vx: -4.0, vz: 1.0, facing: 1 }))).toBe('run_back');
    expect(resolvePlayerAnimState(makeInput({ vx: -4.0, vz: -1.0, facing: -1 }))).toBe('run_forward');
    expect(resolvePlayerAnimState(makeInput({ vx: 4.0, vz: -1.0, facing: -1 }))).toBe('run_back');

    // 3. Dominant lateral component -> run_side_right / run_side_left symmetric with facing
    // P1 facing = +1: +Z is player's right, -Z is player's left
    expect(resolvePlayerAnimState(makeInput({ vx: 0.5, vz: 3.5, facing: 1 }))).toBe('run_side_right');
    expect(resolvePlayerAnimState(makeInput({ vx: 0.5, vz: -3.5, facing: 1 }))).toBe('run_side_left');
    // P2 facing = -1: -Z is player's right, +Z is player's left
    expect(resolvePlayerAnimState(makeInput({ vx: -0.5, vz: -3.5, facing: -1 }))).toBe('run_side_right');
    expect(resolvePlayerAnimState(makeInput({ vx: -0.5, vz: 3.5, facing: -1 }))).toBe('run_side_left');

    // 4. Lunge triggers on grounded underhand swing when shuttle is low and far from player center
    expect(
      resolvePlayerAnimState(
        makeInput({
          grounded: true,
          swingPhase: 'ACTIVE',
          swingKind: 'underhand',
          shuttleY: ANIM_LUNGE_MAX_SHUTTLE_Y_M - 0.3,
          shuttleHorizDistM: ANIM_LUNGE_MIN_DIST_M + 0.2,
        }),
      ),
    ).toBe('lunge');

    // Close or high or airborne or omitted shuttle telemetry stays swing_underhand
    expect(
      resolvePlayerAnimState(
        makeInput({
          grounded: true,
          swingPhase: 'ACTIVE',
          swingKind: 'underhand',
          shuttleY: 0.6,
          shuttleHorizDistM: ANIM_LUNGE_MIN_DIST_M - 0.3,
        }),
      ),
    ).toBe('swing_underhand');
    expect(
      resolvePlayerAnimState(
        makeInput({
          grounded: false,
          swingPhase: 'ACTIVE',
          swingKind: 'underhand',
          shuttleY: 0.6,
          shuttleHorizDistM: 1.0,
        }),
      ),
    ).toBe('swing_underhand');
    expect(
      resolvePlayerAnimState(
        makeInput({
          grounded: true,
          swingPhase: 'ACTIVE',
          swingKind: 'underhand',
        }),
      ),
    ).toBe('swing_underhand');

    // 5. Verify lunge keyframe clip contact timing & FK racket head reach inside HITBOX_UNDERHAND
    const lungeClip = ANIM_CLIPS.lunge;
    const activeCenterS = SWING_WINDUP + SWING_ACTIVE / 2;
    const lungeContactS = getClipContactTimeS(lungeClip);
    expect(lungeContactS).not.toBeNull();
    expect(Math.abs(lungeContactS! - activeCenterS)).toBeLessThanOrEqual(DT + 1e-9);

    const pose = createZeroPose();
    const head = { x: 0, y: 0, z: 0 };
    sampleClipPoseOut(lungeClip, lungeContactS!, pose);
    computeRacketHeadLocalOut(pose, head);
    const dist = Math.hypot(head.x - HITBOX_UNDERHAND.offsetX, head.y - HITBOX_UNDERHAND.offsetY);
    expect(dist).toBeLessThanOrEqual(HITBOX_UNDERHAND.radius);
  });
});
