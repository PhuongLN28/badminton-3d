import { describe, expect, it } from 'vitest';
import { DT } from '@shared/config';
import { createMatchSim } from '@shared/match/matchSim';
import {
  createMatchStats,
  perfectRatePercent,
  recordMatchHit,
  recordRallyEnd,
  resetMatchStats,
} from '@shared/match/matchStats';
import { phaseDurationTicks, serveWindupTicks } from '@shared/match/stateMachine';
import { drawFirstServer } from '@shared/rules/serve';
import type { SimEvent } from '@shared/types';

type HitEvent = Extract<SimEvent, { type: 'hit' }>;

function makeHit(partial: Partial<HitEvent>): HitEvent {
  return {
    type: 'hit',
    tick: partial.tick ?? 1,
    hitter: partial.hitter ?? 0,
    shot: partial.shot ?? 'CLEAR',
    swing: partial.swing ?? 'overhead',
    timing: partial.timing ?? 'GOOD',
    contact: partial.contact ?? { x: -3, y: 2.5, z: 0 },
    v0: partial.v0 ?? { x: 20, y: 15, z: 0 },
    speedKmh: partial.speedKmh ?? 120,
    targetDepth: partial.targetDepth ?? 5,
    adjusted: partial.adjusted ?? false,
    timingOffsetS: partial.timingOffsetS ?? 0,
  };
}

function seedForServer(server: 0 | 1): number {
  for (let s = 1; s < 500; s += 1) {
    if (drawFirstServer(s) === server) {
      return s;
    }
  }
  throw new Error(`No seed draws server ${server}`);
}

describe('Thống kê trận đấu (matchStats)', () => {
  it('ghi nhận số smash, smash nhanh nhất, pha cầu dài nhất và tỷ lệ PERFECT (không tính giao cầu)', () => {
    const stats = createMatchStats();

    expect(perfectRatePercent(stats.players[0])).toBeNull();
    expect(stats.longestRallyHits).toBe(0);

    // Giao cầu: tính vào currentRallyHits nhưng không tính vào totalHits / perfectHits
    recordMatchHit(stats, makeHit({ hitter: 0, shot: 'HIGH_SERVE', swing: 'serve', timing: 'PERFECT' }));
    expect(stats.currentRallyHits).toBe(1);
    expect(stats.players[0].totalHits).toBe(0);
    expect(stats.players[0].perfectHits).toBe(0);

    // P2 đánh SMASH GOOD 210 km/h
    recordMatchHit(
      stats,
      makeHit({ hitter: 1, shot: 'SMASH', swing: 'overhead', timing: 'GOOD', speedKmh: 210 }),
    );
    // P1 đánh CLEAR PERFECT
    recordMatchHit(
      stats,
      makeHit({ hitter: 0, shot: 'CLEAR', swing: 'overhead', timing: 'PERFECT', speedKmh: 150 }),
    );
    // P2 đánh SMASH PERFECT 245.5 km/h
    recordMatchHit(
      stats,
      makeHit({ hitter: 1, shot: 'SMASH', swing: 'overhead', timing: 'PERFECT', speedKmh: 245.5 }),
    );

    expect(stats.currentRallyHits).toBe(4);
    recordRallyEnd(stats);
    expect(stats.currentRallyHits).toBe(0);
    expect(stats.longestRallyHits).toBe(4);

    // Pha thứ 2 ngắn hơn (2 cú) -> longestRallyHits vẫn là 4
    recordMatchHit(stats, makeHit({ hitter: 1, shot: 'LOW_SERVE', swing: 'serve', timing: 'PERFECT' }));
    recordMatchHit(stats, makeHit({ hitter: 0, shot: 'NET_SHOT', swing: 'underhand', timing: 'OK' }));
    recordRallyEnd(stats);
    expect(stats.longestRallyHits).toBe(4);

    expect(stats.players[0].smashCount).toBe(0);
    expect(stats.players[0].fastestSmashKmh).toBe(0);
    expect(stats.players[0].totalHits).toBe(2);
    expect(stats.players[0].perfectHits).toBe(1);
    expect(perfectRatePercent(stats.players[0])).toBe(50);

    expect(stats.players[1].smashCount).toBe(2);
    expect(stats.players[1].fastestSmashKmh).toBe(245.5);
    expect(stats.players[1].totalHits).toBe(2);
    expect(stats.players[1].perfectHits).toBe(1);
    expect(perfectRatePercent(stats.players[1])).toBe(50);

    resetMatchStats(stats);
    expect(stats.longestRallyHits).toBe(0);
    expect(stats.currentRallyHits).toBe(0);
    expect(stats.players[0].totalHits).toBe(0);
    expect(stats.players[1].smashCount).toBe(0);
    expect(stats.players[1].fastestSmashKmh).toBe(0);
  });

  it('tích hợp trong MatchSim: cập nhật khi giao và kết thúc pha, reset khi quitToMenu / rematch', () => {
    const seed = seedForServer(0);
    const sim = createMatchSim({ pointsToWin: 5, gamesToWin: 1, seed });
    const idle = {
      moveX: 0,
      moveZ: 0,
      jump: false,
      swing: null,
      aim: 0,
      aimSide: 0,
      sprint: false,
    } as const;
    const toAwait = phaseDurationTicks('MATCH_INTRO', DT) + phaseDurationTicks('SERVE_SETUP', DT);
    const windup = serveWindupTicks(DT);

    sim.startMatch({ pointsToWin: 5, gamesToWin: 1, seed });
    for (let i = 0; i < toAwait; i += 1) {
      sim.step([idle, idle]);
    }
    sim.step([{ ...idle, swing: 'high' }, idle]);
    for (let i = 0; i < windup; i += 1) {
      sim.step([idle, idle]);
    }

    expect(sim.state.phase).toBe('RALLY');
    expect(sim.state.stats.currentRallyHits).toBe(1);

    sim.forceLanding(3.0);
    sim.step([idle, idle]);
    expect(sim.state.phase).toBe('POINT_END');
    expect(sim.state.lastRallyWinner).toBe(0);
    expect(sim.state.stats.currentRallyHits).toBe(0);
    expect(sim.state.stats.longestRallyHits).toBe(1);

    sim.pause();
    sim.quitToMenu();
    expect(sim.state.lastRallyWinner).toBeNull();
    expect(sim.state.stats.longestRallyHits).toBe(0);
  });
});
