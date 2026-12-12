import { activeSlowMoRemainingTicks, type PlayerPowerupSlot } from '@shared/items/powerups';
import type { ClientLobbyMsg } from '@shared/net/protocol';
import type {
  AudioContextStatus,
  CameraMode,
  InputFrame,
  ItemId,
  PlayerIndex,
  ReadonlyVec3,
  Ruleset,
  ShuttleType,
  SimEvent,
  TestSnapshot,
} from '@shared/types';

type MutableEffectSnapshot = {
  item: ItemId;
  remainingTicks: number;
  charges: number;
};
import { isTextEntryTarget } from './input/keyboard';
import { isTeleportPhase, type SimHost } from './simHost';
import { installTestHooks } from './testHooks';
import type { CharacterSelection } from './ui/characterStore';
import type { EquipmentSelection } from './ui/equipmentStore';
import { createMatchUi, type MatchUi, type MatchUiView } from './ui/matchUi';
import type { GameSettings } from './ui/settingsStore';

/** Match UI plus the glue that keeps it in step with the simulation. */
export interface MatchBridge {
  /** The UI; feed it the events of each step and the frame time of each render. */
  readonly ui: MatchUi;
  /**
   * Sync the UI with the match state. Call after every simulation step and every control command.
   * When the phase changed to one that teleports players and shuttle, `onTeleport` runs first.
   */
  refresh(): void;
}

/** Optional settings and SFX callbacks passed to `createMatchBridge`. */
export interface MatchBridgeOptions {
  initialSettings?: Readonly<GameSettings>;
  initialRuleset?: Ruleset;
  initialCharacters?: Readonly<CharacterSelection>;
  initialEquipment?: Readonly<EquipmentSelection>;
  onSettingsChange?(next: GameSettings): void;
  onRulesetChange?(ruleset: Ruleset): void;
  onCharacterSelectionChange?(next: CharacterSelection): void;
  onEquipmentSelectionChange?(next: EquipmentSelection): void;
  onCharactersApplied?(): void;
  onPracticeModeChange?(active: boolean): void;
  onPracticeShuttleChange?(shuttleType: ShuttleType): void;
  onPracticeToss?(): void;
  onUiClick?(): void;
  getCameraMode?(): CameraMode;
  getExternalUiPatch?(): Partial<MatchUiView> | null;
  onOnlineCreateRoom?(): void;
  onOnlineJoinCode?(code: string): void;
  onOnlineQuickMatch?(): void;
  onOnlineLobbyChange?(patch: ClientLobbyMsg): void;
  onOnlineToggleReady?(nextReady: boolean): void;
  onOnlineLeaveRoom?(): void;
  onOnlineRematch?(): void;
}

/**
 * Create the match UI inside `container` and wire its buttons to the host (menu start, resume, restart,
 * quit, rematch). The UI only reads the match through one reused view object (AGENTS §5.2).
 * @param onTeleport Called when the phase becomes MENU, MATCH_INTRO or SERVE_SETUP, so the caller can
 *   drop the old flight trail.
 */
