import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_APPEARANCE } from '../apps/web/src/playerProfile';

const ACCOUNT_A = '00000000-0000-4000-8000-000000000011';
const ACCOUNT_B = '00000000-0000-4000-8000-000000000012';
const ALIAS_A = 'Người chơi AABBCC11';
const ALIAS_B = 'Người chơi AABBCC22';
const MESSAGE_A = 'Chào từ sân! <img src=x onerror=alert(1)>';

const panel = (page: Page) => page.getByRole('region', { name: 'Sân trường CVP' });
const composer = (page: Page) => panel(page).getByLabel('Soạn tin nhắn');
const opener = (page: Page) => page.getByRole('button', { name: 'Chat cộng đồng' });

async function mockAccount(page: Page, accountId?: string) {
  await page.route('**/api/safety/features', route => route.fulfill({ json: { available: true, chat: true } }));
  await page.route('**/api/auth/config', route => route.fulfill({ json: {
    googleOAuthEnabled: true, googleClientId: null, devGmailLoginEnabled: false,
    messengerAdminUrl: null, messengerConfigured: false,
  } }));
  await page.route('**/api/auth/session', route => route.fulfill({ json: {
    user: null,
    ...(accountId && { account: { id: accountId, membership: 'verified', ageEligibility: 'adult' } }),
  } }));
  if (accountId) {
    await page.route('**/api/profile', route => route.fulfill({ json: { profile: {
      displayName: 'Tên riêng QA', className: 'Chuyên Tin', cohort: 'K30', appearance: DEFAULT_APPEARANCE,
    } } }));
  }
}

async function travel(page: Page, destination: string) {
  await page.getByRole('button', { name: 'Hướng dẫn', exact: true }).click();
  await page.getByRole('button', { name: destination, exact: true }).click();
}

