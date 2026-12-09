import { describe, expect, it } from 'vitest';
import { DT, NET_HALF_SPAN } from '@shared/config';
import { vec3 } from '@shared/math/vec3';
import { simulateFlight } from '@shared/physics/flight';
import {
  DEFAULT_PHYSICS_CONFIG,
  createShuttleScratch,
  createShuttleState,
  spawnShuttleState,
  stepShuttle,
} from '@shared/physics/shuttle';
import type { SimEvent } from '@shared/types';

function shootAcrossNetAt(z: number, y = 1.3): {
  netHits: Array<Extract<SimEvent, { type: 'netHit' }>>;
  flightHitsNet: boolean;
  crossedPositiveX: boolean;
} {
  const cfg = { ...DEFAULT_PHYSICS_CONFIG, collideNet: true };
  const shuttle = createShuttleState();
  const scratch = createShuttleScratch();
  const p0 = vec3(-0.3, y, z);
  const v0 = vec3(30, 0.5, 0);
  spawnShuttleState(shuttle, p0, v0, cfg);

  const netHits: Array<Extract<SimEvent, { type: 'netHit' }>> = [];
  let crossedPositiveX = false;
  for (let tick = 1; tick <= 240; tick += 1) {
    const res = stepShuttle(shuttle, DT, cfg, scratch, tick);
    if (res.netHitEvent) {
      netHits.push(res.netHitEvent);
    }
    if (shuttle.pos.x > 0) {
      crossedPositiveX = true;
    }
    if (shuttle.state === 'grounded') {
      break;
    }
  }

  const flight = simulateFlight(p0, v0, { collideNet: true });
  return { netHits, flightHitsNet: flight.hitsNet, crossedPositiveX };
}

describe('Va chạm lưới 3D (GAME_SPEC §15.5)', () => {
  it('P7-U05 Lưới 3D: cầu cắt x = 0 ở y = 1.3 tại |z| = 3.0 -> 1 netHit; tại |z| = 3.10 -> 0 netHit', () => {
    expect(NET_HALF_SPAN).toBe(3.05);
    expect(DEFAULT_PHYSICS_CONFIG.netHalfWidth).toBe(NET_HALF_SPAN);

    for (const insideZ of [3.0, -3.0]) {
      const res = shootAcrossNetAt(insideZ, 1.3);
      expect(res.netHits, `z = ${insideZ}`).toHaveLength(1);
      expect(res.flightHitsNet, `simulateFlight z = ${insideZ}`).toBe(true);
      expect(res.crossedPositiveX, `blocked z = ${insideZ}`).toBe(false);
    }

    for (const outsideZ of [3.1, -3.1]) {
      const res = shootAcrossNetAt(outsideZ, 1.3);
      expect(res.netHits, `z = ${outsideZ}`).toHaveLength(0);
      expect(res.flightHitsNet, `simulateFlight z = ${outsideZ}`).toBe(false);
      expect(res.crossedPositiveX, `passed z = ${outsideZ}`).toBe(true);
    }
  });
});
