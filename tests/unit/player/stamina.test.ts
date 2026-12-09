import { describe, expect, it } from 'vitest';
import {
  DT,
  PLAYER_ACCEL,
  PLAYER_MAX_SPEED,
  SPRINT_DRAIN_PER_S,
  SPRINT_SPEED_MULT,
  STAMINA_MAX,
  STAMINA_REGEN_PER_S,
  STAMINA_SPRINT_RESUME,
} from '@shared/config';
import { createMatchSim } from '@shared/match/matchSim';
import { phaseDurationTicks, serveWindupTicks } from '@shared/match/stateMachine';
import { createPlayerState, stepPlayer } from '@shared/player/playerSim';
import {
  DEFAULT_STAMINA_CONFIG,
  canPlayerSprint,
  resetStamina,
  sanitizeStamina,
  stepStamina,
} from '@shared/player/stamina';
import { drawFirstServer } from '@shared/rules/serve';
import { IDLE_INPUT_FRAME, type InputFrame } from '@shared/types';

function makeInput(partial: Partial<InputFrame> = {}): InputFrame {
  return { ...IDLE_INPUT_FRAME, ...partial };
}

function seedWithFirstServer(server: 0 | 1): number {
  for (let s = 1; s < 1000; s += 1) {
    if (drawFirstServer(s) === server) {
      return s;
    }
  }
  throw new Error('no seed found');
}

