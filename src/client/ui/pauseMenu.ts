import { createEl, setVisible } from './domUtil';
import { VI } from './i18n/vi';

/** Actions of the pause menu; each maps to a match control command in the caller. */
export interface PauseMenuCallbacks {
  onResume(): void;
  onRestart(): void;
  onQuitToMenu(): void;
}

/** Pause menu (`data-testid="pause-menu"`): resume, restart or go back to the main menu. */
export interface PauseMenu {
  /** Show or hide the menu; the resume button takes focus each time it appears. */
  setVisible(visible: boolean): void;
  /** Remove the menu element. */
  dispose(): void;
}

function createButton(
  label: string,
  testId: string,
  className: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = createEl('button', className, testId);
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

/**
 * Create the pause menu, hidden until `setVisible(true)`.
 * @param parent Element that receives the menu.
 * @param callbacks Button actions.
 */
export function createPauseMenu(parent: HTMLElement, callbacks: PauseMenuCallbacks): PauseMenu {
  const root = createEl('div', 'match-overlay', 'pause-menu');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', VI.pause.title);

  const panel = createEl('div', 'match-panel');
  const title = createEl('h2', 'match-title');
  title.textContent = VI.pause.title;

  const resume = createButton(
    VI.pause.resume,
    'pause-resume',
    'match-btn match-btn--primary',
    callbacks.onResume,
  );
  const restart = createButton(VI.pause.restart, 'pause-restart', 'match-btn', callbacks.onRestart);
  const toMenu = createButton(
    VI.pause.toMenu,
    'pause-to-menu',
    'match-btn',
    callbacks.onQuitToMenu,
  );

  panel.append(title, resume, restart, toMenu);
  root.appendChild(panel);
  parent.appendChild(root);

  const show = (visible: boolean): void => {
    const wasHidden = root.hidden;
    setVisible(root, visible);
    if (visible && wasHidden) {
      resume.focus();
    }
  };

  return { setVisible: show, dispose: () => root.remove() };
}
