import { STAMINA_REGEN_PER_S } from '@shared/config';
import { getCharacterSpec, otherCharacter } from '@shared/characters';
import { DEFAULT_EQUIPMENT, cloneEquipment } from '@shared/items/equipment';
import { resolveCharacterPlayerParams } from '@shared/player/stats';
import type { CharacterId, Equipment, GameMode, HeadbandId, RacketId, ShoeId } from '@shared/types';
import type { CharacterPreview } from './characterPreview';
import { applyStatRow } from './characterSelectView';
import type { CharacterSelection } from './characterStore';
import { fillTemplate, setText, setVisible } from './domUtil';
import {
  DEFAULT_EQUIPMENT_SELECTION,
  sanitizeEquipmentSelection,
  type EquipmentSelection,
} from './equipmentStore';
import { createEquipmentView } from './equipmentView';
import { VI } from './i18n/vi';

/** Equipment loadout overlay (`data-testid="equipment-screen"`). */
export interface EquipmentScreen {
  open(
    mode: Extract<GameMode, 'pve' | 'local'>,
    characters: Readonly<CharacterSelection>,
    equipment: Readonly<EquipmentSelection>,
  ): void;
  setVisible(visible: boolean): void;
  focusPrimary(): void;
  dispose(): void;
}

export interface EquipmentScreenCallbacks {
  onSelectionChange(next: EquipmentSelection): void;
  onStart(next: EquipmentSelection, mode: Extract<GameMode, 'pve' | 'local'>): void;
  onBack(): void;
  onUiClick?(): void;
}

function updateGroupPressed<T>(
  buttons: ReadonlyArray<{ readonly value: T; readonly btn: HTMLButtonElement }>,
  active: T,
): void {
  for (const entry of buttons) {
    entry.btn.setAttribute('aria-pressed', entry.value === active ? 'true' : 'false');
  }
}

/**
 * Create the Phase 10 Equipment screen allowing players to pick racket, shoes, and headband
 * per character slot while inspecting live clamped `[1..10]` stat bars and 3D equipment visuals.
 */
