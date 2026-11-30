import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCORE_WIN_BY, SCORING_PRESETS } from '@shared/config';
import { awardRally, gameWinner, matchWinner, scoringRulesFor } from '@shared/rules/scoring';
import type { GamesToWin, PlayerIndex, PointsToWin } from '@shared/types';

/** Quy tắc ván cho preset điểm, một ván. */
function rulesFor(pointsToWin: PointsToWin, gamesToWin: GamesToWin = 1) {
  return scoringRulesFor({ pointsToWin, gamesToWin });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Tính điểm rally (GAME_SPEC §7.1)', () => {
  it('P4-U07 người thắng pha cầu được đúng +1 và giao tiếp', () => {
    const score: [number, number] = [0, 0];

    // P2 thắng pha cầu đầu: [0, 1], P2 giao tiếp
    expect(awardRally(score, 1)).toBe(1);
    expect(score).toEqual([0, 1]);

    // P1 thắng: [1, 1], P1 giao tiếp
    expect(awardRally(score, 0)).toBe(0);
    expect(score).toEqual([1, 1]);

    // P1 thắng liên tiếp: chỉ P1 cộng điểm, đúng +1 mỗi pha
    expect(awardRally(score, 0)).toBe(0);
    expect(awardRally(score, 0)).toBe(0);
    expect(score).toEqual([3, 1]);

    // Tổng điểm luôn bằng số pha cầu đã kết thúc
    expect(score[0] + score[1]).toBe(4);
  });

  it('P4-U08 kết thúc ván: 21 (20-20, 29-29), 11 và 5 theo cấu hình, người nào cũng đối xứng', () => {
    const r21 = rulesFor(21);
    expect(gameWinner([20, 20], r21)).toBeNull();
    expect(gameWinner([21, 20], r21)).toBeNull(); // hơn 1 điểm chưa xong
    expect(gameWinner([22, 20], r21)).toBe(0);
    expect(gameWinner([21, 19], r21)).toBe(0);
    expect(gameWinner([29, 29], r21)).toBeNull();
    expect(gameWinner([30, 29], r21)).toBe(0); // chạm điểm trần trước
    expect(gameWinner([29, 30], r21)).toBe(1);
    expect(gameWinner([20, 22], r21)).toBe(1);
    expect(gameWinner([19, 21], r21)).toBe(1);
    expect(gameWinner([0, 0], r21)).toBeNull();
    expect(gameWinner([20, 0], r21)).toBeNull(); // chưa đủ 21 điểm

    const r11 = rulesFor(11);
    expect(gameWinner([10, 10], r11)).toBeNull();
    expect(gameWinner([11, 10], r11)).toBeNull();
    expect(gameWinner([12, 10], r11)).toBe(0);
    expect(gameWinner([11, 9], r11)).toBe(0);
    expect(gameWinner([14, 14], r11)).toBeNull();
    expect(gameWinner([15, 14], r11)).toBe(0); // điểm trần 15
    expect(gameWinner([14, 15], r11)).toBe(1);
    expect(gameWinner([9, 11], r11)).toBe(1);

    const r5 = rulesFor(5);
    expect(gameWinner([4, 4], r5)).toBeNull();
    expect(gameWinner([5, 4], r5)).toBeNull();
    expect(gameWinner([6, 4], r5)).toBe(0);
    expect(gameWinner([5, 3], r5)).toBe(0);
    expect(gameWinner([6, 6], r5)).toBeNull();
    expect(gameWinner([7, 6], r5)).toBe(0); // điểm trần 7
    expect(gameWinner([6, 7], r5)).toBe(1);
    expect(gameWinner([4, 6], r5)).toBe(1);

    // Chạy đều từng pha đến 29-29 rồi P1 thắng thêm một pha: không thắng sớm ở bất kỳ bước nào
    const score: [number, number] = [0, 0];
    for (let i = 0; i < 29; i++) {
      awardRally(score, 0);
      expect(gameWinner(score, r21)).toBeNull();
      awardRally(score, 1);
      expect(gameWinner(score, r21)).toBeNull();
    }
    expect(score).toEqual([29, 29]);
    awardRally(score, 0);
    expect(score).toEqual([30, 29]);
    expect(gameWinner(score, r21)).toBe(0);
  });

  it('P4-U09 trận 3 ván: 1-1 chưa xong (ván 3), 2-0 và 1-2 hết trận, trận 1 ván', () => {
    expect(matchWinner([1, 1], 2)).toBeNull();
    expect(matchWinner([2, 0], 2)).toBe(0);
    expect(matchWinner([0, 2], 2)).toBe(1);
    expect(matchWinner([1, 2], 2)).toBe(1);
    expect(matchWinner([2, 1], 2)).toBe(0);
    expect(matchWinner([1, 0], 2)).toBeNull();
    expect(matchWinner([0, 0], 2)).toBeNull();

    // Trận chỉ chơi 1 ván
    expect(matchWinner([1, 0], 1)).toBe(0);
    expect(matchWinner([0, 1], 1)).toBe(1);
    expect(matchWinner([0, 0], 1)).toBeNull();
  });

  it('scoringRulesFor lấy đúng preset 5 / 11 / 21 kèm số ván', () => {
    expect(SCORE_WIN_BY).toBe(2);
    expect(rulesFor(5, 2)).toEqual({ pointsToWin: 5, winBy: 2, cap: 7, gamesToWin: 2 });
    expect(rulesFor(11, 1)).toEqual({ pointsToWin: 11, winBy: 2, cap: 15, gamesToWin: 1 });
    expect(rulesFor(21, 2)).toEqual({ pointsToWin: 21, winBy: 2, cap: 30, gamesToWin: 2 });
    for (const points of [5, 11, 21] as const) {
      const preset = SCORING_PRESETS[points];
      expect(rulesFor(points)).toMatchObject(preset);
    }
  });

  it('scoringRulesFor: pointsToWin lạ (dữ liệu hỏng) dùng preset 11 và cảnh báo, không ném lỗi', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const rules = scoringRulesFor({ pointsToWin: 7 as unknown as PointsToWin, gamesToWin: 1 });
    expect(rules).toEqual({ pointsToWin: 11, winBy: 2, cap: 15, gamesToWin: 1 });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('awardRally sửa trực tiếp mảng điểm của người gọi, không đổi điểm bên thua', () => {
    const score: [number, number] = [4, 7];
    const ref = score;
    const winner: PlayerIndex = 0;
    awardRally(score, winner);
    expect(score).toBe(ref);
    expect(score).toEqual([5, 7]);
  });
});
