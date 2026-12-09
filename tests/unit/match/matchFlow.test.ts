import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import {
  DT,
  MATCH_INTRO_S,
  PLAYER_INITIAL_X,
  POINT_END_S,
  RECEIVER_X,
  SERVER_MAX_ABS_X,
  SERVER_MIN_ABS_X,
  SERVER_X,
  SERVE_CONTACT_OFFSET_X,
} from '@shared/config';
import {
  applyRallyEvents,
  changePhase,
  createMatchSim,
  type MatchSim,
} from '@shared/match/matchSim';
import { spawnRallyShuttle } from '@shared/match/rallySim';
import { phaseDurationTicks, serveWindupTicks } from '@shared/match/stateMachine';
import { predictUntil } from '@shared/physics/flight';
import { DEFAULT_PHYSICS_CONFIG } from '@shared/physics/shuttle';
import { judgeHit } from '@shared/rules/rallyJudge';
import type { SimEvent, Vec3 } from '@shared/types';
import {
  IDLE_PAIR,
  SEED_P1_SERVES,
  copyEvents,
  expectNoFailureWarnings,
  holdPair,
  mutable,
  ofType,
  playPointWonBy,
  playPoints,
  pressPair,
  servePoint,
  startedMatch,
  stateDigest,
  stepN,
  stepUntilPhase,
  stepUntilSwingReady,
} from './matchTestUtils';

/** Steps from `startMatch` to AWAIT_SERVE: MATCH_INTRO 180 + SERVE_SETUP 96 (ticks at 120 Hz, speed 1). */
const STEPS_TO_AWAIT_SERVE = 276;
/** POINT_END length (ticks): 1.5 s at 120 Hz. */
const POINT_END_TICKS = 180;
/** Ticks between the press of a swing button and the shuttle entering the hitbox (ticks). */
const PRESS_LEAD_TICKS = 18;

let warn: MockInstance;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  expectNoFailureWarnings(warn);
  vi.restoreAllMocks();
});

