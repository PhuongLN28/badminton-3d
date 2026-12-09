import { describe, expect, it, vi } from 'vitest';
import {
  attachKeyboardListeners,
  KeyboardInputController,
} from '../../../src/client/input/keyboard';

function dispatchKey(
  target: EventTarget,
  type: 'keydown' | 'keyup',
  code: string,
  repeat = false,
): Event {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'code', { value: code });
  Object.defineProperty(event, 'repeat', { value: repeat });
  target.dispatchEvent(event);
  return event;
}

describe('Bộ điều khiển bàn phím KeyboardInputController', () => {
  it('P1-U06 Input: giữ trái + phải cùng lúc cho moveX = 0; sự kiện blur thả mọi phím', () => {
    const controller = new KeyboardInputController();
    const target = new EventTarget();
    const detach = attachKeyboardListeners(target, controller);

    // P1 (Local 2P): A + D đồng thời -> moveX = 0, nhả A -> moveX = +1, aim = +1
    dispatchKey(target, 'keydown', 'KeyA');
    expect(controller.peekFrames()[0].moveX).toBe(-1);
    expect(controller.peekFrames()[0].aim).toBe(-1);

    dispatchKey(target, 'keydown', 'KeyD');
    expect(controller.peekFrames()[0].moveX).toBe(0);
    expect(controller.peekFrames()[0].aim).toBe(0);

    dispatchKey(target, 'keyup', 'KeyA');
    expect(controller.peekFrames()[0].moveX).toBe(1);
    expect(controller.peekFrames()[0].aim).toBe(1);

    // P2: ArrowLeft + ArrowRight đồng thời -> moveX = 0; nhảy Numpad0/ControlRight và đánh Numpad1/Comma
    dispatchKey(target, 'keydown', 'ArrowLeft');
    expect(controller.peekFrames()[1].moveX).toBe(-1);
    expect(controller.peekFrames()[1].aim).toBe(1); // P2 facing -1 -> tiến về lưới = +1

    dispatchKey(target, 'keydown', 'ArrowRight');
    expect(controller.peekFrames()[1].moveX).toBe(0);
    expect(controller.peekFrames()[1].aim).toBe(0);

    // W/S và ArrowUp/ArrowDown là trục Z (W / Up = -1 vào màn hình; S / Down = +1 ra camera)
    dispatchKey(target, 'keydown', 'Space');
    dispatchKey(target, 'keydown', 'ControlRight');
    dispatchKey(target, 'keydown', 'KeyF');
    dispatchKey(target, 'keydown', 'Comma');

    const beforeBlur = controller.peekFrames();
    expect(beforeBlur[0].jump).toBe(true);
    expect(beforeBlur[0].swing).toBe('high');
    expect(beforeBlur[1].jump).toBe(true);
    expect(beforeBlur[1].swing).toBe('high');

    // Sự kiện blur -> thả sạch toàn bộ phím của cả P1 và P2 (đủ 7 trường)
    target.dispatchEvent(new Event('blur'));

    const afterBlur = controller.consumeFrames();
    expect(afterBlur[0]).toEqual({
      moveX: 0,
      moveZ: 0,
      jump: false,
      swing: null,
      aim: 0,
      aimSide: 0,
      sprint: false,
    });
    expect(afterBlur[1]).toEqual({
      moveX: 0,
      moveZ: 0,
      jump: false,
      swing: null,
      aim: 0,
      aimSide: 0,
      sprint: false,
    });

    // Kiểm tra các phím đánh 2 nút (F/G cho P1, Comma/Period và Numpad1/Numpad2 cho P2) + one-shot
    const preventSpy = vi.fn();
    controller.handleKeyDown({ code: 'KeyF', repeat: false, preventDefault: preventSpy });
    controller.handleKeyDown({ code: 'Comma', repeat: false, preventDefault: preventSpy });
    expect(preventSpy).toHaveBeenCalledTimes(2);

    const consumed = controller.consumeFrames();
    expect(consumed[0].swing).toBe('high');
    expect(consumed[1].swing).toBe('high');

    // Repeat keydown không phát sinh thêm cú đánh
    controller.handleKeyDown({ code: 'KeyF', repeat: true });
    const afterConsume = controller.consumeFrames();
    expect(afterConsume[0].swing).toBeNull();
    expect(afterConsume[1].swing).toBeNull();

    // Phím G và Period -> soft; Numpad0 nhảy cho P2
    controller.handleKeyDown({ code: 'KeyG', repeat: false });
    controller.handleKeyDown({ code: 'Period', repeat: false });
    controller.handleKeyDown({ code: 'Numpad0', repeat: false });
    const softConsumed = controller.consumeFrames();
    expect(softConsumed[0].swing).toBe('soft');
    expect(softConsumed[1].swing).toBe('soft');
    expect(softConsumed[1].jump).toBe(true);

    // Chế độ PvE: P1 dùng mũi tên + Space + A/S, P2 luôn idle
    controller.handleBlur();
    controller.setProfile('pve');
    controller.handleKeyDown({ code: 'ArrowRight', repeat: false });
    controller.handleKeyDown({ code: 'ArrowUp', repeat: false });
    controller.handleKeyDown({ code: 'Space', repeat: false });
    controller.handleKeyDown({ code: 'KeyS', repeat: false });
    const pveFrames = controller.consumeFrames();
    expect(pveFrames[0].moveX).toBeCloseTo(Math.SQRT1_2, 12);
    expect(pveFrames[0].moveZ).toBeCloseTo(-Math.SQRT1_2, 12);
    expect(pveFrames[0].jump).toBe(true);
    expect(pveFrames[0].swing).toBe('soft');
    expect(pveFrames[0].aim).toBe(1);
    expect(pveFrames[0].aimSide).toBe(-1);
    expect(pveFrames[1]).toEqual({
      moveX: 0,
      moveZ: 0,
      jump: false,
      swing: null,
      aim: 0,
      aimSide: 0,
      sprint: false,
    });

    detach();
  });
});
