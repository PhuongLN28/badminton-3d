import './matchUi.css';
import { getJerseyHudAccentHex } from '@shared/characters';
import type { ClientLobbyMsg } from '@shared/net/protocol';
import type {
  ActiveEffectSnapshot,
  CameraMode,
  CharacterId,
  DifficultyPreset,
  GameMode,
  MatchPhase,
  MatchStats,
  PlayerIndex,
  Ruleset,
  ShuttleType,
  SimEvent,
} from '@shared/types';
import type { OnlineConnectErrorCode } from '../net/colyseusTransport';
import { createCharacterPreview } from './characterPreview';
import { createCharacterSelectScreen } from './characterSelectScreen';
import {
  loadCharacterSelection,
  saveCharacterSelection,
  selectionToMatchConfig,
  type CharacterSelection,
} from './characterStore';
import { createEl, fillTemplate, formatScorePair, playerLabel } from './domUtil';
import { createEquipmentScreen } from './equipmentScreen';
import {
  equipmentSelectionToMatchConfig,
  loadEquipmentSelection,
  saveEquipmentSelection,
  sanitizeEquipmentSelection,
  type EquipmentSelection,
} from './equipmentStore';
import { createGuideScreen } from './guideScreen';
import { createHud } from './hud';
import { VI } from './i18n/vi';
import {
  createMenu,
  type LocalMatchChoice,
  type MenuFocusTarget,
  type PveMatchChoice,
} from './menu';
import { createOnlineScreen, type OnlineLobbyViewState } from './onlineScreen';
import { createPauseMenu } from './pauseMenu';
import { createPracticeToolbar } from './practiceToolbar';
import { createResultScreen } from './resultScreen';
import { loadRuleset, saveRuleset } from './rulesetStore';
import { createSettingsScreen } from './settingsScreen';
import { DEFAULT_GAME_SETTINGS, type GameSettings } from './settingsStore';

/**
 * Read-only match numbers the UI needs. The caller copies them from the simulation after every step
 * or control command; the UI never writes them back (AGENTS §5.2).
 */
export interface MatchUiView {
  /** Active match mode (defaults to `'local'` when omitted). */
  mode?: GameMode | undefined;
  /** Active AI difficulty preset. */
  difficulty?: DifficultyPreset | undefined;
  /** Current match phase. */
  phase: MatchPhase;
  /** Phase the match was paused from, `null` when not paused. */
  pausedFrom: MatchPhase | null;
  /** Points in the current game, [P1, P2]. */
  score: readonly [number, number];
  /** Games won so far, [P1, P2]. */
  games: readonly [number, number];
  /** Who serves. */
  server: PlayerIndex;
  /** Current game number, 1-based. */
  gameNumber: number;
  /** Match winner, `null` while the match is not decided. */
  matchWinner: PlayerIndex | null;
  /** Final score of every finished game, [P1, P2] per game, oldest first. */
  gameScores: readonly (readonly [number, number])[];
  /** Whole-match statistics for the result screen. */
  stats?: Readonly<MatchStats> | undefined;
  /** Normalized sprint stamina `[0, 1]` for `[P1, P2]`. */
  stamina?: readonly [number, number] | undefined;
  /** Active camera mode shown on the HUD. */
  cameraMode?: CameraMode | undefined;
  /** Active character ids `[P1, P2]` for HUD labels and theme accents. */
  characters?: readonly [CharacterId, CharacterId] | undefined;
  /** Active jersey color indices `[P1, P2]` for HUD theme accents. */
  jerseys?: readonly [number, number] | undefined;
  /** Active match ruleset (`'competitive'` | `'fun'`, Phase 11). */
  ruleset?: Ruleset | undefined;
  /** Active Fun-mode power-up effects on P1. */
  p1Effects?: readonly ActiveEffectSnapshot[] | undefined;
  /** Active Fun-mode power-up effects on P2. */
  p2Effects?: readonly ActiveEffectSnapshot[] | undefined;
  /** True while Slow-Mo is actively slowing time in Fun mode. */
  slowMoActive?: boolean | undefined;
  /** Online local player seat (`0` or `1`). */
  localSeat?: PlayerIndex | undefined;
  /** Measured RTT ping in ms for online mode. */
  pingMs?: number | undefined;
  /** True when RTT exceeds `NET_HIGH_PING_WARN_MS`. */
  highPing?: boolean | undefined;
  /** Reason the online match paused (`'disconnect'`). */
  pauseReason?: '' | 'disconnect' | undefined;
  /** Remaining reconnect grace period (seconds). */
  reconnectRemainingS?: number | undefined;
  /** True when local client temporarily lost connection and is reconnecting. */
  onlineDisconnected?: boolean | undefined;
  /** True after local player clicked Rematch in online result screen. */
  rematchRequested?: boolean | undefined;
}

