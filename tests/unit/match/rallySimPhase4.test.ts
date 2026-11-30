import { describe, expect, it } from 'vitest';
import {
  DT,
  JUMP_SMASH_SPEED_MULT,
  SHOT_PARAMS,
  SMASH_MIN_CONTACT_Y,
  TIMING_PARAMS,
} from '@shared/config';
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
const JUMP_P1: readonly [InputFrame, InputFrame] = [JUMP, IDLE];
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

// ---------------------------------------------------------------------------
// D-038: racket hit on the tick the shuttle lands
// ---------------------------------------------------------------------------

/** Release point of the shuttle in the landing scenario: above the underhand hitbox center of P1 (m). */
const LANDING_START: Vec3 = { x: -2.1, y: 1.8, z: 0 };
/** Release velocity of the landing scenario: straight down, so one tick moves the shuttle about 0.14 m (m/s). */
const LANDING_VELOCITY: Vec3 = { x: 0, y: -20, z: 0 };
/** Underhand hitbox of the default P1: center (-2.1, 0.6), radius 0.55, so it reaches down to y = 0.05 m. */
const UNDERHAND_LOWEST_Y = 0.05;
/** Ticks from the press to the first ACTIVE tick (ticks): the 0.05 s wind-up at 120 Hz. */
const WINDUP_TICKS = 6;
/** Ticks simulated after the release, long enough for a lifted shuttle to come down again (ticks). */
const LANDING_SCENARIO_TICKS = 600;
const HIGH_P1: readonly [InputFrame, InputFrame] = [
  { moveX: 0, jump: false, swing: 'high', aim: 0 },
  IDLE,
];

interface LandingRun {
  /** Call at which the undisturbed shuttle lands (call number). */
  landCall: number;
  /** Shuttle height before the landing step (m); inside the racket reach when above `UNDERHAND_LOWEST_Y`. */
  heightBeforeLandingM: number;
  hits: HitEvent[];
  lands: LandEvent[];
  swings: SimEvent[];
  /** Sim after call `landCall` (state of the landing tick). */
  atLanding: {
    shuttleState: string;
    lastHitter: number | null;
    swingPhase: string;
    swingElapsed: number;
    vel: Vec3;
    pos: Vec3;
  };
}

/**
 * A shuttle falls fast onto the floor beside P1. A dry run finds the landing call; then P1 presses a
 * button `WINDUP_TICKS` earlier, so ACTIVE starts exactly on the landing call, when the shuttle was already
 * inside the underhand hitbox at the start of that tick.
 */
function runLandingScenario(options: { swing: boolean; hitsEnabled: boolean }): LandingRun {
  const dry = createRallyState(1);
  spawnRallyShuttle(dry, LANDING_START, LANDING_VELOCITY);
  let landCall = 0;
  for (let call = 1; call <= LANDING_SCENARIO_TICKS && landCall === 0; call += 1) {
    if (stepRally(dry, IDLE_PAIR).some((ev) => ev.type === 'land')) {
      landCall = call;
    }
  }
  const heightBeforeLandingM = dry.shuttleScratch.prevPos.y;

  const s = createRallyState(1);
  s.hitsEnabled = options.hitsEnabled;
  spawnRallyShuttle(s, LANDING_START, LANDING_VELOCITY);
  const hits: HitEvent[] = [];
  const lands: LandEvent[] = [];
  const swings: SimEvent[] = [];
  let atLanding: LandingRun['atLanding'] | null = null;
  for (let call = 1; call <= LANDING_SCENARIO_TICKS; call += 1) {
    const press = options.swing && call === landCall - WINDUP_TICKS;
    const events = stepRally(s, press ? HIGH_P1 : IDLE_PAIR);
    collect(events, hits, lands);
    for (const ev of events) {
      if (ev.type === 'swing') {
        swings.push(ev);
      }
    }
    if (call === landCall) {
      atLanding = {
        shuttleState: s.shuttle.state,
        lastHitter: s.lastHitter,
        swingPhase: s.swings[0].phase,
        swingElapsed: s.swings[0].elapsedTicks,
        vel: { ...s.shuttle.vel },
        pos: { ...s.shuttle.pos },
      };
    }
  }
  if (atLanding === null) {
    throw new Error('The landing scenario never reached the landing call');
  }
  return { landCall, heightBeforeLandingM, hits, lands, swings, atLanding };
}