describe('máy trạng thái trận đấu', () => {
  const refusedTransitions = (): void => {
    const sim = startedMatch(0);
    servePoint(sim);
    expect(sim.state.phase).toBe('RALLY');

    // RALLY -> MENU is refused: false, the phase stays, exactly one warning.
    warn.mockClear();
    expect(sim.quitToMenu()).toBe(false);
    expect(sim.state.phase).toBe('RALLY');
    expect(warn).toHaveBeenCalledTimes(1);

    // Other refused moves leave the state alone.
    const m = mutable(sim);
    warn.mockClear();
    expect(changePhase(m, 'SERVE_SETUP')).toBe(false);
    expect(changePhase(m, 'MATCH_END')).toBe(false);
    expect(m.phase).toBe('RALLY');
    expect(warn).toHaveBeenCalledTimes(2);

    // MENU -> PAUSED and MATCH_END -> PAUSED are refused (pause() is silent, changePhase warns).
    const menu = createMatchSim();
    expect(menu.pause()).toBe(false);
    expect(menu.state.phase).toBe('MENU');
    warn.mockClear();
    expect(changePhase(mutable(menu), 'PAUSED')).toBe(false);
    expect(menu.state.phase).toBe('MENU');
    expect(warn).toHaveBeenCalledTimes(1);

    const finished = startedMatch(0);
    playPoints(finished, [0, 0, 0, 0, 0]);
    stepUntilPhase(finished, 'MATCH_END');
    expect(finished.state.phase).toBe('MATCH_END');
    expect(finished.pause()).toBe(false);
    warn.mockClear();
    expect(changePhase(mutable(finished), 'PAUSED')).toBe(false);
    expect(finished.state.phase).toBe('MATCH_END');
    expect(warn).toHaveBeenCalledTimes(1);

    // POINT_END -> RALLY is refused.
    const point = startedMatch(0);
    playPointWonBy(point, 0);
    expect(point.state.phase).toBe('POINT_END');
    warn.mockClear();
    expect(changePhase(mutable(point), 'RALLY')).toBe(false);
    expect(point.state.phase).toBe('POINT_END');
    expect(warn).toHaveBeenCalledTimes(1);
  };

  const pointEndDuration = (): void => {
    expect(phaseDurationTicks('POINT_END', DT)).toBe(POINT_END_TICKS);
    expect(POINT_END_S / DT).toBeCloseTo(POINT_END_TICKS, 9);
    const sim = startedMatch(0);
    servePoint(sim);
    sim.forceLanding(3);

    const first = ofType(sim.step(IDLE_PAIR), 'rallyEnd');
    expect(first).toHaveLength(1);
    expect(sim.state.phase).toBe('POINT_END');
    for (let step = 2; step <= POINT_END_TICKS; step += 1) {
      sim.step(IDLE_PAIR);
      expect(sim.state.phase).toBe('POINT_END');
    }
    sim.step(IDLE_PAIR);
    expect(sim.state.phase).toBe('SERVE_SETUP');
  };

  const pauseAndResume = (): void => {
    const sim = startedMatch(0);
    servePoint(sim);
    stepN(sim, 7);
    const ticksBefore = sim.state.phaseTicks;
    const rallyTick = sim.state.rally.tick;
    const digest = stateDigest(sim.state);

    expect(sim.pause()).toBe(true);
    expect(sim.state.phase).toBe('PAUSED');
    expect(sim.state.pausedFrom).toBe('RALLY');
    for (let i = 0; i < 50; i += 1) {
      expect(sim.step(IDLE_PAIR)).toHaveLength(0);
    }
    expect(sim.state.rally.tick).toBe(rallyTick);
    expect(sim.state.phaseTicks).toBe(ticksBefore);
    expect(stateDigest(sim.state).replace('"PAUSED","RALLY"', '"RALLY",null')).toBe(digest);

    expect(sim.resume()).toBe(true);
    expect(sim.state.phase).toBe('RALLY');
    expect(sim.state.pausedFrom).toBeNull();
    expect(sim.state.phaseTicks).toBe(ticksBefore);
    sim.step(IDLE_PAIR);
    expect(sim.state.rally.tick).toBe(rallyTick + 1);
    expect(sim.state.phaseTicks).toBe(ticksBefore + 1);

    // resume and togglePause on a running match do nothing / pause it.
    expect(sim.resume()).toBe(false);
    expect(sim.togglePause()).toBe(true);
    expect(sim.state.phase).toBe('PAUSED');
    expect(sim.togglePause()).toBe(true);
    expect(sim.state.phase).toBe('RALLY');
  };

  it('P4-U11 chuyển không hợp lệ bị từ chối kèm cảnh báo; POINT_END đúng 180 step rồi sang SERVE_SETUP; pause rồi resume giữ nguyên phaseTicks', () => {
    refusedTransitions();
    pointEndDuration();
    pauseAndResume();
  });

  it('pause chỉ từ MATCH_INTRO..GAME_END, không có ở online; startMatch từ phase đang chạy dừng rồi chơi lại', () => {
    const online = createMatchSim({ mode: 'online', seed: SEED_P1_SERVES });
    expect(online.startMatch()).toBe(true);
    stepN(online, 5);
    expect(online.pause()).toBe(false);
    expect(online.state.phase).toBe('MATCH_INTRO');

    const sim = startedMatch(0);
    servePoint(sim);
    expect(sim.startMatch({ seed: 99, pointsToWin: 11 })).toBe(true);
    expect(sim.state.phase).toBe('MATCH_INTRO');
    expect(sim.state.pausedFrom).toBeNull();
    expect(sim.state.cfg.seed).toBe(99);
    expect(sim.state.cfg.pointsToWin).toBe(11);
    expect(sim.state.rules.pointsToWin).toBe(11);
    expect(sim.state.score).toEqual([0, 0]);
    expect(sim.state.phaseTicks).toBe(0);

    // restart and quit from the pause menu (D-026), rematch from the result screen.
    stepN(sim, 30);
    sim.pause();
    expect(sim.restart()).toBe(true);
    expect(sim.state.phase).toBe('MATCH_INTRO');
    expect(sim.state.pausedFrom).toBeNull();
    sim.pause();
    expect(sim.quitToMenu()).toBe(true);
    expect(sim.state.phase).toBe('MENU');
    expect(sim.state.rally.hitsEnabled).toBe(true);
    expect(sim.state.rally.canJump).toEqual([true, true]);
    expect(sim.state.rally.players[0].x).toBe(-PLAYER_INITIAL_X);
    expect(sim.state.rally.players[1].x).toBe(PLAYER_INITIAL_X);
    expect(sim.state.shuttleHeld).toBe(false);
    expect(sim.state.rally.shuttle.state).toBe('idle');

    warn.mockClear();
    expect(sim.restart()).toBe(false);
    expect(sim.rematch()).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('thời lượng phase theo tốc độ game: gameSpeed 1.2 rút ngắn MATCH_INTRO còn round(1.5 / (DT * 1.2)) tick', () => {
    const sim = createMatchSim({ gameSpeed: 1.2, seed: SEED_P1_SERVES });
    expect(sim.state.stepDtS).toBe(DT * 1.2);
    sim.startMatch();
    const expected = Math.round(MATCH_INTRO_S / (DT * 1.2));
    expect(expected).toBe(150);
    expect(sim.state.phaseDurationTicks).toBe(expected);
    stepN(sim, expected - 1);
    expect(sim.state.phase).toBe('MATCH_INTRO');
    stepN(sim, 1);
    expect(sim.state.phase).toBe('SERVE_SETUP');
    expect(serveWindupTicks(DT * 1.2)).toBe(Math.round(0.15 / (DT * 1.2)));
    expect(sim.setGameSpeed(0)).toBe(false);
    expect(sim.setGameSpeed(Number.NaN)).toBe(false);
  });
});

describe('vị trí giao và nhận', () => {
  const positionsAtServeSetup = (): void => {
    expect(SERVER_X).toBe(2.6);
    expect(RECEIVER_X).toBe(3.0);
    const sim = startedMatch(0);
    expect(sim.state.server).toBe(0);
    stepN(sim, STEPS_TO_AWAIT_SERVE - 1);
    expect(sim.state.phase).toBe('SERVE_SETUP');
    stepN(sim, 1);
    expect(sim.state.phase).toBe('AWAIT_SERVE');
    const { players } = sim.state.rally;
    expect(players[0].x).toBe(-2.6);
    expect(players[1].x).toBe(3.0);
    expect(players[0].grounded && players[1].grounded).toBe(true);
    expect(sim.state.rally.hitsEnabled).toBe(false);
    expect(sim.state.rally.canJump).toEqual([false, true]);
    expect(sim.state.shuttleHeld).toBe(true);
    expect(sim.state.rally.shuttle.state).toBe('idle');
  };

  const positionsAfterP2Point = (): void => {
    const sim = startedMatch(0);
    playPointWonBy(sim, 1);
    expect(sim.state.server).toBe(1);
    // Players run around during POINT_END; SERVE_SETUP teleports them to the serve spots.
    stepN(sim, 60, [
      { moveX: 1, moveZ: 0, jump: false, swing: null, aim: 0, aimSide: 0, sprint: false },
      { moveX: -1, moveZ: 0, jump: false, swing: null, aim: 0, aimSide: 0, sprint: false },
    ]);
    stepUntilPhase(sim, 'SERVE_SETUP');
    expect(sim.state.rally.players[1].x).toBe(2.6);
    expect(sim.state.rally.players[0].x).toBe(-3.0);
    stepUntilPhase(sim, 'AWAIT_SERVE');
    expect(sim.state.rally.players[1].x).toBe(2.6);
    expect(sim.state.rally.players[0].x).toBe(-3.0);
    expect(sim.state.rally.canJump).toEqual([true, false]);
    expect(sim.state.rally.shuttle.pos.x).toBeCloseTo(2.6 - SERVE_CONTACT_OFFSET_X, 9);
  };

  const serverLimits = (): void => {
    const sim = startedMatch(0);
    stepUntilPhase(sim, 'AWAIT_SERVE');

    stepN(sim, 120, holdPair(0, 1));
    expect(sim.state.rally.players[0].x).toBe(-SERVER_MIN_ABS_X);
    expect(sim.state.rally.players[0].x).toBe(-1.98);
    expect(sim.state.rally.players[0].vx).toBe(0);

    stepN(sim, 600, holdPair(0, -1));
    expect(sim.state.rally.players[0].x).toBe(-SERVER_MAX_ABS_X);
    expect(sim.state.rally.players[0].x).toBe(-6.7);

    stepN(sim, 60, holdPair(0, 0, true));
    expect(sim.state.rally.players[0].y).toBe(0);
    expect(sim.state.rally.players[0].grounded).toBe(true);

    let receiverMaxY = 0;
    for (let i = 0; i < 60; i += 1) {
      sim.step(holdPair(1, 0, true));
      receiverMaxY = Math.max(receiverMaxY, sim.state.rally.players[1].y);
    }
    expect(receiverMaxY).toBeGreaterThan(0.5);

    // The same limits hold for P2 serving (mirror).
    const mirror = startedMatch(1);
    stepUntilPhase(mirror, 'AWAIT_SERVE');
    stepN(mirror, 120, holdPair(1, -1));
    expect(mirror.state.rally.players[1].x).toBe(SERVER_MIN_ABS_X);
    stepN(mirror, 600, holdPair(1, 1));
    expect(mirror.state.rally.players[1].x).toBe(SERVER_MAX_ABS_X);
  };
  it('P4-U12 vị trí giao và nhận: 276 step tới AWAIT_SERVE, người thắng điểm giao ở x = ∓2.6 và người nhận ở ±3.0, người giao bị kẹp 1.98..6.7 và không nhảy', () => {
    positionsAtServeSetup();
    positionsAfterP2Point();
    serverLimits();
  });
});

// ---------------------------------------------------------------------------
// P4-U13 immediate faults
// ---------------------------------------------------------------------------

/** Overhead hitbox center of P1 at x = -2.6 (m) and radius (m). */
const P1_OVERHEAD_CENTER: Vec3 = { x: -2.4, y: 2.3, z: 0 };
const P1_OVERHEAD_RADIUS = 0.5;
/** Release point above the P1 overhead hitbox (m). */
const DROP_POINT: Vec3 = { x: -2.4, y: 3.6, z: 0 };
const REST: Vec3 = { x: 0, y: 0, z: 0 };

function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

describe('lỗi tức thời DOUBLE_HIT và REACH_OVER', () => {
  const judgeHitPure = (): void => {
    expect(judgeHit(0, 0, -2, 1)).toBe('DOUBLE_HIT');
    expect(judgeHit(1, 1, 2, -1)).toBe('DOUBLE_HIT');
    expect(judgeHit(0, 1, 0.5, 1)).toBe('REACH_OVER');
    expect(judgeHit(1, 0, -0.5, -1)).toBe('REACH_OVER');
    expect(judgeHit(0, 1, -0.001, 1)).toBeNull();
    expect(judgeHit(1, null, 0.001, -1)).toBeNull();
    expect(judgeHit(0, null, -3, 1)).toBeNull();
  };

  const doubleHitFault = (): void => {
    const sim = startedMatch(0);
    servePoint(sim);
    const m = mutable(sim);
    expect(m.lastHitter).toBe(0);
    // Let the serve swing of P1 run out, then drop a new shuttle above P1's hitbox. Spawning also clears
    // the rally's own double-hit lock, so the racket can hit while the rules still remember P1 as last hitter.
    stepUntilSwingReady(sim, 0);
    const playerZ = m.rally.players[0].z;
    spawnRallyShuttle(m.rally, { x: DROP_POINT.x, y: DROP_POINT.y, z: playerZ }, REST);
    expect(m.rally.lastHitter).toBeNull();
    expect(m.lastHitter).toBe(0);
    const entryCall = predictEntryCall(sim, playerZ);

    const events: SimEvent[] = [];
    for (let call = 1; call <= entryCall + 5 && sim.state.phase === 'RALLY'; call += 1) {
      const inputs = call === entryCall - PRESS_LEAD_TICKS ? pressPair(0, 'high') : IDLE_PAIR;
      events.push(...copyEvents(sim.step(inputs)));
    }

    const hits = ofType(events, 'hit');
    const ends = ofType(events, 'rallyEnd');
    expect(hits).toHaveLength(1);
    expect(hits[0]?.hitter).toBe(0);
    expect(ends).toHaveLength(1);
    expect(ends[0]).toMatchObject({ winner: 1, reason: 'DOUBLE_HIT', tick: hits[0]?.tick });
    expect(sim.state.phase).toBe('POINT_END');
    expect(sim.state.score).toEqual([0, 1]);
    expect(sim.state.server).toBe(1);
    expect(ofType(events, 'score')).toHaveLength(1);
  };

  const reachOverFault = (): void => {
    const sim = startedMatch(0);
    servePoint(sim);
    const m = mutable(sim);
    m.lastHitter = 1;
    const fake: SimEvent = {
      type: 'hit',
      tick: m.rally.tick,
      hitter: 0,
      shot: 'CLEAR',
      swing: 'overhead',
      timing: 'GOOD',
      contact: { x: 0.5, y: 2, z: 0 },
      v0: { x: 10, y: 10, z: 0 },
      speedKmh: 50,
      targetDepth: 6,
      adjusted: false,
      timingOffsetS: 0,
    };
    m.rally.events.length = 0;
    applyRallyEvents(m, [fake]);
    expect(ofType(m.rally.events, 'rallyEnd')).toEqual([
      { type: 'rallyEnd', tick: fake.tick, winner: 1, reason: 'REACH_OVER' },
    ]);
    expect(m.phase).toBe('POINT_END');
    expect(m.score).toEqual([0, 1]);
    expect(m.server).toBe(1);
  };

  it('P4-U13 judgeHit thuần, DOUBLE_HIT giả lập kết thúc pha cầu ngay đúng người thua, REACH_OVER giả lập kết thúc pha cầu ngay', () => {
    judgeHitPure();
    doubleHitFault();
    reachOverFault();
  });

  it('hit giả của P2 với contact.x = -0.5 cũng là REACH_OVER (đối xứng): P1 thắng', () => {
    const sim = startedMatch(1);
    servePoint(sim);
    const m = mutable(sim);
    m.lastHitter = 0;
    const fake: SimEvent = {
      type: 'hit',
      tick: m.rally.tick,
      hitter: 1,
      shot: 'CLEAR',
      swing: 'overhead',
      timing: 'GOOD',
      contact: { x: -0.5, y: 2, z: 0 },
      v0: { x: -10, y: 10, z: 0 },
      speedKmh: 50,
      targetDepth: 6,
      adjusted: false,
      timingOffsetS: 0,
    };
    m.rally.events.length = 0;
    applyRallyEvents(m, [fake]);
    expect(ofType(m.rally.events, 'rallyEnd')).toEqual([
      { type: 'rallyEnd', tick: fake.tick, winner: 0, reason: 'REACH_OVER' },
    ]);
    expect(m.score).toEqual([1, 0]);
  });
});

/** Number of `step` calls after which the falling shuttle first sits inside the P1 overhead hitbox. */
function predictEntryCall(sim: MatchSim, playerZ = 0): number {
  const center = { x: P1_OVERHEAD_CENTER.x, y: P1_OVERHEAD_CENTER.y, z: playerZ };
  const result = predictUntil(
    sim.state.rally.shuttle,
    (p, v) => distance(p, center) <= P1_OVERHEAD_RADIUS && v.y < 0,
    3,
    DT,
    DEFAULT_PHYSICS_CONFIG,
  );
  if (result === null) {
    throw new Error('Shuttle never enters the P1 hitbox');
  }
  return Math.round(result.t / DT);
}

