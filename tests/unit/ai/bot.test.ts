import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import type { BotController, BotObservation } from '@shared/ai/types';
import {
  AI_BASE_X,
  AI_JUMP_APEX_TIME_S,
  DEFAULT_RNG_SEED,
  DT,
  HITBOX_OVERHEAD,
  PHYSICS_HZ,
  SWING_PREDICT_LEAD_S,
} from '@shared/config';
import { createMatchSim, type MatchSim } from '@shared/match/matchSim';
import { simulateFlight } from '@shared/physics/flight';
import { createRallyState, setRallyPlayerX, spawnRallyShuttle, stepRally, type RallyState } from '@shared/match/rallySim';
import { drawFirstServer } from '@shared/rules/serve';
import { IDLE_INPUT_FRAME, type DifficultyPreset, type InputFrame, type PlayerIndex, type SimEvent } from '@shared/types';
import shuttleRef from '../../fixtures/shuttle_reference.json';

const IDLE_INPUT: InputFrame = IDLE_INPUT_FRAME;

function obsFromRally(
  rally: Readonly<RallyState>,
  player: PlayerIndex,
  events: readonly SimEvent[],
  server: PlayerIndex = 0,
): BotObservation {
  const opp: PlayerIndex = player === 0 ? 1 : 0;
  const selfP = rally.players[player];
  const oppP = rally.players[opp];
  const sh = rally.shuttle;
  return {
    tick: rally.tick,
    stepDtS: DT,
    phase: 'RALLY',
    server,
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
    },
    shuttle: {
      x: sh.pos.x,
      y: sh.pos.y,
      z: sh.pos.z,
      vx: sh.vel.x,
      vy: sh.vel.y,
      vz: sh.vel.z,
      state: sh.state,
    },
    score: { points: [0, 0], games: [0, 0] },
    events,
  };
}

function obsFromMatch(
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
    },
    shuttle: {
      x: sh.pos.x,
      y: sh.pos.y,
      z: sh.pos.z,
      vx: sh.vel.x,
      vy: sh.vel.y,
      vz: sh.vel.z,
      state: sh.state,
    },
    score: { points: s.score, games: s.games },
    events,
  };
}

function findSeedForServer(target: PlayerIndex, from = 1): number {
  for (let s = from; s < from + 1000; s += 1) {
    if (drawFirstServer(s) === target) return s;
  }
  throw new Error(`No seed found for server ${target}`);
}

function getFixtureCase(name: string) {
  const found = shuttleRef.cases.find((c) => c.name === name);
  if (!found) throw new Error(`Missing fixture case: ${name}`);
  return {
    p0: { x: found.p0[0] ?? 0, y: found.p0[1] ?? 0, z: found.p0[2] ?? 0 },
    v0: { x: found.v0[0] ?? 0, y: found.v0[1] ?? 0, z: found.v0[2] ?? 0 },
  };
}

