import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DT,
  HITBOX_LATERAL_HALF_LEN,
  HITBOX_MID,
  ITEM_FIREBALL_SPEED_MULT,
  ITEM_MAGNET_DURATION_S,
  ITEM_MAGNET_HITBOX_MULT,
  ITEM_SLOWMO_DURATION_S,
  ITEM_SLOWMO_TIME_SCALE,
} from '@shared/config';
import { createRng } from '@shared/math/rng';
import { length } from '@shared/math/vec3';
import { stepShuttle, createShuttleState, createShuttleScratch } from '@shared/physics/shuttle';
import { detectSwingHit, hitboxCenterOut } from '@shared/player/hitbox';
import { createPlayerState } from '@shared/player/playerSim';
import { createSwingState, tryStartSwing } from '@shared/player/swing';
import { resolveShot } from '@shared/shots/resolveShot';
import { createMatchSim } from '@shared/match/matchSim';
import { activatePowerup } from '@shared/items/powerups';
import type { SimEvent } from '@shared/types';
import {
  IDLE_PAIR,
  SEED_P1_SERVES,
  copyEvents,
  pressPair,
  servePoint,
  stepUntilSwingReady,
} from '../match/matchTestUtils';

afterEach(() => {
  vi.restoreAllMocks();
});

const SLOWMO_TICKS = Math.round(ITEM_SLOWMO_DURATION_S / DT); // 240
const MAGNET_TICKS = Math.round(ITEM_MAGNET_DURATION_S / DT); // 960

function keepShuttleHighAt(
  sim: ReturnType<typeof createMatchSim>,
  x: number,
  y: number,
  z: number,
): void {
  const sh = sim.state.rally.shuttle;
  (sh.pos as { x: number; y: number; z: number }).x = x;
  (sh.pos as { x: number; y: number; z: number }).y = y;
  (sh.pos as { x: number; y: number; z: number }).z = z;
  (sh.vel as { x: number; y: number; z: number }).x = -1;
  (sh.vel as { x: number; y: number; z: number }).y = 0;
  (sh.vel as { x: number; y: number; z: number }).z = 0;
  (sh as { state: string }).state = 'flying';
}

