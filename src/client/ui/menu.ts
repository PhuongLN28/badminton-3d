import { DEFAULT_MATCH_CONFIG, DEFAULT_RULESET } from '@shared/config';
import type {
  CharacterId,
  DifficultyPreset,
  Equipment,
  GamesToWin,
  PointsToWin,
  Ruleset,
} from '@shared/types';
import { createEl, setVisible } from './domUtil';
import { VI } from './i18n/vi';

/** Options picked in the main menu for a local match. */
export interface LocalMatchChoice {
  /** Selected match ruleset (`'competitive'` or `'fun'`, Phase 11). */
  ruleset: Ruleset;
  /** Points needed to win a game (points). */
  pointsToWin: PointsToWin;
  /** Games needed to win the match (games). */
  gamesToWin: GamesToWin;
  /** Optional selected characters `[P1, P2]`. */
  characters?: [CharacterId, CharacterId] | undefined;
  /** Optional selected jersey indices `[P1, P2]`. */
  jerseys?: [number, number] | undefined;
  /** Optional selected equipment loadouts `[P1, P2]` (Phase 10). */
  equipment?: [Equipment, Equipment] | undefined;
}

/** Options picked in the main menu for a PvE match against the AI bot. */
export interface PveMatchChoice {
  /** Selected match ruleset (`'competitive'` or `'fun'`, Phase 11). */
  ruleset: Ruleset;
  /** Selected AI difficulty preset. */
  difficulty: DifficultyPreset;
  /** Points needed to win a game (points). */
  pointsToWin: PointsToWin;
  /** Games needed to win the match (games). */
  gamesToWin: GamesToWin;
  /** Optional selected characters `[P1, P2]`. */
  characters?: [CharacterId, CharacterId] | undefined;
  /** Optional selected jersey indices `[P1, P2]`. */
  jerseys?: [number, number] | undefined;
  /** Optional selected equipment loadouts `[P1, P2]` (Phase 10). */
  equipment?: [Equipment, Equipment] | undefined;
}

/** Actions emitted by the main menu. */
export interface MenuCallbacks {
  /** Called with the picked options when "2 người 1 máy" is activated. */
  onStartLocal(choice: LocalMatchChoice): void;
  /** Called with the picked options when "Chơi với máy" is activated. */
  onStartPve?(choice: PveMatchChoice): void;
  /** Called when the player toggles the AI difficulty preset in the menu. */
  onSelectDifficulty?(difficulty: DifficultyPreset): void;
  /** Called when the player toggles the match ruleset (`competitive` vs `fun`). */
  onSelectRuleset?(ruleset: Ruleset): void;
  /** Called when the player changes points/games pickers in the menu. */
  onChangeMatchRules?(choice: LocalMatchChoice): void;
  /** Called when "Chơi online" is clicked. */
  onOpenOnline?(): void;
  /** Called when "Luyện tập" is clicked (Phase 10 Practice mode). */
  onOpenPractice?(): void;
  /** Called when "Cài đặt" is clicked. */
  onOpenSettings?(): void;
  /** Called when "Hướng dẫn" is clicked. */
  onOpenGuide?(): void;
  /** Called on menu button clicks to play UI click SFX. */
  onUiClick?(): void;
  /** Optional initial points/games/ruleset loaded from saved settings. */
  initialPointsToWin?: PointsToWin;
  initialGamesToWin?: GamesToWin;
  initialRuleset?: Ruleset;
}

export type MenuFocusTarget = 'online' | 'practice' | 'settings' | 'guide' | 'pve' | 'local';

