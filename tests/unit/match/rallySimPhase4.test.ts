import { describe, expect, it } from 'vitest';
import { DT } from '@shared/config';
import {
  createRallyState,
  resetRallyForServe,
  spawnRallyShuttle,
  stepRally,
  type RallyState,
} from '@shared/match/rallySim';
import { predictUntil } from '@shared/physics/flight';
import { DEFAULT_PHYSICS_CONFIG } from '@shared/physics/shuttle';
import type { InputFrame, SimEvent, Vec3 } from '@shared/types';

type HitEvent = Extract<SimEvent, { type: 'hit' }>;
type LandEvent = Extract<SimEvent, { type: 'land' }>;

/** Ticks between the swing press and the shuttle entering the hitbox (ticks); ACTIVE centers on the entry. */
const PRESS_LEAD_TICKS = 18;
/** Ticks simulated by a full scenario (ticks). */
const SCENARIO_TICKS = 200;
/** Overhead hitbox center of the default P1 (x = -2.6): feet x + 0.20, height 2.30 (m). */
const P1_OVERHEAD_CENTER: Vec3 = { x: -2.4, y: 2.3, z: 0 };
/** Overhead hitbox radius (m). */
const P1_OVERHEAD_RADIUS = 0.5;
/** Release point of the falling shuttle above the P1 overhead hitbox (m). */
const DROP_POINT: Vec3 = { x: -2.4, y: 3.6, z: 0 };
const REST: Vec3 = { x: 0, y: 0, z: 0 };

const IDLE: InputFrame = { moveX: 0, jump: false, swing: null, aim: 0 };
const POWER: InputFrame = { moveX: 0, jump: false, swing: 'power', aim: 0 };
const JUMP: InputFrame = { moveX: 0, jump: true, swing: null, aim: 0 };
const IDLE_PAIR: readonly [InputFrame, InputFrame] = [IDLE, IDLE];
const POWER_P1: readonly [InputFrame, InputFrame] = [POWER, IDLE];
const JUMP_PAIR: readonly [InputFrame, InputFrame] = [JUMP, JUMP];

