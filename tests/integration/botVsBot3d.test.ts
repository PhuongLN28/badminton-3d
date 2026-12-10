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

export interface BotMatch3dSummary {
  wins: [number, number];
  gamesPlayed: number;
  rallies: number;
  totalHits: number;
  nonServeHits: number;
  avgHitsPerRally: number;
  maxAbsPlayerZ: number;
  maxAbsShuttleZ: number;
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

export function simulateBotMatches3D(
  diff0: DifficultyPreset,
  diff1: DifficultyPreset,
  opts: {
    games?: number;
    maxRallies?: number;
    pointsToWin?: PointsToWin;
    gamesToWin?: GamesToWin;
    seedBase?: number;
    maxTicksPerMatch?: number;
  } = {},
): BotMatch3dSummary {
  const games = opts.games ?? 1;
  const maxRallies = opts.maxRallies ?? Infinity;
  const pointsToWin = opts.pointsToWin ?? 5;
  const gamesToWin = opts.gamesToWin ?? 1;
  const seedBase = opts.seedBase ?? 20260719;
  const maxTicksPerMatch = opts.maxTicksPerMatch ?? 60_000;

  const wins: [number, number] = [0, 0];
  const reasons: Partial<Record<RallyEndReason, number>> = {};
  let gamesPlayed = 0;
  let rallies = 0;
  let totalHits = 0;
  let nonServeHits = 0;
  let maxAbsPlayerZ = 0;
  let maxAbsShuttleZ = 0;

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

      if (sim.state.phase === 'RALLY') {
        maxAbsPlayerZ = Math.max(
          maxAbsPlayerZ,
          Math.abs(sim.state.rally.players[0].z),
          Math.abs(sim.state.rally.players[1].z),
        );
        maxAbsShuttleZ = Math.max(maxAbsShuttleZ, Math.abs(sim.state.rally.shuttle.pos.z));
      }

      for (const ev of events) {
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
    maxAbsPlayerZ,
    maxAbsShuttleZ,
    reasons,
  };
}

describe('Bot vs Bot 3D Integration (P7-U19)', () => {
  it(
    'P7-U19: Bot đấu bot 3D: Khó vs Khó (20 pha) trung bình >= 3 cú/pha và có di chuyển ngang; Khó vs Dễ (30 ván 5 điểm) Khó thắng >= 80%',
    { timeout: 60_000 },
    () => {
      const hardVsHard = simulateBotMatches3D('hard', 'hard', {
        games: 5,
        maxRallies: 20,
        pointsToWin: 21,
        gamesToWin: 1,
        seedBase: 20260720,
      });

      console.log(
        `P7-U19 Hard vs Hard: rallies=${hardVsHard.rallies}, avgHits=${hardVsHard.avgHitsPerRally.toFixed(2)}, maxPlayerZ=${hardVsHard.maxAbsPlayerZ.toFixed(2)}, maxShuttleZ=${hardVsHard.maxAbsShuttleZ.toFixed(2)}, reasons=${JSON.stringify(hardVsHard.reasons)}`,
      );

      expect(hardVsHard.rallies).toBe(20);
      expect(hardVsHard.avgHitsPerRally).toBeGreaterThanOrEqual(3);
      expect(hardVsHard.maxAbsPlayerZ).toBeGreaterThan(0.5);
      expect(hardVsHard.maxAbsShuttleZ).toBeGreaterThan(0.5);

      const hardVsEasy = simulateBotMatches3D('hard', 'easy', {
        games: 30,
        pointsToWin: 5,
        gamesToWin: 1,
        seedBase: 20260750,
      });

      console.log(
        `P7-U19 Hard vs Easy: games=${hardVsEasy.gamesPlayed}, hardWins=${hardVsEasy.wins[0]}, easyWins=${hardVsEasy.wins[1]}, avgHits=${hardVsEasy.avgHitsPerRally.toFixed(2)}, reasons=${JSON.stringify(hardVsEasy.reasons)}`,
      );

      expect(hardVsEasy.gamesPlayed).toBe(30);
      expect(hardVsEasy.wins[0]).toBeGreaterThanOrEqual(24);
    },
  );
});
