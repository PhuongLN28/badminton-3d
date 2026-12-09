import { describe, expect, it } from 'vitest';
import { LANDING_INDICATOR_NET_PAST_M } from '@shared/config';
import { predictUntil } from '@shared/physics/flight';
import { DEFAULT_PHYSICS_CONFIG, createShuttleState, spawnShuttleState } from '@shared/physics/shuttle';
import {
  createLandingIndicator,
  predictShuttleLanding,
  shouldShowLandingIndicator,
} from '../../../src/client/render/landingIndicator';

describe('Gameplay predicted landing indicator (D-065)', () => {
  it('hides when shuttle is not flying, predictedLand is null, or inputs are non-finite', () => {
    expect(LANDING_INDICATOR_NET_PAST_M).toBe(0.25);

    expect(
      shouldShowLandingIndicator({
        shuttleState: 'idle',
        shuttleX: 2.0,
        launchX: -4.0,
        predictedLand: { x: 5.5, z: 1.0 },
      }),
    ).toBe(false);

    expect(
      shouldShowLandingIndicator({
        shuttleState: 'grounded',
        shuttleX: 5.5,
        launchX: -4.0,
        predictedLand: { x: 5.5, z: 1.0 },
      }),
    ).toBe(false);

    expect(
      shouldShowLandingIndicator({
        shuttleState: 'flying',
        shuttleX: 2.0,
        launchX: -4.0,
        predictedLand: null,
      }),
    ).toBe(false);

    expect(
      shouldShowLandingIndicator({
        shuttleState: 'flying',
        shuttleX: Number.NaN,
        launchX: -4.0,
        predictedLand: { x: 5.5, z: 1.0 },
      }),
    ).toBe(false);
  });

  it('shows once a P1 -> P2 shot passes 0.25 m past the net onto P2 side', () => {
    const base = {
      shuttleState: 'flying' as const,
      launchX: -4.0,
      predictedLand: { x: 5.5, z: 1.2 },
    };

    expect(shouldShowLandingIndicator({ ...base, shuttleX: -1.0 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: 0 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: 0.1 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: 0.24 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: 0.25 })).toBe(true);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: 1.5 })).toBe(true);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: 5.4 })).toBe(true);
  });

  it('shows symmetrically once a P2 -> P1 shot passes -0.25 m onto P1 side', () => {
    const base = {
      shuttleState: 'flying' as const,
      launchX: 4.0,
      predictedLand: { x: -5.5, z: -1.0 },
    };

    expect(shouldShowLandingIndicator({ ...base, shuttleX: 0.5 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: 0 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: -0.24 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: -0.25 })).toBe(true);
    expect(shouldShowLandingIndicator({ ...base, shuttleX: -3.0 })).toBe(true);
  });

  it('scales threshold to 0.5 * |landX| for ultra-short net shots', () => {
    const netShot = {
      shuttleState: 'flying' as const,
      launchX: -0.5,
      predictedLand: { x: 0.3, z: 0.4 },
    };

    expect(shouldShowLandingIndicator({ ...netShot, shuttleX: 0.14 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...netShot, shuttleX: 0.15 })).toBe(true);
  });

  it('stays hidden for same-side flights (net bounce back or toss)', () => {
    const sameSide = {
      shuttleState: 'flying' as const,
      launchX: -2.6,
      predictedLand: { x: -1.5, z: 0 },
    };

    expect(shouldShowLandingIndicator({ ...sameSide, shuttleX: -2.0 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...sameSide, shuttleX: -0.5 })).toBe(false);
    expect(shouldShowLandingIndicator({ ...sameSide, shuttleX: 0.3 })).toBe(false);
  });

  it('P8-U09 Vòng điểm rơi: khi cầu flying hiện không cần debug, tâm trùng predictUntil (±1 cm); grounded/idle ẩn', () => {
    const indicator = createLandingIndicator();
    const cases = [
      { p0: { x: -4.5, y: 2.6, z: -0.8 }, v0: { x: 40, y: 22, z: 3.5 } },
      { p0: { x: 4.0, y: 2.8, z: 1.2 }, v0: { x: -55, y: -15, z: -4.0 } },
      { p0: { x: -0.5, y: 1.2, z: 0.6 }, v0: { x: 1.6, y: 3.1, z: -1.1 } },
    ];

    for (const c of cases) {
      const shuttle = createShuttleState();
      spawnShuttleState(shuttle, c.p0, c.v0, DEFAULT_PHYSICS_CONFIG);
      const predicted = predictShuttleLanding(shuttle, DEFAULT_PHYSICS_CONFIG);
      const ref = predictUntil(shuttle, (p) => p.y <= 0, 10, undefined, DEFAULT_PHYSICS_CONFIG);
      expect(predicted).not.toBeNull();
      expect(ref).not.toBeNull();
      if (!predicted || !ref) continue;

      expect(Math.abs(predicted.x - ref.p.x)).toBeLessThanOrEqual(0.01);
      expect(Math.abs(predicted.z - ref.p.z)).toBeLessThanOrEqual(0.01);

      // Hidden before crossing net + LANDING_INDICATOR_NET_PAST_M
      expect(indicator.update('flying', c.p0.x * 0.5, c.p0.x, predicted)).toBe(false);
      expect(indicator.isVisible()).toBe(false);
      if (Math.abs(ref.p.x) >= 0.5) {
        expect(indicator.update('flying', Math.sign(ref.p.x) * 0.1, c.p0.x, predicted)).toBe(false);
        expect(indicator.isVisible()).toBe(false);
      }

      const shuttleX = Math.sign(ref.p.x) * 0.5;
      const shown = indicator.update('flying', shuttleX, c.p0.x, predicted);
      expect(shown).toBe(true);
      expect(indicator.isVisible()).toBe(true);
      expect(Math.abs(indicator.group.position.x - ref.p.x)).toBeLessThanOrEqual(0.01);
      expect(Math.abs(indicator.group.position.z - ref.p.z)).toBeLessThanOrEqual(0.01);

      expect(indicator.update('grounded', ref.p.x, c.p0.x, predicted)).toBe(false);
      expect(indicator.isVisible()).toBe(false);

      expect(indicator.update('idle', 0, c.p0.x, predicted)).toBe(false);
      expect(indicator.isVisible()).toBe(false);
    }

    // Same-side landing flight stays hidden even while flying
    expect(indicator.update('flying', -1.5, -2.6, { x: -1.5, z: 0 })).toBe(false);
    expect(indicator.isVisible()).toBe(false);

    indicator.dispose();
  });
});