test('M12 HUD keeps one channel and draft across areas and floors, without moving when typing', async ({
  page: a, browser, baseURL, viewport, isMobile,
}) => {
  test.setTimeout(65_000);
  const secondContext = await browser.newContext({ baseURL, viewport, isMobile, hasTouch: isMobile });
  try {
    const b = await secondContext.newPage();
    const messages: Array<{ id: string; alias: string; text: string; createdAt: string; sender: string }> = [];
    const seenNonces = new Set<string>();
    let bBlocksA = false;
    let loseNextResponse = false;
    let bAllowed = true;
    const attempts: string[] = [];

    for (const [page, accountId] of [[a, ACCOUNT_A], [b, ACCOUNT_B]] as const) {
      await mockAccount(page, accountId);
      // A shared in-browser API fixture tests the two HUDs; server permission and persistence live in server tests.
      await page.route('**/api/safety/chat', async route => {
        const request = route.request();
        expect(request.headers()['x-cvp-account']).toBe(accountId);
        const input = request.postDataJSON();
        if (input.action === 'read') {
          if (page === b && !bAllowed) return route.fulfill({ status: 403 });
          return route.fulfill({ json: {
            canSend: true,
            messages: messages.filter(item => !(bBlocksA && item.sender !== accountId))
              .map(({ sender, ...item }) => ({ ...item, own: sender === accountId })),
          } });
        }
        if (input.action === 'block') {
          expect(page).toBe(b);
          expect(input.id).toBe(messages[0]?.id);
          bBlocksA = true;
        } else if (input.action === 'send') {
          if (page === b) attempts.push(input.id);
          if (!seenNonces.has(input.id)) {
            seenNonces.add(input.id);
            messages.push({ id: crypto.randomUUID(), alias: page === a ? ALIAS_A : ALIAS_B,
              text: input.text, createdAt: new Date().toISOString(), sender: accountId });
          }
          if (page === b && loseNextResponse) {
            loseNextResponse = false;
            return route.abort('failed');
          }
        }
        return route.fulfill({ json: { ok: true } });
      });
      await page.goto('/?auth=success');
      await page.getByRole('button', { name: 'Vào khuôn viên →' }).click();
      await expect(page.locator('.game-viewport canvas')).toBeVisible();
      if (isMobile) await opener(page).tap();
      else await opener(page).click();
      await expect(composer(page)).toBeVisible();
    }

    await travel(b, 'Đại sảnh chính');
    const exit = b.getByRole('button', { name: /Ra sân trường/ });
    await expect(exit).toBeVisible();
    await expect(a.locator('.room-banner')).toHaveCount(0);
    await composer(a).fill(MESSAGE_A);
    await panel(a).getByRole('button', { name: 'Gửi tin' }).click();
    await expect(panel(b).getByText(MESSAGE_A)).toBeVisible();
    await expect(panel(b).getByText(ALIAS_A)).toBeVisible();
    await expect(panel(b).locator('img')).toHaveCount(0);
    await expect(panel(b)).not.toContainText(/Chuyên Tin|Tên riêng QA|Đại sảnh/i);

    await composer(b).fill('Bản nháp');
    await composer(b).press('w', { delay: 850 });
    await composer(b).press('a');
    await composer(b).press('s');
    await composer(b).press('d');
    await composer(b).press('e');
    await expect(composer(b)).toHaveValue('Bản nhápwasde');
    await expect(exit).toBeVisible();
    await expect(b.locator('.room-banner')).toContainText('Đại sảnh chính');
    await exit.click();
    await expect(b.locator('.room-banner')).toHaveCount(0);
    await expect(composer(b)).toHaveValue('Bản nhápwasde');

    await travel(b, '4 Dãy Phòng học (A1–A15)');
    await b.getByRole('button', { name: 'T2 · K11', exact: true }).click();
    await expect(b.locator('.room-banner')).toContainText('Tầng 2');
    await expect(composer(b)).toHaveValue('Bản nhápwasde');

    loseNextResponse = true;
    await panel(b).getByRole('button', { name: 'Gửi tin' }).click();
    await expect(panel(b).getByText(/Chưa xác nhận được tin đã gửi/)).toBeVisible();
    await expect(composer(b)).toHaveValue('Bản nhápwasde');
    await expect(panel(a).getByText('Bản nhápwasde')).toBeVisible();
    await panel(b).getByRole('button', { name: 'Gửi tin' }).click();
    await expect(composer(b)).toHaveValue('');
    expect(attempts).toHaveLength(2);
    expect(attempts[0]).toBe(attempts[1]);
    await expect(panel(a).getByText('Bản nhápwasde')).toHaveCount(1);
    await expect(panel(b).getByText('Bản nhápwasde')).toHaveCount(1);

    await panel(b).getByRole('button', { name: `Công cụ an toàn cho tin nhắn của ${ALIAS_A}` }).click();
    await panel(b).getByRole('button', { name: 'Chặn', exact: true }).click();
    await expect(panel(b).getByText(MESSAGE_A)).toHaveCount(0);

    const draft = 'Giữ nháp khi mất mạng';
    await composer(b).fill(draft);
    await b.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(panel(b).getByText(/Mất kết nối với kênh/)).toBeVisible();
    await expect(panel(b).getByText('Bản nhápwasde')).toHaveCount(0);
    await expect(composer(b)).toHaveValue(draft);
    bAllowed = false;
    await b.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(panel(b).getByText(/không có quyền truy cập kênh/)).toBeVisible();
    await expect(panel(b).getByRole('button', { name: 'Gửi tin' })).toBeDisabled();
    expect(attempts).toHaveLength(2);
  } finally {
    await secondContext.close();
  }
});

test('M12 permitted guest HUD is read-only and uses the active M10 session', async ({ page, isMobile }) => {
  await mockAccount(page);
  await page.route('**/api/safety/chat', route => {
    expect(route.request().headers()['x-cvp-account']).toBeUndefined();
    expect(route.request().postDataJSON()).toEqual({ action: 'read', token: expect.any(String) });
    return route.fulfill({ json: { canSend: false, messages: [{
      id: '00000000-0000-4000-8000-000000000099', alias: ALIAS_A, text: 'Khách được phép đọc',
      own: false, createdAt: '2026-12-05T09:00:00Z',
    }] } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Vào nhanh bằng Chế độ Khách/ }).click();
  await page.getByRole('button', { name: /Tiếp tục với tư cách khách/ }).click();
  await expect(opener(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Chơi cùng (thử nghiệm)' }).click();
  await expect(page.getByRole('status', { name: 'Trạng thái chơi cùng' })).toContainText('Đã kết nối');
  if (isMobile) await opener(page).tap();
  else await opener(page).click();
  await expect(panel(page).getByText('Khách được phép đọc')).toBeVisible();
  await expect(panel(page).getByText('Chỉ đọc')).toBeVisible();
  await expect(composer(page)).toHaveCount(0);
  await expect(panel(page).getByRole('button', { name: 'Gửi tin' })).toHaveCount(0);
});
