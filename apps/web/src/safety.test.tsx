import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ACCOUNT_CONTEXT_HEADER } from '@cvpverse/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountSafety } from './AccountSafety';
import { RoomSafety } from './RoomSafety';

const accountId = '00000000-0000-0000-0000-000000000001';
const rowId = '00000000-0000-0000-0000-000000000002';
const alias = 'Khách 1234ABCD';
let container: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function render(node: ReactNode) {
  return act(async () => root.render(node));
}

function button(label: string) {
  const match = [...container.querySelectorAll('button')].find(item => item.textContent === label);
  if (!match) throw new Error(`Missing button: ${label}`);
  return match;
}

function click(label: string) {
  return act(async () => button(label).click());
}

function select(label: string, value: string) {
  const field = [...container.querySelectorAll('label')]
    .find(item => item.textContent?.startsWith(label))?.querySelector('select');
  if (!field) throw new Error(`Missing select: ${label}`);
  return act(async () => {
    field.value = value;
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

async function openDetails(label: string) {
  const summary = [...container.querySelectorAll('summary')].find(item => item.textContent === label);
  if (!summary?.parentElement) throw new Error(`Missing details: ${label}`);
  await act(async () => summary.click());
  await vi.waitFor(() => expect(summary.parentElement).toHaveProperty('open', true));
  await act(async () => summary.parentElement?.dispatchEvent(new Event('toggle')));
}

describe('công cụ an toàn M11', () => {
  it('reports by room handle and preserves undo after a blocked player disappears', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    const session = Symbol();
    const target = { id: '1234abcd1234abcd', alias };
    const props = { submit, onOpenChange: vi.fn() };
    await render(<RoomSafety {...props} roster={{ session, targets: [target] }} />);
    await openDetails('An toàn trong phòng');
    await select('Người chơi', target.id);

    expect(button('Gửi báo cáo').disabled).toBe(true);
    await select('Lý do báo cáo', 'spam');
    await click('Gửi báo cáo');
    expect(submit).toHaveBeenLastCalledWith(target.id, { action: 'report', reason: 'spam' });

    await click('Chặn');
    expect(submit).toHaveBeenLastCalledWith(target.id, { action: 'block' });
    await render(<RoomSafety {...props} roster={{ session, targets: [] }} />);
    await click('Bỏ chặn');
    expect(submit).toHaveBeenLastCalledWith(target.id, { action: 'unblock' });
    expect(container.textContent).toContain('Chưa có người chơi khác');
  });

  it('keeps queue controls unavailable for regular accounts and requires consent to request deletion', async () => {
    const fetcher = vi.fn(async (path: string, request: RequestInit) => {
      expect(new Headers(request.headers).get(ACCOUNT_CONTEXT_HEADER)).toBe(accountId);
      if (path.endsWith('/access')) return Response.json({ moderator: false });
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetcher);
    await render(<AccountSafety accountId={accountId} />);
    expect(container.textContent).not.toContain('Hàng đợi kiểm duyệt');
    await openDetails('Yêu cầu xóa dữ liệu tài khoản');
    expect(button('Gửi yêu cầu xóa').disabled).toBe(true);
    await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')?.click());
    await click('Gửi yêu cầu xóa');
    expect(fetcher).toHaveBeenLastCalledWith('/api/safety/deletion', expect.objectContaining({ method: 'POST', body: '{}' }));
    expect(container.textContent).toContain('Dữ liệu chưa bị xóa');
  });

  it('displays only necessary report fields and submits the selected decision with its reason', async () => {
    const fetcher = vi.fn(async (path: string) => {
      if (path.endsWith('/access')) return Response.json({ moderator: true });
      if (path.endsWith('/queue')) return Response.json({
        reports: [{ id: rowId, targetAlias: alias, reason: 'harassment', mapId: 'room-lobby',
          createdAt: '2026-12-05T09:00:00Z', email: 'private@example.org', age: 'adult', accountId }],
        deletions: [],
      });
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetcher);
    await render(<AccountSafety accountId={accountId} />);
    await openDetails('Hàng đợi kiểm duyệt');
    await click('Tải hàng đợi');
    expect(container.textContent).toContain(alias);
    expect(container.textContent).toContain('Đại sảnh chính');
    expect(container.textContent).not.toMatch(/private@example\.org|adult|00000000/);
    expect(button('Thu hồi phiên').disabled).toBe(true);
    await select('Mã lý do quyết định', 'confirmed');
    await click('Thu hồi phiên');
    expect(fetcher).toHaveBeenLastCalledWith('/api/safety/decision', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ id: rowId, action: 'revoke', reason: 'confirmed' }),
    }));
    expect(container.textContent).toContain('Đã ghi quyết định');
    expect(container.textContent).not.toContain(alias);
  });

  it('undoes a durable relationship using its opaque handle without displaying the handle', async () => {
    const id = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.slice(0, 43);
    const fetcher = vi.fn(async (path: string, request: RequestInit) => {
      expect(new Headers(request.headers).get(ACCOUNT_CONTEXT_HEADER)).toBe(accountId);
      if (path.endsWith('/access')) return Response.json({ moderator: false });
      if (request.method === 'GET') return Response.json({ relationships: [{ id, kind: 'block' }] });
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetcher);
    await render(<AccountSafety accountId={accountId} />);
    await openDetails('Người chơi đã chặn hoặc tắt tiếng');
    await click('Tải danh sách');
    expect(container.textContent).toContain('Đã chặn · Người chơi 1');
    expect(container.textContent).not.toContain(id);
    await click('Bỏ chặn');
    expect(fetcher).toHaveBeenLastCalledWith('/api/safety/relationships', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ id }),
    }));
    expect(container.textContent).toContain('Đã bỏ chặn.');
  });

  it('displays community chat evidence as text and lets a moderator close the report', async () => {
    const evidence = '<img src=x onerror=alert(1)>';
    const fetcher = vi.fn(async (path: string) => {
      if (path.endsWith('/access')) return Response.json({ moderator: true });
      if (path.endsWith('/queue')) return Response.json({
        reports: [{ id: rowId, targetAlias: 'Người chơi AABBCCDD', reason: 'harassment',
          mapId: 'community-chat', createdAt: '2026-12-05T09:00:00Z', chatText: evidence }],
        deletions: [],
      });
      return Response.json({ ok: true });
    });
    vi.stubGlobal('fetch', fetcher);
    await render(<AccountSafety accountId={accountId} />);
    await openDetails('Hàng đợi kiểm duyệt');
    await click('Tải hàng đợi');
    expect(container.textContent).toContain('Chat · Sân trường CVP');
    expect(container.querySelector('blockquote')?.textContent).toBe(evidence);
    expect(container.querySelector('blockquote img')).toBeNull();
    await select('Mã lý do quyết định', 'confirmed');
    await click('Đóng báo cáo');
    expect(fetcher).toHaveBeenLastCalledWith('/api/safety/decision', expect.objectContaining({
      body: JSON.stringify({ id: rowId, action: 'dismiss', reason: 'confirmed' }),
    }));
    expect(container.querySelector('blockquote')).toBeNull();
  });
});
