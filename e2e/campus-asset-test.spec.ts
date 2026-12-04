import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const assetMap: { tilesets: { image: string; name: string }[] } = JSON.parse(
  readFileSync(new URL('../apps/web/src/game/maps/campus-asset-test.json', import.meta.url), 'utf8'),
);

test('approved campus preview loads all sheets and accepts gameplay input', async ({ page }, testInfo) => {
  const loaded = new Set<string>();
  const errors: string[] = [];
  page.on('response', response => {
    if (response.ok()) loaded.add(new URL(response.url()).pathname.split('/').at(-1) ?? '');
  });
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/?map=campus-asset-test');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();

  const canvas = page.locator('.game-viewport canvas');
  const joystick = page.getByLabel('Cần điều khiển cảm ứng');
  await expect(canvas).toBeVisible();
  await expect(joystick).toBeAttached();
  await expect.poll(() => assetMap.tilesets.filter(tile => !loaded.has(tile.image.split('/').at(-1) ?? '')).map(tile => tile.name)).toEqual([]);
  await expect(page.getByText(/Không thể tải bản đồ thử nghiệm/)).toHaveCount(0);
  const before = await canvas.screenshot({ path: testInfo.outputPath('campus.png') });

  if (testInfo.project.name === 'mobile') {
    await expect(joystick).toBeVisible();
    const box = await joystick.boundingBox();
    if (!box) throw new Error('Missing touch joystick bounds');
    const session = await page.context().newCDPSession(page);
    const touch = { x: Math.round(box.x + box.width * 0.82), y: Math.round(box.y + box.height / 2) };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] });
    try {
      await expect(joystick.locator('.joystick-knob')).not.toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
      await expect.poll(async () => before.equals(await canvas.screenshot())).toBe(false);
    } finally {
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await session.detach();
    }
    await expect(joystick.locator('.joystick-knob')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  } else {
    await page.keyboard.down('ArrowRight');
    try {
      await expect.poll(async () => before.equals(await canvas.screenshot())).toBe(false);
    } finally {
      await page.keyboard.up('ArrowRight');
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
