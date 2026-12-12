import { getCharacterSpec } from '@shared/characters';
import { HEADBAND_IDS, RACKET_IDS, SHOE_IDS } from '@shared/items/equipment';
import type { ClientLobbyMsg } from '@shared/net/protocol';
import type {
  CharacterId,
  Equipment,
  GamesToWin,
  HeadbandId,
  PlayerIndex,
  PointsToWin,
  RacketId,
  Ruleset,
  ShoeId,
  ShuttleType,
} from '@shared/types';
import type { OnlineLobbyViewState, OnlineSeatViewState } from './onlineScreen';
import { createEl, setText, setVisible } from './domUtil';
import { VI } from './i18n/vi';

export interface OnlineLobbyPanel {
  readonly root: HTMLElement;
  sync(view: OnlineLobbyViewState): void;
  focusPrimary(): void;
}

function charName(id: CharacterId): string {
  return id === 'minh' ? VI.characterSelect.minhName : VI.characterSelect.lanName;
}

function addOpt(select: HTMLSelectElement, value: string, label: string): void {
  const opt = document.createElement('option');
  opt.value = value;
  opt.textContent = label;
  select.appendChild(opt);
}

function syncSelectValue(select: HTMLSelectElement, val: string): void {
  if (select.value !== val) select.value = val;
}

function equipmentLabel(eq: Equipment): string {
  const r = VI.equipment.rackets[eq.racket].name;
  const s = eq.shoe ? ` · ${VI.equipment.shoes[eq.shoe].name}` : '';
  const h = eq.headband ? ` · ${VI.equipment.headbands[eq.headband].name}` : '';
  return `${r}${s}${h}`;
}

