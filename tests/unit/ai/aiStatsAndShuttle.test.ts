import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import {
  estimateTravelTimeS,
  predictIntercepts,
  resolveAiParamsOut,
  selectCandidate,
  standXForCandidate,
} from '@shared/ai/predictor';
import type { BotObservation, InterceptCandidate } from '@shared/ai/types';
import {
  AI_DIFFICULTY_PARAMS,
  DT,
  SHOT_PARAMS,
  SHUTTLE_VT_FEATHER,
  SHUTTLE_VT_PLASTIC,
  STAT_SWING_WINDUP_PENALTY_S,
  SWING_WINDUP,
} from '@shared/config';
import { DEFAULT_EQUIPMENT } from '@shared/items/equipment';
import { createRng } from '@shared/math/rng';
import {
  DEFAULT_PHYSICS_CONFIG,
  createShuttleScratch,
  createShuttleState,
  shuttleVtForType,
  spawnShuttleState,
  stepShuttle,
  type PhysicsConfig,
} from '@shared/physics/shuttle';
import { resolveCharacterPlayerParams } from '@shared/player/stats';
import { solveShot } from '@shared/shots/shotSolver';
import type {
  PlayerSnapshot,
  ShotType,
  ShuttleSnapshot,
} from '@shared/types';

interface SamplePoint3D {
  t: number;
  x: number;
  y: number;
  z: number;
}

function makeSnapshot(character: 'minh' | 'lan', x: number, z: number): PlayerSnapshot {
  return {
    x,
    y: 0,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: -1,
    grounded: true,
    swingState: 'READY',
    stamina: 1,
    character,
  };
}

