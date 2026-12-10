import { describe, expect, it } from 'vitest';
import {
  GRAVITY,
  SHUTTLE_PLASTIC_VT_MULT,
  SHUTTLE_TERMINAL_VELOCITY,
  SHUTTLE_VT_FEATHER,
  SHUTTLE_VT_PLASTIC,
} from '@shared/config';
import { simulateFlight } from '@shared/physics/flight';
import {
  DEFAULT_PHYSICS_CONFIG,
  createShuttleScratch,
  createShuttleState,
  shuttleVtForType,
  spawnShuttleState,
  stepShuttle,
} from '@shared/physics/shuttle';
import { solveShot } from '@shared/shots/shotSolver';
import { getShotParams } from '@shared/shots/shotTypes';

describe('Cầu Nhựa Vàng và hai loại cầu (GAME_SPEC §15.18)', () => {
  it('P10-U05 Cầu Nhựa Vàng: VT = 6.12 m/s, rơi tự do 3 s khớp VT*tanh(g*t/VT) (±0.5%), solver CLEAR rơi trong 5 cm', () => {
    expect(SHUTTLE_VT_FEATHER).toBe(SHUTTLE_TERMINAL_VELOCITY);
    expect(SHUTTLE_VT_PLASTIC).toBeCloseTo(SHUTTLE_TERMINAL_VELOCITY * SHUTTLE_PLASTIC_VT_MULT, 12);
    expect(SHUTTLE_VT_PLASTIC).toBeCloseTo(6.12, 12);
    expect(shuttleVtForType('feather')).toBe(6.8);
    expect(shuttleVtForType('plastic')).toBeCloseTo(6.12, 12);

    // 1. Free-fall from rest for 3 s (360 ticks @ 120 Hz)
    const vt = shuttleVtForType('plastic');
    const cfg = { ...DEFAULT_PHYSICS_CONFIG, vt, collideNet: false };
    const shuttle = spawnShuttleState(
      createShuttleState(),
      { x: 0, y: 50, z: 0 },
      { x: 0, y: 0, z: 0 },
      cfg,
    );
    const scratch = createShuttleScratch();
    const dt = 1 / 120;
    for (let t = 0; t < 360; t += 1) {
      stepShuttle(shuttle, dt, cfg, scratch, t + 1);
    }
    const analyticalVy = -vt * Math.tanh((GRAVITY * 3.0) / vt);
    const relErr = Math.abs(shuttle.vel.y - analyticalVy) / Math.abs(analyticalVy);
    expect(relErr).toBeLessThanOrEqual(0.005);

    // 2. Solver CLEAR from (-5.0, 2.6, 0) targeting depth 6.0 with plastic VT
    const contact = { x: -5.0, y: 2.6, z: 0 };
    const sol = solveShot({
      shot: 'CLEAR',
      contact,
      facing: 1,
      targetDepth: 6.0,
      targetSide: 0,
      params: getShotParams('CLEAR'),
      assist: true,
      dtS: dt,
      vt,
    });
    expect(sol.solved).toBe(true);

    const replay = simulateFlight(contact, sol.v0, { collideNet: false, dt, vt });
    expect(replay.landed).toBe(true);
    expect(replay.land).not.toBeNull();
    expect(Math.abs((replay.land?.x ?? 0) - 6.0)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(replay.land?.z ?? 0)).toBeLessThanOrEqual(0.05);

    // Control: plastic shuttle flies slower/shorter if solved with feather VT and replayed with plastic VT
    const featherSol = solveShot({
      shot: 'CLEAR',
      contact,
      facing: 1,
      targetDepth: 6.0,
      targetSide: 0,
      params: getShotParams('CLEAR'),
      assist: true,
      dtS: dt,
      vt: SHUTTLE_VT_FEATHER,
    });
    const mismatchReplay = simulateFlight(contact, featherSol.v0, { collideNet: false, dt, vt });
    expect(Math.abs((mismatchReplay.land?.x ?? 0) - 6.0)).toBeGreaterThan(0.15);
  });
});
