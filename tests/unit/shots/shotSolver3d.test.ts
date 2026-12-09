import { describe, expect, it } from 'vitest';
import {
  COURT_HALF_LENGTH,
  COURT_HALF_WIDTH_SINGLES,
  MIN_NET_CLEARANCE_POWER,
  NET_HEIGHT_CENTER,
  SHOT_PARAMS,
} from '@shared/config';
import { simulateFlight } from '@shared/physics/flight';
import { solveShot } from '@shared/shots/shotSolver';

describe('Bộ giải cú đánh 3D (GAME_SPEC §15.6)', () => {
  it('P7-U07 Solver 3D CLEAR: (-5.0, 2.6, 0) đích (6.0, z 2.0) rơi trong 5 cm, tốc độ > ca thẳng; z = 0 trùng P3-U06 từng bit', () => {
    const contact = { x: -5.0, y: 2.6, z: 0 };
    const params = SHOT_PARAMS.CLEAR;

    const straight = solveShot({
      shot: 'CLEAR',
      contact,
      facing: 1,
      targetDepth: 6.0,
      targetSide: 0,
      params,
      assist: false,
    });
    expect(straight.solved).toBe(true);
    expect(straight.speed).toBeGreaterThanOrEqual(46.6);
    expect(straight.speed).toBeLessThanOrEqual(47.2);
    expect(straight.v0.z).toBe(0);

    // Gọi không truyền targetSide/vt phải trùng từng bit với z = 0
    const implicitZero = solveShot({
      shot: 'CLEAR',
      contact,
      facing: 1,
      targetDepth: 6.0,
      params,
      assist: false,
    });
    expect(implicitZero.v0.x).toBe(straight.v0.x);
    expect(implicitZero.v0.y).toBe(straight.v0.y);
    expect(implicitZero.v0.z).toBe(straight.v0.z);
    expect(implicitZero.speed).toBe(straight.speed);
    expect(implicitZero.elevationDeg).toBe(straight.elevationDeg);

    // Đường chéo tới (6.0, z = 2.0)
    const diag = solveShot({
      shot: 'CLEAR',
      contact,
      facing: 1,
      targetDepth: 6.0,
      targetSide: 2.0,
      params,
      assist: false,
    });
    expect(diag.solved).toBe(true);
    expect(diag.speed).toBeGreaterThan(straight.speed);
    expect(diag.flight.land).not.toBeNull();
    if (diag.flight.land) {
      expect(Math.hypot(diag.flight.land.x - 6.0, diag.flight.land.z - 2.0)).toBeLessThanOrEqual(
        0.05,
      );
    }
    const sim = simulateFlight(contact, diag.v0, { collideNet: true });
    expect(sim.land).not.toBeNull();
    if (sim.land) {
      expect(Math.hypot(sim.land.x - 6.0, sim.land.z - 2.0)).toBeLessThanOrEqual(0.05);
    }

    // Hỗ trợ VT của cầu đang chơi (chuẩn bị Phase 10)
    const plasticVt = 6.12;
    const plasticSol = solveShot({
      shot: 'CLEAR',
      contact,
      facing: 1,
      targetDepth: 6.0,
      targetSide: 1.5,
      params,
      assist: false,
      vt: plasticVt,
    });
    expect(plasticSol.solved).toBe(true);
    expect(plasticSol.speed).not.toBe(diag.speed);
    const plasticSim = simulateFlight(contact, plasticSol.v0, {
      collideNet: false,
      vt: plasticVt,
    });
    expect(plasticSim.land).not.toBeNull();
    if (plasticSim.land) {
      expect(Math.hypot(plasticSim.land.x - 6.0, plasticSim.land.z - 1.5)).toBeLessThanOrEqual(
        0.05,
      );
    }
  });

  it('P7-U08 Solver 3D + lưới: SMASH 60 m/s từ (-4.0, 2.7, -1.5) đích (3.0, z 1.5) -> adjusted=true, qua lưới x=0 >= 1.624 m, trong sân đơn', () => {
    const contact = { x: -4.0, y: 2.7, z: -1.5 };
    const solution = solveShot({
      shot: 'SMASH',
      contact,
      facing: 1,
      targetDepth: 3.0,
      targetSide: 1.5,
      params: SHOT_PARAMS.SMASH,
      assist: true,
    });

    expect(solution.solved).toBe(true);
    expect(solution.adjusted).toBe(true);
    expect(solution.flight.netCross).not.toBeNull();
    expect(solution.flight.netCross!.y).toBeGreaterThanOrEqual(
      NET_HEIGHT_CENTER + MIN_NET_CLEARANCE_POWER,
    );
    expect(solution.flight.netCross!.y).toBeGreaterThanOrEqual(1.624 - 1e-6);

    const sim = simulateFlight(contact, solution.v0, { collideNet: true });
    expect(sim.hitsNet).toBe(false);
    expect(sim.land).not.toBeNull();
    if (sim.land) {
      expect(Math.abs(sim.land.x)).toBeLessThanOrEqual(COURT_HALF_LENGTH);
      expect(Math.abs(sim.land.z)).toBeLessThanOrEqual(COURT_HALF_WIDTH_SINGLES);
    }
  });

  it('P7-U09 TWO_POINT chéo: NET_SHOT từ (-0.5, 1.2, 0.8) clearance 0.08 đích (0.5, z -0.8) -> qua lưới [1.584, 1.624], rơi trong 5 cm', () => {
    const contact = { x: -0.5, y: 1.2, z: 0.8 };
    const solution = solveShot({
      shot: 'NET_SHOT',
      contact,
      facing: 1,
      targetDepth: 0.5,
      targetSide: -0.8,
      params: SHOT_PARAMS.NET_SHOT,
      assist: true,
    });

    expect(solution.solved).toBe(true);
    expect(solution.flight.netCross).not.toBeNull();
    expect(solution.flight.netCross!.y).toBeGreaterThanOrEqual(1.584);
    expect(solution.flight.netCross!.y).toBeLessThanOrEqual(1.624);

    const sim = simulateFlight(contact, solution.v0, { collideNet: true });
    expect(sim.hitsNet).toBe(false);
    expect(sim.land).not.toBeNull();
    if (sim.land) {
      expect(Math.hypot(sim.land.x - 0.5, sim.land.z - -0.8)).toBeLessThanOrEqual(0.05);
    }
  });
});
