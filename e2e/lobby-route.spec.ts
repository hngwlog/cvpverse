import { expect, test } from '@playwright/test';

test('M06 guest walks from the main gate and uses the lobby portals three times', async ({ page, context, isMobile }) => {
  test.setTimeout(45_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const touch = isMobile ? await context.newCDPSession(page) : null;

  await page.goto('/');
  const guest = page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ });
  if (isMobile) await guest.tap();
  else await guest.click();
  await expect(page.getByLabel('Tên của bạn')).toHaveValue('');
  const continueAsGuest = page.getByRole('button', { name: /Tiếp tục với tư cách khách/ });
  if (isMobile) await continueAsGuest.tap();
  else await continueAsGuest.click();

  const canvas = page.locator('.game-viewport canvas');
  const banner = page.locator('.room-banner');
  const entrance = page.getByRole('button', { name: /Vào Đại sảnh chính/ });
  const exit = page.locator('.interact-pill').filter({ hasText: 'Ra sân trường' });
  await expect(canvas).toHaveCount(1);
  const originalCanvas = await canvas.elementHandle();
  await expect(page.getByText('Cổng chính · vị trí mô phỏng')).toBeVisible();

  async function move(direction: 'up' | 'down', until: () => Promise<void>) {
    if (!touch) {
      const key = direction === 'up' ? 'w' : 's';
      await page.keyboard.down(key);
      try { await until(); }
      finally { await page.keyboard.up(key); }
      return;
    }
    const stick = page.getByLabel('Cần điều khiển cảm ứng');
    await expect(stick).toBeVisible();
    const box = await stick.boundingBox();
    if (!box) throw new Error('Missing touch joystick');
    const x = box.x + box.width / 2;
    const y = box.y + box.height * (direction === 'up' ? 0.1 : 0.9);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    try { await until(); }
    finally { await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  }

  for (let visit = 0; visit < 3; visit += 1) {
    await move('up', () => expect(entrance).toBeVisible({ timeout: 10_000 }));
    if (isMobile) await entrance.tap();
    else await page.keyboard.press('e');
    await expect(banner).toContainText('Đại sảnh chính');
    await expect(canvas).toHaveCount(1);
    await expect(exit).toBeVisible();

    await move('up', () => expect(exit).toBeHidden());
    await move('down', () => expect(exit).toBeVisible());
    if (isMobile) await exit.tap();
    else await page.keyboard.press('e');
    await expect(banner).toHaveCount(0);
    await expect(canvas).toHaveCount(1);
    expect(await canvas.evaluate((node, original) => node === original, originalCanvas)).toBe(true);
    await expect(entrance).toBeHidden();
  }

  expect(errors).toEqual([]);
});