export function createEquipmentScreen(
  parent: HTMLElement,
  initial: Readonly<EquipmentSelection>,
  callbacks: EquipmentScreenCallbacks,
  sharedPreview?: CharacterPreview,
): EquipmentScreen {
  let currentMode: Extract<GameMode, 'pve' | 'local'> = 'pve';
  let editingSlot: 0 | 1 = 0;
  let screenVisible = false;
  let chars: CharacterSelection = {
    p1Character: 'minh',
    p2Character: 'lan',
    p1Jerseys: { minh: 0, lan: 0 },
    p2Jerseys: { minh: 0, lan: 0 },
  };
  let current: EquipmentSelection = sanitizeEquipmentSelection(initial);

  const cloneCurrent = (): EquipmentSelection => sanitizeEquipmentSelection(current);

  const getActiveChar = (): CharacterId => {
    if (currentMode === 'pve') {
      return editingSlot === 0 ? chars.p1Character : otherCharacter(chars.p1Character);
    }
    return editingSlot === 0 ? chars.p1Character : chars.p2Character;
  };

  const getActiveEquipment = (): Equipment => {
    const ch = getActiveChar();
    if (currentMode === 'pve' && editingSlot === 1) {
      return cloneEquipment(DEFAULT_EQUIPMENT);
    }
    return editingSlot === 0 ? current.p1[ch] : current.p2[ch];
  };

  const mutateActiveEquipment = (patch: Partial<Equipment>): void => {
    const ch = getActiveChar();
    if (editingSlot === 0) {
      current = {
        ...current,
        p1: {
          ...current.p1,
          [ch]: { ...current.p1[ch], ...patch },
        },
      };
    } else {
      current = {
        ...current,
        p2: {
          ...current.p2,
          [ch]: { ...current.p2[ch], ...patch },
        },
      };
    }
    callbacks.onSelectionChange(cloneCurrent());
    syncUi();
  };

  const view = createEquipmentView(parent, {
    onSelectSlot: (slot) => {
      callbacks.onUiClick?.();
      editingSlot = slot;
      syncUi();
    },
    onSelectRacket: (id: RacketId) => {
      callbacks.onUiClick?.();
      mutateActiveEquipment({ racket: id });
    },
    onSelectShoe: (id: ShoeId | null) => {
      callbacks.onUiClick?.();
      mutateActiveEquipment({ shoe: id });
    },
    onSelectHeadband: (id: HeadbandId | null) => {
      callbacks.onUiClick?.();
      mutateActiveEquipment({ headband: id });
    },
    onBack: () => {
      callbacks.onUiClick?.();
      callbacks.onBack();
    },
    onStart: () => {
      callbacks.onUiClick?.();
      callbacks.onStart(cloneCurrent(), currentMode);
    },
  }, sharedPreview);

  const syncUi = (): void => {
    setText(view.modeBadge, currentMode === 'pve' ? VI.equipment.modePve : VI.equipment.modeLocal);
    setVisible(view.slotRow, currentMode === 'local');
    setVisible(view.botNote, currentMode === 'pve');

    if (currentMode === 'pve') {
      editingSlot = 0;
    } else {
      view.slotP1Btn.setAttribute('aria-pressed', editingSlot === 0 ? 'true' : 'false');
      view.slotP2Btn.setAttribute('aria-pressed', editingSlot === 1 ? 'true' : 'false');
    }

    const activeChar = getActiveChar();
    const activeJersey =
      editingSlot === 0 ? chars.p1Jerseys[activeChar] : chars.p2Jerseys[activeChar];
    const spec = getCharacterSpec(activeChar);
    const accentHex = spec.jerseys[activeJersey]?.hudAccentHex ?? spec.colors.jersey;
    const eq = getActiveEquipment();
    const resolved = resolveCharacterPlayerParams(activeChar, eq);

    const charName =
      activeChar === 'minh' ? VI.characterSelect.minhName : VI.characterSelect.lanName;
    setText(view.charTitle, `${charName} · #${spec.jerseyNumber}`);

    applyStatRow(view.powerRow, resolved.stats.power, accentHex);
    applyStatRow(view.speedRow, resolved.stats.speed, accentHex);
    applyStatRow(view.jumpRow, resolved.stats.jump, accentHex);
    applyStatRow(view.controlRow, resolved.stats.control, accentHex);

    const perks: string[] = [
      fillTemplate(VI.equipment.perkWindup, { ms: Math.round(resolved.swingWindupS * 1000) }),
    ];
    if (resolved.hitboxScale > 1.001) {
      perks.push(
        fillTemplate(VI.equipment.perkReach, { pct: Math.round((resolved.hitboxScale - 1) * 100) }),
      );
    }
    const regenRatio = STAMINA_REGEN_PER_S > 0 ? resolved.staminaRegenPerS / STAMINA_REGEN_PER_S : 1;
    if (regenRatio > 1.001) {
      perks.push(
        fillTemplate(VI.equipment.perkRegen, {
          pct: Math.round((regenRatio - 1) * 100),
        }),
      );
    }
    setText(view.perksText, perks.join(' · '));

    updateGroupPressed(view.racketButtons, eq.racket);
    updateGroupPressed(view.shoeButtons, eq.shoe);
    updateGroupPressed(view.headbandButtons, eq.headband);

    view.preview.setCharacter(activeChar, activeJersey);
    view.preview.setEquipment(eq);
  };

  current = sanitizeEquipmentSelection(DEFAULT_EQUIPMENT_SELECTION);
  syncUi();

  return {
    open(mode, nextChars, nextEq) {
      currentMode = mode;
      editingSlot = 0;
      chars = {
        p1Character: nextChars.p1Character,
        p2Character: nextChars.p2Character,
        p1Jerseys: { ...nextChars.p1Jerseys },
        p2Jerseys: { ...nextChars.p2Jerseys },
      };
      current = sanitizeEquipmentSelection(nextEq);
      view.preview.setAngle('front', true);
      syncUi();
    },
    setVisible(visible) {
      if (visible === screenVisible) {
        return;
      }
      screenVisible = visible;
      setVisible(view.root, visible);
      if (visible) {
        if (view.preview.element.parentNode !== view.previewMount) {
          view.previewMount.appendChild(view.preview.element);
        }
        syncUi();
        view.preview.setVisible(true);
      } else if (view.preview.element.parentNode === view.previewMount) {
        view.preview.setVisible(false);
      }
    },
    focusPrimary: () => view.startBtn.focus(),
    dispose: () => {
      if (view.ownsPreview) {
        view.preview.dispose();
      }
      view.root.remove();
    },
  };
}
