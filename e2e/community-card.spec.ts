import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('downloads a guest card with explicit class sharing and restores profile without sharing consent', async ({ page }, testInfo) => {
  await page.goto('/');
  const openGuest = page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ });
  await openGuest.click();
  const dialog = page.getByRole('dialog');
  const card = dialog.locator('.setup-id-card');
  const share = dialog.getByRole('checkbox', { name: 'Hiện lớp và khóa trên thẻ' });
  const exportButton = dialog.getByRole('button', { name: 'Tải thẻ PNG' });
  const name = dialog.getByLabel('Tên của bạn');
  await name.fill('fixture@example.test');
  await expect(card).toContainText('Người bạn');
  await expect(card).not.toContainText('fixture@example.test');
  await name.fill('Mây Trắng');
  await dialog.getByLabel('Lớp chuyên').selectOption('Chuyên Hóa');
  await dialog.getByLabel('Niên khóa').selectOption('K28');
  await dialog.getByLabel('Phụ kiện').selectOption('glasses');
  const id = await card.getByText(/Mã trò chơi:/).innerText();
  expect(id).toMatch(/^Mã trò chơi: CVP-[0-9A-F]{16}$/);
  await expect(card).toContainText('Không do trường cấp');
  await expect(share).not.toBeChecked();
  await expect(card).not.toContainText('Chuyên Hóa');

  // Record what actually reaches the PNG renderer, not just the DOM preview.
  await page.evaluate(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    const text: string[] = [];
    document.body.dataset.cardText = '[]';
    CanvasRenderingContext2D.prototype.fillText = function (value, x, y, maxWidth) {
      text.push(value);
      document.body.dataset.cardText = JSON.stringify(text);
      original.call(this, value, x, y, maxWidth);
    };
  });

  async function download(filename: string) {
    await exportButton.focus();
    const pending = page.waitForEvent('download');
    await exportButton.press('Enter');
    const file = await pending;
    expect(file.suggestedFilename()).toBe('the-cong-dong-cvpverse.png');
    const path = testInfo.outputPath(filename);
    await file.saveAs(path);
    const png = await readFile(path);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.readUInt32BE(16)).toBe(720);
    expect(png.readUInt32BE(20)).toBe(450);
    return png;
  }

  const privatePng = await download('private.png');
  let drawn = await page.locator('body').getAttribute('data-card-text');
  expect(JSON.parse(drawn ?? '[]')).toEqual([
    'THẺ CỘNG ĐỒNG CVPVERSE', 'Mây Trắng', id, 'Thẻ ảo do cộng đồng làm · Không do trường cấp',
  ]);
  await share.check();
  await expect(card).toContainText('K28 · Chuyên Hóa');
  const sharedPng = await download('shared.png');
  drawn = await page.locator('body').getAttribute('data-card-text');
  expect(JSON.parse(drawn ?? '[]').slice(-2)).toEqual([
    'Tự khai: K28 · Chuyên Hóa', 'Thẻ ảo do cộng đồng làm · Không do trường cấp',
  ]);
  expect(sharedPng.equals(privatePng)).toBe(false);

  await dialog.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
  await page.reload();
  await openGuest.click();
  await expect(name).toHaveValue('Mây Trắng');
  await expect(dialog.getByLabel('Phụ kiện')).toHaveValue('glasses');
  await expect(dialog.getByLabel('Lớp chuyên')).toHaveValue('Chuyên Hóa');
  await expect(dialog.getByLabel('Niên khóa')).toHaveValue('K28');
  await expect(card).toContainText(id);
  await expect(share).not.toBeChecked();
  await expect(card).not.toContainText('Chuyên Hóa');
});

test('a PNG error does not block playing with the default guest profile', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await expect(page.getByLabel('Tên của bạn')).toBeFocused();
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = callback => callback(null);
  });
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Tải thẻ PNG' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Không thể tạo PNG');
  await dialog.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(page.locator('.game-viewport canvas')).toHaveCount(1);
});
