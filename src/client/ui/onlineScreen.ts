import type { ClientLobbyMsg } from '@shared/net/protocol';
import type {
  CharacterId,
  Equipment,
  GamesToWin,
  PlayerIndex,
  PointsToWin,
  Ruleset,
  ShuttleType,
} from '@shared/types';
import type { OnlineConnectErrorCode } from '../net/colyseusTransport';
import { createEl, setText, setVisible } from './domUtil';
import { VI } from './i18n/vi';
import { createOnlineLobbyPanel } from './onlineLobbyView';

export interface OnlineSeatViewState {
  connected: boolean;
  ready: boolean;
  character: CharacterId;
  jersey: number;
  equipment: Equipment;
}

export interface OnlineLobbyViewState {
  roomCode: string;
  localSeat: PlayerIndex;
  seats: readonly [OnlineSeatViewState, OnlineSeatViewState];
  ruleset: Ruleset;
  pointsToWin: PointsToWin;
  gamesToWin: GamesToWin;
  shuttleType: ShuttleType;
}

export interface OnlineScreen {
  setVisible(visible: boolean): void;
  setConnecting(connecting: boolean): void;
  setError(code: OnlineConnectErrorCode | null): void;
  setLobby(view: OnlineLobbyViewState | null): void;
  focusPrimary(): void;
  dispose(): void;
}

export interface OnlineScreenCallbacks {
  onBack(): void;
  onCreateRoom?(): void;
  onJoinByCode?(code: string): void;
  onQuickMatch?(): void;
  onLobbyChange?(patch: ClientLobbyMsg): void;
  onToggleReady?(nextReady: boolean): void;
  onLeaveRoom?(): void;
  onUiClick?(): void;
}

function errorTextFor(code: OnlineConnectErrorCode): string {
  switch (code) {
    case 'ROOM_FULL':
      return VI.online.errors.ROOM_FULL;
    case 'ROOM_NOT_FOUND':
      return VI.online.errors.ROOM_NOT_FOUND;
    case 'INVALID_CODE':
      return VI.online.errors.INVALID_CODE;
    case 'CONNECT_FAILED':
      return VI.online.errors.CONNECT_FAILED;
  }
}

/** Create the Phase 12 online entry & lobby screen (`data-testid="online-screen"`). */
export function createOnlineScreen(
  parent: HTMLElement,
  callbacks: OnlineScreenCallbacks,
): OnlineScreen {
  const root = createEl('div', 'match-overlay', 'online-screen');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', VI.online.title);

  const panel = createEl('div', 'match-panel match-panel--wide');
  const title = createEl('h2', 'match-title');
  title.textContent = VI.online.title;

  const entryBox = createEl('div', 'online-entry');
  const subtitle = createEl('p', 'online-notice');
  subtitle.textContent = VI.online.subtitle;

  const createBtn = createEl('button', 'match-btn match-btn--primary', 'online-create-room');
  createBtn.type = 'button';
  createBtn.textContent = VI.online.createRoom;
  createBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onCreateRoom?.();
  });

  const joinRow = createEl('div', 'online-join-row');
  const codeInput = createEl('input', 'online-code-input', 'online-code-input');
  codeInput.type = 'text';
  codeInput.maxLength = 5;
  codeInput.placeholder = VI.online.codePlaceholder;
  codeInput.autocomplete = 'off';
  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/\s+/g, '');
  });

  const joinBtn = createEl('button', 'match-btn', 'online-join-code');
  joinBtn.type = 'button';
  joinBtn.textContent = VI.online.joinCode;
  joinBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onJoinByCode?.(codeInput.value);
  });
  codeInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      callbacks.onUiClick?.();
      callbacks.onJoinByCode?.(codeInput.value);
    }
  });
  joinRow.append(codeInput, joinBtn);

  const quickBtn = createEl('button', 'match-btn', 'online-quick-match');
  quickBtn.type = 'button';
  quickBtn.textContent = VI.online.quickMatch;
  quickBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onQuickMatch?.();
  });

  const statusLine = createEl('p', 'online-status', 'online-status');
  statusLine.hidden = true;
  statusLine.textContent = VI.online.connecting;

  const errorLine = createEl('p', 'online-error', 'online-error');
  errorLine.hidden = true;

  const backBtn = createEl('button', 'match-btn', 'online-back');
  backBtn.type = 'button';
  backBtn.textContent = VI.online.back;
  backBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onBack();
  });

  entryBox.append(subtitle, createBtn, joinRow, quickBtn, statusLine, errorLine, backBtn);

  const lobbyPanel = createOnlineLobbyPanel({
    onLobbyChange: (patch) => callbacks.onLobbyChange?.(patch),
    onToggleReady: (ready) => callbacks.onToggleReady?.(ready),
    onLeaveRoom: () => callbacks.onLeaveRoom?.(),
    ...(callbacks.onUiClick ? { onUiClick: callbacks.onUiClick } : {}),
  });

  panel.append(title, entryBox, lobbyPanel.root);
  root.appendChild(panel);
  parent.appendChild(root);

  let inLobby = false;

  const setConnecting = (connecting: boolean): void => {
    createBtn.disabled = connecting;
    joinBtn.disabled = connecting;
    quickBtn.disabled = connecting;
    setVisible(statusLine, connecting);
  };

  const setError = (code: OnlineConnectErrorCode | null): void => {
    if (code === null) {
      setVisible(errorLine, false);
      return;
    }
    setText(errorLine, errorTextFor(code));
    setVisible(errorLine, true);
  };

  const setLobby = (view: OnlineLobbyViewState | null): void => {
    inLobby = view !== null;
    if (view === null) {
      setVisible(lobbyPanel.root, false);
      setVisible(entryBox, true);
      setText(title, VI.online.title);
      return;
    }
    setVisible(entryBox, false);
    setVisible(errorLine, false);
    setVisible(statusLine, false);
    setText(title, VI.online.lobbyTitle);
    lobbyPanel.sync(view);
  };

  return {
    setVisible: (visible) => setVisible(root, visible),
    setConnecting,
    setError,
    setLobby,
    focusPrimary: () => {
      if (inLobby) {
        lobbyPanel.focusPrimary();
      } else {
        createBtn.focus();
      }
    },
    dispose: () => root.remove(),
  };
}
