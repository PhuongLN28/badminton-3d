import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import { predictIntercepts } from '@shared/ai/predictor';
import type { BotObservation } from '@shared/ai/types';
import { DT, ITEM_SLOWMO_TIME_SCALE } from '@shared/config';
import { createRng } from '@shared/math/rng';
import { createShuttleScratch, createShuttleState, stepShuttle } from '@shared/physics/shuttle';
import { createMatchSim } from '@shared/match/matchSim';
import { solveShot } from '@shared/shots/shotSolver';
import { getShotParams } from '@shared/shots/shotTypes';
import { IDLE_INPUT_FRAME, type GiftBoxSnapshot, type PlayerSnapshot } from '@shared/types';
import {
  SEED_P1_SERVES,
  copyEvents,
  servePoint,
} from '../match/matchTestUtils';

afterEach(() => {
  vi.restoreAllMocks();
});

function makePlayerSnap(player: 0 | 1, x: number, z = 0): PlayerSnapshot {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: player === 0 ? 1 : -1,
    grounded: true,
    swingState: 'READY',
    stamina: 1,
  };
}

function makeBotObs(
  tick: number,
  botX: number,
  botZ: number,
  shuttle: BotObservation['shuttle'],
  items?: readonly GiftBoxSnapshot[],
  selfEffects?: PlayerSnapshot['effects'],
  oppEffects?: PlayerSnapshot['effects'],
  events: BotObservation['events'] = [],
): BotObservation {
  return {
    tick,
    stepDtS: DT,
    phase: 'RALLY',
    server: 0,
    self: {
      ...makePlayerSnap(1, botX, botZ),
      ...(selfEffects !== undefined ? { effects: selfEffects } : {}),
    },
    opponent: {
      ...makePlayerSnap(0, -3.4, 0),
      ...(oppEffects !== undefined ? { effects: oppEffects } : {}),
    },
    shuttle,
    score: { points: [0, 0], games: [0, 0] },
    events,
    ...(items !== undefined ? { items } : {}),
  };
}

