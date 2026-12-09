import { describe, expect, it } from 'vitest';
import {
  DT,
  PLAYER_DECEL,
  PLAYER_MAX_SPEED,
  PLAYER_NET_MARGIN,
  PLAYER_SIDE_LIMIT,
} from '@shared/config';
import { createPlayerState, stepPlayer } from '@shared/player/playerSim';
import { IDLE_INPUT_FRAME, type InputFrame } from '@shared/types';

function makeInput(partial: Partial<InputFrame> = {}): InputFrame {
  return { ...IDLE_INPUT_FRAME, ...partial };
}

describe('Di chuyển 2 chiều playerSim 3D (GAME_SPEC §15.4)', () => {
  it('P7-U02 Di chuyển chéo: (1, 0) 1 s -> |v| = 5.0 (±1%); (1, 1) 1 s -> |v| = 5.0 (±1%), hướng 45° (±0.5°)', () => {
    const pStraight = createPlayerState(0, -6.0);
    const inputStraight = makeInput({ moveX: 1, moveZ: 0 });
    const pDiag = createPlayerState(0, -6.0);
    const inputDiag = makeInput({ moveX: 1, moveZ: 1 });

    for (let tick = 1; tick <= 120; tick += 1) {
      stepPlayer(pStraight, inputStraight, DT);
      stepPlayer(pDiag, inputDiag, DT);
    }

    const speedStraight = Math.hypot(pStraight.vx, pStraight.vz);
    const speedDiag = Math.hypot(pDiag.vx, pDiag.vz);
    expect(speedStraight).toBeGreaterThanOrEqual(PLAYER_MAX_SPEED * 0.99);
    expect(speedStraight).toBeLessThanOrEqual(PLAYER_MAX_SPEED * 1.01);
    expect(speedDiag).toBeGreaterThanOrEqual(PLAYER_MAX_SPEED * 0.99);
    expect(speedDiag).toBeLessThanOrEqual(PLAYER_MAX_SPEED * 1.01);
    expect(speedDiag).toBeLessThanOrEqual(PLAYER_MAX_SPEED + 1e-9);

    const headingDeg = (Math.atan2(pDiag.vz, pDiag.vx) * 180) / Math.PI;
    expect(Math.abs(headingDeg - 45)).toBeLessThanOrEqual(0.5);

    // Đường 1D khi moveZ = 0, vz = 0 phải khớp chính xác không trôi Z
    expect(pStraight.z).toBe(0);
    expect(pStraight.vz).toBe(0);
  });

  it('P7-U03 Phanh 2D: thả phím khi đang 5 m/s theo hướng chéo -> dừng sau 0.3125 m (±0.03), hướng trượt không đổi', () => {
    const p = createPlayerState(0, -5.0);
    const vComp = PLAYER_MAX_SPEED * Math.SQRT1_2;
    p.vx = vComp;
    p.vz = vComp;
    const startX = p.x;
    const startZ = p.z;
    const idle = makeInput();

    const expectedStopDist = (PLAYER_MAX_SPEED * PLAYER_MAX_SPEED) / (2 * PLAYER_DECEL);
    expect(expectedStopDist).toBeCloseTo(0.3125, 6);

    for (let tick = 1; tick <= 120 && (p.vx !== 0 || p.vz !== 0); tick += 1) {
      stepPlayer(p, idle, DT);
      if (p.vx !== 0 || p.vz !== 0) {
        const angleDeg = (Math.atan2(p.vz, p.vx) * 180) / Math.PI;
        expect(Math.abs(angleDeg - 45)).toBeLessThan(0.05);
      }
    }

    expect(p.vx).toBe(0);
    expect(p.vz).toBe(0);
    const stopDistance = Math.hypot(p.x - startX, p.z - startZ);
    expect(Math.abs(stopDistance - 0.3125)).toBeLessThanOrEqual(0.03);
    const displacementAngleDeg = (Math.atan2(p.z - startZ, p.x - startX) * 180) / Math.PI;
    expect(Math.abs(displacementAngleDeg - 45)).toBeLessThan(0.05);
  });

  it('P7-U04 Biên ngang: giữ phím ngang 600 tick -> |z| dừng đúng ở PLAYER_SIDE_LIMIT (3.6 m); biên x giữ nguyên', () => {
    expect(PLAYER_SIDE_LIMIT).toBe(3.6);
    const pPosZ = createPlayerState(0);
    const pNegZ = createPlayerState(1);

    for (let tick = 0; tick < 600; tick += 1) {
      stepPlayer(pPosZ, makeInput({ moveZ: 1 }), DT);
      stepPlayer(pNegZ, makeInput({ moveZ: -1 }), DT);
      expect(pPosZ.z).toBeLessThanOrEqual(PLAYER_SIDE_LIMIT);
      expect(pNegZ.z).toBeGreaterThanOrEqual(-PLAYER_SIDE_LIMIT);
    }

    expect(pPosZ.z).toBe(PLAYER_SIDE_LIMIT);
    expect(pPosZ.vz).toBe(0);
    expect(pNegZ.z).toBe(-PLAYER_SIDE_LIMIT);
    expect(pNegZ.vz).toBe(0);

    // Chạy chéo vừa chạm biên x vừa chạm biên z vẫn kẹp độc lập chính xác
    const pCorner = createPlayerState(0, -1.0);
    for (let tick = 0; tick < 600; tick += 1) {
      stepPlayer(pCorner, makeInput({ moveX: 1, moveZ: 1 }), DT);
    }
    expect(pCorner.x).toBe(-PLAYER_NET_MARGIN);
    expect(pCorner.z).toBe(PLAYER_SIDE_LIMIT);
  });
});
