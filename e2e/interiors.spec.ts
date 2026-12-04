import { expect, test } from '@playwright/test';

test('M06 rooms and transitions: stairs-only lobby, West labs, 4 East wings (A1-A15 + IT bridge), classroom, library, and dining hall', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByLabel('Tên của bạn').fill('Minh');
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();

  const canvas = page.locator('.game-viewport canvas');
  await expect(canvas).toHaveCount(1);
  await expect(page.getByText('Cổng chính · vị trí mô phỏng')).toBeVisible();

  // 1. Enter Main Lobby (verify stairs-only disclosure, no elevator) and exit via interact pill
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  await page.getByRole('button', { name: 'Đại sảnh chính' }).click();
  await expect(page.locator('.room-banner')).toContainText('Đại sảnh chính');
  await expect(page.getByText(/Không có thang máy/)).toBeVisible();
  await expect(page.locator('.interact-pill')).toContainText('Ra sân trường');
  await page.locator('.interact-pill').click();
  await expect(page.locator('.room-banner')).toHaveCount(0);
  await expect(canvas).toHaveCount(1);

  // 2. Enter unified 6-wing corridor (West Labs + 4 East wings), test floors T1->T2->T3 & zone jumps
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  await page.getByRole('button', { name: '4 Dãy Phòng học (A1–A15)' }).click();
  await expect(page.locator('.room-banner')).toContainText('Tầng 1 · Khối 12 (12A1–12A15)');
  await page.getByRole('button', { name: 'T2 · K11', exact: true }).click();
  await expect(page.locator('.room-banner')).toContainText('Tầng 2 · Khối 11 (11A1–11A15)');
  await page.getByRole('button', { name: 'T3 · K10', exact: true }).click();
  await expect(page.locator('.room-banner')).toContainText('Tầng 3 · Khối 10 (10A1–10A15)');
  await page.getByRole('button', { name: 'Khu Lab', exact: true }).click();
  await expect(canvas).toHaveCount(1);

  // 3. Enter Bridge IT Lab (connecting Dãy 3 & Dãy 4) & return to Corridor via E
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  await page.getByRole('button', { name: 'Phòng Tin học (Nối 3–4)' }).click();
  await expect(page.locator('.room-banner')).toContainText('Phòng Tin học · Nối Dãy 3–4 (Tầng 2)');
  await expect(page.locator('.interact-pill')).toContainText('Ra Hành lang');
  await page.keyboard.press('e');
  await expect(page.locator('.room-banner')).toContainText('Tầng 2 · Khối 11 (11A1–11A15)');

  // 4. Enter Bridge-Library directly from Corridor switcher
  await page.getByRole('button', { name: 'Thư viện', exact: true }).click();
  await expect(page.locator('.room-banner')).toContainText('Thư viện Cầu nối · Tầng 2');
  await expect(page.locator('.interact-pill')).toContainText('Sang Hành lang Tầng 2');

  // 5. Enter Classroom 12A1, switch to 10A15 (Chuyên Nhật), exit to Corridor via E
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  await page.getByRole('button', { name: 'Phòng học 12A1' }).click();
  await expect(page.locator('.room-banner')).toContainText('12A1 · Chuyên Toán 1');

  await page.getByRole('button', { name: 'Khối 10', exact: true }).click();
  await page.getByLabel('Chọn lớp từ A1 đến A15').selectOption('15');
  await expect(page.locator('.room-banner')).toContainText('10A15 · Chuyên Nhật');

  await expect(page.locator('.interact-pill')).toContainText('Ra Hành lang (Tầng 3 · Khối 10)');
  await page.keyboard.press('e');
  await expect(page.locator('.room-banner')).toContainText('Tầng 3 · Khối 10 (10A1–10A15)');

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('M06 dorms C1-C4, dining hall, sports hall, pool, garage vehicles, dock, and fullscreen sports', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByLabel('Tên của bạn').fill('Minh');
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();

  const canvas = page.locator('.game-viewport canvas');
  await expect(canvas).toHaveCount(1);
  await expect(page.getByText('Cổng chính · vị trí mô phỏng')).toBeVisible();

  // 1. Cross between C3 and C4 on floor 2, then visit the dining hall on floor 1.
  const banner = page.locator('.room-banner');
  const floor = (number: number) => page.getByRole('button', { name: `Tầng ${number}`, exact: true });
  const tower = (number: number) => page.getByRole('button', { name: `Toà C${number}`, exact: true });
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  await page.getByRole('button', { name: 'Ký túc xá C1–C4' }).click();
  await expect(banner).toContainText('Tầng 1 · KTX nữ C1–C2');
  await expect(tower(3)).toHaveCount(0);
  await floor(2).click();
  await expect(banner).toContainText('Tầng 2 · Sân chung C3–C4 và cầu nối nam–nữ');
  await tower(3).click();
  await floor(3).click();
  await expect(banner).toContainText('Tầng 3 · Hành lang riêng C3 và C4');
  await expect(tower(4)).toHaveCount(0);
  await floor(2).click();
  await tower(4).click();
  await floor(4).click();
  await expect(banner).toContainText('Tầng 4 · Hành lang riêng C3 và C4');
  await expect(tower(3)).toHaveCount(0);
  await floor(2).click();
  await floor(1).click();
  await expect(banner).toContainText('Nhà ăn mặt kính');
  await page.getByRole('button', { name: 'Lên sân chung · Tầng 2' }).click();
  await expect(banner).toContainText('Tầng 2 · Sân chung C3–C4');

  // 2. Enter Sports Hall -> launch Fullscreen Basketball -> descend to Indoor Pool -> return to campus
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  await page.getByRole('button', { name: 'Nhà đa năng' }).click();
  await expect(page.locator('.room-banner')).toContainText('Nhà thể thao đa năng CVP');
  await page.getByRole('button', { name: /Ném rổ/ }).click();
  const fsSport = page.getByRole('dialog', { name: /Ném rổ 3 điểm/ });
  await expect(fsSport).toBeVisible();
  await page.getByRole('button', { name: /Ném rổ \(Space\)/ }).click();
  await page.keyboard.press('Escape');
  await expect(fsSport).toHaveCount(0);

  await page.getByRole('button', { name: 'Xuống Bể bơi', exact: true }).click();
  await expect(page.locator('.room-banner')).toContainText('Bể bơi trong nhà · 5 làn tiêu chuẩn');
  await page.locator('.room-exit-btn').click();
  await expect(page.locator('.room-banner')).toHaveCount(0);
  await expect(canvas).toHaveCount(1);

  // 3. Enter Underground Garage B1 -> mount Teacher Car -> drive onto campus -> dismount via Đỗ xe (F)
  await page.getByRole('button', { name: 'Hướng dẫn' }).click();
  await page.getByRole('button', { name: 'Hầm để xe B1 (Lái xe)' }).click();
  await expect(page.locator('.room-banner')).toContainText('Hầm để xe CVP · Tầng hầm B1');
  await page.getByRole('button', { name: 'Lái Ô tô', exact: true }).click();
  await expect(page.locator('.vehicle-pill')).toContainText('Ô tô giáo viên');
  await page.locator('.room-exit-btn').click();
  await expect(page.locator('.room-banner')).toHaveCount(0);
  await expect(page.locator('.vehicle-pill')).toContainText('Ô tô giáo viên');
  await page.getByRole('button', { name: 'Đỗ xe (F)' }).click();
  await expect(page.locator('.vehicle-pill')).toHaveCount(0);

  // 4. Verify playable Game Dock (Túi đồ, Thông tin, Bạn bè, Chat read-only for guest)
  await page.getByRole('button', { name: /Túi đồ/ }).click();
  await expect(page.locator('.inv-detail')).toContainText('Thẻ CVPverse (Mô phỏng)');
  await page.getByRole('button', { name: /Thông tin/ }).click();
  await expect(page.getByText('Kỷ lục thể thao CVP')).toBeVisible();
  await page.getByRole('button', { name: /Bạn bè/ }).click();
  await expect(page.getByText('Minh Khôi')).toBeVisible();
  await page.getByRole('button', { name: /Chat/ }).click();
  await expect(page.getByText(/Chế độ Khách chỉ xem/)).toBeVisible();
  await page.getByRole('button', { name: 'Đóng bảng' }).click();

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
