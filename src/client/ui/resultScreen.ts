import { perfectRatePercent } from '@shared/match/matchStats';
import type { GameMode, MatchStats, PlayerIndex } from '@shared/types';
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
  /** Whole-match statistics rendered in the stats table, per GAME_SPEC §11. */
  stats?: Readonly<MatchStats> | undefined;
  /** Online rematch already requested by local player (`Đang chờ đối thủ…`). */
  rematchRequested?: boolean | undefined;
}

/** Actions of the result screen. */
export interface ResultScreenCallbacks {
  onRematch(): void;
  onQuitToMenu(): void;
}

/** Result screen (`data-testid="result-screen"`): winner, per-game scores, and match statistics. */
export interface ResultScreen {
  /** Show or hide the screen; the rematch button takes focus each time it appears. */
  setVisible(visible: boolean): void;
  /** Write the winner, per-game scores, and match statistics. */
  render(view: ResultView): void;
  /** Remove the screen element. */
  dispose(): void;
}

/** Separator between game scores, for example "5–2 · 3–5 · 5–1". */
const GAME_SCORE_SEPARATOR = ' · ';

function formatPairStat(a: string, b: string): string {
  return `${a}  /  ${b}`;
}

function createStatRow(labelText: string, testId: string): { row: HTMLElement; val: HTMLElement } {
  const row = createEl('div', 'result-stat-row');
  const label = createEl('span', 'result-stat-label');
  label.textContent = labelText;
  const val = createEl('span', 'result-stat-value', testId);
  val.textContent = VI.result.stats.none;
  row.append(label, val);
  return { row, val };
}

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

  const panel = createEl('div', 'match-panel match-panel--wide');
  const title = createEl('h2', 'match-title');
  title.textContent = VI.result.title;
  const winner = createEl('div', 'result-winner', 'result-winner');
  const score = createEl('div', 'result-score', 'result-score');

  const statsBox = createEl('div', 'result-stats', 'result-stats');
  const statsHeading = createEl('div', 'result-stats-heading');
  statsHeading.textContent = VI.result.stats.title;
  const smashesRow = createStatRow(VI.result.stats.smashes, 'result-stat-smashes');
  const fastestRow = createStatRow(VI.result.stats.fastestSmash, 'result-stat-fastest-smash');
  const longestRow = createStatRow(VI.result.stats.longestRally, 'result-stat-longest-rally');
  const perfectRow = createStatRow(VI.result.stats.perfectRate, 'result-stat-perfect-rate');
  statsBox.append(statsHeading, smashesRow.row, fastestRow.row, longestRow.row, perfectRow.row);

  const rematch = createEl('button', 'match-btn match-btn--primary', 'result-rematch');
  rematch.type = 'button';
  rematch.textContent = VI.result.rematch;
  rematch.addEventListener('click', callbacks.onRematch);

  const toMenu = createEl('button', 'match-btn', 'result-to-menu');
  toMenu.type = 'button';
  toMenu.textContent = VI.result.toMenu;
  toMenu.addEventListener('click', callbacks.onQuitToMenu);

  panel.append(title, winner, score, statsBox, rematch, toMenu);
  root.appendChild(panel);
  parent.appendChild(root);

  const renderStats = (view: ResultView): void => {
    const s = view.stats;
    if (!s) {
      setText(smashesRow.val, VI.result.stats.none);
      setText(fastestRow.val, VI.result.stats.none);
      setText(longestRow.val, VI.result.stats.none);
      setText(perfectRow.val, VI.result.stats.none);
      return;
    }
    const mode = view.mode ?? 'local';
    const p1Name = playerLabel(0, mode);
    const p2Name = playerLabel(1, mode);
    const [p1, p2] = s.players;

    setText(
      smashesRow.val,
      formatPairStat(`${p1Name}: ${p1.smashCount}`, `${p2Name}: ${p2.smashCount}`),
    );

    const f1 =
      p1.fastestSmashKmh > 0
        ? fillTemplate(VI.result.stats.kmhUnit, { v: Math.round(p1.fastestSmashKmh) })
        : VI.result.stats.none;
    const f2 =
      p2.fastestSmashKmh > 0
        ? fillTemplate(VI.result.stats.kmhUnit, { v: Math.round(p2.fastestSmashKmh) })
        : VI.result.stats.none;
    setText(fastestRow.val, formatPairStat(f1, f2));

    setText(
      longestRow.val,
      s.longestRallyHits > 0
        ? fillTemplate(VI.result.stats.hitsUnit, { n: s.longestRallyHits })
        : VI.result.stats.none,
    );

    const r1 = perfectRatePercent(p1);
    const r2 = perfectRatePercent(p2);
    const pr1 =
      r1 !== null
        ? fillTemplate(VI.result.stats.percentUnit, { p: r1 })
        : VI.result.stats.none;
    const pr2 =
      r2 !== null
        ? fillTemplate(VI.result.stats.percentUnit, { p: r2 })
        : VI.result.stats.none;
    setText(perfectRow.val, formatPairStat(`${p1Name}: ${pr1}`, `${p2Name}: ${pr2}`));
  };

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
    const waitingRematch = Boolean(view.rematchRequested);
    rematch.disabled = waitingRematch;
    setText(rematch, waitingRematch ? VI.online.rematchWaiting : VI.result.rematch);
    renderStats(view);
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
