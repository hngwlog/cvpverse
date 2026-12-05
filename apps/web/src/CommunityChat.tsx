import { useEffect, useId, useRef, useState } from 'react';
import { CHAT_TEXT_LIMIT, isChatText, type ChatSnapshot } from '@cvpverse/shared';
import { ChatError, createChatNonce, readChat, writeChat, type ChatWrite } from './chatApi';
import { isReportReason, REPORT_REASONS, type ReportReason } from './safetyApi';

type ChatView =
  | { kind: 'ready'; snapshot: ChatSnapshot; relationshipRevision: number }
  | { kind: 'connecting' | 'offline' | 'denied' | 'throttled' };

const STATUS = {
  connecting: 'Đang kiểm tra quyền truy cập…',
  offline: 'Mất kết nối với kênh. Đang chờ kết nối lại…',
  denied: 'Phiên này không có quyền truy cập kênh.',
  throttled: 'Đang tạm dừng vì có quá nhiều yêu cầu.',
};
const timeFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

function statusOf(error: unknown) {
  return error instanceof ChatError ? error.status : 0;
}

export function CommunityChat({ accountId, getGuestToken, getAccountRoomToken, relationshipRevision }: {
  accountId?: string;
  getGuestToken: () => string | undefined;
  getAccountRoomToken?: () => string | undefined;
  relationshipRevision: number;
}) {
  const regionId = useId();
  const titleId = useId();
  const draftId = useId();
  const [open, setOpen] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [view, setView] = useState<ChatView>({ kind: 'connecting' });
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [selectedId, setSelectedId] = useState<string>();
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [readRevision, setReadRevision] = useState(0);
  const lifetime = useRef<AbortController | null>(null);
  const reading = useRef<AbortController | null>(null);
  const writing = useRef(false);
  const attempt = useRef<{ id: string; text: string } | null>(null);
  const feed = useRef<HTMLUListElement>(null);
  const followNewest = useRef(true);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    function disconnected() {
      reading.current?.abort();
      setOnline(false);
      setView({ kind: 'offline' });
    }
    function connected() {
      reading.current?.abort();
      setOnline(true);
      setView({ kind: 'connecting' });
      setReadRevision(value => value + 1);
    }
    window.addEventListener('offline', disconnected);
    window.addEventListener('online', connected);
    return () => {
      controller.abort();
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('online', connected);
    };
  }, []);

  useEffect(() => {
    if (!open || !online || busy) return;
    const controller = new AbortController();
    reading.current = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function subscribe() {
      let delay = 3_000;
      try {
        const token = accountId ? undefined : getGuestToken();
        if (!accountId && !token) {
          setView({ kind: 'connecting' });
        } else {
          const snapshot = await readChat(accountId, token, controller.signal);
          if (!controller.signal.aborted) setView({ kind: 'ready', snapshot, relationshipRevision });
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const status = statusOf(error);
        if (status === 429) {
          setView({ kind: 'throttled' });
          delay = 10_000;
        } else if ([401, 403, 404, 409].includes(status)) {
          setView({ kind: 'denied' });
          delay = 8_000;
        } else {
          setView({ kind: 'offline' });
          delay = 5_000;
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void subscribe(), delay);
    }
    void subscribe();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [accountId, busy, getGuestToken, online, open, readRevision, relationshipRevision]);

  const snapshot = online && view.kind === 'ready' && view.relationshipRevision === relationshipRevision ? view.snapshot : null;
  const canWrite = Boolean(accountId && snapshot?.canSend);
  const connectionStatus = !online ? STATUS.offline : view.kind === 'ready' ? STATUS.connecting : STATUS[view.kind];
  const messages = snapshot?.messages ?? [];
  const newestId = messages.at(-1)?.id;
  const selected = canWrite ? messages.find(message => message.id === selectedId && !message.own) : undefined;
  useEffect(() => {
    if (feed.current && followNewest.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [newestId, open]);

  async function perform(input: ChatWrite) {
    const signal = lifetime.current?.signal;
    if (!signal || !accountId || !canWrite || writing.current) return;
    writing.current = true;
    reading.current?.abort();
    setBusy(true);
    setNotice('');
    try {
      await writeChat(input, accountId, signal);
      if (signal.aborted) return;
      if (input.action === 'send') {
        attempt.current = null;
        setDraft('');
      } else {
        setSelectedId(undefined);
        setReason('');
        if (input.action !== 'report') setView({ kind: 'connecting' });
        setNotice(input.action === 'report' ? 'Đã gửi báo cáo riêng cho nhóm kiểm duyệt.'
          : input.action === 'block' ? 'Đã chặn người chơi.' : 'Đã tắt tiếng người chơi.');
      }
    } catch (error) {
      if (signal.aborted) return;
      const status = statusOf(error);
      if (!status || status >= 500) {
        setView({ kind: 'offline' });
        setNotice(input.action === 'send'
          ? 'Chưa xác nhận được tin đã gửi. Bản nháp được giữ để bạn thử lại.'
          : 'Chưa xác nhận được thao tác. Vui lòng kiểm tra lại.');
      } else if ([401, 403, 409].includes(status)) {
        setView({ kind: 'denied' });
        setNotice('Phiên đã thay đổi hoặc không có quyền. Thao tác chưa được xác nhận.');
      } else {
        setNotice(status === 429 ? 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.'
          : 'Không thể thực hiện. Kiểm tra lại tin nhắn rồi thử lại.');
      }
    } finally {
      writing.current = false;
      if (!signal.aborted) {
        setBusy(false);
        setReadRevision(value => value + 1);
      }
    }
  }

  function toggle() {
    reading.current?.abort();
    setView({ kind: 'connecting' });
    setSelectedId(undefined);
    setReason('');
    setOpen(!open);
  }

  return <div className="community-chat">
    <button type="button" className="community-chat-toggle" aria-expanded={open} aria-controls={regionId} onClick={toggle}>
      Chat cộng đồng
    </button>
    <section id={regionId} className="community-chat-panel" aria-labelledby={titleId} hidden={!open}>
      <h2 id={titleId}>Sân trường CVP</h2>
      <p role="status" className="community-chat-status">
        {snapshot ? (canWrite ? 'Đã kết nối' : 'Chỉ đọc') : connectionStatus}
      </p>
      {snapshot && (messages.length ? (
        <ul aria-label="Tin nhắn trong kênh" ref={feed} tabIndex={0} className="community-chat-feed" onScroll={event => {
          const { scrollHeight, clientHeight, scrollTop } = event.currentTarget;
          followNewest.current = scrollHeight - clientHeight - scrollTop < 32;
        }}>
          {messages.map(message => (
            <li key={message.id}>
              <div className="community-chat-meta">
                <strong>{message.alias}</strong>
                <time dateTime={message.createdAt}>{timeFormat.format(new Date(message.createdAt))}</time>
                {canWrite && !message.own && (
                  <button type="button" aria-label={`Công cụ an toàn cho tin nhắn của ${message.alias}`}
                    aria-expanded={message.id === selected?.id} disabled={busy}
                    onClick={() => { setSelectedId(selected?.id === message.id ? undefined : message.id); setReason(''); setNotice(''); }}>
                    An toàn
                  </button>
                )}
              </div>
              <p className="community-chat-text">{message.text}</p>
              {selected?.id === message.id && <form className="community-chat-tools" aria-label="An toàn tin nhắn"
                onSubmit={event => { event.preventDefault(); if (reason) void perform({ action: 'report', id: message.id, reason }); }}>
                <div className="safety-actions">
                  <button type="button" disabled={busy} onClick={() => void perform({ action: 'block', id: message.id })}>Chặn</button>
                  <button type="button" disabled={busy} onClick={() => void perform({ action: 'mute', id: message.id })}>Tắt tiếng</button>
                </div>
                <label>Lý do báo cáo
                  <select required disabled={busy} value={reason} onChange={event => {
                    const value = event.currentTarget.value;
                    setReason(isReportReason(value) ? value : '');
                  }}>
                    <option value="">Chọn lý do</option>
                    {Object.entries(REPORT_REASONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <button type="submit" disabled={!reason || busy}>Gửi báo cáo</button>
              </form>}
            </li>
          ))}
        </ul>
      ) : <p>Chưa có tin nhắn.</p>)}
      {(canWrite || (accountId && draft)) && <form className="community-chat-compose" onSubmit={event => {
        event.preventDefault();
        const text = draft.trim().replace(/[\t\r\n]+/g, ' ');
        if (!canWrite || writing.current) return;
        if (!isChatText(text)) {
          setNotice(`Tin nhắn phải có từ 1 đến ${CHAT_TEXT_LIMIT} ký tự văn bản hợp lệ.`);
          return;
        }
        const id = attempt.current?.text === text ? attempt.current.id : createChatNonce();
        attempt.current = { id, text };
        followNewest.current = true;
        const roomToken = getAccountRoomToken?.();
        void perform({ action: 'send', id, text, ...(roomToken ? { roomToken } : {}) });
      }}>
        <label htmlFor={draftId}>Soạn tin nhắn</label>
        <textarea id={draftId} rows={2} maxLength={CHAT_TEXT_LIMIT * 2} value={draft} readOnly={busy}
          onChange={event => setDraft(event.currentTarget.value)} />
        <small>{[...draft].length}/{CHAT_TEXT_LIMIT} ký tự</small>
        <button type="submit" disabled={!canWrite || busy || !draft.trim() || [...draft.trim()].length > CHAT_TEXT_LIMIT}>Gửi tin</button>
      </form>}
      {notice && <p role="status">{notice}</p>}
    </section>
  </div>;
}
