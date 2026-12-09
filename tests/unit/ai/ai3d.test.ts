import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import { predictIntercepts, standXForCandidate } from '@shared/ai/predictor';
import type { BotObservation } from '@shared/ai/types';
import { AI_BASE_X, AI_BASE_Z, DEFAULT_RNG_SEED, DT, SHOT_PARAMS } from '@shared/config';
import { createRng } from '@shared/math/rng';
import {
  createRallyState,
  setRallyPlayerPos,
  spawnRallyShuttle,
  stepRally,
  type RallyState,
} from '@shared/match/rallySim';
import {
  DEFAULT_PHYSICS_CONFIG,
  createShuttleScratch,
  createShuttleState,
  spawnShuttleState,
  stepShuttle,
} from '@shared/physics/shuttle';
import { solveShot } from '@shared/shots/shotSolver';
import {
  IDLE_INPUT_FRAME,
  type InputFrame,
  type PlayerIndex,
  type ShotType,
  type ShuttleSnapshot,
  type SimEvent,
} from '@shared/types';

interface SamplePoint3D {
  t: number;
  x: number;
  y: number;
  z: number;
}

function simulateRealTrajectory3D(
  shuttle: Readonly<ShuttleSnapshot>,
  maxTimeS = 5.0,
): {
  samples: SamplePoint3D[];
  landX: number | null;
  landZ: number | null;
  tLand: number | null;
  hitsNet: boolean;
} {
  const state = createShuttleState();
  spawnShuttleState(
    state,
    { x: shuttle.x, y: shuttle.y, z: shuttle.z },
    { x: shuttle.vx, y: shuttle.vy, z: shuttle.vz },
    DEFAULT_PHYSICS_CONFIG,
  );
  const scratch = createShuttleScratch();
  const samples: SamplePoint3D[] = [{ t: 0, x: state.pos.x, y: state.pos.y, z: state.pos.z }];
  let landX: number | null = null;
  let landZ: number | null = null;
  let tLand: number | null = null;
  let hitsNet = false;

  let stepCount = 0;
  while (stepCount * DT < maxTimeS - 1e-12) {
    stepCount += 1;
    const res = stepShuttle(state, DT, DEFAULT_PHYSICS_CONFIG, scratch, stepCount);
    const t = stepCount * DT;
    samples.push({ t, x: state.pos.x, y: state.pos.y, z: state.pos.z });
    if (res.netHitEvent !== null) {
      hitsNet = true;
    }
    if (res.landEvent !== null) {
      landX = res.landEvent.x;
      landZ = res.landEvent.z;
      tLand = t;
      break;
    }
    if (state.state !== 'flying') {
      break;
    }
  }

  return { samples, landX, landZ, tLand, hitsNet };
}

function interpolateSample3D(
  samples: readonly SamplePoint3D[],
  t: number,
): { x: number; y: number; z: number } {
  if (samples.length === 0) {
    return { x: 0, y: 0, z: 0 };
  }
  const first = samples[0]!;
  if (t <= first.t) {
    return { x: first.x, y: first.y, z: first.z };
  }
  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1]!;
    const curr = samples[i]!;
    if (t <= curr.t) {
      const span = curr.t - prev.t;
      const f = span > 0 ? (t - prev.t) / span : 0;
      return {
        x: prev.x + (curr.x - prev.x) * f,
        y: prev.y + (curr.y - prev.y) * f,
        z: prev.z + (curr.z - prev.z) * f,
      };
    }
  }
  const last = samples[samples.length - 1]!;
  return { x: last.x, y: last.y, z: last.z };
}