/** Actions the UI asks for; the caller maps each to a match control command or setting change. */
export interface MatchUiCallbacks {
  initialSettings?: Readonly<GameSettings>;
  initialRuleset?: Ruleset;
  initialCharacters?: Readonly<CharacterSelection>;
  initialEquipment?: Readonly<EquipmentSelection>;
  onStartPve?(choice: PveMatchChoice): void;
  onSelectDifficulty?(difficulty: DifficultyPreset): void;
  onRulesetChange?(ruleset: Ruleset): void;
  onStartLocal(choice: LocalMatchChoice): void;
  onCharacterSelectionChange?(next: CharacterSelection): void;
  onEquipmentSelectionChange?(next: EquipmentSelection): void;
  onPracticeModeChange?(active: boolean): void;
  onPracticeShuttleChange?(shuttleType: ShuttleType): void;
  onPracticeToss?(): void;
  onResume(): void;
  onRestart(): void;
  onQuitToMenu(): void;
  onRematch(): void;
  onOnlineCreateRoom?(): void;
  onOnlineJoinCode?(code: string): void;
  onOnlineQuickMatch?(): void;
  onOnlineLobbyChange?(patch: ClientLobbyMsg): void;
  onOnlineToggleReady?(nextReady: boolean): void;
  onOnlineLeaveRoom?(): void;
  onSettingsChange?(next: GameSettings): void;
  onUiClick?(): void;
}

type MenuSubScreen =
  | 'main'
  | 'settings'
  | 'guide'
  | 'online'
  | 'characterSelect'
  | 'equipment'
  | 'practice';

/** Match UI: menu, sub-screens (settings/guide/online), HUD, pause menu and result screen. */
export interface MatchUi {
  sync(view: Readonly<MatchUiView>): void;
  syncSettings(settings: Readonly<GameSettings>): void;
  /** Close any open MENU sub-screen on Escape; returns `true` if one was closed. */
  closeSubScreenOnEscape(): boolean;
  /** Whether a full-screen MENU modal dialog currently covers the viewport. */
  hasModalOverlay(): boolean;
  openOnlineScreen(): void;
  setOnlineConnecting(connecting: boolean): void;
  setOnlineError(code: OnlineConnectErrorCode | null): void;
  setOnlineLobby(view: OnlineLobbyViewState | null): void;
  onEvents(events: readonly SimEvent[]): void;
  update(dtS: number): void;
  dispose(): void;
}

interface GameEndInfo {
  winner: PlayerIndex;
  scores: readonly [number, number];
}

function keepsRallyPopup(phase: MatchPhase | null): boolean {
  return (
    phase === 'POINT_END' || phase === 'GAME_END' || phase === 'MATCH_END' || phase === 'PAUSED'
  );
}

/**
 * Create the match UI inside `root` and import its stylesheet.
 */
