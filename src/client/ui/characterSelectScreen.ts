import { getCharacterSpec, otherCharacter } from '@shared/characters';
import type { CharacterId, Equipment, GameMode } from '@shared/types';
import type { PreviewAngle, CharacterPreview } from './characterPreview';
import { applyStatRow, createCharacterSelectView } from './characterSelectView';
import type { CharacterSelection } from './characterStore';
import { setText, setVisible } from './domUtil';
import type { EquipmentSelection } from './equipmentStore';
import { VI } from './i18n/vi';

/** Character selection overlay (`data-testid="character-select-screen"`). */
export interface CharacterSelectScreen {
  open(
    mode: Extract<GameMode, 'pve' | 'local'>,
    selection: Readonly<CharacterSelection>,
    equipment?: Readonly<EquipmentSelection>,
  ): void;
  setVisible(visible: boolean): void;
  focusPrimary(): void;
  dispose(): void;
}

export interface CharacterSelectCallbacks {
  onSelectionChange(next: CharacterSelection): void;
  onStart(next: CharacterSelection, mode: Extract<GameMode, 'pve' | 'local'>): void;
  onBack(): void;
  onUiClick?(): void;
}

/**
 * Create the Character Select overlay screen per GAME_SPEC §15.19:
 * Minh / Lan pickers, 4 jersey color swatches, 3D turnaround preview (front/side/back), and stat bars.
 */
export function createCharacterSelectScreen(
  parent: HTMLElement,
  initial: Readonly<CharacterSelection>,
  callbacks: CharacterSelectCallbacks,
  sharedPreview?: CharacterPreview,
): CharacterSelectScreen {
  let currentMode: Extract<GameMode, 'pve' | 'local'> = 'pve';
  let editingSlot: 0 | 1 = 0;
  let activeAngle: PreviewAngle = 'front';
  let previewVisible = false;
  let previewEquipment: Readonly<EquipmentSelection> | null = null;
  let current: CharacterSelection = {
    p1Character: initial.p1Character,
    p2Character: initial.p2Character,
    p1Jerseys: { ...initial.p1Jerseys },
    p2Jerseys: { ...initial.p2Jerseys },
  };

  const cloneCurrent = (): CharacterSelection => ({
    p1Character: current.p1Character,
    p2Character: current.p2Character,
    p1Jerseys: { ...current.p1Jerseys },
    p2Jerseys: { ...current.p2Jerseys },
  });

  const view = createCharacterSelectView(parent, {
    onSelectAngle: (angle) => {
      callbacks.onUiClick?.();
      activeAngle = angle;
      view.preview.setAngle(angle, true);
      refreshAngles();
    },
    onSelectCharacter: (id) => {
      callbacks.onUiClick?.();
      if (editingSlot === 0) {
        current = { ...current, p1Character: id };
      } else {
        current = { ...current, p2Character: id };
      }
      callbacks.onSelectionChange(cloneCurrent());
      syncUi();
    },
    onSelectJersey: (idx) => {
      callbacks.onUiClick?.();
      const activeChar = editingSlot === 0 ? current.p1Character : current.p2Character;
      if (editingSlot === 0) {
        current = { ...current, p1Jerseys: { ...current.p1Jerseys, [activeChar]: idx } };
      } else {
        current = { ...current, p2Jerseys: { ...current.p2Jerseys, [activeChar]: idx } };
      }
      callbacks.onSelectionChange(cloneCurrent());
      syncUi();
    },
    onSelectSlot: (slot) => {
      callbacks.onUiClick?.();
      editingSlot = slot;
      syncUi();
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

  const refreshAngles = (): void => {
    for (const entry of view.angleButtons) {
      entry.btn.setAttribute('aria-pressed', entry.angle === activeAngle ? 'true' : 'false');
    }
  };

  const syncUi = (): void => {
    setText(
      view.modeBadge,
      currentMode === 'pve' ? VI.characterSelect.modePve : VI.characterSelect.modeLocal,
    );
    setVisible(view.slotRow, currentMode === 'local');
    setVisible(view.botNote, currentMode === 'pve');

    if (currentMode === 'pve') {
      editingSlot = 0;
      const botChar: CharacterId = otherCharacter(current.p1Character);
      const botName = botChar === 'minh' ? VI.characterSelect.minhName : VI.characterSelect.lanName;
      setText(view.botNote, `${VI.characterSelect.botOpponent}: ${botName}`);
    } else {
      view.slotP1Btn.setAttribute('aria-pressed', editingSlot === 0 ? 'true' : 'false');
      view.slotP2Btn.setAttribute('aria-pressed', editingSlot === 1 ? 'true' : 'false');
    }

    const activeChar = editingSlot === 0 ? current.p1Character : current.p2Character;
    const activeJersey =
      editingSlot === 0 ? current.p1Jerseys[activeChar] : current.p2Jerseys[activeChar];
    const spec = getCharacterSpec(activeChar);
    const accentHex = spec.jerseys[activeJersey]?.hudAccentHex ?? spec.colors.jersey;

    for (const entry of view.charButtons) {
      entry.btn.setAttribute('aria-pressed', entry.id === activeChar ? 'true' : 'false');
    }

    setText(view.bio, activeChar === 'minh' ? VI.characterSelect.minhBio : VI.characterSelect.lanBio);
    applyStatRow(view.powerRow, spec.baseStats.power, accentHex);
    applyStatRow(view.speedRow, spec.baseStats.speed, accentHex);
    applyStatRow(view.jumpRow, spec.baseStats.jump, accentHex);
    applyStatRow(view.controlRow, spec.baseStats.control, accentHex);

    const jerseyNames =
      activeChar === 'minh' ? VI.characterSelect.minhJerseys : VI.characterSelect.lanJerseys;
    for (let idx = 0; idx < view.swatches.length; idx += 1) {
      const btn = view.swatches[idx]!;
      const option = spec.jerseys[idx];
      if (!option) continue;
      btn.style.backgroundColor = option.hex;
      btn.setAttribute('data-hex', option.hex);
      btn.setAttribute('aria-pressed', idx === activeJersey ? 'true' : 'false');
      const label = jerseyNames[idx] ?? option.id;
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }

    view.preview.setCharacter(activeChar, activeJersey);
    const activeEq: Readonly<Equipment> | null = previewEquipment
      ? editingSlot === 0
        ? previewEquipment.p1[activeChar]
        : previewEquipment.p2[activeChar]
      : null;
    view.preview.setEquipment(activeEq);
    refreshAngles();
  };

  syncUi();

  return {
    open(mode, selection, equipment) {
      currentMode = mode;
      editingSlot = 0;
      activeAngle = 'front';
      previewEquipment = equipment ?? null;
      current = {
        p1Character: selection.p1Character,
        p2Character: selection.p2Character,
        p1Jerseys: { ...selection.p1Jerseys },
        p2Jerseys: { ...selection.p2Jerseys },
      };
      view.preview.setAngle('front', true);
      syncUi();
    },
    setVisible(visible) {
      if (visible === previewVisible) {
        return;
      }
      previewVisible = visible;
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
