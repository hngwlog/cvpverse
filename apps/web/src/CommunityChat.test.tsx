import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { CommunityChat } from './CommunityChat';

it('removes a stale snapshot immediately after an M11 room relationship changes', async () => {
  const firstMessage = 'Tin trước khi chặn';
  const original = Response.json({
    canSend: true, messages: [{
      id: '00000000-0000-4000-8000-000000000099', alias: 'Người chơi AABBCC11',
      text: firstMessage, own: false, createdAt: '2026-12-05T09:00:00Z',
    }],
  });
  let resolveRefresh: ((response: Response) => void) | undefined;
  const refresh = new Promise<Response>(resolve => { resolveRefresh = resolve; });
  const fetcher = vi.fn()
    .mockResolvedValueOnce(original)
    .mockReturnValueOnce(refresh);
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const getGuestToken = () => undefined;
  function render(relationshipRevision: number) {
    return act(async () => root.render(<CommunityChat accountId="00000000-0000-4000-8000-000000000011"
      getGuestToken={getGuestToken} relationshipRevision={relationshipRevision} />));
  }
  try {
    await render(0);
    await act(async () => container.querySelector('button')?.click());
    expect(container.textContent).toContain(firstMessage);
    await render(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain(firstMessage);
    expect(container.textContent).toContain('Đang kiểm tra quyền truy cập');
    await act(async () => resolveRefresh?.(Response.json({ canSend: true, messages: [] })));
    expect(container.textContent).toContain('Chưa có tin nhắn.');
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
