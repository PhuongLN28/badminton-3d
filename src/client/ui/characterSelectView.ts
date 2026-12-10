import { CHARACTER_IDS, getCharacterSpec } from '@shared/characters';
import type { CharacterId } from '@shared/types';
import { createCharacterPreview, type CharacterPreview, type PreviewAngle } from './characterPreview';
import { createEl, setText } from './domUtil';
import { VI } from './i18n/vi';

const STAT_MAX = 10;

export interface StatRowWidgets {
  readonly root: HTMLElement;
  readonly fill: HTMLElement;
  readonly val: HTMLElement;
}

export interface CharacterSelectView {
  readonly root: HTMLElement;
  readonly modeBadge: HTMLElement;
  readonly slotRow: HTMLElement;
  readonly slotP1Btn: HTMLButtonElement;
  readonly slotP2Btn: HTMLButtonElement;
  readonly botNote: HTMLElement;
  readonly previewMount: HTMLElement;
  readonly preview: CharacterPreview;
  readonly ownsPreview: boolean;
  readonly angleButtons: readonly { readonly angle: PreviewAngle; readonly btn: HTMLButtonElement }[];
  readonly charButtons: readonly { readonly id: CharacterId; readonly btn: HTMLButtonElement }[];
  readonly bio: HTMLElement;
  readonly powerRow: StatRowWidgets;
  readonly speedRow: StatRowWidgets;
  readonly jumpRow: StatRowWidgets;
  readonly controlRow: StatRowWidgets;
  readonly swatches: readonly HTMLButtonElement[];
  readonly startBtn: HTMLButtonElement;
}

export interface CharacterSelectViewHandlers {
  onSelectAngle(angle: PreviewAngle): void;
  onSelectCharacter(id: CharacterId): void;
  onSelectJersey(index: number): void;
  onSelectSlot(slot: 0 | 1): void;
  onBack(): void;
  onStart(): void;
}

function createStatRow(labelText: string): StatRowWidgets {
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

/** Update a stat bar row width, color, and numeric value cleanly. */
export function applyStatRow(row: StatRowWidgets, score: number, accentHex: string): void {
  row.fill.style.width = `${(score / STAT_MAX) * 100}%`;
  row.fill.style.backgroundColor = accentHex;
  setText(row.val, String(score));
}

/** Construct DOM structure for `CharacterSelectScreen` preserving all `data-testid` attributes. */
export function createCharacterSelectView(
  parent: HTMLElement,
  handlers: CharacterSelectViewHandlers,
  sharedPreview?: CharacterPreview,
): CharacterSelectView {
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

  const slotRow = createEl('div', 'menu-row char-slot-row');
  const slotP1Btn = createEl('button', 'match-btn match-btn--choice', 'char-slot-p1');
  slotP1Btn.type = 'button';
  slotP1Btn.textContent = VI.characterSelect.slotP1;
  slotP1Btn.addEventListener('click', () => handlers.onSelectSlot(0));
  const slotP2Btn = createEl('button', 'match-btn match-btn--choice', 'char-slot-p2');
  slotP2Btn.type = 'button';
  slotP2Btn.textContent = VI.characterSelect.slotP2;
  slotP2Btn.addEventListener('click', () => handlers.onSelectSlot(1));
  slotRow.append(slotP1Btn, slotP2Btn);

  const botNote = createEl('div', 'char-bot-note', 'char-bot-preview');
  const layout = createEl('div', 'char-select-body');

  // Left: 3D Turnaround preview + front/side/back buttons
  const leftCol = createEl('div', 'char-preview-col');
  const previewMount = createEl('div', 'char-preview-mount');
  const ownsPreview = sharedPreview === undefined;
  const preview = sharedPreview ?? createCharacterPreview();
  previewMount.appendChild(preview.element);
  const angleRow = createEl('div', 'menu-row char-angle-row');
  const angleSpecs: readonly { angle: PreviewAngle; testId: string; label: string }[] = [
    { angle: 'front', testId: 'preview-angle-front', label: VI.characterSelect.angleFront },
    { angle: 'side', testId: 'preview-angle-side', label: VI.characterSelect.angleSide },
    { angle: 'back', testId: 'preview-angle-back', label: VI.characterSelect.angleBack },
  ];
  const angleButtons: { angle: PreviewAngle; btn: HTMLButtonElement }[] = [];
  for (const a of angleSpecs) {
    const btn = createEl('button', 'match-btn match-btn--choice char-angle-btn', a.testId);
    btn.type = 'button';
    btn.textContent = a.label;
    btn.addEventListener('click', () => handlers.onSelectAngle(a.angle));
    angleButtons.push({ angle: a.angle, btn });
    angleRow.appendChild(btn);
  }
  const dragHint = createEl('div', 'char-drag-hint');
  dragHint.textContent = VI.characterSelect.dragHint;
  leftCol.append(previewMount, angleRow, dragHint);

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
    btn.addEventListener('click', () => handlers.onSelectCharacter(id));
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
    btn.addEventListener('click', () => handlers.onSelectJersey(idx));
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
  backBtn.addEventListener('click', () => handlers.onBack());

  const startBtn = createEl(
    'button',
    'match-btn match-btn--primary match-btn--choice',
    'character-select-next',
  );
  startBtn.type = 'button';
  startBtn.textContent = VI.characterSelect.next;
  startBtn.addEventListener('click', () => handlers.onStart());
  actions.append(backBtn, startBtn);

  panel.append(header, slotRow, botNote, layout, actions);
  root.appendChild(panel);
  parent.appendChild(root);

  return {
    root,
    modeBadge,
    slotRow,
    slotP1Btn,
    slotP2Btn,
    botNote,
    previewMount,
    preview,
    ownsPreview,
    angleButtons,
    charButtons,
    bio,
    powerRow,
    speedRow,
    jumpRow,
    controlRow,
    swatches,
    startBtn,
  };
}