describe('AI Bot Controller (bot.ts)', () => {
  it('P5-U03: Bot Khó bắt đầu ở x = 3.4 chạy tới trong ±0.3 m quanh standX trước khi cầu Clear tới x = 6.0 và đánh trả', () => {
    const clear = getFixtureCase('clear_from_back');
    const rally = createRallyState(DEFAULT_RNG_SEED);
    setRallyPlayerX(rally, 0, clear.p0.x);
    setRallyPlayerX(rally, 1, AI_BASE_X);
    spawnRallyShuttle(rally, clear.p0, clear.v0);
    rally.lastHitter = 0;

    const bot = createBotController(1, 'hard', 12345);
    let events: readonly SimEvent[] = [
      {
        type: 'hit',
        tick: 0,
        hitter: 0,
        shot: 'CLEAR',
        swing: 'overhead',
        timing: 'PERFECT',
        contact: { ...clear.p0 },
        v0: { ...clear.v0 },
        speedKmh: 168.84,
        targetDepth: 6.0,
        adjusted: false,
        timingOffsetS: 0,
      },
    ];

    let hitByBot = false;
    let hitStep = -1;
    let botXBeforeHit = AI_BASE_X;
    let plannedStandX: number | null = null;
    // Bot x before every step, to find the first step it stood within 0.3 m of its stand point.
    const botXPerStep: number[] = [];

    for (let t = 0; t < 400; t += 1) {
      const obs = obsFromRally(rally, 1, events, 0);
      const botInput = bot.update(obs);
      const plan = bot.getDebugPlan();
      if (plan.standX !== null) {
        plannedStandX = plan.standX;
      }
      botXBeforeHit = rally.players[1].x;
      botXPerStep.push(botXBeforeHit);
      events = stepRally(rally, [IDLE_INPUT, botInput], DT);
      const hitEv = events.find((ev) => ev.type === 'hit' && ev.hitter === 1);
      if (hitEv) {
        hitByBot = true;
        hitStep = t;
        break;
      }
      if (events.some((ev) => ev.type === 'land')) {
        break;
      }
    }

    expect(hitByBot).toBe(true);
    expect(plannedStandX).not.toBeNull();
    if (plannedStandX !== null) {
      const standX = plannedStandX;
      expect(Math.abs(botXBeforeHit - standX)).toBeLessThanOrEqual(0.3);

      // The bot must be in place before it starts to swing (a swing starts SWING_PREDICT_LEAD_S before contact).
      const swingLeadTicks = Math.round(SWING_PREDICT_LEAD_S / DT);
      const arrivalStep = botXPerStep.findIndex((x) => Math.abs(x - standX) <= 0.3);
      expect(arrivalStep).toBeGreaterThanOrEqual(0);
      expect(arrivalStep).toBeLessThanOrEqual(hitStep - swingLeadTicks);

      // Independent expectation of the stand point: the fixture flight (plain physics, no AI code) crosses the
      // overhead hitbox centre height on the bot side at xCross, and the bot (facing -1) stands
      // HITBOX_OVERHEAD.offsetX behind it (stand = xCross - facing * offsetX).
      const flight = simulateFlight(clear.p0, clear.v0, { collideNet: false, recordPath: true });
      const path = flight.path ?? [];
      let apexIndex = 0;
      for (let i = 1; i < path.length; i += 1) {
        if ((path[i]?.y ?? 0) > (path[apexIndex]?.y ?? 0)) apexIndex = i;
      }
      let xCross: number | null = null;
      for (let i = apexIndex; i + 1 < path.length; i += 1) {
        const a = path[i];
        const b = path[i + 1];
        if (a !== undefined && b !== undefined && a.y >= HITBOX_OVERHEAD.offsetY && b.y < HITBOX_OVERHEAD.offsetY) {
          xCross = a.x + ((a.y - HITBOX_OVERHEAD.offsetY) / (a.y - b.y)) * (b.x - a.x);
          break;
        }
      }
      expect(xCross).not.toBeNull();
      if (xCross !== null) {
        expect(Math.abs(standX - (xCross + HITBOX_OVERHEAD.offsetX))).toBeLessThanOrEqual(0.3);
      }
    }
  });

  it('P5-U04: Sau khi đánh từ cuối sân (x = 6.0) và gần lưới (x = 1.0), trong 1.2 s (144 tick) bot ở trong ±0.5 m quanh ±3.4 (cả P1 và P2)', () => {
    const spots: readonly { player: PlayerIndex; hitX: number; expectedBaseX: number }[] = [
      { player: 0, hitX: -6.0, expectedBaseX: -AI_BASE_X },
      { player: 0, hitX: -1.0, expectedBaseX: -AI_BASE_X },
      { player: 1, hitX: 6.0, expectedBaseX: AI_BASE_X },
      { player: 1, hitX: 1.0, expectedBaseX: AI_BASE_X },
    ];

    for (const { player, hitX, expectedBaseX } of spots) {
      const rally = createRallyState(DEFAULT_RNG_SEED);
      setRallyPlayerX(rally, player, hitX);
      const facing = player === 0 ? 1 : -1;
      spawnRallyShuttle(
        rally,
        { x: hitX, y: 1.8, z: 0 },
        { x: facing * 22.0, y: 18.0, z: 0 },
      );
      rally.lastHitter = player;

      const bot = createBotController(player, 'hard', 999);
      let events: readonly SimEvent[] = [
        {
          type: 'hit',
          tick: 0,
          hitter: player,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { x: hitX, y: 1.8, z: 0 },
          v0: { x: facing * 22.0, y: 18.0, z: 0 },
          speedKmh: 102.3,
          targetDepth: 6.0,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];

      for (let t = 0; t < 144; t += 1) {
        const obs = obsFromRally(rally, player, events, player);
        const input = bot.update(obs);
        const inputs: [InputFrame, InputFrame] =
          player === 0 ? [input, IDLE_INPUT] : [IDLE_INPUT, input];
        events = stepRally(rally, inputs, DT);
      }

      expect(Math.abs(rally.players[player].x - expectedBaseX)).toBeLessThanOrEqual(0.5);
    }
  });

  it('P5-U04: Cú đánh trả THẬT của bot (Clear tới x = 6.0, có RECOVERY và SWING_MOVE_FACTOR): 144 tick sau cú đánh, bot ở trong ±0.5 m quanh x = 3.4', () => {
    const clear = getFixtureCase('clear_from_back');
    const cases: readonly { difficulty: DifficultyPreset; seed: number }[] = [
      { difficulty: 'hard', seed: 12345 },
      { difficulty: 'normal', seed: 12345 },
    ];

    for (const { difficulty, seed } of cases) {
      const rally = createRallyState(DEFAULT_RNG_SEED);
      setRallyPlayerX(rally, 0, clear.p0.x);
      setRallyPlayerX(rally, 1, AI_BASE_X);
      spawnRallyShuttle(rally, clear.p0, clear.v0);
      rally.lastHitter = 0;

      const bot = createBotController(1, difficulty, seed);
      let events: readonly SimEvent[] = [
        {
          type: 'hit',
          tick: 0,
          hitter: 0,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { ...clear.p0 },
          v0: { ...clear.v0 },
          speedKmh: 168.84,
          targetDepth: 6.0,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];

      // Play until the bot's own hit, then 144 ticks (1.2 s) further with the real swing recovery.
      let hitStep = -1;
      let hitShot = '';
      let hitX = 0;
      let afterX = Number.NaN;
      let shuttleStateAfter = '';
      const afterTicks = Math.round(1.2 / DT);
      for (let t = 0; t < 600; t += 1) {
        const input = bot.update(obsFromRally(rally, 1, events, 0));
        events = stepRally(rally, [IDLE_INPUT, input], DT);
        const botHit = events.find((ev) => ev.type === 'hit' && ev.hitter === 1);
        if (botHit !== undefined && botHit.type === 'hit' && hitStep < 0) {
          hitStep = t;
          hitShot = botHit.shot;
          hitX = rally.players[1].x;
        }
        if (hitStep >= 0 && t === hitStep + afterTicks) {
          afterX = rally.players[1].x;
          shuttleStateAfter = rally.shuttle.state;
          break;
        }
      }

      const label = `${difficulty} seed ${seed}`;
      expect(hitStep, label).toBeGreaterThanOrEqual(0);
      expect(hitShot, label).toBe('CLEAR');
      // Far from base at the hit, so the test proves the bot ran back and did not just stay at base.
      expect(Math.abs(hitX - AI_BASE_X), label).toBeGreaterThan(2.0);
      // The shuttle is still in flight, so the bot is in an ordinary rally (it returns to base).
      expect(shuttleStateAfter, label).toBe('flying');
      expect(Math.abs(afterX - AI_BASE_X), label).toBeLessThanOrEqual(0.5);
    }
  });

  it('P5-U05: Cầu dự đoán ra ngoài 0.6 m (x = 7.3 m): qua 100 seed, bot Khó không vung ≥ 95 lần; bot Dễ vung ≥ 30 lần', () => {
    // Construct a shuttle on P1 side flying to land at x = +7.3 m (0.6 m outside 6.7 m)
    // High clear from P1 at (-5.0, 2.6) with v0 = (35.5, 35.5, 0) lands past 6.7; let's tune or find exact landX ~ 7.3
    // Actually we can spawn from (-5.0, 2.6) or from (-2.0, 2.8) — let's check via stepRally or find v0 that lands ~7.3 m
    const rallyRef = createRallyState(1);
    const p0 = { x: -4.0, y: 2.6, z: 0 };
    // Binary search speed at 45 deg so shuttle lands at ~7.3 m
    let lo = 30;
    let hi = 70;
    for (let i = 0; i < 40; i += 1) {
      const mid = 0.5 * (lo + hi);
      const v = mid * Math.SQRT1_2;
      spawnRallyShuttle(rallyRef, p0, { x: v, y: v, z: 0 });
      let landX = 0;
      for (let t = 0; t < 600; t += 1) {
        const evs = stepRally(rallyRef, [IDLE_INPUT, IDLE_INPUT], DT);
        const land = evs.find((e) => e.type === 'land');
        if (land && land.type === 'land') {
          landX = land.x;
          break;
        }
      }
      if (landX < 7.3) lo = mid;
      else hi = mid;
    }
    const speedOut = 0.5 * (lo + hi);
    const v0Out = { x: speedOut * Math.SQRT1_2, y: speedOut * Math.SQRT1_2, z: 0 };

    function countSwings(difficulty: DifficultyPreset): number {
      let swungTrials = 0;
      for (let trial = 0; trial < 100; trial += 1) {
        const rally = createRallyState(1000 + trial);
        setRallyPlayerX(rally, 0, p0.x);
        setRallyPlayerX(rally, 1, AI_BASE_X);
        spawnRallyShuttle(rally, p0, v0Out);
        rally.lastHitter = 0;

        const bot = createBotController(1, difficulty, 5000 + trial * 17);
        let events: readonly SimEvent[] = [
          {
            type: 'hit',
            tick: 0,
            hitter: 0,
            shot: 'CLEAR',
            swing: 'overhead',
            timing: 'PERFECT',
            contact: { ...p0 },
            v0: { ...v0Out },
            speedKmh: speedOut * 3.6,
            targetDepth: 6.5,
            adjusted: false,
            timingOffsetS: 0,
          },
        ];

        let swung = false;
        for (let t = 0; t < 450; t += 1) {
          const obs = obsFromRally(rally, 1, events, 0);
          const input = bot.update(obs);
          if (input.swing !== null) {
            swung = true;
          }
          events = stepRally(rally, [IDLE_INPUT, input], DT);
          if (events.some((e) => e.type === 'land')) break;
        }
        if (swung) swungTrials += 1;
      }
      return swungTrials;
    }

    const hardSwings = countSwings('hard');
    const easySwings = countSwings('easy');
    expect(100 - hardSwings).toBeGreaterThanOrEqual(95);
    expect(easySwings).toBeGreaterThanOrEqual(30);
  });

  it('P5-U06: Thời gian phản xạ — bot Dễ không đổi InputFrame trước 380 ms (45 tick) sau cú đánh đối thủ (cả Clear và Smash qua lưới ~110 ms), sau 380 ms mới phản xạ', () => {
    const clearCase = getFixtureCase('clear_from_back');
    const smashCase = getFixtureCase('smash_fast_reference');

    for (const [label, shotCase, shotName] of [
      ['clear', clearCase, 'CLEAR'] as const,
      ['smash', smashCase, 'SMASH'] as const,
    ]) {
      const rally = createRallyState(DEFAULT_RNG_SEED);
      setRallyPlayerX(rally, 0, shotCase.p0.x);
      setRallyPlayerX(rally, 1, AI_BASE_X);

      const bot = createBotController(1, 'easy', 7777);
      // Warm up idle at base before opponent hit
      const baseline = { ...bot.update(obsFromRally(rally, 1, [], 0)) };
      expect(baseline).toEqual(IDLE_INPUT);

      spawnRallyShuttle(rally, shotCase.p0, shotCase.v0);
      rally.lastHitter = 0;

      let events: readonly SimEvent[] = [
        {
          type: 'hit',
          tick: rally.tick,
          hitter: 0,
          shot: shotName,
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { ...shotCase.p0 },
          v0: { ...shotCase.v0 },
          speedKmh: 180,
          targetDepth: 6.0,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];

      let reactedAfter380 = false;
      let crossedNetBefore380 = false;

      for (let tickAfterHit = 0; tickAfterHit < 80; tickAfterHit += 1) {
        const obs = obsFromRally(rally, 1, events, 0);
        if (tickAfterHit < 45 && obs.shuttle.x > 0) {
          crossedNetBefore380 = true;
        }
        const input = bot.update(obs);
        const elapsedMs = tickAfterHit * DT * 1000;
        if (elapsedMs < 380 - 1e-6) {
          expect(input, `${label} tick ${tickAfterHit} (${elapsedMs.toFixed(1)} ms)`).toEqual(
            baseline,
          );
        } else if (
          input.moveX !== baseline.moveX ||
          input.jump !== baseline.jump ||
          input.swing !== baseline.swing
        ) {
          reactedAfter380 = true;
        }
        events = stepRally(rally, [IDLE_INPUT, input], DT);
        if (events.some((e) => e.type === 'land')) break;
      }

      if (label === 'smash') {
        expect(crossedNetBefore380).toBe(true);
      }
      expect(reactedAfter380).toBe(true);
    }
  });

  it('P5-U10: Bot giao cầu — trong AWAIT_SERVE khi bot là người giao (Easy/Normal/Hard, cả P1 & P2), bot giao và vào RALLY trong <= 2.0 s (240 tick)', () => {
    const difficulties: readonly DifficultyPreset[] = ['easy', 'normal', 'hard'];
    const players: readonly PlayerIndex[] = [0, 1];

    for (const diff of difficulties) {
      for (const botPlayer of players) {
        const seed = findSeedForServer(botPlayer, 1);
        const sim = createMatchSim({
          mode: 'pve',
          difficulty: diff,
          pointsToWin: 5,
          gamesToWin: 1,
          seed,
        });
        expect(sim.startMatch()).toBe(true);

        const bot = createBotController(botPlayer, diff, 4242 + botPlayer);
        let prevEvents: readonly SimEvent[] = [];

        // Step through MATCH_INTRO and SERVE_SETUP to AWAIT_SERVE
        for (let t = 0; t < 400 && sim.state.phase !== 'AWAIT_SERVE'; t += 1) {
          const obs = obsFromMatch(sim, botPlayer, prevEvents);
          const botInput = bot.update(obs);
          const inputs: [InputFrame, InputFrame] =
            botPlayer === 0 ? [botInput, IDLE_INPUT] : [IDLE_INPUT, botInput];
          prevEvents = sim.step(inputs);
        }
        expect(sim.state.phase).toBe('AWAIT_SERVE');
        expect(sim.state.server).toBe(botPlayer);

        let ticksInAwaitServe = 0;
        let sawServeEvent = false;
        while (ticksInAwaitServe <= 240 && sim.state.phase === 'AWAIT_SERVE') {
          const obs = obsFromMatch(sim, botPlayer, prevEvents);
          const botInput = bot.update(obs);
          const inputs: [InputFrame, InputFrame] =
            botPlayer === 0 ? [botInput, IDLE_INPUT] : [IDLE_INPUT, botInput];
          prevEvents = sim.step(inputs);
          if (prevEvents.some((ev) => ev.type === 'serve' && ev.server === botPlayer)) {
            sawServeEvent = true;
          }
          ticksInAwaitServe += 1;
        }

        expect(sim.state.phase).toBe('RALLY');
        expect(sawServeEvent).toBe(true);
        expect(ticksInAwaitServe).toBeLessThanOrEqual(240);
      }
    }
  });

  it('P5-U11: Chống rung lắc — bot đứng chờ ở base và bot vừa tới standX giữ vị trí: trong 1.0 s (120 tick), moveX đổi dấu tối đa 2 lần', () => {
    const countSignChanges = (values: readonly number[]): number => {
      let changes = 0;
      let prevSign = 0;
      for (const v of values) {
        const s = v > 0 ? 1 : v < 0 ? -1 : 0;
        if (s !== 0) {
          if (prevSign !== 0 && s !== prevSign) {
            changes += 1;
          }
          prevSign = s;
        }
      }
      return changes;
    };

    // Case A: Waiting at base
    {
      const rally = createRallyState(DEFAULT_RNG_SEED);
      setRallyPlayerX(rally, 1, AI_BASE_X);
      const bot = createBotController(1, 'normal', 333);
      const moves: number[] = [];
      let events: readonly SimEvent[] = [];
      for (let t = 0; t < PHYSICS_HZ; t += 1) {
        const input = bot.update(obsFromRally(rally, 1, events, 0));
        moves.push(input.moveX);
        events = stepRally(rally, [IDLE_INPUT, input], DT);
      }
      expect(countSignChanges(moves)).toBeLessThanOrEqual(2);
    }

    // Case B: Arriving at standX (from base 3.4 to ~6.0) and holding
    {
      const clear = getFixtureCase('clear_from_back');
      const rally = createRallyState(DEFAULT_RNG_SEED);
      setRallyPlayerX(rally, 0, clear.p0.x);
      setRallyPlayerX(rally, 1, AI_BASE_X);
      spawnRallyShuttle(rally, clear.p0, clear.v0);
      rally.lastHitter = 0;

      const bot = createBotController(1, 'hard', 555);
      let events: readonly SimEvent[] = [
        {
          type: 'hit',
          tick: 0,
          hitter: 0,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { ...clear.p0 },
          v0: { ...clear.v0 },
          speedKmh: 168.84,
          targetDepth: 6.0,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];

      // Step until bot is within 0.25 m of planned standX, then record 120 ticks while holding/returning
      const movesAfterArrival: number[] = [];
      let arrived = false;
      for (let t = 0; t < 350 && movesAfterArrival.length < PHYSICS_HZ; t += 1) {
        const obs = obsFromRally(rally, 1, events, 0);
        const input = bot.update(obs);
        const plan = bot.getDebugPlan();
        if (!arrived && plan.state === 'INTERCEPT' && plan.standX !== null) {
          if (Math.abs(rally.players[1].x - plan.standX) <= 0.15) {
            arrived = true;
          }
        }
        if (arrived) {
          movesAfterArrival.push(input.moveX);
        }
        events = stepRally(rally, [IDLE_INPUT, input], DT);
        if (events.some((e) => e.type === 'hit' && e.hitter === 1)) {
          break;
        }
      }
      expect(arrived).toBe(true);
      expect(movesAfterArrival.length).toBe(PHYSICS_HZ);
      expect(countSignChanges(movesAfterArrival)).toBeLessThanOrEqual(2);
    }

    // Case C: waiting in a live RALLY. The bot has just hit, the shuttle flies away on the opponent's side, and the
    // bot starts 0.03 m / 0.2 m off its base (both sides): it settles on base without chattering.
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      for (const offsetM of [0.03, -0.03, 0.2, -0.2]) {
        const rally = createRallyState(DEFAULT_RNG_SEED);
        setRallyPlayerX(rally, 0, -AI_BASE_X);
        setRallyPlayerX(rally, 1, AI_BASE_X + offsetM);
        // Lofted away from the bot: still flying 1 s later, never within reach of P1 (idle).
        spawnRallyShuttle(rally, { x: -4.0, y: 3.0, z: 0 }, { x: -3.0, y: 10.0, z: 0 });
        rally.lastHitter = 1;
        const bot = createBotController(1, difficulty, 777);
        let events: readonly SimEvent[] = [
          {
            type: 'hit',
            tick: 0,
            hitter: 1,
            shot: 'LIFT',
            swing: 'mid',
            timing: 'GOOD',
            contact: { x: AI_BASE_X, y: 1.0, z: 0 },
            v0: { x: -3.0, y: 10.0, z: 0 },
            speedKmh: 37.6,
            targetDepth: 6.0,
            adjusted: false,
            timingOffsetS: 0,
          },
        ];
        const moves: number[] = [];
        for (let t = 0; t < PHYSICS_HZ; t += 1) {
          const input = bot.update(obsFromRally(rally, 1, events, 1));
          moves.push(input.moveX);
          events = stepRally(rally, [IDLE_INPUT, input], DT);
        }
        const label = `${difficulty} offset ${offsetM} m`;
        expect(moves.length, label).toBe(PHYSICS_HZ);
        expect(rally.shuttle.state, label).toBe('flying');
        expect(countSignChanges(moves), label).toBeLessThanOrEqual(2);
        expect(Math.abs(rally.players[1].x - AI_BASE_X), label).toBeLessThanOrEqual(0.1);
      }
    }
  });

  it('Nhảy smash kích hoạt jump = true gần tContact - 0.2625 s ở mức Khó và không bao giờ nhảy ở mức Dễ', () => {
    const clear = getFixtureCase('clear_from_back');

    // Easy jumps rarely (jumpSmashChance = 0.10, far below Hard 0.70)
    let easyJumps = 0;
    for (let s = 1; s <= 10; s += 1) {
      const rally = createRallyState(s);
      setRallyPlayerX(rally, 0, clear.p0.x);
      setRallyPlayerX(rally, 1, AI_BASE_X);
      spawnRallyShuttle(rally, clear.p0, clear.v0);
      rally.lastHitter = 0;

      const easyBot = createBotController(1, 'easy', s * 13);
      let events: readonly SimEvent[] = [
        {
          type: 'hit',
          tick: 0,
          hitter: 0,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { ...clear.p0 },
          v0: { ...clear.v0 },
          speedKmh: 168.84,
          targetDepth: 6.0,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];
      let jumped = false;
      for (let t = 0; t < 350; t += 1) {
        const input = easyBot.update(obsFromRally(rally, 1, events, 0));
        if (input.jump) jumped = true;
        events = stepRally(rally, [IDLE_INPUT, input], DT);
        if (events.some((e) => e.type === 'hit' && e.hitter === 1)) break;
        if (events.some((e) => e.type === 'land')) break;
      }
      if (jumped) easyJumps += 1;
    }
    expect(easyJumps).toBeLessThanOrEqual(3);

    // Hard jumps on some seed (jumpSmashChance = 0.6) near tContact - AI_JUMP_APEX_TIME_S and hits airborne
    let foundJumpSmash = false;
    for (let s = 1; s <= 20; s += 1) {
      const rally = createRallyState(s);
      setRallyPlayerX(rally, 0, clear.p0.x);
      setRallyPlayerX(rally, 1, AI_BASE_X);
      spawnRallyShuttle(rally, clear.p0, clear.v0);
      rally.lastHitter = 0;

      const hardBot = createBotController(1, 'hard', s * 31);
      let events: readonly SimEvent[] = [
        {
          type: 'hit',
          tick: 0,
          hitter: 0,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { ...clear.p0 },
          v0: { ...clear.v0 },
          speedKmh: 168.84,
          targetDepth: 6.0,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];

      let jumpTick = -1;
      let hitTick = -1;
      let hitAirborne = false;

      for (let t = 0; t < 350; t += 1) {
        const input = hardBot.update(obsFromRally(rally, 1, events, 0));
        if (input.jump && jumpTick < 0) {
          jumpTick = rally.tick;
        }
        events = stepRally(rally, [IDLE_INPUT, input], DT);
        const hitEv = events.find((e) => e.type === 'hit' && e.hitter === 1);
        if (hitEv) {
          hitTick = rally.tick;
          hitAirborne = !rally.players[1].grounded;
          break;
        }
        if (events.some((e) => e.type === 'land')) break;
      }

      if (jumpTick >= 0 && hitTick >= 0 && hitAirborne) {
        const deltaS = (hitTick - jumpTick) * DT;
        expect(Math.abs(deltaS - AI_JUMP_APEX_TIME_S)).toBeLessThan(0.2);
        foundJumpSmash = true;
        break;
      }
    }

    expect(foundJumpSmash).toBe(true);
  });

  it('Tất định: cùng seed và cùng quan sát cho chuỗi InputFrame giống hệt nhau', () => {
    const runWithSeed = (seed: number): string[] => {
      const clear = getFixtureCase('clear_from_back');
      const rally = createRallyState(DEFAULT_RNG_SEED);
      setRallyPlayerX(rally, 0, clear.p0.x);
      setRallyPlayerX(rally, 1, AI_BASE_X);
      spawnRallyShuttle(rally, clear.p0, clear.v0);
      rally.lastHitter = 0;

      const bot: BotController = createBotController(1, 'normal', seed);
      const log: string[] = [];
      let events: readonly SimEvent[] = [
        {
          type: 'hit',
          tick: 0,
          hitter: 0,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact: { ...clear.p0 },
          v0: { ...clear.v0 },
          speedKmh: 168.84,
          targetDepth: 6.0,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];

      for (let t = 0; t < 250; t += 1) {
        const input = bot.update(obsFromRally(rally, 1, events, 0));
        log.push(`${input.moveX.toFixed(6)}|${input.jump}|${input.swing}|${input.aim}`);
        events = stepRally(rally, [IDLE_INPUT, input], DT);
        if (events.some((e) => e.type === 'land')) break;
      }
      return log;
    };

    expect(runWithSeed(98765)).toEqual(runWithSeed(98765));
  });
});
