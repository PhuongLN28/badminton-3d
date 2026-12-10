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

async function measureCanvasDiversity(page: Page): Promise<{
  width: number;
  height: number;
  stdDev: number;
  colorBuckets: number;
}> {
  const pngBase64 = (await page.locator('canvas').screenshot()).toString('base64');
  return page.evaluate(async (b64: string) => {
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
}

test.describe('Phase 9 — Nhân vật thú bông Minh & Lan (e2e)', () => {
  test('P9-E01 Chọn nhân vật vào trận: chọn Lan vào PvE, bot Minh, canvas không trống, 0 console.error', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');

    await page.getByTestId('menu-pve').click();
    await expect(page.getByTestId('character-select-screen')).toBeVisible();

    await page.getByTestId('char-pick-lan').click();
    await expect(page.getByTestId('char-pick-lan')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('character-select-next').click();
    await expect(page.getByTestId('equipment-screen')).toBeVisible();
    await page.getByTestId('equipment-start').click();

    await page.evaluate((n) => window.__BADMINTON__!.step(n), TICKS_TO_AWAIT_SERVE);
    const state = await getState(page);
    expect(state.mode).toBe('pve');
    expect(state.players[0].character).toBe('lan');
    expect(state.players[1].character).toBe('minh');

    const stats = await measureCanvasDiversity(page);
    expect(stats.width).toBeGreaterThan(200);
    expect(stats.height).toBeGreaterThan(200);
    expect(stats.stdDev).toBeGreaterThan(8);
    expect(stats.colorBuckets).toBeGreaterThan(10);

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });

  test('P9-E02 Màu áo bền: đổi màu áo Minh sang màu thứ 3, tải lại trang vẫn giữ', async ({
    page,
  }) => {
    const watch = watchConsole(page);
    await page.goto('/?test=1');

    await page.getByTestId('menu-pve').click();
    await expect(page.getByTestId('character-select-screen')).toBeVisible();

    await page.getByTestId('char-pick-minh').click();
    await expect(page.getByTestId('char-pick-minh')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('jersey-swatch-2').click();
    await expect(page.getByTestId('jersey-swatch-2')).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await page.getByTestId('menu-pve').click();
    await expect(page.getByTestId('character-select-screen')).toBeVisible();
    await expect(page.getByTestId('char-pick-minh')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('jersey-swatch-2')).toHaveAttribute('aria-pressed', 'true');

    expect(watch.consoleErrors).toEqual([]);
    expect(watch.pageErrors).toEqual([]);
  });
});
