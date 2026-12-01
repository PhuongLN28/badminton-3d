import { describe, expect, it } from 'vitest';
import { createSimHost, type SimHost } from '../../../src/client/simHost';
import { AI_SERVE_DELAY_MAX_S, AI_SERVE_DELAY_MIN_S, DT, SERVE_WINDUP } from '@shared/config';
import { createRng } from '@shared/math/rng';
import { drawFirstServer } from '@shared/rules/serve';
import type { InputFrame, PlayerIndex } from '@shared/types';

const IDLE: InputFrame = { moveX: 0, jump: false, swing: null, aim: 0 };
const IDLE_KEYS: readonly [InputFrame, InputFrame] = [IDLE, IDLE];

/** Seeds (from 1 upwards) whose first-server draw is `server`. */
function seedsWithServer(server: PlayerIndex, count: number): number[] {
  const seeds: number[] = [];
  for (let s = 1; seeds.length < count; s += 1) {
    if (drawFirstServer(s) === server) seeds.push(s);
  }
  return seeds;
}

/** Step the host idle until `phase` (after the step); fails the test when it takes too long. */
function stepUntilPhase(host: SimHost, phase: string, maxSteps = 2000): void {
  for (let i = 0; i < maxSteps; i += 1) {
    if (host.match.state.phase === phase) return;
    host.step(IDLE_KEYS);
  }
  throw new Error(`phase ${phase} not reached within ${maxSteps} steps (now ${host.match.state.phase})`);
}

/**
 * Ticks the PvE bot (P2) waits in AWAIT_SERVE before it presses the serve button: steps from the first
 * AWAIT_SERVE step to the `serve` event, minus the serve wind-up.
 */
function botServeDelayTicks(seed: number): number {
  const host = createSimHost();
  expect(host.startMatch({ mode: 'pve', difficulty: 'normal', pointsToWin: 5, seed })).toBe(true);
  stepUntilPhase(host, 'AWAIT_SERVE');
  expect(host.match.state.server).toBe(1);
  const windupTicks = Math.round(SERVE_WINDUP / DT);
  for (let step = 0; step < 400; step += 1) {
    const events = host.step(IDLE_KEYS);
    if (events.some((ev) => ev.type === 'serve' && ev.server === 1)) {
      return step - windupTicks;
    }
  }
  throw new Error(`bot did not serve within 400 steps for seed ${seed}`);
}

describe('SimHost PvE bot seeding (nghiệm thu Phase 5, A1)', () => {
  it('P5-U10 hồi quy: độ trễ giao đầu của bot P2 phủ [0.8, 1.5] s, RNG của bot độc lập với RNG bốc thăm', () => {
    const seeds = seedsWithServer(1, 150);
    const minTicks = Math.round(AI_SERVE_DELAY_MIN_S / DT) - 1;
    const maxTicks = Math.round(AI_SERVE_DELAY_MAX_S / DT) + 1;
    const delaysS: number[] = [];
    let sameAsDrawRng = 0;

    for (const seed of seeds) {
      const delayTicks = botServeDelayTicks(seed);
      expect(delayTicks, `seed ${seed}`).toBeGreaterThanOrEqual(minTicks);
      expect(delayTicks, `seed ${seed}`).toBeLessThanOrEqual(maxTicks);
      delaysS.push(delayTicks * DT);
      // If the bot shared `createRng(seed)` with the first-server draw, its first number would be the draw itself.
      const u1 = createRng(seed).next();
      const delayIfShared = Math.round((AI_SERVE_DELAY_MIN_S + u1 * (AI_SERVE_DELAY_MAX_S - AI_SERVE_DELAY_MIN_S)) / DT);
      if (Math.abs(delayTicks - delayIfShared) <= 1) sameAsDrawRng += 1;
    }

    // The draw gave P2 the serve, so u1 >= 0.5; a bot sharing that stream could never serve before 1.15 s.
    const shortest = Math.min(...delaysS);
    const longest = Math.max(...delaysS);
    expect(shortest).toBeLessThan(1.15);
    expect(longest).toBeGreaterThan(1.15);
    expect(sameAsDrawRng).toBeLessThanOrEqual(Math.ceil(seeds.length * 0.1));
  });
});
