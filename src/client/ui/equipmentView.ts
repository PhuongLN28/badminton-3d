import { HEADBAND_IDS, RACKET_IDS, SHOE_IDS } from '@shared/items/equipment';
import type { HeadbandId, RacketId, ShoeId } from '@shared/types';
import { createCharacterPreview, type CharacterPreview } from './characterPreview';
import { createEl } from './domUtil';
import type { StatRowWidgets } from './characterSelectView';
import { VI } from './i18n/vi';

export interface EquipmentOptionBtn<T> {
  readonly value: T;
  readonly btn: HTMLButtonElement;
}

export interface EquipmentView {
  readonly root: HTMLElement;
  readonly modeBadge: HTMLElement;
  readonly slotRow: HTMLElement;
  readonly slotP1Btn: HTMLButtonElement;
  readonly slotP2Btn: HTMLButtonElement;
  readonly botNote: HTMLElement;
  readonly previewMount: HTMLElement;
  readonly preview: CharacterPreview;
  readonly ownsPreview: boolean;
  readonly charTitle: HTMLElement;
  readonly powerRow: StatRowWidgets;
  readonly speedRow: StatRowWidgets;
  readonly jumpRow: StatRowWidgets;
  readonly controlRow: StatRowWidgets;
  readonly perksText: HTMLElement;
  readonly racketButtons: readonly EquipmentOptionBtn<RacketId>[];
  readonly shoeButtons: readonly EquipmentOptionBtn<ShoeId | null>[];
  readonly headbandButtons: readonly EquipmentOptionBtn<HeadbandId | null>[];
  readonly backBtn: HTMLButtonElement;
  readonly startBtn: HTMLButtonElement;
}

export interface EquipmentViewHandlers {
  onSelectSlot(slot: 0 | 1): void;
  onSelectRacket(id: RacketId): void;
  onSelectShoe(id: ShoeId | null): void;
  onSelectHeadband(id: HeadbandId | null): void;
  onBack(): void;
  onStart(): void;
}

function createEquipStatRow(labelText: string, testId: string): StatRowWidgets {
  const root = createEl('div', 'char-stat-row', testId);
  const label = createEl('span', 'char-stat-label');
  label.textContent = labelText;
  const track = createEl('div', 'char-stat-track');
  const fill = createEl('div', 'char-stat-fill');
  track.appendChild(fill);
  const val = createEl('span', 'char-stat-val');
  root.append(label, track, val);
  return { root, fill, val };
}

function createEquipChoiceBtn(
  title: string,
  subtitle: string,
  testId: string,
  onClick: () => void,
): HTMLButtonElement {
  const btn = createEl('button', 'match-btn match-btn--choice equip-item-btn', testId);
  btn.type = 'button';
  const nameEl = createEl('span', 'equip-item-name');
  nameEl.textContent = title;
  const effEl = createEl('span', 'equip-item-effect');
  effEl.textContent = subtitle;
  btn.append(nameEl, effEl);
  btn.addEventListener('click', onClick);
  return btn;
}

