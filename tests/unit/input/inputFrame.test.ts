import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import type { BotObservation } from '@shared/ai/types';
import { DEFAULT_RNG_SEED, DT } from '@shared/config';
import { IDLE_INPUT_FRAME, normalizeInputFrame, type InputFrame } from '@shared/types';
import { KeyboardInputController } from '../../../src/client/input/keyboard';
import { createSimHost } from '../../../src/client/simHost';

function assertFullValidInputFrame(frame: Readonly<InputFrame>): void {
  expect(Object.keys(frame).sort()).toEqual([
    'aim',
    'aimSide',
    'jump',
    'moveX',
    'moveZ',
    'sprint',
    'swing',
  ]);
  expect(Number.isFinite(frame.moveX)).toBe(true);
  expect(Number.isFinite(frame.moveZ)).toBe(true);
  expect(frame.moveX).toBeGreaterThanOrEqual(-1);
  expect(frame.moveX).toBeLessThanOrEqual(1);
  expect(frame.moveZ).toBeGreaterThanOrEqual(-1);
  expect(frame.moveZ).toBeLessThanOrEqual(1);
  expect(Math.hypot(frame.moveX, frame.moveZ)).toBeLessThanOrEqual(1 + 1e-12);
  expect(typeof frame.jump).toBe('boolean');
  expect([null, 'high', 'soft']).toContain(frame.swing);
  expect([-1, 0, 1]).toContain(frame.aim);
  expect([-1, 0, 1]).toContain(frame.aimSide);
  expect(typeof frame.sprint).toBe('boolean');
}

describe('InputFrame 3D mở rộng (GAME_SPEC §15.2)', () => {
  it('P7-U01 InputFrame mở rộng: mặc định đúng, normalizeInputFrame kẹp & chuẩn hóa, mọi nguồn tạo đủ 7 trường', () => {
    expect(IDLE_INPUT_FRAME).toEqual({
      moveX: 0,
      moveZ: 0,
      jump: false,
      swing: null,
      aim: 0,
      aimSide: 0,
      sprint: false,
    });
    assertFullValidInputFrame(IDLE_INPUT_FRAME);

    // 1. Điền mặc định cho trường thiếu
    expect(normalizeInputFrame({})).toEqual(IDLE_INPUT_FRAME);
    expect(normalizeInputFrame({ moveX: 0.5 })).toEqual({
      moveX: 0.5,
      moveZ: 0,
      jump: false,
      swing: null,
      aim: 0,
      aimSide: 0,
      sprint: false,
    });

    // 2. Kẹp moveX, moveZ vào [-1, 1] và xử lý NaN/Infinity
    const clampedX = normalizeInputFrame({ moveX: 5, moveZ: 0 });
    expect(clampedX.moveX).toBe(1);
    expect(clampedX.moveZ).toBe(0);

    const clampedNegZ = normalizeInputFrame({ moveX: 0, moveZ: -9.5 });
    expect(clampedNegZ.moveX).toBe(0);
    expect(clampedNegZ.moveZ).toBe(-1);

    const nonFinite = normalizeInputFrame({ moveX: Number.NaN, moveZ: Number.POSITIVE_INFINITY });
    expect(nonFinite.moveX).toBe(0);
    expect(nonFinite.moveZ).toBe(0);

    // 3. Chuẩn hóa vector chéo có độ dài > 1 về độ dài 1 (kể cả sau khi kẹp thành phần)
    const diag = normalizeInputFrame({ moveX: 1, moveZ: 1 });
    expect(diag.moveX).toBeCloseTo(Math.SQRT1_2, 12);
    expect(diag.moveZ).toBeCloseTo(Math.SQRT1_2, 12);
    expect(Math.hypot(diag.moveX, diag.moveZ)).toBeCloseTo(1, 12);

    const overDiag = normalizeInputFrame({ moveX: 4, moveZ: -3 });
    expect(overDiag.moveX).toBeCloseTo(Math.SQRT1_2, 12);
    expect(overDiag.moveZ).toBeCloseTo(-Math.SQRT1_2, 12);

    // 4. Kiểm tra kẹp aim / aimSide và từ chối swing không hợp lệ (như 'power')
    const invalidSwing = normalizeInputFrame({
      swing: 'power' as unknown as InputFrame['swing'],
      aim: 2 as unknown as InputFrame['aim'],
      aimSide: -3 as unknown as InputFrame['aimSide'],
      sprint: true,
      jump: true,
    });
    expect(invalidSwing.swing).toBeNull();
    expect(invalidSwing.aim).toBe(0);
    expect(invalidSwing.aimSide).toBe(0);
    expect(invalidSwing.sprint).toBe(true);
    expect(invalidSwing.jump).toBe(true);

    // 5. Bàn phím (cả profile local và pve) phát đủ 7 trường
    const kb = new KeyboardInputController();
    assertFullValidInputFrame(kb.peekFrames()[0]);
    assertFullValidInputFrame(kb.peekFrames()[1]);
    kb.handleKeyDown({ code: 'KeyD', repeat: false });
    kb.handleKeyDown({ code: 'KeyS', repeat: false });
    kb.handleKeyDown({ code: 'KeyF', repeat: false });
    const kbLocal = kb.consumeFrames()[0];
    assertFullValidInputFrame(kbLocal);
    expect(kbLocal.moveZ).toBeCloseTo(Math.SQRT1_2, 12);
    expect(kbLocal.aim).toBe(1);
    expect(kbLocal.aimSide).toBe(1);
    expect(kbLocal.swing).toBe('high');

    kb.handleBlur();
    kb.setProfile('pve');
    kb.handleKeyDown({ code: 'ArrowUp', repeat: false });
    kb.handleKeyDown({ code: 'KeyA', repeat: false });
    const kbPve = kb.consumeFrames()[0];
    assertFullValidInputFrame(kbPve);
    expect(kbPve.moveZ).toBe(-1);
    expect(kbPve.aimSide).toBe(-1);
    expect(kbPve.swing).toBe('high');

    // 6. Bot phát đủ 7 trường
    const bot = createBotController(1, 'normal', DEFAULT_RNG_SEED);
    const obs: BotObservation = {
      tick: 1,
      stepDtS: DT,
      phase: 'RALLY',
      server: 0,
      self: { x: 3.4, y: 0, z: 0, vx: 0, vy: 0, vz: 0, facing: -1, grounded: true, swingState: 'READY', stamina: 1 },
      opponent: { x: -3.0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, facing: 1, grounded: true, swingState: 'READY', stamina: 1 },
      shuttle: { x: -3.0, y: 2.5, z: 0, vx: 20, vy: 12, vz: 3, state: 'flying' },
      score: { points: [0, 0], games: [0, 0] },
      events: [],
    };
    const botFrame = bot.update(obs);
    assertFullValidInputFrame(botFrame);

    // 7. SimHost setInput override chuẩn hóa đủ 7 trường
    const host = createSimHost();
    host.setInput(0, { moveX: 1, moveZ: 1, swing: 'soft' }, 2);
    host.step([IDLE_INPUT_FRAME, IDLE_INPUT_FRAME]);
    expect(Math.hypot(host.rally.players[0].vx, host.rally.players[0].vz)).toBeGreaterThan(0);
    expect(host.rally.players[0].vz).toBeCloseTo(host.rally.players[0].vx, 6);
  });
});
