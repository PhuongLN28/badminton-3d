import { expect, type MockInstance } from 'vitest';
import { createRng } from '@shared/math/rng';
import { createMatchSim } from '@shared/match/matchSim';
import { drawFirstServer } from '@shared/rules/serve';
import type { MatchSim } from '@shared/match/matchSim';
import type { MatchState } from '@shared/match/matchState';
import type {
  InputFrame,
  MatchPhase,
  PlayerIndex,
  PressedSwingButton,
  SimEvent,
} from '@shared/types';

/** Input of both players for one tick. */
export type InputPair = readonly [InputFrame, InputFrame];

export const IDLE: InputFrame = { moveX: 0, jump: false, swing: null, aim: 0 };
export const IDLE_PAIR: InputPair = [IDLE, IDLE];

/** The live, writable state of a sim (tests inject faults by writing into it). */
export function mutable(sim: MatchSim): MatchState {
  return sim.state as MatchState;
}

/** Input pair where only `player` presses the swing `button`. */
export function pressPair(player: PlayerIndex, button: PressedSwingButton): InputPair {
  const frame: InputFrame = { moveX: 0, jump: false, swing: button, aim: 0 };
  return player === 0 ? [frame, IDLE] : [IDLE, frame];
}

/** Input pair where only `player` holds `moveX` and `jump`. */
export function holdPair(player: PlayerIndex, moveX: number, jump = false): InputPair {
  const frame: InputFrame = { moveX, jump, swing: null, aim: 0 };
  return player === 0 ? [frame, IDLE] : [IDLE, frame];
}

/** Copy the events of one step; the sim reuses its array. */
export function copyEvents(events: readonly SimEvent[]): SimEvent[] {
  return events.map((ev) => structuredClone(ev));
}

/** Step `count` times with the same input and return copies of every event produced. */
export function stepN(sim: MatchSim, count: number, inputs: InputPair = IDLE_PAIR): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < count; i += 1) {
    all.push(...copyEvents(sim.step(inputs)));
  }
  return all;
}

/**
 * Step idle until the phase is `phase`; returns the events of those steps (copies).
 * Throws when it takes more than `maxSteps`.
 */
export function stepUntilPhase(
  sim: MatchSim,
  phase: MatchPhase,
  maxSteps = 5000,
  inputs: InputPair = IDLE_PAIR,
): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < maxSteps && sim.state.phase !== phase; i += 1) {
    all.push(...copyEvents(sim.step(inputs)));
  }
  if (sim.state.phase !== phase) {
    throw new Error(`Phase ${phase} not reached, stuck in ${sim.state.phase}`);
  }
  return all;
}

/** First seed from `from` upward for which `drawFirstServer` picks `server`. */
export function findSeed(server: PlayerIndex, from = 1): number {
  for (let seed = from; seed < from + 1000; seed += 1) {
    if (drawFirstServer(seed) === server) {
      return seed;
    }
  }
  throw new Error('No seed found');
}

/**
 * From any phase before AWAIT_SERVE: wait for AWAIT_SERVE, let the server press `button` and step until
 * RALLY. Returns the events of all those steps (copies).
 */
export function servePoint(sim: MatchSim, button: PressedSwingButton = 'high'): SimEvent[] {
  const events = stepUntilPhase(sim, 'AWAIT_SERVE');
  events.push(...copyEvents(sim.step(pressPair(sim.state.server, button))));
  events.push(...stepUntilPhase(sim, 'RALLY', 100));
  return events;
}

/**
 * Play one rally that `winner` wins: serve, then force the landing on the court of the loser (inside the
 * lines, so the server loses with SERVE_FAULT and the receiver with IN). Ends in POINT_END.
 */
export function playPointWonBy(sim: MatchSim, winner: PlayerIndex): SimEvent[] {
  const events = servePoint(sim);
  const loser: PlayerIndex = winner === 0 ? 1 : 0;
  sim.forceLanding(loser === 0 ? -3 : 3);
  events.push(...copyEvents(sim.step(IDLE_PAIR)));
  if (sim.state.phase !== 'POINT_END') {
    throw new Error(`Rally did not end, phase is ${sim.state.phase}`);
  }
  return events;
}

/** Play rallies won by `winners` in order, stopping in the POINT_END of the last one. */
export function playPoints(sim: MatchSim, winners: readonly PlayerIndex[]): SimEvent[] {
  const events: SimEvent[] = [];
  for (const winner of winners) {
    events.push(...playPointWonBy(sim, winner));
  }
  return events;
}