describe('Hiệu ứng 4 vật phẩm Chế độ Vui (P11-U04..U07)', () => {
  it('P11-U04 Cầu Lửa: cú SMASH kế tiếp nhanh hơn x1.20 (sau mọi hệ số khác); cú không phải smash không tiêu hao; dùng xong mất', () => {
    // 1. Direct resolveShot check: SMASH scales x1.20 after all other multipliers
    const baseOutcome = resolveShot({
      shot: 'SMASH',
      swingKind: 'overhead',
      contact: { x: -3.0, y: 2.6, z: 0 },
      facing: 1,
      airborne: true,
      aim: 0,
      powerSpeedMult: 1.08,
      grade: 'PERFECT',
      rng: createRng(42),
      dtS: DT,
    });
    const fireballOutcome = resolveShot({
      shot: 'SMASH',
      swingKind: 'overhead',
      contact: { x: -3.0, y: 2.6, z: 0 },
      facing: 1,
      airborne: true,
      aim: 0,
      powerSpeedMult: 1.08,
      smashExtraSpeedMult: ITEM_FIREBALL_SPEED_MULT,
      grade: 'PERFECT',
      rng: createRng(42),
      dtS: DT,
    });
    expect(fireballOutcome.speed / baseOutcome.speed).toBeCloseTo(ITEM_FIREBALL_SPEED_MULT, 6);

    // 2. Full MatchSim integration: non-SMASH does not consume fireball; SMASH consumes it and emits itemUse
    const sim = createMatchSim({ ruleset: 'fun', seed: SEED_P1_SERVES });
    sim.startMatch();
    servePoint(sim, 'high');
    activatePowerup(sim.state.powerups, 0, 'fireball', DT);
    expect(sim.state.powerups.players[0].fireballCharges).toBe(1);

    // Clear (standing overhead) does NOT consume fireball
    for (let i = 0; i < 60 && sim.state.rally.swings[0].phase !== 'READY'; i += 1) {
      keepShuttleHighAt(sim, 3.0, 5.0, 0);
      sim.step(IDLE_PAIR);
    }
    expect(sim.state.rally.swings[0].phase).toBe('READY');
    (sim.state.rally as { lastHitter: number | null }).lastHitter = 1;
    (sim.state as { lastHitter: number | null }).lastHitter = 1;
    (sim.state as { serveInPlay: boolean }).serveInPlay = false;
    (sim.state.rally.players[0] as { x: number; y: number; z: number; grounded: boolean }).x = -3.0;
    (sim.state.rally.players[0] as { x: number; y: number; z: number; grounded: boolean }).y = 0;
    (sim.state.rally.players[0] as { x: number; y: number; z: number; grounded: boolean }).z = 0;
    (sim.state.rally.players[0] as { grounded: boolean }).grounded = true;
    keepShuttleHighAt(sim, -2.55, 2.3, 0);
    sim.step(pressPair(0, 'high'));
    let clearHit: Extract<SimEvent, { type: 'hit' }> | undefined;
    let fireballUsedOnClear = false;
    for (let i = 0; i < 20; i += 1) {
      keepShuttleHighAt(sim, -2.55, 2.3, 0);
      const evs = copyEvents(sim.step(IDLE_PAIR));
      for (const ev of evs) {
        if (ev.type === 'hit' && ev.hitter === 0) clearHit = ev;
        if (ev.type === 'itemUse' && ev.item === 'fireball') fireballUsedOnClear = true;
      }
      if (clearHit) break;
    }
    expect(clearHit?.shot).toBe('CLEAR');
    expect(fireballUsedOnClear).toBe(false);
    expect(sim.state.powerups.players[0].fireballCharges).toBe(1);

    // Jump SMASH DOES consume fireball, boosts speed by 1.20x, and emits itemUse
    for (let i = 0; i < 60 && sim.state.rally.swings[0].phase !== 'READY'; i += 1) {
      keepShuttleHighAt(sim, -2.55, 2.75, 0);
      sim.step(IDLE_PAIR);
    }
    (sim.state.rally as { lastHitter: number | null }).lastHitter = 1;
    (sim.state as { lastHitter: number | null }).lastHitter = 1;
    (sim.state.rally.players[0] as { y: number; vy: number; grounded: boolean }).y = 0.45;
    (sim.state.rally.players[0] as { vy: number }).vy = 0.5;
    (sim.state.rally.players[0] as { grounded: boolean }).grounded = false;
    keepShuttleHighAt(sim, -2.55, 2.75, 0);
    sim.step(pressPair(0, 'high'));
    let smashHit: Extract<SimEvent, { type: 'hit' }> | undefined;
    let fireballUseCount = 0;
    for (let i = 0; i < 20; i += 1) {
      keepShuttleHighAt(sim, -2.55, 2.75, 0);
      const evs = copyEvents(sim.step(IDLE_PAIR));
      for (const ev of evs) {
        if (ev.type === 'hit' && ev.hitter === 0) smashHit = ev;
        if (ev.type === 'itemUse' && ev.item === 'fireball' && ev.player === 0) {
          fireballUseCount += 1;
        }
      }
      if (smashHit) break;
    }
    expect(smashHit?.shot).toBe('SMASH');
    expect(fireballUseCount).toBe(1);
    expect(sim.state.powerups.players[0].fireballCharges).toBe(0);
    expect(sim.state.rally.shuttleFireball).toBe(true);
    // Neutral Minh (power=8 -> 64.8 m/s) * jump (1.08) * fireball (1.20) ~ 83.98 m/s (> 75 m/s)
    expect(length(smashHit!.v0)).toBeGreaterThan(75);
  });

  it('P11-U05 Đồng Hồ Chậm: cầu bước dt * 0.6 trong 240 tick; người chơi giữ tốc độ thường; điểm rơi lệch <= 1 cm; hết 2 s về bình thường', () => {
    // 1. Reference flight at normal dt
    const refShuttle = createShuttleState();
    refShuttle.pos = { x: -4.0, y: 2.5, z: 0.4 };
    refShuttle.vel = { x: 22.0, y: 11.0, z: -1.5 };
    refShuttle.state = 'flying';
    const refScratch = createShuttleScratch();
    let normalLandX = 0;
    let normalLandZ = 0;
    let normalFlightTicks = 0;
    for (let i = 0; i < 1000 && refShuttle.state === 'flying'; i += 1) {
      const res = stepShuttle(refShuttle, DT, undefined, refScratch, i + 1);
      normalFlightTicks += 1;
      if (res.landEvent) {
        normalLandX = res.landEvent.x;
        normalLandZ = res.landEvent.z;
      }
    }

    // 2. MatchSim Fun mode with slowmo active for 240 ticks
    const sim = createMatchSim({ ruleset: 'fun', seed: SEED_P1_SERVES });
    sim.startMatch();
    servePoint(sim, 'high');
    activatePowerup(sim.state.powerups, 0, 'slowmo', DT);

    // Put shuttle at same initial pose and make P1 run right
    const sh = sim.state.rally.shuttle;
    (sh.pos as { x: number; y: number; z: number }).x = -4.0;
    (sh.pos as { x: number; y: number; z: number }).y = 2.5;
    (sh.pos as { x: number; y: number; z: number }).z = 0.4;
    (sh.vel as { x: number; y: number; z: number }).x = 22.0;
    (sh.vel as { x: number; y: number; z: number }).y = 11.0;
    (sh.vel as { x: number; y: number; z: number }).z = -1.5;
    (sh as { state: string }).state = 'flying';
    (sim.state.rally.players[0] as { x: number; vx: number }).x = -6.0;
    (sim.state.rally.players[0] as { vx: number }).vx = 0;

    // Compare player speed against normal speed (player NOT slowed down)
    const compSim = createMatchSim({ ruleset: 'competitive', seed: SEED_P1_SERVES });
    compSim.startMatch();
    servePoint(compSim, 'high');
    (compSim.state.rally.players[0] as { x: number; vx: number }).x = -6.0;
    (compSim.state.rally.players[0] as { vx: number }).vx = 0;

    let slowLandX = 0;
    let slowLandZ = 0;
    let slowFlightTicks = 0;
    for (let t = 0; t < 1000; t += 1) {
      if (t < 60) {
        compSim.step([{ ...IDLE_PAIR[0], moveX: 1 }, IDLE_PAIR[1]]);
      }
      const evs = sim.step(t < 60 ? [{ ...IDLE_PAIR[0], moveX: 1 }, IDLE_PAIR[1]] : IDLE_PAIR);
      if (t === 59) {
        expect(sim.state.rally.players[0].x).toBeCloseTo(compSim.state.rally.players[0].x, 9);
        expect(sim.state.rally.players[0].vx).toBeCloseTo(compSim.state.rally.players[0].vx, 9);
      }
      if (t === SLOWMO_TICKS) {
        expect(sim.state.powerups.players[0].slowmoTicks).toBe(0);
      }
      slowFlightTicks += 1;
      const land = evs.find((e) => e.type === 'land');
      if (land && land.type === 'land') {
        slowLandX = land.x;
        slowLandZ = land.z;
        break;
      }
    }

    // Trajectory shape invariant: landing spot matches normal flight within 1 cm
    expect(Math.hypot(slowLandX - normalLandX, slowLandZ - normalLandZ)).toBeLessThanOrEqual(0.01);
    // 240 slowmo ticks advance shuttle by 240 * 0.6 = 144 normal ticks -> saves ~96 ticks
    const expectedExtraTicks = Math.round(SLOWMO_TICKS * (1 - ITEM_SLOWMO_TIME_SCALE));
    expect(slowFlightTicks - normalFlightTicks).toBeGreaterThanOrEqual(expectedExtraTicks - 2);
    expect(slowFlightTicks - normalFlightTicks).toBeLessThanOrEqual(expectedExtraTicks + 2);
  });

  it('P11-U06 Khiên Lưới: chạm lưới vẫn sang sân đối thủ, phát netHit + itemUse, mất sau 1 lần, lần sau bật lại', () => {
    const sim = createMatchSim({ ruleset: 'fun', seed: SEED_P1_SERVES });
    sim.startMatch();
    servePoint(sim, 'high');

    // P1 holds Khiên Lưới and just hit a rally shot into the net
    activatePowerup(sim.state.powerups, 0, 'net_shield', DT);
    (sim.state as { serveInPlay: boolean }).serveInPlay = false;
    (sim.state.rally as { lastHitter: number | null }).lastHitter = 0;
    (sim.state as { lastHitter: number | null }).lastHitter = 0;
    const sh = sim.state.rally.shuttle;
    (sh.pos as { x: number; y: number; z: number }).x = -0.15;
    (sh.pos as { x: number; y: number; z: number }).y = 1.0;
    (sh.pos as { x: number; y: number; z: number }).z = 0.2;
    (sh.vel as { x: number; y: number; z: number }).x = 30;
    (sh.vel as { x: number; y: number; z: number }).y = -2;
    (sh.vel as { x: number; y: number; z: number }).z = 4;
    (sh as { state: string }).state = 'flying';

    const evs1 = copyEvents(sim.step(IDLE_PAIR));
    expect(evs1.some((e) => e.type === 'netHit' && e.fromSide === 0)).toBe(true);
    expect(evs1.some((e) => e.type === 'itemUse' && e.player === 0 && e.item === 'net_shield')).toBe(
      true,
    );
    // Crossed onto P2 side (x > 0, vx > 0) and consumed shield
    expect(sh.pos.x).toBeGreaterThan(0);
    expect(sh.vel.x).toBeGreaterThanOrEqual(0.5);
    expect(sim.state.powerups.players[0].netShieldCharges).toBe(0);

    // Let shuttle fall to floor on opponent's half -> P1 should NOT lose to NET because shield saved it
    let rallyEndedOn = '';
    for (let i = 0; i < 300 && sim.state.phase === 'RALLY'; i += 1) {
      const evs = sim.step(IDLE_PAIR);
      const end = evs.find((e) => e.type === 'rallyEnd');
      if (end && end.type === 'rallyEnd') {
        rallyEndedOn = `${end.winner}:${end.reason}`;
      }
    }
    expect(rallyEndedOn).toBe('0:IN');

    // Second rally: without shield, net hit bounces back to P1's side as usual
    servePoint(sim, 'high');
    (sim.state.rally as { lastHitter: number | null }).lastHitter = 0;
    (sim.state as { lastHitter: number | null }).lastHitter = 0;
    const sh2 = sim.state.rally.shuttle;
    (sh2.pos as { x: number; y: number; z: number }).x = -0.15;
    (sh2.pos as { x: number; y: number; z: number }).y = 1.0;
    (sh2.pos as { x: number; y: number; z: number }).z = 0;
    (sh2.vel as { x: number; y: number; z: number }).x = 30;
    (sh2.vel as { x: number; y: number; z: number }).y = -2;
    (sh2.vel as { x: number; y: number; z: number }).z = 0;
    (sh2 as { state: string }).state = 'flying';

    const evs2 = copyEvents(sim.step(IDLE_PAIR));
    expect(evs2.some((e) => e.type === 'netHit')).toBe(true);
    expect(evs2.some((e) => e.type === 'itemUse')).toBe(false);
    expect(sh2.pos.x).toBeLessThan(0);
  });

  it('P11-U07 Nam Châm Vợt: bán kính hitbox x1.25 trong 960 tick rồi về như cũ; cộng dồn đúng với Vợt Lông Vũ (x1.15 x 1.25)', () => {
    // 1. Direct capsule scale check: Feather Light (1.15) * Magnet (1.25) = 1.4375
    const player = createPlayerState(0, -3.0);
    const swing = createSwingState();
    tryStartSwing(swing, 'high', 'mid', 0, 0);
    swing.phase = 'ACTIVE';
    const center = hitboxCenterOut(player, 'mid', { x: 0, y: 0, z: 0 });
    const combinedScale = 1.15 * ITEM_MAGNET_HITBOX_MULT; // 1.4375
    // Shuttle placed laterally just outside Feather Light reach (1.15) but inside 1.15 * 1.25
    const testZ = (HITBOX_LATERAL_HALF_LEN + HITBOX_MID.radius) * 1.22;
    const outContact = { x: 0, y: 0, z: 0 };
    expect(
      detectSwingHit(
        player,
        swing,
        { x: center.x, y: center.y, z: testZ },
        { x: center.x - 0.01, y: center.y, z: testZ },
        outContact,
        1.15,
      ),
    ).toBeNull();
    expect(
      detectSwingHit(
        player,
        swing,
        { x: center.x, y: center.y, z: testZ },
        { x: center.x - 0.01, y: center.y, z: testZ },
        outContact,
        combinedScale,
      ),
    ).not.toBeNull();

    // 2. MatchSim duration & stacking check: exact 960 ticks then reverts
    const sim = createMatchSim({
      ruleset: 'fun',
      seed: SEED_P1_SERVES,
      equipment: [
        { racket: 'feather_light', shoe: null, headband: null },
        { racket: 'light_breeze', shoe: null, headband: null },
      ],
    });
    sim.startMatch();
    servePoint(sim, 'high');
    expect(sim.state.rally.playerParams[0].hitboxScale).toBeCloseTo(1.15, 6);

    activatePowerup(sim.state.powerups, 0, 'magnet', DT);
    expect(sim.state.powerups.players[0].magnetTicks).toBe(MAGNET_TICKS);

    // Run 959 ticks keeping shuttle aloft -> magnet still active on tick 959
    for (let i = 0; i < MAGNET_TICKS - 1; i += 1) {
      keepShuttleHighAt(sim, 3.0, 5.0, 0);
      sim.step(IDLE_PAIR);
    }
    expect(sim.state.powerups.players[0].magnetTicks).toBe(1);

    // Place shuttle at outer Magnet+FeatherLight zone and swing at tick 960 (last active tick)
    (sim.state.rally as { lastHitter: number | null }).lastHitter = 1;
    (sim.state.rally.players[0] as { x: number; y: number; z: number }).x = -3.0;
    (sim.state.rally.players[0] as { y: number }).y = 0;
    (sim.state.rally.players[0] as { z: number }).z = 0;
    const pCenter = hitboxCenterOut(sim.state.rally.players[0], 'mid', { x: 0, y: 0, z: 0 });
    keepShuttleHighAt(sim, pCenter.x, pCenter.y, testZ);
    const swing1 = sim.state.rally.swings[0];
    swing1.phase = 'ACTIVE';
    swing1.elapsedTicks = 6;
    swing1.kind = 'mid';
    swing1.button = 'high';
    swing1.hasHit = false;
    // Tick 960: magnet is still 1 during stepRally -> hits at outer zone, then ticks down to 0!
    sim.step(IDLE_PAIR);
    expect(sim.state.rally.lastHitter).toBe(0);
    expect(sim.state.powerups.players[0].magnetTicks).toBe(0);

    // Tick 961+: magnet expired -> reset swing ready & test same outer Z misses
    for (let i = 0; i < 60 && sim.state.rally.swings[0].phase !== 'READY'; i += 1) {
      keepShuttleHighAt(sim, 3.0, 5.0, 0);
      sim.step(IDLE_PAIR);
    }
    stepUntilSwingReady(sim, 0);
    (sim.state.rally as { lastHitter: number | null }).lastHitter = 1;
    const sh = sim.state.rally.shuttle;
    (sh.pos as { x: number; y: number; z: number }).x = pCenter.x;
    (sh.pos as { y: number }).y = pCenter.y;
    (sh.pos as { z: number }).z = testZ;
    (sh.vel as { x: number; y: number; z: number }).x = -1;
    (sh.vel as { y: number }).y = 0;
    (sh.vel as { z: number }).z = 0;
    const swing2 = sim.state.rally.swings[0];
    swing2.phase = 'ACTIVE';
    swing2.elapsedTicks = 6;
    swing2.kind = 'mid';
    swing2.button = 'high';
    swing2.hasHit = false;
    sim.step(IDLE_PAIR);
    expect(sim.state.rally.lastHitter).toBe(1); // missed after magnet expired
  });
});
