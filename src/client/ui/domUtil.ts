import type { GameMode, PlayerIndex } from '@shared/types';
import { VI } from './i18n/vi';

/** Small DOM and text helpers shared by the match UI modules (display only, no game rules). */

/**
 * Create an element with a class and an optional `data-testid`.
 * @param tag HTML tag name.
 * @param className CSS class list.
 * @param testId Value of `data-testid`, omitted when undefined.
 */
export function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  testId?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (testId !== undefined) {
    el.setAttribute('data-testid', testId);
  }
  return el;
}

/** Write `textContent` only when it changed, so per-step `sync` calls never touch the DOM needlessly. */
export function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) {
    el.textContent = text;
  }
}

/** Write an attribute only when its value changed. */
export function setAttr(el: HTMLElement, name: string, value: string): void {
  if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value);
  }
}

/** Show or hide an element through the `hidden` attribute (CSS maps it to `display: none`). */
export function setVisible(el: HTMLElement, visible: boolean): void {
  if (el.hidden === visible) {
    el.hidden = !visible;
  }
}

/** Replace `{key}` placeholders in a template; unknown keys are left as written. */
export function fillTemplate(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return template.replace(/\{(\w+)\}/g, (whole: string, key: string) => {
    const value = values[key];
    return value === undefined ? whole : String(value);
  });
}

/** Format a game score as "a–b" with an en dash, P1 first. */
export function formatScorePair(p1Points: number, p2Points: number): string {
  return `${p1Points}–${p2Points}`;
}

/** Display label of a player ("P1", "P2", or "Máy" in PvE). */
export function playerLabel(player: PlayerIndex, mode: GameMode = 'local'): string {
  if (player === 0) {
    return VI.hud.p1;
  }
  return mode === 'pve' ? VI.hud.bot : VI.hud.p2;
}

/** Restart a CSS animation on a class by removing it, forcing a reflow and adding it back. */
export function restartAnimation(el: HTMLElement, className: string): void {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}
