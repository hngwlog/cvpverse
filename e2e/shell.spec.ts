import { expect, test } from '@playwright/test';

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
  await expect(page.getByRole('heading', { name: /Chào bạn, Mây/ })).toBeVisible();
  await expect(page.getByText('SẮP RA MẮT', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByRole('switch', { name: /Giảm chuyển động/ }).check();
  await page.reload();
  await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('button', { name: 'Cài đặt' }).click();
  await expect(page.getByRole('switch', { name: /Giảm chuyển động/ })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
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
