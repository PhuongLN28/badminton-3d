import { describe, expect, it, vi } from 'vitest';
import {
  DT,
  HITBOX_LATERAL_HALF_LEN,
  HITBOX_OVERHEAD,
  STAMINA_REGEN_PER_S,
  SWING_ACTIVE,
  SWING_RECOVERY,
  SWING_WINDUP,
} from '@shared/config';
import {
  DEFAULT_EQUIPMENT,
  HEADBAND_SPECS,
  RACKET_SPECS,
  SHOE_SPECS,
  mergeEquipment,
  sanitizeEquipment,
} from '@shared/items/equipment';
import {
  NEUTRAL_PLAYER_STATS,
  applyEquipmentToStats,
  resolveCharacterPlayerParams,
  resolvePlayerParams,
} from '@shared/player/stats';
import { swingPhaseAt, swingTicksForOut } from '@shared/player/swing';
import {
  DEFAULT_EQUIPMENT_SELECTION,
  loadEquipmentSelection,
  sanitizeEquipmentSelection,
  saveEquipmentSelection,
  type EquipmentSelection,
} from '../../../src/client/ui/equipmentStore';

describe('Trang bị và quy đổi cộng dồn (GAME_SPEC §15.16)', () => {
  it('P10-U03 Trang bị: 6 món đúng hiệu ứng, cộng dồn và kẹp [1, 10], ACTIVE vẫn 0.20 s khi SWING_WINDUP 0.06 s', () => {
    expect(Object.keys(RACKET_SPECS)).toEqual(['light_breeze', 'thunder', 'feather_light']);
    expect(Object.keys(SHOE_SPECS)).toEqual(['speed_shoes', 'jump_shoes']);
    expect(Object.keys(HEADBAND_SPECS)).toEqual(['endurance_band']);

    // 1. Vợt Gió Nhẹ (default): control +1
    const windP = resolvePlayerParams(NEUTRAL_PLAYER_STATS, DEFAULT_EQUIPMENT);
    expect(windP.stats).toEqual({ power: 6, speed: 6, jump: 6, control: 7 });
    expect(windP.controlSigmaMult).toBeCloseTo(0.92, 12);

    const minhDefault = resolveCharacterPlayerParams('minh', DEFAULT_EQUIPMENT);
    expect(minhDefault.stats).toEqual({ power: 8, speed: 6, jump: 7, control: 6 });
    expect(minhDefault.controlSigmaMult).toBe(1);

    const lanDefault = resolveCharacterPlayerParams('lan', DEFAULT_EQUIPMENT);
    expect(lanDefault.stats).toEqual({ power: 6, speed: 8, jump: 6, control: 9 });
    expect(lanDefault.controlSigmaMult).toBeCloseTo(0.76, 12);

    // 2. Vợt Sấm Sét: power +2, swingSpeed -1 -> SWING_WINDUP = 0.06 s, ACTIVE stays 0.20 s
    const thunderMinh = resolveCharacterPlayerParams('minh', {
      racket: 'thunder',
      shoe: null,
      headband: null,
    });
    expect(thunderMinh.stats).toEqual({ power: 10, speed: 6, jump: 7, control: 5 });
    expect(thunderMinh.smashSpeed).toBeCloseTo(60 * (1 + 0.04 * 4), 12);
    expect(thunderMinh.swingSpeedDelta).toBe(-1);
    expect(thunderMinh.swingWindupS).toBeCloseTo(0.06, 12);
    expect(SWING_WINDUP).toBe(0.05);
    expect(SWING_ACTIVE).toBe(0.2);
    expect(SWING_RECOVERY).toBe(0.25);

    // 3. Vợt Lông Vũ: hitbox +15%, power -1
    const featherLan = resolveCharacterPlayerParams('lan', {
      racket: 'feather_light',
      shoe: null,
      headband: null,
    });
    expect(featherLan.stats).toEqual({ power: 5, speed: 8, jump: 6, control: 8 });
    expect(featherLan.hitboxScale).toBeCloseTo(1.15, 12);
    expect(HITBOX_OVERHEAD.radius * featherLan.hitboxScale).toBeCloseTo(0.575, 12);
    expect(HITBOX_LATERAL_HALF_LEN * featherLan.hitboxScale).toBeCloseTo(0.5175, 12);

    // 4. Giày Tốc Độ: speed +1
    const speedMinh = resolveCharacterPlayerParams('minh', {
      racket: 'light_breeze',
      shoe: 'speed_shoes',
      headband: null,
    });
    expect(speedMinh.stats).toEqual({ power: 8, speed: 7, jump: 7, control: 6 });
    expect(speedMinh.maxSpeed).toBeCloseTo(5.25, 12);

    // 5. Giày Bật Cao: jump +1
    const jumpMinh = resolveCharacterPlayerParams('minh', {
      racket: 'light_breeze',
      shoe: 'jump_shoes',
      headband: null,
    });
    expect(jumpMinh.stats).toEqual({ power: 8, speed: 6, jump: 8, control: 6 });
    expect(jumpMinh.jumpV0).toBeCloseTo(4.536, 12);

    // 6. Băng Đầu Bền Bỉ: stamina regen +20%
    const bandLan = resolveCharacterPlayerParams('lan', {
      racket: 'light_breeze',
      shoe: null,
      headband: 'endurance_band',
    });
    expect(bandLan.staminaRegenPerS).toBeCloseTo(STAMINA_REGEN_PER_S * 1.2, 12);

    // 7. Stacking & [1, 10] clamping on extreme stats
    const highClamp = applyEquipmentToStats(
      { power: 9, speed: 10, jump: 10, control: 10 },
      { racket: 'thunder', shoe: 'speed_shoes', headband: 'endurance_band' },
    );
    expect(highClamp).toEqual({ power: 10, speed: 10, jump: 10, control: 10 });

    const lowClamp = applyEquipmentToStats(
      { power: 1, speed: 1, jump: 1, control: 1 },
      { racket: 'feather_light', shoe: null, headband: null },
    );
    expect(lowClamp).toEqual({ power: 1, speed: 1, jump: 1, control: 1 });

    // Floor on controlSigmaMult at control = 10 -> 1 - 0.08 * 4 = 0.68; synthetic control = 15 would clamp to 10 anyway
    const maxControlP = resolvePlayerParams(
      { power: 6, speed: 6, jump: 6, control: 10 },
      { racket: 'light_breeze', shoe: null, headband: null },
    );
    expect(maxControlP.stats.control).toBe(10);
    expect(maxControlP.controlSigmaMult).toBeCloseTo(0.68, 12);

    // Sanitizer / merge checks
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const merged = mergeEquipment(DEFAULT_EQUIPMENT, {
      racket: 'invalid' as unknown as 'thunder',
      shoe: 'jump_shoes',
    });
    expect(merged).toEqual({ racket: 'light_breeze', shoe: 'jump_shoes', headband: null });
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();

    expect(sanitizeEquipment(null)).toEqual(DEFAULT_EQUIPMENT);
    expect(
      sanitizeEquipment({ racket: 'thunder', shoe: 'bad', headband: 'endurance_band' }),
    ).toEqual({ racket: 'thunder', shoe: null, headband: 'endurance_band' });

    // Confirm swingTicksForOut / swingPhaseAt baseline (WP2 will add windupS parameter)
    const baseTicks = swingTicksForOut(DT, { windup: 0, active: 0, recovery: 0 });
    expect(baseTicks).toEqual({ windup: 6, active: 24, recovery: 30 });
    expect(swingPhaseAt(0, baseTicks)).toBe('WINDUP');
    expect(swingPhaseAt(6, baseTicks)).toBe('ACTIVE');
    expect(swingPhaseAt(30, baseTicks)).toBe('RECOVERY');
    expect(swingPhaseAt(60, baseTicks)).toBe('READY');
  });

  it('Lưu trữ trang bị bền vững trong localStorage và hồi phục khi dữ liệu hỏng', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    const custom: EquipmentSelection = {
      p1: {
        minh: { racket: 'thunder', shoe: 'jump_shoes', headband: 'endurance_band' },
        lan: { racket: 'feather_light', shoe: 'speed_shoes', headband: null },
      },
      p2: {
        minh: { racket: 'light_breeze', shoe: null, headband: null },
        lan: { racket: 'thunder', shoe: null, headband: 'endurance_band' },
      },
    };
    expect(saveEquipmentSelection(custom, storage)).toBe(true);
    expect(loadEquipmentSelection(storage)).toEqual(custom);
    expect(sanitizeEquipmentSelection(null)).toEqual(DEFAULT_EQUIPMENT_SELECTION);

    map.set('badminton3d.equipment.v1', '{broken');
    expect(loadEquipmentSelection(storage)).toEqual(DEFAULT_EQUIPMENT_SELECTION);
  });
});