/** A reusable pair of random input frames, see `createRandomInputs`. */
export interface RandomInputs {
  /** Advance one tick and return the (reused) frames of both players. */
  next(): InputPair;
}

/**
 * Deterministic random inputs for long matches. Per player: `moveX` is -1, 0 or 1 and changes every 12
 * ticks, jump is pressed with probability 0.02 per tick, a swing button (random) with probability 0.03
 * per tick, aim random on a swing. All randomness comes from the seeded RNG.
 */
export function createRandomInputs(seed: number): RandomInputs {
  const rng = createRng(seed);
  const buttons: readonly PressedSwingButton[] = ['high', 'power', 'soft'];
  const frames: [InputFrame, InputFrame] = [
    { moveX: 0, jump: false, swing: null, aim: 0 },
    { moveX: 0, jump: false, swing: null, aim: 0 },
  ];
  let tick = 0;
  return {
    next(): InputPair {
      for (const frame of frames) {
        if (tick % 12 === 0) {
          frame.moveX = rng.int(-1, 1);
        }
        frame.jump = rng.next() < 0.02;
        if (rng.next() < 0.03) {
          frame.swing = buttons[rng.int(0, 2)] ?? 'high';
          const aim = rng.int(-1, 1);
          frame.aim = aim === -1 ? -1 : aim === 1 ? 1 : 0;
        } else {
          frame.swing = null;
          frame.aim = 0;
        }
      }
      tick += 1;
      return frames;
    },
  };
}

/** FNV-1a 32-bit hash of a string, as an unsigned integer. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Serialize the parts of the match state that matter for determinism checks. */
export function stateDigest(m: Readonly<MatchState>): string {
  const rally = m.rally;
  return JSON.stringify([
    m.phase,
    m.pausedFrom,
    m.phaseTicks,
    m.score,
    m.games,
    m.gameNumber,
    m.gameScores,
    m.server,
    m.serveInPlay,
    m.lastHitter,
    m.netTouched,
    m.matchWinner,
    rally.tick,
    rally.players.map((p) => [p.x, p.y, p.vx, p.vy, p.grounded, p.swingState]),
    [rally.shuttle.pos, rally.shuttle.vel, rally.shuttle.state],
  ]);
}

/** The events of one `type`, typed. */
export function ofType<T extends SimEvent['type']>(
  events: readonly SimEvent[],
  type: T,
): Array<Extract<SimEvent, { type: T }>> {
  return events.filter((ev): ev is Extract<SimEvent, { type: T }> => ev.type === type);
}

/** First seeds for which `drawFirstServer` picks P1 and P2 as the first server. */
export const SEED_P1_SERVES = findSeed(0);
export const SEED_P2_SERVES = findSeed(1);

/** A started local match (5 points, 1 game) whose first server is `server`; `extra` overrides the config. */
export function startedMatch(
  server: PlayerIndex,
  extra: Parameters<typeof createMatchSim>[0] = {},
): MatchSim {
  const seed = server === 0 ? SEED_P1_SERVES : SEED_P2_SERVES;
  const sim = createMatchSim({ pointsToWin: 5, gamesToWin: 1, seed, ...extra });
  expect(sim.startMatch()).toBe(true);
  return sim;
}

/** Step idle until the swing of `player` is READY again. */
export function stepUntilSwingReady(sim: MatchSim, player: PlayerIndex): void {
  for (let i = 0; i < 200 && sim.state.rally.swings[player].phase !== 'READY'; i += 1) {
    sim.step(IDLE_PAIR);
  }
  expect(sim.state.rally.swings[player].phase).toBe('READY');
}

/** Warnings the sim logs when it swallows a failure; the refusals that tests provoke on purpose are not among them. */
const FAILURE_WARNING = /^(stepMatch|servePhase|rallySim):/;

/** The failure warnings recorded by a `console.warn` spy. */
export function failureWarnings(warn: MockInstance): string[] {
  return warn.mock.calls
    .map((args) => String(args[0]))
    .filter((message) => FAILURE_WARNING.test(message));
}

/** Fail when the sim swallowed an exception (`stepMatch: step failed`, `servePhase`, `rallySim`) during the test. */
export function expectNoFailureWarnings(warn: MockInstance): void {
  expect(failureWarnings(warn)).toEqual([]);
}
