import type { AuthConfigResponse } from '@cvpverse/shared';
import { useState, type FormEvent, type RefObject } from 'react';
import { CARD_NOTICE, CARD_TITLE, cardAlias, cardClassCohort, downloadCommunityCard } from './communityCard';
import {
  ACCENT_SWATCHES,
  AVATAR_ASSET_MANIFEST,
  CVP_CLASSES,
  CVP_COHORTS,
  HAIR_SWATCHES,
  PLAYER_ROLES,
  SKIN_SWATCHES,
  formatClassCohort,
  roleLabel,
  type PlayerAppearance,
  type PlayerRole,
} from './playerProfile';

import { AVATAR_FRAME_HEIGHT, AVATAR_FRAME_WIDTH, composeAvatarFrame } from './game/avatarSprite';

export function ChibiPreview({ appearance, size = 112 }: { appearance: PlayerAppearance; size?: number }) {
  return (
    <svg
      viewBox={`0 0 ${AVATAR_FRAME_WIDTH} ${AVATAR_FRAME_HEIGHT}`}
      width={size}
      height={Math.round((size * AVATAR_FRAME_HEIGHT) / AVATAR_FRAME_WIDTH)}
      aria-hidden="true"
      shapeRendering="crispEdges"
      className="chibi-preview-svg"
    >
      {composeAvatarFrame(appearance).map(({ color, ...rect }, index) => (
        <rect key={index} {...rect} fill={color} />
      ))}
    </svg>
  );
}

const AVATAR_SELECTS = [
  { layer: 'hairStyle', label: 'Kiểu tóc' },
  { layer: 'clothing', label: 'Trang phục' },
  { layer: 'pants', label: 'Quần hoặc váy' },
  { layer: 'accessory', label: 'Phụ kiện' },
] as const;