describe('AI Chế độ Vui & nhặt vật phẩm (P11-U09)', () => {
  it('P11-U09 AI nhặt hộp: Thường/Khó nhặt hộp khi chờ; Dễ bỏ qua; không bỏ cầu để nhặt hộp; dự đoán đúng khi Đồng Hồ Chậm chạy', () => {
    // 1. Waiting bot on P2: Normal & Hard pick up an own-court gift box; Easy ignores it
    for (const diff of ['normal', 'hard', 'easy'] as const) {
      const sim = createMatchSim({ ruleset: 'fun', mode: 'pve', difficulty: diff, seed: SEED_P1_SERVES });
      sim.startMatch();
      servePoint(sim, 'high');
      const bot = createBotController(1, diff, SEED_P1_SERVES);

      // Put shuttle high & heading back to P1 (bot has just hit and is waiting)
      const sh = sim.state.rally.shuttle;
      (sh.pos as { x: number; y: number; z: number }).x = -1.0;
      (sh.pos as { y: number }).y = 4.0;
      (sh.pos as { z: number }).z = 0;
      (sh.vel as { x: number; y: number; z: number }).x = -12;
      (sh.vel as { y: number }).y = 6;
      (sh.vel as { z: number }).z = 0;
      (sh as { state: string }).state = 'flying';
      (sim.state.rally as { lastHitter: number | null }).lastHitter = 1;
      (sim.state as { lastHitter: number | null }).lastHitter = 1;
      (sim.state as { serveInPlay: boolean }).serveInPlay = false;

      // Drop gift box on P2's court at (4.5, 1.5)
      expect(sim.spawnGiftBox(4.5, 1.5, 'fireball')).toBe(true);

      let pickedByBot = false;
      let prevEvents: BotObservation['events'] = [
        {
          type: 'hit',
          tick: sim.state.rally.tick,
          hitter: 1,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { x: 3.4, y: 2.3, z: 0 },
          v0: { x: -12, y: 6, z: 0 },
          speedKmh: 48,
          targetDepth: 4,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];
      for (let t = 0; t < 240 && sim.state.phase === 'RALLY'; t += 1) {
        // Keep shuttle on P1's side moving leftward so bot remains in waiting state
        (sh.pos as { x: number; y: number; z: number }).x = -2.0;
        (sh.pos as { y: number }).y = 4.5;
        (sh.pos as { z: number }).z = 0;
        (sh.vel as { x: number; y: number; z: number }).x = -10;
        (sh.vel as { y: number }).y = 5;
        (sh.vel as { z: number }).z = 0;

        const obs = makeBotObs(
          sim.state.rally.tick,
          sim.state.rally.players[1].x,
          sim.state.rally.players[1].z,
          {
            x: sh.pos.x,
            y: sh.pos.y,
            z: sh.pos.z,
            vx: sh.vel.x,
            vy: sh.vel.y,
            vz: sh.vel.z,
            state: 'flying',
            type: 'feather',
          },
          sim.state.giftBox.box.active
            ? [
                {
                  x: sim.state.giftBox.box.x,
                  y: sim.state.giftBox.box.y,
                  z: sim.state.giftBox.box.z,
                  item: sim.state.giftBox.box.item,
                  state: sim.state.giftBox.box.state,
                  fallRemainingTicks: sim.state.giftBox.box.fallRemainingTicks,
                  ttlTicks: sim.state.giftBox.box.ttlTicks,
                },
              ]
            : [],
          undefined,
          undefined,
          prevEvents,
        );
        const botInput = bot.update(obs);
        const evs = copyEvents(sim.step([IDLE_INPUT_FRAME, botInput]));
        prevEvents = [];
        if (evs.some((e) => e.type === 'itemPickup' && e.player === 1)) {
          pickedByBot = true;
          break;
        }
      }

      if (diff === 'easy') {
        expect(pickedByBot).toBe(false);
      } else {
        expect(pickedByBot).toBe(true);
      }
    }

    // 2. Incoming shuttle + gift box elsewhere: bot intercepts shuttle, does NOT abandon shuttle
    for (const diff of ['normal', 'hard'] as const) {
      const sim = createMatchSim({ ruleset: 'fun', mode: 'pve', difficulty: diff, seed: SEED_P1_SERVES });
      sim.startMatch();
      servePoint(sim, 'high');
      const bot = createBotController(1, diff, SEED_P1_SERVES);

      // P1 hits a valid CLEAR to (4.8, 0) while a gift box sits far away at (1.5, -2.0)
      const clearSol = solveShot({
        shot: 'CLEAR',
        contact: { x: -3.5, y: 2.5, z: 0 },
        facing: 1,
        targetDepth: 4.8,
        targetSide: 0,
        params: getShotParams('CLEAR'),
        assist: true,
        dtS: DT,
      });
      const sh = sim.state.rally.shuttle;
      (sh.pos as { x: number; y: number; z: number }).x = -3.5;
      (sh.pos as { y: number }).y = 2.5;
      (sh.pos as { z: number }).z = 0;
      (sh.vel as { x: number; y: number; z: number }).x = clearSol.v0.x;
      (sh.vel as { y: number }).y = clearSol.v0.y;
      (sh.vel as { z: number }).z = clearSol.v0.z;
      (sh as { state: string }).state = 'flying';
      (sim.state.rally as { lastHitter: number | null }).lastHitter = 0;
      (sim.state as { lastHitter: number | null }).lastHitter = 0;
      (sim.state as { serveInPlay: boolean }).serveInPlay = false;

      expect(sim.spawnGiftBox(1.5, -2.0, 'magnet')).toBe(true);

      let botHitShuttle = false;
      let prevEvs: BotObservation['events'] = [
        {
          type: 'hit',
          tick: sim.state.rally.tick,
          hitter: 0,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { x: -3.5, y: 2.5, z: 0 },
          v0: { x: clearSol.v0.x, y: clearSol.v0.y, z: clearSol.v0.z },
          speedKmh: 94,
          targetDepth: 4.8,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];
      for (let t = 0; t < 260 && sim.state.phase === 'RALLY'; t += 1) {
        const obs = makeBotObs(
          sim.state.rally.tick,
          sim.state.rally.players[1].x,
          sim.state.rally.players[1].z,
          {
            x: sh.pos.x,
            y: sh.pos.y,
            z: sh.pos.z,
            vx: sh.vel.x,
            vy: sh.vel.y,
            vz: sh.vel.z,
            state: sh.state,
            type: 'feather',
          },
          sim.state.giftBox.box.active
            ? [
                {
                  x: sim.state.giftBox.box.x,
                  y: sim.state.giftBox.box.y,
                  z: sim.state.giftBox.box.z,
                  item: sim.state.giftBox.box.item,
                  state: sim.state.giftBox.box.state,
                  fallRemainingTicks: sim.state.giftBox.box.fallRemainingTicks,
                  ttlTicks: sim.state.giftBox.box.ttlTicks,
                },
              ]
            : [],
          undefined,
          undefined,
          prevEvs,
        );
        const botInput = bot.update(obs);
        const evs = copyEvents(sim.step([IDLE_INPUT_FRAME, botInput]));
        prevEvs = evs;
        if (evs.some((e) => e.type === 'hit' && e.hitter === 1)) {
          botHitShuttle = true;
          break;
        }
      }
      expect(botHitShuttle).toBe(true);
    }

    // 3. Slow-Mo prediction accuracy: predictIntercepts with slowMoRemainingTicks = 240 matches slowed stepShuttle within 2 cm
    const rng = createRng(1109);
    const slowTicks = 240;
    for (let i = 0; i < 20; i += 1) {
      const sh0 = {
        x: rng.range(-5.5, -1.0),
        y: rng.range(1.2, 3.0),
        z: rng.range(-1.5, 1.5),
        vx: rng.range(14, 28),
        vy: rng.range(8, 16),
        vz: rng.range(-3, 3),
        state: 'flying' as const,
        type: 'feather' as const,
      };
      const pred = predictIntercepts(sh0, -1, DT, 'lan', undefined, slowTicks);
      expect(pred.landX).not.toBeNull();

      // Simulate ground truth with slowmo for 240 ticks then normal dt
      const st = createShuttleState();
      st.pos = { x: sh0.x, y: sh0.y, z: sh0.z };
      st.vel = { x: sh0.vx, y: sh0.vy, z: sh0.vz };
      st.state = 'flying';
      const scratch = createShuttleScratch();
      let actualLandX = 0;
      let actualLandZ = 0;
      let actualTLand = 0;
      for (let tick = 0; tick < 600 && st.state === 'flying'; tick += 1) {
        const dt = tick < slowTicks ? DT * ITEM_SLOWMO_TIME_SCALE : DT;
        const res = stepShuttle(st, dt, undefined, scratch, tick + 1);
        if (res.landEvent) {
          actualLandX = res.landEvent.x;
          actualLandZ = res.landEvent.z;
          actualTLand = (tick + res.landEvent.subTickFraction) * DT;
        }
      }
      expect(Math.hypot(pred.landX! - actualLandX, pred.landZ! - actualLandZ)).toBeLessThanOrEqual(0.02);
      expect(Math.abs(pred.tLand! - actualTLand)).toBeLessThanOrEqual(DT + 1e-6);
    }
  });
});
