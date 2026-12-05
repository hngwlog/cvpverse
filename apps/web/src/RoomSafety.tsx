import { useState } from 'react';
import type { RoomSafetyRoster } from './game/multiplayer';
import { isReportReason, REPORT_REASONS, type ReportReason, type RoomSafetyAction } from './safetyApi';

type SavedTarget = RoomSafetyRoster['targets'][number] & { blocked: boolean; muted: boolean; session: RoomSafetyRoster['session'] };

const SUCCESS: Record<RoomSafetyAction['action'], string> = {
  report: 'Đã gửi báo cáo riêng cho nhóm kiểm duyệt.',
  block: 'Đã chặn. Hai bên không còn nhìn thấy nhau trong phòng.',
  unblock: 'Đã bỏ chặn.',
  mute: 'Đã tắt tiếng. Chơi cùng hiện chưa có trò chuyện.',
  unmute: 'Đã bật tiếng.',
};

export function RoomSafety({ roster, onOpenChange, submit }: {
  roster: RoomSafetyRoster | null;
  onOpenChange: (open: boolean) => void;
  submit: (id: string, action: RoomSafetyAction) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState('');
  const [saved, setSaved] = useState<SavedTarget[]>([]);
  const [reason, setReason] = useState<ReportReason | ''>('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const targets = roster?.targets ?? [];
  const savedInSession = saved.filter(item => item.session === roster?.session);
  const visible = targets.find(item => item.id === selectedId);
  const savedTarget = savedInSession.find(item => item.id === selectedId);
  const selected = visible ?? savedTarget;
  const options = [...targets, ...savedInSession.filter(item => !targets.some(target => target.id === item.id))];

  async function perform(input: RoomSafetyAction) {
    if (!selected || !roster || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await submit(selected.id, input);
      setMessage(SUCCESS[input.action]);
      if (input.action === 'report') {
        setReason('');
        return;
      }
      const blocked = input.action === 'block' || (input.action !== 'unblock' && Boolean(savedTarget?.blocked));
      const muted = input.action === 'mute' || (input.action !== 'unmute' && Boolean(savedTarget?.muted));
      setSaved(current => {
        const rest = current.filter(item => item.session === roster.session && item.id !== selected.id);
        return blocked || muted ? [...rest, { ...selected, session: roster.session, blocked, muted }] : rest;
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể hoàn tất thao tác lúc này.');
    } finally {
      setBusy(false);
    }
  }

  return <details className="room-safety" onToggle={event => onOpenChange(event.currentTarget.open)}>
    <summary>An toàn trong phòng</summary>
    {!options.length && <p>{roster ? 'Chưa có người chơi khác để chọn.' : 'Cần kết nối với phòng để dùng công cụ an toàn.'}</p>}
    {options.length > 0 && (
      <>
        <label>Người chơi
          <select value={selected?.id ?? ''} disabled={busy} onChange={event => {
            setSelectedId(event.target.value);
            setReason('');
            setMessage('');
          }}>
            <option value="">Chọn người chơi</option>
            {options.map(item => <option key={item.id} value={item.id}>{item.alias}</option>)}
          </select>
        </label>
        {selected && (
          <>
            <div className="safety-actions">
              {(visible || savedTarget?.blocked) && <button type="button" disabled={busy} className="button button-small button-outline"
                onClick={() => void perform({ action: savedTarget?.blocked ? 'unblock' : 'block' })}>
                {savedTarget?.blocked ? 'Bỏ chặn' : 'Chặn'}
              </button>}
              {(visible || savedTarget?.muted) && <button type="button" disabled={busy} className="button button-small button-outline"
                onClick={() => void perform({ action: savedTarget?.muted ? 'unmute' : 'mute' })}>
                {savedTarget?.muted ? 'Bật tiếng' : 'Tắt tiếng'}
              </button>}
            </div>
            {visible && (
              <form onSubmit={event => {
                event.preventDefault();
                if (reason) void perform({ action: 'report', reason });
              }}>
                <label>Lý do báo cáo
                  <select required value={reason} disabled={busy} onChange={event => {
                    if (isReportReason(event.target.value)) setReason(event.target.value);
                    else setReason('');
                  }}>
                    <option value="">Chọn lý do</option>
                    {Object.entries(REPORT_REASONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <button type="submit" disabled={busy || !reason} className="button button-small">Gửi báo cáo</button>
              </form>
            )}
          </>
        )}
      </>
    )}
    {message && <p role="status">{message}</p>}
  </details>;
}
