import { RALLY_POPUP_DURATION_S } from '@shared/config';
import type { GameMode, PlayerIndex, RallyEndReason } from '@shared/types';
import {
  createEl,
  fillTemplate,
  playerLabel,
  restartAnimation,
  setAttr,
  setText,
  setVisible,
} from './domUtil';
import { VI } from './i18n/vi';

/** Read-only match numbers the scoreboard shows. The HUD never computes scores. */
export interface HudView {
  /** Active match mode (defaults to `'local'` when omitted). */
  mode?: GameMode | undefined;
  /** Points in the current game, [P1, P2]. */
  score: readonly [number, number];
  /** Games won so far, [P1, P2]. */
  games: readonly [number, number];
  /** Who serves. */
  server: PlayerIndex;
  /** Current game number, 1-based. */
  gameNumber: number;
}

/** In-match HUD: scoreboard, server marker, rally end popup and phase banner (GAME_SPEC §7.2, §11). */
export interface Hud {
  /** Show or hide the whole HUD. */
  setVisible(visible: boolean): void;
  /** Write the scoreboard; DOM is touched only for values that changed. */
  update(view: HudView): void;
  /** Show the Vietnamese text of a rally end reason for `RALLY_POPUP_DURATION_S` of game time (counted by `tick`). */
  showRallyEnd(winner: PlayerIndex, reason: RallyEndReason): void;
  /** Hide the rally end popup now. */
  hideRallyEnd(): void;
  /** Show banner text, or hide the banner when `null`. */
  setBanner(text: string | null): void;
  /**
   * Advance the popup hide timer by game time: call once per simulation step, never while the match is paused,
   * so the popup lasts as long as the game runs, not as long as the clock does. No timers are used.
   * @param dtS Duration of the simulation step (s).
   */
  tick(dtS: number): void;
  /** Remove the HUD element. */
  dispose(): void;
}

const CLASS_POP = 'hud-rally--pop';

interface SideEls {
  root: HTMLElement;
  name: HTMLElement;
  slot: HTMLElement;
  games: HTMLElement;
  score: HTMLElement;
}

function createSide(index: PlayerIndex): SideEls {
  const n = index + 1;
  const root = createEl('div', `hud-side hud-side--p${n}`);
  const name = createEl('span', 'hud-name');
  name.textContent = index === 0 ? VI.hud.p1 : VI.hud.p2;
  const slot = createEl('span', 'hud-slot');
  const games = createEl('span', 'hud-games', `games-p${n}`);
  games.title = VI.hud.gamesWonHint;
  games.textContent = '0';
  const score = createEl('span', 'hud-score', `score-p${n}`);
  score.textContent = '0';
  root.append(name, slot, games, score);
  return { root, name, slot, games, score };
}

/**
 * Create the HUD (`data-testid="hud"`), hidden until `setVisible(true)`.
 * @param parent Element that receives the HUD.
 */
export function createHud(parent: HTMLElement): Hud {
  const root = createEl('div', 'match-hud', 'hud');
  root.hidden = true;

  const board = createEl('div', 'hud-board');
  const sides = [createSide(0), createSide(1)] as const;
  const center = createEl('div', 'hud-center');
  center.textContent = fillTemplate(VI.hud.game, { n: 1 });
  board.append(sides[0].root, center, sides[1].root);

  const server = createEl('span', 'hud-server', 'server-indicator');
  server.setAttribute('role', 'img');
  server.setAttribute('aria-label', VI.hud.serverHint);
  server.title = VI.hud.serverHint;
  server.setAttribute('data-server', '0');
  sides[0].slot.appendChild(server);

  const rally = createEl('div', 'hud-rally', 'rally-popup');
  rally.setAttribute('role', 'status');
  rally.setAttribute('data-reason', '');
  rally.hidden = true;

  const banner = createEl('div', 'hud-banner', 'phase-banner');
  banner.hidden = true;

  root.append(board, rally, banner);
  parent.appendChild(root);

  // Last written values, compared before each write so a per-step sync stays cheap.
  let lastMode: GameMode = 'local';
  let lastScore0 = 0;
  let lastScore1 = 0;
  let lastGames0 = 0;
  let lastGames1 = 0;
  let lastGameNumber = 1;
  let lastServer: PlayerIndex = 0;
  let popupRemainingS = 0;

  const update = (view: HudView): void => {
    const mode = view.mode ?? 'local';
    if (mode !== lastMode) {
      lastMode = mode;
      setText(sides[1].name, playerLabel(1, mode));
    }
    if (view.score[0] !== lastScore0) {
      lastScore0 = view.score[0];
      setText(sides[0].score, String(lastScore0));
    }
    if (view.score[1] !== lastScore1) {
      lastScore1 = view.score[1];
      setText(sides[1].score, String(lastScore1));
    }
    if (view.games[0] !== lastGames0) {
      lastGames0 = view.games[0];
      setText(sides[0].games, String(lastGames0));
    }
    if (view.games[1] !== lastGames1) {
      lastGames1 = view.games[1];
      setText(sides[1].games, String(lastGames1));
    }
    if (view.gameNumber !== lastGameNumber) {
      lastGameNumber = view.gameNumber;
      setText(center, fillTemplate(VI.hud.game, { n: lastGameNumber }));
    }
    if (view.server !== lastServer) {
      lastServer = view.server;
      sides[lastServer].slot.appendChild(server);
      setAttr(server, 'data-server', String(lastServer));
    }
  };

  const hideRallyEnd = (): void => {
    popupRemainingS = 0;
    setVisible(rally, false);
  };

  const showRallyEnd = (winner: PlayerIndex, reason: RallyEndReason): void => {
    setText(rally, VI.rallyReasons[reason]);
    rally.setAttribute('data-reason', reason);
    rally.setAttribute('data-winner', String(winner));
    setVisible(rally, true);
    restartAnimation(rally, CLASS_POP);
    popupRemainingS = RALLY_POPUP_DURATION_S;
  };

  const setBanner = (text: string | null): void => {
    if (text === null) {
      setVisible(banner, false);
      return;
    }
    setText(banner, text);
    setVisible(banner, true);
  };

  const tick = (dtS: number): void => {
    if (popupRemainingS <= 0 || !Number.isFinite(dtS) || dtS <= 0) {
      return;
    }
    popupRemainingS -= dtS;
    if (popupRemainingS <= 0) {
      hideRallyEnd();
    }
  };

  return {
    setVisible: (visible) => setVisible(root, visible),
    update,
    showRallyEnd,
    hideRallyEnd,
    setBanner,
    tick,
    dispose: () => root.remove(),
  };
}
