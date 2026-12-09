import { GAME_SPEED_PRESETS } from '@shared/config';
import type { CameraMode, GameSpeedPreset, GamesToWin, PointsToWin } from '@shared/types';
import { createEl, setVisible } from './domUtil';
import { VI } from './i18n/vi';
import { DEFAULT_GAME_SETTINGS, type GameSettings } from './settingsStore';

/** Settings screen (`data-testid="settings-screen"`), per GAME_SPEC §11. */
export interface SettingsScreen {
  setVisible(visible: boolean): void;
  sync(settings: Readonly<GameSettings>): void;
  focusPrimary(): void;
  dispose(): void;
}

export interface SettingsScreenCallbacks {
  onChange(next: GameSettings): void;
  onBack(): void;
  onUiClick?(): void;
}

function createChoiceButtons<T>(
  label: string,
  options: readonly { value: T; testId: string; text: string }[],
  onPick: (val: T) => void,
): { root: HTMLElement; refresh: (selected: T) => void; firstButton: HTMLButtonElement } {
  const group = createEl('div', 'menu-group');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const caption = createEl('div', 'menu-caption');
  caption.textContent = label;
  const row = createEl('div', 'menu-row');
  const entries: { btn: HTMLButtonElement; value: T }[] = [];

  const refresh = (selected: T): void => {
    for (const e of entries) {
      e.btn.setAttribute('aria-pressed', e.value === selected ? 'true' : 'false');
    }
  };

  for (const opt of options) {
    const btn = createEl('button', 'match-btn match-btn--choice', opt.testId);
    btn.type = 'button';
    btn.textContent = opt.text;
    btn.addEventListener('click', () => onPick(opt.value));
    entries.push({ btn, value: opt.value });
    row.appendChild(btn);
  }
  group.append(caption, row);
  return { root: group, refresh, firstButton: entries[0]!.btn };
}

function createVolumeRow(
  label: string,
  testId: string,
  onInput: (val01: number) => void,
): { root: HTMLElement; setVal: (val01: number) => void } {
  const row = createEl('label', 'settings-slider-row');
  const top = createEl('div', 'settings-slider-top');
  const lbl = createEl('span', 'menu-caption');
  lbl.textContent = label;
  const readout = createEl('span', 'settings-slider-value');

  const input = createEl('input', 'settings-slider', testId);
  input.type = 'range';
  input.min = '0';
  input.max = '100';
  input.step = '5';
  input.setAttribute('aria-label', label);

  const setVal = (val01: number): void => {
    const pct = Math.round(Math.max(0, Math.min(1, val01)) * 100);
    input.value = String(pct);
    readout.textContent = `${pct}%`;
  };

  input.addEventListener('input', () => {
    const pct = Number(input.value);
    readout.textContent = `${pct}%`;
    onInput(pct / 100);
  });

  top.append(lbl, readout);
  row.append(top, input);
  return { root: row, setVal };
}

function createToggleRow(
  label: string,
  testId: string,
  onToggle: () => void,
): { root: HTMLElement; setOn: (on: boolean) => void } {
  const row = createEl('div', 'settings-toggle-row');
  const lbl = createEl('span', 'menu-caption');
  lbl.textContent = label;
  const btn = createEl('button', 'match-btn match-btn--toggle', testId);
  btn.type = 'button';
  btn.addEventListener('click', onToggle);

  const setOn = (on: boolean): void => {
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = on ? VI.settings.toggleOn : VI.settings.toggleOff;
  };

  row.append(lbl, btn);
  return { root: row, setOn };
}

