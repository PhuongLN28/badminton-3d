import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { DT, SERVE_CONTACT_OFFSET_X, SERVE_TARGET_Z } from '@shared/config';
import { applyRallyEvents, createMatchSim, type MatchSim } from '@shared/match/matchSim';
import {
  createRallyState,
  spawnRallyShuttle,
  stepRally,
  tossPracticeShuttle,
} from '@shared/match/rallySim';
import type { PlayerIndex, SimEvent, Vec3 } from '@shared/types';
import shuttleRef from '../../fixtures/shuttle_reference.json';
import {
  IDLE_PAIR,
  SEED_P2_SERVES,
  copyEvents,
  createRandomInputs,
  expectNoFailureWarnings,
  mutable,
  ofType,
  playPointWonBy,
  playPoints,
  pressPair,
  servePoint,
  startedMatch,
  stepN,
  stepUntilPhase,
  stepUntilSwingReady,
} from './matchTestUtils';

/** POINT_END length (ticks): 1.5 s at 120 Hz. */
const POINT_END_TICKS = 180;

let warn: MockInstance;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  expectNoFailureWarnings(warn);
  vi.restoreAllMocks();
});

function fixtureShot(name: string): { p0: Vec3; v0: Vec3 } {
  const found = shuttleRef.cases.find((c) => c.name === name);
  if (!found) {
    throw new Error(`Missing fixture case: ${name}`);
  }
  const [px = 0, py = 0, pz = 0] = found.p0;
  const [vx = 0, vy = 0, vz = 0] = found.v0;
  return { p0: { x: px, y: py, z: pz }, v0: { x: vx, y: vy, z: vz } };
}

