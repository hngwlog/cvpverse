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
  await page.getByRole('button', { name: /Bắt đầu hành trình/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  for (let i = 0; i < 3; i += 1) {
    await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
    await expect(page.getByText('Đang mở thế giới thử nghiệm…')).toBeHidden();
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

test('hero stays aligned and the desktop slogan fits on two lines', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const dimensions = await page.evaluate(() => {
      const heading = document.querySelector<HTMLElement>('.hero h1');
      const artwork = document.querySelector<HTMLElement>('.hero-art');
      const section = document.querySelector<HTMLElement>('.pillars');
      if (!heading || !artwork || !section) throw new Error('Missing hero elements');
      return {
        lines: heading.getBoundingClientRect().height / parseFloat(getComputedStyle(heading).lineHeight),
        artRight: artwork.getBoundingClientRect().right,
        sectionRight: section.getBoundingClientRect().right,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(dimensions.overflow).toBe(false);
    expect(Math.abs(dimensions.artRight - dimensions.sectionRight)).toBeLessThan(1);
    if (width === 1440) expect(dimensions.lines).toBeCloseTo(2, 0);
  }
});

test('guest journey, settings and reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('status')).toContainText('Máy chủ đã kết nối');
  await page.getByRole('button', { name: /Bắt đầu hành trình/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel('Tên của bạn')).toBeFocused();
  await page.getByLabel('Tên của bạn').fill('Mây');
  await dialog.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(page.getByText('Khách: Mây')).toBeVisible();
  await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
  await expect(page.getByText('Cảnh hư cấu · Không phải khuôn viên CVP')).toBeVisible();
  await page.getByRole('navigation', { name: 'Điều khiển trò chơi' }).getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByRole('switch', { name: /Giảm chuyển động/ }).check();
  await page.reload();
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByRole('switch', { name: /Giảm chuyển động/ })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('game overlays pause input and fullscreen fallback is clear', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Bắt đầu hành trình/ }).click();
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
  await page.getByRole('button', { name: /Bắt đầu hành trình/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  const viewport = page.locator('.game-viewport');
  const canvas = viewport.locator('canvas');
  await expect(canvas).toHaveCount(1);
  await expect(page.getByText('Đang mở thế giới thử nghiệm…')).toBeHidden();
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
  for (let i = 0; i < 2; i += 1) {
    await page.getByRole('button', { name: /Về trang chủ/ }).click();
    await expect(page.locator('canvas')).toHaveCount(0);
    await page.getByRole('navigation').getByRole('button', { name: 'Khám phá' }).click();
    await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
    await expect(page.getByText('Đang mở thế giới thử nghiệm…')).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test('dialog traps focus and restores it on Escape', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: /Bắt đầu hành trình/ });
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
  await page.evaluate(() => {
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      this.setAttribute('data-scroll-behavior', typeof options === 'object' ? String(options.behavior) : 'default');
      original.call(this, options);
    };
  });
  await page.getByRole('button', { name: /Tìm hiểu thêm/ }).click();
  await expect(page.locator('#about')).toHaveAttribute('data-scroll-behavior', 'instant');
});
