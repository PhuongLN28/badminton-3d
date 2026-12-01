import './matchUi.css';
import type { DifficultyPreset, GameMode, MatchPhase, PlayerIndex, SimEvent } from '@shared/types';
import { createEl, fillTemplate, formatScorePair, playerLabel } from './domUtil';
import { createHud } from './hud';
import { VI } from './i18n/vi';
import { createMenu, type LocalMatchChoice, type PveMatchChoice } from './menu';
import { createPauseMenu } from './pauseMenu';
import { createResultScreen } from './resultScreen';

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
}

/** Actions the UI asks for; the caller maps each to a match control command. */
export interface MatchUiCallbacks {
  /** "Chơi với máy" with the difficulty, points and games picked in the menu. */
  onStartPve?(choice: PveMatchChoice): void;
  /** Difficulty preset toggled in the menu. */
  onSelectDifficulty?(difficulty: DifficultyPreset): void;
  /** "2 người 1 máy" with the points and games picked in the menu. */
  onStartLocal(choice: LocalMatchChoice): void;
  /** Pause menu: continue. */
  onResume(): void;
  /** Pause menu: restart the match. */
  onRestart(): void;
  /** Pause menu or result screen: back to the main menu. */
  onQuitToMenu(): void;
  /** Result screen: play again. */
  onRematch(): void;
}

/** Match UI: menu, HUD, pause menu and result screen driven by `sync` and `onEvents`. */
export interface MatchUi {
  /**
   * Show or hide each screen from the view and refresh the HUD. Updates the DOM synchronously,
   * so a test can read it right after a simulation step.
   */
  sync(view: Readonly<MatchUiView>): void;
  /** Feed the events of a step; `rallyEnd` shows the reason popup, `gameEnd` feeds the banner. */
  onEvents(events: readonly SimEvent[]): void;
  /**
   * Advance the rally popup hide timer by game time: call once per simulation step (not per rendered frame),
   * so the popup waits while the match is paused. Without it the popup still disappears when the next point starts.
   * @param dtS Duration of the simulation step (s).
   */
  update(dtS: number): void;
  /** Remove every UI element. */
  dispose(): void;
}

interface GameEndInfo {
  winner: PlayerIndex;
  scores: readonly [number, number];
}

/** The rally end popup belongs to the points that just finished, so a new point clears it. */
function keepsRallyPopup(phase: MatchPhase | null): boolean {
  return (
    phase === 'POINT_END' || phase === 'GAME_END' || phase === 'MATCH_END' || phase === 'PAUSED'
  );
}

/**
 * Create the match UI inside `root` and import its stylesheet.
 * @param root Element that receives the UI (the `#app` container).
 * @param callbacks Actions requested by the player.
 */
export function createMatchUi(root: HTMLElement, callbacks: MatchUiCallbacks): MatchUi {
  const ui = createEl('div', 'match-ui');
  root.appendChild(ui);

  const menu = createMenu(ui, {
    onStartLocal: (choice) => callbacks.onStartLocal(choice),
    onStartPve: (choice) => callbacks.onStartPve?.(choice),
    onSelectDifficulty: (difficulty) => callbacks.onSelectDifficulty?.(difficulty),
  });
  const hud = createHud(ui);
  const pauseMenu = createPauseMenu(ui, {
    onResume: callbacks.onResume,
    onRestart: callbacks.onRestart,
    onQuitToMenu: callbacks.onQuitToMenu,
  });
  const result = createResultScreen(ui, {
    onRematch: callbacks.onRematch,
    onQuitToMenu: callbacks.onQuitToMenu,
  });

  let prevPhase: MatchPhase | null = null;
  let gameEnd: GameEndInfo | null = null;
  // Banner cache: text is rebuilt only when one of these inputs changes.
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
        return VI.banner.serveHintP1;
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
    // While paused the screen behind the pause menu keeps showing what the paused phase shows.
    const shown = phase === 'PAUSED' ? view.pausedFrom : phase;

    menu.setVisible(phase === 'MENU');
    hud.setVisible(phase !== 'MENU');
    pauseMenu.setVisible(phase === 'PAUSED');
    if (phase === 'MATCH_END' && prevPhase !== 'MATCH_END') {
      result.render(view);
    }
    result.setVisible(phase === 'MATCH_END');
    prevPhase = phase;

    if (phase !== 'MENU') {
      hud.update(view);
    }
    if (!keepsRallyPopup(shown)) {
      hud.hideRallyEnd();
    }
    if (shown === 'RALLY' || shown === 'MATCH_INTRO' || shown === 'MENU') {
      gameEnd = null;
    }
    syncBanner(shown, view);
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
    onEvents,
    update: (dtS) => hud.tick(dtS),
    dispose: () => {
      menu.dispose();
      hud.dispose();
      pauseMenu.dispose();
      result.dispose();
      ui.remove();
    },
  };
}
