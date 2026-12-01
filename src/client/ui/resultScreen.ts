import type { GameMode, PlayerIndex } from '@shared/types';
import {
  createEl,
  fillTemplate,
  formatScorePair,
  playerLabel,
  setAttr,
  setText,
  setVisible,
} from './domUtil';
import { VI } from './i18n/vi';

/** Read-only numbers the result screen shows. The screen never decides who won. */
export interface ResultView {
  /** Active match mode (defaults to `'local'` when omitted). */
  mode?: GameMode | undefined;
  /** Match winner, `null` while the match is not decided. */
  matchWinner: PlayerIndex | null;
  /** Final score of every finished game, [P1, P2] per game, oldest first. */
  gameScores: readonly (readonly [number, number])[];
}

/** Actions of the result screen. */
export interface ResultScreenCallbacks {
  onRematch(): void;
  onQuitToMenu(): void;
}

/** Result screen (`data-testid="result-screen"`): winner and the score of each game (D-041, no stats yet). */
export interface ResultScreen {
  /** Show or hide the screen; the rematch button takes focus each time it appears. */
  setVisible(visible: boolean): void;
  /** Write the winner and the per-game scores. */
  render(view: ResultView): void;
  /** Remove the screen element. */
  dispose(): void;
}

/** Separator between game scores, for example "5–2 · 3–5 · 5–1". */
const GAME_SCORE_SEPARATOR = ' · ';

/**
 * Create the result screen, hidden until `setVisible(true)`.
 * @param parent Element that receives the screen.
 * @param callbacks Button actions.
 */
export function createResultScreen(
  parent: HTMLElement,
  callbacks: ResultScreenCallbacks,
): ResultScreen {
  const root = createEl('div', 'match-overlay', 'result-screen');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', VI.result.title);

  const panel = createEl('div', 'match-panel');
  const title = createEl('h2', 'match-title');
  title.textContent = VI.result.title;
  const winner = createEl('div', 'result-winner', 'result-winner');
  const score = createEl('div', 'result-score', 'result-score');

  const rematch = createEl('button', 'match-btn match-btn--primary', 'result-rematch');
  rematch.type = 'button';
  rematch.textContent = VI.result.rematch;
  rematch.addEventListener('click', callbacks.onRematch);

  const toMenu = createEl('button', 'match-btn', 'result-to-menu');
  toMenu.type = 'button';
  toMenu.textContent = VI.result.toMenu;
  toMenu.addEventListener('click', callbacks.onQuitToMenu);

  panel.append(title, winner, score, rematch, toMenu);
  root.appendChild(panel);
  parent.appendChild(root);

  const render = (view: ResultView): void => {
    if (view.matchWinner === null) {
      setText(winner, '');
      winner.removeAttribute('data-winner');
    } else {
      setText(
        winner,
        fillTemplate(VI.result.winner, { P: playerLabel(view.matchWinner, view.mode ?? 'local') }),
      );
      setAttr(winner, 'data-winner', String(view.matchWinner));
    }
    setText(
      score,
      view.gameScores.map((g) => formatScorePair(g[0], g[1])).join(GAME_SCORE_SEPARATOR),
    );
  };

  const show = (visible: boolean): void => {
    const wasHidden = root.hidden;
    setVisible(root, visible);
    if (visible && wasHidden) {
      rematch.focus();
    }
  };

  return { setVisible: show, render, dispose: () => root.remove() };
}
