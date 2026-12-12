import { describe, expect, it } from 'vitest';
import { NET_INTERP_DELAY_MS, NET_MAX_EXTRAP_MS } from '@shared/config';
import { decodePlayerTuple, encodePlayerTuple } from '@shared/net/protocol';
import { createRemotePlayerInterpolator } from '../../../src/client/net/interpolation';

function makeDecoded(x: number, z: number, vx: number, vz: number) {
  return decodePlayerTuple(
    encodePlayerTuple(
      {
        x,
        y: 0,
        z,
        vx,
        vy: 0,
        vz,
        grounded: true,
        sprintLocked: false,
        stamina: 0.9,
      },
      { phase: 'READY', elapsedTicks: 0, kind: null },
    ),
  );
}

describe('Remote opponent interpolation & capped extrapolation (P12-U04)', () => {
  it('P12-U04: đối thủ vẽ ở (hiện tại - 100 ms); thiếu snapshot ngoại suy tối đa 250 ms rồi đứng yên', () => {
    const interp = createRemotePlayerInterpolator();

    // Feed snapshots at ~30 Hz moving at vx = 3 m/s, vz = -1.5 m/s
    const snapTimes = [0, 33, 67, 100, 133, 167];
    for (const t of snapTimes) {
      interp.push(t, makeDecoded(2.6 + 3 * (t / 1000), -1.5 * (t / 1000), 3, -1.5));
    }

    // At nowMs = 150 ms -> renderTime = 150 - 100 = 50 ms (interpolates between t=33 and t=67)
    const sample50 = interp.sample(100 + 50);
    expect(NET_INTERP_DELAY_MS).toBe(100);
    expect(sample50.x).toBeCloseTo(2.6 + 3 * 0.05, 4);
    expect(sample50.z).toBeCloseTo(-1.5 * 0.05, 4);
    expect(sample50.extrapolating).toBe(false);
    expect(sample50.frozen).toBe(false);

    // At nowMs = 367 ms -> renderTime = 267 ms, latest snap is t = 167 ms -> +100 ms extrapolation (<= 250 ms)
    const sampleExtrap = interp.sample(167 + NET_INTERP_DELAY_MS + 100);
    const latestX = 2.6 + 3 * (167 / 1000);
    const latestZ = -1.5 * (167 / 1000);
    expect(sampleExtrap.x).toBeCloseTo(latestX + 3 * 0.1, 4);
    expect(sampleExtrap.z).toBeCloseTo(latestZ - 1.5 * 0.1, 4);
    expect(sampleExtrap.extrapolating).toBe(true);
    expect(sampleExtrap.frozen).toBe(false);

    // Past 250 ms extrapolation limit (e.g., +400 ms past latest snap): frozen at exact +250 ms pose, velocity = 0
    const maxExtraS = NET_MAX_EXTRAP_MS / 1000;
    const sampleFrozen = interp.sample(167 + NET_INTERP_DELAY_MS + 400);
    expect(sampleFrozen.x).toBeCloseTo(latestX + 3 * maxExtraS, 4);
    expect(sampleFrozen.z).toBeCloseTo(latestZ - 1.5 * maxExtraS, 4);
    expect(sampleFrozen.vx).toBe(0);
    expect(sampleFrozen.vz).toBe(0);
    expect(sampleFrozen.frozen).toBe(true);
  });
});
