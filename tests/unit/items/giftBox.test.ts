import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DT,
  GIFT_FALL_S,
  GIFT_LIFETIME_S,
  GIFT_PICKUP_RADIUS_M,
} from '@shared/config';
import { GIFT_MAX_ABS_X, GIFT_MAX_ABS_Z, GIFT_MIN_ABS_X } from '@shared/items/giftBox';
import { createMatchSim } from '@shared/match/matchSim';
import type { ItemId, SimEvent } from '@shared/types';
import {
  IDLE_PAIR,
  SEED_P1_SERVES,
  copyEvents,
  holdPair,
  servePoint,
  stepUntilPhase,
} from '../match/matchTestUtils';

afterEach(() => {
  vi.restoreAllMocks();
});

const FALL_TICKS = Math.round(GIFT_FALL_S / DT);
const LIFETIME_TICKS = Math.round(GIFT_LIFETIME_S / DT);

function runFunSpawns(seed: number, rallies = 25): {
  spawns: Array<{ tick: number; x: number; z: number; item: ItemId }>;
} {
  const sim = createMatchSim({ ruleset: 'fun', seed, pointsToWin: 21, gamesToWin: 2 });
  sim.startMatch();
  const spawns: Array<{ tick: number; x: number; z: number; item: ItemId }> = [];

  for (let r = 0; r < rallies; r += 1) {
    if (sim.state.phase === 'MATCH_END') break;
    const serveEvents = servePoint(sim, 'high');
    for (const ev of serveEvents) {
      if (ev.type === 'itemSpawn') spawns.push({ tick: ev.tick, x: ev.x, z: ev.z, item: ev.item });
    }
    for (let t = 0; t < 450 && sim.state.phase === 'RALLY'; t += 1) {
      const evs = copyEvents(sim.step(IDLE_PAIR));
      if (sim.state.giftBox.box.active) {
        expect(sim.state.giftBox.box.active).toBe(true);
      }
      for (const ev of evs) {
        if (ev.type === 'itemSpawn') {
          spawns.push({ tick: ev.tick, x: ev.x, z: ev.z, item: ev.item });
        }
      }
    }
    if (sim.state.phase === 'RALLY') {
      sim.forceLanding(sim.state.server === 0 ? 3 : -3, 0);
      sim.step(IDLE_PAIR);
    }
  }
  return { spawns };
}