export function createMatchBridge(
  host: SimHost,
  container: HTMLElement,
  onTeleport: () => void,
  options: MatchBridgeOptions = {},
): MatchBridge {
  const state = host.match.state;
  const staminaPair: [number, number] = [
    state.rally.players[0].stamina,
    state.rally.players[1].stamina,
  ];
  const makeEffectPool = (): [
    MutableEffectSnapshot,
    MutableEffectSnapshot,
    MutableEffectSnapshot,
    MutableEffectSnapshot,
  ] => [
    { item: 'fireball', remainingTicks: 0, charges: 0 },
    { item: 'slowmo', remainingTicks: 0, charges: 0 },
    { item: 'net_shield', remainingTicks: 0, charges: 0 },
    { item: 'magnet', remainingTicks: 0, charges: 0 },
  ];
  const p1EffectPool = makeEffectPool();
  const p2EffectPool = makeEffectPool();
  const p1EffectsOut: MutableEffectSnapshot[] = [];
  const p2EffectsOut: MutableEffectSnapshot[] = [];
  const syncEffects = (
    slot: Readonly<PlayerPowerupSlot>,
    pool: ReturnType<typeof makeEffectPool>,
    out: MutableEffectSnapshot[],
  ): void => {
    out.length = 0;
    if (slot.fireballCharges > 0) {
      pool[0].charges = slot.fireballCharges;
      pool[0].remainingTicks = 0;
      out.push(pool[0]);
    }
    if (slot.slowmoTicks > 0) {
      pool[1].charges = 0;
      pool[1].remainingTicks = slot.slowmoTicks;
      out.push(pool[1]);
    }
    if (slot.netShieldCharges > 0) {
      pool[2].charges = slot.netShieldCharges;
      pool[2].remainingTicks = 0;
      out.push(pool[2]);
    }
    if (slot.magnetTicks > 0) {
      pool[3].charges = 0;
      pool[3].remainingTicks = slot.magnetTicks;
      out.push(pool[3]);
    }
  };
  const view: MatchUiView = {
    mode: state.cfg.mode,
    difficulty: state.cfg.difficulty,
    phase: state.phase,
    pausedFrom: state.pausedFrom,
    score: state.score,
    games: state.games,
    server: state.server,
    gameNumber: state.gameNumber,
    matchWinner: state.matchWinner,
    gameScores: state.gameScores,
    stats: state.stats,
    stamina: staminaPair,
    cameraMode: options.getCameraMode?.() ?? 'side',
    characters: state.cfg.characters,
    jerseys: state.cfg.jerseys,
    ruleset: state.cfg.ruleset,
    p1Effects: p1EffectsOut,
    p2Effects: p2EffectsOut,
    slowMoActive: false,
  };
  let lastPhase = state.phase;

  const refresh = (): void => {
    const ext = options.getExternalUiPatch?.() ?? null;
    if (ext !== null) {
      const extPhase = ext.phase ?? state.phase;
      if (extPhase !== lastPhase) {
        lastPhase = extPhase;
        if (isTeleportPhase(lastPhase)) {
          onTeleport();
        }
      }
      view.mode = ext.mode ?? 'online';
      view.phase = extPhase;
      view.pausedFrom = ext.pausedFrom ?? null;
      view.score = ext.score ?? state.score;
      view.games = ext.games ?? state.games;
      view.server = ext.server ?? 0;
      view.gameNumber = ext.gameNumber ?? 1;
      view.matchWinner = ext.matchWinner ?? null;
      view.gameScores = ext.gameScores ?? state.gameScores;
      view.stats = ext.stats ?? state.stats;
      view.stamina = ext.stamina ?? staminaPair;
      view.cameraMode = options.getCameraMode?.() ?? 'side';
      view.characters = ext.characters ?? state.cfg.characters;
      view.jerseys = ext.jerseys ?? state.cfg.jerseys;
      view.ruleset = ext.ruleset ?? 'competitive';
      view.p1Effects = ext.p1Effects ?? p1EffectsOut;
      view.p2Effects = ext.p2Effects ?? p2EffectsOut;
      view.slowMoActive = ext.slowMoActive ?? false;
      view.localSeat = ext.localSeat;
      view.pingMs = ext.pingMs;
      view.highPing = ext.highPing;
      view.pauseReason = ext.pauseReason;
      view.reconnectRemainingS = ext.reconnectRemainingS;
      view.onlineDisconnected = ext.onlineDisconnected;
      view.rematchRequested = ext.rematchRequested;
      options.onCharactersApplied?.();
      ui.sync(view);
      return;
    }

    if (state.phase !== lastPhase) {
      lastPhase = state.phase;
      if (isTeleportPhase(lastPhase)) {
        onTeleport();
      }
    }
    view.mode = state.cfg.mode;
    view.difficulty = state.cfg.difficulty;
    view.phase = state.phase;
    view.pausedFrom = state.pausedFrom;
    view.score = state.score;
    view.games = state.games;
    view.server = state.server;
    view.gameNumber = state.gameNumber;
    view.matchWinner = state.matchWinner;
    view.gameScores = state.gameScores;
    view.stats = state.stats;
    staminaPair[0] = state.rally.players[0].stamina;
    staminaPair[1] = state.rally.players[1].stamina;
    view.stamina = staminaPair;
    view.cameraMode = options.getCameraMode?.() ?? 'side';
    view.characters = state.cfg.characters;
    view.jerseys = state.cfg.jerseys;
    view.ruleset = state.cfg.ruleset;
    view.p1Effects = p1EffectsOut;
    view.p2Effects = p2EffectsOut;
    view.localSeat = undefined;
    view.pingMs = undefined;
    view.highPing = undefined;
    view.pauseReason = undefined;
    view.reconnectRemainingS = undefined;
    view.onlineDisconnected = undefined;
    view.rematchRequested = undefined;
    if (state.cfg.ruleset === 'fun') {
      syncEffects(state.powerups.players[0], p1EffectPool, p1EffectsOut);
      syncEffects(state.powerups.players[1], p2EffectPool, p2EffectsOut);
      view.slowMoActive = activeSlowMoRemainingTicks(state.powerups) > 0;
    } else {
      p1EffectsOut.length = 0;
      p2EffectsOut.length = 0;
      view.slowMoActive = false;
    }
    options.onCharactersApplied?.();
    ui.sync(view);
  };

  const ui = createMatchUi(container, {
    ...(options.initialSettings !== undefined ? { initialSettings: options.initialSettings } : {}),
    ...(options.initialRuleset !== undefined ? { initialRuleset: options.initialRuleset } : {}),
    onRulesetChange: (ruleset) => {
      host.setRuleset(ruleset);
      options.onRulesetChange?.(ruleset);
      refresh();
    },
    ...(options.initialCharacters !== undefined
      ? { initialCharacters: options.initialCharacters }
      : {}),
    ...(options.initialEquipment !== undefined
      ? { initialEquipment: options.initialEquipment }
      : {}),
    ...(options.onSettingsChange !== undefined
      ? { onSettingsChange: options.onSettingsChange }
      : {}),
    ...(options.onCharacterSelectionChange !== undefined
      ? { onCharacterSelectionChange: options.onCharacterSelectionChange }
      : {}),
    ...(options.onEquipmentSelectionChange !== undefined
      ? { onEquipmentSelectionChange: options.onEquipmentSelectionChange }
      : {}),
    ...(options.onPracticeModeChange !== undefined
      ? { onPracticeModeChange: options.onPracticeModeChange }
      : {}),
    ...(options.onPracticeShuttleChange !== undefined
      ? { onPracticeShuttleChange: options.onPracticeShuttleChange }
      : {}),
    ...(options.onPracticeToss !== undefined
      ? { onPracticeToss: options.onPracticeToss }
      : {}),
    ...(options.onUiClick !== undefined ? { onUiClick: options.onUiClick } : {}),
    ...(options.onOnlineCreateRoom !== undefined
      ? { onOnlineCreateRoom: options.onOnlineCreateRoom }
      : {}),
    ...(options.onOnlineJoinCode !== undefined
      ? { onOnlineJoinCode: options.onOnlineJoinCode }
      : {}),
    ...(options.onOnlineQuickMatch !== undefined
      ? { onOnlineQuickMatch: options.onOnlineQuickMatch }
      : {}),
    ...(options.onOnlineLobbyChange !== undefined
      ? { onOnlineLobbyChange: options.onOnlineLobbyChange }
      : {}),
    ...(options.onOnlineToggleReady !== undefined
      ? { onOnlineToggleReady: options.onOnlineToggleReady }
      : {}),
    ...(options.onOnlineLeaveRoom !== undefined
      ? { onOnlineLeaveRoom: options.onOnlineLeaveRoom }
      : {}),
    onStartPve: (choice) => {
      host.startMatch({
        mode: 'pve',
        ruleset: choice.ruleset,
        difficulty: choice.difficulty,
        pointsToWin: choice.pointsToWin,
        gamesToWin: choice.gamesToWin,
        ...(choice.characters !== undefined ? { characters: choice.characters } : {}),
        ...(choice.jerseys !== undefined ? { jerseys: choice.jerseys } : {}),
        ...(choice.equipment !== undefined ? { equipment: choice.equipment } : {}),
      });
      refresh();
    },
    onSelectDifficulty: (diff) => {
      host.setDifficulty(diff);
      refresh();
    },
    onStartLocal: (choice) => {
      host.startMatch({
        mode: 'local',
        ruleset: choice.ruleset,
        pointsToWin: choice.pointsToWin,
        gamesToWin: choice.gamesToWin,
        ...(choice.characters !== undefined ? { characters: choice.characters } : {}),
        ...(choice.jerseys !== undefined ? { jerseys: choice.jerseys } : {}),
        ...(choice.equipment !== undefined ? { equipment: choice.equipment } : {}),
      });
      refresh();
    },
    onResume: () => {
      host.resume();
      refresh();
    },
    onRestart: () => {
      host.restart();
      refresh();
    },
    onQuitToMenu: () => {
      if (options.getExternalUiPatch?.() !== null && options.getExternalUiPatch !== undefined) {
        options.onOnlineLeaveRoom?.();
        refresh();
        return;
      }
      host.quitToMenu();
      refresh();
    },
    onRematch: () => {
      if (options.getExternalUiPatch?.() !== null && options.getExternalUiPatch !== undefined) {
        options.onOnlineRematch?.();
        refresh();
        return;
      }
      host.rematch();
      refresh();
    },
  });
  refresh();
  return { ui, refresh };
}