/** Main menu (`data-testid="menu"`): PvE, local, online, settings, guide, and pickers. */
export interface Menu {
  /** Show or hide the menu. */
  setVisible(visible: boolean): void;
  /** Keep points/games buttons synchronized with Settings changes. */
  syncChoices(pointsToWin: PointsToWin, gamesToWin: GamesToWin): void;
  /** Keep ruleset buttons synchronized with external state changes. */
  syncRuleset(ruleset: Ruleset): void;
  /** Focus one of the menu buttons when returning from a sub-screen. */
  focusTarget(target: MenuFocusTarget): void;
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
): { root: HTMLElement; refresh: (selected: T) => void } {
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
  return { root: group, refresh };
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
  let pointsToWin: PointsToWin = resolved.initialPointsToWin ?? DEFAULT_MATCH_CONFIG.pointsToWin;
  let gamesToWin: GamesToWin = resolved.initialGamesToWin ?? DEFAULT_MATCH_CONFIG.gamesToWin;
  let ruleset: Ruleset = resolved.initialRuleset ?? DEFAULT_RULESET;

  const difficultyGroup = createChoiceGroup<DifficultyPreset>(
    VI.menu.difficultyLabel,
    DIFFICULTY_OPTIONS.map((o) => ({
      value: o.value,
      testId: `menu-difficulty-${o.value}`,
      text: o.label,
    })),
    difficulty,
    (value) => {
      resolved.onUiClick?.();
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
      resolved.onUiClick?.();
      pointsToWin = value;
      resolved.onChangeMatchRules?.({ ruleset, pointsToWin, gamesToWin });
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
      resolved.onUiClick?.();
      gamesToWin = value;
      resolved.onChangeMatchRules?.({ ruleset, pointsToWin, gamesToWin });
    },
  );

  const rulesetGroup = createChoiceGroup<Ruleset>(
    VI.menu.rulesetLabel,
    [
      {
        value: 'competitive',
        testId: 'menu-ruleset-competitive',
        text: VI.menu.rulesetCompetitive,
      },
      {
        value: 'fun',
        testId: 'menu-ruleset-fun',
        text: VI.menu.rulesetFun,
      },
    ],
    ruleset,
    (value) => {
      resolved.onUiClick?.();
      ruleset = value;
      resolved.onSelectRuleset?.(value);
    },
  );

  const actions = createEl('div', 'menu-actions');

  const startPve = createEl('button', 'match-btn match-btn--primary', 'menu-pve');
  startPve.type = 'button';
  startPve.textContent = VI.menu.pve;
  startPve.addEventListener('click', () => {
    resolved.onUiClick?.();
    resolved.onStartPve?.({ ruleset, difficulty, pointsToWin, gamesToWin });
  });

  const startLocal = createEl('button', 'match-btn', 'menu-local');
  startLocal.type = 'button';
  startLocal.textContent = VI.menu.local;
  startLocal.addEventListener('click', () => {
    resolved.onUiClick?.();
    resolved.onStartLocal({ ruleset, pointsToWin, gamesToWin });
  });

  const openOnline = createEl('button', 'match-btn', 'menu-online');
  openOnline.type = 'button';
  openOnline.textContent = VI.menu.online;
  openOnline.addEventListener('click', () => {
    resolved.onUiClick?.();
    resolved.onOpenOnline?.();
  });

  const openPractice = createEl('button', 'match-btn', 'menu-practice');
  openPractice.type = 'button';
  openPractice.textContent = VI.menu.practice;
  openPractice.addEventListener('click', () => {
    resolved.onUiClick?.();
    resolved.onOpenPractice?.();
  });

  const secondaryPracticeRow = createEl('div', 'menu-row');
  secondaryPracticeRow.append(openPractice, openOnline);

  const secondaryRow = createEl('div', 'menu-row');
  const openSettings = createEl('button', 'match-btn match-btn--choice', 'menu-settings');
  openSettings.type = 'button';
  openSettings.textContent = VI.menu.settings;
  openSettings.addEventListener('click', () => {
    resolved.onUiClick?.();
    resolved.onOpenSettings?.();
  });

  const openGuide = createEl('button', 'match-btn match-btn--choice', 'menu-guide');
  openGuide.type = 'button';
  openGuide.textContent = VI.menu.guide;
  openGuide.addEventListener('click', () => {
    resolved.onUiClick?.();
    resolved.onOpenGuide?.();
  });
  secondaryRow.append(openSettings, openGuide);

  actions.append(startPve, startLocal, secondaryPracticeRow, secondaryRow);

  const hint = createEl('p', 'match-hint');
  hint.append(VI.menu.controlsP1, document.createElement('br'), VI.menu.controlsP2);

  panel.append(
    title,
    difficultyGroup.root,
    pointsGroup.root,
    gamesGroup.root,
    rulesetGroup.root,
    actions,
    hint,
  );
  root.appendChild(panel);
  parent.appendChild(root);

  const syncChoices = (nextPoints: PointsToWin, nextGames: GamesToWin): void => {
    pointsToWin = nextPoints;
    gamesToWin = nextGames;
    pointsGroup.refresh(nextPoints);
    gamesGroup.refresh(nextGames);
  };

  const syncRuleset = (nextRuleset: Ruleset): void => {
    ruleset = nextRuleset;
    rulesetGroup.refresh(nextRuleset);
  };

  const focusTarget = (target: MenuFocusTarget): void => {
    switch (target) {
      case 'online':
        openOnline.focus();
        break;
      case 'practice':
        openPractice.focus();
        break;
      case 'settings':
        openSettings.focus();
        break;
      case 'guide':
        openGuide.focus();
        break;
      case 'local':
        startLocal.focus();
        break;
      case 'pve':
      default:
        startPve.focus();
        break;
    }
  };

  return {
    setVisible: (visible) => setVisible(root, visible),
    syncChoices,
    syncRuleset,
    focusTarget,
    dispose: () => root.remove(),
  };
}
