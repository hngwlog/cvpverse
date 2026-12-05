import { expect, test } from '@playwright/test';

test('game releases document visibility listeners on repeated exits', async ({ page }) => {
  await page.addInitScript(() => {
    const listeners = new Set<EventListenerOrEventListenerObject>();
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    document.addEventListener = function (type, listener, options) {
      if (type === 'visibilitychange' && listener) listeners.add(listener);
      add(type, listener, options);
    };
    document.removeEventListener = function (type, listener, options) {
      if (type === 'visibilitychange' && listener) listeners.delete(listener);
      remove(type, listener, options);
    };
    window.addEventListener('cvp-test-count', () => {
      document.documentElement.dataset.visibilityListeners = String(listeners.size);
    });
  });
  await page.goto('/');
  const count = async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('cvp-test-count')));
    return Number(await page.locator('html').getAttribute('data-visibility-listeners'));
  };
  const baseline = await count();
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  for (let i = 0; i < 3; i += 1) {
    await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
    await expect(page.getByText('Đang tải bản đồ thử nghiệm…')).toBeHidden();
    await page.getByRole('button', { name: /Về trang chủ/ }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect.poll(count).toBe(baseline);
    if (i < 2) await page.getByRole('navigation').getByRole('button', { name: 'Khám phá' }).click();
  }
  await page.getByRole('navigation').getByRole('button', { name: 'Khám phá' }).click();
  await page.getByRole('button', { name: /Về trang chủ/ }).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect.poll(count).toBe(baseline);
});

test('simple split landing sheet fits in a single screen on desktop and mobile', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const layout = await page.evaluate(() => {
      const sheet = document.querySelector<HTMLElement>('.landing-sheet');
      const brand = document.querySelector<HTMLElement>('.landing-sheet-brand');
      const entry = document.querySelector<HTMLElement>('.landing-sheet-entry');
      const emblem = document.querySelector<HTMLElement>('.landing-emblem');
      if (!sheet || !brand || !entry || !emblem) throw new Error('Missing landing elements');
      const sheetRect = sheet.getBoundingClientRect();
      const brandRect = brand.getBoundingClientRect();
      const entryRect = entry.getBoundingClientRect();
      return {
        centerDelta: Math.abs((sheetRect.left + sheetRect.right) / 2 - innerWidth / 2),
        overflowX: document.documentElement.scrollWidth > innerWidth,
        fitsHeight: document.documentElement.scrollHeight <= innerHeight,
        sideBySide: entryRect.left >= brandRect.right - 2,
        stacked: entryRect.top >= brandRect.bottom - 2,
      };
    });
    expect(layout.overflowX).toBe(false);
    expect(layout.fitsHeight).toBe(true);
    expect(layout.centerDelta).toBeLessThan(2);
    if (width >= 740) expect(layout.sideBySide).toBe(true);
    else expect(layout.stacked).toBe(true);
  }
});

