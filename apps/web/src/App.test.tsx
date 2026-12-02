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

describe('giao diện khách', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'ok' }) }));
    vi.stubGlobal('scrollTo', vi.fn());
  });

  it('giới thiệu cảnh hư cấu và bốn nội dung đang xây dựng', async () => {
    await render();
    expect(container.querySelector('.hero-art img')?.getAttribute('src')).toBe('/art/m02-school-concept.png');
    expect(container.querySelector('.hero-art figcaption')?.textContent).toContain('KHÔNG PHẢI KHUÔN VIÊN CVP');
    expect(container.querySelectorAll('.pillar')).toHaveLength(4);
    expect(container.querySelectorAll('.pillar .coming')).toHaveLength(4);
  });

  it('mở hộp thoại, nhập tên và vào giao diện khám phá', async () => {
    await render();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Bắt đầu hành trình'));
    await act(async () => button?.click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    const input = container.querySelector<HTMLInputElement>('#guest-name');
    expect(document.activeElement).toBe(input);
    if (!input) throw new Error('Missing guest input');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => { setter?.call(input, 'Mây'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.textContent).toContain('Chào bạn, Mây!');
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.textContent).toContain('SẮP RA MẮT');
  });

  it('đóng hộp thoại bằng Escape và trả lại tiêu điểm', async () => {
    await render();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Bắt đầu hành trình'));
    button?.focus();
    await act(async () => button?.click());
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('lưu tùy chọn giảm chuyển động trên thiết bị', async () => {
    await render();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent === 'Cài đặt');
    await act(async () => button?.click());
    const switches = container.querySelectorAll<HTMLInputElement>('[role="switch"]');
    await act(async () => switches[1]?.click());
    expect(localStorage.getItem('cvp-reduced-motion')).toBe('true');
    expect(container.querySelector('.reduce-motion')).not.toBeNull();
  });
});
