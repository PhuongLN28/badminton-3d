import { describe, expect, it } from 'vitest';
import { DT } from '@shared/config';
import { vec3 } from '@shared/math/vec3';
import { simulateFlight } from '@shared/physics/flight';
import type { Vec3 } from '@shared/types';
import shuttleRef from '../../fixtures/shuttle_reference.json';

const ROTATION_CASES = [
  'clear_from_back',
  'smash_jump',
  'drop_shot',
  'net_shot',
  'low_serve',
  'drive_flat',
] as const;

const ROTATION_ANGLES_DEG = [15, 30, -30] as const;

function rotateAroundY(v: Vec3, deg: number): Vec3 {
  if (deg === 0) {
    return { x: v.x, y: v.y, z: v.z };
  }
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: v.x * c - v.z * s,
    y: v.y,
    z: v.x * s + v.z * c,
  };
}

describe('Bất biến khi quay 3D của vật lý cầu (GAME_SPEC §15.5)', () => {
  it('P7-U06 Bất biến khi quay: 6 case bay tự do quay 15°, 30°, -30° khớp tầm ngang, đỉnh y, tLand (±1 mm, ±1 tick); 0° trùng từng bit', () => {
    for (const name of ROTATION_CASES) {
      const refCase = shuttleRef.cases.find((c) => c.name === name);
      expect(refCase, `Missing fixture case ${name}`).toBeDefined();
      if (!refCase) continue;

      const p0 = vec3(refCase.p0[0] ?? 0, refCase.p0[1] ?? 0, refCase.p0[2] ?? 0);
      const v0 = vec3(refCase.v0[0] ?? 0, refCase.v0[1] ?? 0, refCase.v0[2] ?? 0);

      const base = simulateFlight(p0, v0, {
        collideNet: false,
        gravityEnabled: refCase.gravity,
        dragEnabled: refCase.drag,
      });
      expect(base.landed).toBe(true);
      expect(base.land).not.toBeNull();
      expect(base.tLand).not.toBeNull();
      if (!base.land || base.tLand === null) continue;

      const baseHorizRange = Math.hypot(base.land.x - p0.x, base.land.z - p0.z);

      // Góc 0° trùng từng bit với Phase 2
      const zeroRot = simulateFlight(p0, rotateAroundY(v0, 0), {
        collideNet: false,
        gravityEnabled: refCase.gravity,
        dragEnabled: refCase.drag,
      });
      expect(zeroRot.land?.x).toBe(base.land.x);
      expect(zeroRot.land?.z).toBe(base.land.z);
      expect(zeroRot.apex.y).toBe(base.apex.y);
      expect(zeroRot.tLand).toBe(base.tLand);
      expect(zeroRot.landSpeed).toBe(base.landSpeed);

      // Các góc khác 0°: tầm ngang, đỉnh y, tLand khớp (±1 mm, ±1 tick)
      for (const deg of ROTATION_ANGLES_DEG) {
        const rot = simulateFlight(p0, rotateAroundY(v0, deg), {
          collideNet: false,
          gravityEnabled: refCase.gravity,
          dragEnabled: refCase.drag,
        });
        expect(rot.landed, `${name} @ ${deg}°`).toBe(true);
        expect(rot.land, `${name} @ ${deg}°`).not.toBeNull();
        expect(rot.tLand, `${name} @ ${deg}°`).not.toBeNull();
        if (!rot.land || rot.tLand === null) continue;

        const rotHorizRange = Math.hypot(rot.land.x - p0.x, rot.land.z - p0.z);
        expect(Math.abs(rotHorizRange - baseHorizRange), `${name} @ ${deg}° range`).toBeLessThanOrEqual(0.001);
        expect(Math.abs(rot.apex.y - base.apex.y), `${name} @ ${deg}° apex.y`).toBeLessThanOrEqual(0.001);
        expect(Math.abs(rot.tLand - base.tLand), `${name} @ ${deg}° tLand`).toBeLessThanOrEqual(DT + 1e-12);

        // Hướng ngang giữ đúng góc quay
        const dx = rot.land.x - p0.x;
        const dz = rot.land.z - p0.z;
        const measuredAngleDeg = (Math.atan2(dz, dx) * 180) / Math.PI;
        expect(Math.abs(measuredAngleDeg - deg), `${name} @ ${deg}° azimuth`).toBeLessThan(0.05);
      }
    }
  });
});
