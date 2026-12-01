import { createEl, setVisible } from './domUtil';
import { VI } from './i18n/vi';

/** Placeholder online screen for Phase 7 (`data-testid="online-screen"`), per D-053. */
export interface OnlineScreen {
  setVisible(visible: boolean): void;
  focusPrimary(): void;
  dispose(): void;
}

export interface OnlineScreenCallbacks {
  onBack(): void;
  onUiClick?(): void;
}

function createDisabledOnlineAction(label: string, testId: string): HTMLButtonElement {
  const btn = createEl('button', 'match-btn match-btn--disabled', testId);
  btn.type = 'button';
  btn.disabled = true;
  btn.textContent = `${label} (${VI.online.comingSoonBadge})`;
  return btn;
}

/** Create the Phase 7 online lobby placeholder screen (`data-testid="online-screen"`, D-053). */
export function createOnlineScreen(
  parent: HTMLElement,
  callbacks: OnlineScreenCallbacks,
): OnlineScreen {
  const root = createEl('div', 'match-overlay', 'online-screen');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', VI.online.title);

  const panel = createEl('div', 'match-panel');
  const title = createEl('h2', 'match-title');
  title.textContent = VI.online.title;

  const notice = createEl('p', 'online-notice');
  notice.textContent = VI.online.notice;

  const createBtn = createDisabledOnlineAction(VI.online.createRoom, 'online-create-room');
  const joinBtn = createDisabledOnlineAction(VI.online.joinCode, 'online-join-code');
  const quickBtn = createDisabledOnlineAction(VI.online.quickMatch, 'online-quick-match');

  const backBtn = createEl('button', 'match-btn match-btn--primary', 'online-back');
  backBtn.type = 'button';
  backBtn.textContent = VI.online.back;
  backBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onBack();
  });

  panel.append(title, notice, createBtn, joinBtn, quickBtn, backBtn);
  root.appendChild(panel);
  parent.appendChild(root);

  return {
    setVisible: (visible) => setVisible(root, visible),
    focusPrimary: () => backBtn.focus(),
    dispose: () => root.remove(),
  };
}
