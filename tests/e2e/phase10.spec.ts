import { expect, test, type Page } from '@playwright/test';
import { DT } from '@shared/config';
import { phaseDurationTicks } from '@shared/match/stateMachine';
import type { BadmintonTestHooks, TestSnapshot } from '@shared/types';

declare global {
  interface Window {
    __BADMINTON__?: BadmintonTestHooks;
  }
}

const TICKS_TO_AWAIT_SERVE =
  phaseDurationTicks('MATCH_INTRO', DT) + phaseDurationTicks('SERVE_SETUP', DT);

interface ConsoleWatch {
  readonly consoleErrors: string[];
  readonly pageErrors: string[];
}

function watchConsole(page: Page): ConsoleWatch {
  const watch: ConsoleWatch = { consoleErrors: [], pageErrors: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      watch.consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    watch.pageErrors.push(err.message);
  });
  return watch;
}

function getState(page: Page): Promise<TestSnapshot> {
  return page.evaluate(() => window.__BADMINTON__!.getState());
}

test.describe('Phase 10 E2E: Trang bị, chỉ số & Cầu Nhựa Vàng', () => {
  test('P10-E01 Màn chọn trang bị: chọn Vợt Sấm Sét cho Minh → stats.power === 10 và giữ nguyên sau khi tải lại trang', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    await page.evaluate(() => window.__BADMINTON__!.pause());

    await page.getByTestId('menu-pve').click();
    await expect(page.getByTestId('character-select-screen')).toBeVisible();
    await page.getByTestId('char-pick-minh').click();
    await expect(page.getByTestId('char-pick-minh')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('character-select-next').click();
    await expect(page.getByTestId('equipment-screen')).toBeVisible();

    await page.getByTestId('equip-racket-thunder').click();
    await expect(page.getByTestId('equip-racket-thunder')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('equip-stat-power')).toContainText('10');

    await page.getByTestId('equipment-start').click();
    await expect(page.getByTestId('hud')).toBeVisible();

    await page.evaluate((n) => window.__BADMINTON__!.step(n), TICKS_TO_AWAIT_SERVE);
    const snap = await getState(page);
    expect(snap.players[0].character).toBe('minh');
    expect(snap.players[0].equipment?.racket).toBe('thunder');
    expect(snap.players[0].stats?.power).toBe(10);

    // Reload page and confirm persisted equipment selection remains active
    await page.reload();
    await page.evaluate(() => window.__BADMINTON__!.pause());
    await page.getByTestId('menu-pve').click();
    await expect(page.getByTestId('character-select-screen')).toBeVisible();
    await page.getByTestId('character-select-next').click();
    await expect(page.getByTestId('equipment-screen')).toBeVisible();
    await expect(page.getByTestId('equip-racket-thunder')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('equip-stat-power')).toContainText('10');

    await page.getByTestId('equipment-start').click();
    await page.evaluate((n) => window.__BADMINTON__!.step(n), TICKS_TO_AWAIT_SERVE);
    const reloaded = await getState(page);
    expect(reloaded.players[0].equipment?.racket).toBe('thunder');
    expect(reloaded.players[0].stats?.power).toBe(10);

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P10-E02 Chế độ Luyện tập: chuyển Cầu Nhựa Vàng, tung cầu → shuttle.type === plastic, 0 console.error', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');

    await page.getByTestId('menu-practice').click();
    await expect(page.getByTestId('practice-toolbar')).toBeVisible();
    await expect(page.getByTestId('practice-toolbar')).toContainText('LUYỆN TẬP');
    await expect(page.getByTestId('menu')).toBeHidden();

    await page.getByTestId('practice-shuttle-plastic').click();
    await expect(page.getByTestId('practice-shuttle-plastic')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.evaluate(() => window.__BADMINTON__!.pause());
    await page.getByTestId('practice-toss').click();
    await page.evaluate(() => window.__BADMINTON__!.step(10));

    const snap = await getState(page);
    expect(snap.phase).toBe('MENU');
    expect(snap.shuttle.type).toBe('plastic');
    expect(snap.shuttle.state).toBe('flying');

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });
});
