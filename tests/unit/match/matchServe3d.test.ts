import { describe, expect, it } from 'vitest';
import { SERVER_MAX_ABS_X, SERVER_MAX_ABS_Z, SERVER_MIN_ABS_X, SERVER_Z } from '@shared/config';
import { serviceCourtSide } from '@shared/rules/serve';
import {
  holdPair,
  playPointWonBy,
  pressPair,
  startedMatch,
  stepN,
  stepUntilPhase,
} from './matchTestUtils';

describe('Vị trí giao/nhận 3D trong ô giao cầu chéo (GAME_SPEC §15.9)', () => {
  it('P7-U16 Vị trí giao/nhận 3D: sau SERVE_SETUP ở (∓2.6, z theo ô) và (±3.0, z chéo) |z| = 0.8 m; người giao kẹp trong ô của mình', () => {
    expect(SERVER_Z).toBe(0.8);
    expect(SERVER_MAX_ABS_Z).toBe(2.59);

    // 1. P1 giao điểm chẵn (0-0): serverSide = +1 (z > 0), P2 nhận ở z = -0.8
    const sim = startedMatch(0);
    stepUntilPhase(sim, 'SERVE_SETUP');
    expect(sim.state.rally.players[0].x).toBe(-2.6);
    expect(sim.state.rally.players[0].z).toBe(SERVER_Z);
    expect(sim.state.rally.players[1].x).toBe(3.0);
    expect(sim.state.rally.players[1].z).toBe(-SERVER_Z);

    stepUntilPhase(sim, 'AWAIT_SERVE');
    // Người giao không vượt vạch giữa z = 0 và không vượt biên dọc 2.59 m
    stepN(sim, 240, holdPair(0, 0, false, -1));
    expect(sim.state.rally.players[0].z).toBe(0);
    expect(sim.state.rally.players[0].vz).toBe(0);

    stepN(sim, 240, holdPair(0, 0, false, 1));
    expect(sim.state.rally.players[0].z).toBe(SERVER_MAX_ABS_Z);
    expect(sim.state.rally.players[0].vz).toBe(0);

    // X vẫn kẹp trong [1.98, 6.7] và không nhảy được
    stepN(sim, 120, holdPair(0, 1, true, 0));
    expect(sim.state.rally.players[0].x).toBe(-SERVER_MIN_ABS_X);
    expect(sim.state.rally.players[0].y).toBe(0);
    stepN(sim, 600, holdPair(0, -1, false, 0));
    expect(sim.state.rally.players[0].x).toBe(-SERVER_MAX_ABS_X);

    // Điểm lẻ của P1 (1-0): P1 thắng 1 điểm -> điểm lẻ 1, ô trái (serverSide = -1, z = -0.8), P2 ở z = +0.8
    playPointWonBy(sim, 0);
    stepUntilPhase(sim, 'SERVE_SETUP');
    expect(sim.state.score).toEqual([1, 0]);
    expect(serviceCourtSide(0, 1)).toBe(-1);
    expect(sim.state.rally.players[0].x).toBe(-2.6);
    expect(sim.state.rally.players[0].z).toBe(-SERVER_Z);
    expect(sim.state.rally.players[1].x).toBe(3.0);
    expect(sim.state.rally.players[1].z).toBe(SERVER_Z);

    stepUntilPhase(sim, 'AWAIT_SERVE');
    stepN(sim, 240, holdPair(0, 0, false, 1));
    expect(sim.state.rally.players[0].z).toBe(0);
    stepN(sim, 240, holdPair(0, 0, false, -1));
    expect(sim.state.rally.players[0].z).toBe(-SERVER_MAX_ABS_Z);

    // Quả giao thật rơi vào ô chéo z > 0 nếu aimSide = 0
    sim.step(pressPair(0, 'soft'));
    stepUntilPhase(sim, 'RALLY');
    stepUntilPhase(sim, 'POINT_END', 600);
    expect(sim.state.rally.shuttle.pos.z).toBeGreaterThan(0);

    // 2. P2 giao điểm chẵn (0-0): P2 ở (2.6, -0.8), P1 ở (-3.0, +0.8)
    const p2Sim = startedMatch(1);
    stepUntilPhase(p2Sim, 'SERVE_SETUP');
    expect(p2Sim.state.rally.players[1].x).toBe(2.6);
    expect(p2Sim.state.rally.players[1].z).toBe(-SERVER_Z);
    expect(p2Sim.state.rally.players[0].x).toBe(-3.0);
    expect(p2Sim.state.rally.players[0].z).toBe(SERVER_Z);
  });
});
