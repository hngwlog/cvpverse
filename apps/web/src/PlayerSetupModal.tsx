import type { AuthConfigResponse } from '@cvpverse/shared';
import type { FormEvent, RefObject } from 'react';
import {
  ACCENT_SWATCHES,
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

export function ChibiPreview({ appearance, size = 112 }: { appearance: PlayerAppearance; size?: number }) {
  const { gender, skinColor, hairColor, accentColor } = appearance;
  return (
    <svg
      viewBox="0 0 64 76"
      width={size}
      height={Math.round((size * 76) / 64)}
      aria-hidden="true"
      className="chibi-preview-svg"
    >
      {/* Ground shadow */}
      <ellipse cx="32" cy="70" rx="18" ry="4.5" fill="#1b372c" opacity="0.2" />
      {/* Back hair for female style */}
      {gender === 'female' && (
        <path
          d="M14 25 C12 37 14 48 18 50 L46 50 C50 48 52 37 50 25 Z"
          fill={hairColor}
          stroke="#1e2f44"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      )}
      {/* Shoes */}
      <rect x="20" y="61" width="9" height="8" rx="3" fill="#26384d" stroke="#1e2f44" strokeWidth="2" />
      <rect x="35" y="61" width="9" height="8" rx="3" fill="#26384d" stroke="#1e2f44" strokeWidth="2" />
      {/* Torso */}
      <rect x="19" y="40" width="26" height="23" rx="6" fill="#fcfaf2" stroke="#1e2f44" strokeWidth="2.4" />
      <rect x="20.2" y="54" width="23.6" height="8" rx="2" fill="#3b5c80" />
      <path d="M24 41.5 H40 L37 47 H27 Z" fill={accentColor} />
      <circle cx="32" cy="50" r="1.6" fill={accentColor} />
      {/* Arms */}
      <rect x="13.5" y="42" width="6" height="12" rx="3" fill="#fcfaf2" stroke="#1e2f44" strokeWidth="2.2" />
      <rect x="44.5" y="42" width="6" height="12" rx="3" fill="#fcfaf2" stroke="#1e2f44" strokeWidth="2.2" />
      <circle cx="16.5" cy="54" r="2.7" fill={skinColor} stroke="#1e2f44" strokeWidth="1.6" />
      <circle cx="47.5" cy="54" r="2.7" fill={skinColor} stroke="#1e2f44" strokeWidth="1.6" />
      {/* Head */}
      <ellipse cx="32" cy="25" rx="18" ry="16" fill={skinColor} stroke="#1e2f44" strokeWidth="2.6" />
      {/* Hair crown & bangs */}
      <path
        d="M14 23 C14 11 22 7 32 7 C42 7 50 11 50 23 C46 17 41 18 37 15 C34 19 29 19 25 15 C21 19 17 18 14 23 Z"
        fill={hairColor}
        stroke="#1e2f44"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Cute top hair tuft */}
      <path d="M31 7 C31 2 35 2 36 5 C34 6 33 7 31 7 Z" fill={hairColor} stroke="#1e2f44" strokeWidth="1.6" />
      {/* Side locks */}
      {gender === 'female' ? (
        <>
          <rect x="14" y="21" width="4.5" height="16" rx="2" fill={hairColor} />
          <rect x="45.5" y="21" width="4.5" height="16" rx="2" fill={hairColor} />
        </>
      ) : (
        <>
          <rect x="14.5" y="20" width="3.5" height="8" rx="1.5" fill={hairColor} />
          <rect x="46" y="20" width="3.5" height="8" rx="1.5" fill={hairColor} />
        </>
      )}
      {/* Eyes, sparkle, cheeks, smile */}
      <ellipse cx="24.5" cy="27" rx="2.3" ry="3" fill="#1e2f44" />
      <ellipse cx="39.5" cy="27" rx="2.3" ry="3" fill="#1e2f44" />
      <circle cx="23.8" cy="25.8" r="0.9" fill="#ffffff" />
      <circle cx="38.8" cy="25.8" r="0.9" fill="#ffffff" />
      <ellipse cx="20.5" cy="31.5" rx="3" ry="1.8" fill="#f28d96" opacity="0.82" />
      <ellipse cx="43.5" cy="31.5" rx="3" ry="1.8" fill="#f28d96" opacity="0.82" />
      <path d="M29.5 32.5 Q32 35 34.5 32.5" fill="none" stroke="#8a4b48" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

interface PlayerSetupModalProps {
  mode: 'guest' | 'gmail';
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
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function PlayerSetupModal({
  mode,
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
  onClose,
  onSubmit,
}: PlayerSetupModalProps) {
  const isGmail = mode === 'gmail';
  const combinedCohort = formatClassCohort(cohort, className);
  const titleId = isGmail ? 'gmail-dialog-title' : 'dialog-title';
  const descId = isGmail ? 'gmail-dialog-desc' : 'dialog-description';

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
            {isGmail ? 'ĐĂNG NHẬP BẰNG GMAIL · HỒ SƠ CVP' : 'CHẾ ĐỘ KHÁCH · KHÔNG CẦN TÀI KHOẢN'}
          </p>
          <h2 id={titleId}>{isGmail ? 'Tạo hồ sơ & vào bằng Gmail' : 'Thiết lập nhân vật & thông tin'}</h2>
          <p id={descId}>
            {isGmail
              ? 'Email chỉ dùng làm khóa tài khoản và không hiển thị công khai. Chọn biệt danh, khóa/lớp và ngoại hình của bạn.'
              : 'Chọn biệt danh, niên khóa, lớp chuyên và ngoại hình chibi trước khi dạo bước trong khuôn viên CVP.'}
          </p>
        </div>

        <div className="setup-grid">
          <aside className="setup-preview-col" aria-label="Xem trước nhân vật và thẻ cộng đồng">
            <div className="setup-avatar-stage">
              <ChibiPreview appearance={appearance} size={118} />
            </div>
            <div className="setup-id-card">
              <span className="setup-id-banner">THẺ CỘNG ĐỒNG CVPVERSE</span>
              <strong className="setup-id-name">{displayName.trim() || (isGmail ? 'Thành viên CVP' : 'Người bạn')}</strong>
              <span className="setup-id-meta">
                {combinedCohort || 'Chưa chọn khóa · lớp'}
              </span>
              <span className="setup-id-role">
                {roleLabel(role)} · {isGmail ? 'Gmail' : 'Khách'}
              </span>
            </div>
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
              <label htmlFor={isGmail ? 'gmail-name' : 'guest-name'}>
                {isGmail ? 'Biệt danh hiển thị' : 'Tên của bạn'} {!isGmail && <span>(không bắt buộc)</span>}
              </label>
              <input
                id={isGmail ? 'gmail-name' : 'guest-name'}
                value={displayName}
                onChange={e => onDisplayNameChange(e.target.value)}
                maxLength={30}
                placeholder="Ví dụ: Mây"
                autoComplete={isGmail ? 'nickname' : 'off'}
                required={isGmail}
              />
            </div>

            <div className="setup-row-2">
              <div className="setup-field">
                <label htmlFor={isGmail ? 'gmail-cohort' : 'guest-cohort'}>Niên khóa</label>
                <select
                  id={isGmail ? 'gmail-cohort' : 'guest-cohort'}
                  value={cohort}
                  onChange={e => onCohortChange(e.target.value)}
                >
                  {CVP_COHORTS.map(item => (
                    <option key={item.value || 'none'} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </div>

              <div className="setup-field">
                <label htmlFor={isGmail ? 'gmail-class' : 'guest-class'}>Lớp chuyên</label>
                <select
                  id={isGmail ? 'gmail-class' : 'guest-class'}
                  value={className}
                  onChange={e => onClassNameChange(e.target.value)}
                >
                  {CVP_CLASSES.map(item => (
                    <option key={item.value || 'none'} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="setup-field">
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
            </div>

            <div className="setup-appearance">
              <div className="setup-field">
                <span className="setup-group-label">Kiểu nhân vật</span>
                <div className="setup-pills" role="group" aria-label="Kiểu nhân vật">
                  <button
                    type="button"
                    className={`setup-pill ${appearance.gender === 'male' ? 'active' : ''}`}
                    aria-pressed={appearance.gender === 'male'}
                    onClick={() => onAppearanceChange({ gender: 'male' })}
                  >
                    Nam
                  </button>
                  <button
                    type="button"
                    className={`setup-pill ${appearance.gender === 'female' ? 'active' : ''}`}
                    aria-pressed={appearance.gender === 'female'}
                    onClick={() => onAppearanceChange({ gender: 'female' })}
                  >
                    Nữ
                  </button>
                </div>
              </div>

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

            <button className="button" type="submit" disabled={isGmail && gmailBusy}>
              {isGmail
                ? (gmailBusy ? 'Đang đăng nhập…' : 'Đăng nhập bằng Gmail →')
                : 'Tiếp tục với tư cách khách →'}
            </button>
          </form>
        </div>

        <p className="dialog-note">
          {isGmail
            ? 'Đăng nhập Gmail không tự động xác minh bạn là học sinh CVP; huy hiệu được admin duyệt thủ công qua Messenger.'
            : 'Khách có thể dạo quanh khuôn viên công khai; thông tin khách chỉ lưu cục bộ trên thiết bị này.'}
        </p>
      </div>
    </div>
  );
}