function distance(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Call number (1-based) of `stepRally` at which the falling shuttle first sits inside the P1 overhead hitbox. */
function predictEntryCall(s: RallyState): number {
  const result = predictUntil(
    s.shuttle,
    (p, v) => distance(p, P1_OVERHEAD_CENTER) <= P1_OVERHEAD_RADIUS && v.y < 0,
    3,
    DT,
    DEFAULT_PHYSICS_CONFIG,
  );
  if (result === null) {
    throw new Error('Shuttle never enters the P1 hitbox');
  }
  return Math.round(result.t / DT);
}

function collect(events: readonly SimEvent[], hits: HitEvent[], lands: LandEvent[]): void {
  for (const ev of events) {
    if (ev.type === 'hit') {
      hits.push(ev);
    } else if (ev.type === 'land') {
      lands.push(ev);
    }
  }
}

/** Shuttle dropped from rest above P1 with `power` pressed so the ACTIVE span centers on the entry (P3 drop scenario). */
function runDrop(hitsEnabled: boolean): { hits: HitEvent[]; lands: LandEvent[]; s: RallyState } {
  const s = createRallyState(1);
  s.hitsEnabled = hitsEnabled;
  spawnRallyShuttle(s, DROP_POINT, REST);
  const entryCall = predictEntryCall(s);
  const hits: HitEvent[] = [];
  const lands: LandEvent[] = [];
  for (let call = 1; call <= SCENARIO_TICKS; call += 1) {
    collect(stepRally(s, call === entryCall - PRESS_LEAD_TICKS ? POWER_P1 : IDLE_PAIR), hits, lands);
  }
  return { hits, lands, s };
}

describe('rallySim hitsEnabled and canJump (D-032)', () => {
  it('hitsEnabled = false: không có hit dù cầu qua hitbox đang ACTIVE; hitsEnabled = true vẫn hit', () => {
    // Control: the default (true) keeps the Phase 3 behavior, one SMASH hit.
    const enabled = runDrop(true);
    expect(enabled.hits).toHaveLength(1);
    expect(enabled.hits[0]?.hitter).toBe(0);
    expect(enabled.hits[0]?.shot).toBe('SMASH');

    // Disabled: the swing still runs (swing event and phases) but the shuttle is never redirected.
    const disabled = runDrop(false);
    expect(disabled.hits).toHaveLength(0);
    expect(disabled.lands).toHaveLength(1);
    expect(disabled.s.shuttle.state).toBe('grounded');
    expect(disabled.s.shuttle.pos.x).toBeCloseTo(DROP_POINT.x, 6);
  });

  it('hitsEnabled mặc định true, canJump mặc định [true, true]', () => {
    const s = createRallyState(1);
    expect(s.hitsEnabled).toBe(true);
    expect(s.canJump).toEqual([true, true]);
  });

  it('canJump[0] = false: P1 giữ phím nhảy vẫn ở y = 0; P2 (canJump[1] = true) nhảy được', () => {
    const s = createRallyState(1);
    s.canJump[0] = false;
    let p2MaxY = 0;
    for (let call = 1; call <= 60; call += 1) {
      stepRally(s, JUMP_PAIR);
      expect(s.players[0].y).toBe(0);
      expect(s.players[0].grounded).toBe(true);
      p2MaxY = Math.max(p2MaxY, s.players[1].y);
    }
    // Jump apex v0^2 / 2g = 0.551 m (GAME_SPEC §6.1); the sampled maximum is within one tick of it.
    expect(p2MaxY).toBeGreaterThan(0.5);
    expect(p2MaxY).toBeLessThan(0.56);

    // Re-enabling the jump lets P1 take off again.
    s.canJump[0] = true;
    let p1MaxY = 0;
    for (let call = 1; call <= 60; call += 1) {
      stepRally(s, JUMP_PAIR);
      p1MaxY = Math.max(p1MaxY, s.players[0].y);
    }
    expect(p1MaxY).toBeGreaterThan(0.5);
  });
});

describe('resetRallyForServe', () => {
  it('đưa swing về READY và cầu về idle đứng yên, reset tại chỗ (giữ nguyên tham chiếu)', () => {
    const s = createRallyState(1);
    const { shuttle, swings, players } = s;
    const swingRefs = [swings[0], swings[1]];
    spawnRallyShuttle(s, { x: -2, y: 1.5, z: 0 }, { x: 10, y: 2, z: 0 });
    stepRally(s, [POWER, POWER]);
    expect(swings[0].phase).toBe('WINDUP');
    expect(swings[1].phase).toBe('WINDUP');
    s.lastHitter = 1;

    resetRallyForServe(s);

    for (const swing of swings) {
      expect(swing).toEqual({
        phase: 'READY',
        elapsedTicks: 0,
        button: null,
        kind: null,
        aim: 0,
        hasHit: false,
      });
    }
    expect(players[0].swingState).toBe('READY');
    expect(players[1].swingState).toBe('READY');
    expect(shuttle.state).toBe('idle');
    expect(shuttle.vel).toEqual({ x: 0, y: 0, z: 0 });
    expect(s.lastHitter).toBeNull();
    // Same objects as before: the client keeps references to them.
    expect(s.shuttle).toBe(shuttle);
    expect(s.swings[0]).toBe(swingRefs[0]);
    expect(s.swings[1]).toBe(swingRefs[1]);
    expect(s.players).toBe(players);
    // An idle shuttle stays put and a new swing can start again.
    const before = { ...shuttle.pos };
    stepRally(s, [POWER, IDLE]);
    expect(shuttle.pos).toEqual(before);
    expect(swings[0].phase).toBe('WINDUP');
  });
});
