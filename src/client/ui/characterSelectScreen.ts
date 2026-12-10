import { CHARACTER_IDS, getCharacterSpec, otherCharacter } from '@shared/characters';
import type { CharacterId, GameMode } from '@shared/types';
import { createCharacterPreview, type PreviewAngle } from './characterPreview';
import type { CharacterSelection } from './characterStore';
import { createEl, setText, setVisible } from './domUtil';
import { VI } from './i18n/vi';

/** Character selection overlay (`data-testid="character-select-screen"`). */
export interface CharacterSelectScreen {
  open(mode: Extract<GameMode, 'pve' | 'local'>, selection: Readonly<CharacterSelection>): void;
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

const STAT_MAX = 10;

function createStatRow(labelText: string): { root: HTMLElement; fill: HTMLElement; val: HTMLElement } {
  const root = createEl('div', 'char-stat-row');
  const label = createEl('span', 'char-stat-label');
  label.textContent = labelText;
  const track = createEl('div', 'char-stat-track');
  const fill = createEl('div', 'char-stat-fill');
  track.appendChild(fill);
  const val = createEl('span', 'char-stat-val');
  root.append(label, track, val);
  return { root, fill, val };
}

/**
 * Create the Character Select overlay screen per GAME_SPEC §15.19:
 * Minh / Lan pickers, 4 jersey color swatches, 3D turnaround preview (front/side/back), and stat bars.
 */
export function createCharacterSelectScreen(
  parent: HTMLElement,
  initial: Readonly<CharacterSelection>,
  callbacks: CharacterSelectCallbacks,
): CharacterSelectScreen {
  const root = createEl('div', 'match-overlay', 'character-select-screen');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', VI.characterSelect.title);

  const panel = createEl('div', 'match-panel char-select-panel');
  const header = createEl('div', 'char-select-header');
  const title = createEl('h2', 'match-title char-select-title');
  title.textContent = VI.characterSelect.title;
  const modeBadge = createEl('span', 'char-mode-badge', 'character-select-mode');
  header.append(title, modeBadge);

  // Player slot tabs (used in Local 2P; PvE shows P1 + auto-bot badge)
  const slotRow = createEl('div', 'menu-row char-slot-row');
  const slotP1Btn = createEl('button', 'match-btn match-btn--choice', 'char-slot-p1');
  slotP1Btn.type = 'button';
  slotP1Btn.textContent = VI.characterSelect.slotP1;
  const slotP2Btn = createEl('button', 'match-btn match-btn--choice', 'char-slot-p2');
  slotP2Btn.type = 'button';
  slotP2Btn.textContent = VI.characterSelect.slotP2;
  slotRow.append(slotP1Btn, slotP2Btn);

  const botNote = createEl('div', 'char-bot-note', 'char-bot-preview');

  const layout = createEl('div', 'char-select-body');

  // Left: 3D Turnaround preview + front/side/back buttons
  const leftCol = createEl('div', 'char-preview-col');
  const preview = createCharacterPreview();
  const angleRow = createEl('div', 'menu-row char-angle-row');
  const angleButtons: { angle: PreviewAngle; btn: HTMLButtonElement }[] = [];
  const angles: readonly { angle: PreviewAngle; testId: string; label: string }[] = [
    { angle: 'front', testId: 'preview-angle-front', label: VI.characterSelect.angleFront },
    { angle: 'side', testId: 'preview-angle-side', label: VI.characterSelect.angleSide },
    { angle: 'back', testId: 'preview-angle-back', label: VI.characterSelect.angleBack },
  ];
  for (const a of angles) {
    const btn = createEl('button', 'match-btn match-btn--choice char-angle-btn', a.testId);
    btn.type = 'button';
    btn.textContent = a.label;
    btn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      activeAngle = a.angle;
      preview.setAngle(a.angle, true);
      refreshAngles();
    });
    angleButtons.push({ angle: a.angle, btn });
    angleRow.appendChild(btn);
  }
  const dragHint = createEl('div', 'char-drag-hint');
  dragHint.textContent = VI.characterSelect.dragHint;
  leftCol.append(preview.element, angleRow, dragHint);

  // Right: Character cards, bio, stats, jersey swatches
  const rightCol = createEl('div', 'char-details-col');
  const charRow = createEl('div', 'menu-row');
  const charButtons: { id: CharacterId; btn: HTMLButtonElement }[] = [];
  for (const id of CHARACTER_IDS) {
    const spec = getCharacterSpec(id);
    const btn = createEl('button', 'match-btn match-btn--choice char-card-btn', `char-pick-${id}`);
    btn.type = 'button';
    btn.textContent =
      id === 'minh'
        ? `${VI.characterSelect.minhName} · #${spec.jerseyNumber}`
        : `${VI.characterSelect.lanName} · #${spec.jerseyNumber}`;
    btn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      if (editingSlot === 0) {
        current = { ...current, p1Character: id };
      } else {
        current = { ...current, p2Character: id };
      }
      callbacks.onSelectionChange(cloneCurrent());
      syncUi();
    });
    charButtons.push({ id, btn });
    charRow.appendChild(btn);
  }

  const bio = createEl('p', 'char-bio');
  const statsBox = createEl('div', 'char-stats-box');
  const powerRow = createStatRow(VI.characterSelect.statPower);
  const speedRow = createStatRow(VI.characterSelect.statSpeed);
  const jumpRow = createStatRow(VI.characterSelect.statJump);
  const controlRow = createStatRow(VI.characterSelect.statControl);
  statsBox.append(powerRow.root, speedRow.root, jumpRow.root, controlRow.root);

  const jerseyGroup = createEl('div', 'menu-group');
  const jerseyLabel = createEl('div', 'menu-caption');
  jerseyLabel.textContent = VI.characterSelect.jerseyLabel;
  const swatchRow = createEl('div', 'char-swatch-row');
  const swatches: HTMLButtonElement[] = [];
  for (let idx = 0; idx < 4; idx += 1) {
    const btn = createEl('button', 'char-swatch-btn', `jersey-swatch-${idx}`);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      const activeChar = editingSlot === 0 ? current.p1Character : current.p2Character;
      if (editingSlot === 0) {
        current = { ...current, p1Jerseys: { ...current.p1Jerseys, [activeChar]: idx } };
      } else {
        current = { ...current, p2Jerseys: { ...current.p2Jerseys, [activeChar]: idx } };
      }
      callbacks.onSelectionChange(cloneCurrent());
      syncUi();
    });
    swatches.push(btn);
    swatchRow.appendChild(btn);
  }
  jerseyGroup.append(jerseyLabel, swatchRow);
  rightCol.append(charRow, bio, statsBox, jerseyGroup);

  layout.append(leftCol, rightCol);

  const actions = createEl('div', 'menu-row char-actions-row');
  const backBtn = createEl('button', 'match-btn match-btn--choice', 'character-select-back');
  backBtn.type = 'button';
  backBtn.textContent = VI.characterSelect.back;
  backBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onBack();
  });

  const startBtn = createEl(
    'button',
    'match-btn match-btn--primary match-btn--choice',
    'character-select-start',
  );
  startBtn.type = 'button';
  startBtn.textContent = VI.characterSelect.start;
  startBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onStart(cloneCurrent(), currentMode);
  });
  actions.append(backBtn, startBtn);

  panel.append(header, slotRow, botNote, layout, actions);
  root.appendChild(panel);
  parent.appendChild(root);

  let currentMode: Extract<GameMode, 'pve' | 'local'> = 'pve';
  let editingSlot: 0 | 1 = 0;
  let activeAngle: PreviewAngle = 'front';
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

  const refreshAngles = (): void => {
    for (const entry of angleButtons) {
      entry.btn.setAttribute('aria-pressed', entry.angle === activeAngle ? 'true' : 'false');
    }
  };

  const applyStat = (row: { fill: HTMLElement; val: HTMLElement }, score: number, accentHex: string): void => {
    row.fill.style.width = `${(score / STAT_MAX) * 100}%`;
    row.fill.style.backgroundColor = accentHex;
    setText(row.val, String(score));
  };

  const syncUi = (): void => {
    setText(
      modeBadge,
      currentMode === 'pve' ? VI.characterSelect.modePve : VI.characterSelect.modeLocal,
    );
    setVisible(slotRow, currentMode === 'local');
    setVisible(botNote, currentMode === 'pve');

    if (currentMode === 'pve') {
      editingSlot = 0;
      const botChar = otherCharacter(current.p1Character);
      const botName = botChar === 'minh' ? VI.characterSelect.minhName : VI.characterSelect.lanName;
      setText(botNote, `${VI.characterSelect.botOpponent}: ${botName}`);
    } else {
      slotP1Btn.setAttribute('aria-pressed', editingSlot === 0 ? 'true' : 'false');
      slotP2Btn.setAttribute('aria-pressed', editingSlot === 1 ? 'true' : 'false');
    }

    const activeChar = editingSlot === 0 ? current.p1Character : current.p2Character;
    const activeJersey =
      editingSlot === 0 ? current.p1Jerseys[activeChar] : current.p2Jerseys[activeChar];
    const spec = getCharacterSpec(activeChar);
    const accentHex = spec.jerseys[activeJersey]?.hudAccentHex ?? spec.colors.jersey;

    for (const entry of charButtons) {
      entry.btn.setAttribute('aria-pressed', entry.id === activeChar ? 'true' : 'false');
    }

    setText(bio, activeChar === 'minh' ? VI.characterSelect.minhBio : VI.characterSelect.lanBio);
    applyStat(powerRow, spec.baseStats.power, accentHex);
    applyStat(speedRow, spec.baseStats.speed, accentHex);
    applyStat(jumpRow, spec.baseStats.jump, accentHex);
    applyStat(controlRow, spec.baseStats.control, accentHex);

    const jerseyNames =
      activeChar === 'minh' ? VI.characterSelect.minhJerseys : VI.characterSelect.lanJerseys;
    for (let idx = 0; idx < swatches.length; idx += 1) {
      const btn = swatches[idx]!;
      const option = spec.jerseys[idx];
      if (!option) continue;
      btn.style.backgroundColor = option.hex;
      btn.setAttribute('data-hex', option.hex);
      btn.setAttribute('aria-pressed', idx === activeJersey ? 'true' : 'false');
      const label = jerseyNames[idx] ?? option.id;
      btn.setAttribute('aria-label', label);
      btn.title = label;
    }

    preview.setCharacter(activeChar, activeJersey);
    refreshAngles();
  };

  slotP1Btn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    editingSlot = 0;
    syncUi();
  });
  slotP2Btn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    editingSlot = 1;
    syncUi();
  });

  syncUi();

  return {
    open(mode, selection) {
      currentMode = mode;
      editingSlot = 0;
      activeAngle = 'front';
      current = {
        p1Character: selection.p1Character,
        p2Character: selection.p2Character,
        p1Jerseys: { ...selection.p1Jerseys },
        p2Jerseys: { ...selection.p2Jerseys },
      };
      preview.setAngle('front', true);
      syncUi();
    },
    setVisible(visible) {
      setVisible(root, visible);
      preview.setVisible(visible);
    },
    focusPrimary: () => startBtn.focus(),
    dispose: () => {
      preview.dispose();
      root.remove();
    },
  };
}
