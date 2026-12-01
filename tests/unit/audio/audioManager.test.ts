import { describe, expect, it } from 'vitest';
import { createAudioManager } from '../../../src/client/audio/audioManager';

describe('AudioManager (môi trường thiếu hoặc lỗi AudioContext)', () => {
  it('P6-U05 Không có AudioContext: AudioManager không ném lỗi, chạy im lặng', () => {
    // 1. Node không có global AudioContext
    const mgr = createAudioManager();
    expect(mgr.getState()).toBe('unavailable');

    expect(() => {
      mgr.unlock();
      mgr.setMasterVolume(0.5);
      mgr.setSfxVolume(0.7);
      mgr.play('ui_click');
      mgr.play('hit_smash', { pan: -0.4, gain: 1.0 });
      mgr.handleEvents(
        [
          { type: 'swing', tick: 1, player: 0, kind: 'overhead', button: 'power' },
          { type: 'rallyEnd', tick: 2, winner: 0, reason: 'IN' },
        ],
        [-3, 3],
      );
      mgr.dispose();
    }).not.toThrow();

    // 2. Constructor AudioContext ném lỗi
    const throwingMgr = createAudioManager({
      createContext: () => {
        throw new Error('NotAllowedError');
      },
    });
    expect(() => {
      throwingMgr.unlock();
      throwingMgr.play('whistle');
      throwingMgr.dispose();
    }).not.toThrow();
    expect(throwingMgr.getState()).toBe('unavailable');
  });

  it('kẹp âm lượng trong [0, 1] và xử lý an toàn khi resume reject', () => {
    const fakeCtx = {
      state: 'suspended' as AudioContextState,
      currentTime: 0,
      sampleRate: 44100,
      destination: {} as AudioDestinationNode,
      resume: () => Promise.reject(new Error('Autoplay blocked')),
      close: () => Promise.resolve(),
      createGain: () => ({
        gain: {
          value: 1,
          setValueAtTime: () => undefined,
          linearRampToValueAtTime: () => undefined,
          exponentialRampToValueAtTime: () => undefined,
        },
        connect: () => undefined,
        disconnect: () => undefined,
      }),
      createBuffer: (_ch: number, len: number) => ({
        getChannelData: () => new Float32Array(len),
      }),
    } as unknown as AudioContext;

    const mgr = createAudioManager({
      createContext: () => fakeCtx,
    });

    expect(mgr.getState()).toBe('uninitialized');
    expect(() => mgr.unlock()).not.toThrow();
    expect(mgr.getState()).toBe('suspended');

    mgr.setMasterVolume(2.5);
    mgr.setSfxVolume(-1);
    expect(mgr.getVolumes()).toEqual({ master: 1, sfx: 0 });
    expect(() => mgr.dispose()).not.toThrow();
  });
});
