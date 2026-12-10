import { describe, expect, it } from 'vitest';
import {
  CHARACTER_IDS,
  CHARACTER_SPECS,
  DEFAULT_CHARACTER_ID,
  getCharacterSpec,
  getJerseyHex,
  otherCharacter,
  overheadOffsetYForCharacter,
  resolveMatchCharacters,
  sanitizeJerseyIndex,
} from '../../src/shared/characters';
import { HITBOX_OVERHEAD } from '@shared/config';

describe('Cấu hình nhân vật thú bông (GAME_SPEC §15.14)', () => {
  it('P9-U01 Cấu hình nhân vật: Minh (1.75 m, 8/6/7/5) và Lan (1.65 m, 6/8/6/8), đủ bảng màu và 4 màu áo', () => {
    expect(CHARACTER_IDS).toEqual(['minh', 'lan']);
    expect(DEFAULT_CHARACTER_ID).toBe('minh');

    const minh = CHARACTER_SPECS.minh;
    expect(minh.id).toBe('minh');
    expect(minh.heightM).toBe(1.75);
    expect(minh.baseStats).toEqual({ power: 8, speed: 6, jump: 7, control: 5 });
    expect(minh.jerseyNumber).toBe('07');
    expect(minh.backLabel).toBe('MINH');
    expect(minh.colors.fur).toBe('#B07A4F');
    expect(minh.colors.muzzle).toBe('#EBCDA6');
    expect(minh.colors.jersey).toBe('#257DE0');
    expect(minh.colors.bottom).toBe('#1B2A41');
    expect(minh.colors.racketFrame).toBe('#14202E');
    expect(minh.colors.shoe).toBe('#F4F6F8');
    expect(minh.jerseys).toHaveLength(4);
    expect(minh.jerseys[0]?.hex).toBe('#257DE0');
    expect(minh.jerseys.map((j) => j.hex)).toEqual(['#257DE0', '#2E7D4E', '#14202E', '#FACC15']);

    const lan = CHARACTER_SPECS.lan;
    expect(lan.id).toBe('lan');
    expect(lan.heightM).toBe(1.65);
    expect(lan.baseStats).toEqual({ power: 6, speed: 8, jump: 6, control: 8 });
    expect(lan.jerseyNumber).toBe('12');
    expect(lan.backLabel).toBe('LAN');
    expect(lan.colors.fur).toBe('#F4ECE2');
    expect(lan.colors.earInner).toBe('#F6B8C4');
    expect(lan.colors.jersey).toBe('#F47230');
    expect(lan.colors.bottom).toBe('#FFFFFF');
    expect(lan.colors.racketFrame).toBe('#5B2A86');
    expect(lan.colors.shoe).toBe('#F4F6F8');
    expect(lan.jerseys).toHaveLength(4);
    expect(lan.jerseys[0]?.hex).toBe('#F47230');
    expect(lan.jerseys.map((j) => j.hex)).toEqual(['#F47230', '#DB2777', '#7C3AED', '#0F766E']);

    // Pure helpers sanity checks
    expect(getCharacterSpec('minh')).toBe(minh);
    expect(getCharacterSpec('lan')).toBe(lan);
    expect(otherCharacter('minh')).toBe('lan');
    expect(otherCharacter('lan')).toBe('minh');
    expect(sanitizeJerseyIndex('minh', -1)).toBe(0);
    expect(sanitizeJerseyIndex('minh', 9)).toBe(0);
    expect(sanitizeJerseyIndex('minh', 2)).toBe(2);
    expect(getJerseyHex('lan', 3)).toBe('#0F766E');
    expect(getJerseyHex('lan', 99)).toBe('#F47230');
    expect(resolveMatchCharacters('pve', ['lan', 'lan'])).toEqual(['lan', 'minh']);
    expect(resolveMatchCharacters('local', ['lan', 'lan'])).toEqual(['lan', 'lan']);
    expect(overheadOffsetYForCharacter(null)).toBe(HITBOX_OVERHEAD.offsetY);
  });
});
