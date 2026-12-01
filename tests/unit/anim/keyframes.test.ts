import { describe, expect, it } from 'vitest';
import {
  ANIM_CROSSFADE_S,
  DT,
  HITBOX_MID,
  HITBOX_OVERHEAD,
  HITBOX_UNDERHAND,
  SERVE_CONTACT_OFFSET_X,
  SERVE_CONTACT_Y,
  SWING_ACTIVE,
  SWING_WINDUP,
} from '@shared/config';
import { createAnimController } from '../../../src/client/anim/animController';
import {
  ANIM_CLIPS,
  computeRacketHeadLocalOut,
  createZeroPose,
  getClipContactTimeS,
  sampleClipPoseOut,
} from '../../../src/client/anim/keyframes';
import type { PlayerAnimState, RigPose } from '../../../src/client/anim/types';

function expectPoseFinite(pose: Readonly<RigPose>): void {
  for (const val of Object.values(pose)) {
    expect(Number.isFinite(val)).toBe(true);
  }
}

describe('Animation keyframes & controller', () => {
  it('P6-U02 Khung chạm cầu: thời điểm vợt chạm của mỗi animation vung = tâm cửa sổ ACTIVE (±1 tick)', () => {
    const activeCenterS = SWING_WINDUP + SWING_ACTIVE / 2; // 0.15 s

    const swingCases: Array<{
      state: Extract<PlayerAnimState, 'swing_overhead' | 'swing_mid' | 'swing_underhand' | 'serve'>;
      targetX: number;
      targetY: number;
      maxDistM: number;
    }> = [
      {
        state: 'swing_overhead',
        targetX: HITBOX_OVERHEAD.offsetX,
        targetY: HITBOX_OVERHEAD.offsetY,
        maxDistM: HITBOX_OVERHEAD.radius,
      },
      {
        state: 'swing_mid',
        targetX: HITBOX_MID.offsetX,
        targetY: HITBOX_MID.offsetY,
        maxDistM: HITBOX_MID.radius,
      },
      {
        state: 'swing_underhand',
        targetX: HITBOX_UNDERHAND.offsetX,
        targetY: HITBOX_UNDERHAND.offsetY,
        maxDistM: HITBOX_UNDERHAND.radius,
      },
      {
        state: 'serve',
        targetX: SERVE_CONTACT_OFFSET_X,
        targetY: SERVE_CONTACT_Y,
        maxDistM: 0.35,
      },
    ];

    const pose = createZeroPose();
    const racketHead = { x: 0, y: 0, z: 0 };

    for (const c of swingCases) {
      const clip = ANIM_CLIPS[c.state];
      const contactTimeS = getClipContactTimeS(clip);
      expect(contactTimeS).not.toBeNull();
      expect(Math.abs(contactTimeS! - activeCenterS)).toBeLessThanOrEqual(DT + 1e-9);

      sampleClipPoseOut(clip, contactTimeS!, pose);
      expectPoseFinite(pose);
      computeRacketHeadLocalOut(pose, racketHead);

      const dx = racketHead.x - c.targetX;
      const dy = racketHead.y - c.targetY;
      const dist = Math.hypot(dx, dy);
      expect(dist).toBeLessThanOrEqual(c.maxDistM);
    }
  });

  it('mọi clip lấy mẫu hữu hạn và crossfade hoàn tất trong ANIM_CROSSFADE_S (0.10 s)', () => {
    const pose = createZeroPose();
    for (const clip of Object.values(ANIM_CLIPS)) {
      expect(clip.durationS).toBeGreaterThan(0);
      for (let i = 0; i <= 10; i += 1) {
        sampleClipPoseOut(clip, (clip.durationS * i) / 10, pose);
        expectPoseFinite(pose);
      }
    }

    const ctrl = createAnimController();
    // Bắt đầu từ idle rồi chuyển sang swing_overhead
    const idlePose = ctrl.update('idle', 0.05, 1.0, null);
    expectPoseFinite(idlePose);

    // Tại t = 0.05s trong swing_overhead (giữa crossfade 0.10 s) vẫn hữu hạn
    const midBlend = ctrl.update('swing_overhead', 0.05, 1.0, 0.05);
    expectPoseFinite(midBlend);

    // Sau 0.10 s crossfade hoàn tất, đúng tại khung chạm 0.15 s pose khớp 100% keyframe chạm
    const atContact = ctrl.update('swing_overhead', ANIM_CROSSFADE_S, 1.0, SWING_WINDUP + SWING_ACTIVE / 2);
    const expectedContact = createZeroPose();
    sampleClipPoseOut(ANIM_CLIPS.swing_overhead, SWING_WINDUP + SWING_ACTIVE / 2, expectedContact);
    expect(atContact.rightShoulderZ).toBeCloseTo(expectedContact.rightShoulderZ, 6);
    expect(atContact.rightElbowZ).toBeCloseTo(expectedContact.rightElbowZ, 6);
    expect(atContact.wristZ).toBeCloseTo(expectedContact.wristZ, 6);
  });
});
