import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DECISION_REASONS, fetchModerationAccess, fetchModerationQueue, fetchSafetyRelationships, isDecisionReason,
  postModerationDecision, removeSafetyRelationship, REPORT_REASONS, requestDataDeletion, type DecisionAction,
  type DecisionReason, type ModerationQueue, type SafetyRelationship,
} from './safetyApi';

const ACTION_LABELS = {
  dismiss: 'Đóng báo cáo',
  revoke: 'Thu hồi phiên',
  ban: 'Cấm truy cập',
  complete_deletion: 'Xác nhận đã xóa',
  dismiss_deletion: 'Đóng yêu cầu',
} satisfies Record<DecisionAction, string>;

const REPORT_ACTIONS = ['dismiss', 'revoke', 'ban'] as const;
const DELETION_ACTIONS = ['complete_deletion', 'dismiss_deletion'] as const;
const queueDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const reportSource = {
  'campus-cvp': 'Sân trường',
  'room-lobby': 'Đại sảnh chính',
  'room-corridor': 'Hành lang khu học tập',
  'room-library': 'Thư viện',
  'room-classroom': 'Phòng học mẫu',
  'room-computer-lab': 'Phòng Tin học mẫu',
  'room-science-lab': 'Phòng thực hành mẫu',
  'room-lounge': 'Phòng chờ mẫu',
  'room-community': 'Nhà ăn mẫu',
  'room-sports-hall': 'Nhà đa năng mẫu',
  'room-pool': 'Bể bơi mẫu',

  'community-chat': 'Chat · Sân trường CVP',
};

function displayError(error: unknown) {
  return error instanceof Error ? error.message : 'Không thể hoàn tất thao tác lúc này.';
}

function useRequestLifetime() {
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => {
      controller.abort();
      lifetime.current = null;
    };
  }, []);
  return lifetime;
}

