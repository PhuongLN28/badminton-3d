import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import type { BotObservation } from '@shared/ai/types';
import { DEFAULT_EQUIPMENT } from '@shared/items/equipment';
import { createMatchSim, type MatchSim } from '@shared/match/matchSim';
import type {
  CharacterId,
  PlayerIndex,
  ShotType,
  SimEvent,
} from '@shared/types';

const ALL_SHOT_TYPES: readonly ShotType[] = [
  'CLEAR',
  'LIFT',
  'SMASH',
  'DRIVE',
  'DROP',
  'BLOCK',
  'NET_SHOT',
  'HIGH_SERVE',
  'LOW_SERVE',
];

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

interface CharacterMetrics {
  wins: number;
  winsAsP1: number;
  winsAsP2: number;
  shots: Record<ShotType, number>;
  totalShots: number;
}

function emptyCharMetrics(): CharacterMetrics {
  const shots = Object.fromEntries(ALL_SHOT_TYPES.map((k) => [k, 0])) as Record<ShotType, number>;
  return {
    wins: 0,
    winsAsP1: 0,
    winsAsP2: 0,
    shots,
    totalShots: 0,
  };
}

function runPairBatch(
  chars: readonly [CharacterId, CharacterId],
  games: number,
  seedBase: number,
  metrics: Record<CharacterId, CharacterMetrics>,
): { rallies: number; hits: number; gamesFinished: number } {
  let rallies = 0;
  let hits = 0;
  let gamesFinished = 0;

  for (let g = 0; g < games; g += 1) {
    const matchSeed = (seedBase + g * 1009) >>> 0;
    const sim = createMatchSim({
      mode: 'pve',
      difficulty: 'normal',
      pointsToWin: 5,
      gamesToWin: 1,
      characters: [chars[0], chars[1]],
      equipment: [{ ...DEFAULT_EQUIPMENT }, { ...DEFAULT_EQUIPMENT }],
      shuttleType: 'feather',
      seed: matchSeed,
    });
    sim.startMatch();

    const bot0 = createBotController(0, 'normal', (matchSeed + 17) >>> 0);
    const bot1 = createBotController(1, 'normal', (matchSeed + 31) >>> 0);

    let events: readonly SimEvent[] = [];
    for (let t = 0; t < 60_000; t += 1) {
      if (sim.state.phase === 'MATCH_END') break;
      const in0 = bot0.update(buildObservation(sim, 0, events));
      const in1 = bot1.update(buildObservation(sim, 1, events));
      events = sim.step([in0, in1]);
      for (const ev of events) {
        if (ev.type === 'hit') {
          hits += 1;
          const charId = chars[ev.hitter];
          metrics[charId].shots[ev.shot] += 1;
          metrics[charId].totalShots += 1;
        } else if (ev.type === 'rallyEnd') {
          rallies += 1;
        }
      }
    }

    if (sim.state.matchWinner !== null) {
      gamesFinished += 1;
      const winnerSlot = sim.state.matchWinner;
      const winnerChar = chars[winnerSlot];
      metrics[winnerChar].wins += 1;
      if (winnerSlot === 0) {
        metrics[winnerChar].winsAsP1 += 1;
      } else {
        metrics[winnerChar].winsAsP2 += 1;
      }
    }
  }

  return { rallies, hits, gamesFinished };
}

function formatShotDist(m: CharacterMetrics): string {
  if (m.totalShots === 0) return '(0 shots)';
  return ALL_SHOT_TYPES.map((s) => {
    const cnt = m.shots[s];
    const pct = ((cnt / m.totalShots) * 100).toFixed(1);
    return `${s}=${cnt} (${pct}%)`;
  }).join(', ');
}

describe('Character Balance Integration (P10-U08)', () => {
  it(
    'P10-U08: Minh vs Lan (30 ván 5 điểm Normal bot, đổi bên): tỷ lệ thắng mỗi nhân vật trong [30%, 70%]',
    { timeout: 60_000 },
    () => {
      const metrics: Record<CharacterId, CharacterMetrics> = {
        minh: emptyCharMetrics(),
        lan: emptyCharMetrics(),
      };

      const batchA = runPairBatch(['minh', 'lan'], 15, 20261008, metrics);
      const batchB = runPairBatch(['lan', 'minh'], 15, 20261058, metrics);

      const totalGames = batchA.gamesFinished + batchB.gamesFinished;
      const totalRallies = batchA.rallies + batchB.rallies;
      const totalHits = batchA.hits + batchB.hits;
      const avgHitsPerRally = totalRallies > 0 ? totalHits / totalRallies : 0;

      const minhRate = metrics.minh.wins / totalGames;
      const lanRate = metrics.lan.wins / totalGames;

      console.log(
        [
          `=== P10-U08 Minh vs Lan Balance Table (${totalGames} games, 5-point Normal bot, swap sides) ===`,
          `Rallies=${totalRallies}, TotalHits=${totalHits}, AvgHitsPerRally=${avgHitsPerRally.toFixed(2)}`,
          `Minh: wins=${metrics.minh.wins}/${totalGames} (${(minhRate * 100).toFixed(1)}%) [P1=${metrics.minh.winsAsP1}/15, P2=${metrics.minh.winsAsP2}/15], totalShots=${metrics.minh.totalShots}`,
          `  Minh shots: ${formatShotDist(metrics.minh)}`,
          `Lan : wins=${metrics.lan.wins}/${totalGames} (${(lanRate * 100).toFixed(1)}%) [P1=${metrics.lan.winsAsP1}/15, P2=${metrics.lan.winsAsP2}/15], totalShots=${metrics.lan.totalShots}`,
          `  Lan  shots: ${formatShotDist(metrics.lan)}`,
        ].join('\n'),
      );

      expect(totalGames).toBe(30);
      expect(minhRate).toBeGreaterThanOrEqual(0.30);
      expect(minhRate).toBeLessThanOrEqual(0.70);
      expect(lanRate).toBeGreaterThanOrEqual(0.30);
      expect(lanRate).toBeLessThanOrEqual(0.70);
    },
  );
});
