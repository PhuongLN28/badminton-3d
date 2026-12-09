import { describe, expect, it } from 'vitest';
import {
  AIM_SIDE_OFFSET_M,
  DT,
  SERVE_AIM_SIDE_OFFSET_M,
  SERVE_TARGET_Z,
  TARGET_SIDE_MAX_M,
} from '@shared/config';
import { createRng } from '@shared/math/rng';
import { resolveShot } from '@shared/shots/resolveShot';
import { aimServeTargetSide, aimTargetSide, clampTargetSide } from '@shared/shots/timing';

function sampleStd(values: readonly number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  let sq = 0;
  for (const v of values) {
    const d = v - mean;
    sq += d * d;
  }
  return Math.sqrt(sq / (values.length - 1));
}

describe('Aim ngang và nhiễu ngang 3D (GAME_SPEC §15.7)', () => {
  it('P7-U12 Aim ngang: P1 +1 -> +1.8, P2 +1 -> -1.8, aimSide 0 -> 0, kẹp |z| <= 2.39; giao cầu nhắm ô chéo', () => {
    expect(AIM_SIDE_OFFSET_M).toBe(1.8);
    expect(TARGET_SIDE_MAX_M).toBeCloseTo(2.39, 9);
    expect(SERVE_TARGET_Z).toBe(1.3);
    expect(SERVE_AIM_SIDE_OFFSET_M).toBe(0.6);

    // Trong rally: +1 là bên phải của người đánh khi nhìn về lưới
    expect(aimTargetSide(1, 1)).toBeCloseTo(1.8, 9);
    expect(aimTargetSide(1, -1)).toBeCloseTo(-1.8, 9);
    expect(aimTargetSide(1, 0)).toBe(0);

    expect(aimTargetSide(-1, 1)).toBeCloseTo(-1.8, 9);
    expect(aimTargetSide(-1, -1)).toBeCloseTo(1.8, 9);
    expect(aimTargetSide(-1, 0)).toBe(0);

    // Kẹp biên |z| <= 2.39 trước khi cộng nhiễu
    expect(clampTargetSide(5.0)).toBeCloseTo(2.39, 9);
    expect(clampTargetSide(-5.0)).toBeCloseTo(-2.39, 9);

    // Giao cầu: P1 ô phải (serverSide = +1) -> nhắm sang ô chéo z < 0 (-1.3 ± 0.6)
    expect(aimServeTargetSide(1, 1, 0)).toBeCloseTo(-1.3, 9);
    expect(aimServeTargetSide(1, 1, 1)).toBeCloseTo(-0.7, 9);
    expect(aimServeTargetSide(1, 1, -1)).toBeCloseTo(-1.9, 9);

    // P2 ô phải (serverSide = -1) -> nhắm sang ô chéo z > 0 (+1.3 ± 0.6)
    expect(aimServeTargetSide(-1, -1, 0)).toBeCloseTo(1.3, 9);
    expect(aimServeTargetSide(-1, -1, 1)).toBeCloseTo(0.7, 9);
    expect(aimServeTargetSide(-1, -1, -1)).toBeCloseTo(1.9, 9);
  });

  it('P7-U13 Nhiễu ngang: 2000 cú OK có độ lệch chuẩn z trong ±10% của 0.60 m; 100 cú PERFECT giống hệt từng bit', { timeout: 20_000 }, () => {
    // 100 cú PERFECT cùng đầu vào (kể cả aimSide != 0)
    const perfectRng = createRng(424242);
    const first = resolveShot({
      shot: 'CLEAR',
      swingKind: 'overhead',
      contact: { x: -5.0, y: 2.6, z: 0.5 },
      facing: 1,
      airborne: false,
      aim: 0,
      aimSide: 1,
      grade: 'PERFECT',
      rng: perfectRng,
      dtS: DT,
    });
    expect(first.flight.land).not.toBeNull();
    const firstLand = first.flight.land!;

    for (let i = 1; i < 100; i += 1) {
      const next = resolveShot({
        shot: 'CLEAR',
        swingKind: 'overhead',
        contact: { x: -5.0, y: 2.6, z: 0.5 },
        facing: 1,
        airborne: false,
        aim: 0,
        aimSide: 1,
        grade: 'PERFECT',
        rng: perfectRng,
        dtS: DT,
      });
      expect(next.flight.land?.x).toBe(firstLand.x);
      expect(next.flight.land?.z).toBe(firstLand.z);
      expect(next.v0.x).toBe(first.v0.x);
      expect(next.v0.y).toBe(first.v0.y);
      expect(next.v0.z).toBe(first.v0.z);
    }

    // 2000 cú OK có std(land.z) trong ±10% của 0.60 m ([0.54, 0.66])
    const okRng = createRng(998877);
    const landZs: number[] = [];
    for (let i = 0; i < 2000; i += 1) {
      const outcome = resolveShot({
        shot: 'CLEAR',
        swingKind: 'overhead',
        contact: { x: -5.0, y: 2.6, z: 0 },
        facing: 1,
        airborne: false,
        aim: 0,
        aimSide: 0,
        grade: 'OK',
        rng: okRng,
        dtS: DT,
      });
      if (outcome.flight.land) {
        landZs.push(outcome.flight.land.z);
      }
    }
    expect(landZs).toHaveLength(2000);
    const stdZ = sampleStd(landZs);
    expect(stdZ).toBeGreaterThanOrEqual(0.6 * 0.9);
    expect(stdZ).toBeLessThanOrEqual(0.6 * 1.1);
  });
});
