import { DEFAULT_MATCH_CONFIG } from '@shared/config';
import type { GamesToWin, PointsToWin } from '@shared/types';
import { createEl, setVisible } from './domUtil';
import { VI } from './i18n/vi';

/** Options picked in the main menu for a local match. */
export interface LocalMatchChoice {
  /** Points needed to win a game (points). */
  pointsToWin: PointsToWin;
  /** Games needed to win the match (games). */
  gamesToWin: GamesToWin;
}

/** Main menu (`data-testid="menu"`): local 2-player entry plus points and games pickers. */
export interface Menu {
  /** Show or hide the menu. */
  setVisible(visible: boolean): void;
  /** Remove the menu element. */
  dispose(): void;
}

interface PointsOption {
  value: PointsToWin;
  label: string;
}

interface GamesOption {
  /** Games needed to win; the test id counts games in the match (1 or 3). */
  gamesToWin: GamesToWin;
  testSuffix: string;
  label: string;
}

const POINTS_OPTIONS: readonly PointsOption[] = [
  { value: 5, label: VI.menu.points5 },
  { value: 11, label: VI.menu.points11 },
  { value: 21, label: VI.menu.points21 },
];

const GAMES_OPTIONS: readonly GamesOption[] = [
  { gamesToWin: 1, testSuffix: '1', label: VI.menu.games1 },
  { gamesToWin: 2, testSuffix: '3', label: VI.menu.games3 },
];

/** A labelled row of toggle buttons where exactly one is pressed (`aria-pressed`). */
function createChoiceGroup<T>(
  label: string,
  options: readonly { value: T; testId: string; text: string }[],
  initial: T,
  onChange: (value: T) => void,
): HTMLElement {
  const group = createEl('div', 'menu-group');
  group.setAttribute('role', 'group');
  const caption = createEl('div', 'menu-caption');
  caption.textContent = label;
  group.setAttribute('aria-label', label);
  const row = createEl('div', 'menu-row');
  const buttons: { button: HTMLButtonElement; value: T }[] = [];

  const refresh = (selected: T): void => {
    for (const entry of buttons) {
      entry.button.setAttribute('aria-pressed', entry.value === selected ? 'true' : 'false');
    }
  };

  for (const option of options) {
    const button = createEl('button', 'match-btn match-btn--choice', option.testId);
    button.type = 'button';
    button.textContent = option.text;
    button.addEventListener('click', () => {
      refresh(option.value);
      onChange(option.value);
    });
    buttons.push({ button, value: option.value });
    row.appendChild(button);
  }
  refresh(initial);
  group.append(caption, row);
  return group;
}

/**
 * Create the main menu, shown by default; the caller hides it with `setVisible(false)` once a match runs.
 * @param parent Element that receives the menu.
 * @param onStartLocal Called with the picked options when "2 người 1 máy" is activated.
 */
export function createMenu(
  parent: HTMLElement,
  onStartLocal: (choice: LocalMatchChoice) => void,
): Menu {
  const root = createEl('div', 'match-menu', 'menu');
  const panel = createEl('div', 'match-panel');

  const title = createEl('h1', 'match-title');
  title.textContent = VI.menu.title;

  let pointsToWin: PointsToWin = DEFAULT_MATCH_CONFIG.pointsToWin;
  let gamesToWin: GamesToWin = DEFAULT_MATCH_CONFIG.gamesToWin;

  const pointsGroup = createChoiceGroup<PointsToWin>(
    VI.menu.pointsLabel,
    POINTS_OPTIONS.map((o) => ({
      value: o.value,
      testId: `menu-points-${o.value}`,
      text: o.label,
    })),
    pointsToWin,
    (value) => {
      pointsToWin = value;
    },
  );

  const gamesGroup = createChoiceGroup<GamesToWin>(
    VI.menu.gamesLabel,
    GAMES_OPTIONS.map((o) => ({
      value: o.gamesToWin,
      testId: `menu-games-${o.testSuffix}`,
      text: o.label,
    })),
    gamesToWin,
    (value) => {
      gamesToWin = value;
    },
  );

  const start = createEl('button', 'match-btn match-btn--primary', 'menu-local');
  start.type = 'button';
  start.textContent = VI.menu.local;
  start.addEventListener('click', () => onStartLocal({ pointsToWin, gamesToWin }));

  const hint = createEl('p', 'match-hint');
  hint.append(VI.menu.controlsP1, document.createElement('br'), VI.menu.controlsP2);

  panel.append(title, pointsGroup, gamesGroup, start, hint);
  root.appendChild(panel);
  parent.appendChild(root);

  return {
    setVisible: (visible) => setVisible(root, visible),
    dispose: () => root.remove(),
  };
}
