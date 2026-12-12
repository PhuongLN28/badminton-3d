import { RALLY_POPUP_DURATION_S, STAMINA_MAX, STAMINA_SPRINT_RESUME } from '@shared/config';
import type {
  ActiveEffectSnapshot,
  CameraMode,
  CharacterId,
  GameMode,
  PlayerIndex,
  RallyEndReason,
  Ruleset,
} from '@shared/types';
import {
  createEl,
  fillTemplate,
  playerLabel,
  restartAnimation,
  setAttr,
  setText,
  setVisible,
} from './domUtil';
import { createHudEffects } from './hudEffects';
import { VI } from './i18n/vi';

const EMPTY_EFFECTS: readonly ActiveEffectSnapshot[] = [];

/** Read-only match numbers the scoreboard shows. The HUD never computes scores. */
export interface HudView {
  /** Active match mode (defaults to `'local'` when omitted). */
  mode?: GameMode | undefined;
  /** Active match ruleset (`'competitive'` | `'fun'`, Phase 11). */
  ruleset?: Ruleset | undefined;
  /** Points in the current game, [P1, P2]. */
  score: readonly [number, number];
  /** Games won so far, [P1, P2]. */
  games: readonly [number, number];
  /** Who serves. */
  server: PlayerIndex;
  /** Current game number, 1-based. */
  gameNumber: number;
  /** Normalized sprint stamina `[0, 1]` for `[P1, P2]`. */
  stamina?: readonly [number, number] | undefined;
  /** Active camera mode displayed in the HUD badge. */
  cameraMode?: CameraMode | undefined;
  /** Active character ids `[P1, P2]`. */
  characters?: readonly [CharacterId, CharacterId] | undefined;
  /** Active Fun-mode power-up effects on P1. */
  p1Effects?: readonly ActiveEffectSnapshot[] | undefined;
  /** Active Fun-mode power-up effects on P2. */
  p2Effects?: readonly ActiveEffectSnapshot[] | undefined;
  /** True while Slow-Mo is actively slowing time in Fun mode. */
  slowMoActive?: boolean | undefined;
  /** Measured RTT latency in ms for online mode. */
  pingMs?: number | undefined;
  /** True when RTT exceeds `NET_HIGH_PING_WARN_MS`. */
  highPing?: boolean | undefined;
}

/** In-match HUD: scoreboard, server marker, rally end popup and phase banner (GAME_SPEC §7.2, §11). */
export interface Hud {
  /** Show or hide the whole HUD. */
  setVisible(visible: boolean): void;
  /** Write the scoreboard; DOM is touched only for values that changed. */
  update(view: HudView): void;
  /** Show the Vietnamese text of a rally end reason for `RALLY_POPUP_DURATION_S` of game time (counted by `tick`). */
  showRallyEnd(winner: PlayerIndex, reason: RallyEndReason): void;
  /** Hide the rally end popup now. */
  hideRallyEnd(): void;
  /** Show banner text, or hide the banner when `null`. */
  setBanner(text: string | null): void;
  /**
   * Advance the popup hide timer by game time: call once per simulation step, never while the match is paused,
   * so the popup lasts as long as the game runs, not as long as the clock does. No timers are used.
   * @param dtS Duration of the simulation step (s).
   */
  tick(dtS: number): void;
  /** Remove the HUD element. */
  dispose(): void;
}

const CLASS_POP = 'hud-rally--pop';

interface SideEls {
  root: HTMLElement;
  main: HTMLElement;
  name: HTMLElement;
  slot: HTMLElement;
  games: HTMLElement;
  score: HTMLElement;
  staminaBar: HTMLElement;
  staminaFill: HTMLElement;
}

function createSide(index: PlayerIndex): SideEls {
  const n = index + 1;
  const root = createEl('div', `hud-side hud-side--p${n}`);
  const main = createEl('div', 'hud-side-main');
  const name = createEl('span', 'hud-name');
  name.textContent = index === 0 ? VI.hud.p1 : VI.hud.p2;
  const slot = createEl('span', 'hud-slot');
  const games = createEl('span', 'hud-games', `games-p${n}`);
  games.title = VI.hud.gamesWonHint;
  games.textContent = '0';
  const score = createEl('span', 'hud-score', `score-p${n}`);
  score.textContent = '0';
  main.append(name, slot, games, score);

  const staminaBar = createEl('div', 'hud-stamina', `stamina-p${n}`);
  staminaBar.setAttribute('role', 'progressbar');
  staminaBar.setAttribute('aria-label', VI.hud.staminaLabel);
  staminaBar.setAttribute('aria-valuemin', '0');
  staminaBar.setAttribute('aria-valuemax', '100');
  staminaBar.setAttribute('aria-valuenow', '100');
  staminaBar.setAttribute('data-value', STAMINA_MAX.toFixed(3));
  const staminaFill = createEl('div', 'hud-stamina__fill');
  staminaBar.appendChild(staminaFill);

  root.append(main, staminaBar);
  return { root, main, name, slot, games, score, staminaBar, staminaFill };
}

