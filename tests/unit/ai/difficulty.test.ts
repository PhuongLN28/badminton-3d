import { describe, expect, it } from 'vitest';
import {
  getDifficultyParams,
  getNormalizedShotWeights,
  chooseShotType,
  shotToSwingButton,
  chooseAim,
} from '@shared/ai/difficulty';
import {
  AI_DIFFICULTY_PARAMS,
  DEFAULT_RNG_SEED,
  SMASH_MIN_CONTACT_Y,
} from '@shared/config';
import { createRng } from '@shared/math/rng';
import type { AimDirection, DifficultyPreset, PressedSwingButton, ShotType } from '@shared/types';

function sumWeights(weights: Partial<Record<ShotType, number>>): number {
  let total = 0;
  for (const w of Object.values(weights)) {
    if (w !== undefined) total += w;
  }
  return total;
}

describe('AI difficulty, shot weights and smart aim (GAME_SPEC §8.3, §8.4)', () => {
  it('getDifficultyParams trả về đúng bảng tham số của Easy, Normal, Hard', () => {
    const presets: readonly DifficultyPreset[] = ['easy', 'normal', 'hard'];
    for (const preset of presets) {
      expect(getDifficultyParams(preset)).toEqual(AI_DIFFICULTY_PARAMS[preset]);
    }
  });

  it('P5-U07 Phân phối cú: 1000 quyết định cho "overhead, cách lưới 3 m" trên Easy, Normal, Hard nằm trong ±5% trọng số chuẩn hóa', () => {
    const sampleCount = 1000;
    const tolerance = 0.05;
    const absX = 3.0;
    const contactY = 2.5;
    const presets: readonly DifficultyPreset[] = ['easy', 'normal', 'hard'];
    // Hard-coded from GAME_SPEC §15.10 row "overhead, nhảy, contactY >= 2.2 m" (SMASH 0.80, DROP 0.20)
    // with SMASH multiplied by smashWeightMult of §8.4 (0.5 / 1.0 / 1.4) and normalized (0.6 / 1.0 / 1.32).
    const jumpSpecWeights: Readonly<Record<DifficultyPreset, Readonly<Record<'SMASH' | 'DROP', number>>>> = {
      easy: { SMASH: 0.4 / 0.6, DROP: 0.2 / 0.6 },
      normal: { SMASH: 0.8, DROP: 0.2 },
      hard: { SMASH: 1.12 / 1.32, DROP: 0.2 / 1.32 },
    };

    for (let pIdx = 0; pIdx < presets.length; pIdx += 1) {
      const preset = presets[pIdx]!;
      const params = getDifficultyParams(preset);
      const expectedJump = getNormalizedShotWeights(
        'overhead',
        absX,
        contactY,
        params.smashWeightMult,
        true,
      );

      expect(sumWeights(expectedJump)).toBeCloseTo(1, 10);
      const spec = jumpSpecWeights[preset];
      expect(Object.keys(expectedJump).sort()).toEqual(['DROP', 'SMASH']);
      for (const shot of ['SMASH', 'DROP'] as const) {
        expect(Math.abs((expectedJump[shot] ?? Number.NaN) - spec[shot]), `${preset} ${shot}`).toBeLessThanOrEqual(1e-3);
      }

      const rng = createRng(DEFAULT_RNG_SEED + pIdx * 101);
      const counts: Partial<Record<ShotType, number>> = {};
      for (let i = 0; i < sampleCount; i += 1) {
        const shot = chooseShotType('overhead', absX, contactY, params.smashWeightMult, rng, true);
        counts[shot] = (counts[shot] ?? 0) + 1;
      }

      for (const shot of ['SMASH', 'DROP'] as const) {
        const freq = (counts[shot] ?? 0) / sampleCount;
        expect(Math.abs(freq - spec[shot]), `${preset} jump ${shot} frequency`).toBeLessThanOrEqual(tolerance);
      }
      expect((counts.SMASH ?? 0) + (counts.DROP ?? 0)).toBe(sampleCount);

      // Standing overhead at 3 m: CLEAR 0.40, DROP 0.60 across all difficulties
      const rngStand = createRng(DEFAULT_RNG_SEED + pIdx * 211);
      const standCounts: Partial<Record<ShotType, number>> = {};
      for (let i = 0; i < sampleCount; i += 1) {
        const shot = chooseShotType('overhead', absX, contactY, params.smashWeightMult, rngStand, false);
        standCounts[shot] = (standCounts[shot] ?? 0) + 1;
      }
      expect(Math.abs((standCounts.CLEAR ?? 0) / sampleCount - 0.4)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs((standCounts.DROP ?? 0) / sampleCount - 0.6)).toBeLessThanOrEqual(tolerance);
      expect((standCounts.CLEAR ?? 0) + (standCounts.DROP ?? 0)).toBe(sampleCount);
    }
  });

  it('getNormalizedShotWeights khớp cả 6 hàng trong bảng GAME_SPEC §15.10', () => {
    // 1. overhead, bot sẽ nhảy, contactY >= 2.2 m
    const ohJump = getNormalizedShotWeights('overhead', 3.0, 2.5, 1.0, true);
    expect(ohJump.SMASH).toBeCloseTo(0.8, 10);
    expect(ohJump.DROP).toBeCloseTo(0.2, 10);
    expect(sumWeights(ohJump)).toBeCloseTo(1, 10);

    // 2. overhead, đứng, cách lưới > 4.5 m
    const ohStandFar = getNormalizedShotWeights('overhead', 5.0, 2.5, 1.0, false);
    expect(ohStandFar.CLEAR).toBeCloseTo(0.6, 10);
    expect(ohStandFar.DROP).toBeCloseTo(0.4, 10);
    expect(sumWeights(ohStandFar)).toBeCloseTo(1, 10);

    // 3. overhead, đứng, cách lưới <= 4.5 m (gồm biên 4.5)
    for (const x of [2.0, 3.5, 4.5]) {
      const ohStandNear = getNormalizedShotWeights('overhead', x, 2.5, 1.0, false);
      expect(ohStandNear.CLEAR).toBeCloseTo(0.4, 10);
      expect(ohStandNear.DROP).toBeCloseTo(0.6, 10);
      expect(sumWeights(ohStandNear)).toBeCloseTo(1, 10);
    }

    // 4. mid
    for (const x of [1.5, 4.0]) {
      const mid = getNormalizedShotWeights('mid', x, 1.4, 1.0, false);
      expect(mid.DRIVE).toBeCloseTo(0.6, 10);
      expect(mid.BLOCK).toBeCloseTo(0.4, 10);
      expect(sumWeights(mid)).toBeCloseTo(1, 10);
    }

    // 5. underhand, |x| <= 2.5 m (bao gồm biên 2.5)
    for (const x of [1.2, 2.5]) {
      const uhNear = getNormalizedShotWeights('underhand', x, 0.7, 1.0, false);
      expect(uhNear.NET_SHOT).toBeCloseTo(0.5, 10);
      expect(uhNear.LIFT).toBeCloseTo(0.5, 10);
      expect(sumWeights(uhNear)).toBeCloseTo(1, 10);
    }

    // 6. underhand, |x| > 2.5 m
    for (const x of [2.51, 5.0]) {
      const uhFar = getNormalizedShotWeights('underhand', x, 0.7, 1.0, false);
      expect(uhFar.LIFT).toBeCloseTo(0.75, 10);
      expect(uhFar.BLOCK).toBeCloseTo(0.25, 10);
      expect(sumWeights(uhFar)).toBeCloseTo(1, 10);
    }
  });

  it('khi contactY < SMASH_MIN_CONTACT_Y (vd 2.1 m trong overhead nhảy), trọng số SMASH = 0 và không chọn SMASH', () => {
    const lowContactY = SMASH_MIN_CONTACT_Y - 0.1; // 2.1 m
    const weights = getNormalizedShotWeights('overhead', 3.0, lowContactY, 1.4, true);

    expect(weights.SMASH).toBe(0);
    expect(weights.DROP).toBeCloseTo(1.0, 10);
    expect(sumWeights(weights)).toBeCloseTo(1, 10);

    const rng = createRng(DEFAULT_RNG_SEED);
    for (let i = 0; i < 200; i += 1) {
      const shot = chooseShotType('overhead', 3.0, lowContactY, 1.4, rng, true);
      expect(shot).not.toBe('SMASH');
    }
  });

  it('shotToSwingButton ánh xạ đủ cả 9 loại ShotType về 2 nút bấm tương ứng (§15.3)', () => {
    const expected: Record<ShotType, PressedSwingButton> = {
      CLEAR: 'high',
      LIFT: 'high',
      HIGH_SERVE: 'high',
      SMASH: 'high',
      DRIVE: 'high',
      DROP: 'soft',
      BLOCK: 'soft',
      NET_SHOT: 'soft',
      LOW_SERVE: 'soft',
    };

    const allShots = Object.keys(expected) as ShotType[];
    expect(allShots).toHaveLength(9);

    for (const shot of allShots) {
      expect(shotToSwingButton(shot)).toBe(expected[shot]);
    }
  });

  it('chooseAim chọn aim tối đa khoảng cách tới đối thủ khi aimSmart = 1 và pha ngẫu nhiên khi aimSmart = 0.30', () => {
    const rngSmart = createRng(12345);
    // Đối thủ gần lưới (1.0 m): CLEAR và LIFT đánh sâu (-1)
    expect(chooseAim('CLEAR', 1.0, 1.0, rngSmart)).toBe(-1);
    expect(chooseAim('LIFT', 1.0, 1.0, rngSmart)).toBe(-1);

    // Đối thủ đứng sâu (6.0 m): CLEAR, SMASH, DROP đánh ngắn (+1)
    expect(chooseAim('CLEAR', 6.0, 1.0, rngSmart)).toBe(1);
    expect(chooseAim('SMASH', 6.0, 1.0, rngSmart)).toBe(1);
    expect(chooseAim('DROP', 6.0, 1.0, rngSmart)).toBe(1);

    // aimSmart = 0.30 trên 1000 mẫu cho CLEAR khi đối thủ ở 1.0 m:
    // smart (0.30) chọn -1; random (0.70) chọn đều trong [-1, 0, 1]
    const sampleCount = 1000;
    const aimSmart = getDifficultyParams('easy').aimSmart; // 0.30
    const rngMix = createRng(DEFAULT_RNG_SEED + 777);
    const counts: Record<AimDirection, number> = { '-1': 0, '0': 0, '1': 0 };

    for (let i = 0; i < sampleCount; i += 1) {
      const aim = chooseAim('CLEAR', 1.0, aimSmart, rngMix);
      counts[aim] += 1;
    }

    const expectedBack = aimSmart + (1 - aimSmart) / 3;
    const expectedOther = (1 - aimSmart) / 3;
    expect(Math.abs(counts['-1'] / sampleCount - expectedBack)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(counts['0'] / sampleCount - expectedOther)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(counts['1'] / sampleCount - expectedOther)).toBeLessThanOrEqual(0.05);
  });
});
