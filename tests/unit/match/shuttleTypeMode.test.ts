import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SHUTTLE_VT_FEATHER,
  SHUTTLE_VT_PLASTIC,
  STAT_MAX,
} from '@shared/config';
import { createMatchSim } from '@shared/match/matchSim';
import { IDLE_INPUT_FRAME } from '@shared/types';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Loại cầu theo chế độ & hook MENU (D-063, P10-U06)', () => {
  it('P10-U06 Loại cầu theo chế độ: Thi đấu chuẩn hóa plastic -> feather kèm console.warn; Luyện tập chọn được cả hai', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // 1. Practice (MENU sandbox): supports both feather and plastic without warning
    const sim = createMatchSim();
    expect(sim.state.phase).toBe('MENU');
    expect(sim.state.cfg.shuttleType).toBe('feather');
    expect(sim.state.rally.shuttle.type).toBe('feather');
    expect(sim.state.rally.physicsCfg.vt).toBe(SHUTTLE_VT_FEATHER);

    expect(sim.setShuttleType('plastic')).toBe(true);
    expect(sim.state.cfg.shuttleType).toBe('plastic');
    expect(sim.state.rally.shuttle.type).toBe('plastic');
    expect(sim.state.rally.physicsCfg.vt).toBeCloseTo(SHUTTLE_VT_PLASTIC, 12);
    expect(warn).not.toHaveBeenCalled();

    sim.toss(0);
    expect(sim.state.rally.shuttle.state).toBe('flying');
    expect(sim.state.rally.shuttle.type).toBe('plastic');

    expect(sim.setShuttleType('feather')).toBe(true);
    expect(sim.state.cfg.shuttleType).toBe('feather');
    expect(sim.state.rally.shuttle.type).toBe('feather');
    expect(sim.state.rally.physicsCfg.vt).toBe(SHUTTLE_VT_FEATHER);
    expect(warn).not.toHaveBeenCalled();

    // 2. Competitive match (PvE & Local): requesting plastic warns and normalizes to feather
    expect(sim.startMatch({ mode: 'pve', shuttleType: 'plastic', pointsToWin: 5, seed: 42 })).toBe(
      true,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(sim.state.cfg.shuttleType).toBe('feather');
    expect(sim.state.rally.shuttle.type).toBe('feather');
    expect(sim.state.rally.physicsCfg.vt).toBe(SHUTTLE_VT_FEATHER);

    sim.pause();
    sim.quitToMenu();
    warn.mockClear();
    expect(sim.startMatch({ mode: 'local', shuttleType: 'plastic', pointsToWin: 5, seed: 43 })).toBe(
      true,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(sim.state.cfg.shuttleType).toBe('feather');
    expect(sim.state.rally.shuttle.type).toBe('feather');
    expect(sim.state.rally.physicsCfg.vt).toBe(SHUTTLE_VT_FEATHER);

    // 2b. Fun mode (Phase 10 A4 / D-063): plastic shuttle is allowed without warning
    sim.pause();
    sim.quitToMenu();
    warn.mockClear();
    expect(
      sim.startMatch({
        mode: 'pve',
        ruleset: 'fun',
        shuttleType: 'plastic',
        pointsToWin: 5,
        seed: 44,
      }),
    ).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    expect(sim.state.cfg.ruleset).toBe('fun');
    expect(sim.state.cfg.shuttleType).toBe('plastic');
    expect(sim.state.rally.shuttle.type).toBe('plastic');
    expect(sim.state.rally.physicsCfg.vt).toBeCloseTo(SHUTTLE_VT_PLASTIC, 12);

    // Outside MENU, setShuttleType and setEquipment warn and are ignored
    warn.mockClear();
    expect(sim.setShuttleType('feather')).toBe(false);
    expect(sim.setEquipment(0, { racket: 'thunder' })).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(sim.state.cfg.shuttleType).toBe('plastic');

    // Quit back to MENU -> setEquipment works cleanly
    sim.pause();
    sim.quitToMenu();
    warn.mockClear();
    expect(sim.setEquipment(0, { racket: 'thunder', shoe: 'jump_shoes', headband: 'endurance_band' })).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    expect(sim.state.rally.players[0].equipment).toEqual({
      racket: 'thunder',
      shoe: 'jump_shoes',
      headband: 'endurance_band',
    });
    expect(sim.state.rally.players[0].stats).toEqual({
      power: 10,
      speed: 6,
      jump: 8,
      control: 5,
    });

    // Step sandbox with plastic shuttle & verify no errors
    expect(sim.setShuttleType('plastic')).toBe(true);
    sim.toss(0);
    for (let i = 0; i < 60; i += 1) {
      sim.step([IDLE_INPUT_FRAME, IDLE_INPUT_FRAME]);
    }
    expect(sim.state.rally.shuttle.type).toBe('plastic');
  });

  it('B5 kiểm soát chọn nhân vật ở MENU qua MatchSim.setCharacter và chặn ngoài MENU', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const sim = createMatchSim();
    expect(sim.state.cfg.characters[0]).toBe('minh');

    // MENU without equipment override: updates cfg & player character, keeps no console.warn
    expect(sim.setCharacter(0, 'lan')).toBe(true);
    expect(sim.state.cfg.characters[0]).toBe('lan');
    expect(sim.state.rally.players[0].character).toBe('lan');
    expect(warn).not.toHaveBeenCalled();

    // When equipment is active in MENU, switching character resyncs effective stats
    expect(sim.setEquipment(0, { racket: 'thunder' })).toBe(true);
    expect(sim.state.rally.players[0].stats?.power).toBe(8); // Lan (6) + thunder (2)
    expect(sim.setCharacter(0, 'minh')).toBe(true);
    expect(sim.state.rally.players[0].stats?.power).toBe(STAT_MAX); // Minh (8) + thunder (2) -> 10
    expect(warn).not.toHaveBeenCalled();

    // Outside MENU, setCharacter warns and rejects without mutating
    expect(sim.startMatch({ mode: 'local', characters: ['minh', 'lan'], seed: 9 })).toBe(true);
    expect(sim.setCharacter(0, 'lan')).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(sim.state.cfg.characters[0]).toBe('minh');
    expect(sim.state.rally.players[0].character).toBe('minh');
  });
});