/**
 * Create the HUD (`data-testid="hud"`), hidden until `setVisible(true)`.
 * @param parent Element that receives the HUD.
 */
export function createHud(parent: HTMLElement): Hud {
  const root = createEl('div', 'match-hud', 'hud');
  root.hidden = true;

  const board = createEl('div', 'hud-board');
  const sides = [createSide(0), createSide(1)] as const;
  const center = createEl('div', 'hud-center');
  center.textContent = fillTemplate(VI.hud.game, { n: 1 });
  board.append(sides[0].root, center, sides[1].root);

  const server = createEl('span', 'hud-server', 'server-indicator');
  server.setAttribute('role', 'img');
  server.setAttribute('aria-label', VI.hud.serverHint);
  server.title = VI.hud.serverHint;
  server.setAttribute('data-server', '0');
  sides[0].slot.appendChild(server);

  const rally = createEl('div', 'hud-rally', 'rally-popup');
  rally.setAttribute('role', 'status');
  rally.setAttribute('data-reason', '');
  rally.hidden = true;

  const banner = createEl('div', 'hud-banner', 'phase-banner');
  banner.hidden = true;

  const metaRow = createEl('div', 'hud-meta-row');
  const cameraBadge = createEl('div', 'hud-camera-badge', 'hud-camera-mode');
  cameraBadge.setAttribute('data-camera-mode', 'side');
  cameraBadge.textContent = VI.hud.cameraSideLocked;
  const pingBadge = createEl('div', 'hud-ping-badge', 'hud-ping');
  pingBadge.hidden = true;
  metaRow.append(cameraBadge, pingBadge);

  root.append(board, metaRow, rally, banner);
  const hudEffects = createHudEffects(root, metaRow);
  parent.appendChild(root);

  // Last written values, compared before each write so a per-step sync stays cheap.
  let lastMode: GameMode = 'local';
  let lastLabel0 = '';
  let lastLabel1 = '';
  let lastScore0 = 0;
  let lastScore1 = 0;
  let lastGames0 = 0;
  let lastGames1 = 0;
  let lastGameNumber = 1;
  let lastServer: PlayerIndex = 0;
  let lastStamina0 = 1000;
  let lastStamina1 = 1000;
  let lastCameraMode: CameraMode = 'side';
  let lastCameraModeTag = '';
  let lastPingVisible = false;
  let lastPingText = '';
  let lastHighPing = false;
  let popupRemainingS = 0;

  const clampStamina = (rawValue: number): number =>
    Number.isFinite(rawValue) ? Math.max(0, Math.min(STAMINA_MAX, rawValue)) : STAMINA_MAX;

  const syncStaminaEl = (el: SideEls, clamped: number): number => {
    const pct = (clamped / STAMINA_MAX) * 100;
    el.staminaFill.style.width = `${pct.toFixed(1)}%`;
    el.staminaBar.setAttribute('aria-valuenow', String(Math.round(pct)));
    el.staminaBar.setAttribute('data-value', clamped.toFixed(3));
    el.staminaBar.classList.toggle('hud-stamina--low', clamped < STAMINA_SPRINT_RESUME);
    return Math.round(clamped * 1000);
  };

  const formatSideLabel = (
    idx: PlayerIndex,
    mode: GameMode,
    charId: CharacterId | undefined,
  ): string => {
    const base = playerLabel(idx, mode);
    if (!charId) return base;
    const charName = charId === 'minh' ? VI.characterSelect.minhName : VI.characterSelect.lanName;
    return `${base} · ${charName}`;
  };

  const update = (view: HudView): void => {
    const mode = view.mode ?? 'local';
    if (mode !== lastMode) {
      lastMode = mode;
    }
    const label0 = formatSideLabel(0, mode, view.characters?.[0]);
    if (label0 !== lastLabel0) {
      lastLabel0 = label0;
      setText(sides[0].name, label0);
    }
    const label1 = formatSideLabel(1, mode, view.characters?.[1]);
    if (label1 !== lastLabel1) {
      lastLabel1 = label1;
      setText(sides[1].name, label1);
    }
    if (view.score[0] !== lastScore0) {
      lastScore0 = view.score[0];
      setText(sides[0].score, String(lastScore0));
    }
    if (view.score[1] !== lastScore1) {
      lastScore1 = view.score[1];
      setText(sides[1].score, String(lastScore1));
    }
    if (view.games[0] !== lastGames0) {
      lastGames0 = view.games[0];
      setText(sides[0].games, String(lastGames0));
    }
    if (view.games[1] !== lastGames1) {
      lastGames1 = view.games[1];
      setText(sides[1].games, String(lastGames1));
    }
    if (view.gameNumber !== lastGameNumber) {
      lastGameNumber = view.gameNumber;
      setText(center, fillTemplate(VI.hud.game, { n: lastGameNumber }));
    }
    if (view.server !== lastServer) {
      lastServer = view.server;
      sides[lastServer].slot.appendChild(server);
      setAttr(server, 'data-server', String(lastServer));
    }
    const c0 = clampStamina(view.stamina?.[0] ?? STAMINA_MAX);
    const q0 = Math.round(c0 * 1000);
    if (q0 !== lastStamina0) {
      lastStamina0 = syncStaminaEl(sides[0], c0);
    }
    const c1 = clampStamina(view.stamina?.[1] ?? STAMINA_MAX);
    const q1 = Math.round(c1 * 1000);
    if (q1 !== lastStamina1) {
      lastStamina1 = syncStaminaEl(sides[1], c1);
    }
    const camMode: CameraMode = view.cameraMode ?? 'side';
    const camTag = `${mode}:${camMode}`;
    if (camTag !== lastCameraModeTag || camMode !== lastCameraMode) {
      lastCameraMode = camMode;
      lastCameraModeTag = camTag;
      setAttr(cameraBadge, 'data-camera-mode', camMode);
      setText(
        cameraBadge,
        mode === 'local'
          ? VI.hud.cameraSideLocked
          : camMode === 'chase'
            ? VI.hud.cameraChase
            : VI.hud.cameraSide,
      );
    }
    hudEffects.update(
      view.ruleset ?? 'competitive',
      view.p1Effects ?? EMPTY_EFFECTS,
      view.p2Effects ?? EMPTY_EFFECTS,
      view.slowMoActive ?? false,
    );
    const showPing = mode === 'online';
    if (showPing !== lastPingVisible) {
      lastPingVisible = showPing;
      setVisible(pingBadge, showPing);
    }
    if (showPing) {
      const ms = Math.max(0, Math.round(view.pingMs ?? 0));
      const pingText = fillTemplate(VI.online.pingUnit, { ms });
      if (pingText !== lastPingText) {
        lastPingText = pingText;
        setText(pingBadge, pingText);
      }
      const hp = Boolean(view.highPing);
      if (hp !== lastHighPing) {
        lastHighPing = hp;
        pingBadge.classList.toggle('hud-ping--warn', hp);
      }
    }
  };

  const hideRallyEnd = (): void => {
    popupRemainingS = 0;
    setVisible(rally, false);
  };

  const showRallyEnd = (winner: PlayerIndex, reason: RallyEndReason): void => {
    setText(rally, VI.rallyReasons[reason]);
    rally.setAttribute('data-reason', reason);
    rally.setAttribute('data-winner', String(winner));
    setVisible(rally, true);
    restartAnimation(rally, CLASS_POP);
    popupRemainingS = RALLY_POPUP_DURATION_S;
  };

  const setBanner = (text: string | null): void => {
    if (text === null) {
      setVisible(banner, false);
      return;
    }
    setText(banner, text);
    setVisible(banner, true);
  };

  const tick = (dtS: number): void => {
    if (popupRemainingS <= 0 || !Number.isFinite(dtS) || dtS <= 0) {
      return;
    }
    popupRemainingS -= dtS;
    if (popupRemainingS <= 0) {
      hideRallyEnd();
    }
  };

  return {
    setVisible: (visible) => setVisible(root, visible),
    update,
    showRallyEnd,
    hideRallyEnd,
    setBanner,
    tick,
    dispose: () => root.remove(),
  };
}
