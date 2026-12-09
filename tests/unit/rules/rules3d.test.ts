import { describe, expect, it } from 'vitest';
import { judgeLanding } from '@shared/rules/rallyJudge';
import { serviceCourtSide } from '@shared/rules/serve';

describe('Luật biên dọc và giao cầu chéo 3D (GAME_SPEC §15.9)', () => {
  it('P7-U14 Biên dọc sân đơn: (3.0, 2.59) -> IN; (3.0, 2.591) -> OUT; (3.0, -2.60) -> OUT, người đánh thua', () => {
    // Trong RALLY, P1 đánh sang sân P2
    expect(
      judgeLanding({
        x: 3.0,
        z: 2.59,
        lastHitter: 0,
        server: 0,
        serveInPlay: false,
        netTouched: false,
      }),
    ).toEqual({ winner: 0, reason: 'IN' });

    expect(
      judgeLanding({
        x: 3.0,
        z: -2.59,
        lastHitter: 0,
        server: 0,
        serveInPlay: false,
        netTouched: false,
      }),
    ).toEqual({ winner: 0, reason: 'IN' });

    expect(
      judgeLanding({
        x: 3.0,
        z: 2.591,
        lastHitter: 0,
        server: 0,
        serveInPlay: false,
        netTouched: false,
      }),
    ).toEqual({ winner: 1, reason: 'OUT' });

    expect(
      judgeLanding({
        x: 3.0,
        z: -2.6,
        lastHitter: 0,
        server: 0,
        serveInPlay: false,
        netTouched: false,
      }),
    ).toEqual({ winner: 1, reason: 'OUT' });

    // P2 đánh ra biên dọc sân P1 -> P1 thắng
    expect(
      judgeLanding({
        x: -3.0,
        z: 2.6,
        lastHitter: 1,
        server: 1,
        serveInPlay: false,
        netTouched: false,
      }),
    ).toEqual({ winner: 0, reason: 'OUT' });
  });

  it('P7-U15 Giao cầu chéo: điểm chẵn/lẻ P1 & P2, vạch giữa z = 0 hợp lệ, sai nửa ngang -> SERVE_WRONG_COURT', () => {
    // Xác nhận serverSide: P1 phải (+1), P2 phải (-1)
    expect(serviceCourtSide(0, 0)).toBe(1);
    expect(serviceCourtSide(0, 1)).toBe(-1);
    expect(serviceCourtSide(1, 0)).toBe(-1);
    expect(serviceCourtSide(1, 1)).toBe(1);

    // P1 giao ở điểm chẵn (ô phải, z > 0 -> serverSide = +1; ô đích z < 0)
    expect(
      judgeLanding({
        x: 3.0,
        z: -1.0,
        lastHitter: 0,
        server: 0,
        serveInPlay: true,
        netTouched: false,
        serverSide: 1,
      }),
    ).toEqual({ winner: 0, reason: 'IN' });
    expect(
      judgeLanding({
        x: 3.0,
        z: 0.0,
        lastHitter: 0,
        server: 0,
        serveInPlay: true,
        netTouched: false,
        serverSide: 1,
      }),
    ).toEqual({ winner: 0, reason: 'IN' });
    expect(
      judgeLanding({
        x: 3.0,
        z: 0.3,
        lastHitter: 0,
        server: 0,
        serveInPlay: true,
        netTouched: false,
        serverSide: 1,
      }),
    ).toEqual({ winner: 1, reason: 'SERVE_WRONG_COURT' });

    // P1 giao ở điểm lẻ (ô trái, z < 0 -> serverSide = -1; ô đích z > 0)
    expect(
      judgeLanding({
        x: 3.0,
        z: 1.0,
        lastHitter: 0,
        server: 0,
        serveInPlay: true,
        netTouched: false,
        serverSide: -1,
      }),
    ).toEqual({ winner: 0, reason: 'IN' });
    expect(
      judgeLanding({
        x: 3.0,
        z: 0.0,
        lastHitter: 0,
        server: 0,
        serveInPlay: true,
        netTouched: false,
        serverSide: -1,
      }),
    ).toEqual({ winner: 0, reason: 'IN' });
    expect(
      judgeLanding({
        x: 3.0,
        z: -0.3,
        lastHitter: 0,
        server: 0,
        serveInPlay: true,
        netTouched: false,
        serverSide: -1,
      }),
    ).toEqual({ winner: 1, reason: 'SERVE_WRONG_COURT' });

    // P2 giao ở điểm chẵn (ô phải, z < 0 -> serverSide = -1; ô đích z > 0)
    expect(
      judgeLanding({
        x: -3.0,
        z: 1.0,
        lastHitter: 1,
        server: 1,
        serveInPlay: true,
        netTouched: false,
        serverSide: -1,
      }),
    ).toEqual({ winner: 1, reason: 'IN' });
    expect(
      judgeLanding({
        x: -3.0,
        z: 0.0,
        lastHitter: 1,
        server: 1,
        serveInPlay: true,
        netTouched: false,
        serverSide: -1,
      }),
    ).toEqual({ winner: 1, reason: 'IN' });
    expect(
      judgeLanding({
        x: -3.0,
        z: -0.3,
        lastHitter: 1,
        server: 1,
        serveInPlay: true,
        netTouched: false,
        serverSide: -1,
      }),
    ).toEqual({ winner: 0, reason: 'SERVE_WRONG_COURT' });

    // P2 giao ở điểm lẻ (ô trái, z > 0 -> serverSide = +1; ô đích z < 0)
    expect(
      judgeLanding({
        x: -3.0,
        z: -1.0,
        lastHitter: 1,
        server: 1,
        serveInPlay: true,
        netTouched: false,
        serverSide: 1,
      }),
    ).toEqual({ winner: 1, reason: 'IN' });
    expect(
      judgeLanding({
        x: -3.0,
        z: 0.3,
        lastHitter: 1,
        server: 1,
        serveInPlay: true,
        netTouched: false,
        serverSide: 1,
      }),
    ).toEqual({ winner: 0, reason: 'SERVE_WRONG_COURT' });

    // Thứ tự ưu tiên lỗi giao cầu: SERVE_FAULT -> SERVE_SHORT -> OUT -> SERVE_WRONG_COURT
    expect(
      judgeLanding({
        x: 1.5,
        z: 0.5,
        lastHitter: 0,
        server: 0,
        serveInPlay: true,
        netTouched: false,
        serverSide: 1,
      }),
    ).toEqual({ winner: 1, reason: 'SERVE_SHORT' });
    expect(
      judgeLanding({
        x: 3.0,
        z: 2.7,
        lastHitter: 0,
        server: 0,
        serveInPlay: true,
        netTouched: false,
        serverSide: 1,
      }),
    ).toEqual({ winner: 1, reason: 'OUT' });
  });
});
