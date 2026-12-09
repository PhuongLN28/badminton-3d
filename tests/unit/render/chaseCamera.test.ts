import { describe, expect, it } from 'vitest';
import {
  CHASE_CAM_BACK_M,
  CHASE_CAM_FOV_DEG,
  CHASE_CAM_HEIGHT_M,
  CHASE_CAM_HIGH_EXTRA_BACK_M,
  CHASE_CAM_PITCH_DEG,
  CHASE_CAM_SHOULDER_M,
  CHASE_CAM_YAW_OFFSET_DEG,
  DEFAULT_CAMERA_MODE,
  SETTINGS_STORAGE_KEY,
} from '@shared/config';
import {
  computeChaseCamera,
  computeChaseYawTargetDeg,
  createChaseCameraPose,
  resolveEffectiveCameraMode,
  stepChaseCameraPose,
  stepChaseCameraYaw,
  togglePreferredCameraMode,
} from '../../../src/client/render/chaseCamera';
import {
  DEFAULT_GAME_SETTINGS,
  loadSettings,
  saveSettings,
  type StorageLike,
} from '../../../src/client/ui/settingsStore';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

function pitchDegOf(pos: { x: number; y: number; z: number }, lookAt: { x: number; y: number; z: number }): number {
  const dx = lookAt.x - pos.x;
  const dy = lookAt.y - pos.y;
  const dz = lookAt.z - pos.z;
  const horiz = Math.hypot(dx, dz);
  return (Math.atan2(dy, horiz) * 180) / Math.PI;
}