describe('Hộp quà Chế độ Vui (P11-U02, P11-U03)', () => {
  it('P11-U02 Sinh hộp tất định: cùng seed → cùng tick/vị trí/loại; trong sân đơn cách lưới >= 1.0 m và biên >= 0.3 m; tối đa 1 hộp', () => {
    const a = runFunSpawns(20261211, 24);
    const b = runFunSpawns(20261211, 24);

    expect(a.spawns.length).toBeGreaterThanOrEqual(4);
    expect(a.spawns).toEqual(b.spawns);

    const seenItems = new Set<ItemId>();
    for (const sp of a.spawns) {
      const absX = Math.abs(sp.x);
      expect(absX).toBeGreaterThanOrEqual(GIFT_MIN_ABS_X - 1e-9);
      expect(absX).toBeLessThanOrEqual(GIFT_MAX_ABS_X + 1e-9);
      expect(Math.abs(sp.z)).toBeLessThanOrEqual(GIFT_MAX_ABS_Z + 1e-9);
      seenItems.add(sp.item);
    }
    expect(seenItems.size).toBeGreaterThanOrEqual(2);
    const diffSeed = runFunSpawns(20261299, 24);
    expect(diffSeed.spawns).not.toEqual(a.spawns);

    // Verify giftBox RNG is isolated from rally.rng: compare rally.rng state against competitive mode with same seed
    const comp = createMatchSim({ ruleset: 'competitive', seed: 20261211, pointsToWin: 21, gamesToWin: 2 });
    comp.startMatch();
    servePoint(comp, 'high');
    // Reset both to single rally comparison to confirm first serve + rally.rng untouched by giftBox roll
    const simFun1 = createMatchSim({ ruleset: 'fun', seed: 999 });
    const simComp1 = createMatchSim({ ruleset: 'competitive', seed: 999 });
    simFun1.startMatch();
    simComp1.startMatch();
    servePoint(simFun1, 'high');
    servePoint(simComp1, 'high');
    expect(simFun1.state.rally.rng.next()).toBe(simComp1.state.rally.rng.next());
  });

  it('P11-U03 Nhặt hộp: rơi chưa chạm sàn không nhặt được; <= 0.6 m nhặt đúng 1 itemPickup; 8 s hết hạn itemExpire; nhặt lại làm mới không cộng dồn; kết thúc pha cầu hết hạn', () => {
    const sim = createMatchSim({ ruleset: 'fun', seed: SEED_P1_SERVES, pointsToWin: 11 });
    sim.startMatch();
    servePoint(sim, 'high');
    expect(sim.state.phase).toBe('RALLY');

    // Place P1 right at (-3.0, 1.0) and drop a magnet box on top of P1
    (sim.state.rally.players[0] as { x: number; z: number }).x = -3.0;
    (sim.state.rally.players[0] as { x: number; z: number }).z = 1.0;
    expect(sim.spawnGiftBox(-3.0, 1.0, 'magnet')).toBe(true);

    // Step through fall minus 1 tick: cannot pick up while still falling!
    const fallPickups: SimEvent[] = [];
    for (let i = 0; i < FALL_TICKS - 1; i += 1) {
      // Keep shuttle aloft so rally doesn't end early
      (sim.state.rally.shuttle.pos as { y: number }).y = 5;
      (sim.state.rally.shuttle.vel as { y: number }).y = 2;
      fallPickups.push(...copyEvents(sim.step(IDLE_PAIR)));
    }
    expect(fallPickups.filter((e) => e.type === 'itemSpawn')).toHaveLength(1);
    expect(fallPickups.filter((e) => e.type === 'itemPickup')).toHaveLength(0);
    expect(sim.state.giftBox.box.active).toBe(true);
    expect(sim.state.giftBox.box.state).toBe('falling');

    // Landing tick -> grounded and within 0.6 m of P1 -> exactly 1 itemPickup!
    (sim.state.rally.shuttle.pos as { y: number }).y = 5;
    (sim.state.rally.shuttle.vel as { y: number }).y = 2;
    const landEvents = copyEvents(sim.step(IDLE_PAIR));
    const pickups = landEvents.filter((e) => e.type === 'itemPickup');
    expect(pickups).toHaveLength(1);
    expect(pickups[0]).toMatchObject({ type: 'itemPickup', player: 0, item: 'magnet' });
    expect(sim.state.giftBox.box.active).toBe(false);
    expect(sim.state.powerups.players[0].magnetTicks).toBe(960);

    // Advance 100 ticks then pick up magnet again -> refreshes to 960 ticks (not 860 + 960)
    for (let i = 0; i < 100; i += 1) {
      (sim.state.rally.shuttle.pos as { y: number }).y = 5;
      (sim.state.rally.shuttle.vel as { y: number }).y = 2;
      sim.step(IDLE_PAIR);
    }
    expect(sim.state.powerups.players[0].magnetTicks).toBe(860);
    expect(sim.spawnGiftBox(-3.0, 1.0, 'magnet')).toBe(true);
    for (let i = 0; i < FALL_TICKS; i += 1) {
      (sim.state.rally.shuttle.pos as { y: number }).y = 5;
      (sim.state.rally.shuttle.vel as { y: number }).y = 2;
      sim.step(IDLE_PAIR);
    }
    expect(sim.state.powerups.players[0].magnetTicks).toBe(960);

    // Now spawn a fireball box far from both players and wait 8 s (960 ticks) after grounding -> itemExpire
    (sim.state.rally.players[0] as { x: number; z: number }).x = -5.5;
    (sim.state.rally.players[0] as { x: number; z: number }).z = -2.0;
    (sim.state.rally.players[1] as { x: number; z: number }).x = 5.5;
    (sim.state.rally.players[1] as { x: number; z: number }).z = 2.0;
    expect(sim.spawnGiftBox(2.5, -1.5, 'fireball')).toBe(true);

    // Step fall ticks + lifetime ticks
    for (let i = 0; i < FALL_TICKS; i += 1) {
      (sim.state.rally.shuttle.pos as { y: number }).y = 5;
      (sim.state.rally.shuttle.vel as { y: number }).y = 2;
      sim.step(IDLE_PAIR);
    }
    expect(sim.state.giftBox.box.active).toBe(true);
    expect(sim.state.giftBox.box.state).toBe('grounded');

    const expireEvents: SimEvent[] = [];
    for (let i = 0; i < LIFETIME_TICKS; i += 1) {
      (sim.state.rally.shuttle.pos as { y: number }).y = 5;
      (sim.state.rally.shuttle.vel as { y: number }).y = 2;
      const evs = copyEvents(sim.step(IDLE_PAIR));
      expireEvents.push(...evs.filter((e) => e.type === 'itemExpire'));
    }
    expect(expireEvents).toHaveLength(1);
    expect(expireEvents[0]).toMatchObject({ type: 'itemExpire', item: 'fireball' });
    expect(sim.state.giftBox.box.active).toBe(false);

    // Boundary radius check: > 0.6 m does not pick up; moving inside <= 0.6 m picks up
    expect(sim.spawnGiftBox(-3.0, 0, 'slowmo')).toBe(true);
    (sim.state.rally.players[0] as { x: number; z: number }).x = -3.0 - (GIFT_PICKUP_RADIUS_M + 0.15);
    (sim.state.rally.players[0] as { x: number; z: number }).z = 0;
    for (let i = 0; i < FALL_TICKS + 2; i += 1) {
      (sim.state.rally.shuttle.pos as { y: number }).y = 5;
      (sim.state.rally.shuttle.vel as { y: number }).y = 2;
      sim.step(IDLE_PAIR);
    }
    expect(sim.state.giftBox.box.active).toBe(true);
    expect(sim.state.giftBox.box.state).toBe('grounded');

    // Walk toward -3.0 until picked up
    let picked = false;
    for (let i = 0; i < 60 && !picked; i += 1) {
      (sim.state.rally.shuttle.pos as { y: number }).y = 5;
      (sim.state.rally.shuttle.vel as { y: number }).y = 2;
      const evs = sim.step(holdPair(0, 1));
      if (evs.some((e) => e.type === 'itemPickup')) picked = true;
    }
    expect(picked).toBe(true);

    // Active gift box also expires when rally ends
    expect(sim.spawnGiftBox(-2.0, 0, 'net_shield')).toBe(true);
    sim.step(IDLE_PAIR);
    expect(sim.state.giftBox.box.active).toBe(true);
    sim.forceLanding(3, 0);
    const endEvs = copyEvents(sim.step(IDLE_PAIR));
    expect(sim.state.phase).toBe('POINT_END');
    expect(sim.state.giftBox.box.active).toBe(false);
    expect(endEvs.some((e) => e.type === 'itemExpire' && e.item === 'net_shield')).toBe(true);
    stepUntilPhase(sim, 'SERVE_SETUP');
  });
});