test('guest journey, settings and reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('Máy chủ đã kết nối');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel('Tên của bạn')).toBeFocused();
  await page.getByLabel('Tên của bạn').fill('Mây');
  await page.getByLabel('Niên khóa').selectOption('K28');
  await page.getByLabel('Lớp chuyên').selectOption('Chuyên Tin');
  await dialog.getByLabel('Kiểu tóc').selectOption('long');
  await dialog.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(page.getByText('Khách: Mây')).toBeVisible();
  await expect(page.locator('.immersive-identity')).toContainText('K28 · Tin');
  await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
  await expect(page.getByText('CVP mô phỏng · Hiện trạng chưa xác minh')).toBeVisible();
  await expect(page.getByText('Cổng chính · vị trí mô phỏng')).toBeVisible();
  await page.getByRole('navigation', { name: 'Điều khiển trò chơi' }).getByRole('button', { name: 'Cài đặt' }).click();
  const music = page.getByRole('switch', { name: 'Nhạc nền' });
  const audio = page.locator('audio');
  await expect(music).not.toBeChecked();
  await expect(audio).toHaveCount(0);
  await music.check();
  await expect.poll(() => audio.evaluate(element => element.currentTime)).toBeGreaterThan(0);
  await page.getByRole('switch', { name: /Giảm chuyển động/ }).check();
  await page.reload();
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(music).toBeChecked();
  await expect(audio).toHaveCount(0);
  await music.uncheck();
  await expect(page.getByRole('switch', { name: /Giảm chuyển động/ })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('game overlays pause input and fullscreen fallback is clear', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
  const help = page.getByRole('button', { name: 'Hướng dẫn' });
  await help.click();
  await expect(page.getByRole('dialog', { name: 'Cùng dạo bước' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  await page.locator('.immersive-game').evaluate(element => {
    Object.defineProperty(element, 'requestFullscreen', { value: undefined, configurable: true });
  });
  await page.getByRole('button', { name: 'Toàn màn hình' }).click();
  await expect(page.getByText(/không hỗ trợ toàn màn hình/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
});

test('game moves and remounts without duplicate canvases', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  const viewport = page.locator('.game-viewport');
  const canvas = viewport.locator('canvas');
  await expect(canvas).toHaveCount(1);
  await expect(page.getByText('Đang tải bản đồ thử nghiệm…')).toBeHidden();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.width).toBeGreaterThan(300);
  expect(box?.height).toBeGreaterThan(250);
  await viewport.click();
  const before = await canvas.screenshot();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(500);
  await page.keyboard.up('ArrowRight');
  const after = await canvas.screenshot();
  expect(before.equals(after)).toBe(false);
  // Click-to-move: click directly on the canvas to walk without holding keyboard keys
  const beforeClick = await canvas.screenshot();
  if (box) {
    await page.mouse.click(box.x + box.width * 0.34, box.y + box.height * 0.42);
  }
  await page.waitForTimeout(450);
  const afterClick = await canvas.screenshot();
  expect(beforeClick.equals(afterClick)).toBe(false);
  for (let i = 0; i < 2; i += 1) {
    await page.getByRole('button', { name: /Về trang chủ/ }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await page.getByRole('navigation').getByRole('button', { name: 'Khám phá' }).click();
    await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
    await expect(page.getByText('Đang tải bản đồ thử nghiệm…')).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test('dialog traps focus and restores it on Escape', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Đóng' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: /Tiếp tục/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('reports an unavailable backend', async ({ page }) => {
  await page.route('**/health', route => route.abort());
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('Chưa kết nối được máy chủ');
});

test('respects the system reduced motion preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Năm mới / Tết' }).click();
  await expect(page.locator('.landing-fx-layer')).toBeHidden();
  const transitionDuration = await page.locator('.landing-option-primary').evaluate(
    el => getComputedStyle(el).transitionDuration,
  );
  expect(parseFloat(transitionDuration)).toBeLessThanOrEqual(0.001);
});

test('switches seasonal themes in game without remounting and remembers the choice', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Giáng sinh' }).click();
  await expect(page.locator('.landing-simple')).toHaveAttribute('data-season', 'christmas');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  const canvas = page.locator('.game-viewport canvas');
  await expect(canvas).toHaveCount(1);
  await expect(page.getByText('Đang tải bản đồ thử nghiệm…')).toBeHidden();
  await canvas.evaluate(element => { element.dataset.seasonTest = 'original'; });
  await page.getByRole('navigation', { name: 'Điều khiển trò chơi' }).getByRole('button', { name: 'Cài đặt' }).click();
  const themes = page.getByRole('group', { name: 'Hiệu ứng mùa và lễ hội' });
  await expect(themes.getByRole('button', { name: 'Giáng sinh' })).toHaveAttribute('aria-pressed', 'true');
  for (const name of ['Mặc định', 'Giáng sinh', 'Năm mới / Tết']) {
    const button = themes.getByRole('button', { name });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas).toHaveCount(1);
    await expect(canvas).toHaveAttribute('data-season-test', 'original');
  }
  await page.getByRole('dialog', { name: 'Cài đặt' }).getByRole('button', { name: 'Đóng' }).click();
  await page.getByRole('button', { name: 'Hướng dẫn', exact: true }).click();
  await page.getByRole('button', { name: 'Đại sảnh chính', exact: true }).click();
  await expect(page.locator('.room-banner')).toContainText('Đại sảnh chính');
  await page.getByRole('navigation', { name: 'Điều khiển trò chơi' }).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(themes.getByRole('button', { name: 'Năm mới / Tết' })).toHaveAttribute('aria-pressed', 'true');
  await themes.getByRole('button', { name: 'Giáng sinh' }).click();
  await expect(canvas).toHaveAttribute('data-season-test', 'original');
  await themes.getByRole('button', { name: 'Năm mới / Tết' }).click();
  await page.getByRole('switch', { name: /Giảm chuyển động/ }).check();
  await page.reload();
  await expect(page.locator('.landing-simple')).toHaveAttribute('data-season', 'new-year');
  await expect(page.locator('.landing-fx-layer')).toBeHidden();
  expect(errors).toEqual([]);
});