describe('Chase Camera (GAME_SPEC §15.12)', () => {
  it('P8-U01 Vị trí camera sau lưng: P1 (-3, 0, 0) -> (-7.2, 2.6, +0.4), nghiêng -12°, FOV 60°; P2 (3, 0, 0) -> (7.2, 2.6, -0.4)', () => {
    const out = createChaseCameraPose();

    computeChaseCamera({ x: -3, y: 0, z: 0 }, 1, 0, 2.0, out);
    expect(out.pos.x).toBeCloseTo(-3 - CHASE_CAM_BACK_M, 6);
    expect(out.pos.x).toBeCloseTo(-7.2, 6);
    expect(out.pos.y).toBeCloseTo(CHASE_CAM_HEIGHT_M, 6);
    expect(out.pos.y).toBeCloseTo(2.6, 6);
    expect(out.pos.z).toBeCloseTo(CHASE_CAM_SHOULDER_M, 6);
    expect(out.pos.z).toBeCloseTo(0.4, 6);
    expect(out.fovDeg).toBe(CHASE_CAM_FOV_DEG);
    expect(out.fovDeg).toBe(60);
    expect(Math.abs(pitchDegOf(out.pos, out.lookAt) - -CHASE_CAM_PITCH_DEG)).toBeLessThanOrEqual(0.1);
    expect(out.lookAt.x - out.pos.x).toBeGreaterThan(0);

    // P2 facing = -1 -> right shoulder is -z
    computeChaseCamera({ x: 3, y: 0, z: 0 }, -1, 0, 2.0, out);
    expect(out.pos.x).toBeCloseTo(3 + CHASE_CAM_BACK_M, 6);
    expect(out.pos.x).toBeCloseTo(7.2, 6);
    expect(out.pos.y).toBeCloseTo(2.6, 6);
    expect(out.pos.z).toBeCloseTo(-0.4, 6);
    expect(out.fovDeg).toBe(60);
    expect(Math.abs(pitchDegOf(out.pos, out.lookAt) - -CHASE_CAM_PITCH_DEG)).toBeLessThanOrEqual(0.1);
    expect(out.lookAt.x - out.pos.x).toBeLessThan(0);

    // Jumping player stays floor-referenced at CHASE_CAM_HEIGHT_M
    computeChaseCamera({ x: -3, y: 0.55, z: 0.5 }, 1, 0, 2.0, out);
    expect(out.pos.y).toBeCloseTo(2.6, 6);
    expect(out.pos.z).toBeCloseTo(0.9, 6);
  });

  it('P8-U02 Cầu cao: shuttleY = 7 m -> lùi thêm 1.5 m (x = -8.7) và ngẩng lên; xuống < 6 m quay lại; damping bước <= 0.2 m/frame @60Hz', () => {
    const target = createChaseCameraPose();
    const lowRef = createChaseCameraPose();
    computeChaseCamera({ x: -3, y: 0, z: 0 }, 1, 0, 2.0, lowRef);

    computeChaseCamera({ x: -3, y: 0, z: 0 }, 1, 0, 7.0, target);
    expect(target.pos.x).toBeCloseTo(-7.2 - CHASE_CAM_HIGH_EXTRA_BACK_M, 6);
    expect(target.pos.x).toBeCloseTo(-8.7, 6);
    expect(pitchDegOf(target.pos, target.lookAt)).toBeGreaterThan(pitchDegOf(lowRef.pos, lowRef.lookAt) + 5);

    const backLow = createChaseCameraPose();
    computeChaseCamera({ x: -3, y: 0, z: 0 }, 1, 0, 5.5, backLow);
    expect(backLow.pos.x).toBeCloseTo(-7.2, 6);
    expect(Math.abs(pitchDegOf(backLow.pos, backLow.lookAt) - -12)).toBeLessThanOrEqual(0.1);

    // Damped transitions at 1/60 s never jump > 0.2 m per frame and settle smoothly
    const current = createChaseCameraPose();
    computeChaseCamera({ x: -3, y: 0, z: 0 }, 1, 0, 2.0, current);
    const frameDt = 1 / 60;

    for (let f = 0; f < 120; f += 1) {
      const prevX = current.pos.x;
      const prevY = current.pos.y;
      const prevZ = current.pos.z;
      stepChaseCameraPose(current, target, frameDt);
      const jump = Math.hypot(current.pos.x - prevX, current.pos.y - prevY, current.pos.z - prevZ);
      expect(jump).toBeLessThanOrEqual(0.2);
    }
    expect(Math.abs(current.pos.x - -8.7)).toBeLessThanOrEqual(0.01);

    for (let f = 0; f < 120; f += 1) {
      const prevX = current.pos.x;
      const prevY = current.pos.y;
      const prevZ = current.pos.z;
      stepChaseCameraPose(current, backLow, frameDt);
      const jump = Math.hypot(current.pos.x - prevX, current.pos.y - prevY, current.pos.z - prevZ);
      expect(jump).toBeLessThanOrEqual(0.2);
    }
    expect(Math.abs(current.pos.x - -7.2)).toBeLessThanOrEqual(0.01);
  });

  it('P8-U03 Xoay Q/E: giữ Q -> +30°, E -> -30°; thả ra về 0° (< 1° sau 0.5 s); luôn hướng về phía lưới', () => {
    expect(computeChaseYawTargetDeg(true, false)).toBe(CHASE_CAM_YAW_OFFSET_DEG);
    expect(computeChaseYawTargetDeg(false, true)).toBe(-CHASE_CAM_YAW_OFFSET_DEG);
    expect(computeChaseYawTargetDeg(true, true)).toBe(0);
    expect(computeChaseYawTargetDeg(false, false)).toBe(0);

    // Release from +30 deg and -30 deg -> < 1 deg error after 0.5 s (30 frames @60Hz)
    const dt = 1 / 60;
    let yawQ = 0;
    for (let f = 0; f < 60; f += 1) {
      yawQ = stepChaseCameraYaw(yawQ, computeChaseYawTargetDeg(true, false), dt);
    }
    expect(yawQ).toBeGreaterThan(29);

    for (let f = 0; f < 30; f += 1) {
      yawQ = stepChaseCameraYaw(yawQ, 0, dt);
    }
    expect(Math.abs(yawQ)).toBeLessThan(1.0);

    let yawE = -30;
    for (let f = 0; f < 30; f += 1) {
      yawE = stepChaseCameraYaw(yawE, 0, dt);
    }
    expect(Math.abs(yawE)).toBeLessThan(1.0);

    // Camera look direction always keeps same X sign as facing across full [-30, +30] sweep
    const pose = createChaseCameraPose();
    for (const facing of [1, -1] as const) {
      for (const yaw of [-30, -15, 0, 15, 30]) {
        computeChaseCamera({ x: -facing * 3, y: 0, z: 0 }, facing, yaw, 2.0, pose);
        expect((pose.lookAt.x - pose.pos.x) * facing).toBeGreaterThan(0);
      }
    }

    // Explicit lateral look direction check (Q turns left: -z for P1, +z for P2; E opposite)
    computeChaseCamera({ x: -3, y: 0, z: 0 }, 1, CHASE_CAM_YAW_OFFSET_DEG, 2.0, pose);
    expect(pose.lookAt.z - pose.pos.z).toBeLessThan(0);
    computeChaseCamera({ x: -3, y: 0, z: 0 }, 1, -CHASE_CAM_YAW_OFFSET_DEG, 2.0, pose);
    expect(pose.lookAt.z - pose.pos.z).toBeGreaterThan(0);
    computeChaseCamera({ x: 3, y: 0, z: 0 }, -1, CHASE_CAM_YAW_OFFSET_DEG, 2.0, pose);
    expect(pose.lookAt.z - pose.pos.z).toBeGreaterThan(0);
    computeChaseCamera({ x: 3, y: 0, z: 0 }, -1, -CHASE_CAM_YAW_OFFSET_DEG, 2.0, pose);
    expect(pose.lookAt.z - pose.pos.z).toBeLessThan(0);
  });

  it('P8-U08 Chế độ camera: C đổi chase <-> side; Local 2P luôn side (C bị bỏ qua); lưu và đọc cài đặt', () => {
    expect(DEFAULT_CAMERA_MODE).toBe('chase');

    // PvE honors preference and toggles with C
    expect(resolveEffectiveCameraMode('chase', 'RALLY', 'pve')).toBe('chase');
    expect(resolveEffectiveCameraMode('side', 'RALLY', 'pve')).toBe('side');
    expect(resolveEffectiveCameraMode('chase', 'RALLY', 'online')).toBe('chase');
    expect(togglePreferredCameraMode('chase', 'RALLY', 'pve')).toBe('side');
    expect(togglePreferredCameraMode('side', 'AWAIT_SERVE', 'pve')).toBe('chase');

    // Local 2P and MENU are always 'side', and C toggle is ignored
    expect(resolveEffectiveCameraMode('chase', 'RALLY', 'local')).toBe('side');
    expect(resolveEffectiveCameraMode('chase', 'MENU', 'pve')).toBe('side');
    expect(togglePreferredCameraMode('chase', 'RALLY', 'local')).toBe('chase');
    expect(togglePreferredCameraMode('side', 'RALLY', 'local')).toBe('side');
    expect(togglePreferredCameraMode('chase', 'MENU', 'pve')).toBe('chase');

    // Settings persistence round-trip and invalid fallback
    const storage = createMemoryStorage();
    expect(saveSettings({ ...DEFAULT_GAME_SETTINGS, cameraMode: 'side' }, storage)).toBe(true);
    expect(loadSettings(storage).cameraMode).toBe('side');

    const badStorage = createMemoryStorage({
      [SETTINGS_STORAGE_KEY]: JSON.stringify({ cameraMode: 'topdown' }),
    });
    expect(loadSettings(badStorage).cameraMode).toBe('chase');
  });
});
