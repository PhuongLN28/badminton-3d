import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DT,
  GAME_END_S,
  MATCH_INTRO_S,
  POINT_END_S,
  SERVE_SETUP_S,
  SERVE_WINDUP,
} from '@shared/config';
import {
  PAUSABLE_PHASES,
  canTransition,
  phaseDurationTicks,
  serveWindupTicks,
  tryTransition,
} from '@shared/match/stateMachine';
import type { MatchPhase } from '@shared/types';

const ALL_PHASES: readonly MatchPhase[] = [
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

/** Legal transitions that do not involve PAUSED as the source or target (GAME_SPEC §7.4). */
const FLOW_TRANSITIONS: ReadonlyArray<readonly [MatchPhase, MatchPhase]> = [
  ['MENU', 'MATCH_INTRO'],
  ['MATCH_INTRO', 'SERVE_SETUP'],
  ['SERVE_SETUP', 'AWAIT_SERVE'],
  ['AWAIT_SERVE', 'RALLY'],
  ['AWAIT_SERVE', 'POINT_END'],
  ['RALLY', 'POINT_END'],
  ['POINT_END', 'SERVE_SETUP'],
  ['POINT_END', 'GAME_END'],
  ['GAME_END', 'SERVE_SETUP'],
  ['GAME_END', 'MATCH_END'],
  ['MATCH_END', 'MENU'],
  ['MATCH_END', 'MATCH_INTRO'],
];

/** Phases the match may be paused from (GAME_SPEC §7.4: MATCH_INTRO..GAME_END). */
const PAUSABLE: readonly MatchPhase[] = [
  'MATCH_INTRO',
  'SERVE_SETUP',
  'AWAIT_SERVE',
  'RALLY',
  'POINT_END',
  'GAME_END',
];

/** Step duration at game speed 1.3 (s). */
const STEP_S_AT_1_3 = DT * 1.3;

afterEach(() => {
  vi.restoreAllMocks();
});

function isLegal(from: MatchPhase, to: MatchPhase, pausedFrom: MatchPhase | null): boolean {
  if (FLOW_TRANSITIONS.some(([a, b]) => a === from && b === to)) {
    return true;
  }
  if (to === 'PAUSED') {
    return PAUSABLE.includes(from);
  }
  if (from === 'PAUSED') {
    return to === 'MENU' || to === 'MATCH_INTRO' || (pausedFrom !== null && to === pausedFrom);
  }
  return false;
}

describe('match state machine transition table (GAME_SPEC §7.4, D-026)', () => {
  it('PAUSABLE_PHASES là MATCH_INTRO..GAME_END', () => {
    expect([...PAUSABLE_PHASES]).toEqual(PAUSABLE);
  });

  it('mọi chuyển hợp lệ trả true, không console.warn', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const [from, to] of FLOW_TRANSITIONS) {
      expect(canTransition(from, to), `${from} -> ${to}`).toBe(true);
      expect(tryTransition(from, to), `${from} -> ${to}`).toBe(true);
    }
    for (const from of PAUSABLE) {
      expect(canTransition(from, 'PAUSED'), `${from} -> PAUSED`).toBe(true);
      expect(tryTransition(from, 'PAUSED'), `${from} -> PAUSED`).toBe(true);
      expect(canTransition('PAUSED', from, from), `PAUSED -> ${from}`).toBe(true);
      expect(tryTransition('PAUSED', from, from), `PAUSED -> ${from}`).toBe(true);
    }
    expect(canTransition('PAUSED', 'MENU', 'RALLY')).toBe(true);
    expect(canTransition('PAUSED', 'MATCH_INTRO', 'RALLY')).toBe(true);
    expect(canTransition('PAUSED', 'MENU')).toBe(true);
    expect(canTransition('PAUSED', 'MATCH_INTRO')).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it('các chuyển cấm bị từ chối: RALLY→MENU, MENU→PAUSED, MATCH_END→PAUSED, POINT_END→RALLY', () => {
    const forbidden: ReadonlyArray<readonly [MatchPhase, MatchPhase]> = [
      ['RALLY', 'MENU'],
      ['MENU', 'PAUSED'],
      ['MATCH_END', 'PAUSED'],
      ['POINT_END', 'RALLY'],
    ];
    for (const [from, to] of forbidden) {
      expect(canTransition(from, to), `${from} -> ${to}`).toBe(false);
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      expect(tryTransition(from, to), `${from} -> ${to}`).toBe(false);
      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    }
  });

  it('PAUSED chỉ quay về đúng pausedFrom, hoặc sang MENU / MATCH_INTRO', () => {
    for (const pausedFrom of PAUSABLE) {
      for (const to of ALL_PHASES) {
        const expected = to === pausedFrom || to === 'MENU' || to === 'MATCH_INTRO';
        expect(canTransition('PAUSED', to, pausedFrom), `PAUSED(${pausedFrom}) -> ${to}`).toBe(
          expected,
        );
      }
    }
    // Without a recorded source phase PAUSED can only leave to MENU or MATCH_INTRO.
    for (const to of ALL_PHASES) {
      const expected = to === 'MENU' || to === 'MATCH_INTRO';
      expect(canTransition('PAUSED', to, null), `PAUSED(null) -> ${to}`).toBe(expected);
      expect(canTransition('PAUSED', to), `PAUSED(undefined) -> ${to}`).toBe(expected);
    }
    // A pausedFrom that is not a pausable phase never lets the match resume into it.
    expect(canTransition('PAUSED', 'MENU', 'MENU')).toBe(true);
    expect(canTransition('PAUSED', 'MATCH_END', 'MATCH_END')).toBe(false);
    expect(canTransition('PAUSED', 'PAUSED', 'PAUSED')).toBe(false);
  });

  it('toàn bộ 81 cặp (from, to) khớp bảng hợp lệ; mỗi lần bị từ chối đúng 1 console.warn', () => {
    let legalCount = 0;
    for (const from of ALL_PHASES) {
      for (const to of ALL_PHASES) {
        const pausedFrom: MatchPhase | null = from === 'PAUSED' ? 'RALLY' : null;
        const expected = isLegal(from, to, pausedFrom);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        expect(tryTransition(from, to, pausedFrom), `${from} -> ${to}`).toBe(expected);
        expect(warn, `${from} -> ${to}`).toHaveBeenCalledTimes(expected ? 0 : 1);
        warn.mockRestore();
        legalCount += expected ? 1 : 0;
      }
    }
    // 12 flow transitions + 6 pause + (PAUSED -> RALLY, MENU, MATCH_INTRO) = 21.
    expect(legalCount).toBe(21);
  });

  it('một phase không chuyển sang chính nó', () => {
    for (const phase of ALL_PHASES) {
      expect(canTransition(phase, phase, phase)).toBe(false);
    }
  });
});

describe('match phase durations in ticks (D-036)', () => {
  it('120 Hz, game speed 1: MATCH_INTRO 180, SERVE_SETUP 96, POINT_END 180, GAME_END 360, windup 18', () => {
    expect(phaseDurationTicks('MATCH_INTRO', DT)).toBe(180);
    expect(phaseDurationTicks('SERVE_SETUP', DT)).toBe(96);
    expect(phaseDurationTicks('POINT_END', DT)).toBe(180);
    expect(phaseDurationTicks('GAME_END', DT)).toBe(360);
    expect(serveWindupTicks(DT)).toBe(18);
  });

  it('game speed 1.3: max(1, round(S / stepDtS)) lúc vào phase', () => {
    expect(phaseDurationTicks('MATCH_INTRO', STEP_S_AT_1_3)).toBe(
      Math.max(1, Math.round(MATCH_INTRO_S / STEP_S_AT_1_3)),
    );
    expect(phaseDurationTicks('SERVE_SETUP', STEP_S_AT_1_3)).toBe(
      Math.max(1, Math.round(SERVE_SETUP_S / STEP_S_AT_1_3)),
    );
    expect(phaseDurationTicks('POINT_END', STEP_S_AT_1_3)).toBe(
      Math.max(1, Math.round(POINT_END_S / STEP_S_AT_1_3)),
    );
    expect(phaseDurationTicks('GAME_END', STEP_S_AT_1_3)).toBe(
      Math.max(1, Math.round(GAME_END_S / STEP_S_AT_1_3)),
    );
    expect(serveWindupTicks(STEP_S_AT_1_3)).toBe(
      Math.max(1, Math.round(SERVE_WINDUP / STEP_S_AT_1_3)),
    );
    // Hand-computed values: 1.5 s -> 138.46, 0.8 s -> 73.85, 3.0 s -> 276.92, 0.15 s -> 13.85 ticks.
    expect(phaseDurationTicks('MATCH_INTRO', STEP_S_AT_1_3)).toBe(138);
    expect(phaseDurationTicks('SERVE_SETUP', STEP_S_AT_1_3)).toBe(74);
    expect(phaseDurationTicks('POINT_END', STEP_S_AT_1_3)).toBe(138);
    expect(phaseDurationTicks('GAME_END', STEP_S_AT_1_3)).toBe(277);
    expect(serveWindupTicks(STEP_S_AT_1_3)).toBe(14);
  });

  it('phase không có hạn thời gian trả 0; phase có hạn dài ít nhất 1 tick', () => {
    for (const phase of ['MENU', 'AWAIT_SERVE', 'RALLY', 'MATCH_END', 'PAUSED'] as const) {
      expect(phaseDurationTicks(phase, DT), phase).toBe(0);
    }
    // A step far longer than any phase still gives one tick, never 0.
    for (const phase of ['MATCH_INTRO', 'SERVE_SETUP', 'POINT_END', 'GAME_END'] as const) {
      expect(phaseDurationTicks(phase, 100), phase).toBe(1);
    }
    expect(serveWindupTicks(100)).toBe(1);
  });

  it('bước thời gian không hợp lệ rơi về DT, không NaN và không ném lỗi', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(phaseDurationTicks('MATCH_INTRO', bad)).toBe(180);
      expect(serveWindupTicks(bad)).toBe(18);
    }
  });
});
