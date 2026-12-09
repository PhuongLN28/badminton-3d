import { describe, expect, it } from 'vitest';
import { DT, HITBOX_LATERAL_HALF_LEN, HITBOX_OVERHEAD } from '@shared/config';
import { vec3 } from '@shared/math/vec3';
import {
  DEFAULT_PHYSICS_CONFIG,
  createShuttleScratch,
  createShuttleState,
  spawnShuttleState,
  stepShuttle,
} from '@shared/physics/shuttle';
import {
  detectSwingHit,
  hitboxCenterOut,
  hitboxRadius,
  sweptCapsuleEntry,
  sweptSphereEntry,
} from '@shared/player/hitbox';
import { createPlayerState } from '@shared/player/playerSim';
import { advanceSwing, createSwingState, swingTicksForOut, tryStartSwing } from '@shared/player/swing';

function makeActiveOverheadSwing() {
  const ticks = swingTicksForOut(DT, { windup: 0, active: 0, recovery: 0 });
  const swing = createSwingState();
  tryStartSwing(swing, 'high', 'overhead', 0);
  for (let i = 0; i < ticks.windup; i += 1) {
    advanceSwing(swing, ticks);
  }
  expect(swing.phase).toBe('ACTIVE');
  return swing;
}

describe('Hitbox capsule 3D (GAME_SPEC §15.8)', () => {
  it('P7-U10 Hitbox capsule: lệch ngang 0.90 m -> 1 hit, 1.00 m -> 0 hit; cầu 60 m/s bay chéo xuyên giữa 2 tick vẫn phát hiện', () => {
    expect(HITBOX_LATERAL_HALF_LEN).toBe(0.45);
    expect(HITBOX_OVERHEAD.radius).toBe(0.5);

    const p1 = createPlayerState(0, -2.6);
    p1.z = 0.2;
    const center = hitboxCenterOut(p1, 'overhead', vec3());
    const r = hitboxRadius('overhead');

    // Mặt phẳng z = cz: sweptCapsuleEntry khớp sweptSphereEntry từng bit
    const segA = vec3(-2.15, 2.76, center.z);
    const segB = vec3(-2.62, 2.76, center.z);
    expect(
      sweptCapsuleEntry(segA, segB, center.x, center.y, center.z, r, HITBOX_LATERAL_HALF_LEN),
    ).toBe(sweptSphereEntry(segA, segB, center, r));

    // Lệch ngang ±0.90 m so với tâm nhân vật -> 1 hit
    for (const sign of [1, -1] as const) {
      const swing = makeActiveOverheadSwing();
      const zShuttle = center.z + sign * 0.9;
      const contact = vec3();
      const frac = detectSwingHit(
        p1,
        swing,
        vec3(center.x + 0.3, center.y, zShuttle),
        vec3(center.x - 0.3, center.y, zShuttle),
        contact,
      );
      expect(frac, `offset ${sign * 0.9}`).not.toBeNull();
      expect(contact.z).toBeCloseTo(zShuttle, 9);
    }

    // Lệch ngang ±1.00 m -> 0 hit (vượt tầm với 0.45 + 0.50 = 0.95 m)
    for (const sign of [1, -1] as const) {
      const swing = makeActiveOverheadSwing();
      const zShuttle = center.z + sign * 1.0;
      const untouched = vec3(9, 9, 9);
      const frac = detectSwingHit(
        p1,
        swing,
        vec3(center.x + 0.3, center.y, zShuttle),
        vec3(center.x - 0.3, center.y, zShuttle),
        untouched,
      );
      expect(frac, `offset ${sign * 1.0}`).toBeNull();
      expect(untouched).toEqual({ x: 9, y: 9, z: 9 });
    }

    // Cầu 60 m/s bay chéo xuyên capsule giữa 2 tick (cả hai đầu mút đều ngoài capsule)
    // Dọc (x, z): x qua từ +0.25 -> ~-0.21 ở y = cy + 0.46 (0.25^2+0.46^2 = 0.274 > 0.25 và (-0.21)^2+0.46^2 = 0.256 > 0.25)
    const pDiag = createPlayerState(0, -2.6);
    const diagCenter = hitboxCenterOut(pDiag, 'overhead', vec3());
    const shuttle = createShuttleState();
    spawnShuttleState(
      shuttle,
      vec3(diagCenter.x + 0.25, diagCenter.y + 0.46, 0.25),
      vec3(-59, 0, -10.9),
    );
    expect(Math.hypot(-59, -10.9)).toBeCloseTo(60, 1);
    const prevPos = vec3(shuttle.pos.x, shuttle.pos.y, shuttle.pos.z);
    stepShuttle(shuttle, DT, DEFAULT_PHYSICS_CONFIG, createShuttleScratch(), 1);
    const currPos = vec3(shuttle.pos.x, shuttle.pos.y, shuttle.pos.z);

    // Xác nhận cả prevPos và currPos đều nằm ngoài capsule (khoảng cách tới trục capsule > radius)
    expect(
      sweptCapsuleEntry(prevPos, prevPos, diagCenter.x, diagCenter.y, diagCenter.z, r, HITBOX_LATERAL_HALF_LEN),
    ).toBeNull();
    expect(
      sweptCapsuleEntry(currPos, currPos, diagCenter.x, diagCenter.y, diagCenter.z, r, HITBOX_LATERAL_HALF_LEN),
    ).toBeNull();

    const diagContact = vec3();
    const diagFrac = detectSwingHit(
      pDiag,
      makeActiveOverheadSwing(),
      prevPos,
      currPos,
      diagContact,
    );
    expect(diagFrac).not.toBeNull();
    expect(diagFrac as number).toBeGreaterThan(0);
    expect(diagFrac as number).toBeLessThan(1);
    expect(diagContact.x).toBeLessThanOrEqual(0);
  });
});