export function createMatchUi(root: HTMLElement, callbacks: MatchUiCallbacks): MatchUi {
  const ui = createEl('div', 'match-ui');
  root.appendChild(ui);

  let currentSettings: GameSettings = {
    ...(callbacks.initialSettings ?? DEFAULT_GAME_SETTINGS),
  };
  let currentCharSelection: CharacterSelection = callbacks.initialCharacters
    ? {
        p1Character: callbacks.initialCharacters.p1Character,
        p2Character: callbacks.initialCharacters.p2Character,
        p1Jerseys: { ...callbacks.initialCharacters.p1Jerseys },
        p2Jerseys: { ...callbacks.initialCharacters.p2Jerseys },
      }
    : loadCharacterSelection();
  let currentEquipSelection: EquipmentSelection = callbacks.initialEquipment
    ? sanitizeEquipmentSelection(callbacks.initialEquipment)
    : loadEquipmentSelection();
  let pendingMode: Extract<GameMode, 'pve' | 'local'> = 'pve';
  let pendingPveChoice: PveMatchChoice | null = null;
  let pendingLocalChoice: LocalMatchChoice | null = null;
  let practiceShuttle: ShuttleType = 'feather';
  let subScreen: MenuSubScreen = 'main';
  let lastOpener: MenuFocusTarget = 'pve';
  let latestPhase: MatchPhase = 'MENU';

  const clickSfx = (): void => callbacks.onUiClick?.();

  const applyThemeColors = (
    chars: readonly [CharacterId, CharacterId],
    jerseys: readonly [number, number],
  ): void => {
    ui.style.setProperty('--p1-color', getJerseyHudAccentHex(chars[0], jerseys[0]));
    ui.style.setProperty('--p2-color', getJerseyHudAccentHex(chars[1], jerseys[1]));
  };

  const setSubScreen = (next: MenuSubScreen, opener?: MenuFocusTarget): void => {
    if (opener !== undefined) {
      lastOpener = opener;
    }
    const wasSub = subScreen !== 'main';
    const wasPractice = subScreen === 'practice';
    subScreen = next;
    if (next === 'practice' && !wasPractice) {
      practiceShuttle = 'feather';
      practiceToolbar.setShuttleType('feather');
      callbacks.onPracticeShuttleChange?.('feather');
      callbacks.onPracticeModeChange?.(true);
    } else if (next !== 'practice' && wasPractice) {
      practiceShuttle = 'feather';
      practiceToolbar.setShuttleType('feather');
      callbacks.onPracticeShuttleChange?.('feather');
      callbacks.onPracticeModeChange?.(false);
    }
    syncSubScreens();
    if (next === 'settings') {
      settingsScreen.focusPrimary();
    } else if (next === 'guide') {
      guideScreen.focusPrimary();
    } else if (next === 'online') {
      onlineScreen.focusPrimary();
    } else if (next === 'characterSelect') {
      characterSelectScreen.focusPrimary();
    } else if (next === 'equipment') {
      equipmentScreen.focusPrimary();
    } else if (next === 'practice') {
      practiceToolbar.focusPrimary();
    } else if (wasSub && latestPhase === 'MENU') {
      menu.focusTarget(lastOpener);
    }
  };

  const menu = createMenu(ui, {
    initialPointsToWin: currentSettings.pointsToWin,
    initialGamesToWin: currentSettings.gamesToWin,
    initialRuleset: callbacks.initialRuleset ?? loadRuleset(),
    onStartLocal: (choice) => {
      pendingMode = 'local';
      pendingLocalChoice = choice;
      pendingPveChoice = null;
      characterSelectScreen.open('local', currentCharSelection, currentEquipSelection);
      setSubScreen('characterSelect', 'local');
    },
    onStartPve: (choice) => {
      pendingMode = 'pve';
      pendingPveChoice = choice;
      pendingLocalChoice = null;
      characterSelectScreen.open('pve', currentCharSelection, currentEquipSelection);
      setSubScreen('characterSelect', 'pve');
    },
    onSelectDifficulty: (difficulty) => callbacks.onSelectDifficulty?.(difficulty),
    onSelectRuleset: (ruleset) => {
      saveRuleset(ruleset);
      callbacks.onRulesetChange?.(ruleset);
    },
    onChangeMatchRules: (choice) => {
      currentSettings = {
        ...currentSettings,
        pointsToWin: choice.pointsToWin,
        gamesToWin: choice.gamesToWin,
      };
      settingsScreen.sync(currentSettings);
      callbacks.onSettingsChange?.(currentSettings);
    },
    onOpenPractice: () => setSubScreen('practice', 'practice'),
    onOpenOnline: () => setSubScreen('online', 'online'),
    onOpenSettings: () => setSubScreen('settings', 'settings'),
    onOpenGuide: () => setSubScreen('guide', 'guide'),
    onUiClick: clickSfx,
  });

  const settingsScreen = createSettingsScreen(ui, currentSettings, {
    onChange: (next) => {
      currentSettings = { ...next };
      menu.syncChoices(currentSettings.pointsToWin, currentSettings.gamesToWin);
      callbacks.onSettingsChange?.(currentSettings);
    },
    onBack: () => setSubScreen('main'),
    onUiClick: clickSfx,
  });

  const guideScreen = createGuideScreen(ui, {
    onBack: () => setSubScreen('main'),
    onUiClick: clickSfx,
  });

  const onlineScreen = createOnlineScreen(ui, {
    onBack: () => setSubScreen('main'),
    ...(callbacks.onOnlineCreateRoom ? { onCreateRoom: callbacks.onOnlineCreateRoom } : {}),
    ...(callbacks.onOnlineJoinCode ? { onJoinByCode: callbacks.onOnlineJoinCode } : {}),
    ...(callbacks.onOnlineQuickMatch ? { onQuickMatch: callbacks.onOnlineQuickMatch } : {}),
    ...(callbacks.onOnlineLobbyChange ? { onLobbyChange: callbacks.onOnlineLobbyChange } : {}),
    ...(callbacks.onOnlineToggleReady ? { onToggleReady: callbacks.onOnlineToggleReady } : {}),
    ...(callbacks.onOnlineLeaveRoom ? { onLeaveRoom: callbacks.onOnlineLeaveRoom } : {}),
    onUiClick: clickSfx,
  });

  const disconnectOverlay = createEl('div', 'match-overlay', 'online-disconnect-pause');
  disconnectOverlay.hidden = true;
  const disconnectPanel = createEl('div', 'match-panel');
  const disconnectTitle = createEl('h2', 'match-title');
  disconnectTitle.textContent = VI.online.disconnectPauseTitle;
  const disconnectMsg = createEl('p', 'online-notice');
  const disconnectLeaveBtn = createEl('button', 'match-btn', 'online-disconnect-leave');
  disconnectLeaveBtn.type = 'button';
  disconnectLeaveBtn.textContent = VI.online.leaveRoom;
  disconnectLeaveBtn.addEventListener('click', () => {
    clickSfx();
    callbacks.onOnlineLeaveRoom?.();
  });
  disconnectPanel.append(disconnectTitle, disconnectMsg, disconnectLeaveBtn);
  disconnectOverlay.appendChild(disconnectPanel);
  ui.appendChild(disconnectOverlay);

  const reconnectingBanner = createEl('div', 'online-reconnecting-banner', 'online-reconnecting');
  reconnectingBanner.hidden = true;
  ui.appendChild(reconnectingBanner);

  const sharedPreview = createCharacterPreview();

  const characterSelectScreen = createCharacterSelectScreen(ui, currentCharSelection, {
    onSelectionChange: (next) => {
      currentCharSelection = next;
      saveCharacterSelection(currentCharSelection);
      callbacks.onCharacterSelectionChange?.(currentCharSelection);
    },
    onStart: (next, mode) => {
      pendingMode = mode;
      currentCharSelection = next;
      saveCharacterSelection(currentCharSelection);
      callbacks.onCharacterSelectionChange?.(currentCharSelection);
      equipmentScreen.open(mode, currentCharSelection, currentEquipSelection);
      setSubScreen('equipment');
    },
    onBack: () => setSubScreen('main'),
    onUiClick: clickSfx,
  }, sharedPreview);

  const equipmentScreen = createEquipmentScreen(ui, currentEquipSelection, {
    onSelectionChange: (next) => {
      currentEquipSelection = next;
      saveEquipmentSelection(currentEquipSelection);
      callbacks.onEquipmentSelectionChange?.(currentEquipSelection);
    },
    onStart: (next, mode) => {
      currentEquipSelection = next;
      saveEquipmentSelection(currentEquipSelection);
      callbacks.onEquipmentSelectionChange?.(currentEquipSelection);
      const matchCharCfg = selectionToMatchConfig(currentCharSelection, mode);
      const matchEquipCfg = equipmentSelectionToMatchConfig(
        currentEquipSelection,
        matchCharCfg.characters,
        mode,
      );
      if (mode === 'pve' && pendingPveChoice !== null) {
        callbacks.onStartPve?.({ ...pendingPveChoice, ...matchCharCfg, equipment: matchEquipCfg });
      } else if (pendingLocalChoice !== null) {
        callbacks.onStartLocal({ ...pendingLocalChoice, ...matchCharCfg, equipment: matchEquipCfg });
      }
    },
    onBack: () => {
      characterSelectScreen.open(pendingMode, currentCharSelection, currentEquipSelection);
      setSubScreen('characterSelect');
    },
    onUiClick: clickSfx,
  }, sharedPreview);

  const practiceToolbar = createPracticeToolbar(ui, {
    onSelectShuttle: (type) => {
      practiceShuttle = type;
      practiceToolbar.setShuttleType(type);
      callbacks.onPracticeShuttleChange?.(type);
    },
    onToss: () => callbacks.onPracticeToss?.(),
    onBackToMenu: () => setSubScreen('main'),
    onUiClick: clickSfx,
  });

  const hud = createHud(ui);
  const pauseMenu = createPauseMenu(ui, {
    onResume: () => {
      clickSfx();
      callbacks.onResume();
    },
    onRestart: () => {
      clickSfx();
      callbacks.onRestart();
    },
    onQuitToMenu: () => {
      clickSfx();
      callbacks.onQuitToMenu();
    },
  });
  const result = createResultScreen(ui, {
    onRematch: () => {
      clickSfx();
      callbacks.onRematch();
    },
    onQuitToMenu: () => {
      clickSfx();
      callbacks.onQuitToMenu();
    },
  });

  function syncSubScreens(): void {
    const inMenu = latestPhase === 'MENU';
    menu.setVisible(inMenu && subScreen === 'main');
    settingsScreen.setVisible(inMenu && subScreen === 'settings');
    guideScreen.setVisible(inMenu && subScreen === 'guide');
    onlineScreen.setVisible(inMenu && subScreen === 'online');
    characterSelectScreen.setVisible(inMenu && subScreen === 'characterSelect');
    equipmentScreen.setVisible(inMenu && subScreen === 'equipment');
    practiceToolbar.setVisible(inMenu && subScreen === 'practice');
    practiceToolbar.setShuttleType(practiceShuttle);
  }

  let prevPhase: MatchPhase | null = null;
  let gameEnd: GameEndInfo | null = null;
  let bannerPhase: MatchPhase | null = null;
  let bannerServer: PlayerIndex = 0;
  let bannerLocalSeat: PlayerIndex = 0;
  let bannerGame = 0;
  let bannerStamp = -1;
  let bannerMode: GameMode = 'local';
  let gameEndStamp = 0;
  let lastRematchRequested = false;

  const bannerText = (shown: MatchPhase | null, view: Readonly<MatchUiView>): string | null => {
    const mode = view.mode ?? 'local';
    if (shown === 'MATCH_INTRO') {
      return fillTemplate(VI.banner.intro, { n: view.gameNumber });
    }
    if (shown === 'AWAIT_SERVE') {
      if (mode === 'online') {
        const selfSeat = view.localSeat ?? 0;
        return view.server === selfSeat ? VI.online.serveHintSelf : VI.online.serveHintOpponent;
      }
      if (view.server === 0) {
        return mode === 'pve' ? VI.banner.serveHintP1Pve : VI.banner.serveHintP1;
      }
      return mode === 'pve' ? VI.banner.serveHintBot : VI.banner.serveHintP2;
    }
    if (shown === 'GAME_END' && gameEnd !== null) {
      return fillTemplate(VI.banner.gameEnd, {
        P: playerLabel(gameEnd.winner, mode),
        n: view.gameNumber,
        score: formatScorePair(gameEnd.scores[0], gameEnd.scores[1]),
      });
    }
    return null;
  };

  const syncBanner = (shown: MatchPhase | null, view: Readonly<MatchUiView>): void => {
    const mode = view.mode ?? 'local';
    const localSeat = view.localSeat ?? 0;
    if (
      shown === bannerPhase &&
      view.server === bannerServer &&
      localSeat === bannerLocalSeat &&
      view.gameNumber === bannerGame &&
      gameEndStamp === bannerStamp &&
      mode === bannerMode
    ) {
      return;
    }
    bannerPhase = shown;
    bannerServer = view.server;
    bannerLocalSeat = localSeat;
    bannerGame = view.gameNumber;
    bannerStamp = gameEndStamp;
    bannerMode = mode;
    hud.setBanner(bannerText(shown, view));
  };

  const sync = (view: Readonly<MatchUiView>): void => {
    const phase = view.phase;
    const mode = view.mode ?? 'local';
    latestPhase = phase;
    if (phase !== 'MENU' && subScreen !== 'main') {
      subScreen = 'main';
    }
    const shown = phase === 'PAUSED' ? view.pausedFrom : phase;

    syncSubScreens();
    hud.setVisible(phase !== 'MENU');
    pauseMenu.setVisible(phase === 'PAUSED' && mode !== 'online');

    const showDisconnectPause =
      mode === 'online' && phase === 'PAUSED' && view.pauseReason === 'disconnect';
    if (disconnectOverlay.hidden === showDisconnectPause) {
      disconnectOverlay.hidden = !showDisconnectPause;
    }
    if (showDisconnectPause) {
      const rem = Math.max(0, Math.round(view.reconnectRemainingS ?? 0));
      disconnectMsg.textContent = fillTemplate(VI.online.disconnectPauseBody, { s: rem });
    }

    const showReconnecting = mode === 'online' && Boolean(view.onlineDisconnected);
    if (reconnectingBanner.hidden === showReconnecting) {
      reconnectingBanner.hidden = !showReconnecting;
    }
    if (showReconnecting) {
      const rem = Math.max(0, Math.round(view.reconnectRemainingS ?? 20));
      reconnectingBanner.textContent = fillTemplate(VI.online.reconnectingText, { s: rem });
    }

    const rematchReq = Boolean(view.rematchRequested);
    if (phase === 'MATCH_END' && (prevPhase !== 'MATCH_END' || rematchReq !== lastRematchRequested)) {
      lastRematchRequested = rematchReq;
      result.render(view);
    }
    result.setVisible(phase === 'MATCH_END');
    prevPhase = phase;

    if (phase !== 'MENU') {
      if (view.characters && view.jerseys) {
        applyThemeColors(view.characters, view.jerseys);
      }
      hud.update(view);
    } else {
      const previewCfg = selectionToMatchConfig(currentCharSelection, 'local');
      applyThemeColors(previewCfg.characters, previewCfg.jerseys);
    }
    if (!keepsRallyPopup(shown)) {
      hud.hideRallyEnd();
    }
    if (shown === 'RALLY' || shown === 'MATCH_INTRO' || shown === 'MENU') {
      gameEnd = null;
    }
    syncBanner(shown, view);
  };

  const syncSettings = (next: Readonly<GameSettings>): void => {
    currentSettings = { ...next };
    settingsScreen.sync(currentSettings);
    menu.syncChoices(currentSettings.pointsToWin, currentSettings.gamesToWin);
  };

  const closeSubScreenOnEscape = (): boolean => {
    if (latestPhase === 'MENU' && subScreen !== 'main') {
      clickSfx();
      setSubScreen('main');
      return true;
    }
    return false;
  };

  const onEvents = (events: readonly SimEvent[]): void => {
    for (const ev of events) {
      if (ev.type === 'rallyEnd') {
        hud.showRallyEnd(ev.winner, ev.reason);
      } else if (ev.type === 'gameEnd') {
        gameEnd = { winner: ev.winner, scores: ev.scores };
        gameEndStamp += 1;
      }
    }
  };

  return {
    sync,
    syncSettings,
    closeSubScreenOnEscape,
    hasModalOverlay: () => latestPhase === 'MENU' && subScreen !== 'main' && subScreen !== 'practice',
    openOnlineScreen: () => setSubScreen('online', 'online'),
    setOnlineConnecting: (connecting) => onlineScreen.setConnecting(connecting),
    setOnlineError: (code) => onlineScreen.setError(code),
    setOnlineLobby: (lobby) => onlineScreen.setLobby(lobby),
    onEvents,
    update: (dtS) => hud.tick(dtS),
    dispose: () => {
      menu.dispose();
      settingsScreen.dispose();
      guideScreen.dispose();
      onlineScreen.dispose();
      characterSelectScreen.dispose();
      equipmentScreen.dispose();
      sharedPreview.dispose();
      practiceToolbar.dispose();
      hud.dispose();
      pauseMenu.dispose();
      result.dispose();
      disconnectOverlay.remove();
      reconnectingBanner.remove();
      ui.remove();
    },
  };
}
