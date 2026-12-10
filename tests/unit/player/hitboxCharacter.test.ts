import { describe, expect, it } from 'vitest';
import { DT, HITBOX_MID, HITBOX_OVERHEAD, HITBOX_UNDERHAND } from '@shared/config';
import { vec3 } from '@shared/math/vec3';
import { detectSwingHit, hitboxCenterOut } from '@shared/player/hitbox';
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

describe('Hitbox theo chiều cao nhân vật (D-059)', () => {
  it('P9-U07 Hitbox theo chiều cao: Lan overhead 2.169 m (±1 mm), Minh và trung tính 2.30 m; mid/underhand giữ nguyên', () => {
    const minh = createPlayerState(0);
    minh.character = 'minh';

    const lan = createPlayerState(0);
    lan.character = 'lan';

    const neutral = createPlayerState(0);
    expect(neutral.character).toBeNull();

    const cMinh = hitboxCenterOut(minh, 'overhead', vec3());
    const cLan = hitboxCenterOut(lan, 'overhead', vec3());
    const cNeutral = hitboxCenterOut(neutral, 'overhead', vec3());

    expect(cMinh.y).toBe(HITBOX_OVERHEAD.offsetY);
    expect(cNeutral.y).toBe(HITBOX_OVERHEAD.offsetY);
    expect(Math.abs(cLan.y - 2.169)).toBeLessThanOrEqual(0.001);
    expect(cLan.y).toBeCloseTo((HITBOX_OVERHEAD.offsetY * 1.65) / 1.75, 12);

    // Khi đang nhảy y = 0.40 m -> cộng thêm y chân
    lan.y = 0.4;
    const cLanJump = hitboxCenterOut(lan, 'overhead', vec3());
    expect(cLanJump.y).toBeCloseTo(0.4 + (HITBOX_OVERHEAD.offsetY * 1.65) / 1.75, 12);
    lan.y = 0;

    // mid và underhand không đổi theo nhân vật
    expect(hitboxCenterOut(minh, 'mid', vec3()).y).toBe(HITBOX_MID.offsetY);
    expect(hitboxCenterOut(lan, 'mid', vec3()).y).toBe(HITBOX_MID.offsetY);
    expect(hitboxCenterOut(neutral, 'mid', vec3()).y).toBe(HITBOX_MID.offsetY);

    expect(hitboxCenterOut(minh, 'underhand', vec3()).y).toBe(HITBOX_UNDERHAND.offsetY);
    expect(hitboxCenterOut(lan, 'underhand', vec3()).y).toBe(HITBOX_UNDERHAND.offsetY);
    expect(hitboxCenterOut(neutral, 'underhand', vec3()).y).toBe(HITBOX_UNDERHAND.offsetY);

    // Phát hiện chạm cầu ở y = 2.75 m: Minh chạm được (2.30 + 0.50 = 2.80), Lan không chạm (2.169 + 0.50 = 2.669)
    const highY = 2.75;
    const minhContact = vec3();
    const minhFrac = detectSwingHit(
      minh,
      makeActiveOverheadSwing(),
      vec3(cMinh.x + 0.2, highY, 0),
      vec3(cMinh.x - 0.2, highY, 0),
      minhContact,
    );
    expect(minhFrac).not.toBeNull();

    const lanUntouched = vec3(9, 9, 9);
    const lanFrac = detectSwingHit(
      lan,
      makeActiveOverheadSwing(),
      vec3(cLan.x + 0.2, highY, 0),
      vec3(cLan.x - 0.2, highY, 0),
      lanUntouched,
    );
    expect(lanFrac).toBeNull();
    expect(lanUntouched).toEqual({ x: 9, y: 9, z: 9 });
  });
});
