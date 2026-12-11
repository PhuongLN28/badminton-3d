import type {
  AudioContextStatus,
  BadmintonTestHooks,
  CameraMode,
  Equipment,
  InputFrame,
  ItemId,
  MatchConfig,
  PlayerIndex,
  SimEvent,
  TestSnapshot,
  Vec3,
} from '@shared/types';

declare global {
  interface Window {
    __BADMINTON__?: BadmintonTestHooks;
  }
}

/** Determine whether `window.__BADMINTON__` should be exposed per AGENTS.md §5.8. */
export function shouldEnableTestHooks(isDev: boolean, search: string): boolean {
  if (isDev) {
    return true;
  }
  const params = new URLSearchParams(search);
  return params.get('test') === '1';
}

/** Adapter supplied by the client runtime to power `window.__BADMINTON__`. */
export interface TestHooksContext {
  getSnapshot(): TestSnapshot;
  getEvents(sinceTick?: number): SimEvent[];
  pause(): void;
  resume(): void;
  step(ticks: number): void;
  setSeed(seed: number): void;
  startMatch?(cfg: Partial<MatchConfig>): void;
  spawnShuttle?(p: Vec3, v: Vec3): void;
  tossShuttle?(player: PlayerIndex): void;
  setPlayerX?(player: PlayerIndex, x: number): void;
  setPlayerPos?(player: PlayerIndex, x: number, z: number): void;
  forceLanding?(x: number, z?: number): void;
  setInput?(player: PlayerIndex, input: Partial<InputFrame>, ticks?: number): void;
  getAudioState?(): AudioContextStatus;
  getCameraMode?(): CameraMode;
  setEquipment?(player: PlayerIndex, eq: Readonly<Partial<Equipment>>): void;
  spawnGiftBox?(x: number, z: number, item: ItemId): boolean;
}

/** Warn (never throw) when a hook is called before the client runtime has wired its callback. */
function warnHookUnavailable(name: string): void {
  console.warn(`[test hooks] ${name} is not wired yet, call ignored`);
}

/**
 * Attach deterministic automated testing hooks onto `window.__BADMINTON__` when permitted.
 * @returns `true` if hooks were installed, `false` otherwise.
 */
export function installTestHooks(
  context: TestHooksContext,
  isDev: boolean = import.meta.env.DEV,
  search: string = window.location.search,
): boolean {
  if (!shouldEnableTestHooks(isDev, search)) {
    return false;
  }

  const hooks: BadmintonTestHooks = {
    getState: () => context.getSnapshot(),
    getEvents: (sinceTick?: number) => context.getEvents(sinceTick),
    pause: () => context.pause(),
    resume: () => context.resume(),
    step: (ticks: number) => context.step(ticks),
    setSeed: (seed: number) => context.setSeed(seed),
    startMatch: (cfg: Partial<MatchConfig>) => {
      if (context.startMatch === undefined) {
        warnHookUnavailable('startMatch');
        return;
      }
      context.startMatch(cfg);
    },
    spawnShuttle: (p: Vec3, v: Vec3) => {
      if (context.spawnShuttle === undefined) {
        warnHookUnavailable('spawnShuttle');
        return;
      }
      context.spawnShuttle(p, v);
    },
    tossShuttle: (player: PlayerIndex) => {
      if (context.tossShuttle === undefined) {
        warnHookUnavailable('tossShuttle');
        return;
      }
      context.tossShuttle(player);
    },
    setPlayerX: (player: PlayerIndex, x: number) => {
      if (context.setPlayerX === undefined) {
        warnHookUnavailable('setPlayerX');
        return;
      }
      context.setPlayerX(player, x);
    },
    setPlayerPos: (player: PlayerIndex, x: number, z: number) => {
      if (context.setPlayerPos === undefined) {
        warnHookUnavailable('setPlayerPos');
        return;
      }
      context.setPlayerPos(player, x, z);
    },
    forceLanding: (x: number, z?: number) => {
      if (context.forceLanding === undefined) {
        warnHookUnavailable('forceLanding');
        return;
      }
      context.forceLanding(x, z);
    },
    setInput: (player: PlayerIndex, input: Partial<InputFrame>, ticks?: number) => {
      context.setInput?.(player, input, ticks);
    },
    getAudioState: () => context.getAudioState?.() ?? 'unavailable',
    getCameraMode: () => context.getCameraMode?.() ?? 'side',
    setEquipment: (player: PlayerIndex, eq: Readonly<Partial<Equipment>>) => {
      if (context.setEquipment === undefined) {
        warnHookUnavailable('setEquipment');
        return;
      }
      context.setEquipment(player, eq);
    },
    spawnGiftBox: (x: number, z: number, item: ItemId): boolean => {
      if (context.spawnGiftBox === undefined) {
        warnHookUnavailable('spawnGiftBox');
        return false;
      }
      return context.spawnGiftBox(x, z, item);
    },
  };

  window.__BADMINTON__ = hooks;
  return true;
}
