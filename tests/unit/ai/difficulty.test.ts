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
    // Hard-coded from GAME_SPEC §8.3 row "overhead, 2.5-4.5 m" (SMASH 0.45, DROP 0.30, CLEAR 0.25) with SMASH
    // multiplied by smashWeightMult of §8.4 (0.5 / 1.0 / 1.4) and normalized by the sum (0.775 / 1.0 / 1.18).
    const specWeights: Readonly<Record<DifficultyPreset, Readonly<Record<'SMASH' | 'DROP' | 'CLEAR', number>>>> = {
      easy: { SMASH: 0.2903, DROP: 0.3871, CLEAR: 0.3226 },
      normal: { SMASH: 0.45, DROP: 0.3, CLEAR: 0.25 },
      hard: { SMASH: 0.5339, DROP: 0.2542, CLEAR: 0.2119 },
    };

    for (let pIdx = 0; pIdx < presets.length; pIdx += 1) {
      const preset = presets[pIdx]!;
      const params = getDifficultyParams(preset);
      const expectedWeights = getNormalizedShotWeights(
        'overhead',
        absX,
        contactY,
        params.smashWeightMult,
      );

      expect(sumWeights(expectedWeights)).toBeCloseTo(1, 10);

      // The implementation's weights must equal the spec numbers, not just be self-consistent.
      const spec = specWeights[preset];
      expect(Object.keys(expectedWeights).sort()).toEqual(['CLEAR', 'DROP', 'SMASH']);
      for (const shot of ['SMASH', 'DROP', 'CLEAR'] as const) {
        expect(Math.abs((expectedWeights[shot] ?? Number.NaN) - spec[shot]), `${preset} ${shot}`).toBeLessThanOrEqual(1e-3);
      }

      const rng = createRng(DEFAULT_RNG_SEED + pIdx * 101);
      const counts: Partial<Record<ShotType, number>> = {};

      for (let i = 0; i < sampleCount; i += 1) {
        const shot = chooseShotType('overhead', absX, contactY, params.smashWeightMult, rng);
        counts[shot] = (counts[shot] ?? 0) + 1;
      }

      for (const shot of ['SMASH', 'DROP', 'CLEAR'] as const) {
        const freq = (counts[shot] ?? 0) / sampleCount;
        expect(Math.abs(freq - spec[shot]), `${preset} ${shot} frequency`).toBeLessThanOrEqual(tolerance);
      }
      // No shot outside the three of the spec row is ever chosen.
      expect((counts.SMASH ?? 0) + (counts.DROP ?? 0) + (counts.CLEAR ?? 0)).toBe(sampleCount);
    }
  });

  it('getNormalizedShotWeights khớp cả 6 hàng trong bảng GAME_SPEC §8.3', () => {
    // 1. overhead, cách lưới > 4.5 m
    const ohFar = getNormalizedShotWeights('overhead', 5.0, 2.5, 1.0);
    expect(ohFar.CLEAR).toBeCloseTo(0.5, 10);
    expect(ohFar.DROP).toBeCloseTo(0.35, 10);
    expect(ohFar.SMASH).toBeCloseTo(0.15, 10);
    expect(sumWeights(ohFar)).toBeCloseTo(1, 10);

    // 2. overhead, 2.5–4.5 m (bao gồm hai biên 2.5 và 4.5)
    for (const x of [2.5, 3.5, 4.5]) {
      const ohMid = getNormalizedShotWeights('overhead', x, 2.5, 1.0);
      expect(ohMid.SMASH).toBeCloseTo(0.45, 10);
      expect(ohMid.DROP).toBeCloseTo(0.3, 10);
      expect(ohMid.CLEAR).toBeCloseTo(0.25, 10);
      expect(sumWeights(ohMid)).toBeCloseTo(1, 10);
    }

    // 3. overhead, < 2.5 m
    const ohNear = getNormalizedShotWeights('overhead', 2.0, 2.5, 1.0);
    expect(ohNear.SMASH).toBeCloseTo(0.7, 10);
    expect(ohNear.DROP).toBeCloseTo(0.2, 10);
    expect(ohNear.CLEAR).toBeCloseTo(0.1, 10);
    expect(sumWeights(ohNear)).toBeCloseTo(1, 10);

    // 4. mid
    for (const x of [1.5, 4.0]) {
      const mid = getNormalizedShotWeights('mid', x, 1.4, 1.0);
      expect(mid.DRIVE).toBeCloseTo(0.5, 10);
      expect(mid.LIFT).toBeCloseTo(0.3, 10);
      expect(mid.BLOCK).toBeCloseTo(0.2, 10);
      expect(sumWeights(mid)).toBeCloseTo(1, 10);
    }

    // 5. underhand, |x| <= 2.5 m (bao gồm biên 2.5)
    for (const x of [1.2, 2.5]) {
      const uhNear = getNormalizedShotWeights('underhand', x, 0.7, 1.0);
      expect(uhNear.NET_SHOT).toBeCloseTo(0.5, 10);
      expect(uhNear.LIFT).toBeCloseTo(0.5, 10);
      expect(sumWeights(uhNear)).toBeCloseTo(1, 10);
    }

    // 6. underhand, |x| > 2.5 m
    for (const x of [2.51, 5.0]) {
      const uhFar = getNormalizedShotWeights('underhand', x, 0.7, 1.0);
      expect(uhFar.LIFT).toBeCloseTo(0.75, 10);
      expect(uhFar.BLOCK).toBeCloseTo(0.25, 10);
      expect(sumWeights(uhFar)).toBeCloseTo(1, 10);
    }
  });

  it('khi contactY < SMASH_MIN_CONTACT_Y (vd 2.1 m trong overhead), trọng số SMASH = 0 và phần còn lại chuẩn hóa tổng = 1', () => {
    const lowContactY = SMASH_MIN_CONTACT_Y - 0.1; // 2.1 m
    const weights = getNormalizedShotWeights('overhead', 3.0, lowContactY, 1.4);

    expect(weights.SMASH).toBe(0);
    // DROP 0.30, CLEAR 0.25 -> tổng 0.55
    expect(weights.DROP).toBeCloseTo(0.3 / 0.55, 10);
    expect(weights.CLEAR).toBeCloseTo(0.25 / 0.55, 10);
    expect(sumWeights(weights)).toBeCloseTo(1, 10);

    const rng = createRng(DEFAULT_RNG_SEED);
    for (let i = 0; i < 200; i += 1) {
      const shot = chooseShotType('overhead', 3.0, lowContactY, 1.4, rng);
      expect(shot).not.toBe('SMASH');
    }
  });

  it('shotToSwingButton ánh xạ đủ cả 9 loại ShotType về nút bấm tương ứng', () => {
    const expected: Record<ShotType, PressedSwingButton> = {
      CLEAR: 'high',
      LIFT: 'high',
      HIGH_SERVE: 'high',
      SMASH: 'power',
      DRIVE: 'power',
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
