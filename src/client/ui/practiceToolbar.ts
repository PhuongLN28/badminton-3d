import type { ShuttleType } from '@shared/types';
import { createEl, setVisible } from './domUtil';
import { VI } from './i18n/vi';

/** Floating HUD toolbar active in Practice mode (`data-testid="practice-toolbar"`). */
export interface PracticeToolbar {
  setVisible(visible: boolean): void;
  setShuttleType(type: ShuttleType): void;
  focusPrimary(): void;
  dispose(): void;
}

export interface PracticeToolbarCallbacks {
  onSelectShuttle(type: ShuttleType): void;
  onToss(): void;
  onBackToMenu(): void;
  onUiClick?(): void;
}

/**
 * Create the Practice mode toolbar allowing players to switch between Cầu Lông Vũ (`'feather'`)
 * and Cầu Nhựa Vàng (`'plastic'`), toss a practice shuttle, or exit back to the main menu.
 */
export function createPracticeToolbar(
  parent: HTMLElement,
  callbacks: PracticeToolbarCallbacks,
): PracticeToolbar {
  const root = createEl('div', 'practice-toolbar', 'practice-toolbar');
  root.hidden = true;

  const badge = createEl('span', 'practice-badge');
  badge.textContent = VI.practice.title;

  const featherBtn = createEl(
    'button',
    'match-btn match-btn--choice practice-btn',
    'practice-shuttle-feather',
  );
  featherBtn.type = 'button';
  featherBtn.textContent = VI.practice.shuttleFeather;
  featherBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onSelectShuttle('feather');
  });

  const plasticBtn = createEl(
    'button',
    'match-btn match-btn--choice practice-btn',
    'practice-shuttle-plastic',
  );
  plasticBtn.type = 'button';
  plasticBtn.textContent = VI.practice.shuttlePlastic;
  plasticBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onSelectShuttle('plastic');
  });

  const tossBtn = createEl(
    'button',
    'match-btn match-btn--primary practice-btn',
    'practice-toss',
  );
  tossBtn.type = 'button';
  tossBtn.textContent = VI.practice.toss;
  tossBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onToss();
  });

  const backBtn = createEl('button', 'match-btn practice-btn', 'practice-back');
  backBtn.type = 'button';
  backBtn.textContent = VI.practice.back;
  backBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onBackToMenu();
  });

  root.append(badge, featherBtn, plasticBtn, tossBtn, backBtn);
  parent.appendChild(root);

  const setShuttleType = (type: ShuttleType): void => {
    featherBtn.setAttribute('aria-pressed', type === 'feather' ? 'true' : 'false');
    plasticBtn.setAttribute('aria-pressed', type === 'plastic' ? 'true' : 'false');
  };
  setShuttleType('feather');

  return {
    setVisible: (visible) => setVisible(root, visible),
    setShuttleType,
    focusPrimary: () => tossBtn.focus(),
    dispose: () => root.remove(),
  };
}