function obsFromRally3D(
  rally: Readonly<RallyState>,
  player: PlayerIndex,
  events: readonly SimEvent[],
): BotObservation {
  const opp: PlayerIndex = player === 0 ? 1 : 0;
  const selfP = rally.players[player];
  const oppP = rally.players[opp];
  const sh = rally.shuttle;
  return {
    tick: rally.tick,
    stepDtS: DT,
    phase: 'RALLY',
    server: 0,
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

function countSignFlips(values: readonly number[]): number {
  let lastSign = 0;
  let flips = 0;
  for (const v of values) {
    const sign = v > 1e-6 ? 1 : v < -1e-6 ? -1 : 0;
    if (sign !== 0) {
      if (lastSign !== 0 && sign !== lastSign) {
        flips += 1;
      }
      lastSign = sign;
    }
  }
  return flips;
}

describe('AI 3D Predictor & 2D Steering (GAME_SPEC §15.10)', () => {
  it('P7-U17: 50 cú ngẫu nhiên có seed và đích z != 0: điểm đánh dự đoán khớp thực tế theo (x, z) trong 2 cm', () => {
    const rng = createRng(20260717);
    const shotTypes: readonly ShotType[] = ['CLEAR', 'DROP', 'SMASH', 'DRIVE', 'LIFT'];

    let tested = 0;
    let attempts = 0;
    while (tested < 50 && attempts < 300) {
      const shot = shotTypes[attempts % shotTypes.length]!;
      const hitterFacing: 1 | -1 = attempts % 2 === 0 ? 1 : -1;
      attempts += 1;
      const botFacing: 1 | -1 = hitterFacing === 1 ? -1 : 1;

      const absX =
        shot === 'SMASH'
          ? rng.range(1.2, 3.2)
          : shot === 'DRIVE'
            ? rng.range(1.8, 3.8)
            : shot === 'DROP'
              ? rng.range(1.8, 5.0)
              : shot === 'LIFT'
                ? rng.range(1.0, 4.5)
                : rng.range(2.5, 5.8);
      const contactY =
        shot === 'SMASH'
          ? rng.range(2.3, 2.8)
          : shot === 'CLEAR' || shot === 'DROP'
            ? rng.range(2.0, 2.7)
            : shot === 'DRIVE'
              ? rng.range(1.35, 1.8)
              : rng.range(0.55, 0.95);
      const contactZ = rng.range(-2.0, 2.0);
      const targetSide = (attempts % 3 === 0 ? 1 : -1) * rng.range(0.6, 2.2);
      const params = SHOT_PARAMS[shot];
      const depth =
        shot === 'DROP'
          ? rng.range(1.0, 2.0)
          : rng.range(params.depthRange[0], params.depthRange[1]);

      const contact = { x: -hitterFacing * absX, y: contactY, z: contactZ };
      const sol = solveShot({
        shot,
        contact,
        facing: hitterFacing,
        targetDepth: depth,
        targetSide,
        params,
        assist: true,
      });
      if (!sol.solved) continue;
      tested += 1;

      const shuttle: ShuttleSnapshot = {
        x: contact.x,
        y: contact.y,
        z: contact.z,
        vx: sol.v0.x,
        vy: sol.v0.y,
        vz: sol.v0.z,
        state: 'flying',
      };

      const pred = predictIntercepts(shuttle, botFacing);
      const real = simulateRealTrajectory3D(shuttle);

      expect(pred.crossesToBot).toBe(true);
      expect(pred.hitsNet).toBe(real.hitsNet);
      expect(real.landX).not.toBeNull();
      expect(real.landZ).not.toBeNull();
      expect(pred.landX).not.toBeNull();
      expect(pred.landZ).not.toBeNull();
      if (real.landX !== null && pred.landX !== null) {
        expect(Math.abs(pred.landX - real.landX)).toBeLessThanOrEqual(0.02);
      }
      if (real.landZ !== null && pred.landZ !== null) {
        expect(Math.abs(pred.landZ - real.landZ)).toBeLessThanOrEqual(0.02);
      }

      expect(pred.candidates.length).toBeGreaterThan(0);
      for (const c of pred.candidates) {
        const realAtT = interpolateSample3D(real.samples, c.t);
        expect(Math.abs(c.x - realAtT.x)).toBeLessThanOrEqual(0.02);
        expect(Math.abs(c.y - realAtT.y)).toBeLessThanOrEqual(0.02);
        expect(Math.abs(c.z - realAtT.z)).toBeLessThanOrEqual(0.02);
        expect(c.x * botFacing).toBeLessThanOrEqual(0);
      }
    }

    expect(tested).toBe(50);
  });

  it('P7-U18: AI di chuyển 2D: Clear tới (6.0, z=2.0) bot Khó tới <= 0.3 m và đánh trả; bot đứng chờ đổi dấu <= 2 lần/1 s', () => {
    const contact = { x: -5.0, y: 2.6, z: -0.5 };
    const clearSol = solveShot({
      shot: 'CLEAR',
      contact,
      facing: 1,
      targetDepth: 6.0,
      targetSide: 2.0,
      params: SHOT_PARAMS.CLEAR,
      assist: true,
    });
    expect(clearSol.solved).toBe(true);

    const rally = createRallyState(DEFAULT_RNG_SEED);
    setRallyPlayerPos(rally, 0, -5.0, -0.5);
    setRallyPlayerPos(rally, 1, AI_BASE_X, AI_BASE_Z);
    spawnRallyShuttle(rally, contact, clearSol.v0);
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
        contact,
        v0: clearSol.v0,
        speedKmh: 160,
        targetDepth: 6.0,
        adjusted: false,
        timingOffsetS: 0,
      },
    ];

    let reachedBeforeHit = false;
    let botReturned = false;
    let min2dDist = Infinity;

    for (let t = 0; t < 480; t += 1) {
      const botInput: InputFrame = bot.update(obsFromRally3D(rally, 1, events));
      const plan = bot.getDebugPlan();
      if (plan.state === 'INTERCEPT' && plan.standX !== null && plan.standZ !== null) {
        const d2d = Math.hypot(
          rally.players[1].x - plan.standX,
          rally.players[1].z - plan.standZ,
        );
        if (d2d < min2dDist) min2dDist = d2d;
        if (d2d <= 0.3) reachedBeforeHit = true;
      }

      events = stepRally(rally, [IDLE_INPUT_FRAME, botInput], DT);
      if (events.some((ev) => ev.type === 'hit' && ev.hitter === 1)) {
        botReturned = true;
        break;
      }
      if (events.some((ev) => ev.type === 'land')) break;
    }

    expect(botReturned).toBe(true);
    expect(reachedBeforeHit).toBe(true);
    expect(min2dDist).toBeLessThanOrEqual(0.3);

    // Waiting / stationary bot stability in 2D: moveX and moveZ sign flips <= 2 over 1 s (120 ticks)
    const rallyWait = createRallyState(DEFAULT_RNG_SEED);
    setRallyPlayerPos(rallyWait, 1, 5.2, 1.8);
    spawnRallyShuttle(rallyWait, { x: 4.5, y: 2.2, z: 1.8 }, { x: -18, y: 6, z: -2 });
    rallyWait.lastHitter = 1;

    const waitBot = createBotController(1, 'hard', 54321);
    let waitEvents: readonly SimEvent[] = [
      {
        type: 'hit',
        tick: 0,
        hitter: 1,
        shot: 'CLEAR',
        swing: 'overhead',
        timing: 'GOOD',
        contact: { x: 4.5, y: 2.2, z: 1.8 },
        v0: { x: -18, y: 6, z: -2 },
        speedKmh: 65,
        targetDepth: 6.0,
        adjusted: false,
        timingOffsetS: 0,
      },
    ];

    for (let t = 0; t < 180; t += 1) {
      const input = waitBot.update(obsFromRally3D(rallyWait, 1, waitEvents));
      waitEvents = stepRally(rallyWait, [IDLE_INPUT_FRAME, input], DT);
      // Keep shuttle moving away from bot on P1 side so bot stays waiting at base
      rallyWait.shuttle.pos = { x: -3.0, y: 3.0, z: 0 };
      rallyWait.shuttle.vel = { x: -5, y: 3, z: 0 };
      rallyWait.shuttle.state = 'flying';
    }

    const moveXs: number[] = [];
    const moveZs: number[] = [];
    for (let t = 0; t < 120; t += 1) {
      const input = waitBot.update(obsFromRally3D(rallyWait, 1, []));
      moveXs.push(input.moveX);
      moveZs.push(input.moveZ);
      stepRally(rallyWait, [IDLE_INPUT_FRAME, input], DT);
      rallyWait.shuttle.pos = { x: -3.0, y: 3.0, z: 0 };
      rallyWait.shuttle.vel = { x: -5, y: 3, z: 0 };
      rallyWait.shuttle.state = 'flying';
    }

    const expectedStandX = standXForCandidate(6.0, 'overhead', -1);
    expect(expectedStandX).toBeGreaterThan(5.0);
    expect(countSignFlips(moveXs)).toBeLessThanOrEqual(2);
    expect(countSignFlips(moveZs)).toBeLessThanOrEqual(2);
  });
});
