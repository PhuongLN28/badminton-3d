import { describe, expect, it } from 'vitest';
import { createBotController } from '@shared/ai/bot';
import {
  estimateTravelTimeS,
  estimateTravelTimeWithSprintS,
  predictIntercepts,
  selectCandidate,
  standXForCandidate,
} from '@shared/ai/predictor';
import type { BotObservation } from '@shared/ai/types';
import {
  AI_DIFFICULTY_PARAMS,
  DEFAULT_RNG_SEED,
  DT,
  SHOT_PARAMS,
  STAMINA_MAX,
} from '@shared/config';
import { createRallyState, setRallyPlayerPos, spawnRallyShuttle, stepRally } from '@shared/match/rallySim';
import { solveShot } from '@shared/shots/shotSolver';
import { IDLE_INPUT_FRAME, type PlayerIndex, type SimEvent } from '@shared/types';

function makeObs(
  rally: ReturnType<typeof createRallyState>,
  player: PlayerIndex,
  events: readonly SimEvent[],
): BotObservation {
  const opp: PlayerIndex = player === 0 ? 1 : 0;
  const selfP = rally.players[player];
  const oppP = rally.players[opp];
  const sh = rally.shuttle;
  return {
    tick: rally.tick,
    stepDtS: DT,
    phase: 'RALLY',
    server: 0,
    self: {
      x: selfP.x,
      y: selfP.y,
      z: selfP.z,
      vx: selfP.vx,
      vy: selfP.vy,
      vz: selfP.vz,
      facing: selfP.facing,
      grounded: selfP.grounded,
      swingState: selfP.swingState,
      stamina: selfP.stamina,
    },
    opponent: {
      x: oppP.x,
      y: oppP.y,
      z: oppP.z,
      vx: oppP.vx,
      vy: oppP.vy,
      vz: oppP.vz,
      facing: oppP.facing,
      grounded: oppP.grounded,
      swingState: oppP.swingState,
      stamina: oppP.stamina,
    },
    shuttle: {
      x: sh.pos.x,
      y: sh.pos.y,
      z: sh.pos.z,
      vx: sh.vel.x,
      vy: sh.vel.y,
      vz: sh.vel.z,
      state: sh.state,
    },
    score: { points: [0, 0], games: [0, 0] },
    events,
  };
}

