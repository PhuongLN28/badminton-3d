import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatchSim, type MatchSim } from '@shared/match/matchSim';
import type { SimEvent } from '@shared/types';
import { createRandomInputs, hashString, stateDigest, type InputPair } from './matchTestUtils';

/** Seed of the random long match of P4-U14. */
const LONG_MATCH_SEED = 4242;
/** Seed of the random inputs of P4-U14. */
const LONG_INPUT_SEED = 20261130;
/** Ticks simulated by P4-U14 (ticks). */
const LONG_TICKS = 20000;
/** Seeds of the determinism pair and its control, P4-U15; 777 and 778 draw different first servers. */
const SEED_A = 777;
const SEED_B = 778;
/** Ticks simulated by P4-U15 (ticks). */
const DETERMINISM_TICKS = 8000;

afterEach(() => {
  vi.restoreAllMocks();
});

/** Whether every coordinate of the sim is a finite number. */
function allFinite(sim: MatchSim): boolean {
  const { rally } = sim.state;
  const values: number[] = [
    rally.shuttle.pos.x,
    rally.shuttle.pos.y,
    rally.shuttle.pos.z,
    rally.shuttle.vel.x,
    rally.shuttle.vel.y,
    rally.shuttle.vel.z,
  ];
  for (const player of rally.players) {
    values.push(player.x, player.y, player.vx, player.vy);
  }
  return values.every(Number.isFinite);
}

/** A match with rematch on MATCH_END, run for `ticks` with the seeded random inputs; `visit` sees every step. */
function runRandomMatch(
  matchSeed: number,
  inputSeed: number,
  ticks: number,
  visit: (sim: MatchSim, events: readonly SimEvent[], tick: number) => void,
): MatchSim {
  const sim = createMatchSim({ pointsToWin: 5, gamesToWin: 2, seed: matchSeed });
  sim.startMatch();
  const inputs = createRandomInputs(inputSeed);
  for (let tick = 0; tick < ticks; tick += 1) {
    if (sim.state.phase === 'MATCH_END') {
      sim.rematch();
    }
    const frame: InputPair = inputs.next();
    visit(sim, sim.step(frame), tick);
  }
  return sim;
}

