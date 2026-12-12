import { describe, expect, it } from 'vitest';
import { createDefaultLobbyState, validateLobbyUpdate } from '@shared/net/validate';

describe('Online lobby validation (P12-U06)', () => {
  it('P12-U06: nhân vật, trang bị, luật không hợp lệ (id lạ, Cầu Nhựa ở Thi đấu) bị từ chối và giữ giá trị cũ', () => {
    let lobby = createDefaultLobbyState();

    // Valid P1 update (character, jersey, equipment, ruleset='fun', shuttle='plastic')
    const res1 = validateLobbyUpdate(
      lobby,
      0,
      {
        character: 'lan',
        jersey: 2,
        equipment: { racket: 'thunder', shoe: 'speed_shoes', headband: 'endurance_band' },
        ruleset: 'fun',
        pointsToWin: 5,
        gamesToWin: 3 as unknown, // invalid gamesToWin (only 1 or 2 allowed)
        shuttleType: 'plastic',
      },
      true,
    );
    lobby = res1.state;
    expect(res1.changed).toBe(true);
    expect(res1.rejectedFields).toContain('gamesToWin');
    expect(lobby.players[0].character).toBe('lan');
    expect(lobby.players[0].jersey).toBe(2);
    expect(lobby.players[0].equipment).toEqual({
      racket: 'thunder',
      shoe: 'speed_shoes',
      headband: 'endurance_band',
    });
    expect(lobby.ruleset).toBe('fun');
    expect(lobby.pointsToWin).toBe(5);
    expect(lobby.gamesToWin).toBe(1); // preserved previous valid value
    expect(lobby.shuttleType).toBe('plastic');

    // Invalid updates must be rejected and preserve previous valid values
    const res2 = validateLobbyUpdate(
      lobby,
      0,
      {
        character: 'dragon',
        jersey: 99,
        equipment: { racket: 'bazooka', shoe: 'rocket', headband: 'crown' },
        ruleset: 'turbo',
        pointsToWin: 99,
      },
      true,
    );
    expect(res2.changed).toBe(false);
    expect(res2.rejectedFields).toEqual(
      expect.arrayContaining([
        'character',
        'jersey',
        'equipment.racket',
        'equipment.shoe',
        'equipment.headband',
        'ruleset',
        'pointsToWin',
      ]),
    );
    expect(res2.state).toEqual(lobby);

    // Switching back to competitive resets plastic shuttle to feather
    const res3 = validateLobbyUpdate(lobby, 0, { ruleset: 'competitive' }, true);
    lobby = res3.state;
    expect(lobby.ruleset).toBe('competitive');
    expect(lobby.shuttleType).toBe('feather');

    // Trying to pick plastic shuttle while ruleset is competitive is rejected
    const res4 = validateLobbyUpdate(lobby, 0, { shuttleType: 'plastic' }, true);
    expect(res4.changed).toBe(false);
    expect(res4.rejectedFields).toContain('shuttleType');
    expect(res4.state.shuttleType).toBe('feather');

    // Non-host (allowRoomRules = false) cannot alter room-level ruleset/points/games/shuttleType
    const res5 = validateLobbyUpdate(
      lobby,
      1,
      { character: 'minh', jersey: 1, ruleset: 'fun', pointsToWin: 21, gamesToWin: 2 },
      false,
    );
    expect(res5.changed).toBe(true);
    expect(res5.rejectedFields).toEqual(expect.arrayContaining(['ruleset', 'pointsToWin', 'gamesToWin']));
    expect(res5.state.players[1].character).toBe('minh');
    expect(res5.state.players[1].jersey).toBe(1);
    expect(res5.state.ruleset).toBe('competitive');
    expect(res5.state.pointsToWin).toBe(5);
    expect(res5.state.gamesToWin).toBe(1);
  });
});
