import { describe, expect, it } from 'vitest';
import { getCharacterSpec } from '@shared/characters';
import {
  DT,
  HITBOX_LATERAL_HALF_LEN,
  HITBOX_MID,
  HITBOX_OVERHEAD,
  HITBOX_UNDERHAND,
  JUMP_SMASH_SPEED_MULT,
  JUMP_V0,
  PLAYER_ACCEL,
  PLAYER_DECEL,
  PLAYER_GRAVITY,
  PLAYER_MAX_SPEED,
  SHOT_PARAMS,
  STAMINA_REGEN_PER_S,
  SWING_ACTIVE,
  SWING_WINDUP,
  TIMING_PARAMS,
} from '@shared/config';
import { NO_EQUIPMENT } from '@shared/items/equipment';
import { createRng } from '@shared/math/rng';
import { createPlayerState, stepPlayer } from '@shared/player/playerSim';
import {
  NEUTRAL_PLAYER_PARAMS,
  NEUTRAL_PLAYER_STATS,
  createMutablePlayerPhysicsConfig,
  resolveCharacterPlayerParams,
  resolvePlayerParams,
  syncPlayerPhysicsConfig,
} from '@shared/player/stats';
import { resolveShot } from '@shared/shots/resolveShot';
import { IDLE_INPUT_FRAME } from '@shared/types';

