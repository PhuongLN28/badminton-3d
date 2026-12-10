import { describe, expect, it } from 'vitest';
import type { MatchPhase } from '@shared/types';
import {
  resolveEarAnimState,
  resolvePlayerAnimState,
} from '../../../src/client/anim/stateMachine';
import type { AnimStateInput } from '../../../src/client/anim/types';

function makeAnimInput(partial: Partial<AnimStateInput> = {}): AnimStateInput {
  return {
    grounded: partial.grounded ?? true,
    vx: partial.vx ?? 0,
    vz: partial.vz ?? 0,
    facing: partial.facing ?? 1,
    swingPhase: partial.swingPhase ?? 'READY',
    swingKind: partial.swingKind ?? null,
    matchPhase: partial.matchPhase ?? 'RALLY',
    outcome: partial.outcome ?? null,
    ...(partial.character !== undefined ? { character: partial.character } : {}),
  };
}

describe('Plush state machine: ear channel & character celebrations (P9-U04, P9-U05)', () => {
  it('P9-U04 Trạng thái tai: RALLY/vung -> ears_up; thua điểm đến hết POINT_END -> ears_down; còn lại -> ears_idle', () => {
    const allPhases: readonly MatchPhase[] = [
      'MENU',
      'MATCH_INTRO',
      'SERVE_SETUP',
      'AWAIT_SERVE',
      'RALLY',
      'POINT_END',
      'GAME_END',
      'MATCH_END',
      'PAUSED',
    ];

    // 1. RALLY -> ears_up regardless of outcome
    expect(resolveEarAnimState({ matchPhase: 'RALLY', swingPhase: 'READY', outcome: null })).toBe(
      'ears_up',
    );
    expect(resolveEarAnimState({ matchPhase: 'RALLY', swingPhase: 'READY', outcome: 'lose' })).toBe(
      'ears_up',
    );

    // 2. Any active swing phase -> ears_up even outside RALLY (e.g. MENU / AWAIT_SERVE)
    for (const sp of ['WINDUP', 'ACTIVE', 'RECOVERY'] as const) {
      expect(resolveEarAnimState({ matchPhase: 'MENU', swingPhase: sp, outcome: null })).toBe(
        'ears_up',
      );
      expect(resolveEarAnimState({ matchPhase: 'AWAIT_SERVE', swingPhase: sp, outcome: null })).toBe(
        'ears_up',
      );
    }

    // 3. Post-rally lose -> ears_down
    for (const postPhase of ['POINT_END', 'GAME_END', 'MATCH_END'] as const) {
      expect(
        resolveEarAnimState({ matchPhase: postPhase, swingPhase: 'READY', outcome: 'lose' }),
      ).toBe('ears_down');
      expect(
        resolveEarAnimState({ matchPhase: postPhase, swingPhase: 'READY', outcome: 'win' }),
      ).toBe('ears_idle');
      expect(
        resolveEarAnimState({ matchPhase: postPhase, swingPhase: 'READY', outcome: null }),
      ).toBe('ears_idle');
    }

    // 4. All other non-rally phases with READY swing -> ears_idle
    for (const phase of allPhases) {
      if (
        phase === 'RALLY' ||
        phase === 'POINT_END' ||
        phase === 'GAME_END' ||
        phase === 'MATCH_END'
      ) {
        continue;
      }
      expect(resolveEarAnimState({ matchPhase: phase, swingPhase: 'READY', outcome: 'lose' })).toBe(
        'ears_idle',
      );
      expect(resolveEarAnimState({ matchPhase: phase, swingPhase: 'READY', outcome: null })).toBe(
        'ears_idle',
      );
    }
  });

  it('P9-U05 Ăn mừng riêng: thắng điểm Minh -> celebrate_belly, Lan -> celebrate_ears; thua -> disappointed', () => {
    for (const phase of ['POINT_END', 'GAME_END', 'MATCH_END'] as const) {
      expect(
        resolvePlayerAnimState(
          makeAnimInput({ matchPhase: phase, outcome: 'win', character: 'minh' }),
        ),
      ).toBe('celebrate_belly');
      expect(
        resolvePlayerAnimState(
          makeAnimInput({ matchPhase: phase, outcome: 'win', character: 'lan' }),
        ),
      ).toBe('celebrate_ears');
      expect(
        resolvePlayerAnimState(makeAnimInput({ matchPhase: phase, outcome: 'win' })),
      ).toBe('celebrate');

      expect(
        resolvePlayerAnimState(
          makeAnimInput({ matchPhase: phase, outcome: 'lose', character: 'minh' }),
        ),
      ).toBe('disappointed');
      expect(
        resolvePlayerAnimState(
          makeAnimInput({ matchPhase: phase, outcome: 'lose', character: 'lan' }),
        ),
      ).toBe('disappointed');
    }
  });
});
