import { expect, test, type Page } from '@playwright/test';
import { DT } from '@shared/config';
import { phaseDurationTicks, serveWindupTicks } from '@shared/match/stateMachine';
import { drawFirstServer } from '@shared/rules/serve';
import type { BadmintonTestHooks, PlayerIndex } from '@shared/types';

declare global {
  interface Window {
    __BADMINTON__?: BadmintonTestHooks;
  }
}

const TICKS_TO_AWAIT_SERVE =
  phaseDurationTicks('MATCH_INTRO', DT) + phaseDurationTicks('SERVE_SETUP', DT);
const SERVE_WINDUP_TICKS = serveWindupTicks(DT);
const TICKS_TO_MATCH_END = phaseDurationTicks('POINT_END', DT) + phaseDurationTicks('GAME_END', DT);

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

function seedWithFirstServer(server: PlayerIndex): number {
  for (let seed = 1; seed < 1000; seed += 1) {
    if (drawFirstServer(seed) === server) {
      return seed;
    }
  }
  throw new Error(`no seed below 1000 draws server ${server}`);
}

test.describe('Phase 6 — Nhân vật, animation, âm thanh, giao diện (e2e)', () => {
  test('P6-E01 Ảnh màn hình trận đấu: canvas không trống (độ biến thiên pixel > ngưỡng), 0 console.error', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');
    const seed = seedWithFirstServer(0);

    await page.evaluate(
      ({ matchSeed, toAwaitServe, windup }) => {
        const hooks = window.__BADMINTON__!;
        hooks.pause();
        hooks.startMatch({ pointsToWin: 5, gamesToWin: 1, seed: matchSeed });
        hooks.step(toAwaitServe);
        hooks.setInput(0, { swing: 'high' }, 1);
        hooks.step(windup + 1 + 18);
      },
      { matchSeed: seed, toAwaitServe: TICKS_TO_AWAIT_SERVE, windup: SERVE_WINDUP_TICKS },
    );

    await expect(page.getByTestId('hud')).toBeVisible();
    const pngBase64 = (await page.locator('canvas').screenshot()).toString('base64');

    const stats = await page.evaluate(async (b64: string) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'image/png' });
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

      let count = 0;
      let sum = 0;
      let sumSq = 0;
      const buckets = new Set<number>();
      // Sample every 8th pixel for fast pixel variance and color diversity measurement.
      for (let i = 0; i < data.length; i += 32) {
        const r = data[i] ?? 0;
        const g = data[i + 1] ?? 0;
        const b = data[i + 2] ?? 0;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        sum += lum;
        sumSq += lum * lum;
        count += 1;
        buckets.add(((r >> 5) << 10) | ((g >> 5) << 5) | (b >> 5));
      }
      const mean = sum / count;
      const variance = Math.max(0, sumSq / count - mean * mean);
      return {
        width: bmp.width,
        height: bmp.height,
        stdDev: Math.sqrt(variance),
        colorBuckets: buckets.size,
      };
    }, pngBase64);

    console.log(
      `P6-E01 canvas=${stats.width}x${stats.height} stdDev=${stats.stdDev.toFixed(2)} colorBuckets=${stats.colorBuckets}`,
    );

    expect(stats.width).toBeGreaterThan(100);
    expect(stats.height).toBeGreaterThan(100);
    expect(stats.stdDev).toBeGreaterThan(8);
    expect(stats.colorBuckets).toBeGreaterThan(10);
    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P6-E02 Điều hướng mọi màn hình menu bằng chuột và bàn phím: đúng tiếng Việt, cài đặt lưu bền', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');

    // 1. Menu chính -> Cài đặt (chuột), đổi cấu hình rồi Esc quay lại
    await expect(page.getByTestId('menu')).toBeVisible();
    await page.getByTestId('menu-settings').click();
    await expect(page.getByTestId('settings-screen')).toBeVisible();
    await expect(page.getByTestId('settings-screen')).toContainText('CÀI ĐẶT');

    await page.getByTestId('settings-points-21').click();
    await page.getByTestId('settings-speed-115').click();
    await page.getByTestId('settings-shadows').click();
    await expect(page.getByTestId('settings-points-21')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('settings-speed-115')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('settings-shadows')).toHaveAttribute('aria-pressed', 'false');

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-screen')).toBeHidden();
    await expect(page.getByTestId('menu')).toBeVisible();
    await expect(page.getByTestId('menu-points-21')).toHaveAttribute('aria-pressed', 'true');

    // 2. Reload trang -> mở Cài đặt bằng bàn phím (focus + Enter) -> kiểm tra localStorage bền vững
    await page.reload();
    await expect(page.getByTestId('menu')).toBeVisible();
    await page.getByTestId('menu-settings').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('settings-screen')).toBeVisible();
    await expect(page.getByTestId('settings-points-21')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('settings-speed-115')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('settings-shadows')).toHaveAttribute('aria-pressed', 'false');

    await page.getByTestId('settings-reset').click();
    await expect(page.getByTestId('settings-points-11')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('settings-back').click();
    await expect(page.getByTestId('menu')).toBeVisible();

    // 3. Menu -> Hướng dẫn -> Esc quay lại
    await page.getByTestId('menu-guide').click();
    await expect(page.getByTestId('guide-screen')).toBeVisible();
    await expect(page.getByTestId('guide-screen')).toContainText('HƯỚNG DẪN');
    await expect(page.getByTestId('guide-screen')).toContainText('Phím điều khiển');
    await expect(page.getByTestId('guide-screen')).toContainText('Đánh cao');
    await expect(page.getByTestId('guide-screen')).toContainText('Đánh sát lưới');
    await expect(page.getByTestId('guide-screen')).toContainText('Space');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('guide-screen')).toBeHidden();
    await expect(page.getByTestId('menu')).toBeVisible();

    // 4. Menu -> Chơi online -> Quay lại
    await page.getByTestId('menu-online').click();
    await expect(page.getByTestId('online-screen')).toBeVisible();
    await expect(page.getByTestId('online-screen')).toContainText('CHƠI ONLINE');
    await expect(page.getByTestId('online-create-room')).toBeDisabled();
    await expect(page.getByTestId('online-join-code')).toBeDisabled();
    await expect(page.getByTestId('online-quick-match')).toBeDisabled();
    await page.getByTestId('online-back').click();
    await expect(page.getByTestId('menu')).toBeVisible();

    // 5. Vào trận 5 điểm -> Tạm dừng (Esc) -> Tiếp tục -> Kết thúc trận -> Kết quả + Thống kê
    const seed = seedWithFirstServer(0);
    await page.evaluate((s) => window.__BADMINTON__!.setSeed(s), seed);
    await page.getByTestId('menu-points-5').click();
    await page.getByTestId('menu-local').click();
    await page.getByTestId('character-select-next').click();
    await page.getByTestId('equipment-start').click();
    await expect(page.getByTestId('hud')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await page.getByTestId('pause-resume').click();
    await expect(page.getByTestId('pause-menu')).toBeHidden();

    await page.evaluate(
      ({ toAwaitServe, windup, toMatchEnd }) => {
        const hooks = window.__BADMINTON__!;
        hooks.pause();
        for (let i = 0; i < 5; i += 1) {
          hooks.step(toAwaitServe);
          const s = hooks.getState();
          hooks.setInput(s.server, { swing: 'high' }, 1);
          hooks.step(windup + 1);
          hooks.forceLanding(3.0);
          hooks.step(1);
        }
        hooks.step(toMatchEnd);
      },
      {
        toAwaitServe: TICKS_TO_AWAIT_SERVE,
        windup: SERVE_WINDUP_TICKS,
        toMatchEnd: TICKS_TO_MATCH_END,
      },
    );

    await expect(page.getByTestId('result-screen')).toBeVisible();
    await expect(page.getByTestId('result-stats')).toBeVisible();
    await expect(page.getByTestId('result-stats')).toContainText('Thống kê trận đấu');
    await expect(page.getByTestId('result-stat-smashes')).toBeVisible();
    await expect(page.getByTestId('result-stat-fastest-smash')).toBeVisible();
    await expect(page.getByTestId('result-stat-longest-rally')).toContainText('1 cú');
    await expect(page.getByTestId('result-stat-perfect-rate')).toBeVisible();

    await page.getByTestId('result-to-menu').click();
    await expect(page.getByTestId('menu')).toBeVisible();
    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P6-E03 Bấm nút đầu tiên: AudioContext.state === running trên Chromium', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');

    const initialAudio = await page.evaluate(() => window.__BADMINTON__!.getAudioState?.());
    expect(['uninitialized', 'suspended']).toContain(initialAudio);

    await page.getByTestId('menu-guide').click();
    await expect
      .poll(async () => page.evaluate(() => window.__BADMINTON__!.getAudioState?.()), {
        timeout: 5000,
      })
      .toBe('running');

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });
});
