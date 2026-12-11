import { DT } from '@shared/config';
import { ITEM_IDS } from '@shared/items/powerups';
import type { ActiveEffectSnapshot, ItemId, PlayerIndex, Ruleset } from '@shared/types';
import { createEl, fillTemplate, setText, setVisible } from './domUtil';
import { VI } from './i18n/vi';

interface PlayerEffectSlots {
  readonly container: HTMLElement;
  readonly chips: Readonly<Record<ItemId, HTMLSpanElement>>;
  readonly lastTexts: Record<ItemId, string>;
}

function createSideSlots(player: PlayerIndex, hudRoot: HTMLElement): PlayerEffectSlots {
  const n = player + 1;
  const container = createEl('div', `hud-effects hud-effects--p${n}`, `hud-effects-p${n}`);
  const chips: Partial<Record<ItemId, HTMLSpanElement>> = {};
  const lastTexts: Partial<Record<ItemId, string>> = {};

  for (const id of ITEM_IDS) {
    const chip = document.createElement('span');
    chip.className = `hud-effect-chip hud-effect-chip--${id}`;
    chip.setAttribute('data-testid', `hud-effect-p${n}-${id}`);
    chip.hidden = true;
    container.appendChild(chip);
    chips[id] = chip;
    lastTexts[id] = '';
  }

  hudRoot.appendChild(container);
  return {
    container,
    chips: chips as Record<ItemId, HTMLSpanElement>,
    lastTexts: lastTexts as Record<ItemId, string>,
  };
}

function formatEffectText(id: ItemId, remainingTicks: number): string {
  const label = VI.hud.items[id];
  if (remainingTicks > 0) {
    const sec = (remainingTicks * DT).toFixed(1);
    return `${label} ${fillTemplate(VI.hud.itemDurationSec, { sec })}`;
  }
  return `${label} · ${VI.hud.itemOneCharge}`;
}

export interface HudEffectsController {
  update(
    ruleset: Ruleset,
    p1Effects: readonly ActiveEffectSnapshot[],
    p2Effects: readonly ActiveEffectSnapshot[],
    slowMoActive: boolean,
  ): void;
}

/**
 * Create pre-allocated Fun-mode HUD overlays and active-item chips for both players.
 * Zero DOM node allocations happen inside `update()`.
 */
export function createHudEffects(
  hudRoot: HTMLElement,
  metaRow: HTMLElement,
): HudEffectsController {
  const badge = createEl('div', 'hud-ruleset-badge', 'hud-ruleset-badge');
  badge.textContent = VI.hud.rulesetFunBadge;
  badge.hidden = true;
  metaRow.appendChild(badge);

  const slowMoOverlay = createEl('div', 'slowmo-overlay', 'slowmo-overlay');
  slowMoOverlay.setAttribute('aria-hidden', 'true');
  slowMoOverlay.hidden = true;

  hudRoot.append(slowMoOverlay);

  const sideSlots: readonly [PlayerEffectSlots, PlayerEffectSlots] = [
    createSideSlots(0, hudRoot),
    createSideSlots(1, hudRoot),
  ];

  // Reusable lookup map updated in place so update() never allocates objects/arrays.
  const nextText: Record<ItemId, string> = {
    fireball: '',
    slowmo: '',
    net_shield: '',
    magnet: '',
  };

  let lastFun = false;
  let lastSlowMo = false;

  const syncSide = (
    slots: PlayerEffectSlots,
    isFun: boolean,
    list: readonly ActiveEffectSnapshot[],
  ): void => {
    for (const id of ITEM_IDS) {
      nextText[id] = '';
    }
    if (isFun) {
      for (const eff of list) {
        nextText[eff.item] = formatEffectText(eff.item, eff.remainingTicks);
      }
    }
    for (const id of ITEM_IDS) {
      const text = nextText[id];
      if (text !== slots.lastTexts[id]) {
        slots.lastTexts[id] = text;
        const chip = slots.chips[id];
        if (text.length === 0) {
          chip.hidden = true;
        } else {
          setText(chip, text);
          chip.hidden = false;
        }
      }
    }
  };

  return {
    update(ruleset, p1Effects, p2Effects, slowMoActive): void {
      const isFun = ruleset === 'fun';
      if (isFun !== lastFun) {
        lastFun = isFun;
        setVisible(badge, isFun);
      }
      const showSlowMo = isFun && slowMoActive;
      if (showSlowMo !== lastSlowMo) {
        lastSlowMo = showSlowMo;
        setVisible(slowMoOverlay, showSlowMo);
      }
      syncSide(sideSlots[0], isFun, p1Effects);
      syncSide(sideSlots[1], isFun, p2Effects);
    },
  };
}