describe('Chỉ số nhân vật và quy đổi (GAME_SPEC §15.15)', () => {
  it('P10-U01 Chỉ số trung tính: resolvePlayerParams(6/6/6/6, không trang bị) trả đúng từng bit các hằng số hiện tại', () => {
    const pNull = resolvePlayerParams(NEUTRAL_PLAYER_STATS, null);
    const pUndef = resolvePlayerParams({ power: 6, speed: 6, jump: 6, control: 6 });
    const pNone = resolvePlayerParams(NEUTRAL_PLAYER_STATS, NO_EQUIPMENT);
    const pCharNull = resolveCharacterPlayerParams(null, null);

    const smashSpeed =
      SHOT_PARAMS.SMASH.solveMode === 'FIXED_SPEED' ? SHOT_PARAMS.SMASH.speed : -1;

    for (const p of [pNull, pUndef, pNone, pCharNull, NEUTRAL_PLAYER_PARAMS]) {
      expect(Object.is(p.stats.power, 6)).toBe(true);
      expect(Object.is(p.stats.speed, 6)).toBe(true);
      expect(Object.is(p.stats.jump, 6)).toBe(true);
      expect(Object.is(p.stats.control, 6)).toBe(true);
      expect(Object.is(p.powerSpeedMult, 1)).toBe(true);
      expect(Object.is(p.smashSpeed, smashSpeed)).toBe(true);
      expect(Object.is(p.maxSpeed, PLAYER_MAX_SPEED)).toBe(true);
      expect(Object.is(p.accel, PLAYER_ACCEL)).toBe(true);
      expect(Object.is(p.decel, PLAYER_DECEL)).toBe(true);
      expect(Object.is(p.jumpV0, JUMP_V0)).toBe(true);
      expect(Object.is(p.controlSigmaMult, 1)).toBe(true);
      expect(Object.is(p.swingSpeedDelta, 0)).toBe(true);
      expect(Object.is(p.swingWindupS, SWING_WINDUP)).toBe(true);
      expect(Object.is(p.hitboxScale, 1)).toBe(true);
      expect(Object.is(p.staminaRegenPerS, STAMINA_REGEN_PER_S)).toBe(true);

      // Scaled timing sigmas and hitbox radii remain bit-for-bit identical to original config
      for (const grade of ['PERFECT', 'GOOD', 'OK'] as const) {
        const tp = TIMING_PARAMS[grade];
        expect(Object.is(tp.targetSigmaM * p.controlSigmaMult, tp.targetSigmaM)).toBe(true);
        expect(Object.is(tp.angleSigmaDeg * p.controlSigmaMult, tp.angleSigmaDeg)).toBe(true);
        expect(Object.is(tp.clearanceSigmaM * p.controlSigmaMult, tp.clearanceSigmaM)).toBe(true);
      }
      expect(Object.is(HITBOX_OVERHEAD.radius * p.hitboxScale, HITBOX_OVERHEAD.radius)).toBe(true);
      expect(Object.is(HITBOX_MID.radius * p.hitboxScale, HITBOX_MID.radius)).toBe(true);
      expect(Object.is(HITBOX_UNDERHAND.radius * p.hitboxScale, HITBOX_UNDERHAND.radius)).toBe(true);
      expect(Object.is(HITBOX_LATERAL_HALF_LEN * p.hitboxScale, HITBOX_LATERAL_HALF_LEN)).toBe(true);
      expect(Object.is(p.swingWindupS + SWING_ACTIVE / 2, SWING_WINDUP + SWING_ACTIVE / 2)).toBe(
        true,
      );
    }
  });

  it('P10-U02 Quy đổi chỉ số (không trang bị): Minh (8/6/7/5) smash 64.8, speed 5.0, jumpV0 4.368 (đỉnh 0.596 m), σ×1.08; Lan (6/8/6/8) smash 60.0, speed 5.5, jumpV0 4.2 (đỉnh 0.551 m), σ×0.84', () => {
    const minhSpec = getCharacterSpec('minh');
    const lanSpec = getCharacterSpec('lan');
    expect(minhSpec.baseStats).toEqual({ power: 8, speed: 6, jump: 7, control: 5 });
    expect(lanSpec.baseStats).toEqual({ power: 6, speed: 8, jump: 6, control: 8 });

    const minh = resolveCharacterPlayerParams('minh', null);
    expect(minh.powerSpeedMult).toBeCloseTo(1.08, 12);
    expect(minh.smashSpeed).toBeCloseTo(64.8, 12);
    expect(minh.maxSpeed).toBe(5.0);
    expect(minh.accel).toBe(30.0);
    expect(minh.decel).toBe(40.0);
    expect(minh.jumpV0).toBeCloseTo(4.368, 12);
    expect((minh.jumpV0 * minh.jumpV0) / (2 * PLAYER_GRAVITY)).toBeCloseTo(0.596, 2);
    expect(minh.controlSigmaMult).toBeCloseTo(1.08, 12);

    const lan = resolveCharacterPlayerParams('lan', null);
    expect(lan.powerSpeedMult).toBe(1);
    expect(lan.smashSpeed).toBe(60.0);
    expect(lan.maxSpeed).toBeCloseTo(5.5, 12);
    expect(lan.accel).toBeCloseTo(33.0, 12);
    expect(lan.decel).toBeCloseTo(44.0, 12);
    expect(lan.jumpV0).toBe(4.2);
    expect((lan.jumpV0 * lan.jumpV0) / (2 * PLAYER_GRAVITY)).toBeCloseTo(0.551, 2);
    expect(lan.controlSigmaMult).toBeCloseTo(0.84, 12);

    // Live stepPlayer physics check for Minh jump apex & Lan run speed
    const mutableCfg = createMutablePlayerPhysicsConfig(minh);
    const pMinh = createPlayerState(0, -3);
    stepPlayer(pMinh, { ...IDLE_INPUT_FRAME, jump: true }, DT, syncPlayerPhysicsConfig(mutableCfg, minh));
    let minhApex = pMinh.y;
    for (let t = 0; t < 100 && !pMinh.grounded; t += 1) {
      stepPlayer(pMinh, IDLE_INPUT_FRAME, DT, mutableCfg);
      if (pMinh.y > minhApex) minhApex = pMinh.y;
    }
    expect(minhApex).toBeCloseTo(0.596, 2);

    const pLan = createPlayerState(1, 7.5);
    syncPlayerPhysicsConfig(mutableCfg, lan);
    for (let t = 0; t < 120; t += 1) {
      stepPlayer(pLan, { ...IDLE_INPUT_FRAME, moveX: -1 }, DT, mutableCfg);
    }
    expect(Math.abs(pLan.vx)).toBeCloseTo(5.5, 6);

    // Live resolveShot check: Minh SMASH is ×1.08 faster than Lan SMASH, and Lan OK noise spread is narrower than Minh
    const minhSmash = resolveShot({
      shot: 'SMASH',
      swingKind: 'overhead',
      contact: { x: -3.5, y: 2.7, z: 0 },
      facing: 1,
      airborne: true,
      aim: 0,
      grade: 'PERFECT',
      powerSpeedMult: minh.powerSpeedMult,
      controlSigmaMult: minh.controlSigmaMult,
      rng: createRng(10),
      dtS: DT,
    });
    const lanSmash = resolveShot({
      shot: 'SMASH',
      swingKind: 'overhead',
      contact: { x: -3.5, y: 2.7, z: 0 },
      facing: 1,
      airborne: true,
      aim: 0,
      grade: 'PERFECT',
      powerSpeedMult: lan.powerSpeedMult,
      controlSigmaMult: lan.controlSigmaMult,
      rng: createRng(10),
      dtS: DT,
    });
    expect(minhSmash.speed).toBeCloseTo(64.8 * JUMP_SMASH_SPEED_MULT * TIMING_PARAMS.PERFECT.speedFactor, 6);
    expect(lanSmash.speed).toBeCloseTo(60.0 * JUMP_SMASH_SPEED_MULT * TIMING_PARAMS.PERFECT.speedFactor, 6);

    // Control sigma scaling in resolveShot: identical RNG seed scales OK depth offset by controlSigmaMult
    const minhOk = resolveShot({
      shot: 'CLEAR',
      swingKind: 'overhead',
      contact: { x: -4.5, y: 2.3, z: 0 },
      facing: 1,
      airborne: false,
      aim: 0,
      grade: 'OK',
      powerSpeedMult: minh.powerSpeedMult,
      controlSigmaMult: minh.controlSigmaMult,
      rng: createRng(77),
      dtS: DT,
    });
    const lanOk = resolveShot({
      shot: 'CLEAR',
      swingKind: 'overhead',
      contact: { x: -4.5, y: 2.3, z: 0 },
      facing: 1,
      airborne: false,
      aim: 0,
      grade: 'OK',
      powerSpeedMult: lan.powerSpeedMult,
      controlSigmaMult: lan.controlSigmaMult,
      rng: createRng(77),
      dtS: DT,
    });
    const minhErr = Math.abs(minhOk.noisyTargetDepth - minhOk.targetDepth);
    const lanErr = Math.abs(lanOk.noisyTargetDepth - lanOk.targetDepth);
    expect(minhErr).toBeGreaterThan(0);
    expect(lanErr / minhErr).toBeCloseTo(0.84 / 1.08, 9);
  });
});
