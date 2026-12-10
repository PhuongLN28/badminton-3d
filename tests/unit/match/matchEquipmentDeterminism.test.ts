import { describe, expect, it } from 'vitest';
import { createMatchSim } from '@shared/match/matchSim';
import { createRng } from '@shared/math/rng';
import type { Equipment, InputFrame, MatchConfig, SimEvent } from '@shared/types';

function runMatchWithInputs(
  cfg: Partial<MatchConfig>,
  inputSeed: number,
  ticks: number,
): { events: SimEvent[]; finalState: unknown } {
  const sim = createMatchSim(cfg);
  sim.startMatch();
  const rng = createRng(inputSeed);
  const events: SimEvent[] = [];

  for (let t = 0; t < ticks; t += 1) {
    const mkInput = (): InputFrame => ({
      moveX: rng.next() * 2 - 1,
      moveZ: rng.next() * 2 - 1,
      jump: rng.next() < 0.12,
      swing: rng.next() < 0.08 ? (rng.next() < 0.6 ? 'high' : 'soft') : null,
      aim: rng.next() < 0.33 ? -1 : rng.next() < 0.5 ? 0 : 1,
      aimSide: rng.next() < 0.33 ? -1 : rng.next() < 0.5 ? 0 : 1,
      sprint: rng.next() < 0.4,
    });
    const tickEvents = sim.step([mkInput(), mkInput()]);
    for (const ev of tickEvents) {
      events.push(structuredClone(ev));
    }
  }

  return {
    events,
    finalState: {
      tick: sim.state.rally.tick,
      phase: sim.state.phase,
      score: [...sim.state.score],
      games: [...sim.state.games],
      players: sim.state.rally.players.map((p) => ({
        x: p.x,
        y: p.y,
        z: p.z,
        vx: p.vx,
        vy: p.vy,
        vz: p.vz,
        stamina: p.stamina,
        stats: p.stats,
        equipment: p.equipment,
      })),
      shuttle: {
        pos: { ...sim.state.rally.shuttle.pos },
        vel: { ...sim.state.rally.shuttle.vel },
        state: sim.state.rally.shuttle.state,
        type: sim.state.rally.shuttle.type,
      },
    },
  };
}

describe('Tất định theo nhân vật và trang bị (P10-U09)', () => {
  it('P10-U09 Tất định: cùng seed, nhân vật, trang bị và input → cùng chuỗi sự kiện và state cuối', () => {
    const eqA: [Equipment, Equipment] = [
      { racket: 'thunder', shoe: 'jump_shoes', headband: 'endurance_band' },
      { racket: 'feather_light', shoe: 'speed_shoes', headband: null },
    ];
    const eqB: [Equipment, Equipment] = [
      { racket: 'light_breeze', shoe: null, headband: null },
      { racket: 'light_breeze', shoe: null, headband: null },
    ];

    const run1 = runMatchWithInputs(
      {
        mode: 'local',
        characters: ['minh', 'lan'],
        equipment: eqA,
        pointsToWin: 5,
        gamesToWin: 1,
        seed: 98765,
      },
      12345,
      2500,
    );
    const run2 = runMatchWithInputs(
      {
        mode: 'local',
        characters: ['minh', 'lan'],
        equipment: eqA,
        pointsToWin: 5,
        gamesToWin: 1,
        seed: 98765,
      },
      12345,
      2500,
    );
    expect(run1.events.length).toBeGreaterThan(10);
    expect(run1.events).toEqual(run2.events);
    expect(run1.finalState).toEqual(run2.finalState);

    // Different equipment diverges
    const runDiff = runMatchWithInputs(
      {
        mode: 'local',
        characters: ['minh', 'lan'],
        equipment: eqB,
        pointsToWin: 5,
        gamesToWin: 1,
        seed: 98765,
      },
      12345,
      2500,
    );
    expect(runDiff.finalState).not.toEqual(run1.finalState);
  });
});
