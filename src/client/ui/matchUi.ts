import './matchUi.css';
import { getJerseyHudAccentHex } from '@shared/characters';
import type {
  CameraMode,
  CharacterId,
  DifficultyPreset,
  GameMode,
  MatchPhase,
  MatchStats,
  PlayerIndex,
  SimEvent,
} from '@shared/types';
import { createCharacterSelectScreen } from './characterSelectScreen';
import {
  loadCharacterSelection,
  saveCharacterSelection,
  selectionToMatchConfig,
  type CharacterSelection,
} from './characterStore';
import { createEl, fillTemplate, formatScorePair, playerLabel } from './domUtil';
import { createGuideScreen } from './guideScreen';
import { createHud } from './hud';
import { VI } from './i18n/vi';
import {
  createMenu,
  type LocalMatchChoice,
  type MenuFocusTarget,
  type PveMatchChoice,
} from './menu';
import { createOnlineScreen } from './onlineScreen';
import { createPauseMenu } from './pauseMenu';
import { createResultScreen } from './resultScreen';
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
}

/** Actions the UI asks for; the caller maps each to a match control command or setting change. */
export interface MatchUiCallbacks {
  initialSettings?: Readonly<GameSettings>;
  initialCharacters?: Readonly<CharacterSelection>;
  onStartPve?(choice: PveMatchChoice): void;
  onSelectDifficulty?(difficulty: DifficultyPreset): void;
  onStartLocal(choice: LocalMatchChoice): void;
  onCharacterSelectionChange?(next: CharacterSelection): void;
  onResume(): void;
  onRestart(): void;
  onQuitToMenu(): void;
  onRematch(): void;
  onSettingsChange?(next: GameSettings): void;
  onUiClick?(): void;
}

type MenuSubScreen = 'main' | 'settings' | 'guide' | 'online' | 'characterSelect';

/** Match UI: menu, sub-screens (settings/guide/online), HUD, pause menu and result screen. */
export interface MatchUi {
  sync(view: Readonly<MatchUiView>): void;
  syncSettings(settings: Readonly<GameSettings>): void;
  /** Close any open MENU sub-screen on Escape; returns `true` if one was closed. */
  closeSubScreenOnEscape(): boolean;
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
  let pendingPveChoice: PveMatchChoice | null = null;
  let pendingLocalChoice: LocalMatchChoice | null = null;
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
    subScreen = next;
    syncSubScreens();
    if (next === 'settings') {
      settingsScreen.focusPrimary();
    } else if (next === 'guide') {
      guideScreen.focusPrimary();
    } else if (next === 'online') {
      onlineScreen.focusPrimary();
    } else if (next === 'characterSelect') {
      characterSelectScreen.focusPrimary();
    } else if (wasSub && latestPhase === 'MENU') {
      menu.focusTarget(lastOpener);
    }
  };

  const menu = createMenu(ui, {
    initialPointsToWin: currentSettings.pointsToWin,
    initialGamesToWin: currentSettings.gamesToWin,
    onStartLocal: (choice) => {
      pendingLocalChoice = choice;
      pendingPveChoice = null;
      characterSelectScreen.open('local', currentCharSelection);
      setSubScreen('characterSelect', 'local');
    },
    onStartPve: (choice) => {
      pendingPveChoice = choice;
      pendingLocalChoice = null;
      characterSelectScreen.open('pve', currentCharSelection);
      setSubScreen('characterSelect', 'pve');
    },
    onSelectDifficulty: (difficulty) => callbacks.onSelectDifficulty?.(difficulty),
    onChangeMatchRules: (choice) => {
      currentSettings = {
        ...currentSettings,
        pointsToWin: choice.pointsToWin,
        gamesToWin: choice.gamesToWin,
      };
      settingsScreen.sync(currentSettings);
      callbacks.onSettingsChange?.(currentSettings);
    },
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
    onUiClick: clickSfx,
  });

  const characterSelectScreen = createCharacterSelectScreen(ui, currentCharSelection, {
    onSelectionChange: (next) => {
      currentCharSelection = next;
      saveCharacterSelection(currentCharSelection);
      callbacks.onCharacterSelectionChange?.(currentCharSelection);
    },
    onStart: (next, mode) => {
      currentCharSelection = next;
      saveCharacterSelection(currentCharSelection);
      callbacks.onCharacterSelectionChange?.(currentCharSelection);
      const matchCharCfg = selectionToMatchConfig(currentCharSelection, mode);
      if (mode === 'pve' && pendingPveChoice !== null) {
        callbacks.onStartPve?.({ ...pendingPveChoice, ...matchCharCfg });
      } else if (pendingLocalChoice !== null) {
        callbacks.onStartLocal({ ...pendingLocalChoice, ...matchCharCfg });
      }
    },
    onBack: () => setSubScreen('main'),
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
  }

  let prevPhase: MatchPhase | null = null;
  let gameEnd: GameEndInfo | null = null;
  let bannerPhase: MatchPhase | null = null;
  let bannerServer: PlayerIndex = 0;
  let bannerGame = 0;
  let bannerStamp = -1;
  let bannerMode: GameMode = 'local';
  let gameEndStamp = 0;

  const bannerText = (shown: MatchPhase | null, view: Readonly<MatchUiView>): string | null => {
    const mode = view.mode ?? 'local';
    if (shown === 'MATCH_INTRO') {
      return fillTemplate(VI.banner.intro, { n: view.gameNumber });
    }
    if (shown === 'AWAIT_SERVE') {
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
    if (
      shown === bannerPhase &&
      view.server === bannerServer &&
      view.gameNumber === bannerGame &&
      gameEndStamp === bannerStamp &&
      mode === bannerMode
    ) {
      return;
    }
    bannerPhase = shown;
    bannerServer = view.server;
    bannerGame = view.gameNumber;
    bannerStamp = gameEndStamp;
    bannerMode = mode;
    hud.setBanner(bannerText(shown, view));
  };

  const sync = (view: Readonly<MatchUiView>): void => {
    const phase = view.phase;
    latestPhase = phase;
    if (phase !== 'MENU' && subScreen !== 'main') {
      subScreen = 'main';
    }
    const shown = phase === 'PAUSED' ? view.pausedFrom : phase;

    syncSubScreens();
    hud.setVisible(phase !== 'MENU');
    pauseMenu.setVisible(phase === 'PAUSED');
    if (phase === 'MATCH_END' && prevPhase !== 'MATCH_END') {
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
    onEvents,
    update: (dtS) => hud.tick(dtS),
    dispose: () => {
      menu.dispose();
      settingsScreen.dispose();
      guideScreen.dispose();
      onlineScreen.dispose();
      characterSelectScreen.dispose();
      hud.dispose();
      pauseMenu.dispose();
      result.dispose();
      ui.remove();
    },
  };
}
