import { expect, test, type Page } from '@playwright/test';
import type { BadmintonTestHooks, ItemId, TestSnapshot } from '@shared/types';

declare global {
  interface Window {
    __BADMINTON__?: BadmintonTestHooks;
  }
}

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

async function enterRally(page: Page): Promise<TestSnapshot> {
  const snap = await page.evaluate(() => {
    const hooks = window.__BADMINTON__!;
    let s = hooks.getState();
    for (let i = 0; i < 40 && s.phase !== 'RALLY'; i += 1) {
      if (s.phase === 'AWAIT_SERVE') {
        if (s.server === 0) {
          hooks.setInput(0, { swing: 'high', aim: 0, aimSide: 0 }, 2);
          hooks.step(25);
        } else {
          hooks.step(25);
        }
      } else {
        hooks.step(30);
      }
      s = hooks.getState();
    }
    return s;
  });
  expect(snap.phase).toBe('RALLY');
  return snap;
}

test.describe('Phase 11 E2E: Chế độ Vui & Vật phẩm trong trận', () => {
  test('P11-E01 Chế độ Vui: startMatch({ ruleset: fun }), spawnGiftBox(-3, 1, magnet), đưa P1 tới hộp → HUD hiện Nam Châm và Slow-Mo overlay; 0 console.error', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    await page.evaluate(() => {
      window.__BADMINTON__!.pause();
      window.__BADMINTON__!.setSeed(1101);
      window.__BADMINTON__!.startMatch({
        mode: 'pve',
        ruleset: 'fun',
        pointsToWin: 5,
        gamesToWin: 1,
        seed: 1101,
      });
    });

    await expect(page.getByTestId('hud')).toBeVisible();
    await expect(page.getByTestId('hud-ruleset-badge')).toBeVisible();

    let snap = await enterRally(page);
    expect(snap.ruleset).toBe('fun');

    const magnetSpawned = await page.evaluate(() =>
      window.__BADMINTON__!.spawnGiftBox!(-3, 1, 'magnet'),
    );
    expect(magnetSpawned).toBe(true);

    snap = await getState(page);
    expect(snap.items).toHaveLength(1);
    expect(snap.items[0]?.item).toBe('magnet');

    // Move P1 to (-3, 1) and step through the 1.0 s (120-tick) fall so P1 picks up Magnet
    await page.evaluate(() => {
      window.__BADMINTON__!.setPlayerPos(0, -3, 1);
      window.__BADMINTON__!.step(125);
    });
    await expect(page.getByTestId('hud-effect-p1-magnet')).toBeVisible();
    await expect(page.getByTestId('hud-effect-p1-magnet')).toContainText('Nam châm');

    snap = await getState(page);
    expect(snap.players[0].effects?.some((e) => e.item === 'magnet')).toBe(true);

    // Also confirm Slow-Mo chip and cyan screen-edge overlay appear on pickup
    if (snap.phase !== 'RALLY') {
      snap = await enterRally(page);
    }
    const p1Pos = { x: snap.players[0].x, z: snap.players[0].z };
    const slowMoSpawned = await page.evaluate(
      ({ x, z, item }: { x: number; z: number; item: ItemId }) =>
        window.__BADMINTON__!.spawnGiftBox!(x, z, item),
      { x: p1Pos.x, z: p1Pos.z, item: 'slowmo' as ItemId },
    );
    expect(slowMoSpawned).toBe(true);

    await page.evaluate(() => window.__BADMINTON__!.step(125));
    await expect(page.getByTestId('hud-effect-p1-slowmo')).toBeVisible();
    await expect(page.getByTestId('slowmo-overlay')).toBeVisible();

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P11-E02 Chọn luật trên menu: chọn Vui → getState().ruleset === fun, tải lại trang giữ lựa chọn, Thi đấu tắt vật phẩm, 0 console.error', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    await page.evaluate(() => {
      window.__BADMINTON__!.pause();
      window.__BADMINTON__!.setSeed(1102);
    });

    await expect(page.getByTestId('menu-ruleset-competitive')).toBeVisible();
    await expect(page.getByTestId('menu-ruleset-fun')).toBeVisible();

    await page.getByTestId('menu-ruleset-fun').click();
    await expect(page.getByTestId('menu-ruleset-fun')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('menu-ruleset-competitive')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    let snap = await getState(page);
    expect(snap.ruleset).toBe('fun');

    // Reload and confirm Fun choice persists in localStorage and SimHost
    await page.reload();
    await page.evaluate(() => {
      window.__BADMINTON__!.pause();
      window.__BADMINTON__!.setSeed(1102);
    });
    await expect(page.getByTestId('menu-ruleset-fun')).toHaveAttribute('aria-pressed', 'true');
    snap = await getState(page);
    expect(snap.ruleset).toBe('fun');

    // Competitive ruleset disables badge, gift boxes, and manual spawnGiftBox
    await page.getByTestId('menu-ruleset-competitive').click();
    await expect(page.getByTestId('menu-ruleset-competitive')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.evaluate(() => {
      window.__BADMINTON__!.startMatch({
        mode: 'pve',
        ruleset: 'competitive',
        pointsToWin: 5,
        gamesToWin: 1,
        seed: 1102,
      });
    });
    await expect(page.getByTestId('hud-ruleset-badge')).toBeHidden();
    await expect(page.getByTestId('slowmo-overlay')).toBeHidden();

    snap = await enterRally(page);
    expect(snap.ruleset).toBe('competitive');
    const refused = await page.evaluate(() =>
      window.__BADMINTON__!.spawnGiftBox!(-2, 0, 'fireball'),
    );
    expect(refused).toBe(false);

    await page.evaluate(() => window.__BADMINTON__!.step(150));
    snap = await getState(page);
    expect(snap.items).toEqual([]);
    expect(snap.players[0].effects).toBeUndefined();
    expect(snap.players[1].effects).toBeUndefined();

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });
});
