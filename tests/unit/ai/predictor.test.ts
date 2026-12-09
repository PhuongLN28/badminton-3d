import { describe, expect, it } from 'vitest';
import {
  AI_BASE_X,
  AI_DIFFICULTY_PARAMS,
  AI_EMERGENCY_MIN_Y,
  AI_JUMP_OVERHEAD_Y,
  AI_KIND_HEIGHT_MARGIN_M,
  AI_MOVE_DEADZONE_M,
  DT,
  HITBOX_MID,
  HITBOX_OVERHEAD,
  HITBOX_UNDERHAND,
  PLAYER_ACCEL,
  PLAYER_BACK_LIMIT,
  PLAYER_MAX_SPEED,
  PLAYER_NET_MARGIN,
  SHOT_PARAMS,
  SWING_MID_MIN_HEIGHT,
  SWING_OVERHEAD_MIN_HEIGHT,
  SWING_PREDICT_LEAD_S,
  SWING_WINDUP,
} from '@shared/config';
import { createRng } from '@shared/math/rng';
import {
  DEFAULT_PHYSICS_CONFIG,
  createShuttleScratch,
  createShuttleState,
  spawnShuttleState,
  stepShuttle,
} from '@shared/physics/shuttle';
import { solveShot } from '@shared/shots/shotSolver';
import {
  clampBotStandX,
  estimateTravelTimeS,
  hitboxSpecForKind,
  predictIntercepts,
  selectCandidate,
  standXForCandidate,
} from '@shared/ai/predictor';
import type { ShotType, ShuttleSnapshot } from '@shared/types';
import shuttleRef from '../../fixtures/shuttle_reference.json';

interface SamplePoint {
  t: number;
  x: number;
  y: number;
}

function simulateRealTrajectory(
  shuttle: Readonly<ShuttleSnapshot>,
  maxTimeS = 5.0,
): {
  samples: SamplePoint[];
  landX: number | null;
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
  const samples: SamplePoint[] = [{ t: 0, x: state.pos.x, y: state.pos.y }];
  let landX: number | null = null;
  let tLand: number | null = null;
  let hitsNet = false;

  let stepCount = 0;
  while (stepCount * DT < maxTimeS - 1e-12) {
    stepCount += 1;
    const res = stepShuttle(state, DT, DEFAULT_PHYSICS_CONFIG, scratch, stepCount);
    const t = stepCount * DT;
    samples.push({ t, x: state.pos.x, y: state.pos.y });
    if (res.netHitEvent !== null) {
      hitsNet = true;
    }
    if (res.landEvent !== null) {
      landX = res.landEvent.x;
      tLand = t;
      break;
    }
    if (state.state !== 'flying') {
      break;
    }
  }

  return { samples, landX, tLand, hitsNet };
}

function interpolateSample(samples: readonly SamplePoint[], t: number): { x: number; y: number } {
  if (samples.length === 0) {
    return { x: 0, y: 0 };
  }
  const first = samples[0]!;
  if (t <= first.t) {
    return { x: first.x, y: first.y };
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
      };
    }
  }
  const last = samples[samples.length - 1]!;
  return { x: last.x, y: last.y };
}

