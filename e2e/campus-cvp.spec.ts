import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const assetMap: { tilesets: { image: string; name: string }[] } = JSON.parse(
  readFileSync(new URL('../apps/web/src/game/maps/campus-cvp.json', import.meta.url), 'utf8'),
);

test('campus reconstruction shows its provenance and accepts gameplay input', async ({ page }, testInfo) => {
  const loaded = new Set<string>();
  const errors: string[] = [];
  page.on('response', response => {
    if (response.ok()) loaded.add(new URL(response.url()).pathname.split('/').at(-1) ?? '');
  });
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/?map=campus-cvp');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();

  const canvas = page.locator('.game-viewport canvas');
  const joystick = page.getByLabel('Cần điều khiển cảm ứng');
  await expect(canvas).toBeVisible();
  await expect(joystick).toBeAttached();
  await expect.poll(() => assetMap.tilesets.filter(tile => !loaded.has(tile.image.split('/').at(-1) ?? '')).map(tile => tile.name)).toEqual([]);
  await expect(page.getByText(/Không thể tải bản đồ thử nghiệm/)).toHaveCount(0);
  await expect(page.getByText('CVP mô phỏng · Hiện trạng chưa xác minh')).toBeVisible();
  await expect(page.getByText('Cổng chính · vị trí mô phỏng')).toBeVisible();
  const before = await canvas.screenshot();
  await page.screenshot({ path: testInfo.outputPath('campus.png') });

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
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  const help = page.getByRole('dialog', { name: 'Cùng dạo bước' });
  await expect(help.getByRole('img', { name: /Sơ đồ lối đi/ })).toBeVisible();
  await expect(help.getByRole('listitem')).toHaveCount(9);
  await expect(help.getByText('Cổng chính')).toBeVisible();
  await expect(help.getByText('Hồ tròn cách điệu')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('overview.png') });
  await help.getByRole('button', { name: 'Đóng' }).click();
  await expect(help).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('landmark, controls and provenance stay clear at responsive breakpoints', async ({ page }, testInfo) => {
  await page.goto('/?map=campus-cvp');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  const landmark = page.getByText('Cổng chính · vị trí mô phỏng');
  const hud = page.locator('.immersive-hud-row');
  const disclosure = page.locator('.game-disclosure');
  const mobile = testInfo.project.name === 'mobile';
  const sizes = mobile
    ? [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }]
    : [{ width: 801, height: 700 }, { width: 1440, height: 900 }];

  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect(landmark).toBeVisible();
    await expect.poll(async () => {
      const top = await hud.boundingBox();
      const label = await landmark.boundingBox();
      return top && label ? label.y - (top.y + top.height) : -1;
    }).toBeGreaterThanOrEqual(5);

    const other = mobile ? page.getByLabel('Cần điều khiển cảm ứng') : page.locator('.game-instructions');
    if (await other.isVisible()) {
      const left = await other.boundingBox();
      const right = await disclosure.boundingBox();
      if (!left || !right) throw new Error('Missing bounds for gameplay overlays');
      const intersects = left.x < right.x + right.width && left.x + left.width > right.x
        && left.y < right.y + right.height && left.y + left.height > right.y;
      expect(intersects, `overlays at ${size.width}×${size.height}`).toBe(false);
    }
  }
  await page.setViewportSize(sizes[1]);
  await page.screenshot({ path: testInfo.outputPath('hud.png') });
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  const help = page.getByRole('dialog', { name: 'Cùng dạo bước' });
  for (const label of ['Mặt nước', 'Bậc cảnh quan', 'Đường chạy']) {
    await expect(help.getByText(label, { exact: true })).toBeVisible();
  }
  for (const feature of ['pond-round', 'pond-terrace', 'track-oval', 'water-fill']) {
    await expect(help.locator(`svg [data-map-feature="${feature}"]`)).toBeAttached();
  }
  await page.screenshot({ path: testInfo.outputPath('overview.png') });
});
