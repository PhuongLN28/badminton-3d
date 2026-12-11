import { describe, expect, it } from 'vitest';
import { AUDIO_MAX_PAN, COURT_HALF_LENGTH, SWING_WINDUP } from '@shared/config';
import type { ShotType, SimEvent } from '@shared/types';
import { mapSimEventToSound, panForX } from '../../../src/client/audio/soundMap';

type HitEvent = Extract<SimEvent, { type: 'hit' }>;

function makeHit(shot: ShotType, x = -3.0): HitEvent {
  return {
    type: 'hit',
    tick: 10,
    hitter: x < 0 ? 0 : 1,
    shot,
    swing: shot === 'HIGH_SERVE' || shot === 'LOW_SERVE' ? 'serve' : 'overhead',
    timing: 'PERFECT',
    contact: { x, y: 2.3, z: 0 },
    v0: { x: 25, y: 5, z: 0 },
    speedKmh: 90,
    targetDepth: 4.5,
    adjusted: false,
    timingOffsetS: 0,
  };
}

describe('Ánh xạ sự kiện -> âm thanh (soundMap)', () => {
  it('P6-U03 Ánh xạ âm thanh: hit/rallyEnd/gameEnd/netHit/land/squeak/swing và stereo pan', () => {
    // 1. hit -> hit_smash / hit_soft / hit_normal
    expect(mapSimEventToSound(makeHit('SMASH'))?.id).toBe('hit_smash');

    const softShots: ShotType[] = ['DROP', 'NET_SHOT', 'BLOCK', 'LOW_SERVE'];
    for (const shot of softShots) {
      expect(mapSimEventToSound(makeHit(shot))?.id).toBe('hit_soft');
    }

    const normalShots: ShotType[] = ['CLEAR', 'LIFT', 'DRIVE', 'HIGH_SERVE'];
    for (const shot of normalShots) {
      expect(mapSimEventToSound(makeHit(shot))?.id).toBe('hit_normal');
    }

    // 2. Các sự kiện khác
    expect(mapSimEventToSound({ type: 'rallyEnd', tick: 20, winner: 0, reason: 'IN' })?.id).toBe(
      'whistle',
    );
    expect(
      mapSimEventToSound({ type: 'gameEnd', tick: 30, winner: 0, scores: [11, 5] })?.id,
    ).toBe('applause');
    expect(
      mapSimEventToSound({ type: 'matchEnd', tick: 31, winner: 0, games: [1, 0] })?.id,
    ).toBe('applause');
    expect(
      mapSimEventToSound({ type: 'netHit', tick: 40, heightM: 1.2, fromSide: 0 })?.id,
    ).toBe('net');
    expect(
      mapSimEventToSound({ type: 'land', tick: 50, x: 3.35, z: 0, subTickFraction: 0.5 })?.id,
    ).toBe('land');
    expect(mapSimEventToSound({ type: 'squeak', tick: 60, player: 1, x: 4.0 })?.id).toBe('squeak');

    // 3. swing: dời lịch bằng SWING_WINDUP (D-052) và âm lượng high > soft (D-055 2 nút)
    const swingHigh = mapSimEventToSound(
      { type: 'swing', tick: 70, player: 0, kind: 'overhead', button: 'high' },
      [-3.35, 3.35],
    );
    const swingSoft = mapSimEventToSound(
      { type: 'swing', tick: 70, player: 0, kind: 'underhand', button: 'soft' },
      [-3.35, 3.35],
    );
    expect(swingHigh?.id).toBe('swing');
    expect(swingHigh?.delayS).toBe(SWING_WINDUP);
    expect(swingHigh!.gain).toBeGreaterThan(swingSoft!.gain);
    expect(swingHigh!.pan).toBeCloseTo(-0.3, 5);

    // 4. score & serve không phát SFX riêng
    expect(
      mapSimEventToSound({
        type: 'score',
        tick: 80,
        scores: [1, 0],
        games: [0, 0],
        server: 0,
      }),
    ).toBeNull();
    expect(
      mapSimEventToSound({ type: 'serve', tick: 81, server: 0, shot: 'HIGH_SERVE' }),
    ).toBeNull();

    // 4b. Sự kiện vật phẩm Chế độ Vui (GAME_SPEC §15.20)
    const spawnSfx = mapSimEventToSound({
      type: 'itemSpawn',
      tick: 82,
      x: 3.35,
      z: 0.5,
      item: 'fireball',
    });
    expect(spawnSfx?.id).toBe('item_spawn');
    expect(spawnSfx?.pan).toBeCloseTo(0.3, 5);

    const pickupSfx = mapSimEventToSound(
      { type: 'itemPickup', tick: 83, player: 0, item: 'magnet' },
      [-3.35, 3.35],
    );
    expect(pickupSfx?.id).toBe('item_pickup');
    expect(pickupSfx?.pan).toBeCloseTo(-0.3, 5);

    const useFireball = mapSimEventToSound(
      { type: 'itemUse', tick: 84, player: 1, item: 'fireball' },
      [-3.35, 3.35],
    );
    expect(useFireball?.id).toBe('item_use');
    expect(useFireball?.pan).toBeCloseTo(0.3, 5);

    const useShield = mapSimEventToSound(
      { type: 'itemUse', tick: 85, player: 0, item: 'net_shield' },
      [-3.35, 3.35],
    );
    expect(useShield?.id).toBe('item_use');
    expect(useShield?.pan).toBe(0);

    expect(
      mapSimEventToSound({ type: 'itemExpire', tick: 86, x: 2.0, z: 0, item: 'slowmo' }),
    ).toBeNull();

    // 5. Pan stereo x = ±6.7 <-> ±0.6 (kẹp trong [-0.6, +0.6])
    expect(panForX(-COURT_HALF_LENGTH)).toBeCloseTo(-AUDIO_MAX_PAN, 6);
    expect(panForX(0)).toBe(0);
    expect(panForX(COURT_HALF_LENGTH)).toBeCloseTo(AUDIO_MAX_PAN, 6);
    expect(panForX(-20)).toBeCloseTo(-AUDIO_MAX_PAN, 6);
    expect(panForX(20)).toBeCloseTo(AUDIO_MAX_PAN, 6);
  });
});
