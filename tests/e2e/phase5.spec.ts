import { expect, test, type Page } from '@playwright/test';
import { DT } from '@shared/config';
import { phaseDurationTicks } from '@shared/match/stateMachine';
import { drawFirstServer } from '@shared/rules/serve';
import type { BadmintonTestHooks, PlayerIndex, TestSnapshot } from '@shared/types';

/** Ticks from `startMatch` to AWAIT_SERVE: MATCH_INTRO plus SERVE_SETUP (ticks). */
const TICKS_TO_AWAIT_SERVE =
  phaseDurationTicks('MATCH_INTRO', DT) + phaseDurationTicks('SERVE_SETUP', DT);
/** Play time of P5-E01 after AWAIT_SERVE: 20 s at 120 Hz (ticks). */
const PLAY_TICKS = 2400;
/** Points to win a game, as picked in the menu by P5-E01 (points). */
const POINTS_TO_WIN = 5;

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

/** Smallest seed whose first-server draw gives `server`, so a test knows who serves first. */
function seedWithFirstServer(server: PlayerIndex): number {
  for (let seed = 1; seed < 1000; seed += 1) {
    if (drawFirstServer(seed) === server) {
      return seed;
    }
  }
  throw new Error(`no seed below 1000 draws server ${server}`);
}

function getState(page: Page): Promise<TestSnapshot> {
  return page.evaluate(() => window.__BADMINTON__!.getState());
}

test.describe('Phase 5 — AI đối thủ (PvE) (e2e)', () => {
  test('P5-E01 chế độ PvE: bot tự giao cầu và ăn điểm khi P1 đứng yên', async ({ page }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    const seed = seedWithFirstServer(1);

    await page.evaluate((s) => {
      const hooks = window.__BADMINTON__!;
      hooks.pause();
      hooks.setSeed(s);
    }, seed);

    await page.getByTestId('menu-points-5').click();
    await page.getByTestId('menu-difficulty-normal').click();
    await page.getByTestId('menu-pve').click();
    await page.getByTestId('character-select-next').click();
    await page.getByTestId('equipment-start').click();

    // Skip the intro and the set-up: the 20 s (2400 ticks) below are all play, from the first AWAIT_SERVE.
    await page.evaluate((n) => window.__BADMINTON__!.step(n), TICKS_TO_AWAIT_SERVE);
    const start = await getState(page);
    expect(start.phase).toBe('AWAIT_SERVE');
    expect(start.mode).toBe('pve');
    expect(start.server).toBe(1);

    await page.evaluate((n) => window.__BADMINTON__!.step(n), PLAY_TICKS);
    const state = await getState(page);

    expect(state.tick - start.tick).toBe(PLAY_TICKS);
    // The match went on (no hang, no early end): still in the serve / rally / point flow.
    expect(['SERVE_SETUP', 'AWAIT_SERVE', 'RALLY', 'POINT_END', 'GAME_END', 'MATCH_END']).toContain(
      state.phase,
    );
    // P1 never moves, so every rally goes to the bot; the bot served more than once, so the game went past
    // the first point (points in a 5-point game, plus 5 per game already won).
    const botPoints = state.score.points[1] + POINTS_TO_WIN * state.score.games[1];
    expect(botPoints).toBeGreaterThanOrEqual(2);
    expect(state.score.points[0] + POINTS_TO_WIN * state.score.games[0]).toBe(0);
    const botServes = state.lastEvents.filter((ev) => ev.type === 'serve' && ev.server === 1);
    expect(botServes.length).toBeGreaterThanOrEqual(2);
    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P5-E02 đổi độ khó trong menu trước khi vào trận PvE', async ({ page }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');

    await page.getByTestId('menu-difficulty-easy').click();
    await expect(page.getByTestId('menu-difficulty-easy')).toHaveAttribute('aria-pressed', 'true');
    expect((await getState(page)).difficulty).toBe('easy');

    await page.getByTestId('menu-difficulty-hard').click();
    await expect(page.getByTestId('menu-difficulty-hard')).toHaveAttribute('aria-pressed', 'true');
    expect((await getState(page)).difficulty).toBe('hard');

    await page.getByTestId('menu-pve').click();
    await page.getByTestId('character-select-next').click();
    await page.getByTestId('equipment-start').click();
    const firstMatch = await getState(page);
    expect(firstMatch.mode).toBe('pve');
    expect(firstMatch.difficulty).toBe('hard');

    await page.keyboard.press('Escape');
    await page.getByTestId('pause-to-menu').click();
    await page.getByTestId('menu-difficulty-normal').click();
    await page.getByTestId('menu-pve').click();
    await page.getByTestId('character-select-next').click();
    await page.getByTestId('equipment-start').click();
    const secondMatch = await getState(page);
    expect(secondMatch.mode).toBe('pve');
    expect(secondMatch.difficulty).toBe('normal');

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });
});
