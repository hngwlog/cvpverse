import { useEffect, useRef, useState } from 'react';
import { ChibiPreview } from './PlayerSetupModal';
import type { NpcDialogue } from './game/npcs';
import {
  ITEM_CATALOG,
  PREVIEW_BUDDIES,
  sanitizeChatInput,
  type InventoryItemId,
  type LocalPlayerState,
  type RoomChatMessage,
} from './game/playerState';
import type { PlayerAppearance } from './playerProfile';

export type DockTab = 'inventory' | 'info' | 'friends' | 'chat';

interface GameDockProps {
  activeTab: DockTab | null;
  hideLocalSocial?: boolean;
  onToggleTab: (tab: DockTab | null) => void;
  playerState: LocalPlayerState;
  displayName: string;
  cohortTag?: string;
  roleLabel: string;
  appearance: PlayerAppearance;
  isSignedIn: boolean;
  roomTitle: string;
  chatMessages: ReadonlyArray<RoomChatMessage>;
  onSendChat: (text: string) => void;
  onUseItem: (itemId: InventoryItemId) => void;
  onToggleBuddy: (buddyId: string) => void;
}

export function GameDock({
  activeTab,
  hideLocalSocial,
  onToggleTab,
  playerState,
  displayName,
  cohortTag,
  roleLabel,
  appearance,
  isSignedIn,
  roomTitle,
  chatMessages,
  onSendChat,
  onUseItem,
  onToggleBuddy,
}: GameDockProps) {
  const [selectedItem, setSelectedItem] = useState<InventoryItemId>(playerState.items[0] ?? 'item-student-card');
  const [chatDraft, setChatDraft] = useState('');
  const [chatHint, setChatHint] = useState<string | null>(null);
  const lastSendMsRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeTab) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onToggleTab(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, onToggleTab]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [activeTab, chatMessages.length]);

  const currentItemSpec = ITEM_CATALOG[selectedItem] ?? ITEM_CATALOG['item-student-card'];

  function submitChat(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSignedIn) return;
    const cleaned = sanitizeChatInput(chatDraft);
    if (!cleaned) return;
    const now = Date.now();
    if (now - lastSendMsRef.current < 2000) {
      setChatHint('Vui lòng đợi 2 giây giữa mỗi tin nhắn.');
      return;
    }
    lastSendMsRef.current = now;
    setChatHint(null);
    onSendChat(cleaned);
    setChatDraft('');
  }

  return (
    <>
      <div className="game-dock" role="toolbar" aria-label="Tiện ích nhân vật">
        <button
          type="button"
          className={`dock-btn ${activeTab === 'inventory' ? 'active' : ''}`}
          aria-label={`Túi đồ (${playerState.items.length})`}
          aria-pressed={activeTab === 'inventory'}
          onClick={() => onToggleTab(activeTab === 'inventory' ? null : 'inventory')}
        >
          <span aria-hidden="true">🎒</span>
          <span>Túi đồ</span>
          <em className="dock-count">{playerState.items.length}</em>
        </button>
        <button
          type="button"
          className={`dock-btn ${activeTab === 'info' ? 'active' : ''}`}
          aria-label="Thông tin"
          aria-pressed={activeTab === 'info'}
          onClick={() => onToggleTab(activeTab === 'info' ? null : 'info')}
        >
          <span aria-hidden="true">🪪</span>
          <span>Thông tin</span>
        </button>
        {!hideLocalSocial && (
          <>
            <button
              type="button"
              className={`dock-btn ${activeTab === 'friends' ? 'active' : ''}`}
              aria-label="Bạn bè"
              aria-pressed={activeTab === 'friends'}
              onClick={() => onToggleTab(activeTab === 'friends' ? null : 'friends')}
            >
              <span aria-hidden="true">👥</span>
              <span>Bạn bè</span>
            </button>
            <button
              type="button"
              className={`dock-btn ${activeTab === 'chat' ? 'active' : ''}`}
              aria-label="Chat"
              aria-pressed={activeTab === 'chat'}
              onClick={() => onToggleTab(activeTab === 'chat' ? null : 'chat')}
            >
              <span aria-hidden="true">💬</span>
              <span>Chat</span>
            </button>
          </>
        )}
      </div>

      {activeTab && (
        <aside className="dock-drawer" role="dialog" aria-modal="false" aria-label="Bảng tiện ích nhân vật">
          <div className="dock-drawer-head">
            <strong>
              {activeTab === 'inventory'
                ? '🎒 Túi đồ cá nhân'
                : activeTab === 'info'
                  ? '🪪 Thông tin nhân vật'
                  : activeTab === 'friends'
                    ? '👥 Bạn bè khuôn viên'
                    : `💬 Chat · ${roomTitle}`}
            </strong>
            <button type="button" className="dock-close" onClick={() => onToggleTab(null)} aria-label="Đóng bảng">×</button>
          </div>

          {activeTab === 'inventory' && (
            <div className="dock-body">
              <div className="inv-grid" role="list" aria-label="Vật phẩm trong túi">
                {playerState.items.map(itemId => {
                  const item = ITEM_CATALOG[itemId];
                  if (!item) return null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="listitem"
                      className={`inv-slot ${selectedItem === item.id ? 'selected' : ''}`}
                      onClick={() => setSelectedItem(item.id)}
                    >
                      <span className="inv-icon" aria-hidden="true">{item.icon}</span>
                      <span className="inv-name">{item.name}</span>
                    </button>
                  );
                })}
              </div>
              {currentItemSpec && (
                <div className="inv-detail">
                  <div className="inv-detail-top">
                    <span className="inv-detail-icon" aria-hidden="true">{currentItemSpec.icon}</span>
                    <div>
                      <strong>{currentItemSpec.name}</strong>
                      <small>{currentItemSpec.category}</small>
                    </div>
                  </div>
                  <p>{currentItemSpec.description}</p>
                  <button
                    type="button"
                    className="button button-small"
                    onClick={() => onUseItem(currentItemSpec.id)}
                  >
                    Dùng vật phẩm
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'info' && (
            <div className="dock-body dock-info">
              <div className="dock-profile-card">
                <div className="dock-avatar">
                  <ChibiPreview appearance={appearance} size={64} />
                </div>
                <div className="dock-profile-meta">
                  <strong>{displayName}</strong>
                  <span>{cohortTag || 'Chưa chọn niên khóa'}</span>
                  <small>{roleLabel} · {isSignedIn ? 'Tài khoản Gmail' : 'Chế độ Khách'}</small>
                </div>
              </div>
              <div className="dock-stat-grid">
                <div className="dock-stat">
                  <small>Điểm năng động</small>
                  <strong>{playerState.points}</strong>
                </div>
                <div className="dock-stat">
                  <small>Khu đã ghé</small>
                  <strong>{playerState.visitedRooms.length}/14</strong>
                </div>
                <div className="dock-stat">
                  <small>Vật phẩm</small>
                  <strong>{playerState.items.length}/9</strong>
                </div>
              </div>
              <div className="dock-records">
                <span className="dock-section-label">Kỷ lục thể thao CVP</span>
                <ul>
                  <li><span>⚽ Sút cầu môn</span><strong>{playerState.bestScores.football} điểm</strong></li>
                  <li><span>🏀 Ném rổ 3 điểm</span><strong>{playerState.bestScores.basketball} điểm</strong></li>
                  <li><span>🏸 Đỡ cầu phản xạ</span><strong>{playerState.bestScores.badminton} nhịp</strong></li>
                  <li><span>🏊 Bơi 50m tự do</span><strong>{playerState.bestScores.swimming} điểm</strong></li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'friends' && (
            <div className="dock-body">
              <p className="dock-note">
                {isSignedIn
                  ? 'Danh sách xem trước cộng đồng (không hiển thị thông tin riêng tư).'
                  : 'Chế độ Khách chỉ xem danh sách mẫu · Đăng nhập Gmail để kết bạn.'}
              </p>
              <ul className="buddy-list">
                {PREVIEW_BUDDIES.map(buddy => {
                  const added = playerState.addedBuddyIds.includes(buddy.id);
                  return (
                    <li key={buddy.id} className="buddy-row">
                      <span className={`buddy-dot ${buddy.online ? 'online' : ''}`} aria-hidden="true" />
                      <div className="buddy-meta">
                        <strong>{buddy.alias}</strong>
                        <small>{buddy.cohortTag} · {buddy.zone}</small>
                      </div>
                      {isSignedIn && (
                        <button
                          type="button"
                          className={`buddy-btn ${added ? 'added' : ''}`}
                          onClick={() => onToggleBuddy(buddy.id)}
                        >
                          {added ? 'Bạn bè ✓' : '+ Kết bạn'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="dock-body dock-chat">
              <div className="chat-feed" aria-live="polite">
                {chatMessages.map(msg => (
                  <p key={msg.id} className={`chat-line chat-${msg.kind}`}>
                    <span className="chat-time">{msg.timestamp}</span>{' '}
                    <strong>{msg.sender}</strong>
                    {msg.tag ? <em className="chat-tag"> ({msg.tag})</em> : null}: {msg.text}
                  </p>
                ))}
                <div ref={chatEndRef} />
              </div>
              {isSignedIn ? (
                <form className="chat-form" onSubmit={submitChat}>
                  <label className="sr-only" htmlFor="room-chat-input">Nhắn tin phòng hiện tại</label>
                  <input
                    id="room-chat-input"
                    type="text"
                    maxLength={140}
                    placeholder="Nhắn tin phòng (xem trước cục bộ)…"
                    value={chatDraft}
                    onChange={e => setChatDraft(e.target.value)}
                  />
                  <button type="submit" className="button button-small">Gửi</button>
                </form>
              ) : (
                <p className="dock-note">Chế độ Khách chỉ xem · Đăng nhập Gmail để gửi tin nhắn khu vực.</p>
              )}
              {chatHint && <p className="dock-note">{chatHint}</p>}
            </div>
          )}
        </aside>
      )}
    </>
  );
}

interface NpcDialogueBoxProps {
  dialogue: NpcDialogue;
  rewardNotice?: string | null;
  onClose: () => void;
}

export function NpcDialogueBox({ dialogue, rewardNotice, onClose }: NpcDialogueBoxProps) {
  const [lineIdx, setLineIdx] = useState(0);

  useEffect(() => {
    setLineIdx(0);
  }, [dialogue.npcId]);

  const hasNext = lineIdx < dialogue.lines.length - 1;
  const currentLine = dialogue.lines[lineIdx] ?? dialogue.lines[0] ?? '';

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'e' || event.key === 'E' || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        if (hasNext) setLineIdx(v => v + 1);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasNext, onClose]);

  const avatarIcon = dialogue.role === 'guard' ? '👮' : dialogue.role === 'teacher-female' ? '👩‍🏫' : '👨‍🏫';

  return (
    <div className="npc-dialogue-box" role="dialog" aria-modal="false" aria-label={`Hội thoại với ${dialogue.name}`}>
      <div className="npc-dialogue-avatar" aria-hidden="true">{avatarIcon}</div>
      <div className="npc-dialogue-body">
        <div className="npc-dialogue-head">
          <strong>{dialogue.name}</strong>
          <span>{dialogue.roleTitle}</span>
        </div>
        <p className="npc-dialogue-text">“{currentLine}”</p>
        {rewardNotice && !hasNext && <p className="npc-reward-note">{rewardNotice}</p>}
      </div>
      <div className="npc-dialogue-actions">
        {hasNext ? (
          <button type="button" className="button button-small" onClick={() => setLineIdx(v => v + 1)}>
            Tiếp (E)
          </button>
        ) : (
          <button type="button" className="button button-small" onClick={onClose}>
            Chào tạm biệt
          </button>
        )}
      </div>
    </div>
  );
}