describe('trận ngẫu nhiên dài', () => {
  it('P4-U14 input ngẫu nhiên có seed, 20 000 tick: không exception, điểm không giảm, tổng điểm = số pha cầu đã kết thúc, số sự kiện score khớp rallyEnd', () => {
    // stepMatch swallows an exception with a warning, so the test must see zero warnings of any kind.
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // Rally ends counted from the events (per player), reset when a new game or a new match starts.
    const winsThisGame: [number, number] = [0, 0];
    let rallyEnds = 0;
    let gameEnds = 0;
    let matchEnds = 0;
    let scoreEvents = 0;
    let scoreResetEvents = 0;
    let gameStarts = 0;
    let previousGame = 1;
    let previousScore: [number, number] = [0, 0];
    let maxPhaseTicks = 0;
    const phasesSeen = new Set<string>();

    const startedAt = performance.now();
    const sim = runRandomMatch(LONG_MATCH_SEED, LONG_INPUT_SEED, LONG_TICKS, (match, events) => {
      const { state } = match;
      expect(allFinite(match)).toBe(true);
      if (state.phase === 'MATCH_INTRO') {
        winsThisGame[0] = 0;
        winsThisGame[1] = 0;
      }
      for (const ev of events) {
        if (ev.type === 'score' && ev.scores[0] + ev.scores[1] === 0) {
          winsThisGame[0] = 0;
          winsThisGame[1] = 0;
        } else if (ev.type === 'rallyEnd') {
          winsThisGame[ev.winner] += 1;
        }
      }
      // The points of each player equal the rally ends that player won, counted independently of the state.
      expect(state.score[0]).toBe(winsThisGame[0]);
      expect(state.score[1]).toBe(winsThisGame[1]);
      // Within one game the points never decrease; a rematch or a new game restarts the counting.
      if (state.gameNumber === previousGame && state.score[0] + state.score[1] > 0) {
        expect(state.score[0]).toBeGreaterThanOrEqual(previousScore[0]);
        expect(state.score[1]).toBeGreaterThanOrEqual(previousScore[1]);
      }
      expect(state.score[0] + state.score[1]).toBe(state.ralliesInGame);
      if (state.gameNumber !== previousGame && state.gameNumber > 1) {
        gameStarts += 1;
      }
      previousGame = state.gameNumber;
      previousScore = [state.score[0], state.score[1]];
      maxPhaseTicks = Math.max(maxPhaseTicks, state.phaseTicks);
      phasesSeen.add(state.phase);

      for (const ev of events) {
        if (ev.type === 'rallyEnd') rallyEnds += 1;
        else if (ev.type === 'gameEnd') gameEnds += 1;
        else if (ev.type === 'matchEnd') matchEnds += 1;
        else if (ev.type === 'score') {
          if (ev.scores[0] + ev.scores[1] === 0) scoreResetEvents += 1;
          else scoreEvents += 1;
        }
      }
    });
    const elapsedMs = performance.now() - startedAt;
    // Report the measurements so the PROGRESS.md numbers can be read from the test log.
    console.info(
      `P4-U14: ${LONG_TICKS} ticks in ${elapsedMs.toFixed(0)} ms, rallyEnd ${rallyEnds}, gameEnd ${gameEnds}, matchEnd ${matchEnds}, score ${scoreEvents} (+${scoreResetEvents} resets), phases ${[...phasesSeen].join(',')}`,
    );

    expect(warn).toHaveBeenCalledTimes(0);
    expect(sim.state.rally.tick).toBeGreaterThan(0);
    // Every rally end gives exactly one score event; a new game adds one reset event (D-035).
    expect(scoreEvents).toBe(rallyEnds);
    expect(scoreResetEvents).toBe(gameStarts);
    expect(rallyEnds).toBeGreaterThanOrEqual(15);
    expect(gameEnds).toBeGreaterThanOrEqual(2);
    expect(phasesSeen.has('RALLY')).toBe(true);
    expect(phasesSeen.has('GAME_END')).toBe(true);
    expect(phasesSeen.has('PAUSED')).toBe(false);
  }, 30000);
});

/** All events and a state digest of a run, for the determinism comparison. */
function recordRun(matchSeed: number, inputSeed: number): { events: string; digest: string } {
  const chunks: string[] = [];
  const sim = runRandomMatch(matchSeed, inputSeed, DETERMINISM_TICKS, (_match, events) => {
    // The event array is reused by the sim, so serialize it right away.
    chunks.push(JSON.stringify(events));
  });
  return { events: chunks.join('\n'), digest: stateDigest(sim.state) };
}

describe('tất định cấp trận', () => {
  it('P4-U15 cùng seed và cùng input: chuỗi sự kiện và state cuối giống hệt; khác seed thì khác', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const first = recordRun(SEED_A, LONG_INPUT_SEED);
    const second = recordRun(SEED_A, LONG_INPUT_SEED);
    expect(first.events.length).toBeGreaterThan(1000);
    expect((first.events.match(/"type":"rallyEnd"/g) ?? []).length).toBeGreaterThan(0);
    expect(second.events).toBe(first.events);
    expect(second.digest).toBe(first.digest);
    expect(hashString(second.events)).toBe(hashString(first.events));

    // Control: another match seed (different first server) gives a different history.
    const other = recordRun(SEED_B, LONG_INPUT_SEED);
    expect(other.events).not.toBe(first.events);
    expect(hashString(other.events)).not.toBe(hashString(first.events));
    expect(warn).toHaveBeenCalledTimes(0);
  }, 30000);
});