/** Construct DOM structure for `EquipmentScreen` with semantic testids. */
export function createEquipmentView(
  parent: HTMLElement,
  handlers: EquipmentViewHandlers,
  sharedPreview?: CharacterPreview,
): EquipmentView {
  const root = createEl('div', 'match-overlay', 'equipment-screen');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', VI.equipment.title);

  const panel = createEl('div', 'match-panel equip-panel');
  const header = createEl('div', 'char-select-header');
  const title = createEl('h2', 'match-title char-select-title');
  title.textContent = VI.equipment.title;
  const modeBadge = createEl('span', 'char-mode-badge', 'equipment-mode');
  header.append(title, modeBadge);

  const slotRow = createEl('div', 'menu-row char-slot-row');
  const slotP1Btn = createEl('button', 'match-btn match-btn--choice', 'equip-slot-p1');
  slotP1Btn.type = 'button';
  slotP1Btn.textContent = VI.equipment.slotP1;
  slotP1Btn.addEventListener('click', () => handlers.onSelectSlot(0));
  const slotP2Btn = createEl('button', 'match-btn match-btn--choice', 'equip-slot-p2');
  slotP2Btn.type = 'button';
  slotP2Btn.textContent = VI.equipment.slotP2;
  slotP2Btn.addEventListener('click', () => handlers.onSelectSlot(1));
  slotRow.append(slotP1Btn, slotP2Btn);

  const botNote = createEl('div', 'char-bot-note', 'equip-bot-note');
  botNote.textContent = VI.equipment.botDefaultNote;

  const layout = createEl('div', 'equip-body');

  // Left: live 3D rig + resolved clamped [1..10] stat bars + perk chips
  const leftCol = createEl('div', 'char-preview-col');
  const previewMount = createEl('div', 'char-preview-mount');
  const ownsPreview = sharedPreview === undefined;
  const preview = sharedPreview ?? createCharacterPreview();
  if (ownsPreview) {
    previewMount.appendChild(preview.element);
  }
  const charTitle = createEl('div', 'equip-char-title');
  const statsBox = createEl('div', 'char-stats-box equip-stats-box');
  const powerRow = createEquipStatRow(VI.equipment.statPower, 'equip-stat-power');
  const speedRow = createEquipStatRow(VI.equipment.statSpeed, 'equip-stat-speed');
  const jumpRow = createEquipStatRow(VI.equipment.statJump, 'equip-stat-jump');
  const controlRow = createEquipStatRow(VI.equipment.statControl, 'equip-stat-control');
  statsBox.append(powerRow.root, speedRow.root, jumpRow.root, controlRow.root);
  const perksText = createEl('div', 'equip-perks-line', 'equip-perks');
  leftCol.append(previewMount, charTitle, statsBox, perksText);

  // Right: 3 slot groups (Racket, Shoes, Headband)
  const rightCol = createEl('div', 'equip-slots-col');

  const racketGroup = createEl('div', 'menu-group');
  const racketHeading = createEl('div', 'menu-caption');
  racketHeading.textContent = VI.equipment.racketGroup;
  const racketRow = createEl('div', 'equip-grid');
  const racketButtons: EquipmentOptionBtn<RacketId>[] = [];
  for (const id of RACKET_IDS) {
    const text = VI.equipment.rackets[id];
    const btn = createEquipChoiceBtn(text.name, text.effect, `equip-racket-${id}`, () =>
      handlers.onSelectRacket(id),
    );
    racketButtons.push({ value: id, btn });
    racketRow.appendChild(btn);
  }
  racketGroup.append(racketHeading, racketRow);

  const shoeGroup = createEl('div', 'menu-group');
  const shoeHeading = createEl('div', 'menu-caption');
  shoeHeading.textContent = VI.equipment.shoeGroup;
  const shoeRow = createEl('div', 'equip-grid');
  const shoeButtons: EquipmentOptionBtn<ShoeId | null>[] = [];
  const noneShoeBtn = createEquipChoiceBtn(
    VI.equipment.noneOption,
    VI.equipment.noneSub,
    'equip-shoe-none',
    () => handlers.onSelectShoe(null),
  );
  shoeButtons.push({ value: null, btn: noneShoeBtn });
  shoeRow.appendChild(noneShoeBtn);
  for (const id of SHOE_IDS) {
    const text = VI.equipment.shoes[id];
    const btn = createEquipChoiceBtn(text.name, text.effect, `equip-shoe-${id}`, () =>
      handlers.onSelectShoe(id),
    );
    shoeButtons.push({ value: id, btn });
    shoeRow.appendChild(btn);
  }
  shoeGroup.append(shoeHeading, shoeRow);

  const headbandGroup = createEl('div', 'menu-group');
  const headbandHeading = createEl('div', 'menu-caption');
  headbandHeading.textContent = VI.equipment.headbandGroup;
  const headbandRow = createEl('div', 'equip-grid');
  const headbandButtons: EquipmentOptionBtn<HeadbandId | null>[] = [];
  const noneBandBtn = createEquipChoiceBtn(
    VI.equipment.noneOption,
    VI.equipment.noneSub,
    'equip-headband-none',
    () => handlers.onSelectHeadband(null),
  );
  headbandButtons.push({ value: null, btn: noneBandBtn });
  headbandRow.appendChild(noneBandBtn);
  for (const id of HEADBAND_IDS) {
    const text = VI.equipment.headbands[id];
    const btn = createEquipChoiceBtn(text.name, text.effect, `equip-headband-${id}`, () =>
      handlers.onSelectHeadband(id),
    );
    headbandButtons.push({ value: id, btn });
    headbandRow.appendChild(btn);
  }
  headbandGroup.append(headbandHeading, headbandRow);

  rightCol.append(racketGroup, shoeGroup, headbandGroup);
  layout.append(leftCol, rightCol);

  const actions = createEl('div', 'menu-row char-actions-row');
  const backBtn = createEl('button', 'match-btn match-btn--choice', 'equipment-back');
  backBtn.type = 'button';
  backBtn.textContent = VI.equipment.back;
  backBtn.addEventListener('click', () => handlers.onBack());

  const startBtn = createEl(
    'button',
    'match-btn match-btn--primary match-btn--choice',
    'equipment-start',
  );
  startBtn.type = 'button';
  startBtn.textContent = VI.equipment.start;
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
    charTitle,
    powerRow,
    speedRow,
    jumpRow,
    controlRow,
    perksText,
    racketButtons,
    shoeButtons,
    headbandButtons,
    backBtn,
    startBtn,
  };
}
