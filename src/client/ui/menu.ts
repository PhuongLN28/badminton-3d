import { DEFAULT_MATCH_CONFIG } from '@shared/config';
import type { DifficultyPreset, GamesToWin, PointsToWin } from '@shared/types';
import { createEl, setVisible } from './domUtil';
import { VI } from './i18n/vi';

/** Options picked in the main menu for a local match. */
export interface LocalMatchChoice {
  /** Points needed to win a game (points). */
  pointsToWin: PointsToWin;
  /** Games needed to win the match (games). */
  gamesToWin: GamesToWin;
}

/** Options picked in the main menu for a PvE match against the AI bot. */
export interface PveMatchChoice {
  /** Selected AI difficulty preset. */
  difficulty: DifficultyPreset;
  /** Points needed to win a game (points). */
  pointsToWin: PointsToWin;
  /** Games needed to win the match (games). */
  gamesToWin: GamesToWin;
}

/** Actions emitted by the main menu. */
export interface MenuCallbacks {
  /** Called with the picked options when "2 người 1 máy" is activated. */
  onStartLocal(choice: LocalMatchChoice): void;
  /** Called with the picked options when "Chơi với máy" is activated. */
  onStartPve?(choice: PveMatchChoice): void;
  /** Called when the player toggles the AI difficulty preset in the menu. */
  onSelectDifficulty?(difficulty: DifficultyPreset): void;
}

/** Main menu (`data-testid="menu"`): PvE and local 2-player entries plus difficulty, points and games pickers. */
export interface Menu {
  /** Show or hide the menu. */
  setVisible(visible: boolean): void;
  /** Remove the menu element. */
  dispose(): void;
}

interface DifficultyOption {
  value: DifficultyPreset;
  label: string;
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

const DIFFICULTY_OPTIONS: readonly DifficultyOption[] = [
  { value: 'easy', label: VI.menu.diffEasy },
  { value: 'normal', label: VI.menu.diffNormal },
  { value: 'hard', label: VI.menu.diffHard },
];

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
 * @param callbacks Action callbacks (or legacy `onStartLocal` handler).
 */
export function createMenu(
  parent: HTMLElement,
  callbacks: MenuCallbacks | ((choice: LocalMatchChoice) => void),
): Menu {
  const resolved: MenuCallbacks =
    typeof callbacks === 'function' ? { onStartLocal: callbacks } : callbacks;

  const root = createEl('div', 'match-menu', 'menu');
  const panel = createEl('div', 'match-panel');

  const title = createEl('h1', 'match-title');
  title.textContent = VI.menu.title;

  let difficulty: DifficultyPreset = DEFAULT_MATCH_CONFIG.difficulty;
  let pointsToWin: PointsToWin = DEFAULT_MATCH_CONFIG.pointsToWin;
  let gamesToWin: GamesToWin = DEFAULT_MATCH_CONFIG.gamesToWin;

  const difficultyGroup = createChoiceGroup<DifficultyPreset>(
    VI.menu.difficultyLabel,
    DIFFICULTY_OPTIONS.map((o) => ({
      value: o.value,
      testId: `menu-difficulty-${o.value}`,
      text: o.label,
    })),
    difficulty,
    (value) => {
      difficulty = value;
      resolved.onSelectDifficulty?.(value);
    },
  );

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

  const actions = createEl('div', 'menu-actions');

  const startPve = createEl('button', 'match-btn match-btn--primary', 'menu-pve');
  startPve.type = 'button';
  startPve.textContent = VI.menu.pve;
  startPve.addEventListener('click', () =>
    resolved.onStartPve?.({ difficulty, pointsToWin, gamesToWin }),
  );

  const startLocal = createEl('button', 'match-btn', 'menu-local');
  startLocal.type = 'button';
  startLocal.textContent = VI.menu.local;
  startLocal.addEventListener('click', () => resolved.onStartLocal({ pointsToWin, gamesToWin }));

  actions.append(startPve, startLocal);

  const hint = createEl('p', 'match-hint');
  hint.append(VI.menu.controlsP1, document.createElement('br'), VI.menu.controlsP2);

  panel.append(title, difficultyGroup, pointsGroup, gamesGroup, actions, hint);
  root.appendChild(panel);
  parent.appendChild(root);

  return {
    setVisible: (visible) => setVisible(root, visible),
    dispose: () => root.remove(),
  };
}