/** Actions the global keys and the tab visibility trigger. */
export interface GlobalInputDeps {
  /** F3 pressed: the debug overlay already toggled itself, show or hide the other debug visuals. */
  onToggleDebug(): void;
  /** Escape pressed in MENU while a sub-screen is open; returns `true` when consumed. */
  onEscapeMenu?(): boolean;
  /** Escape pressed (not a key repeat): pause or resume the match. */
  onTogglePause(): void;
  /** The tab became hidden: pause the match (GAME_SPEC §3, D-039). */
  onTabHidden(): void;
  /** `C` pressed (not a key repeat, outside text inputs): toggle camera mode when allowed. */
  onToggleCamera?(): void;
  /** `T` pressed (not a key repeat, outside text inputs): toss a practice shuttle in Practice mode. */
  onPracticeToss?(): void;
}

/**
 * Attach the window-level keys (F3, Escape) and the tab-hide auto-pause. Player keys are not handled
 * here, they go through `KeyboardInputController` into `InputFrame`s.
 *
 * Keys are heard in the capture phase, because lil-gui stops `keydown` from bubbling out of its controls.
 * F3 works wherever the focus is; Escape is left to the field while a text field has focus (typing).
 * Capture listeners on `window` run in the order they were added, and the debug overlay toggles itself on F3
 * in the capture phase too: attach this after `createDebugOverlay` so `onToggleDebug` sees the new state.
 * @returns A function that removes the listeners.
 */
