import { expect, test, type Page } from '@playwright/test';

const status = (page: Page) => page.getByRole('status', { name: 'Trạng thái chơi cùng' });
const entrance = (page: Page) => page.getByRole('button', { name: /Vào Đại sảnh chính/ });
const exit = (page: Page) => page.getByRole('button', { name: /Ra sân trường/ });
const canvas = (page: Page) => page.locator('.game-viewport canvas');

async function openGuest(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(canvas(page)).toBeVisible();
}

async function playTogether(page: Page) {
  await page.getByRole('button', { name: 'Chơi cùng (thử nghiệm)' }).click();
}

async function walkToLobby(page: Page, isMobile: boolean) {
  const door = entrance(page);
  await page.bringToFront();
  if (isMobile) {
    const stick = page.getByLabel('Cần điều khiển cảm ứng');
    const box = await stick.boundingBox();
    if (!box) throw new Error('Không thấy cần điều khiển');
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height * 0.1 }],
    });
    try {
      await expect(door).toBeVisible({ timeout: 12_000 });
    } finally {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
    }
  } else {
    await page.locator('.game-viewport').focus();
    await page.keyboard.down('w');
    try {
      await expect(door).toBeVisible({ timeout: 12_000 });
    } finally {
      await page.keyboard.up('w');
    }
  }
  await door.click();
  await expect(page.locator('.room-banner')).toContainText('Đại sảnh chính');
}

test('M10 independent guests share only the current map and return from the lobby', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'The live test owns the shared M10 rooms and already includes a separate touch client.');
  test.setTimeout(65_000);
  const secondContext = await browser.newContext({ baseURL, isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  try {
    // Keep native WebSocket framing and close the real connection when taking
    // the emulated device offline (setOffline alone may leave existing sockets).
    await secondContext.addInitScript(() => {
      const NativeWebSocket = window.WebSocket;
      window.WebSocket = class extends NativeWebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          super(url, protocols);
          if (!new URL(url).pathname.startsWith('/multiplayer/')) return;
          const disconnect = () => this.close(4000);
          window.addEventListener('m10-test-disconnect', disconnect, { once: true });
          this.addEventListener('close', () => window.removeEventListener('m10-test-disconnect', disconnect), { once: true });
        }
      };
    });
    const second = await secondContext.newPage();
    const errors: string[] = [];
    for (const guest of [page, second]) {
      guest.on('pageerror', error => errors.push(error.message));
      await openGuest(guest);
      await playTogether(guest);
    }
    await expect(status(page)).toContainText('1 khách khác');
    await expect(status(second)).toContainText('1 khách khác');
    const original = await canvas(page).elementHandle();
    const originalSecond = await canvas(second).elementHandle();

    await walkToLobby(page, isMobile);
    await expect(status(page)).toContainText('0 khách khác');
    await expect(status(second)).toContainText('0 khách khác');
    await walkToLobby(second, true);
    await expect(status(page)).toContainText('1 khách khác');
    await expect(status(second)).toContainText('1 khách khác');

    for (const guest of [page, second]) {
      await guest.bringToFront();
      await exit(guest).click();
      await expect(guest.locator('.room-banner')).toHaveCount(0);
    }
    await expect(status(page)).toContainText('1 khách khác');
    expect(await canvas(page).evaluate((node, first) => node === first, original)).toBe(true);

    await secondContext.setOffline(true);
    await second.evaluate(() => window.dispatchEvent(new Event('m10-test-disconnect')));
    await expect(status(page)).toContainText('0 khách khác', { timeout: 15_000 });
    await secondContext.setOffline(false);
    await expect(status(page)).toContainText('1 khách khác', { timeout: 15_000 });
    await expect(status(second)).toContainText('1 khách khác');
    expect(await canvas(second).evaluate((node, first) => node === first, originalSecond)).toBe(true);
    await second.close();
    await expect(status(page)).toContainText('0 khách khác', { timeout: 15_000 });
    expect(errors).toEqual([]);
  } finally {
    await secondContext.close();
  }
});

test('M10 a full-room response leaves single-player available', async ({ page }) => {
  await openGuest(page);
  await page.route('**/api/multiplayer/session', route => route.fulfill({ status: 409, json: { code: 'full' } }));
  await playTogether(page);
  await expect(status(page)).toContainText(/phòng.*đầy/i);
  await page.getByRole('button', { name: 'Về chơi đơn' }).click();
  await expect(status(page)).toHaveCount(0);
  await expect(canvas(page)).toHaveCount(1);
  await expect(page.getByText('Cổng chính · vị trí mô phỏng')).toBeVisible();
});