interface PlayerSetupModalProps {
  mode: 'guest' | 'gmail' | 'account';
  cardId?: string;
  dialogRef: RefObject<HTMLDivElement | null>;
  authConfig: AuthConfigResponse;
  displayName: string;
  onDisplayNameChange: (value: string) => void;
  cohort: string;
  onCohortChange: (value: string) => void;
  className: string;
  onClassNameChange: (value: string) => void;
  role: PlayerRole;
  onRoleChange: (value: PlayerRole) => void;
  appearance: PlayerAppearance;
  onAppearanceChange: (patch: Partial<PlayerAppearance>) => void;
  gmailEmail: string;
  onGmailEmailChange: (value: string) => void;
  gmailError: string | null;
  gmailBusy: boolean;
  accountError: string | null;
  accountBusy: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function PlayerSetupModal({
  mode,
  cardId,
  dialogRef,
  authConfig,
  displayName,
  onDisplayNameChange,
  cohort,
  onCohortChange,
  className,
  onClassNameChange,
  role,
  onRoleChange,
  appearance,
  onAppearanceChange,
  gmailEmail,
  onGmailEmailChange,
  gmailError,
  gmailBusy,
  accountError,
  accountBusy,
  onClose,
  onSubmit,
}: PlayerSetupModalProps) {
  const isGmail = mode === 'gmail';
  const isGuest = mode === 'guest';
  const isAccount = mode === 'account';
  const [includeClass, setIncludeClass] = useState(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'busy' | 'error'>('idle');
  const alias = cardAlias(displayName);
  const guestAlias = alias ?? 'Người bạn';
  const availableClass = cardClassCohort(cohort, className);
  const sharedClass = includeClass ? availableClass : '';
  const titleId = isGmail ? 'gmail-dialog-title' : 'dialog-title';
  const descId = isGmail ? 'gmail-dialog-desc' : 'dialog-description';

  async function exportCard(gameId: string) {
    setExportStatus('busy');
    try {
      await downloadCommunityCard({ alias: guestAlias, gameId, classCohort: sharedClass, appearance });
      setExportStatus('idle');
    } catch {
      setExportStatus('error');
    }
  }

  return (
    <div className="dialog-backdrop">
      <div
        className="dialog dialog-setup"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        ref={dialogRef}
      >
        <button className="close" type="button" onClick={onClose} aria-label="Đóng">×</button>

        <div className="setup-header">
          <p className="eyebrow">
            {isGmail ? 'GMAIL MẪU · KIỂM THỬ CỤC BỘ' : isAccount ? 'HỒ SƠ TÀI KHOẢN' : 'CHẾ ĐỘ KHÁCH · KHÔNG CẦN TÀI KHOẢN'}
          </p>
          <h2 id={titleId}>{isGmail ? 'Tạo hồ sơ & vào bằng Gmail' : isAccount ? 'Thông tin & ngoại hình' : 'Thiết lập nhân vật & thông tin'}</h2>
          <p id={descId}>
            {isGmail
              ? 'Email chỉ dùng làm khóa tài khoản và không hiển thị công khai. Chọn biệt danh và ngoại hình; niên khóa và lớp không bắt buộc.'
              : isAccount
                ? 'Hồ sơ chỉ dành cho tài khoản của bạn. Niên khóa và lớp là thông tin tự khai, không bắt buộc.'
                : 'Bạn có thể dùng nhân vật mặc định hoặc chỉnh ngoại hình chibi. Niên khóa và lớp không bắt buộc.'}
          </p>
        </div>

        <div className="setup-grid">
          <aside className="setup-preview-col" aria-label="Xem trước nhân vật và thẻ cộng đồng">
            <div className="setup-avatar-stage">
              <ChibiPreview appearance={appearance} size={118} />
            </div>
            {isGmail ? (
              <div className="setup-id-card">
                <span className="setup-id-banner">{CARD_TITLE}</span>
                <strong className="setup-id-name">{alias ?? 'Thành viên CVP'}</strong>
                <span className="setup-id-meta">{formatClassCohort(cohort, className) || 'Chưa chọn khóa · lớp'}</span>
                <span className="setup-id-role">{roleLabel(role)} · Gmail</span>
                <span className="setup-id-meta">{CARD_NOTICE}</span>
              </div>
            ) : isGuest && (
              <div className="setup-card-options">
                <div className="setup-id-card" role="group" aria-label="Xem trước nội dung PNG">
                  <span className="setup-id-banner">{CARD_TITLE}</span>
                  <strong className="setup-id-name">{guestAlias}</strong>
                  {cardId && <span className="setup-id-meta">Mã trò chơi: {cardId}</span>}
                  {sharedClass && <span className="setup-id-meta">Tự khai: {sharedClass}</span>}
                  <span className="setup-id-meta">{CARD_NOTICE}</span>
                </div>
              </div>
            )}
          </aside>

          <form className="setup-form" onSubmit={onSubmit}>
            {isGmail && authConfig.devGmailLoginEnabled && (
              <p className="dev-auth-banner">
                Chế độ phát triển cục bộ · Chưa gắn Google OAuth Client ID (chỉ dùng thử nghiệm trên máy cục bộ).
              </p>
            )}

            {isGmail && (
              <div className="setup-field">
                <label htmlFor="gmail-email">Địa chỉ Gmail</label>
                <input
                  id="gmail-email"
                  type="email"
                  value={gmailEmail}
                  onChange={e => onGmailEmailChange(e.target.value)}
                  maxLength={120}
                  placeholder="ten.cua.ban@gmail.com"
                  autoComplete="email"
                  required
                />
              </div>
            )}

            <div className="setup-field">
              <label htmlFor={`${mode}-name`}>
                {isGuest ? 'Tên của bạn' : 'Biệt danh hiển thị'} {isGuest && <span>(không bắt buộc)</span>}
              </label>
              <input
                id={`${mode}-name`}
                value={displayName}
                onChange={e => onDisplayNameChange(e.target.value)}
                maxLength={30}
                placeholder="Ví dụ: Mây"
                autoComplete={isGuest ? 'off' : 'nickname'}
                required={!isGuest}
                aria-describedby={isAccount ? 'account-alias-hint' : undefined}
                aria-invalid={isAccount && displayName.length > 0 && !alias ? true : undefined}
              />
              {isAccount && <p id="account-alias-hint" className="form-hint">Chỉ dùng chữ cái, dấu cách, dấu nháy hoặc gạch nối.</p>}
            </div>

            <div className="setup-row-2">
              <div className="setup-field">
                <label htmlFor={`${mode}-cohort`}>Niên khóa</label>
                <select
                  id={`${mode}-cohort`}
                  value={cohort}
                  onChange={e => { setIncludeClass(false); onCohortChange(e.target.value); }}
                >
                  {CVP_COHORTS.map(item => (
                    <option key={item.value || 'none'} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </div>

              <div className="setup-field">
                <label htmlFor={`${mode}-class`}>Lớp chuyên</label>
                <select
                  id={`${mode}-class`}
                  value={className}
                  onChange={e => { setIncludeClass(false); onClassNameChange(e.target.value); }}
                >
                  {CVP_CLASSES.map(item => (
                    <option key={item.value || 'none'} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {isGuest && (
              <div className="setup-card-options" role="group" aria-label="Tùy chọn tải thẻ cộng đồng">
                <label className="setup-card-consent">
                  <input
                    type="checkbox"
                    checked={includeClass}
                    disabled={!availableClass}
                    onChange={event => setIncludeClass(event.target.checked)}
                  />
                  Hiện lớp và khóa trên thẻ
                </label>
                {displayName.trim() && !alias && (
                  <p className="form-hint">Thẻ dùng tên “Người bạn” nếu biệt danh không hợp lệ. Chỉ dùng chữ cái, dấu cách, dấu nháy hoặc gạch nối.</p>
                )}
                <button
                  type="button"
                  className="button button-small button-outline"
                  disabled={!cardId || exportStatus === 'busy'}
                  onClick={() => { if (cardId) void exportCard(cardId); }}
                >
                  {exportStatus === 'busy' ? 'Đang tạo PNG…' : 'Tải thẻ PNG'}
                </button>
                {(!cardId || exportStatus === 'error') && (
                  <p className="form-error" role="alert">Không thể tạo PNG. Bạn vẫn có thể tiếp tục chơi.</p>
                )}
              </div>
            )}

            {!isAccount && <div className="setup-field">
              <span className="setup-group-label">Vai trò</span>
              <div className="setup-pills" role="group" aria-label="Vai trò">
                {PLAYER_ROLES.map(item => (
                  <button
                    key={item.value}
                    type="button"
                    className={`setup-pill ${role === item.value ? 'active' : ''}`}
                    aria-pressed={role === item.value}
                    onClick={() => onRoleChange(item.value)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>}

            <div className="setup-appearance">
              {AVATAR_SELECTS.map(({ layer, label }) => (
                <div className="setup-field" key={layer}>
                  <label htmlFor={`avatar-${layer}`}>{label}</label>
                  <select
                    id={`avatar-${layer}`}
                    value={appearance[layer]}
                    onChange={event => {
                      const option = AVATAR_ASSET_MANIFEST[layer].find(item => item.value === event.target.value);
                      if (option) onAppearanceChange({ [layer]: option.value });
                    }}
                  >
                    {AVATAR_ASSET_MANIFEST[layer].map(option => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>
              ))}
              {appearance.clothing === 'uniform' && (
                <p className="form-hint">Mẫu đồng phục hư cấu, không phải đồng phục chính thức của trường.</p>
              )}

              <div className="setup-swatches-grid">
                <div className="setup-field">
                  <span className="setup-group-label">Màu da</span>
                  <div className="swatch-row" role="group" aria-label="Màu da">
                    {SKIN_SWATCHES.map(swatch => (
                      <button
                        key={swatch.value}
                        type="button"
                        className={`swatch ${appearance.skinColor === swatch.value ? 'active' : ''}`}
                        style={{ backgroundColor: swatch.value }}
                        aria-label={swatch.label}
                        aria-pressed={appearance.skinColor === swatch.value}
                        onClick={() => onAppearanceChange({ skinColor: swatch.value })}
                      />
                    ))}
                  </div>
                </div>

                <div className="setup-field">
                  <span className="setup-group-label">Màu tóc</span>
                  <div className="swatch-row" role="group" aria-label="Màu tóc">
                    {HAIR_SWATCHES.map(swatch => (
                      <button
                        key={swatch.value}
                        type="button"
                        className={`swatch ${appearance.hairColor === swatch.value ? 'active' : ''}`}
                        style={{ backgroundColor: swatch.value }}
                        aria-label={swatch.label}
                        aria-pressed={appearance.hairColor === swatch.value}
                        onClick={() => onAppearanceChange({ hairColor: swatch.value })}
                      />
                    ))}
                  </div>
                </div>

                <div className="setup-field">
                  <span className="setup-group-label">Màu áo nhấn</span>
                  <div className="swatch-row" role="group" aria-label="Màu áo nhấn">
                    {ACCENT_SWATCHES.map(swatch => (
                      <button
                        key={swatch.value}
                        type="button"
                        className={`swatch ${appearance.accentColor === swatch.value ? 'active' : ''}`}
                        style={{ backgroundColor: swatch.value }}
                        aria-label={swatch.label}
                        aria-pressed={appearance.accentColor === swatch.value}
                        onClick={() => onAppearanceChange({ accentColor: swatch.value })}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <p className="form-hint">
              Đừng nhập thông tin nhạy cảm (ngày sinh, số điện thoại, mã học sinh).
            </p>
            {isGmail && gmailError && <p className="form-error" role="alert">{gmailError}</p>}
            {isAccount && accountError && <p className="form-error" role="alert">{accountError}</p>}

            <button className="button" type="submit" disabled={(isGmail && gmailBusy) || (isAccount && (accountBusy || !alias))}>
              {isGmail
                ? (gmailBusy ? 'Đang đăng nhập…' : 'Đăng nhập bằng Gmail →')
                : isAccount ? (accountBusy ? 'Đang lưu…' : 'Lưu hồ sơ') : 'Tiếp tục với tư cách khách →'}
            </button>
          </form>
        </div>

        <p className="dialog-note">
          {isGmail
            ? 'Đăng nhập Gmail không tự động xác minh bạn là học sinh CVP; huy hiệu được admin duyệt thủ công qua Messenger.'
            : isAccount
              ? 'Hồ sơ tài khoản không xác minh tư cách thành viên CVP hoặc độ tuổi.'
              : 'Khách có thể dạo quanh khuôn viên công khai; thông tin khách chỉ lưu cục bộ trên thiết bị này.'}
        </p>
      </div>
    </div>
  );
}