/** Create the Settings overlay screen (`data-testid="settings-screen"`). */
export function createSettingsScreen(
  parent: HTMLElement,
  initial: Readonly<GameSettings>,
  callbacks: SettingsScreenCallbacks,
): SettingsScreen {
  const root = createEl('div', 'match-overlay', 'settings-screen');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', VI.settings.title);

  const panel = createEl('div', 'match-panel match-panel--wide');
  const title = createEl('h2', 'match-title');
  title.textContent = VI.settings.title;

  let current: GameSettings = { ...initial };

  const emitChange = (patch: Partial<GameSettings>, clickSfx = true): void => {
    if (clickSfx) {
      callbacks.onUiClick?.();
    }
    current = { ...current, ...patch };
    sync(current);
    callbacks.onChange(current);
  };

  const pointsGroup = createChoiceButtons<PointsToWin>(
    VI.settings.pointsLabel,
    [
      { value: 5, testId: 'settings-points-5', text: VI.menu.points5 },
      { value: 11, testId: 'settings-points-11', text: VI.menu.points11 },
      { value: 21, testId: 'settings-points-21', text: VI.menu.points21 },
    ],
    (pointsToWin) => emitChange({ pointsToWin }),
  );

  const gamesGroup = createChoiceButtons<GamesToWin>(
    VI.settings.gamesLabel,
    [
      { value: 1, testId: 'settings-games-1', text: VI.menu.games1 },
      { value: 2, testId: 'settings-games-3', text: VI.menu.games3 },
    ],
    (gamesToWin) => emitChange({ gamesToWin }),
  );

  const speedLabels: Record<GameSpeedPreset, string> = {
    1: VI.settings.speed100,
    1.15: VI.settings.speed115,
    1.3: VI.settings.speed130,
  };
  const speedTestIds: Record<GameSpeedPreset, string> = {
    1: 'settings-speed-1',
    1.15: 'settings-speed-115',
    1.3: 'settings-speed-13',
  };

  const speedGroup = createChoiceButtons<GameSpeedPreset>(
    VI.settings.speedLabel,
    GAME_SPEED_PRESETS.map((val) => ({
      value: val,
      testId: speedTestIds[val],
      text: speedLabels[val],
    })),
    (gameSpeed) => emitChange({ gameSpeed }),
  );

  const masterSlider = createVolumeRow(
    VI.settings.masterVolumeLabel,
    'settings-master-volume',
    (masterVolume) => emitChange({ masterVolume }, false),
  );
  const sfxSlider = createVolumeRow(
    VI.settings.sfxVolumeLabel,
    'settings-sfx-volume',
    (sfxVolume) => emitChange({ sfxVolume }, false),
  );

  const shadowsToggle = createToggleRow(VI.settings.shadowsLabel, 'settings-shadows', () =>
    emitChange({ shadowsEnabled: !current.shadowsEnabled }),
  );
  const cameraGroup = createChoiceButtons<CameraMode>(
    VI.settings.cameraLabel,
    [
      { value: 'chase', testId: 'settings-camera-chase', text: VI.settings.cameraChase },
      { value: 'side', testId: 'settings-camera-side', text: VI.settings.cameraSide },
    ],
    (cameraMode) => emitChange({ cameraMode }),
  );
  const debugToggle = createToggleRow(VI.settings.debugLabel, 'settings-debug', () =>
    emitChange({ debugEnabled: !current.debugEnabled }),
  );

  const actions = createEl('div', 'menu-row');
  const resetBtn = createEl('button', 'match-btn match-btn--choice', 'settings-reset');
  resetBtn.type = 'button';
  resetBtn.textContent = VI.settings.reset;
  resetBtn.addEventListener('click', () => emitChange({ ...DEFAULT_GAME_SETTINGS }));

  const backBtn = createEl('button', 'match-btn match-btn--primary match-btn--choice', 'settings-back');
  backBtn.type = 'button';
  backBtn.textContent = VI.settings.back;
  backBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onBack();
  });
  actions.append(resetBtn, backBtn);

  panel.append(
    title,
    pointsGroup.root,
    gamesGroup.root,
    speedGroup.root,
    masterSlider.root,
    sfxSlider.root,
    cameraGroup.root,
    shadowsToggle.root,
    debugToggle.root,
    actions,
  );
  root.appendChild(panel);
  parent.appendChild(root);

  const sync = (next: Readonly<GameSettings>): void => {
    current = { ...next };
    pointsGroup.refresh(current.pointsToWin);
    gamesGroup.refresh(current.gamesToWin);
    speedGroup.refresh(current.gameSpeed);
    masterSlider.setVal(current.masterVolume);
    sfxSlider.setVal(current.sfxVolume);
    cameraGroup.refresh(current.cameraMode);
    shadowsToggle.setOn(current.shadowsEnabled);
    debugToggle.setOn(current.debugEnabled);
  };

  sync(initial);

  return {
    setVisible: (visible) => setVisible(root, visible),
    sync,
    focusPrimary: () => pointsGroup.firstButton.focus(),
    dispose: () => root.remove(),
  };
}