describe('luật trong pha cầu', () => {
  for (const server of [0, 1] as const) {
    for (const serveInPlay of [true, false]) {
      it(`NET thật: smash_into_net của P${server + 1} (${serveInPlay ? 'quả giao chưa được đỡ' : 'đã qua lượt giao'}) chạm lưới và rơi về sân người đánh: người đánh thua, lý do NET`, () => {
        const sim = startedMatch(server);
        servePoint(sim);
        stepUntilSwingReady(sim, server);
        const m = mutable(sim);
        m.serveInPlay = serveInPlay;
        const { p0, v0 } = fixtureShot('smash_into_net');
        // The fixture is a P1 shot; mirror it for P2.
        const sign = server === 0 ? 1 : -1;
        spawnRallyShuttle(m.rally, { x: sign * p0.x, y: p0.y, z: 0 }, { x: sign * v0.x, y: v0.y, z: 0 });
        expect(m.lastHitter).toBe(server);

        const events = stepUntilPhase(sim, 'POINT_END', 600);
        const net = ofType(events, 'netHit');
        expect(net).toHaveLength(1);
        expect(net[0]?.heightM).toBeCloseTo(1.296, 2);
        const ends = ofType(events, 'rallyEnd');
        expect(ends).toHaveLength(1);
        expect(ends[0]).toMatchObject({ winner: 1 - server, reason: 'NET' });
        const land = ofType(events, 'land')[0];
        expect(Math.sign(land?.x ?? 0)).toBe(server === 0 ? -1 : 1);
        expect(sim.state.score[1 - server]).toBe(1);
        expect(sim.state.server).toBe(1 - server);
      });
    }
  }

  it('forceLanding ngoài RALLY: cảnh báo và bỏ qua (D-031); trong RALLY áp dụng ở step kế tiếp, luật IN', () => {
    const sim = startedMatch(0);
    warn.mockClear();
    expect(sim.forceLanding(3)).toBe(false);
    expect(mutable(sim).pendingForcedLandX).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    stepUntilPhase(sim, 'AWAIT_SERVE');
    expect(sim.forceLanding(3)).toBe(false);
    expect(sim.state.phase).toBe('AWAIT_SERVE');

    servePoint(sim);
    expect(sim.forceLanding(Number.NaN)).toBe(false);
    expect(sim.forceLanding(3)).toBe(true);
    const tickBefore = sim.state.rally.tick;
    const events = copyEvents(sim.step(IDLE_PAIR));
    expect(ofType(events, 'land')).toEqual([
      { type: 'land', tick: tickBefore + 1, x: 3, z: 0, subTickFraction: 0 },
    ]);
    expect(ofType(events, 'rallyEnd')).toEqual([
      { type: 'rallyEnd', tick: tickBefore + 1, winner: 0, reason: 'IN' },
    ]);
    expect(sim.state.score).toEqual([1, 0]);
    expect(sim.state.rally.shuttle.state).toBe('grounded');
  });

  it('land sau rallyEnd bị bỏ qua: cầu rơi trong POINT_END không tính thêm điểm', () => {
    const sim = startedMatch(0);
    servePoint(sim);
    const m = mutable(sim);
    // End the rally with a synthetic fault (a second hit by the server) while the shuttle is still flying.
    m.rally.events.length = 0;
    applyRallyEvents(m, [
      {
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
      },
    ]);
    expect(sim.state.phase).toBe('POINT_END');
    expect(sim.state.score).toEqual([0, 1]);
    spawnRallyShuttle(m.rally, { x: 2, y: 0.5, z: 0 }, { x: 0, y: -5, z: 0 });
    const events = stepN(sim, 60);
    expect(ofType(events, 'land')).toHaveLength(1);
    expect(ofType(events, 'rallyEnd')).toHaveLength(0);
    expect(sim.state.score).toEqual([0, 1]);
    expect(sim.state.ralliesInGame).toBe(1);
  });

  it('trong POINT_END người chơi không vung được và vợt không đánh cầu (D-032)', () => {
    const sim = startedMatch(0);
    playPointWonBy(sim, 0);
    const events = stepN(sim, 60, pressPair(0, 'high'));
    expect(ofType(events, 'swing')).toHaveLength(0);
    expect(sim.state.rally.swings[0].phase).toBe('READY');
    expect(sim.state.rally.hitsEnabled).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The receiver returns the serve (D-034)
// ---------------------------------------------------------------------------

/** Step of the RALLY, counted from the launch, on which P2 presses soft to return the diagonal high serve with a DROP. */
const RETURN_PRESS_STEP = 228;

/**
 * P1 serves high, P2 waits at x = 6.0 where the serve comes down and presses soft on RALLY step
 * `RETURN_PRESS_STEP`. `serveTouchedNet` marks the serve as net-touched beforehand. Steps until the return hit (inclusive) and returns the events of those steps.
 */
function serveAndReturn(sim: MatchSim, serveTouchedNet = false): SimEvent[] {
  servePoint(sim, 'high');
  mutable(sim).rally.players[1].x = 6.0;
  mutable(sim).rally.players[1].z = -SERVE_TARGET_Z;
  // A serve that clipped the net is net-touched only until the receiver hits it.
  mutable(sim).netTouched = serveTouchedNet;
  const events: SimEvent[] = [];
  for (let step = 1; step <= 400 && sim.state.phase === 'RALLY'; step += 1) {
    const stepEvents = copyEvents(sim.step(step === RETURN_PRESS_STEP ? pressPair(1, 'soft') : IDLE_PAIR));
    events.push(...stepEvents);
    if (ofType(stepEvents, 'hit').length > 0) {
      return events;
    }
  }
  throw new Error('P2 never returned the serve');
}

describe('người nhận đánh trả quả giao (D-034)', () => {
  it('cú trả của người nhận kết thúc quả giao: serveInPlay tắt, lastHitter là người nhận, netTouched xóa; cầu rơi sân người giao thì IN và người nhận thắng', () => {
    const sim = startedMatch(0);
    const events = serveAndReturn(sim, true);
    const hit = ofType(events, 'hit')[0];
    expect(hit).toMatchObject({ hitter: 1, shot: 'DROP' });
    expect(sim.state.phase).toBe('RALLY');
    expect(sim.state.serveInPlay).toBe(false);
    expect(sim.state.lastHitter).toBe(1);
    expect(sim.state.netTouched).toBe(false);

    const rest = stepUntilPhase(sim, 'POINT_END', 1000);
    const land = ofType(rest, 'land')[0];
    expect(land?.x).toBeLessThan(0);
    expect(land?.x).toBeGreaterThan(-1.98);
    // The shuttle lands inside the short service distance of the server's court, which is legal for a return.
    expect(ofType(rest, 'rallyEnd')).toEqual([
      { type: 'rallyEnd', tick: land?.tick, winner: 1, reason: 'IN' },
    ]);
    expect(sim.state.score).toEqual([0, 1]);
  });

  it('cú trả rơi về sân người nhận thì người giao thắng với lý do IN, không phải SERVE_SHORT', () => {
    const sim = startedMatch(0);
    serveAndReturn(sim);
    expect(sim.state.serveInPlay).toBe(false);
    sim.forceLanding(1.0);
    const events = copyEvents(sim.step(IDLE_PAIR));
    expect(ofType(events, 'rallyEnd')).toEqual([
      { type: 'rallyEnd', tick: sim.state.rally.tick, winner: 0, reason: 'IN' },
    ]);
    expect(sim.state.score).toEqual([1, 0]);
    expect(sim.state.server).toBe(0);
  });

  it('cú trả chạm lưới rồi rơi về sân người nhận thì người nhận thua với lý do NET, không phải SERVE_SHORT', () => {
    const sim = startedMatch(0);
    serveAndReturn(sim);
    const m = mutable(sim);
    expect(m.lastHitter).toBe(1);
    const { p0, v0 } = fixtureShot('smash_into_net');
    // The fixture is a P1 shot; mirror it so it comes from P2.
    spawnRallyShuttle(m.rally, { x: -p0.x, y: p0.y, z: 0 }, { x: -v0.x, y: v0.y, z: 0 });
    const events = stepUntilPhase(sim, 'POINT_END', 600);
    expect(ofType(events, 'netHit')).toHaveLength(1);
    const land = ofType(events, 'land')[0];
    expect(land?.x).toBeGreaterThan(0);
    expect(land?.x).toBeLessThan(1.98);
    expect(ofType(events, 'rallyEnd')).toEqual([
      { type: 'rallyEnd', tick: land?.tick, winner: 0, reason: 'NET' },
    ]);
    expect(sim.state.score).toEqual([1, 0]);
  });
});

// ---------------------------------------------------------------------------
// Games and match (no ROADMAP ID)
// ---------------------------------------------------------------------------

describe('hết ván và hết trận (D-035)', () => {
  it('gameEnd phát khi vào GAME_END, người thắng ván giao đầu ván sau, score [0, 0] khi sang ván mới, matchEnd khi vào MATCH_END', () => {
    const sim = startedMatch(0, { gamesToWin: 2 });
    const events = playPoints(sim, [0, 0, 0, 0, 0]);
    expect(ofType(events, 'rallyEnd')).toHaveLength(5);
    expect(ofType(events, 'score').map((ev) => ev.scores)).toEqual([
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [5, 0],
    ]);
    expect(sim.state.phase).toBe('POINT_END');
    expect(sim.state.games).toEqual([0, 0]);

    // gameEnd comes on the step that ends POINT_END, 180 steps after the last rallyEnd.
    for (let step = 2; step <= POINT_END_TICKS; step += 1) {
      expect(ofType(copyEvents(sim.step(IDLE_PAIR)), 'gameEnd')).toHaveLength(0);
    }
    const gameEnd = ofType(copyEvents(sim.step(IDLE_PAIR)), 'gameEnd');
    expect(gameEnd).toHaveLength(1);
    expect(gameEnd[0]).toMatchObject({ winner: 0, scores: [5, 0] });
    expect(sim.state.phase).toBe('GAME_END');
    expect(sim.state.games).toEqual([1, 0]);
    expect(sim.state.gameScores).toEqual([[5, 0]]);

    // GAME_END lasts 360 ticks, then game 2 starts with a score reset event; the winner serves.
    const next = stepUntilPhase(sim, 'SERVE_SETUP');
    expect(ofType(next, 'score')).toEqual([
      { type: 'score', tick: sim.state.rally.tick, scores: [0, 0], games: [1, 0], server: 0 },
    ]);
    expect(sim.state.gameNumber).toBe(2);
    expect(sim.state.score).toEqual([0, 0]);
    expect(sim.state.ralliesInGame).toBe(0);
    expect(sim.state.server).toBe(0);

    // Game 2 goes to P2, who then serves game 3.
    playPoints(sim, [1, 1, 1, 1, 1]);
    stepUntilPhase(sim, 'SERVE_SETUP');
    expect(sim.state.games).toEqual([1, 1]);
    expect(sim.state.gameNumber).toBe(3);
    expect(sim.state.server).toBe(1);
    expect(sim.state.gameScores).toEqual([
      [5, 0],
      [0, 5],
    ]);

    // Game 3 and the match go to P1: matchEnd on entering MATCH_END, 360 ticks after gameEnd.
    playPoints(sim, [0, 0, 0, 0, 0]);
    const toGameEnd = stepUntilPhase(sim, 'GAME_END');
    expect(ofType(toGameEnd, 'gameEnd')).toHaveLength(1);
    for (let step = 1; step < 360; step += 1) {
      expect(ofType(copyEvents(sim.step(IDLE_PAIR)), 'matchEnd')).toHaveLength(0);
      expect(sim.state.phase).toBe('GAME_END');
    }
    const matchEnd = ofType(copyEvents(sim.step(IDLE_PAIR)), 'matchEnd');
    expect(matchEnd).toEqual([{ type: 'matchEnd', tick: sim.state.rally.tick, winner: 0, games: [2, 1] }]);
    expect(sim.state.phase).toBe('MATCH_END');
    expect(sim.state.matchWinner).toBe(0);
    expect(sim.state.games).toEqual([2, 1]);

    // MATCH_END has no time limit: no further events, and rematch starts a fresh match.
    expect(ofType(stepN(sim, 600), 'matchEnd')).toHaveLength(0);
    expect(sim.state.phase).toBe('MATCH_END');
    expect(sim.rematch({ seed: SEED_P2_SERVES })).toBe(true);
    expect(sim.state.phase).toBe('MATCH_INTRO');
    expect(sim.state.games).toEqual([0, 0]);
    expect(sim.state.matchWinner).toBeNull();
    expect(sim.state.gameNumber).toBe(1);
    expect(sim.state.gameScores).toEqual([]);
    expect(sim.state.server).toBe(1);
  });

  it('bất biến: tổng điểm hai bên luôn bằng số pha cầu đã kết thúc trong ván', () => {
    const sim = startedMatch(1);
    const winners: PlayerIndex[] = [1, 0, 0, 1, 0, 1, 1, 0];
    for (const winner of winners) {
      playPointWonBy(sim, winner);
      expect(sim.state.score[0] + sim.state.score[1]).toBe(sim.state.ralliesInGame);
      stepUntilPhase(sim, 'SERVE_SETUP');
    }
    expect(sim.state.ralliesInGame).toBe(winners.length);
  });
});

// ---------------------------------------------------------------------------
// MENU sandbox (D-025)
// ---------------------------------------------------------------------------

describe('MENU là sân tập tự do như Phase 3 (D-025)', () => {
  it('khởi tạo ở MENU: nhân vật ở ∓2.6, vợt đánh được, nhảy được, cầu idle', () => {
    const sim = createMatchSim();
    const { state } = sim;
    expect(state.phase).toBe('MENU');
    expect(state.rally.players[0].x).toBe(-2.6);
    expect(state.rally.players[1].x).toBe(2.6);
    expect(state.rally.hitsEnabled).toBe(true);
    expect(state.rally.canJump).toEqual([true, true]);
    expect(state.shuttleHeld).toBe(false);
    expect(state.rally.shuttle.state).toBe('idle');
    expect(state.rally.autoReturnEnabled).toBe(false);
  });

  it('MENU chạy y hệt stepRally của Phase 3 (cùng input, cùng seed: người, cầu và sự kiện giống hệt từng bit)', () => {
    const seed = 4321;
    const sim = createMatchSim({}, seed);
    const reference = createRallyState(seed);
    expect(sim.toss(0)).toBe(true);
    tossPracticeShuttle(reference, 0);
    const inputsA = createRandomInputs(77);
    const inputsB = createRandomInputs(77);
    for (let i = 0; i < 600; i += 1) {
      const a = JSON.stringify(sim.step(inputsA.next()));
      const b = JSON.stringify(stepRally(reference, inputsB.next(), DT));
      expect(a).toBe(b);
    }
    expect(sim.state.rally.players.map((p) => [p.x, p.y, p.vx, p.vy])).toEqual(
      reference.players.map((p) => [p.x, p.y, p.vx, p.vy]),
    );
    expect(sim.state.rally.shuttle.pos).toEqual(reference.shuttle.pos);
    expect(sim.state.phase).toBe('MENU');
  });

  it('hook sandbox (spawnShuttle, toss, setPlayerX, setSeed) chỉ chạy ở MENU; phase khác cảnh báo và bỏ qua', () => {
    const sim = createMatchSim();
    expect(sim.spawnShuttle({ x: -1, y: 2, z: 0 }, { x: 5, y: 5, z: 0 })).toBe(true);
    expect(sim.state.rally.shuttle.state).toBe('flying');
    expect(sim.setPlayerX(0, -4)).toBe(true);
    expect(sim.state.rally.players[0].x).toBe(-4);
    expect(sim.setSeed(555)).toBe(true);
    expect(sim.state.cfg.seed).toBe(555);
    expect(sim.state.rally.seed).toBe(555);

    sim.startMatch();
    warn.mockClear();
    expect(sim.spawnShuttle({ x: -1, y: 2, z: 0 }, { x: 5, y: 5, z: 0 })).toBe(false);
    expect(sim.toss(0)).toBe(false);
    expect(sim.setPlayerX(0, -4)).toBe(false);
    expect(sim.setSeed(1)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(4);
    expect(sim.state.cfg.seed).toBe(555);
    expect(sim.state.rally.shuttle.state).toBe('idle');
  });

  it('cấu hình sai bị bỏ qua với cảnh báo, cấu hình hợp lệ được áp dụng', () => {
    const sim = createMatchSim();
    warn.mockClear();
    sim.startMatch({
      pointsToWin: 7 as unknown as 5,
      gamesToWin: 3 as unknown as 1,
      gameSpeed: -1,
      mode: 'pve',
      difficulty: 'hard',
    });
    expect(warn).toHaveBeenCalledTimes(3);
    expect(sim.state.cfg).toMatchObject({
      mode: 'pve',
      difficulty: 'hard',
      pointsToWin: 11,
      gamesToWin: 1,
      gameSpeed: 1,
    });
    expect(sim.state.rules).toMatchObject({ pointsToWin: 11, winBy: 2, cap: 15, gamesToWin: 1 });
    expect(sim.state.phase).toBe('MATCH_INTRO');
  });
});

describe('reset giữa các pha cầu', () => {
  it('sau một pha cầu, các cờ luật được xóa và cầu về tay người giao mới', () => {
    const sim = startedMatch(0);
    servePoint(sim);
    sim.forceLanding(-3);
    sim.step(IDLE_PAIR);
    stepUntilPhase(sim, 'AWAIT_SERVE');
    const m = sim.state;
    expect(m.server).toBe(1);
    expect(m.serveInPlay).toBe(false);
    expect(m.lastHitter).toBeNull();
    expect(m.netTouched).toBe(false);
    expect(m.pendingForcedLandX).toBeNull();
    expect(m.rally.lastHitter).toBeNull();
    expect(m.rally.shuttle.state).toBe('idle');
    expect(m.shuttleHeld).toBe(true);
    expect(m.rally.shuttle.pos.x).toBeCloseTo(2.6 - SERVE_CONTACT_OFFSET_X, 12);
  });
});

