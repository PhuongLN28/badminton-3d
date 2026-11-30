import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { DT, SERVE_CONTACT_OFFSET_X, SERVE_CONTACT_Y } from '@shared/config';
import { serveWindupTicks } from '@shared/match/stateMachine';
import {
  IDLE_PAIR,
  holdPair,
  copyEvents,
  expectNoFailureWarnings,
  mutable,
  ofType,
  pressPair,
  startedMatch,
  stepN,
  stepUntilPhase,
} from './matchTestUtils';

/** Ticks the serve wind-up lasts (ticks): `SERVE_WINDUP` 0.15 s at 120 Hz. */
const SERVE_WINDUP_TICKS = 18;

let warn: MockInstance;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  expectNoFailureWarnings(warn);
  vi.restoreAllMocks();
});

describe('luồng giao cầu (D-027, D-028)', () => {
  const cases = [
    ['soft', 'LOW_SERVE'],
    ['power', 'HIGH_SERVE'],
    ['high', 'HIGH_SERVE'],
  ] as const;

  for (const [button, shot] of cases) {
    it(`nút ${button} -> ${shot}: chạm cầu đúng sau 18 tick ở độ cao 1.00 m, phát swing(serve), serve, hit rồi sang RALLY`, () => {
      expect(serveWindupTicks(DT)).toBe(SERVE_WINDUP_TICKS);
      const sim = startedMatch(0);
      stepUntilPhase(sim, 'AWAIT_SERVE');
      const pressEvents = copyEvents(sim.step(pressPair(0, button)));
      const pressTick = sim.state.rally.tick;
      expect(sim.state.phase).toBe('AWAIT_SERVE');
      expect(ofType(pressEvents, 'swing')).toEqual([
        { type: 'swing', tick: pressTick, player: 0, kind: 'serve', button },
      ]);
      expect(sim.state.rally.swings[0].phase).toBe('WINDUP');
      expect(sim.state.rally.players[0].swingState).toBe('WINDUP');

      // A second press during the wind-up changes nothing.
      const wait = stepN(sim, SERVE_WINDUP_TICKS - 1, pressPair(0, 'soft'));
      expect(ofType(wait, 'swing')).toHaveLength(0);
      expect(ofType(wait, 'hit')).toHaveLength(0);
      expect(ofType(wait, 'serve')).toHaveLength(0);
      expect(sim.state.phase).toBe('AWAIT_SERVE');
      expect(sim.state.shuttleHeld).toBe(true);

      const launch = copyEvents(sim.step(IDLE_PAIR));
      expect(sim.state.phase).toBe('RALLY');
      expect(sim.state.shuttleHeld).toBe(false);
      expect(sim.state.rally.hitsEnabled).toBe(true);
      expect(sim.state.rally.canJump).toEqual([true, true]);
      expect(sim.state.rally.shuttle.state).toBe('flying');
      expect(sim.state.serveInPlay).toBe(true);
      expect(sim.state.lastHitter).toBe(0);
      expect(sim.state.rally.lastHitter).toBe(0);
      expect(ofType(launch, 'serve')).toEqual([{ type: 'serve', tick: pressTick + 18, server: 0, shot }]);
      const hits = ofType(launch, 'hit');
      expect(hits).toHaveLength(1);
      const hit = hits[0];
      expect(hit).toMatchObject({
        tick: pressTick + 18,
        hitter: 0,
        shot,
        swing: 'serve',
        timing: 'PERFECT',
        timingOffsetS: 0,
      });
      expect(hit?.contact.y).toBeCloseTo(SERVE_CONTACT_Y, 12);
      expect(hit?.contact.x).toBeCloseTo(-2.6 + SERVE_CONTACT_OFFSET_X, 12);
      expect((hit?.v0.x ?? 0) > 0).toBe(true);
      // The serve event comes before the hit event.
      expect(launch.findIndex((ev) => ev.type === 'serve')).toBeLessThan(
        launch.findIndex((ev) => ev.type === 'hit'),
      );
    });
  }

  it('giao cầu của P2 bay về phía -x và LOW_SERVE rơi qua vạch giao cầu ngắn', () => {
    const sim = startedMatch(1);
    stepUntilPhase(sim, 'AWAIT_SERVE');
    sim.step(pressPair(1, 'soft'));
    const events = stepUntilPhase(sim, 'RALLY', 100);
    const hit = ofType(events, 'hit')[0];
    expect(hit?.hitter).toBe(1);
    expect(hit?.shot).toBe('LOW_SERVE');
    expect(hit?.contact.x).toBeCloseTo(2.6 - SERVE_CONTACT_OFFSET_X, 12);
    expect((hit?.v0.x ?? 0) < 0).toBe(true);
    // Let the shuttle fall without anyone hitting it: it lands on the P1 court past the short line.
    const landing = ofType(stepUntilPhase(sim, 'POINT_END', 1000), 'land');
    expect(landing).toHaveLength(1);
    expect(landing[0]?.x).toBeLessThan(-1.98);
    expect(landing[0]?.x).toBeGreaterThan(-6.7);
    // The receiver never touched it, the serve lands IN: the server wins.
    expect(sim.state.score).toEqual([0, 1]);
  });

  it('cầu nằm trong tay người giao (state idle) và đi theo người giao khi di chuyển', () => {
    const sim = startedMatch(0);
    stepUntilPhase(sim, 'AWAIT_SERVE');
    const shuttle = sim.state.rally.shuttle;
    expect(shuttle.pos).toEqual({ x: -2.6 + SERVE_CONTACT_OFFSET_X, y: SERVE_CONTACT_Y, z: 0 });
    stepN(sim, 30, holdPair(0, -1));
    const p1 = sim.state.rally.players[0];
    expect(p1.x).toBeLessThan(-2.6);
    expect(shuttle.state).toBe('idle');
    expect(shuttle.pos.x).toBeCloseTo(p1.x + SERVE_CONTACT_OFFSET_X, 12);
    expect(shuttle.pos.y).toBe(SERVE_CONTACT_Y);
    expect(sim.state.serve.pending).toBe(false);
    expect(sim.state.rally.swings[0].phase).toBe('READY');
  });

  it('chạm cầu khi người giao ở trên cao hơn 1.15 m: SERVE_TOO_HIGH, người nhận thắng, không có serve hay hit', () => {
    const sim = startedMatch(0);
    stepUntilPhase(sim, 'AWAIT_SERVE');
    sim.step(pressPair(0, 'high'));
    // Force the server off the ground so the contact point would be 1.20 m (the fault is unreachable by play).
    mutable(sim).rally.players[0].y = 0.2;
    const events = stepN(sim, SERVE_WINDUP_TICKS);
    expect(ofType(events, 'serve')).toHaveLength(0);
    expect(ofType(events, 'hit')).toHaveLength(0);
    const ends = ofType(events, 'rallyEnd');
    expect(ends).toHaveLength(1);
    expect(ends[0]).toMatchObject({ winner: 1, reason: 'SERVE_TOO_HIGH' });
    expect(sim.state.phase).toBe('POINT_END');
    expect(sim.state.score).toEqual([0, 1]);
    expect(sim.state.server).toBe(1);
    expect(sim.state.shuttleHeld).toBe(false);
  });

  it('cầu về tay người giao mỗi tick ở MATCH_INTRO, SERVE_SETUP và AWAIT_SERVE, dù bị dịch đi chỗ khác (D-028)', () => {
    const sim = startedMatch(0);
    const shuttle = mutable(sim).rally.shuttle;
    const hand = { x: -2.6 + SERVE_CONTACT_OFFSET_X, y: SERVE_CONTACT_Y, z: 0 };
    for (const phase of ['MATCH_INTRO', 'SERVE_SETUP', 'AWAIT_SERVE'] as const) {
      stepUntilPhase(sim, phase);
      expect(sim.state.phase).toBe(phase);
      shuttle.pos.x = 50;
      shuttle.pos.y = 9;
      shuttle.vel.y = 3;
      sim.step(IDLE_PAIR);
      expect(sim.state.phase).toBe(phase);
      expect(shuttle.pos).toEqual(hand);
      expect(shuttle.vel).toEqual({ x: 0, y: 0, z: 0 });
      expect(shuttle.state).toBe('idle');
    }
  });

  it('đổi tốc độ game giữa lúc wind-up không đổi độ dài wind-up đã chốt lúc nhấn (D-036)', () => {
    for (const [first, second] of [
      [1, 1.3],
      [1.3, 1],
    ] as const) {
      const sim = startedMatch(0, { gameSpeed: first });
      stepUntilPhase(sim, 'AWAIT_SERVE');
      const total = serveWindupTicks(DT * first);
      expect(total).toBe(first === 1 ? 18 : 14);
      sim.step(pressPair(0, 'high'));
      expect(sim.state.serve.windupTotalTicks).toBe(total);
      stepN(sim, 3);
      expect(sim.setGameSpeed(second)).toBe(true);
      expect(serveWindupTicks(DT * second)).not.toBe(total);
      stepN(sim, total - 3 - 1);
      expect(sim.state.phase).toBe('AWAIT_SERVE');
      stepN(sim, 1);
      expect(sim.state.phase).toBe('RALLY');
      expect(sim.state.serve.windupTotalTicks).toBe(0);
    }
  });

  it('pause giữa lúc giao: cú giao đang wind-up giữ nguyên, resume thì hoàn tất đúng tick', () => {
    const sim = startedMatch(0);
    stepUntilPhase(sim, 'AWAIT_SERVE');
    sim.step(pressPair(0, 'high'));
    stepN(sim, 5);
    expect(sim.state.serve.windupTicks).toBe(5);
    expect(sim.pause()).toBe(true);
    stepN(sim, 40);
    expect(sim.state.serve.windupTicks).toBe(5);
    expect(sim.resume()).toBe(true);
    stepN(sim, SERVE_WINDUP_TICKS - 5 - 1);
    expect(sim.state.phase).toBe('AWAIT_SERVE');
    stepN(sim, 1);
    expect(sim.state.phase).toBe('RALLY');
  });
});

