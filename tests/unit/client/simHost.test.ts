import { describe, expect, it } from 'vitest';
import { createSimHost, type SimHost } from '../../../src/client/simHost';
import {
  AI_SERVE_DELAY_MAX_S,
  AI_SERVE_DELAY_MIN_S,
  DT,
  SERVE_WINDUP,
  SHUTTLE_VT_FEATHER,
  SHUTTLE_VT_PLASTIC,
} from '@shared/config';
import { createRng } from '@shared/math/rng';
import { drawFirstServer } from '@shared/rules/serve';
import { IDLE_INPUT_FRAME, type InputFrame, type PlayerIndex } from '@shared/types';

const IDLE: InputFrame = IDLE_INPUT_FRAME;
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

describe('SimHost MENU sandbox after a PvE match (nghiệm thu Phase 5, A2)', () => {
  it('hồi quy: sau khi rời trận PvE về MENU, phím P2 điều khiển P2 (sân tập D-025), phím P1 vẫn chạy', () => {
    const host = createSimHost();
    expect(host.startMatch({ mode: 'pve', difficulty: 'normal', pointsToWin: 5, seed: 7 })).toBe(true);
    stepUntilPhase(host, 'AWAIT_SERVE');
    expect(host.pause()).toBe(true);
    expect(host.quitToMenu()).toBe(true);
    expect(host.match.state.phase).toBe('MENU');
    expect(host.match.state.cfg.mode).toBe('pve');

    const p1Before = host.rally.players[0].x;
    const p2Before = host.rally.players[1].x;
    const keys: readonly [InputFrame, InputFrame] = [
      { ...IDLE, moveX: -1 },
      { ...IDLE, moveX: -1 },
    ];
    for (let t = 0; t < 60; t += 1) {
      host.step(keys);
    }
    // P1 runs back (-x), P2 runs toward the net (-x); both must move at least half a metre.
    expect(p1Before - host.rally.players[0].x).toBeGreaterThanOrEqual(0.5);
    expect(p2Before - host.rally.players[1].x).toBeGreaterThanOrEqual(0.5);
  });

  it('đối chứng: trong RALLY của trận PvE, phím P2 bị bỏ qua (bot điều khiển P2)', () => {
    const [seed] = seedsWithServer(0, 1);
    if (seed === undefined) throw new Error('no seed with P1 serving');
    const host = createSimHost();
    expect(host.startMatch({ mode: 'pve', difficulty: 'normal', pointsToWin: 5, seed })).toBe(true);
    stepUntilPhase(host, 'AWAIT_SERVE');
    expect(host.match.state.server).toBe(0);
    const serveKeys: readonly [InputFrame, InputFrame] = [
      { ...IDLE, swing: 'high' },
      IDLE,
    ];
    host.step(serveKeys);
    stepUntilPhase(host, 'RALLY');

    const p2Before = host.rally.players[1].x;
    const keys: readonly [InputFrame, InputFrame] = [IDLE, { ...IDLE, moveX: -1 }];
    // The normal bot reacts after 240 ms (29 ticks) and stands still until then; 20 ticks stay inside that window.
    for (let t = 0; t < 20; t += 1) {
      host.step(keys);
    }
    expect(host.match.state.phase).toBe('RALLY');
    expect(Math.abs(host.rally.players[1].x - p2Before)).toBeLessThan(0.01);
  });
});

describe('SimHost MENU control delegation (B5, B6)', () => {
  it('B5/B6: host.setCharacter và host.setShuttleType ủy quyền qua MatchSim và từ chối ngoài MENU', () => {
    const host = createSimHost();
    expect(host.setCharacter(0, 'lan')).toBe(true);
    expect(host.match.state.cfg.characters[0]).toBe('lan');
    expect(host.rally.players[0].character).toBe('lan');

    expect(host.setShuttleType('plastic')).toBe(true);
    expect(host.rally.shuttle.type).toBe('plastic');
    expect(host.rally.physicsCfg.vt).toBeCloseTo(SHUTTLE_VT_PLASTIC, 12);

    expect(host.startMatch({ mode: 'pve', pointsToWin: 5, seed: 5 })).toBe(true);
    expect(host.rally.shuttle.type).toBe('feather');
    expect(host.rally.physicsCfg.vt).toBe(SHUTTLE_VT_FEATHER);
    expect(host.setCharacter(0, 'minh')).toBe(false);
    expect(host.setShuttleType('plastic')).toBe(false);
    expect(host.rally.shuttle.type).toBe('feather');
  });
});
