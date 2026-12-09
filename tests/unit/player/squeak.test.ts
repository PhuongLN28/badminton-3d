import { describe, expect, it } from 'vitest';
import {
  DT,
  PLAYER_MAX_SPEED,
  PLAYER_NET_MARGIN,
  PLAYER_SQUEAK_COOLDOWN_S,
  PLAYER_SQUEAK_MIN_SPEED_MS,
} from '@shared/config';
import { createRallyState, setRallyPlayerX, stepRally } from '@shared/match/rallySim';
import { createPlayerState, stepPlayer } from '@shared/player/playerSim';
import type { InputFrame, SimEvent } from '@shared/types';

type SqueakEvent = Extract<SimEvent, { type: 'squeak' }>;

function makeInput(moveX: number): InputFrame {
  return {
    moveX,
    moveZ: 0,
    jump: false,
    swing: null,
    aim: 0,
    aimSide: 0,
    sprint: false,
  };
}

const IDLE: InputFrame = makeInput(0);

describe('Squeak (tiếng rít giày khi đổi hướng gấp)', () => {
  it('P6-U04 Giới hạn squeak: đổi hướng liên tục 2 s ở 5 m/s → tối đa 6 lần squeak', () => {
    // 1. Stress test trên stepPlayer: giữ |vx| = 5 m/s và đảo chiều liên tục mỗi tick trong 2 s (240 tick)
    const p = createPlayerState(0, -4.0);
    let squeakCount = 0;
    let lastSqueakTick = -1000;
    const minSpacingTicks = Math.round(PLAYER_SQUEAK_COOLDOWN_S / DT);

    for (let tick = 1; tick <= 240; tick += 1) {
      const dir = tick % 2 === 1 ? 1 : -1;
      p.vx = dir * PLAYER_MAX_SPEED;
      const squeaked = stepPlayer(p, makeInput(-dir), DT);
      if (squeaked) {
        squeakCount += 1;
        expect(tick - lastSqueakTick).toBeGreaterThanOrEqual(minSpacingTicks);
        lastSqueakTick = tick;
      }
    }

    expect(squeakCount).toBeGreaterThanOrEqual(1);
    expect(squeakCount).toBeLessThanOrEqual(6);

    // 2. Kịch bản liên tục qua stepRally: chạy tới 5 m/s rồi đảo chiều liên tục trong 2 s
    const rally = createRallyState(1);
    setRallyPlayerX(rally, 0, -4.5);
    const squeakEvents: SqueakEvent[] = [];
    let rallyDir: 1 | -1 = 1;

    // Tăng tốc đạt 5 m/s trước
    for (let i = 0; i < 30; i += 1) {
      stepRally(rally, [makeInput(rallyDir), IDLE], DT);
    }
    expect(Math.abs(rally.players[0].vx)).toBeGreaterThan(PLAYER_SQUEAK_MIN_SPEED_MS);

    for (let tick = 1; tick <= 240; tick += 1) {
      const p0 = rally.players[0];
      if (Math.abs(p0.vx) >= PLAYER_MAX_SPEED - 0.05 && p0.vx * rallyDir > 0) {
        rallyDir = rallyDir === 1 ? -1 : 1;
      }
      const events = stepRally(rally, [makeInput(rallyDir), IDLE], DT);
      for (const ev of events) {
        if (ev.type === 'squeak') {
          squeakEvents.push(ev);
        }
      }
    }

    expect(squeakEvents.length).toBeGreaterThanOrEqual(1);
    expect(squeakEvents.length).toBeLessThanOrEqual(6);
    for (let i = 1; i < squeakEvents.length; i += 1) {
      const prev = squeakEvents[i - 1]!;
      const curr = squeakEvents[i]!;
      expect(curr.tick - prev.tick).toBeGreaterThanOrEqual(minSpacingTicks);
      expect(curr.player).toBe(0);
      expect(Number.isFinite(curr.x)).toBe(true);
    }

    // 3. Các điều kiện biên không được phát squeak
    // 3a. |vx| <= 3.0 m/s
    const slow = createPlayerState(0, -4.0);
    slow.vx = PLAYER_SQUEAK_MIN_SPEED_MS;
    expect(stepPlayer(slow, makeInput(-1), DT)).toBe(false);

    // 3b. Trên không (!grounded) dù đang 5 m/s và đảo chiều
    const air = createPlayerState(0, -4.0);
    air.y = 0.4;
    air.grounded = false;
    air.vx = PLAYER_MAX_SPEED;
    expect(stepPlayer(air, makeInput(-1), DT)).toBe(false);

    // 3c. Tăng tốc cùng chiều
    const sameDir = createPlayerState(0, -4.0);
    sameDir.vx = 4.0;
    expect(stepPlayer(sameDir, makeInput(1), DT)).toBe(false);

    // 3d. Đang bị kẹp biên lưới với vx = 0
    const wall = createPlayerState(0, -PLAYER_NET_MARGIN);
    wall.vx = 0;
    expect(stepPlayer(wall, makeInput(1), DT)).toBe(false);
  });
});
