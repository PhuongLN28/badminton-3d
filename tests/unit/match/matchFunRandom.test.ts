import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { createRng } from '@shared/math/rng';
import { createMatchSim } from '@shared/match/matchSim';
import {
  IDLE_INPUT_FRAME,
  type AimDirection,
  type InputFrame,
  type PressedSwingButton,
  type SimEvent,
} from '@shared/types';
import { expectNoFailureWarnings, mutable, stateDigest } from './matchTestUtils';

const TICKS = 20_000;

let warn: MockInstance;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  expectNoFailureWarnings(warn);
  vi.restoreAllMocks();
});

function createRandomFunInputs(seed: number): () => readonly [InputFrame, InputFrame] {
  const rng = createRng(seed);
  const buttons: readonly PressedSwingButton[] = ['high', 'soft'];
  const frames: [InputFrame, InputFrame] = [
    { ...IDLE_INPUT_FRAME },
    { ...IDLE_INPUT_FRAME },
  ];
  let tick = 0;
  return () => {
    for (const frame of frames) {
      if (tick % 12 === 0) {
        frame.moveX = rng.int(-1, 1);
        frame.moveZ = rng.int(-1, 1);
      }
      frame.jump = rng.next() < 0.02;
      frame.sprint = rng.next() < 0.25;
      if (rng.next() < 0.03) {
        frame.swing = buttons[rng.int(0, 1)] ?? 'high';
        frame.aim = rng.int(-1, 1) as AimDirection;
        frame.aimSide = rng.int(-1, 1) as AimDirection;
      } else {
        frame.swing = null;
        frame.aim = 0;
        frame.aimSide = 0;
      }
    }
    tick += 1;
    return frames;
  };
}

function runFunMatch(seed: number): {
  eventsJson: string[];
  digest: string;
  rallyEnds: number;
  itemSpawns: number;
  itemPickups: number;
  itemExpires: number;
} {
  const sim = createMatchSim({ ruleset: 'fun', pointsToWin: 5, gamesToWin: 1, seed });
  sim.startMatch();
  const nextInput = createRandomFunInputs(seed ^ 0x13579bdf);
  const eventsJson: string[] = [];
  let rallyEnds = 0;
  let ralliesThisGame = 0;
  let itemSpawns = 0;
  let itemPickups = 0;
  let itemExpires = 0;

  for (let t = 0; t < TICKS; t += 1) {
    if (sim.state.phase === 'MATCH_END') {
      expect(sim.rematch()).toBe(true);
      ralliesThisGame = 0;
    }
    const events: readonly SimEvent[] = sim.step(nextInput());
    for (const ev of events) {
      eventsJson.push(JSON.stringify(ev));
      if (ev.type === 'rallyEnd') {
        rallyEnds += 1;
        ralliesThisGame += 1;
      } else if (ev.type === 'gameEnd') {
        ralliesThisGame = 0;
      } else if (ev.type === 'itemSpawn') {
        itemSpawns += 1;
      } else if (ev.type === 'itemPickup') {
        itemPickups += 1;
      } else if (ev.type === 'itemExpire') {
        itemExpires += 1;
      }
    }

    for (const p of sim.state.rally.players) {
      if (
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        !Number.isFinite(p.z) ||
        !Number.isFinite(p.vx) ||
        !Number.isFinite(p.vy) ||
        !Number.isFinite(p.vz)
      ) {
        throw new Error(`Non-finite player state at tick ${t}`);
      }
    }
    const sh = sim.state.rally.shuttle;
    if (
      !Number.isFinite(sh.pos.x) ||
      !Number.isFinite(sh.pos.y) ||
      !Number.isFinite(sh.pos.z) ||
      !Number.isFinite(sh.vel.x) ||
      !Number.isFinite(sh.vel.y) ||
      !Number.isFinite(sh.vel.z)
    ) {
      throw new Error(`Non-finite shuttle state at tick ${t}`);
    }

    if (sim.state.phase !== 'GAME_END' && sim.state.phase !== 'MATCH_END') {
      const scoreSum = sim.state.score[0] + sim.state.score[1];
      if (scoreSum !== ralliesThisGame) {
        throw new Error(`Score mismatch at tick ${t}: ${scoreSum} !== ${ralliesThisGame}`);
      }
    }
  }

  return {
    eventsJson,
    digest: stateDigest(mutable(sim)),
    rallyEnds,
    itemSpawns,
    itemPickups,
    itemExpires,
  };
}

describe('Trận ngẫu nhiên Chế độ Vui dài và tất định (P11-U08)', () => {
  it('P11-U08 Luật và bất biến fun 20 000 tick: 0 exception, bất biến điểm, tất định theo seed', { timeout: 30_000 }, () => {
    const runA = runFunMatch(20261211);
    const runB = runFunMatch(20261211);
    expect(runA.rallyEnds).toBeGreaterThan(0);
    expect(runA.itemSpawns).toBeGreaterThan(0);
    expect(runA.itemPickups + runA.itemExpires).toBe(runA.itemSpawns);
    expect(runA.digest).toBe(runB.digest);
    expect(runA.eventsJson).toEqual(runB.eventsJson);
  });
});
