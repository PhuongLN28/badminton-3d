import { describe, expect, it } from 'vitest';
import {
  KeyboardInputController,
  cameraRelativeToWorld,
} from '../../../src/client/input/keyboard';

describe('Điều khiển theo camera sau lưng (GAME_SPEC §15.11)', () => {
  it('P8-U04 Phím theo camera: P1/P2 yaw 0, P1 Q (+30°) -> (0.866, -0.5), chéo độ dài 1', () => {
    const out = { moveX: 0, moveZ: 0 };

    // P1 facing +1, yaw 0
    cameraRelativeToWorld(1, 0, 1, 0, out);
    expect(out.moveX).toBeCloseTo(1, 6);
    expect(out.moveZ).toBeCloseTo(0, 6);

    cameraRelativeToWorld(0, 1, 1, 0, out);
    expect(out.moveX).toBeCloseTo(0, 6);
    expect(out.moveZ).toBeCloseTo(1, 6);

    cameraRelativeToWorld(1, 1, 1, 0, out);
    expect(Math.hypot(out.moveX, out.moveZ)).toBeCloseTo(1, 6);
    expect(out.moveX).toBeCloseTo(Math.SQRT1_2, 6);
    expect(out.moveZ).toBeCloseTo(Math.SQRT1_2, 6);

    // P2 facing -1, yaw 0
    cameraRelativeToWorld(1, 0, -1, 0, out);
    expect(out.moveX).toBeCloseTo(-1, 6);
    expect(out.moveZ).toBeCloseTo(0, 6);

    cameraRelativeToWorld(0, 1, -1, 0, out);
    expect(out.moveX).toBeCloseTo(0, 6);
    expect(out.moveZ).toBeCloseTo(-1, 6);

    // P1 holding Q (yaw +30 deg) -> up goes to (0.866, -0.5)
    cameraRelativeToWorld(1, 0, 1, 30, out);
    expect(Math.abs(out.moveX - 0.866)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(out.moveZ - -0.5)).toBeLessThanOrEqual(0.001);

    // P1 holding E (yaw -30 deg) -> up goes to (0.866, +0.5)
    cameraRelativeToWorld(1, 0, 1, -30, out);
    expect(Math.abs(out.moveX - 0.866)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(out.moveZ - 0.5)).toBeLessThanOrEqual(0.001);

    // Diagonal + yaw still unit length
    cameraRelativeToWorld(1, 1, 1, 30, out);
    expect(Math.hypot(out.moveX, out.moveZ)).toBeCloseTo(1, 6);

    // KeyboardInputController in pve + chase mode tracks Q/E intent and transforms arrows by live yaw
    const kb = new KeyboardInputController();
    kb.setProfile('pve');
    kb.setCameraMode('chase');
    kb.handleKeyDown({ code: 'KeyQ', repeat: false });
    expect(kb.getCameraYawIntent()).toBe(1);
    kb.setCameraYawDeg(30);
    kb.handleKeyDown({ code: 'ArrowUp', repeat: false });
    const frameQ = kb.consumeFrames()[0];
    expect(Math.abs(frameQ.moveX - 0.866)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(frameQ.moveZ - -0.5)).toBeLessThanOrEqual(0.001);
    kb.handleKeyUp({ code: 'KeyQ' });
    kb.handleKeyDown({ code: 'KeyE', repeat: false });
    expect(kb.getCameraYawIntent()).toBe(-1);
  });

  it('P8-U05 Aim từ phím: giữ ↑/↓/←/→ lúc bấm A/S cho aim và aimSide đúng ở cả P1 và P2', () => {
    const kb = new KeyboardInputController();
    kb.setProfile('pve');
    kb.setCameraMode('chase');

    for (const player of [0, 1] as const) {
      kb.setPrimaryPlayer(player);
      kb.handleBlur();

      // Up + A -> swing high, aim = +1
      kb.handleKeyDown({ code: 'ArrowUp', repeat: false });
      kb.handleKeyDown({ code: 'KeyA', repeat: false });
      let f = kb.consumeFrames()[player];
      expect(f.swing).toBe('high');
      expect(f.aim).toBe(1);
      expect(f.aimSide).toBe(0);
      kb.handleKeyUp({ code: 'ArrowUp' });

      // Down + S -> swing soft, aim = -1
      kb.handleKeyDown({ code: 'ArrowDown', repeat: false });
      kb.handleKeyDown({ code: 'KeyS', repeat: false });
      f = kb.consumeFrames()[player];
      expect(f.swing).toBe('soft');
      expect(f.aim).toBe(-1);
      expect(f.aimSide).toBe(0);
      kb.handleKeyUp({ code: 'ArrowDown' });

      // Left + A -> aimSide = -1
      kb.handleKeyDown({ code: 'ArrowLeft', repeat: false });
      kb.handleKeyDown({ code: 'KeyA', repeat: false });
      f = kb.consumeFrames()[player];
      expect(f.swing).toBe('high');
      expect(f.aim).toBe(0);
      expect(f.aimSide).toBe(-1);
      kb.handleKeyUp({ code: 'ArrowLeft' });

      // Right + A -> aimSide = +1
      kb.handleKeyDown({ code: 'ArrowRight', repeat: false });
      kb.handleKeyDown({ code: 'KeyA', repeat: false });
      f = kb.consumeFrames()[player];
      expect(f.swing).toBe('high');
      expect(f.aim).toBe(0);
      expect(f.aimSide).toBe(1);
      kb.handleKeyUp({ code: 'ArrowRight' });
    }
  });
});