describe('rallySim hit on the landing tick (D-038, debt of Phase 3)', () => {
  it('hồi quy D-038: vợt ACTIVE chạm cầu đúng tick cầu chạm sàn thì có 1 hit và không có land tick đó', () => {
    const run = runLandingScenario({ swing: true, hitsEnabled: true });

    // Preconditions: the swing starts early enough, and the shuttle was already inside the underhand
    // hitbox (y > 0.05 m above the sphere bottom) at the start of the landing tick.
    expect(run.landCall).toBeGreaterThan(WINDUP_TICKS);
    expect(run.heightBeforeLandingM).toBeGreaterThan(UNDERHAND_LOWEST_Y);
    expect(run.swings).toHaveLength(1);
    expect(run.swings[0]).toMatchObject({
      type: 'swing',
      player: 0,
      kind: 'underhand',
      button: 'high',
      tick: run.landCall - WINDUP_TICKS,
    });
    expect(run.atLanding.swingPhase).toBe('ACTIVE');
    expect(run.atLanding.swingElapsed).toBe(WINDUP_TICKS);

    // The racket hits on the landing tick, so no `land` is reported on it.
    expect(run.hits).toHaveLength(1);
    const hit = run.hits[0] as HitEvent;
    expect(hit.tick).toBe(run.landCall);
    expect(hit.hitter).toBe(0);
    expect(hit.swing).toBe('underhand');
    expect(hit.shot).toBe('LIFT');
    expect(hit.contact.x).toBeCloseTo(LANDING_START.x, 6);
    expect(hit.contact.y).toBeCloseTo(run.heightBeforeLandingM, 9);
    expect(run.lands.some((land) => land.tick === run.landCall)).toBe(false);

    // The shuttle leaves the floor again with the lift velocity and the double-hit lock is set.
    expect(run.atLanding.shuttleState).toBe('flying');
    expect(run.atLanding.lastHitter).toBe(0);
    expect(run.atLanding.vel).toEqual(hit.v0);
    expect(run.atLanding.vel.x).toBeGreaterThan(0);
    expect(run.atLanding.vel.y).toBeGreaterThan(0);
    expect(run.atLanding.pos.y).toBeGreaterThan(0);

    // It comes down once more later: exactly one land, after the hit.
    expect(run.lands).toHaveLength(1);
    expect((run.lands[0] as LandEvent).tick).toBeGreaterThan(run.landCall);
  });

  it('đối chứng D-038: không vung thì cầu chạm sàn đúng 1 land ở tick đó, không hit', () => {
    const run = runLandingScenario({ swing: false, hitsEnabled: true });
    expect(run.hits).toHaveLength(0);
    expect(run.lands).toHaveLength(1);
    const land = run.lands[0] as LandEvent;
    expect(land.tick).toBe(run.landCall);
    expect(land.x).toBeCloseTo(LANDING_START.x, 6);
    expect(run.atLanding.shuttleState).toBe('grounded');
    expect(run.atLanding.pos.y).toBe(0);
    expect(run.atLanding.lastHitter).toBeNull();
  });

  it('đối chứng D-038: hitsEnabled = false thì vung đúng lúc vẫn chỉ có land, không hit', () => {
    const run = runLandingScenario({ swing: true, hitsEnabled: false });
    expect(run.atLanding.swingPhase).toBe('ACTIVE');
    expect(run.hits).toHaveLength(0);
    expect(run.lands).toHaveLength(1);
    expect((run.lands[0] as LandEvent).tick).toBe(run.landCall);
    expect(run.atLanding.shuttleState).toBe('grounded');
  });
});

// ---------------------------------------------------------------------------
// airborne = !grounded through stepRally (debt of Phase 3: P3-U18 only covered resolveShot)
// ---------------------------------------------------------------------------

/** Ticks from the swing press to the shuttle entering the hitbox in the smash scenarios (ticks); ACTIVE centers on the entry. */
const SMASH_LEAD_TICKS = PRESS_LEAD_TICKS;

