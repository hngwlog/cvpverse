import type {
  AdminAuditEntry,
  AuthConfigResponse,
  UserProfileSummary,
  VerificationRequestRecord,
  VerificationStatus,
} from '@cvpverse/shared';
import { useState } from 'react';
import { fetchAdminVerifications, submitAdminDecision, submitVerificationRequest } from './api';

const STATUS_LABELS: Record<VerificationStatus, string> = {
  unverified: 'Chưa xác thực',
  pending: 'Đang chờ admin duyệt',
  verified: '✓ Đã xác thực CVP',
  rejected: 'Cần bổ sung thông tin',
};

interface VerificationSectionProps {
  account: UserProfileSummary | null;
  authConfig: AuthConfigResponse;
  onAccountUpdate: (user: UserProfileSummary) => void;
  onOpenGmail: () => void;
  onRefreshSession: () => Promise<void>;
}

export function VerificationSection({
  account,
  authConfig,
  onAccountUpdate,
  onOpenGmail,
  onRefreshSession,
}: VerificationSectionProps) {
  const [messengerHandle, setMessengerHandle] = useState(account?.messengerHandle ?? '');
  const [classCohort, setClassCohort] = useState(account?.classCohort ?? '');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Server-authorized maintainer review state (kept strictly in memory, never saved to storage).
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminToken, setAdminToken] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [requests, setRequests] = useState<VerificationRequestRecord[]>([]);
  const [auditLog, setAuditLog] = useState<AdminAuditEntry[]>([]);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const templateMessage = account
    ? `Chào admin CVPverse, mình xin xác thực huy hiệu CVP.\n• Mã xác thực: ${account.verificationCode}\n• Biệt danh: ${account.displayName}${classCohort.trim() ? `\n• Khóa / Lớp: ${classCohort.trim()}` : ''}`
    : '';

  async function handleCopyTemplate() {
    if (!templateMessage) return;
    try {
      await navigator.clipboard.writeText(templateMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  async function handleRequestSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      const result = await submitVerificationRequest({
        messengerHandle: messengerHandle.trim(),
        classCohort: classCohort.trim() || undefined,
        note: note.trim() || undefined,
      });
      onAccountUpdate(result.user);
      setFeedback('Đã ghi nhận yêu cầu! Hãy nhắn mã xác thực bên dưới qua Messenger để admin kiểm tra và bật huy hiệu.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi yêu cầu xác thực.');
    } finally {
      setSubmitting(false);
    }
  }

  async function loadAdminQueue(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setAdminError(null);
    setAdminLoading(true);
    try {
      const data = await fetchAdminVerifications(adminToken.trim());
      setRequests(data.requests);
      setAuditLog(data.auditLog);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Không thể tải danh sách duyệt.');
    } finally {
      setAdminLoading(false);
    }
  }

  async function handleDecision(requestId: string, decision: 'verified' | 'rejected') {
    setAdminError(null);
    try {
      await submitAdminDecision(adminToken.trim(), requestId, {
        decision,
        reviewNote: reviewNotes[requestId]?.trim() || undefined,
      });
      await loadAdminQueue();
      await onRefreshSession();
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    }
  }

  return <>
    <section className="panel verify-panel" aria-labelledby="verify-heading">
      <div className="verify-header">
        <div>
          <p className="eyebrow">HUY HIỆU THÀNH VIÊN CVP</p>
          <h2 id="verify-heading">Xác thực thông tin qua Messenger</h2>
        </div>
        {account && (
          <span className={`badge status-${account.verificationStatus}`}>
            {STATUS_LABELS[account.verificationStatus]}
          </span>
        )}
      </div>

      {!account ? (
        <div className="verify-locked">
          <p>
            Đăng nhập bằng <strong>Gmail</strong> để nhận mã xác thực riêng (<code>CVP-XXXXXX</code>) và gửi thông tin đối chiếu qua Messenger cho admin duyệt huy hiệu.
          </p>
          <p className="setting-note">
            Đăng nhập Gmail không tự động xác nhận tư cách học sinh/cựu học sinh; huy hiệu chỉ được cấp sau khi admin kiểm tra thủ công.
          </p>
          <button type="button" className="button button-small" onClick={onOpenGmail}>
            Đăng nhập bằng Gmail →
          </button>
        </div>
      ) : (
        <div className="verify-body">
          <div className="verify-code-box">
            <div>
              <span className="eyebrow">MÃ XÁC THỰC CỦA BẠN</span>
              <strong className="verify-code">{account.verificationCode}</strong>
            </div>
            <div className="verify-code-actions">
              <button type="button" className="button button-small button-outline" onClick={() => void handleCopyTemplate()}>
                {copied ? 'Đã sao chép mẫu tin ✓' : 'Sao chép tin nhắn mẫu'}
              </button>
              {authConfig.messengerAdminUrl ? (
                <a className="button button-small" href={authConfig.messengerAdminUrl} target="_blank" rel="noreferrer">
                  Gửi qua Messenger ↗
                </a>
              ) : (
                <span className="messenger-hint">Đặt <code>MESSENGER_ADMIN_URL</code> trong <code>.env</code> để bật nút mở thẳng Messenger.</span>
              )}
            </div>
          </div>

          {account.verificationStatus === 'verified' ? (
            <div className="notice verified-notice">
              <strong>✓ Tài khoản đã nhận huy hiệu {account.badgeLabel ?? 'CVP đã xác thực'}</strong>
              <p>Huy hiệu hiển thị cạnh biệt danh của bạn trên hồ sơ và trong khuôn viên game.{account.reviewNote ? ` Ghi chú: ${account.reviewNote}` : ''}</p>
            </div>
          ) : (
            <form className="verify-form" onSubmit={e => void handleRequestSubmit(e)}>
              <ol className="verify-steps">
                <li>Điền tên / liên kết Facebook Messenger bạn sẽ dùng để nhắn cho admin.</li>
                <li>Bấm <strong>Gửi yêu cầu xác thực</strong> để đưa mã <code>{account.verificationCode}</code> vào hàng đợi duyệt.</li>
                <li>Nhắn tin mẫu kèm thông tin đối chiếu cho admin qua Messenger để nhận huy hiệu.</li>
              </ol>
              {account.verificationStatus === 'rejected' && account.reviewNote && (
                <p className="form-error" role="alert">Admin phản hồi: {account.reviewNote}</p>
              )}
              <label htmlFor="verify-messenger">
                Tên hoặc liên kết Messenger của bạn
                <input
                  id="verify-messenger"
                  value={messengerHandle}
                  onChange={e => setMessengerHandle(e.target.value)}
                  maxLength={80}
                  placeholder="Ví dụ: fb.com/ten.cua.ban hoặc Tên Facebook"
                  required
                />
              </label>
              <label htmlFor="verify-cohort">
                Khóa / Lớp chuyên <span>(không bắt buộc)</span>
                <input
                  id="verify-cohort"
                  value={classCohort}
                  onChange={e => setClassCohort(e.target.value)}
                  maxLength={24}
                  placeholder="Ví dụ: K32 · Tin"
                />
              </label>
              <label htmlFor="verify-note">
                Ghi chú ngắn cho admin <span>(không nhập CCCD, ngày sinh hay số điện thoại)</span>
                <input
                  id="verify-note"
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  maxLength={160}
                  placeholder="Ví dụ: Mình đã nhắn Messenger lúc 21h"
                />
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              {feedback && <p className="form-success" role="status">{feedback}</p>}
              <button className="button button-small" type="submit" disabled={submitting}>
                {submitting ? 'Đang gửi…' : account.verificationStatus === 'pending' ? 'Cập nhật yêu cầu xác thực →' : 'Gửi yêu cầu xác thực →'}
              </button>
            </form>
          )}
        </div>
      )}
    </section>

    <section className="panel admin-panel" aria-labelledby="admin-review-heading">
      <div className="verify-header">
        <div>
          <p className="eyebrow">QUẢN TRỊ VIÊN</p>
          <h2 id="admin-review-heading">Duyệt huy hiệu thủ công</h2>
        </div>
        <button type="button" className="button button-small button-outline" onClick={() => setAdminOpen(open => !open)}>
          {adminOpen ? 'Thu gọn' : 'Mở bảng duyệt'}
        </button>
      </div>
      {adminOpen && (
        <div className="admin-body">
          <p className="setting-note">
            Chỉ quản trị viên có <code>ADMIN_REVIEW_TOKEN</code> cấu hình trên máy chủ mới tải và duyệt được hàng đợi. Mọi thao tác duyệt đều được ghi nhật ký phía máy chủ.
          </p>
          <form className="admin-token-form" onSubmit={e => void loadAdminQueue(e)}>
            <label htmlFor="admin-token">
              Mã quản trị viên (Bearer token)
              <input
                id="admin-token"
                type="password"
                value={adminToken}
                onChange={e => setAdminToken(e.target.value)}
                placeholder="Nhập ADMIN_REVIEW_TOKEN"
                autoComplete="off"
                required
              />
            </label>
            <button className="button button-small" type="submit" disabled={adminLoading}>
              {adminLoading ? 'Đang tải…' : 'Tải danh sách chờ duyệt'}
            </button>
          </form>
          {adminError && <p className="form-error" role="alert">{adminError}</p>}
          {requests.length > 0 && (
            <ul className="admin-queue">
              {requests.map(req => (
                <li key={req.id} className="admin-item">
                  <div className="admin-item-head">
                    <strong>{req.displayName}</strong>
                    <code>{req.verificationCode}</code>
                    <span className={`badge status-${req.status}`}>{STATUS_LABELS[req.status]}</span>
                  </div>
                  <p>
                    Messenger: <strong>{req.messengerHandle}</strong>
                    {req.classCohort ? ` · Khóa/Lớp: ${req.classCohort}` : ''}
                    {req.note ? ` · Ghi chú: ${req.note}` : ''}
                  </p>
                  <div className="admin-item-controls">
                    <input
                      aria-label={`Ghi chú duyệt cho ${req.displayName}`}
                      value={reviewNotes[req.id] ?? ''}
                      onChange={e => setReviewNotes(prev => ({ ...prev, [req.id]: e.target.value }))}
                      placeholder="Ghi chú duyệt (tùy chọn)"
                      maxLength={160}
                    />
                    <button type="button" className="button button-small" onClick={() => void handleDecision(req.id, 'verified')}>
                      Duyệt huy hiệu ✓
                    </button>
                    <button type="button" className="button button-small button-outline" onClick={() => void handleDecision(req.id, 'rejected')}>
                      Từ chối
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {auditLog.length > 0 && (
            <p className="setting-note">Đã ghi {auditLog.length} lượt duyệt trong nhật ký máy chủ.</p>
          )}
        </div>
      )}
    </section>
  </>;
}
