import { expect, test, type Page, type WebSocket } from '@playwright/test';

const status = (page: Page) => page.getByRole('status', { name: 'Trạng thái chơi cùng' });
const entrance = (page: Page) => page.getByRole('button', { name: /Vào Đại sảnh chính/ });
const exit = (page: Page) => page.getByRole('button', { name: /Ra sân trường/ });
const canvas = (page: Page) => page.locator('.game-viewport canvas');

function observeRoomSockets(page: Page) {
  const sockets = new Set<WebSocket>();
  page.on('websocket', socket => {
    if (!new URL(socket.url()).pathname.startsWith('/multiplayer/')) return;
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  return sockets;
}

async function openGuest(page: Page, withProfile = false) {
  await page.goto('/');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  if (withProfile) {
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/Tên của bạn/).fill('M10 QA Fixture');
    await dialog.getByLabel('Niên khóa').selectOption('K30');
    await dialog.getByLabel('Lớp chuyên').selectOption('Chuyên Tin');
  }
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(canvas(page)).toBeVisible();
}

async function playTogether(page: Page) {
  await page.getByRole('button', { name: 'Chơi cùng (thử nghiệm)' }).click();
}

async function walkToLobby(page: Page, isMobile: boolean) {
  const door = entrance(page);
  await page.bringToFront();
  const nearDoor = await door.isVisible();
  if (!nearDoor && isMobile) {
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
  } else if (!nearDoor) {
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
  test.setTimeout(100_000);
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
    const sockets = [observeRoomSockets(page), observeRoomSockets(second)];
    const roomPaths = () => sockets.map(set => [...set].map(socket => new URL(socket.url()).pathname));
    const errors: string[] = [];
    for (const guest of [page, second]) {
      guest.on('pageerror', error => errors.push(error.message));
      await openGuest(guest, guest === page);
      const admission = guest.waitForRequest(request => new URL(request.url()).pathname === '/api/multiplayer/session');
      await playTogether(guest);
      const body: unknown = (await admission).postDataJSON();
      expect(body).toEqual({ version: 1, appearance: expect.any(Object) });
      expect(JSON.stringify(body)).not.toMatch(/M10 QA Fixture|K30|Chuyên Tin/);
    }
    await expect(status(page)).toContainText('1 khách khác');
    await expect(status(second)).toContainText('1 khách khác');
    const original = await canvas(page).elementHandle();
    const originalSecond = await canvas(second).elementHandle();
    await expect.poll(() => sockets.map(set => set.size)).toEqual([1, 1]);
    const campusPaths = roomPaths();

    async function reconnectSecond() {
      await secondContext.setOffline(true);
      await second.evaluate(() => window.dispatchEvent(new Event('m10-test-disconnect')));
      await expect(status(page)).toContainText('0 khách khác', { timeout: 15_000 });
      await secondContext.setOffline(false);
      await expect(status(page)).toContainText('1 khách khác', { timeout: 15_000 });
      await expect(status(second)).toContainText('1 khách khác');
    }

    await reconnectSecond();
    await expect.poll(roomPaths).toEqual(campusPaths);

    await walkToLobby(page, isMobile);
    await expect(status(page)).toContainText('0 khách khác');
    await expect(status(second)).toContainText('0 khách khác');
    await walkToLobby(second, true);
    await expect(status(page)).toContainText('1 khách khác');
    await expect(status(second)).toContainText('1 khách khác');
    await expect.poll(() => sockets.map(set => set.size)).toEqual([1, 1]);
    const lobbyPaths = roomPaths();
    expect(lobbyPaths).not.toEqual(campusPaths);
    expect(lobbyPaths[0]).toEqual(lobbyPaths[1]);
    expect(campusPaths[0]).toEqual(campusPaths[1]);

    await reconnectSecond();

    async function returnToCampus() {
      for (const guest of [page, second]) {
        await guest.bringToFront();
        await exit(guest).click();
        await expect(guest.locator('.room-banner')).toHaveCount(0);
        const peers = guest === page ? '0 khách khác' : '1 khách khác';
        await expect(status(page)).toContainText(peers);
        await expect(status(second)).toContainText(peers);
      }
    }

    for (let round = 1; round <= 10; round += 1) {
      await test.step(`Round ${round}: one canvas and one live game socket per guest`, async () => {
        if (round > 1) {
          await walkToLobby(page, false);
          await expect(status(page)).toContainText('0 khách khác');
          await expect(status(second)).toContainText('0 khách khác');
          await walkToLobby(second, true);
          await expect(status(page)).toContainText('1 khách khác');
          await expect(status(second)).toContainText('1 khách khác');
        }
        await expect.poll(roomPaths).toEqual(lobbyPaths);
        await returnToCampus();
        await expect.poll(roomPaths).toEqual(campusPaths);
        await expect(canvas(page)).toHaveCount(1);
        await expect(canvas(second)).toHaveCount(1);
      });
    }
    expect(await canvas(page).evaluate((node, first) => node === first, original)).toBe(true);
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
