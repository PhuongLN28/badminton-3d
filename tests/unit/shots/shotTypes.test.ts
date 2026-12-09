import { describe, expect, it } from 'vitest';
import {
  SHOT_PARAMS,
  MIN_NET_CLEARANCE,
  MIN_NET_CLEARANCE_POWER,
  NET_SHOT_MAX_HITTER_DIST,
  SMASH_MIN_CONTACT_Y,
} from '@shared/config';
import { classifyShot, getShotParams, minNetClearanceFor } from '@shared/shots/shotTypes';
import type { ShotType } from '@shared/types';

describe('Phân loại cú đánh 2 nút (GAME_SPEC §15.3)', () => {
  it('P3-U05 bảng phân loại 2 nút: biên 2.2 m (đang nhảy) và |x| = 2.5 m, x âm dùng trị tuyệt đối', () => {
    // overhead: high + đang nhảy + contactY >= 2.2 -> SMASH, ngược lại CLEAR; soft -> DROP
    expect(classifyShot('overhead', 'high', 2.6, 3, true)).toBe('SMASH');
    expect(classifyShot('overhead', 'high', 2.6, 3, false)).toBe('CLEAR');
    expect(classifyShot('overhead', 'high', 2.1, 3, true)).toBe('CLEAR');
    expect(classifyShot('overhead', 'soft', 2.6, 3, false)).toBe('DROP');
    expect(classifyShot('overhead', 'soft', 2.6, 3, true)).toBe('DROP');

    // Biên SMASH_MIN_CONTACT_Y = 2.2 m khi đang nhảy
    expect(SMASH_MIN_CONTACT_Y).toBe(2.2);
    expect(classifyShot('overhead', 'high', 2.2, 3, true)).toBe('SMASH');
    expect(classifyShot('overhead', 'high', 2.2 - 1e-6, 3, true)).toBe('CLEAR');

    // mid: high -> DRIVE, soft -> BLOCK (không phụ thuộc đang nhảy hay vị trí)
    expect(classifyShot('mid', 'high', 1.4, 3, false)).toBe('DRIVE');
    expect(classifyShot('mid', 'high', 1.4, 3, true)).toBe('DRIVE');
    expect(classifyShot('mid', 'soft', 1.4, 3, false)).toBe('BLOCK');
    expect(classifyShot('mid', 'soft', 1.4, 0.5, true)).toBe('BLOCK');

    // underhand: high -> LIFT, soft -> NET_SHOT nếu |x| <= 2.5 ngược lại BLOCK
    expect(classifyShot('underhand', 'high', 0.6, 3, false)).toBe('LIFT');
    expect(classifyShot('underhand', 'soft', 0.6, 1.5, false)).toBe('NET_SHOT');
    expect(classifyShot('underhand', 'soft', 0.6, 4, false)).toBe('BLOCK');

    // Biên NET_SHOT_MAX_HITTER_DIST = 2.5 m
    expect(NET_SHOT_MAX_HITTER_DIST).toBe(2.5);
    expect(classifyShot('underhand', 'soft', 0.6, 2.5, false)).toBe('NET_SHOT');
    expect(classifyShot('underhand', 'soft', 0.6, 2.5 + 1e-6, false)).toBe('BLOCK');

    // Vị trí người đánh tính bằng |x|
    expect(classifyShot('underhand', 'soft', 0.6, -1.5, false)).toBe('NET_SHOT');
    expect(classifyShot('underhand', 'soft', 0.6, -4, false)).toBe('BLOCK');
    expect(classifyShot('underhand', 'soft', 0.6, -2.5, false)).toBe('NET_SHOT');
    expect(classifyShot('underhand', 'soft', 0.6, -(2.5 + 1e-6), false)).toBe('BLOCK');

    // serve: high -> HIGH_SERVE, soft -> LOW_SERVE
    expect(classifyShot('serve', 'high', 1.0, 2.6, false)).toBe('HIGH_SERVE');
    expect(classifyShot('serve', 'soft', 1.0, 2.6, false)).toBe('LOW_SERVE');

    // Bảng thông số lấy đúng từ config, độ chừa lưới tối thiểu theo §5.5
    const all: ShotType[] = [
      'CLEAR',
      'LIFT',
      'SMASH',
      'DRIVE',
      'DROP',
      'BLOCK',
      'NET_SHOT',
      'HIGH_SERVE',
      'LOW_SERVE',
    ];
    for (const shot of all) {
      expect(getShotParams(shot)).toBe(SHOT_PARAMS[shot]);
      const expectedClearance =
        shot === 'SMASH' || shot === 'DRIVE' ? MIN_NET_CLEARANCE_POWER : MIN_NET_CLEARANCE;
      expect(minNetClearanceFor(shot)).toBe(expectedClearance);
    }
    expect(minNetClearanceFor('SMASH')).toBe(0.1);
    expect(minNetClearanceFor('DRIVE')).toBe(0.1);
    expect(minNetClearanceFor('CLEAR')).toBe(0.05);
    expect(minNetClearanceFor('NET_SHOT')).toBe(0.05);
  });

  it('P7-U11 Phân loại 2 nút: đủ 11 ô bảng GAME_SPEC §15.3', () => {
    expect(classifyShot('overhead', 'high', 2.6, 3.0, true)).toBe('SMASH');
    expect(classifyShot('overhead', 'high', 2.6, 3.0, false)).toBe('CLEAR');
    expect(classifyShot('overhead', 'high', 2.1, 3.0, true)).toBe('CLEAR');
    expect(classifyShot('mid', 'high', 1.5, 3.0, false)).toBe('DRIVE');
    expect(classifyShot('underhand', 'high', 0.6, 3.0, false)).toBe('LIFT');
    expect(classifyShot('overhead', 'soft', 2.6, 3.0, false)).toBe('DROP');
    expect(classifyShot('mid', 'soft', 1.5, 3.0, false)).toBe('BLOCK');
    expect(classifyShot('underhand', 'soft', 0.6, 1.5, false)).toBe('NET_SHOT');
    expect(classifyShot('underhand', 'soft', 0.6, 4.0, false)).toBe('BLOCK');
    expect(classifyShot('serve', 'high', 1.0, 2.6, false)).toBe('HIGH_SERVE');
    expect(classifyShot('serve', 'soft', 1.0, 2.6, false)).toBe('LOW_SERVE');
  });
});
