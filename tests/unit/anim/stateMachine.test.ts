import { describe, expect, it } from 'vitest';
import { ANIM_RUN_SPEED_THRESHOLD_MS } from '@shared/config';
import { resolvePlayerAnimState } from '../../../src/client/anim/stateMachine';
import type { AnimStateInput } from '../../../src/client/anim/types';

function makeInput(partial: Partial<AnimStateInput> = {}): AnimStateInput {
  return {
    grounded: partial.grounded ?? true,
    vx: partial.vx ?? 0,
    facing: partial.facing ?? 1,
    swingPhase: partial.swingPhase ?? 'READY',
    swingKind: partial.swingKind ?? null,
    matchPhase: partial.matchPhase ?? 'RALLY',
    outcome: partial.outcome ?? null,
  };
}

describe('Animation state machine (resolvePlayerAnimState)', () => {
  it('P6-U01 Ánh xạ animation: đủ 10 trạng thái cho cả P1 và P2', () => {
    // 1. Đứng yên trên đất -> idle
    expect(resolvePlayerAnimState(makeInput({ grounded: true, vx: 0, facing: 1 }))).toBe('idle');
    expect(
      resolvePlayerAnimState(
        makeInput({ grounded: true, vx: ANIM_RUN_SPEED_THRESHOLD_MS * 0.5, facing: -1 }),
      ),
    ).toBe('idle');

    // 2. Chạy về lưới -> run_forward; lùi -> run_back (đối xứng P1 facing=+1 và P2 facing=-1)
    expect(resolvePlayerAnimState(makeInput({ vx: 3.0, facing: 1 }))).toBe('run_forward');
    expect(resolvePlayerAnimState(makeInput({ vx: -3.0, facing: 1 }))).toBe('run_back');
    expect(resolvePlayerAnimState(makeInput({ vx: -3.0, facing: -1 }))).toBe('run_forward');
    expect(resolvePlayerAnimState(makeInput({ vx: 3.0, facing: -1 }))).toBe('run_back');

    // 3. Trên không -> jump
    expect(resolvePlayerAnimState(makeInput({ grounded: false, vx: 2.0 }))).toBe('jump');

    // 4. Các trạng thái vung vợt (WINDUP, ACTIVE, RECOVERY) ưu tiên cao hơn chạy và nhảy
    expect(
      resolvePlayerAnimState(
        makeInput({ grounded: true, vx: 4.0, swingPhase: 'WINDUP', swingKind: 'overhead' }),
      ),
    ).toBe('swing_overhead');
    expect(
      resolvePlayerAnimState(
        makeInput({ grounded: false, swingPhase: 'ACTIVE', swingKind: 'overhead' }),
      ),
    ).toBe('swing_overhead');
    expect(
      resolvePlayerAnimState(
        makeInput({ grounded: true, swingPhase: 'ACTIVE', swingKind: 'mid' }),
      ),
    ).toBe('swing_mid');
    expect(
      resolvePlayerAnimState(
        makeInput({ grounded: true, swingPhase: 'RECOVERY', swingKind: 'underhand' }),
      ),
    ).toBe('swing_underhand');
    expect(
      resolvePlayerAnimState(
        makeInput({
          grounded: true,
          swingPhase: 'WINDUP',
          swingKind: 'serve',
          matchPhase: 'AWAIT_SERVE',
        }),
      ),
    ).toBe('serve');

    // 5. Hết pha / hết ván / hết trận -> celebrate / disappointed (khi đứng yên trên đất)
    expect(
      resolvePlayerAnimState(
        makeInput({ matchPhase: 'POINT_END', outcome: 'win', grounded: true, vx: 0 }),
      ),
    ).toBe('celebrate');
    expect(
      resolvePlayerAnimState(
        makeInput({ matchPhase: 'GAME_END', outcome: 'lose', grounded: true, vx: 0 }),
      ),
    ).toBe('disappointed');
    expect(
      resolvePlayerAnimState(
        makeInput({ matchPhase: 'MATCH_END', outcome: 'win', grounded: true, vx: 0 }),
      ),
    ).toBe('celebrate');

    // Nếu người chơi vẫn đang chạy hoặc nhảy trong POINT_END thì ưu tiên nhảy/chạy
    expect(
      resolvePlayerAnimState(
        makeInput({ matchPhase: 'POINT_END', outcome: 'win', grounded: true, vx: 2.5, facing: 1 }),
      ),
    ).toBe('run_forward');
    expect(
      resolvePlayerAnimState(
        makeInput({ matchPhase: 'POINT_END', outcome: 'lose', grounded: false, vx: 0 }),
      ),
    ).toBe('jump');
  });
});