describe('Chạy nhanh và thể lực (GAME_SPEC §15.13)', () => {
  it('P8-U06 Chạy nhanh: sprint + tiến 1 s -> |v| = 6.0 m/s (±1%), tiêu SPRINT_DRAIN_PER_S/s, hết về 5.0, hồi STAMINA_REGEN_PER_S/s, trên không không tác dụng', () => {
    // 1. Grounded 1D sprint for 1 s (120 ticks)
    const p1 = createPlayerState(0, -7.5);
    const sprintFwd = makeInput({ moveX: 1, sprint: true });
    for (let t = 0; t < 120; t += 1) {
      stepPlayer(p1, sprintFwd, DT);
    }
    const expectedSprintSpeed = PLAYER_MAX_SPEED * SPRINT_SPEED_MULT; // 6.0 m/s
    expect(Math.abs(p1.vx)).toBeGreaterThanOrEqual(expectedSprintSpeed * 0.99);
    expect(Math.abs(p1.vx)).toBeLessThanOrEqual(expectedSprintSpeed * 1.01);
    expect(Math.abs(p1.vx)).toBeGreaterThanOrEqual(6.0 * 0.99);
    expect(Math.abs(p1.vx)).toBeLessThanOrEqual(6.0 * 1.01);
    expect(p1.stamina).toBeCloseTo(STAMINA_MAX - SPRINT_DRAIN_PER_S * 1.0, 6);

    // 2. Diagonal 2D sprint for 1 s (start at z = -2.5 so neither x nor z hits court bounds in 1 s)
    const pDiag = createPlayerState(0, -7.5);
    pDiag.z = -2.5;
    const sprintDiag = makeInput({ moveX: 1, moveZ: 1, sprint: true });
    for (let t = 0; t < 120; t += 1) {
      stepPlayer(pDiag, sprintDiag, DT);
    }
    const diagSpeed = Math.hypot(pDiag.vx, pDiag.vz);
    expect(diagSpeed).toBeGreaterThanOrEqual(expectedSprintSpeed * 0.99);
    expect(diagSpeed).toBeLessThanOrEqual(expectedSprintSpeed * 1.01);
    expect(diagSpeed).toBeGreaterThanOrEqual(6.0 * 0.99);
    expect(diagSpeed).toBeLessThanOrEqual(6.0 * 1.01);
    const headingDeg = (Math.atan2(pDiag.vz, pDiag.vx) * 180) / Math.PI;
    expect(Math.abs(headingDeg - 45)).toBeLessThanOrEqual(0.5);
    expect(pDiag.stamina).toBeCloseTo(STAMINA_MAX - SPRINT_DRAIN_PER_S * 1.0, 6);

    // 3. Exhaustion & hysteresis: drain full stamina (remaining 3 s = 360 ticks) -> locked at stamina = 0,
    //    then keeping sprint=true drops speed back to 5.0 m/s and regens until STAMINA_SPRINT_RESUME (0.2)
    const pExhaust = createPlayerState(0, -7.5);
    for (let t = 0; t < 480; t += 1) {
      stepPlayer(pExhaust, makeInput({ moveX: -1, sprint: true }), DT);
    }
    expect(pExhaust.stamina).toBe(0);
    expect(pExhaust.sprintLocked).toBe(true);

    // Step 120 ticks (1.0 s) while still holding sprint=true and moving back & forth inside bounds:
    // stamina recovers to 0.15 < 0.20, so speed must stay <= 5.0 m/s without flicker
    for (let t = 0; t < 120; t += 1) {
      const dir = t < 60 ? 1 : -1;
      stepPlayer(pExhaust, makeInput({ moveX: dir, sprint: true }), DT);
      expect(Math.hypot(pExhaust.vx, pExhaust.vz)).toBeLessThanOrEqual(PLAYER_MAX_SPEED + 1e-6);
    }
    expect(pExhaust.stamina).toBeCloseTo(STAMINA_REGEN_PER_S * 1.0, 6);
    expect(pExhaust.sprintLocked).toBe(true);
    expect(Math.hypot(pExhaust.vx, pExhaust.vz)).toBeGreaterThanOrEqual(PLAYER_MAX_SPEED * 0.99);
    expect(Math.hypot(pExhaust.vx, pExhaust.vz)).toBeLessThanOrEqual(PLAYER_MAX_SPEED * 1.01);

    // Step 39 more ticks (0.325 s) without sprint -> 0.19875 < 0.20 (still locked), then 1 tick -> 0.20 (unlocks)
    for (let t = 0; t < 39; t += 1) {
      stepPlayer(pExhaust, makeInput({ moveX: 0, sprint: false }), DT);
    }
    expect(pExhaust.stamina).toBeLessThan(STAMINA_SPRINT_RESUME);
    expect(pExhaust.sprintLocked).toBe(true);

    stepPlayer(pExhaust, makeInput({ moveX: 0, sprint: false }), DT);
    expect(pExhaust.stamina).toBeGreaterThanOrEqual(STAMINA_SPRINT_RESUME - 1e-9);
    expect(pExhaust.sprintLocked).toBe(false);

    // Now holding sprint + moveX = 1 immediately accelerates above 5.0 m/s
    for (let t = 0; t < 30; t += 1) {
      stepPlayer(pExhaust, makeInput({ moveX: 1, sprint: true }), DT);
    }
    expect(Math.hypot(pExhaust.vx, pExhaust.vz)).toBeGreaterThan(PLAYER_MAX_SPEED + 0.2);

    // 4. Releasing sprint regenerates at STAMINA_REGEN_PER_S/s and clamps at 1.0
    const pRegen = createPlayerState(0, -5.0);
    pRegen.stamina = 0.5;
    for (let t = 0; t < 120; t += 1) {
      stepPlayer(pRegen, makeInput({ moveX: 1, sprint: false }), DT);
    }
    expect(pRegen.stamina).toBeCloseTo(0.5 + STAMINA_REGEN_PER_S * 1.0, 6);

    // 5. Holding sprint while stationary does NOT drain stamina
    const pStill = createPlayerState(0, -5.0);
    pStill.stamina = 0.6;
    for (let t = 0; t < 120; t += 1) {
      stepPlayer(pStill, makeInput({ moveX: 0, moveZ: 0, sprint: true }), DT);
    }
    expect(pStill.stamina).toBeCloseTo(0.6 + STAMINA_REGEN_PER_S * 1.0, 6);

    // 6. Airborne sprint has no effect (speed capped at 5.0 m/s, no drain)
    const pAir = createPlayerState(0, -6.0);
    stepPlayer(pAir, makeInput({ jump: true, moveX: 1, sprint: true }), DT);
    expect(pAir.grounded).toBe(false);
    expect(pAir.stamina).toBe(STAMINA_MAX);
    // Air acceleration must stay 0.5 * PLAYER_ACCEL and not exceed PLAYER_MAX_SPEED
    for (let t = 0; t < 20; t += 1) {
      stepPlayer(pAir, makeInput({ moveX: 1, sprint: true }), DT);
    }
    expect(pAir.vx).toBeCloseTo(PLAYER_ACCEL * 0.5 * 21 * DT, 5);
    expect(pAir.vx).toBeLessThanOrEqual(PLAYER_MAX_SPEED);
    expect(pAir.stamina).toBe(STAMINA_MAX);
  });

  it('P8-U07 Thể lực bền và tất định: luôn trong [0, 1], không NaN, tất định, hồi đầy ở SERVE_SETUP, giữ nguyên chạy thường', () => {
    // 1. Bounds & NaN safety
    const st = { stamina: Number.NaN, sprintLocked: true };
    sanitizeStamina(st, DEFAULT_STAMINA_CONFIG);
    expect(st.stamina).toBe(STAMINA_MAX);
    expect(st.sprintLocked).toBe(false);

    st.stamina = -0.5;
    sanitizeStamina(st, DEFAULT_STAMINA_CONFIG);
    expect(st.stamina).toBe(0);
    expect(st.sprintLocked).toBe(true);
    expect(canPlayerSprint(st, true, true, true)).toBe(false);

    st.stamina = 5.0;
    sanitizeStamina(st, DEFAULT_STAMINA_CONFIG);
    expect(st.stamina).toBe(STAMINA_MAX);
    expect(st.sprintLocked).toBe(false);
    expect(canPlayerSprint(st, true, true, true)).toBe(true);

    resetStamina(st, DEFAULT_STAMINA_CONFIG);
    expect(st.stamina).toBe(STAMINA_MAX);
    expect(st.sprintLocked).toBe(false);
    expect(stepStamina(st, true, true, true, -1)).toBe(1);

    // 2. Long alternating run determinism
    const runSequence = (): ReturnType<typeof createPlayerState> => {
      const p = createPlayerState(0, -4.0);
      for (let t = 0; t < 2000; t += 1) {
        const sprint = t % 170 < 95;
        const moveX = t % 80 < 40 ? 1 : -1;
        const moveZ = t % 60 < 30 ? 0.6 : -0.6;
        const jump = t % 150 === 0;
        stepPlayer(p, makeInput({ moveX, moveZ, jump, sprint }), DT);
        expect(Number.isFinite(p.stamina)).toBe(true);
        expect(p.stamina).toBeGreaterThanOrEqual(0);
        expect(p.stamina).toBeLessThanOrEqual(STAMINA_MAX);
      }
      return p;
    };

    const runA = runSequence();
    const runB = runSequence();
    expect(runA).toEqual(runB);

    // 3. SERVE_SETUP resets stamina to full
    const seed = seedWithFirstServer(0);
    const sim = createMatchSim({ mode: 'local', pointsToWin: 5, gamesToWin: 1, seed });
    sim.startMatch();
    const toAwaitServe = phaseDurationTicks('MATCH_INTRO', DT) + phaseDurationTicks('SERVE_SETUP', DT);
    for (let i = 0; i < toAwaitServe; i += 1) {
      sim.step([IDLE_INPUT_FRAME, IDLE_INPUT_FRAME]);
    }
    sim.step([makeInput({ swing: 'high' }), IDLE_INPUT_FRAME]);
    const windup = serveWindupTicks(DT);
    for (let i = 0; i < windup; i += 1) {
      sim.step([IDLE_INPUT_FRAME, IDLE_INPUT_FRAME]);
    }
    expect(sim.state.phase).toBe('RALLY');
    for (let i = 0; i < 120; i += 1) {
      sim.step([makeInput({ moveX: -1, sprint: true }), makeInput({ moveX: 1, sprint: true })]);
    }
    expect(sim.state.rally.players[0].stamina).toBeLessThan(0.8);
    expect(sim.state.rally.players[1].stamina).toBeLessThan(0.8);

    sim.forceLanding(3.0, 0);
    sim.step([IDLE_INPUT_FRAME, IDLE_INPUT_FRAME]);
    expect(sim.state.phase).toBe('POINT_END');
    const pointEndTicks = phaseDurationTicks('POINT_END', DT);
    for (let i = 0; i < pointEndTicks; i += 1) {
      sim.step([IDLE_INPUT_FRAME, IDLE_INPUT_FRAME]);
    }
    expect(sim.state.phase).toBe('SERVE_SETUP');
    expect(sim.state.rally.players[0].stamina).toBe(STAMINA_MAX);
    expect(sim.state.rally.players[1].stamina).toBe(STAMINA_MAX);
    expect(sim.state.rally.players[0].sprintLocked).toBe(false);
    expect(sim.state.rally.players[1].sprintLocked).toBe(false);

    // 4. Non-sprint regression: exact 5.0 m/s cap in 1D and 2D
    const normalP = createPlayerState(0, -6.0);
    for (let i = 0; i < 120; i += 1) {
      stepPlayer(normalP, makeInput({ moveX: 1, sprint: false }), DT);
    }
    expect(normalP.vx).toBeCloseTo(PLAYER_MAX_SPEED, 6);
    expect(normalP.stamina).toBe(STAMINA_MAX);
  });
});