describe('AI Sprint (Phase 8, GAME_SPEC §15.10 & §15.13)', () => {
  it('P8-U11 Bot chạy nhanh: Clear sâu tới góc xa -> bot Khó bật sprint và tới kịp; bot Dễ không bao giờ bật sprint', () => {
    // 1. Travel time estimator & candidate selection with sprint
    const normalTravel = estimateTravelTimeS(1.6, 5.8, 1.0, -2.2, 2.2);
    const sprintTravel = estimateTravelTimeWithSprintS(1.6, 5.8, 1.0, -2.2, 2.2, 1.0, true);
    expect(sprintTravel).toBeLessThan(normalTravel);
    expect(estimateTravelTimeWithSprintS(1.6, 5.8, 1.0, -2.2, 2.2, 1.0, false)).toBe(normalTravel);

    // Candidate whose tContact falls strictly between sprintTravel and normalTravel
    const midWindowT = (sprintTravel + normalTravel) * 0.5 + 0.15;
    const tightCandidate = [
      { kind: 'mid' as const, t: midWindowT, x: 5.35, y: 1.4, z: 2.2, tContact: midWindowT, jump: false },
    ];
    const hardParams = AI_DIFFICULTY_PARAMS.hard;
    expect(hardParams.canSprint).toBe(true);
    expect(AI_DIFFICULTY_PARAMS.normal.canSprint).toBe(true);
    expect(AI_DIFFICULTY_PARAMS.easy.canSprint).toBe(false);

    const pickWithStamina = selectCandidate(tightCandidate, 1.6, -1, 0, hardParams, false, -2.2, 1.0);
    expect(pickWithStamina?.kind).toBe('mid');

    // 2. Deep crosscourt CLEAR to far corner (x ~ 5.8, z ~ 2.2) from (-2.5, 2.5, -2.0)
    //    starting P2 at (1.8, -1.9) (~5.6 m away) so normal speed is late but sprint reaches stand point
    const clearParams = SHOT_PARAMS.CLEAR;
    const sol = solveShot({
      shot: 'CLEAR',
      contact: { x: -2.5, y: 2.5, z: -2.0 },
      facing: 1,
      targetDepth: 5.8,
      targetSide: 2.2,
      params: {
        solveMode: 'FIXED_ELEV',
        elevationDeg: 35,
        defaultDepth: clearParams.defaultDepth,
        depthRange: clearParams.depthRange,
        minNetClearance: clearParams.minNetClearance,
        aimDeltaM: clearParams.aimDeltaM,
      },
      assist: true,
    });
    expect(sol.solved).toBe(true);

    // Check predicted flight timing
    const probePred = predictIntercepts(
      {
        x: -2.5,
        y: 2.5,
        z: -2.0,
        vx: sol.v0.x,
        vy: sol.v0.y,
        vz: sol.v0.z,
        state: 'flying',
      },
      -1,
    );
    const farCand = probePred.candidates.find((c) => !c.jump && c.kind !== 'overhead') ?? probePred.candidates[0];
    expect(farCand).toBeDefined();

    // Run Hard bot from opposite near corner (1.8, -1.9)
    const hardRally = createRallyState(DEFAULT_RNG_SEED);
    setRallyPlayerPos(hardRally, 0, -2.5, -2.0);
    setRallyPlayerPos(hardRally, 1, 1.8, -1.9);
    spawnRallyShuttle(hardRally, { x: -2.5, y: 2.5, z: -2.0 }, sol.v0);

    const hardBot = createBotController(1, 'hard', DEFAULT_RNG_SEED);
    let hardEvents: readonly SimEvent[] = [
      {
        type: 'hit',
        tick: 0,
        hitter: 0,
        shot: 'CLEAR',
        swing: 'overhead',
        timing: 'PERFECT',
        contact: { x: -2.5, y: 2.5, z: -2.0 },
        v0: sol.v0,
        speedKmh: 0,
        targetDepth: 5.8,
        adjusted: false,
        timingOffsetS: 0,
      },
    ];
    let hardSprintTicks = 0;
    let hardHit = false;
    let minStandDist = Infinity;
    let minHardStamina = STAMINA_MAX;

    for (let t = 0; t < 360; t += 1) {
      const p2Input = hardBot.update(makeObs(hardRally, 1, hardEvents));
      if (p2Input.sprint) {
        hardSprintTicks += 1;
      }
      const plan = hardBot.getDebugPlan();
      if (plan.state === 'INTERCEPT' && plan.standX !== null && plan.standZ !== null) {
        const d = Math.hypot(hardRally.players[1].x - plan.standX, hardRally.players[1].z - plan.standZ);
        if (d < minStandDist) {
          minStandDist = d;
        }
      }
      hardEvents = stepRally(hardRally, [IDLE_INPUT_FRAME, p2Input], DT);
      if (hardRally.players[1].stamina < minHardStamina) {
        minHardStamina = hardRally.players[1].stamina;
      }
      if (hardEvents.some((ev) => ev.type === 'hit' && ev.hitter === 1)) {
        hardHit = true;
        break;
      }
      if (hardRally.shuttle.state === 'grounded') {
        break;
      }
    }

    expect(hardSprintTicks).toBeGreaterThan(10);
    expect(minHardStamina).toBeLessThan(STAMINA_MAX);
    expect(minStandDist).toBeLessThanOrEqual(0.3);
    expect(hardHit).toBe(true);

    // Run Normal bot on the same deep corner ball -> also sprints
    const normalRally = createRallyState(DEFAULT_RNG_SEED);
    setRallyPlayerPos(normalRally, 0, -2.5, -2.0);
    setRallyPlayerPos(normalRally, 1, 1.8, -1.9);
    spawnRallyShuttle(normalRally, { x: -2.5, y: 2.5, z: -2.0 }, sol.v0);
    const normalBot = createBotController(1, 'normal', DEFAULT_RNG_SEED);
    let normalEvents: readonly SimEvent[] = [
      {
        type: 'hit',
        tick: 0,
        hitter: 0,
        shot: 'CLEAR',
        swing: 'overhead',
        timing: 'PERFECT',
        contact: { x: -2.5, y: 2.5, z: -2.0 },
        v0: sol.v0,
        speedKmh: 0,
        targetDepth: 5.8,
        adjusted: false,
        timingOffsetS: 0,
      },
    ];
    let normalSprintTicks = 0;
    for (let t = 0; t < 240; t += 1) {
      const p2Input = normalBot.update(makeObs(normalRally, 1, normalEvents));
      if (p2Input.sprint) {
        normalSprintTicks += 1;
      }
      normalEvents = stepRally(normalRally, [IDLE_INPUT_FRAME, p2Input], DT);
      if (normalEvents.some((ev) => ev.type === 'hit' && ev.hitter === 1) || normalRally.shuttle.state === 'grounded') {
        break;
      }
    }
    expect(normalSprintTicks).toBeGreaterThan(0);

    // Run Easy bot on the same shot -> NEVER sprints
    const easyRally = createRallyState(DEFAULT_RNG_SEED);
    setRallyPlayerPos(easyRally, 0, -2.5, -2.0);
    setRallyPlayerPos(easyRally, 1, 1.8, -1.9);
    spawnRallyShuttle(easyRally, { x: -2.5, y: 2.5, z: -2.0 }, sol.v0);
    const easyBot = createBotController(1, 'easy', DEFAULT_RNG_SEED);
    let easyEvents: readonly SimEvent[] = [
      {
        type: 'hit',
        tick: 0,
        hitter: 0,
        shot: 'CLEAR',
        swing: 'overhead',
        timing: 'PERFECT',
        contact: { x: -2.5, y: 2.5, z: -2.0 },
        v0: sol.v0,
        speedKmh: 0,
        targetDepth: 5.8,
        adjusted: false,
        timingOffsetS: 0,
      },
    ];
    let easySprintTicks = 0;
    for (let t = 0; t < 300; t += 1) {
      const p2Input = easyBot.update(makeObs(easyRally, 1, easyEvents));
      if (p2Input.sprint) {
        easySprintTicks += 1;
      }
      easyEvents = stepRally(easyRally, [IDLE_INPUT_FRAME, p2Input], DT);
      if (easyRally.shuttle.state === 'grounded') {
        break;
      }
    }
    expect(easySprintTicks).toBe(0);
    expect(easyRally.players[1].stamina).toBe(STAMINA_MAX);

    // Keep standXForCandidate used cleanly if needed
    expect(standXForCandidate(5.5, 'mid', -1)).toBeGreaterThan(0);
  });

  it('P8-U11 đối chứng: Clear 45° sâu tới góc xa -> Khó bật sprint kịp đứng điểm đánh và đỡ cầu, tắt sprint thì trễ và cầu rơi sàn; Dễ không sprint', () => {
    const contact = { x: -0.4, y: 2.8, z: 0 };
    const sol = solveShot({
      shot: 'CLEAR',
      contact,
      facing: 1,
      targetDepth: 6.6,
      targetSide: 2.5,
      params: SHOT_PARAMS.CLEAR,
      assist: true,
    });
    expect(sol.solved).toBe(true);

    const runCornerClear = (
      difficulty: 'hard' | 'easy',
      allowSprint: boolean,
    ): {
      sprintTicks: number;
      hit: boolean;
      grounded: boolean;
      arrivedTick: number;
      minStandDist: number;
      minStamina: number;
    } => {
      const rally = createRallyState(DEFAULT_RNG_SEED);
      setRallyPlayerPos(rally, 0, contact.x, contact.z);
      setRallyPlayerPos(rally, 1, 0.4, -2.8);
      spawnRallyShuttle(rally, contact, sol.v0);
      const bot = createBotController(1, difficulty, DEFAULT_RNG_SEED);
      let events: readonly SimEvent[] = [
        {
          type: 'hit',
          tick: 0,
          hitter: 0,
          shot: 'CLEAR',
          swing: 'overhead',
          timing: 'PERFECT',
          contact,
          v0: sol.v0,
          speedKmh: 0,
          targetDepth: 6.6,
          adjusted: false,
          timingOffsetS: 0,
        },
      ];
      let sprintTicks = 0;
      let hit = false;
      let arrivedTick = -1;
      let minStandDist = Infinity;
      let minStamina = STAMINA_MAX;

      for (let t = 0; t < 400; t += 1) {
        const p2Input = bot.update(makeObs(rally, 1, events));
        if (p2Input.sprint) {
          sprintTicks += 1;
        }
        const plan = bot.getDebugPlan();
        if (plan.state === 'INTERCEPT' && plan.standX !== null && plan.standZ !== null) {
          const d = Math.hypot(rally.players[1].x - plan.standX, rally.players[1].z - plan.standZ);
          if (d < minStandDist) {
            minStandDist = d;
          }
          if (arrivedTick < 0 && d <= 0.3) {
            arrivedTick = t;
          }
        }
        const simInput = allowSprint ? p2Input : { ...p2Input, sprint: false };
        events = stepRally(rally, [IDLE_INPUT_FRAME, simInput], DT);
        if (rally.players[1].stamina < minStamina) {
          minStamina = rally.players[1].stamina;
        }
        if (events.some((ev) => ev.type === 'hit' && ev.hitter === 1)) {
          hit = true;
          break;
        }
        if (rally.shuttle.state === 'grounded') {
          break;
        }
      }
      return {
        sprintTicks,
        hit,
        grounded: rally.shuttle.state === 'grounded',
        arrivedTick,
        minStandDist,
        minStamina,
      };
    };

    const withSprint = runCornerClear('hard', true);
    expect(withSprint.sprintTicks).toBeGreaterThan(10);
    expect(withSprint.minStamina).toBeLessThan(STAMINA_MAX);
    expect(withSprint.arrivedTick).toBeGreaterThanOrEqual(0);
    expect(withSprint.minStandDist).toBeLessThanOrEqual(0.3);
    expect(withSprint.hit).toBe(true);
    expect(withSprint.grounded).toBe(false);

    // Paired control case: stripping sprint causes the bot to miss the stand point and drop the shuttle
    const withoutSprint = runCornerClear('hard', false);
    expect(withoutSprint.arrivedTick).toBe(-1);
    expect(withoutSprint.minStandDist).toBeGreaterThan(0.3);
    expect(withoutSprint.hit).toBe(false);
    expect(withoutSprint.grounded).toBe(true);

    // Easy bot still never sprints on the 45° clear
    const easyRun = runCornerClear('easy', true);
    expect(easyRun.sprintTicks).toBe(0);
    expect(easyRun.minStamina).toBe(STAMINA_MAX);
  });
});