/**
 * P1 smashes (`power`, overhead) a shuttle dropped from rest above the hitbox, standing or after a jump
 * pressed on the first call. A dry run finds the first call at which the shuttle sits inside the moving
 * overhead hitbox; the press goes `PRESS_LEAD_TICKS` earlier so the contact lands near the ACTIVE center
 * (PERFECT) in both cases.
 */
function runSmash(jump: boolean): { hit: HitEvent; groundedAtHit: boolean; playerYAtHit: number } {
  const dry = createRallyState(1);
  spawnRallyShuttle(dry, DROP_POINT, REST);
  let entryCall = 0;
  for (let call = 1; call <= SCENARIO_TICKS && entryCall === 0; call += 1) {
    stepRally(dry, jump && call === 1 ? JUMP_P1 : IDLE_PAIR);
    const p = dry.players[0];
    const center = { x: p.x + 0.2, y: p.y + 2.3, z: 0 };
    if (distance(dry.shuttle.pos, center) <= P1_OVERHEAD_RADIUS && dry.shuttle.vel.y < 0) {
      entryCall = call;
    }
  }
  expect(entryCall).toBeGreaterThan(SMASH_LEAD_TICKS);

  const s = createRallyState(1);
  spawnRallyShuttle(s, DROP_POINT, REST);
  const hits: HitEvent[] = [];
  const lands: LandEvent[] = [];
  let groundedAtHit = true;
  let playerYAtHit = 0;
  for (let call = 1; call <= entryCall + 1; call += 1) {
    let inputs = jump && call === 1 ? JUMP_P1 : IDLE_PAIR;
    if (call === entryCall - SMASH_LEAD_TICKS) {
      inputs = POWER_P1;
    }
    const events = stepRally(s, inputs);
    collect(events, hits, lands);
    if (events.some((ev) => ev.type === 'hit')) {
      groundedAtHit = s.players[0].grounded;
      playerYAtHit = s.players[0].y;
    }
  }
  expect(hits).toHaveLength(1);
  return { hit: hits[0] as HitEvent, groundedAtHit, playerYAtHit };
}

describe('rallySim airborne flag of the hitter', () => {
  it('smash nhảy qua stepRally nhanh hơn smash đứng đúng JUMP_SMASH_SPEED_MULT (airborne = !grounded)', () => {
    const standing = runSmash(false);
    const jumping = runSmash(true);

    for (const run of [standing, jumping]) {
      expect(run.hit.shot).toBe('SMASH');
      expect(run.hit.swing).toBe('overhead');
      expect(run.hit.timing).toBe('PERFECT');
      expect(run.hit.contact.y).toBeGreaterThanOrEqual(SMASH_MIN_CONTACT_Y);
    }
    expect(standing.groundedAtHit).toBe(true);
    expect(standing.playerYAtHit).toBe(0);
    expect(jumping.groundedAtHit).toBe(false);
    expect(jumping.playerYAtHit).toBeGreaterThan(0.3);
    expect(jumping.hit.contact.y).toBeGreaterThan(standing.hit.contact.y);

    const speed = (hit: HitEvent): number => Math.hypot(hit.v0.x, hit.v0.y, hit.v0.z);
    const smashParams = SHOT_PARAMS.SMASH;
    if (smashParams.solveMode !== 'FIXED_SPEED') {
      throw new Error('SMASH has a fixed speed in the shot table');
    }
    const expectedStanding = smashParams.speed * TIMING_PARAMS.PERFECT.speedFactor;
    expect(speed(standing.hit)).toBeCloseTo(expectedStanding, 9);
    expect(speed(jumping.hit)).toBeCloseTo(expectedStanding * JUMP_SMASH_SPEED_MULT, 9);
    expect(speed(jumping.hit) / speed(standing.hit)).toBeCloseTo(JUMP_SMASH_SPEED_MULT, 9);
    // The jump also steepens the dive: the contact is higher, so the smash points down more.
    expect(jumping.hit.v0.y / speed(jumping.hit)).toBeLessThan(standing.hit.v0.y / speed(standing.hit));
  });
});
