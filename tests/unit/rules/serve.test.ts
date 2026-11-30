import { describe, expect, it } from 'vitest';
import {
  COURT_HALF_LENGTH,
  FIRST_SERVER_P1_PROBABILITY,
  RECEIVER_X,
  SERVE_CONTACT_OFFSET_X,
  SERVE_CONTACT_Y,
  SERVER_X,
  SHORT_SERVICE_LINE,
} from '@shared/config';
import { createRng } from '@shared/math/rng';
import {
  clampServerX,
  drawFirstServer,
  serveContactOut,
  serveStartX,
  serviceCourt,
} from '@shared/rules/serve';
import type { Vec3 } from '@shared/types';

describe('Giao cầu (GAME_SPEC §7.3)', () => {
  it('P4-U10 serviceCourt: điểm người giao chẵn -> ô phải, lẻ -> ô trái', () => {
    expect(serviceCourt(0)).toBe('right');
    expect(serviceCourt(1)).toBe('left');
    expect(serviceCourt(2)).toBe('right');
    expect(serviceCourt(3)).toBe('left');
    expect(serviceCourt(11)).toBe('left');
    expect(serviceCourt(20)).toBe('right');
    expect(serviceCourt(29)).toBe('left');
    expect(serviceCourt(30)).toBe('right');
  });

  it('drawFirstServer: tất định theo seed, rút đúng một số từ RNG riêng, cả hai người đều có thể giao trước', () => {
    expect(FIRST_SERVER_P1_PROBABILITY).toBe(0.5);

    let zeros = 0;
    let ones = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const first = drawFirstServer(seed);
      // Tất định: gọi lại cùng seed ra cùng kết quả
      expect(drawFirstServer(seed)).toBe(first);
      // Khớp công thức: một số rút đầu tiên của RNG có seed
      const expected = createRng(seed).next() < FIRST_SERVER_P1_PROBABILITY ? 0 : 1;
      expect(first).toBe(expected);
      if (first === 0) zeros += 1;
      else ones += 1;
    }
    expect(zeros).toBeGreaterThan(0);
    expect(ones).toBeGreaterThan(0);
    // Gần cân bằng 50/50 (200 seed liên tiếp)
    expect(zeros).toBeGreaterThan(60);
    expect(ones).toBeGreaterThan(60);
  });

  it('serveStartX: người giao ở ∓2.6, người nhận ở ±3.0 theo phía sân của mỗi người', () => {
    expect(SERVER_X).toBe(2.6);
    expect(RECEIVER_X).toBe(3.0);
    expect(serveStartX(0, 'server')).toBe(-2.6);
    expect(serveStartX(0, 'receiver')).toBe(-3.0);
    expect(serveStartX(1, 'server')).toBe(2.6);
    expect(serveStartX(1, 'receiver')).toBe(3.0);
  });

  it('clampServerX: kẹp người giao trong 1.98 <= |x| <= 6.7 phía sân mình', () => {
    expect(SHORT_SERVICE_LINE).toBe(1.98);
    expect(COURT_HALF_LENGTH).toBe(6.7);

    // P1 (x < 0)
    expect(clampServerX(0, -3.0)).toBe(-3.0);
    expect(clampServerX(0, -1.98)).toBe(-1.98);
    expect(clampServerX(0, -1.0)).toBe(-1.98);
    expect(clampServerX(0, -0.35)).toBe(-1.98);
    expect(clampServerX(0, -6.7)).toBe(-6.7);
    expect(clampServerX(0, -8.0)).toBe(-6.7);

    // P2 (x > 0)
    expect(clampServerX(1, 3.0)).toBe(3.0);
    expect(clampServerX(1, 1.98)).toBe(1.98);
    expect(clampServerX(1, 1.0)).toBe(1.98);
    expect(clampServerX(1, 0.35)).toBe(1.98);
    expect(clampServerX(1, 6.7)).toBe(6.7);
    expect(clampServerX(1, 8.0)).toBe(6.7);
  });

  it('serveContactOut: điểm chạm giao ở (x + facing * 0.35, y + 1.00, 0), ghi vào out không cấp phát', () => {
    expect(SERVE_CONTACT_OFFSET_X).toBe(0.35);
    expect(SERVE_CONTACT_Y).toBe(1.0);
    const out: Vec3 = { x: 99, y: 99, z: 99 };

    // P1 quay mặt về +x
    const r1 = serveContactOut(-2.6, 0, 1, out);
    expect(r1).toBe(out);
    expect(out.x).toBeCloseTo(-2.6 + 0.35, 12);
    expect(out.y).toBe(1.0);
    expect(out.z).toBe(0);

    // P2 quay mặt về -x
    const r2 = serveContactOut(2.6, 0, -1, out);
    expect(r2).toBe(out);
    expect(out.x).toBeCloseTo(2.6 - 0.35, 12);
    expect(out.y).toBe(1.0);
    expect(out.z).toBe(0);

    // Độ cao người chơi cộng vào y
    serveContactOut(-3.0, 0.2, 1, out);
    expect(out.y).toBeCloseTo(1.2, 12);
  });
});
