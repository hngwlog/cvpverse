import { expect, test } from '@playwright/test';

test('clean landing page supports Gmail login and Messenger verification flow without exposing email', async ({ page }, testInfo) => {
  const errors: string[] = [];
  const email = `e2e.${testInfo.project.name}.${Date.now()}@gmail.com`;
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Biểu trưng cộng đồng CVPverse' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Đăng nhập bằng Gmail/ })).toBeVisible();
  await expect(page.getByText(/Không cần tài khoản/)).toBeVisible();
  await expect(page.getByText(/xác thực huy hiệu CVP qua Messenger/)).toBeVisible();

  await page.getByRole('button', { name: /Đăng nhập bằng Gmail/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Địa chỉ Gmail').fill(email);
  await dialog.getByLabel('Biệt danh hiển thị').fill('Linh Chi');
  await dialog.getByLabel('Niên khóa').selectOption('K28');
  await dialog.getByLabel('Lớp chuyên').selectOption('Chuyên Văn');
  await dialog.getByRole('button', { name: /Đăng nhập bằng Gmail/ }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Linh Chi' })).toBeVisible();
  await expect(page.locator('.verify-code')).toHaveText(/^CVP-[A-Z0-9]{6}$/);
  await expect(page.getByText(email)).toHaveCount(0);

  await page.getByLabel('Tên hoặc liên kết Messenger của bạn').fill('fb.com/linhchi.cvp');
  await page.getByRole('button', { name: /Gửi yêu cầu xác thực/ }).click();
  await expect(page.getByText('Đang chờ admin duyệt')).toBeVisible();

  await page.getByRole('button', { name: /Vào khuôn viên/ }).click();
  await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
  await expect(page.locator('.immersive-identity')).toContainText('Linh Chi');

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
