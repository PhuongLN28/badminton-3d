import { describe, expect, it } from 'vitest';
import { LANDING_INDICATOR_NET_PAST_M } from '@shared/config';
import { shouldShowLandingIndicator } from '../../../src/client/render/landingIndicator';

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
});
