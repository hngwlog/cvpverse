import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEALTH_PATH } from '@cvpverse/shared';
import { App } from './App';

let container: HTMLDivElement;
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

async function render() {
  await act(async () => { root.render(<App />); });
}

describe('trạng thái khởi động', () => {
  it('thông báo giao diện sẵn sàng và máy chủ đã kết nối', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'ok' }) });
    vi.stubGlobal('fetch', fetchMock);
    await render();
    expect(container.textContent).toContain('Giao diện đã sẵn sàng');
    expect(container.textContent).toContain('Máy chủ đã kết nối');
    expect(fetchMock).toHaveBeenCalledWith(HEALTH_PATH, expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it.each([
    ['lỗi HTTP', () => Promise.resolve({ ok: false })],
    ['lỗi mạng', () => Promise.reject(new Error('offline'))],
  ])('hiển thị mất kết nối khi gặp %s', async (_label, fetchResult) => {
    vi.stubGlobal('fetch', vi.fn(fetchResult));
    await render();
    expect(container.textContent).toContain('Chưa kết nối được máy chủ');
  });

  it.each([
    ['sai cấu trúc', async () => ({ status: 'unknown' })],
    ['JSON không hợp lệ', async () => { throw new SyntaxError(); }],
  ])('báo dữ liệu không hợp lệ khi %s', async (_label, json) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json }));
    await render();
    expect(container.textContent).toContain('dữ liệu không hợp lệ');
  });

  it('thông báo đang kiểm tra trong khi chờ phản hồi', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    await render();
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Đang kiểm tra');
  });
});