function DecisionForm({ label, actions, busy, onDecision }: {
  label: string;
  actions: readonly DecisionAction[];
  busy: boolean;
  onDecision: (action: DecisionAction, reason: DecisionReason) => Promise<void>;
}) {
  const [reason, setReason] = useState<DecisionReason | ''>('');
  return <div className="safety-decision" role="group" aria-label={label}>
    <label>Mã lý do quyết định
      <select disabled={busy} value={reason} onChange={event => {
        const value = event.target.value;
        setReason(isDecisionReason(value) ? value : '');
      }}>
        <option value="">Chọn lý do</option>
        {Object.entries(DECISION_REASONS).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </label>
    <div className="safety-actions">
      {actions.map(action => (
        <button key={action} type="button" className="button button-small button-outline"
          disabled={!reason || busy} onClick={() => { if (reason) void onDecision(action, reason); }}>
          {ACTION_LABELS[action]}
        </button>
      ))}
    </div>
  </div>;
}

function ModeratorQueue({ accountId }: { accountId: string }) {
  const [queue, setQueue] = useState<ModerationQueue | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lifetime = useRequestLifetime();

  async function load() {
    const signal = lifetime.current?.signal;
    if (!signal || busy) return;
    setBusy(true);
    setQueue(null);
    setMessage('');
    try {
      const result = await fetchModerationQueue(accountId, signal);
      if (!signal.aborted) setQueue(result);
    } catch (error) {
      if (!signal.aborted) setMessage(displayError(error));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  async function decide(id: string, action: DecisionAction, reason: DecisionReason) {
    const signal = lifetime.current?.signal;
    if (!signal || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await postModerationDecision(accountId, id, action, reason, signal);
      if (signal.aborted) return;
      setMessage('Đã ghi quyết định vào nhật ký kiểm duyệt.');
      setQueue(current => current && ({
        reports: current.reports.filter(item => item.id !== id),
        deletions: current.deletions.filter(item => item.id !== id),
      }));
    } catch (error) {
      if (!signal.aborted) setMessage(displayError(error));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  function listSection(title: string, empty: boolean, items: ReactNode) {
    return <section className="safety-queue-section">
      <h3>{title}</h3>
      {empty ? <p>Không có mục chờ xử lý.</p> : <ul>{items}</ul>}
    </section>;
  }

  return <>
    <button type="button" className="button button-small button-outline" disabled={busy} onClick={() => void load()}>
      {queue ? 'Tải lại hàng đợi' : 'Tải hàng đợi'}
    </button>
    {busy && <p role="status">Đang xử lý…</p>}
    {message && <p role="status">{message}</p>}
    {queue && (
      <>
        {listSection('Báo cáo người chơi', !queue.reports.length, queue.reports.map(report => (
          <li key={report.id}>
            <p><strong>{report.targetAlias}</strong> · {REPORT_REASONS[report.reason]}</p>
            <p>{reportSource[report.mapId]} · <time dateTime={report.createdAt}>{queueDate.format(new Date(report.createdAt))}</time></p>
            {report.mapId === 'community-chat' && (report.chatText === undefined
              ? <p>Không còn nội dung tin nhắn để đối chiếu.</p>
              : <blockquote className="community-chat-evidence">{report.chatText}</blockquote>)}
            <DecisionForm label={`Quyết định cho báo cáo về ${report.targetAlias}`} actions={REPORT_ACTIONS} busy={busy}
              onDecision={(action, reason) => decide(report.id, action, reason)} />
          </li>
        )))}
        {listSection('Yêu cầu xóa dữ liệu', !queue.deletions.length, queue.deletions.map(item => (
          <li key={item.id}>
            <p>Đã gửi lúc <time dateTime={item.createdAt}>{queueDate.format(new Date(item.createdAt))}</time>.</p>
            <p>Chỉ xác nhận đã xóa khi người vận hành có thẩm quyền đã xóa tài khoản. Nút này không tự xóa dữ liệu.</p>
            <DecisionForm label={`Quyết định cho yêu cầu gửi lúc ${queueDate.format(new Date(item.createdAt))}`}
              actions={DELETION_ACTIONS} busy={busy} onDecision={(action, reason) => decide(item.id, action, reason)} />
          </li>
        )))}
      </>
    )}
  </>;
}

function AccountRelationships({ accountId }: { accountId: string }) {
  const [relationships, setRelationships] = useState<SafetyRelationship[] | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const lifetime = useRequestLifetime();

  async function update(remove?: SafetyRelationship) {
    const signal = lifetime.current?.signal;
    if (!signal || pending) return;
    setPending(true);
    setMessage('');
    try {
      if (remove) {
        await removeSafetyRelationship(accountId, remove.id, signal);
        if (!signal.aborted) {
          setRelationships(current => current?.filter(item => item.id !== remove.id) ?? null);
          setMessage(remove.kind === 'block' ? 'Đã bỏ chặn.' : 'Đã bật tiếng.');
        }
      } else {
        const result = await fetchSafetyRelationships(accountId, signal);
        if (!signal.aborted) setRelationships(result);
      }
    } catch (error) {
      if (!signal.aborted) setMessage(displayError(error));
    } finally {
      if (!signal.aborted) setPending(false);
    }
  }

  return <>
    <button type="button" className="button button-small button-outline" disabled={pending} onClick={() => void update()}>
      {relationships ? 'Tải lại danh sách' : 'Tải danh sách'}
    </button>
    {message && <p role="status">{message}</p>}
    {relationships && (relationships.length ? <ul className="safety-relationships">
      {relationships.map((item, index) => {
        const kind = item.kind === 'block' ? 'Đã chặn' : 'Đã tắt tiếng';
        const action = item.kind === 'block' ? 'Bỏ chặn' : 'Bật tiếng';
        const label = item.alias ?? `Người chơi ${index + 1}`;
        return <li key={item.id}>
          <span>{kind} · {label}</span>
          <button type="button" className="button button-small button-outline" aria-label={`${action}: ${label}`}
            disabled={pending} onClick={() => void update(item)}>{action}</button>
        </li>;
      })}
    </ul> : <p>Không có mục nào trong danh sách.</p>)}
  </>;
}

export function AccountSafety({ accountId }: { accountId: string }) {
  const [moderator, setModerator] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [relationshipsOpen, setRelationshipsOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState('');
  const lifetime = useRequestLifetime();

  useEffect(() => {
    const signal = lifetime.current?.signal;
    if (!signal) return;
    void fetchModerationAccess(accountId, signal).then(allowed => {
      if (!signal.aborted) setModerator(allowed);
    }).catch(() => {
      if (!signal.aborted) setModerator(false);
    });
  }, [accountId, lifetime]);

  async function sendDeletion() {
    const signal = lifetime.current?.signal;
    if (!signal || !confirm || busy || submitted) return;
    setBusy(true);
    setMessage('');
    try {
      await requestDataDeletion(accountId, signal);
      if (signal.aborted) return;
      setSubmitted(true);
      setMessage('Đã gửi yêu cầu. Dữ liệu chưa bị xóa; người vận hành sẽ xem xét.');
    } catch (error) {
      if (!signal.aborted) setMessage(displayError(error));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return <div className="panel account-safety">
    <h2>An toàn và dữ liệu</h2>
    <details onToggle={event => setRelationshipsOpen(event.currentTarget.open)}>
      <summary>Người chơi đã chặn hoặc tắt tiếng</summary>
      {relationshipsOpen && <AccountRelationships accountId={accountId} />}
    </details>
    <details>
      <summary>Yêu cầu xóa dữ liệu tài khoản</summary>
      <p>Gửi yêu cầu xóa dữ liệu của tài khoản đang đăng nhập. Việc gửi không tự xóa tài khoản.</p>
      {!submitted && (
        <form onSubmit={event => { event.preventDefault(); void sendDeletion(); }}>
          <label className="safety-confirm"><input type="checkbox" checked={confirm} disabled={busy}
            onChange={event => setConfirm(event.target.checked)} /> Tôi muốn gửi yêu cầu xóa dữ liệu của mình.</label>
          <button type="submit" className="button button-small button-outline" disabled={!confirm || busy}>Gửi yêu cầu xóa</button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </details>
    {moderator && <details onToggle={event => setQueueOpen(event.currentTarget.open)}>
      <summary>Hàng đợi kiểm duyệt</summary>
      {queueOpen && <ModeratorQueue accountId={accountId} />}
    </details>}
  </div>;
}