function simulatePlasticTrajectory3D(
  shuttle: Readonly<ShuttleSnapshot>,
  vt: number,
  maxTimeS = 5.0,
): {
  samples: SamplePoint3D[];
  landX: number | null;
  landZ: number | null;
  tLand: number | null;
  hitsNet: boolean;
} {
  const cfg: PhysicsConfig = { ...DEFAULT_PHYSICS_CONFIG, vt };
  const state = createShuttleState();
  state.type = shuttle.type ?? 'plastic';
  spawnShuttleState(
    state,
    { x: shuttle.x, y: shuttle.y, z: shuttle.z },
    { x: shuttle.vx, y: shuttle.vy, z: shuttle.vz },
    cfg,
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
    const res = stepShuttle(state, DT, cfg, scratch, stepCount);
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

describe('AI Stats & Plastic Shuttle Prediction (P10-U07)', () => {
  it('P10-U07: AI đọc đúng tốc độ 5.5 m/s của Lan vs 5.0 m/s của Minh và swingWindupS từ selfParams', () => {
    const minhParams = resolveCharacterPlayerParams('minh', DEFAULT_EQUIPMENT);
    const lanParams = resolveCharacterPlayerParams('lan', DEFAULT_EQUIPMENT);
    expect(minhParams.maxSpeed).toBeCloseTo(5.0, 6);
    expect(lanParams.maxSpeed).toBeCloseTo(5.5, 6);

    const outMinh = resolveAiParamsOut(makeSnapshot('minh', 3.5, 0), minhParams, {
      maxSpeed: 0,
      accel: 0,
      decel: 0,
      jumpV0: 0,
      swingWindupS: 0,
      hitboxScale: 0,
    });
    const outLan = resolveAiParamsOut(makeSnapshot('lan', 3.5, 0), lanParams, {
      maxSpeed: 0,
      accel: 0,
      decel: 0,
      jumpV0: 0,
      swingWindupS: 0,
      hitboxScale: 0,
    });

    expect(outMinh.maxSpeed).toBeCloseTo(5.0, 6);
    expect(outLan.maxSpeed).toBeCloseTo(5.5, 6);

    const standOverhead = standXForCandidate(5.0, 'overhead', -1);
    const tMinh = estimateTravelTimeS(1.0, standOverhead, 1.0, 0, 0, outMinh.maxSpeed, outMinh.accel);
    const tLan = estimateTravelTimeS(1.0, standOverhead, 1.0, 0, 0, outLan.maxSpeed, outLan.accel);
    expect(tLan).toBeLessThan(tMinh);

    const hardParams = AI_DIFFICULTY_PARAMS.hard;
    // Candidate timing falls strictly between Lan's feasible time and Minh's required time (no sprint: stamina = 0).
    const borderlineContact = (tLan + tMinh) / 2 + 0.14;
    const candidates: InterceptCandidate[] = [
      { kind: 'overhead', t: borderlineContact + 0.04, x: 5.0, y: 2.1, z: 0, tContact: borderlineContact, jump: false },
      { kind: 'mid', t: borderlineContact + 0.12, x: 5.0, y: 1.4, z: 0, tContact: borderlineContact + 0.10, jump: false },
    ];
    const lanChoice = selectCandidate(candidates, 1.0, -1, 0, hardParams, false, 0, 0, outLan);
    const minhChoice = selectCandidate(candidates, 1.0, -1, 0, hardParams, false, 0, 0, outMinh);
    expect(lanChoice?.kind).toBe('overhead');
    // For Minh, overhead is infeasible before borderlineContact so selectCandidate chooses mid (later contact).
    expect(minhChoice?.kind).toBe('mid');

    // Verify bot controller applies thunder racket swingWindupS (0.06 s = 0.05 + 0.01 s penalty)
    // by advancing two identical hard bots tick-by-tick over the same real stepShuttle flight:
    // thunder bot must press swing 1 tick earlier than default racket bot.
    const thunderParams = resolveCharacterPlayerParams('minh', { ...DEFAULT_EQUIPMENT, racket: 'thunder' });
    expect(thunderParams.swingWindupS).toBeCloseTo(SWING_WINDUP + STAT_SWING_WINDUP_PENALTY_S, 6);

    const botDefault = createBotController(1, 'hard', 1234);
    const botThunder = createBotController(1, 'hard', 1234);
    const liveShuttle = createShuttleState();
    spawnShuttleState(liveShuttle, { x: -2.5, y: 2.1, z: 0 }, { x: 14, y: 6, z: 0 }, DEFAULT_PHYSICS_CONFIG);
    const stepScratch = createShuttleScratch();
    const hitEvent = [
      {
        type: 'hit' as const,
        tick: 100,
        hitter: 0 as const,
        shot: 'CLEAR' as const,
        swing: 'overhead' as const,
        timing: 'PERFECT' as const,
        contact: { x: -2.5, y: 2.1, z: 0 },
        v0: { x: 14, y: 6, z: 0 },
        speedKmh: 55,
        targetDepth: 3.5,
        adjusted: false,
        timingOffsetS: 0,
      },
    ];

    let pressTickDefault: number | null = null;
    let pressTickThunder: number | null = null;
    for (let i = 0; i < 240; i += 1) {
      const tick = 100 + i;
      const snapShuttle: ShuttleSnapshot = {
        x: liveShuttle.pos.x,
        y: liveShuttle.pos.y,
        z: liveShuttle.pos.z,
        vx: liveShuttle.vel.x,
        vy: liveShuttle.vel.y,
        vz: liveShuttle.vel.z,
        state: liveShuttle.state,
        type: 'feather',
      };
      const obsBase: BotObservation = {
        tick,
        stepDtS: DT,
        phase: 'RALLY',
        server: 0,
        self: makeSnapshot('minh', 3.5, 0),
        opponent: makeSnapshot('lan', -2.5, 0),
        shuttle: snapShuttle,
        selfParams: minhParams,
        score: { points: [0, 0], games: [0, 0] },
        events: i === 0 ? hitEvent : [],
      };
      const inDef = botDefault.update(obsBase);
      const inTh = botThunder.update({ ...obsBase, selfParams: thunderParams });
      if (pressTickDefault === null && inDef.swing !== null) {
        pressTickDefault = tick;
      }
      if (pressTickThunder === null && inTh.swing !== null) {
        pressTickThunder = tick;
      }
      if (pressTickDefault !== null && pressTickThunder !== null) {
        break;
      }
      stepShuttle(liveShuttle, DT, DEFAULT_PHYSICS_CONFIG, stepScratch, tick + 1);
      if (liveShuttle.state !== 'flying') {
        break;
      }
    }
    expect(botDefault.getDebugPlan().state).toBe('INTERCEPT');
    expect(botThunder.getDebugPlan().state).toBe('INTERCEPT');
    expect(pressTickDefault).not.toBeNull();
    expect(pressTickThunder).not.toBeNull();
    expect(pressTickDefault! - pressTickThunder!).toBe(1);
  });

  it('P10-U07: 50 cú ngẫu nhiên có seed và đích z != 0 trên Cầu Nhựa Vàng (VT = 6.12 m/s): dự đoán khớp thực tế <= 2 cm', () => {
    expect(shuttleVtForType('plastic')).toBeCloseTo(SHUTTLE_VT_PLASTIC, 6);
    expect(shuttleVtForType('feather')).toBeCloseTo(SHUTTLE_VT_FEATHER, 6);

    const rng = createRng(20261007);
    const shotTypes: readonly ShotType[] = ['CLEAR', 'DROP', 'SMASH', 'DRIVE', 'LIFT'];

    let tested = 0;
    let attempts = 0;
    let maxLandErrM = 0;
    let maxCandErrM = 0;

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
        vt: SHUTTLE_VT_PLASTIC,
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
        type: 'plastic',
      };

      const pred = predictIntercepts(shuttle, botFacing, DT);
      const real = simulatePlasticTrajectory3D(shuttle, SHUTTLE_VT_PLASTIC);

      expect(pred.crossesToBot).toBe(true);
      expect(pred.hitsNet).toBe(real.hitsNet);
      expect(real.landX).not.toBeNull();
      expect(real.landZ).not.toBeNull();
      expect(pred.landX).not.toBeNull();
      expect(pred.landZ).not.toBeNull();

      if (real.landX !== null && pred.landX !== null) {
        const errX = Math.abs(pred.landX - real.landX);
        maxLandErrM = Math.max(maxLandErrM, errX);
        expect(errX).toBeLessThanOrEqual(0.02);
      }
      if (real.landZ !== null && pred.landZ !== null) {
        const errZ = Math.abs(pred.landZ - real.landZ);
        maxLandErrM = Math.max(maxLandErrM, errZ);
        expect(errZ).toBeLessThanOrEqual(0.02);
      }

      for (const c of pred.candidates) {
        const interp = interpolateSample3D(real.samples, c.t);
        const err = Math.hypot(c.x - interp.x, c.y - interp.y, c.z - interp.z);
        maxCandErrM = Math.max(maxCandErrM, err);
        expect(err).toBeLessThanOrEqual(0.02);
      }
    }

    expect(tested).toBe(50);
    expect(maxLandErrM).toBeLessThanOrEqual(0.02);
    expect(maxCandErrM).toBeLessThanOrEqual(0.02);
  });
});