export function createOnlineLobbyPanel(callbacks: {
  onLobbyChange(patch: ClientLobbyMsg): void;
  onToggleReady(nextReady: boolean): void;
  onLeaveRoom(): void;
  onUiClick?(): void;
}): OnlineLobbyPanel {
  const root = createEl('div', 'online-lobby', 'online-lobby');
  root.hidden = true;

  const codeRow = createEl('div', 'online-code-row');
  const codeLabel = createEl('span', 'online-code-label');
  codeLabel.textContent = VI.online.roomCodeLabel;
  const codeVal = createEl('strong', 'online-code-value', 'online-room-code');
  const copyBtn = createEl('button', 'match-btn online-btn-sm', 'online-copy-code');
  copyBtn.type = 'button';
  copyBtn.textContent = VI.online.copyCode;
  let copiedResetTimer: ReturnType<typeof setTimeout> | null = null;
  copyBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    const txt = codeVal.textContent ?? '';
    if (txt && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(txt).catch(() => {});
    }
    copyBtn.textContent = VI.online.copied;
    if (copiedResetTimer !== null) clearTimeout(copiedResetTimer);
    copiedResetTimer = setTimeout(() => {
      copyBtn.textContent = VI.online.copyCode;
    }, 1500);
  });
  codeRow.append(codeLabel, codeVal, copyBtn);

  const seatsRow = createEl('div', 'online-seats-grid');
  const createSeatCard = (idx: PlayerIndex) => {
    const card = createEl('div', 'online-seat-card', `online-seat-${idx}`);
    const head = createEl('div', 'online-seat-head');
    const detail = createEl('div', 'online-seat-detail');
    const status = createEl('div', 'online-seat-status');
    card.append(head, detail, status);
    return { card, head, detail, status };
  };
  const seatCards = [createSeatCard(0), createSeatCard(1)] as const;
  seatsRow.append(seatCards[0].card, seatCards[1].card);

  const setupBox = createEl('div', 'online-section');
  const setupTitle = createEl('div', 'online-section-title');
  setupTitle.textContent = VI.online.localSetupTitle;

  const charRow = createEl('div', 'online-btn-row');
  const minhBtn = createEl('button', 'match-btn online-btn-sm', 'online-char-minh');
  minhBtn.type = 'button';
  minhBtn.textContent = VI.characterSelect.minhName;
  const lanBtn = createEl('button', 'match-btn online-btn-sm', 'online-char-lan');
  lanBtn.type = 'button';
  lanBtn.textContent = VI.characterSelect.lanName;
  minhBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onLobbyChange({ character: 'minh' });
  });
  lanBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onLobbyChange({ character: 'lan' });
  });
  charRow.append(minhBtn, lanBtn);

  const jerseyRow = createEl('div', 'online-btn-row');
  const jerseyBtns: HTMLButtonElement[] = [];
  for (let i = 0; i < 4; i += 1) {
    const btn = createEl('button', 'match-btn online-btn-xs', `online-jersey-${i}`);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      callbacks.onUiClick?.();
      callbacks.onLobbyChange({ jersey: i });
    });
    jerseyRow.appendChild(btn);
    jerseyBtns.push(btn);
  }

  const equipRow = createEl('div', 'online-select-grid');
  const racketSel = createEl('select', 'online-select', 'online-racket');
  for (const id of RACKET_IDS) addOpt(racketSel, id, VI.equipment.rackets[id].name);
  racketSel.addEventListener('change', () => {
    callbacks.onLobbyChange({ equipment: { racket: racketSel.value as RacketId } });
  });

  const shoeSel = createEl('select', 'online-select', 'online-shoe');
  addOpt(shoeSel, 'none', VI.equipment.noneOption);
  for (const id of SHOE_IDS) addOpt(shoeSel, id, VI.equipment.shoes[id].name);
  shoeSel.addEventListener('change', () => {
    const v = shoeSel.value === 'none' ? null : (shoeSel.value as ShoeId);
    callbacks.onLobbyChange({ equipment: { shoe: v } });
  });

  const bandSel = createEl('select', 'online-select', 'online-headband');
  addOpt(bandSel, 'none', VI.equipment.noneOption);
  for (const id of HEADBAND_IDS) addOpt(bandSel, id, VI.equipment.headbands[id].name);
  bandSel.addEventListener('change', () => {
    const v = bandSel.value === 'none' ? null : (bandSel.value as HeadbandId);
    callbacks.onLobbyChange({ equipment: { headband: v } });
  });
  equipRow.append(racketSel, shoeSel, bandSel);
  setupBox.append(setupTitle, charRow, jerseyRow, equipRow);

  const rulesBox = createEl('div', 'online-section');
  const rulesTitle = createEl('div', 'online-section-title');
  rulesTitle.textContent = VI.online.rulesTitle;
  const rulesHint = createEl('div', 'online-rules-hint');

  const rulesGrid = createEl('div', 'online-select-grid');
  const rulesetSel = createEl('select', 'online-select', 'online-ruleset');
  addOpt(rulesetSel, 'competitive', VI.online.rulesetCompetitive);
  addOpt(rulesetSel, 'fun', VI.online.rulesetFun);
  rulesetSel.addEventListener('change', () => {
    callbacks.onLobbyChange({ ruleset: rulesetSel.value as Ruleset });
  });

  const pointsSel = createEl('select', 'online-select', 'online-points');
  for (const pt of [5, 11, 21] as const) addOpt(pointsSel, String(pt), `${pt}`);
  pointsSel.addEventListener('change', () => {
    callbacks.onLobbyChange({ pointsToWin: Number(pointsSel.value) as PointsToWin });
  });

  const gamesSel = createEl('select', 'online-select', 'online-games');
  addOpt(gamesSel, '1', 'BO1 (1 ván)');
  addOpt(gamesSel, '2', 'BO3 (2 ván thắng)');
  gamesSel.addEventListener('change', () => {
    callbacks.onLobbyChange({ gamesToWin: Number(gamesSel.value) as GamesToWin });
  });

  const shuttleSel = createEl('select', 'online-select', 'online-shuttle');
  addOpt(shuttleSel, 'feather', VI.online.shuttleFeather);
  addOpt(shuttleSel, 'plastic', VI.online.shuttlePlastic);
  shuttleSel.addEventListener('change', () => {
    callbacks.onLobbyChange({ shuttleType: shuttleSel.value as ShuttleType });
  });
  rulesGrid.append(rulesetSel, pointsSel, gamesSel, shuttleSel);
  rulesBox.append(rulesTitle, rulesHint, rulesGrid);

  const footer = createEl('div', 'online-footer');
  const readyBtn = createEl('button', 'match-btn match-btn--primary', 'online-ready');
  readyBtn.type = 'button';
  let localReady = false;
  readyBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onToggleReady(!localReady);
  });
  const leaveBtn = createEl('button', 'match-btn', 'online-leave');
  leaveBtn.type = 'button';
  leaveBtn.textContent = VI.online.leaveRoom;
  leaveBtn.addEventListener('click', () => {
    callbacks.onUiClick?.();
    callbacks.onLeaveRoom();
  });
  footer.append(readyBtn, leaveBtn);

  root.append(codeRow, seatsRow, setupBox, rulesBox, footer);

  const renderSeat = (idx: PlayerIndex, seat: OnlineSeatViewState, isSelf: boolean): void => {
    const uiSeat = seatCards[idx];
    const baseRole = idx === 0 ? VI.online.seatHost : VI.online.seatGuest;
    setText(uiSeat.head, isSelf ? `${baseRole} ${VI.online.youTag}` : baseRole);
    uiSeat.card.classList.toggle('online-seat-card--self', isSelf);
    uiSeat.card.classList.toggle('online-seat-card--ready', seat.connected && seat.ready);
    if (!seat.connected) {
      setText(uiSeat.detail, VI.online.seatEmpty);
      setText(uiSeat.status, VI.online.readyWaiting);
      return;
    }
    setText(uiSeat.detail, `${charName(seat.character)} · ${equipmentLabel(seat.equipment)}`);
    setText(uiSeat.status, seat.ready ? VI.online.readyOn : VI.online.readyWaiting);
  };

  const sync = (view: OnlineLobbyViewState): void => {
    setVisible(root, true);
    setText(codeVal, view.roomCode);
    renderSeat(0, view.seats[0], view.localSeat === 0);
    renderSeat(1, view.seats[1], view.localSeat === 1);

    const mine = view.seats[view.localSeat];
    localReady = mine.ready;
    minhBtn.classList.toggle('online-chip--active', mine.character === 'minh');
    lanBtn.classList.toggle('online-chip--active', mine.character === 'lan');

    const jerseys = getCharacterSpec(mine.character).jerseys;
    const jNames =
      mine.character === 'minh' ? VI.characterSelect.minhJerseys : VI.characterSelect.lanJerseys;
    for (let i = 0; i < jerseyBtns.length; i += 1) {
      const btn = jerseyBtns[i]!;
      const has = i < jerseys.length;
      setVisible(btn, has);
      if (has) {
        setText(btn, jNames[i] ?? String(i + 1));
        btn.classList.toggle('online-chip--active', mine.jersey === i);
      }
    }

    syncSelectValue(racketSel, mine.equipment.racket);
    syncSelectValue(shoeSel, mine.equipment.shoe ?? 'none');
    syncSelectValue(bandSel, mine.equipment.headband ?? 'none');

    const isHost = view.localSeat === 0;
    setText(rulesHint, isHost ? VI.online.rulesHostHint : VI.online.rulesGuestHint);
    rulesetSel.disabled = !isHost;
    pointsSel.disabled = !isHost;
    gamesSel.disabled = !isHost;
    shuttleSel.disabled = !isHost || view.ruleset !== 'fun';

    syncSelectValue(rulesetSel, view.ruleset);
    syncSelectValue(pointsSel, String(view.pointsToWin));
    syncSelectValue(gamesSel, String(view.gamesToWin));
    syncSelectValue(shuttleSel, view.shuttleType);

    setText(readyBtn, localReady ? VI.online.unreadyBtn : VI.online.readyBtn);
    readyBtn.classList.toggle('online-btn--ready-on', localReady);
  };

  return {
    root,
    sync,
    focusPrimary: () => readyBtn.focus(),
  };
}