export function attachGlobalInput(deps: GlobalInputDeps): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'F3') {
      deps.onToggleDebug();
    } else if (event.code === 'Escape' && !event.repeat && !isTextEntryTarget(event.target)) {
      if (deps.onEscapeMenu?.()) {
        return;
      }
      deps.onTogglePause();
    } else if (event.code === 'KeyC' && !event.repeat && !isTextEntryTarget(event.target)) {
      deps.onToggleCamera?.();
    } else if (event.code === 'KeyT' && !event.repeat && !isTextEntryTarget(event.target)) {
      deps.onPracticeToss?.();
    }
  };
  const onVisibilityChange = (): void => {
    if (document.hidden) {
      deps.onTabHidden();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('visibilitychange', onVisibilityChange);
  return () => {
    window.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
}

/** What the test hooks need from the running client. */
export interface TestHookDeps {
  host: SimHost;
  /** Game loop controls; `pause` and `resume` stop and start the fixed-step loop, not the match. */
  loop: { pause(): void; resume(): void; stepManual(ticks: number): void };
  /** Launch a shuttle in the MENU sandbox and reset the shuttle visuals. */
  launchShuttle(p: ReadonlyVec3, v: ReadonlyVec3): void;
  /** Practice toss in the MENU sandbox and reset the shuttle visuals. */
  launchToss(player: PlayerIndex): void;
  /** Refresh the UI and the visuals after a control command changed the match state. */
  afterControl(): void;
  /** Read current Web Audio context state (D-051). */
  getAudioState?(): AudioContextStatus;
  /** Read current gameplay camera mode (`'chase'` or `'side'`, GAME_SPEC §15.21). */
  getCameraMode?(): CameraMode;
  /** Optional online override delegating test hooks when playing online. */
  onlineHooks?: {
    isActive(): boolean;
    getSnapshot(): TestSnapshot | null;
    getEvents(sinceTick?: number): SimEvent[];
    forceLanding(x: number, z?: number): boolean;
    spawnGiftBox(x: number, z: number, item: ItemId): boolean;
    setInput(input: Partial<InputFrame>, ticks?: number): void;
  };
}

/**
 * Install `window.__BADMINTON__` (DEV or `?test=1` only, AGENTS §5.8). Every hook that changes the match
 * state refreshes the UI synchronously, so a test can read the DOM right after the call.
 * @returns `true` when the hooks were installed.
 */
export function wireTestHooks(deps: TestHookDeps): boolean {
  const { host, loop, onlineHooks } = deps;
  return installTestHooks({
    getSnapshot: () => {
      if (onlineHooks?.isActive()) {
        const snap = onlineHooks.getSnapshot();
        if (snap) return snap;
      }
      return host.snapshot();
    },
    getEvents: (sinceTick) => {
      if (onlineHooks?.isActive()) {
        return onlineHooks.getEvents(sinceTick);
      }
      return host.getEvents(sinceTick);
    },
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    step: (ticks) => loop.stepManual(ticks),
    setSeed: (seed) => {
      host.setSeed(seed);
    },
    startMatch: (cfg) => {
      host.startMatch(cfg);
      deps.afterControl();
    },
    spawnShuttle: (p, v) => deps.launchShuttle(p, v),
    tossShuttle: (player) => deps.launchToss(player),
    setPlayerX: (player, x) => {
      host.setPlayerX(player, x);
      deps.afterControl();
    },
    setPlayerPos: (player, x, z) => {
      host.setPlayerPos(player, x, z);
      deps.afterControl();
    },
    forceLanding: (x, z) => {
      if (onlineHooks?.isActive()) {
        onlineHooks.forceLanding(x, z);
        deps.afterControl();
        return;
      }
      host.forceLanding(x, z);
      deps.afterControl();
    },
    setInput: (player, input, ticks) => {
      if (onlineHooks?.isActive()) {
        onlineHooks.setInput(input, ticks);
        return;
      }
      host.setInput(player, input, ticks);
    },
    setEquipment: (player, eq) => {
      host.setEquipment(player, eq);
      deps.afterControl();
    },
    spawnGiftBox: (x, z, item) => {
      if (onlineHooks?.isActive()) {
        const ok = onlineHooks.spawnGiftBox(x, z, item);
        deps.afterControl();
        return ok;
      }
      const ok = host.spawnGiftBox(x, z, item);
      deps.afterControl();
      return ok;
    },
    ...(deps.getAudioState !== undefined ? { getAudioState: deps.getAudioState } : {}),
    ...(deps.getCameraMode !== undefined ? { getCameraMode: deps.getCameraMode } : {}),
  });
}
