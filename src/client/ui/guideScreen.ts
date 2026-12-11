import type { ShotType } from '@shared/types';
import { createEl, setVisible } from './domUtil';
import { VI } from './i18n/vi';

/** Controls and shots guide screen (`data-testid="guide-screen"`), per GAME_SPEC §11. */
export interface GuideScreen {
  setVisible(visible: boolean): void;
  focusPrimary(): void;
  dispose(): void;
}

export interface GuideScreenCallbacks {
  onBack(): void;
  onUiClick?(): void;
}

const SHOT_ORDER: readonly ShotType[] = [
  'CLEAR',
  'LIFT',
  'SMASH',
  'DRIVE',
  'DROP',
  'BLOCK',
  'NET_SHOT',
  'HIGH_SERVE',
  'LOW_SERVE',
];

function appendTableRow(
  tbody: HTMLElement,
  action: string,
  p1: string,
  p2: string,
): void {
  const tr = document.createElement('tr');
  const td1 = document.createElement('td');
  td1.textContent = action;
  const td2 = document.createElement('td');
  td2.textContent = p1;
  const td3 = document.createElement('td');
  td3.textContent = p2;
  tr.append(td1, td2, td3);
  tbody.appendChild(tr);
}

/** Create the Guide screen (`data-testid="guide-screen"`). */
export function createGuideScreen(
  parent: HTMLElement,
  callbacks: GuideScreenCallbacks,
): GuideScreen {
  const root = createEl('div', 'match-overlay', 'guide-screen');
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', VI.guide.title);

  const panel = createEl('div', 'match-panel match-panel--wide');
  const title = createEl('h2', 'match-title');
  title.textContent = VI.guide.title;

  const controlsHeading = createEl('div', 'menu-caption');
  controlsHeading.textContent = VI.guide.controlsTitle;

  const table = createEl('table', 'guide-table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const h of [VI.guide.colAction, VI.guide.colP1, VI.guide.colP2]) {
    const th = document.createElement('th');
    th.textContent = h;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);

  const tbody = document.createElement('tbody');
  const r = VI.guide.rows;
  appendTableRow(tbody, r.move, r.moveP1, r.moveP2);
  appendTableRow(tbody, r.jump, r.jumpP1, r.jumpP2);
  appendTableRow(tbody, r.sprint, r.sprintP1, r.sprintP2);
  appendTableRow(tbody, r.high, r.highP1, r.highP2);
  appendTableRow(tbody, r.soft, r.softP1, r.softP2);
  appendTableRow(tbody, r.cameraRotate, r.cameraRotateP1, r.cameraRotateP2);
  appendTableRow(tbody, r.cameraSwitch, r.cameraSwitchP1, r.cameraSwitchP2);
  appendTableRow(tbody, r.pause, r.pauseKey, r.pauseKey);
  appendTableRow(tbody, r.debug, r.debugKey, r.debugKey);
  table.append(thead, tbody);

  const shotsHeading = createEl('div', 'menu-caption');
  shotsHeading.textContent = VI.guide.shotsTitle;

  const shotList = createEl('ul', 'guide-shots');
  for (const shot of SHOT_ORDER) {
    const li = document.createElement('li');
    li.textContent = VI.guide.shots[shot];
    shotList.appendChild(li);
  }

  const tips = createEl('div', 'guide-tips');
  const p1 = document.createElement('p');
  p1.textContent = VI.guide.timingTip;
  const p2 = document.createElement('p');
  p2.textContent = VI.guide.aimTip;
  const p3 = document.createElement('p');
  p3.textContent = VI.guide.staminaTip;
  const p4 = document.createElement('p');
  p4.textContent = VI.guide.shuttleTip;
  tips.append(p1, p2, p3, p4);

  const equipHeading = createEl('div', 'menu-caption');
  equipHeading.textContent = VI.guide.equipmentTitle;
  const equipList = createEl('ul', 'guide-shots');
  const equipKeys: readonly (keyof typeof VI.guide.equipmentTips)[] = [
    'light_breeze',
    'thunder',
    'feather_light',
    'speed_shoes',
    'jump_shoes',
    'endurance_band',
  ];
  for (const key of equipKeys) {
    const li = document.createElement('li');
    li.textContent = VI.guide.equipmentTips[key];
    equipList.appendChild(li);
  }

  const itemsHeading = createEl('div', 'menu-caption');
  itemsHeading.textContent = VI.guide.itemsTitle;
  const itemsList = createEl('ul', 'guide-shots');
  const itemKeys: readonly (keyof typeof VI.guide.itemTips)[] = [
    'spawn',
    'fireball',
    'slowmo',
    'net_shield',
    'magnet',
  ];
  for (const key of itemKeys) {
    const li = document.createElement('li');
    li.textContent = VI.guide.itemTips[key];
    itemsList.appendChild(li);
  }

  const backBtn = createEl('button', 'match-btn match-btn--primary', 'guide-back');
  backBtn.type = 'button';
  backBtn.textContent = VI.guide.back;
  backBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onBack();
  });

  panel.append(
    title,
    controlsHeading,
    table,
    shotsHeading,
    shotList,
    equipHeading,
    equipList,
    itemsHeading,
    itemsList,
    tips,
    backBtn,
  );
  root.appendChild(panel);
  parent.appendChild(root);

  return {
    setVisible: (visible) => setVisible(root, visible),
    focusPrimary: () => backBtn.focus(),
    dispose: () => root.remove(),
  };
}
