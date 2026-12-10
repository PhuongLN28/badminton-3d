import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import type { BotObservation } from '@shared/ai/types';
import { createMatchSim, type MatchSim } from '@shared/match/matchSim';
import type {
  DifficultyPreset,
  GamesToWin,
  PlayerIndex,
  PointsToWin,
  RallyEndReason,
  SimEvent,
} from '@shared/types';

export interface BotMatchSimOptions {
  /** Number of matches to play to MATCH_END (default 1). */
  games?: number;
  /** Optional cap on total rallies simulated across the run. */
  maxRallies?: number;
  /** Points per game preset (default 5). */
  pointsToWin?: PointsToWin;
  /** Games to win a match (default 1). */
  gamesToWin?: GamesToWin;
  /** Base 32-bit seed (default 20260509). */
  seedBase?: number;
  /** Safety tick limit per match (default 60_000). */
  maxTicksPerMatch?: number;
}

export interface BotMatchSimSummary {
  wins: [number, number];
  gamesPlayed: number;
  rallies: number;
  totalHits: number;
  nonServeHits: number;
  avgHitsPerRally: number;
  reasons: Partial<Record<RallyEndReason, number>>;
}

function buildObservation(
  sim: MatchSim,
  player: PlayerIndex,
  events: readonly SimEvent[],
): BotObservation {
  const s = sim.state;
  const opp: PlayerIndex = player === 0 ? 1 : 0;
  const selfP = s.rally.players[player];
  const oppP = s.rally.players[opp];
  const sh = s.rally.shuttle;
  return {
    tick: s.rally.tick,
    stepDtS: s.stepDtS,
    phase: s.phase,
    server: s.server,
    self: {
      x: selfP.x,
      y: selfP.y,
      z: selfP.z,
      vx: selfP.vx,
      vy: selfP.vy,
      vz: selfP.vz,
      facing: selfP.facing,
      grounded: selfP.grounded,
      swingState: selfP.swingState,
      stamina: selfP.stamina,
      character: selfP.character,
      stats: selfP.stats ?? undefined,
      equipment: selfP.equipment ?? undefined,
    },
    opponent: {
      x: oppP.x,
      y: oppP.y,
      z: oppP.z,
      vx: oppP.vx,
      vy: oppP.vy,
      vz: oppP.vz,
      facing: oppP.facing,
      grounded: oppP.grounded,
      swingState: oppP.swingState,
      stamina: oppP.stamina,
      character: oppP.character,
      stats: oppP.stats ?? undefined,
      equipment: oppP.equipment ?? undefined,
    },
    shuttle: {
      x: sh.pos.x,
      y: sh.pos.y,
      z: sh.pos.z,
      vx: sh.vel.x,
      vy: sh.vel.y,
      vz: sh.vel.z,
      state: sh.state,
      type: sh.type,
    },
    selfParams: s.rally.playerParams[player],
    score: { points: s.score, games: s.games },
    events,
  };
}

/**
 * Simulate head-to-head matches between two AI bots through real `MatchSim`.
 */
export function simulateBotMatches(
  diff0: DifficultyPreset,
  diff1: DifficultyPreset,
  opts: BotMatchSimOptions = {},
): BotMatchSimSummary {
  const games = opts.games ?? 1;
  const maxRallies = opts.maxRallies ?? Infinity;
  const pointsToWin = opts.pointsToWin ?? 5;
  const gamesToWin = opts.gamesToWin ?? 1;
  const seedBase = opts.seedBase ?? 20260509;
  const maxTicksPerMatch = opts.maxTicksPerMatch ?? 60_000;

  const wins: [number, number] = [0, 0];
  const reasons: Partial<Record<RallyEndReason, number>> = {};
  let gamesPlayed = 0;
  let rallies = 0;
  let totalHits = 0;
  let nonServeHits = 0;

  for (let g = 0; g < games && rallies < maxRallies; g += 1) {
    const matchSeed = (seedBase + g * 1009) >>> 0;
    const sim = createMatchSim({
      mode: 'pve',
      difficulty: diff1,
      pointsToWin,
      gamesToWin,
      seed: matchSeed,
    });
    sim.startMatch();

    const bot0 = createBotController(0, diff0, (matchSeed + 17) >>> 0);
    const bot1 = createBotController(1, diff1, (matchSeed + 31) >>> 0);

    let events: readonly SimEvent[] = [];
    for (let t = 0; t < maxTicksPerMatch; t += 1) {
      if (sim.state.phase === 'MATCH_END' || rallies >= maxRallies) {
        break;
      }
      const in0 = bot0.update(buildObservation(sim, 0, events));
      const in1 = bot1.update(buildObservation(sim, 1, events));
      events = sim.step([in0, in1]);

      for (let i = 0; i < events.length; i += 1) {
        const ev = events[i];
        if (!ev) continue;
        if (ev.type === 'hit') {
          totalHits += 1;
          if (ev.swing !== 'serve') {
            nonServeHits += 1;
          }
        } else if (ev.type === 'rallyEnd') {
          rallies += 1;
          reasons[ev.reason] = (reasons[ev.reason] ?? 0) + 1;
        }
      }
    }

    if (sim.state.matchWinner !== null) {
      wins[sim.state.matchWinner] += 1;
      gamesPlayed += 1;
    }
  }

  return {
    wins,
    gamesPlayed,
    rallies,
    totalHits,
    nonServeHits,
    avgHitsPerRally: rallies > 0 ? totalHits / rallies : 0,
    reasons,
  };
}

describe('Bot vs Bot Integration (P5-U09)', () => {
  it('P5-U09: Khó vs Khó (20 pha cầu) trung bình >= 3 cú/pha; Khó vs Dễ (30 ván 5 điểm) Khó thắng >= 80%', { timeout: 60_000 }, () => {
    const hardVsHard = simulateBotMatches('hard', 'hard', {
      games: 5,
      maxRallies: 20,
      pointsToWin: 21,
      gamesToWin: 1,
      seedBase: 20260510,
    });

    console.log(
      `P5-U09 Hard vs Hard: rallies=${hardVsHard.rallies}, totalHits=${hardVsHard.totalHits}, nonServeHits=${hardVsHard.nonServeHits}, avgHits=${hardVsHard.avgHitsPerRally.toFixed(2)}, reasons=${JSON.stringify(hardVsHard.reasons)}`,
    );

    expect(hardVsHard.rallies).toBe(20);
    expect(hardVsHard.avgHitsPerRally).toBeGreaterThanOrEqual(3);
    // Every rally has exactly one serve hit, so `avgHitsPerRally >= 3` above only means >= 2 non-serve hits per
    // rally. Require a real exchange on top: >= 3 non-serve hits per rally (measured 9.0).
    expect(hardVsHard.nonServeHits / hardVsHard.rallies).toBeGreaterThanOrEqual(3);

    const hardVsEasy = simulateBotMatches('hard', 'easy', {
      games: 30,
      pointsToWin: 5,
      gamesToWin: 1,
      seedBase: 20260601,
    });

    console.log(
      `P5-U09 Hard vs Easy: games=${hardVsEasy.gamesPlayed}, hardWins=${hardVsEasy.wins[0]}, easyWins=${hardVsEasy.wins[1]}, avgHits=${hardVsEasy.avgHitsPerRally.toFixed(2)}, reasons=${JSON.stringify(hardVsEasy.reasons)}`,
    );

    expect(hardVsEasy.gamesPlayed).toBe(30);
    expect(hardVsEasy.wins[0]).toBeGreaterThanOrEqual(24);
  });
});
