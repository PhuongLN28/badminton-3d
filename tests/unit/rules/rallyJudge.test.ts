import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH_SINGLES,
  SERVE_CONTACT_Y,
  SERVE_MAX_CONTACT_Y,
  SHORT_SERVICE_LINE,
} from '@shared/config';
import {
  judgeHit,
  judgeLanding,
  judgeServeContact,
  type LandingInput,
} from '@shared/rules/rallyJudge';
import type { PlayerIndex } from '@shared/types';

/** Cầu rơi bình thường (không phải quả giao), z = 0 như 2.5D. */
function rallyLanding(x: number, lastHitter: PlayerIndex, netTouched = false, z = 0): LandingInput {
  return { x, z, lastHitter, server: lastHitter, serveInPlay: false, netTouched };
}

/** Quả giao chưa được người nhận chạm: lastHitter chính là người giao. */
function serveLanding(x: number, server: PlayerIndex, netTouched = false, z = 0): LandingInput {
  return { x, z, lastHitter: server, server, serveInPlay: true, netTouched };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Phân xử pha cầu rallyJudge (GAME_SPEC §7.2)', () => {
  it('P4-U01 rơi trong sân đối phương: người đánh được điểm, lý do IN (đối xứng P2)', () => {
    // P1 đánh, cầu rơi x = 3.0 (sân P2): P2 là chủ sân nên thua
    expect(judgeLanding(rallyLanding(3.0, 0))).toEqual({ winner: 0, reason: 'IN' });
    // P2 đánh, cầu rơi x = -3.0 (sân P1)
    expect(judgeLanding(rallyLanding(-3.0, 1))).toEqual({ winner: 1, reason: 'IN' });
    // Cầu rơi về phía sân của chính người đánh (không qua lưới): người đánh thua, vẫn là IN
    expect(judgeLanding(rallyLanding(-3.0, 0))).toEqual({ winner: 1, reason: 'IN' });
    expect(judgeLanding(rallyLanding(3.0, 1))).toEqual({ winner: 0, reason: 'IN' });
  });

  it('P4-U02 rơi ngoài biên cuối: người vừa đánh thua, lý do OUT (đối xứng P2)', () => {
    expect(judgeLanding(rallyLanding(6.8, 0))).toEqual({ winner: 1, reason: 'OUT' });
    expect(judgeLanding(rallyLanding(-6.8, 1))).toEqual({ winner: 0, reason: 'OUT' });
    // Người vừa đánh luôn là người chịu OUT, kể cả khi cầu ra biên phía sân mình
    expect(judgeLanding(rallyLanding(-6.8, 0))).toEqual({ winner: 1, reason: 'OUT' });
    expect(judgeLanding(rallyLanding(6.8, 1))).toEqual({ winner: 0, reason: 'OUT' });
  });

  it('P4-U03 vạch tính là trong: 6.70 IN, 6.701 OUT, -6.70 IN, biên ngang sân đơn', () => {
    expect(COURT_HALF_LENGTH).toBe(6.7);
    expect(judgeLanding(rallyLanding(6.7, 0))).toEqual({ winner: 0, reason: 'IN' });
    expect(judgeLanding(rallyLanding(6.701, 0))).toEqual({ winner: 1, reason: 'OUT' });
    expect(judgeLanding(rallyLanding(-6.7, 1))).toEqual({ winner: 1, reason: 'IN' });
    expect(judgeLanding(rallyLanding(-6.701, 1))).toEqual({ winner: 0, reason: 'OUT' });

    // Chuẩn bị cho 3D: |z| = 2.59 vẫn trong, vượt một chút là ngoài (2.5D luôn z = 0)
    expect(COURT_HALF_WIDTH_SINGLES).toBe(2.59);
    expect(judgeLanding(rallyLanding(3.0, 0, false, COURT_HALF_WIDTH_SINGLES))).toEqual({
      winner: 0,
      reason: 'IN',
    });
    expect(judgeLanding(rallyLanding(3.0, 0, false, COURT_HALF_WIDTH_SINGLES + 0.001))).toEqual({
      winner: 1,
      reason: 'OUT',
    });
    expect(judgeLanding(rallyLanding(3.0, 0, false, -(COURT_HALF_WIDTH_SINGLES + 0.001)))).toEqual({
      winner: 1,
      reason: 'OUT',
    });
  });

  it('P4-U04 chạm lưới rồi rơi bên người đánh: người đánh thua, lý do NET (đối xứng P2)', () => {
    // P1 đánh, cầu chạm lưới rồi rơi x = -0.78 (sân P1)
    expect(judgeLanding(rallyLanding(-0.78, 0, true))).toEqual({ winner: 1, reason: 'NET' });
    // Đối chứng: cùng điểm rơi nhưng không chạm lưới -> IN (cùng người thua, khác lý do)
    expect(judgeLanding(rallyLanding(-0.78, 0, false))).toEqual({ winner: 1, reason: 'IN' });
    // P2
    expect(judgeLanding(rallyLanding(0.78, 1, true))).toEqual({ winner: 0, reason: 'NET' });
    expect(judgeLanding(rallyLanding(0.78, 1, false))).toEqual({ winner: 0, reason: 'IN' });

    // Chạm lưới nhưng vẫn rơi sân đối phương (lăn qua dây): không phải lỗi NET
    expect(judgeLanding(rallyLanding(3.0, 0, true))).toEqual({ winner: 0, reason: 'IN' });
    // Chạm lưới rồi ra biên: OUT
    expect(judgeLanding(rallyLanding(6.8, 0, true))).toEqual({ winner: 1, reason: 'OUT' });
  });

  it('P4-U05 quả giao: 1.5 SERVE_SHORT, 1.98 và 2.0 hợp lệ, 6.8 OUT, rơi sân mình lỗi (đối xứng P2)', () => {
    expect(SHORT_SERVICE_LINE).toBe(1.98);
    // Người giao P1 (server = 0), người nhận P2 ở x > 0
    expect(judgeLanding(serveLanding(1.5, 0))).toEqual({ winner: 1, reason: 'SERVE_SHORT' });
    expect(judgeLanding(serveLanding(1.98, 0))).toEqual({ winner: 0, reason: 'IN' });
    expect(judgeLanding(serveLanding(2.0, 0))).toEqual({ winner: 0, reason: 'IN' });
    expect(judgeLanding(serveLanding(6.7, 0))).toEqual({ winner: 0, reason: 'IN' });
    expect(judgeLanding(serveLanding(6.8, 0))).toEqual({ winner: 1, reason: 'OUT' });
    // Cầu giao rơi sân của chính người giao: SERVE_FAULT, hoặc NET nếu có chạm lưới
    expect(judgeLanding(serveLanding(-1.0, 0, false))).toEqual({
      winner: 1,
      reason: 'SERVE_FAULT',
    });
    expect(judgeLanding(serveLanding(-1.0, 0, true))).toEqual({ winner: 1, reason: 'NET' });

    // Người giao P2 (server = 1), người nhận P1 ở x < 0
    expect(judgeLanding(serveLanding(-1.5, 1))).toEqual({ winner: 0, reason: 'SERVE_SHORT' });
    expect(judgeLanding(serveLanding(-1.98, 1))).toEqual({ winner: 1, reason: 'IN' });
    expect(judgeLanding(serveLanding(-2.0, 1))).toEqual({ winner: 1, reason: 'IN' });
    expect(judgeLanding(serveLanding(-6.8, 1))).toEqual({ winner: 0, reason: 'OUT' });
    expect(judgeLanding(serveLanding(1.0, 1, false))).toEqual({
      winner: 0,
      reason: 'SERVE_FAULT',
    });
    expect(judgeLanding(serveLanding(1.0, 1, true))).toEqual({ winner: 0, reason: 'NET' });
  });

  it('P4-U06 độ cao giao: 1.14 và 1.15 hợp lệ, 1.16 SERVE_TOO_HIGH, điểm chạm giao tự động hợp lệ', () => {
    expect(SERVE_MAX_CONTACT_Y).toBe(1.15);
    expect(judgeServeContact(1.14)).toBeNull();
    expect(judgeServeContact(1.15)).toBeNull();
    expect(judgeServeContact(1.16)).toBe('SERVE_TOO_HIGH');
    expect(judgeServeContact(0.0)).toBeNull();
    // Điểm chạm tự động của quả giao (1.00 m) phải luôn hợp lệ
    expect(SERVE_CONTACT_Y).toBeLessThanOrEqual(SERVE_MAX_CONTACT_Y);
    expect(judgeServeContact(SERVE_CONTACT_Y)).toBeNull();
  });

  it('judgeHit thuần: DOUBLE_HIT, REACH_OVER, hợp lệ, DOUBLE_HIT ưu tiên hơn REACH_OVER', () => {
    // Cùng người chạm hai lần liên tiếp
    expect(judgeHit(0, 0, -2.0, 1)).toBe('DOUBLE_HIT');
    expect(judgeHit(1, 1, 2.0, -1)).toBe('DOUBLE_HIT');
    // Chạm cầu ở phía sân đối phương
    expect(judgeHit(0, 1, 0.5, 1)).toBe('REACH_OVER');
    expect(judgeHit(1, 0, -0.5, -1)).toBe('REACH_OVER');
    // Hợp lệ: đổi người, cầu ở sân mình
    expect(judgeHit(0, 1, -2.0, 1)).toBeNull();
    expect(judgeHit(1, 0, 2.0, -1)).toBeNull();
    // Cú giao đầu tiên không có người đánh trước
    expect(judgeHit(0, null, -2.25, 1)).toBeNull();
    // Điểm chạm đúng mặt phẳng lưới x = 0 không phải REACH_OVER
    expect(judgeHit(0, 1, 0, 1)).toBeNull();
    expect(judgeHit(1, 0, 0, -1)).toBeNull();
    // Điểm chạm bị đẩy 1 mm vào sân mình (D-023) vẫn hợp lệ
    expect(judgeHit(0, 1, -0.001, 1)).toBeNull();
    expect(judgeHit(1, 0, 0.001, -1)).toBeNull();
    // Cả hai lỗi cùng lúc: DOUBLE_HIT ưu tiên
    expect(judgeHit(0, 0, 0.5, 1)).toBe('DOUBLE_HIT');
  });

  it('judgeLanding: lastHitter null (không nên xảy ra) dùng người giao và cảnh báo, không ném lỗi', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const verdict = judgeLanding({
      x: 3.0,
      z: 0,
      lastHitter: null,
      server: 0,
      serveInPlay: false,
      netTouched: false,
    });
    expect(verdict).toEqual({ winner: 0, reason: 'IN' });
    expect(warn).toHaveBeenCalledTimes(1);

    const verdictOut = judgeLanding({
      x: -6.8,
      z: 0,
      lastHitter: null,
      server: 1,
      serveInPlay: false,
      netTouched: false,
    });
    expect(verdictOut).toEqual({ winner: 0, reason: 'OUT' });
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('judgeLanding: quả giao rơi ngoài sân đơn theo trục z là OUT (mở rộng 3D, 2.5D không đổi)', () => {
    expect(judgeLanding(serveLanding(3.0, 0, false, 3.0))).toEqual({ winner: 1, reason: 'OUT' });
    expect(judgeLanding(serveLanding(-3.0, 1, false, -3.0))).toEqual({ winner: 0, reason: 'OUT' });
    expect(judgeLanding(serveLanding(3.0, 0, false, 0))).toEqual({ winner: 0, reason: 'IN' });
  });
});