describe('AI Trajectory Predictor (predictor.ts)', () => {
  it('P5-U01: 50 cú ngẫu nhiên có seed khớp quỹ đạo thực tế stepShuttle trong 2 cm', () => {
    const rng = createRng(20260501);
    const shotTypes: readonly ShotType[] = ['CLEAR', 'DROP', 'DRIVE', 'SMASH', 'LIFT', 'NET_SHOT'];

    let tested = 0;
    let attempts = 0;
    while (tested < 50 && attempts < 200) {
      const shot = shotTypes[attempts % shotTypes.length]!;
      const hitterFacing: 1 | -1 = attempts % 2 === 0 ? 1 : -1;
      attempts += 1;
      const botFacing: 1 | -1 = hitterFacing === 1 ? -1 : 1;

      const absX =
        shot === 'NET_SHOT'
          ? rng.range(0.6, 2.2)
          : shot === 'SMASH'
            ? rng.range(0.8, 3.2)
            : shot === 'DRIVE'
              ? rng.range(1.5, 3.5)
              : shot === 'DROP'
                ? rng.range(1.5, 5.0)
                : shot === 'LIFT'
                  ? rng.range(0.8, 4.5)
                  : rng.range(2.5, 5.8);
      const contactY =
        shot === 'SMASH'
          ? rng.range(2.3, 2.8)
          : shot === 'CLEAR' || shot === 'DROP'
            ? rng.range(2.0, 2.7)
            : shot === 'DRIVE'
              ? rng.range(1.35, 1.8)
              : rng.range(0.5, 0.95);
      const params = SHOT_PARAMS[shot];
      const depth =
        shot === 'NET_SHOT'
          ? rng.range(0.4, 1.4)
          : shot === 'DROP'
            ? rng.range(0.8, 2.2)
            : rng.range(params.depthRange[0], params.depthRange[1]);

      const contact = { x: -hitterFacing * absX, y: contactY, z: 0 };
      const sol = solveShot({
        shot,
        contact,
        facing: hitterFacing,
        targetDepth: depth,
        params,
        assist: true,
      });
      if (!sol.solved) {
        continue;
      }
      tested += 1;

      const shuttle: ShuttleSnapshot = {
        x: contact.x,
        y: contact.y,
        z: 0,
        vx: sol.v0.x,
        vy: sol.v0.y,
        vz: sol.v0.z,
        state: 'flying',
      };

      const pred = predictIntercepts(shuttle, botFacing);
      const real = simulateRealTrajectory(shuttle);

      expect(pred.crossesToBot).toBe(true);
      expect(pred.hitsNet).toBe(real.hitsNet);
      expect(real.landX).not.toBeNull();
      expect(pred.landX).not.toBeNull();
      if (real.landX !== null && pred.landX !== null) {
        expect(Math.abs(pred.landX - real.landX)).toBeLessThanOrEqual(0.02);
      }

      expect(pred.candidates.length).toBeGreaterThan(0);
      for (const c of pred.candidates) {
        const realAtT = interpolateSample(real.samples, c.t);
        expect(Math.abs(c.x - realAtT.x)).toBeLessThanOrEqual(0.02);
        expect(Math.abs(c.y - realAtT.y)).toBeLessThanOrEqual(0.02);
        expect(c.x * botFacing).toBeLessThanOrEqual(0);
      }
    }
    expect(tested).toBe(50);
  });

  it('P5-U02: High Clear tới x = 6.0 — kịp thì chọn overhead, trễ chọn mid/underhand, Easy chọn muộn nhất', () => {
    const clearCase = shuttleRef.cases.find((c) => c.name === 'clear_from_back');
    expect(clearCase).toBeDefined();
    if (!clearCase) return;

    const shuttle: ShuttleSnapshot = {
      x: clearCase.p0[0] ?? 0,
      y: clearCase.p0[1] ?? 0,
      z: clearCase.p0[2] ?? 0,
      vx: clearCase.v0[0] ?? 0,
      vy: clearCase.v0[1] ?? 0,
      vz: clearCase.v0[2] ?? 0,
      state: 'flying',
    };

    const botFacing: 1 | -1 = -1;
    const pred = predictIntercepts(shuttle, botFacing);

    expect(pred.crossesToBot).toBe(true);
    expect(pred.hitsNet).toBe(false);
    expect(pred.landX).not.toBeNull();
    if (pred.landX !== null) {
      expect(Math.abs(pred.landX - 6.0)).toBeLessThan(0.1);
    }

    const overhead = pred.candidates.find((c) => c.kind === 'overhead' && !c.jump);
    const mid = pred.candidates.find((c) => c.kind === 'mid');
    const underhand = pred.candidates.find((c) => c.kind === 'underhand');
    expect(overhead).toBeDefined();
    expect(mid).toBeDefined();
    expect(underhand).toBeDefined();
    if (!overhead || !mid || !underhand) return;

    // Bot at base x = 3.4 with Normal reaction has plenty of time -> picks standing overhead
    const normalParams = AI_DIFFICULTY_PARAMS.normal;
    const pickNormal = selectCandidate(
      pred.candidates,
      AI_BASE_X,
      botFacing,
      normalParams.reactionMs / 1000,
      normalParams,
      false,
    );
    expect(pickNormal).not.toBeNull();
    expect(pickNormal?.kind).toBe('overhead');
    expect(pickNormal?.jump).toBe(false);

    // Bot too late to reach overhead in time, but can still reach mid in time
    const standOverhead = standXForCandidate(overhead.x, 'overhead', botFacing);
    const travelToOverhead = estimateTravelTimeS(
      AI_BASE_X,
      standOverhead,
      normalParams.speedFactor,
    );
    const overheadDeadline = overhead.tContact - SWING_PREDICT_LEAD_S;
    const lateReactionS = overheadDeadline - travelToOverhead + 0.05;
    const pickLate = selectCandidate(
      pred.candidates,
      AI_BASE_X,
      botFacing,
      lateReactionS,
      normalParams,
      false,
    );
    expect(pickLate).not.toBeNull();
    expect(pickLate?.kind === 'mid' || pickLate?.kind === 'underhand').toBe(true);

    // Easy difficulty (preferLatestCandidate = true) picks latest feasible standing candidate
    const easyParams = AI_DIFFICULTY_PARAMS.easy;
    const pickEasy = selectCandidate(
      pred.candidates,
      AI_BASE_X,
      botFacing,
      easyParams.reactionMs / 1000,
      easyParams,
      false,
    );
    expect(pickEasy).not.toBeNull();
    expect(pickEasy?.kind).toBe('underhand');
  });

  it('Phát hiện chạm lưới (hitsNet) và cầu không qua sân (crossesToBot = false)', () => {
    // Low fast shot straight into net from P1 toward P2
    const netShot: ShuttleSnapshot = {
      x: -3.0,
      y: 0.8,
      z: 0,
      vx: 18.0,
      vy: 0.5,
      vz: 0,
      state: 'flying',
    };
    const netPred = predictIntercepts(netShot, -1);
    expect(netPred.hitsNet).toBe(true);
    expect(netPred.crossesToBot).toBe(false);
    expect(netPred.candidates).toHaveLength(0);
    expect(netPred.landX).not.toBeNull();
    if (netPred.landX !== null) {
      expect(netPred.landX).toBeLessThan(0);
    }

    // Weak shot landing short on opponent side without touching net
    const shortShot: ShuttleSnapshot = {
      x: -4.5,
      y: 0.9,
      z: 0,
      vx: 3.0,
      vy: 2.0,
      vz: 0,
      state: 'flying',
    };
    const shortPred = predictIntercepts(shortShot, -1);
    expect(shortPred.crossesToBot).toBe(false);
    expect(shortPred.hitsNet).toBe(true);
    expect(shortPred.candidates).toHaveLength(0);
  });

  it('Tạo ứng viên khẩn cấp underhand khi cầu đã dưới 0.6 m bên sân bot và đang rơi', () => {
    const lowFalling: ShuttleSnapshot = {
      x: 3.2,
      y: 0.4,
      z: 0,
      vx: 0.5,
      vy: -3.5,
      vz: 0,
      state: 'flying',
    };
    const pred = predictIntercepts(lowFalling, -1);
    expect(pred.crossesToBot).toBe(true);
    expect(pred.candidates).toHaveLength(1);
    const emergency = pred.candidates[0]!;
    expect(emergency.kind).toBe('underhand');
    expect(emergency.t).toBe(0);
    expect(emergency.x).toBe(3.2);
    expect(emergency.y).toBe(0.4);
    expect(emergency.jump).toBe(false);

    // Too close to floor (<= AI_EMERGENCY_MIN_Y) -> no emergency candidate
    const floorSkim: ShuttleSnapshot = {
      ...lowFalling,
      y: AI_EMERGENCY_MIN_Y,
    };
    const floorPred = predictIntercepts(floorSkim, -1);
    expect(floorPred.candidates).toHaveLength(0);

    // Non-flying shuttle returns empty prediction
    const idlePred = predictIntercepts({ ...lowFalling, state: 'idle' }, -1);
    expect(idlePred).toEqual({
      candidates: [],
      landX: null,
      landZ: null,
      tLand: null,
      hitsNet: false,
      crossesToBot: false,
    });
  });

  it('clampBotStandX, standXForCandidate, hitboxSpecForKind và estimateTravelTimeS hoạt động đúng', () => {
    expect(hitboxSpecForKind('overhead')).toEqual(HITBOX_OVERHEAD);
    expect(hitboxSpecForKind('mid')).toEqual(HITBOX_MID);
    expect(hitboxSpecForKind('underhand')).toEqual(HITBOX_UNDERHAND);

    expect(clampBotStandX(-10.0, 1)).toBe(-PLAYER_BACK_LIMIT);
    expect(clampBotStandX(-0.1, 1)).toBe(-PLAYER_NET_MARGIN);
    expect(clampBotStandX(-3.4, 1)).toBe(-3.4);

    expect(clampBotStandX(10.0, -1)).toBe(PLAYER_BACK_LIMIT);
    expect(clampBotStandX(0.1, -1)).toBe(PLAYER_NET_MARGIN);
    expect(clampBotStandX(3.4, -1)).toBe(3.4);

    expect(standXForCandidate(4.0, 'overhead', -1)).toBeCloseTo(4.0 + HITBOX_OVERHEAD.offsetX, 9);
    expect(standXForCandidate(0.2, 'underhand', -1)).toBeCloseTo(0.2 + HITBOX_UNDERHAND.offsetX, 9);
    expect(standXForCandidate(-0.1, 'overhead', 1)).toBe(-PLAYER_NET_MARGIN);

    expect(estimateTravelTimeS(3.4, 3.4 + AI_MOVE_DEADZONE_M * 0.9, 1.0)).toBe(0);
    const speedFactor = 0.8;
    const maxV = PLAYER_MAX_SPEED * speedFactor;
    expect(estimateTravelTimeS(3.4, 5.4, speedFactor)).toBeCloseTo(
      2.0 / maxV + maxV / PLAYER_ACCEL,
      9,
    );
  });

  it('tContact tôn trọng giới hạn độ cao từng loại swing và selectCandidate hỗ trợ jump smash', () => {
    const clearCase = shuttleRef.cases.find((c) => c.name === 'clear_from_back');
    expect(clearCase).toBeDefined();
    if (!clearCase) return;

    const shuttle: ShuttleSnapshot = {
      x: clearCase.p0[0] ?? 0,
      y: clearCase.p0[1] ?? 0,
      z: clearCase.p0[2] ?? 0,
      vx: clearCase.v0[0] ?? 0,
      vy: clearCase.v0[1] ?? 0,
      vz: clearCase.v0[2] ?? 0,
      state: 'flying',
    };

    const pred = predictIntercepts(shuttle, -1);
    const jumpCand = pred.candidates.find((c) => c.jump);
    const midCand = pred.candidates.find((c) => c.kind === 'mid');
    const underhandCand = pred.candidates.find((c) => c.kind === 'underhand');

    expect(jumpCand).toBeDefined();
    expect(jumpCand?.y).toBeCloseTo(AI_JUMP_OVERHEAD_Y, 4);
    expect(midCand).toBeDefined();
    expect(underhandCand).toBeDefined();

    if (midCand && underhandCand) {
      expect(midCand.tContact).toBeLessThanOrEqual(midCand.t);
      expect(underhandCand.tContact).toBeLessThanOrEqual(underhandCand.t);
      // tContact must occur after shuttle drops below the kind's max height band
      const real = simulateRealTrajectory(shuttle);
      const midEntry = interpolateSample(real.samples, midCand.tContact);
      const underhandEntry = interpolateSample(real.samples, underhandCand.tContact);
      expect(midEntry.y).toBeLessThanOrEqual(
        SWING_OVERHEAD_MIN_HEIGHT - AI_KIND_HEIGHT_MARGIN_M + 1e-4,
      );
      expect(underhandEntry.y).toBeLessThanOrEqual(
        SWING_MID_MIN_HEIGHT - AI_KIND_HEIGHT_MARGIN_M + 1e-4,
      );
    }

    const hardParams = AI_DIFFICULTY_PARAMS.hard;
    const jumpPick = selectCandidate(
      pred.candidates,
      AI_BASE_X,
      -1,
      hardParams.reactionMs / 1000,
      hardParams,
      true,
    );
    expect(jumpPick?.kind).toBe('overhead');
    expect(jumpPick?.jump).toBe(true);

    const noJumpPick = selectCandidate(
      pred.candidates,
      AI_BASE_X,
      -1,
      hardParams.reactionMs / 1000,
      hardParams,
      false,
    );
    expect(noJumpPick?.kind).toBe('overhead');
    expect(noJumpPick?.jump).toBe(false);
  });

  it('selectCandidate lọc điểm ngoài tầm với và fallback về ứng viên muộn nhất khi trễ', () => {
    const params = AI_DIFFICULTY_PARAMS.normal;
    // Out-of-reach candidate at x = 9.0 (clamped standX = 8.0, hitboxX = 7.8 -> distance 1.2 > 0.5*0.85)
    const unreachableOnly = [
      { kind: 'overhead' as const, t: 1.5, x: 9.0, y: 2.3, z: 0, tContact: 1.4, jump: false },
    ];
    expect(selectCandidate(unreachableOnly, AI_BASE_X, -1, 0, params, false)).toBeNull();

    // When no candidate is feasible in time, fallback picks latest reachable with tContact >= SWING_WINDUP
    const lateCandidates = [
      { kind: 'overhead' as const, t: 0.4, x: 6.0, y: 2.3, z: 0, tContact: 0.35, jump: false },
      { kind: 'mid' as const, t: 0.55, x: 6.0, y: 1.4, z: 0, tContact: 0.5, jump: false },
      { kind: 'underhand' as const, t: 0.7, x: 6.0, y: 0.6, z: 0, tContact: 0.65, jump: false },
    ];
    const fallback = selectCandidate(lateCandidates, AI_BASE_X, -1, 1.0, params, false);
    expect(fallback?.kind).toBe('underhand');

    // Too early to wind up (tContact < SWING_WINDUP) -> returns null
    const tooEarly = [
      {
        kind: 'underhand' as const,
        t: SWING_WINDUP * 0.5,
        x: 3.0,
        y: 0.6,
        z: 0,
        tContact: SWING_WINDUP * 0.5,
        jump: false,
      },
    ];
    expect(selectCandidate(tooEarly, 3.5, -1, 0, params, false)).toBeNull();
  });
});
