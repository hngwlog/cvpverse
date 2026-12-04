import { expect, test } from '@playwright/test';

test('customizes and restores a guest avatar without class or cohort', async ({ page }) => {
  await page.goto('/');
  const guest = page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ });
  await guest.click();
  const dialog = page.getByRole('dialog');
  const outfit = dialog.getByLabel('Trang phục');
  const hair = dialog.getByLabel('Kiểu tóc');
  const pants = dialog.getByLabel('Quần hoặc váy');
  const accessory = dialog.getByLabel('Phụ kiện');
  const preview = dialog.locator('.setup-avatar-stage svg');

  await expect(outfit).toHaveValue('uniform');
  await expect(outfit.locator('option:checked')).toHaveText(/không chính thức/);
  await expect(hair).toHaveValue('short');
  await expect(dialog.getByLabel('Niên khóa')).toHaveValue('');
  await expect(dialog.getByLabel('Lớp chuyên')).toHaveValue('');
  const initialPreview = await preview.innerHTML();

  await hair.selectOption('long');
  await outfit.selectOption('casual');
  await pants.selectOption('charcoal');
  await accessory.selectOption('glasses');
  await dialog.getByRole('button', { name: 'Da ngăm' }).click();
  const customizedPreview = await preview.innerHTML();
  expect(customizedPreview).not.toBe(initialPreview);
  await dialog.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
  await expect(page.getByText('Đang tải bản đồ thử nghiệm…')).toBeHidden();

  await page.reload();
  await guest.click();
  await expect(hair).toHaveValue('long');
  await expect(outfit).toHaveValue('casual');
  await expect(pants).toHaveValue('charcoal');
  await expect(accessory).toHaveValue('glasses');
  await expect(dialog.getByRole('button', { name: 'Da ngăm' })).toHaveAttribute('aria-pressed', 'true');
  expect(await preview.innerHTML()).toBe(customizedPreview);
});
