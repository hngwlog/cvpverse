import { AUTH_GOOGLE_PATH } from '@cvpverse/shared';
import type { ReactNode } from 'react';

interface LandingPageProps {
  emblem: ReactNode;
  googleIcon: ReactNode;
  guestIcon: ReactNode;
  oauthResult: string | null;
  signedIn: boolean;
  googleEnabled: boolean;
  googleSignedIn: boolean;
  fixtureEnabled: boolean;
  verified: boolean;
  hasEntryIdentity: boolean;
  activeBaseName: string;
  connectionReady: boolean;
  connectionMessage: string;
  onEnterPlay: () => void;
  onOpenGuest: () => void;
  onOpenGmail: () => void;
  onNavigateProfile: () => void;
  onNavigateSettings: () => void;
}

function CampusSilhouette() {
  return (
    <svg className="landing-silhouette" viewBox="0 0 360 88" aria-hidden="true">
      <circle cx="306" cy="24" r="14" fill="#f2d282" opacity="0.88" />
      <path d="M0 72 Q90 54 180 68 T360 62 L360 88 L0 88 Z" fill="#295f4e" opacity="0.35" />
      <g fill="#163a5f" opacity="0.22">
        <rect x="24" y="42" width="76" height="32" rx="2" />
        <rect x="20" y="36" width="84" height="7" rx="2" />
        <path d="M100 50 Q142 38 184 50 L184 62 Q142 52 100 62 Z" />
        <rect x="182" y="38" width="78" height="36" rx="2" />
        <path d="M176 39 L221 20 L266 39 Z" />
      </g>
      <g fill="#2f6f5b" opacity="0.4">
        <circle cx="294" cy="64" r="14" />
        <circle cx="314" cy="68" r="11" />
        <circle cx="14" cy="68" r="12" />
      </g>
      <path d="M0 74 L360 74 L360 88 L0 88 Z" fill="#2f6f5b" opacity="0.28" />
    </svg>
  );
}

export function LandingPage({
  emblem,
  googleIcon,
  guestIcon,
  oauthResult,
  signedIn,
  googleEnabled,
  googleSignedIn,
  fixtureEnabled,
  verified,
  hasEntryIdentity,
  activeBaseName,
  connectionReady,
  connectionMessage,
  onEnterPlay,
  onOpenGuest,
  onOpenGmail,
  onNavigateProfile,
  onNavigateSettings,
}: LandingPageProps) {
  const guestIsPrimary = !signedIn && !googleEnabled && !fixtureEnabled;

  return (
    <section className="landing-simple" aria-label="Chào mừng về nhà, CVP">
      <div className="landing-sheet">
        <div className="landing-sheet-brand">
          <p className="landing-eyebrow">KHÔNG GIAN 2D CỘNG ĐỒNG CVP</p>
          <div className="landing-brand-center">
            {emblem}
            <h1>
              Chào mừng về nhà, <em>CVP!</em>
            </h1>
            <p className="landing-subtitle">Dù đi đâu, CVP vẫn là nhà.</p>
          </div>
          <CampusSilhouette />
        </div>

        <div className="landing-sheet-entry">
          <div className="landing-entry-body">
            <p className="landing-entry-label">BẮT ĐẦU HÀNH TRÌNH</p>
            <p className="landing-entry-hint">
              Chọn cách vào khuôn viên 2D lấy cảm hứng từ THPT Chuyên Vĩnh Phúc.
            </p>

            {oauthResult === 'error' && (
              <p className="form-error" role="alert">
                Không thể đăng nhập bằng Google. Bạn có thể thử lại hoặc tiếp tục với Chế độ Khách.
              </p>
            )}

            {signedIn && (
              <div className="landing-signed-in">
                <span>
                  Xin chào, <strong>{activeBaseName}</strong>
                  {verified && <strong className="hud-verified-badge">✓ CVP</strong>}
                </span>
                <button type="button" className="button button-small" onClick={onEnterPlay}>
                  Vào khuôn viên →
                </button>
              </div>
            )}

            <div className="landing-options">
              {!signedIn && googleEnabled && (
                <a className="landing-option landing-option-primary" href={AUTH_GOOGLE_PATH}>
                  {googleIcon}
                  <span className="option-copy">
                    <strong>Đăng nhập bằng Google</strong>
                    <small>Lưu hồ sơ riêng tư qua các thiết bị.</small>
                  </span>
                  <span className="option-arrow" aria-hidden="true">→</span>
                </a>
              )}

              {!signedIn && !googleEnabled && fixtureEnabled && (
                <button type="button" className="landing-option landing-option-primary" onClick={onOpenGmail}>
                  {googleIcon}
                  <span className="option-copy">
                    <strong>Đăng nhập bằng Gmail</strong>
                    <small>Chỉ dùng dữ liệu giả để kiểm thử.</small>
                  </span>
                  <span className="option-arrow" aria-hidden="true">→</span>
                </button>
              )}

              {!googleSignedIn && (
                <button
                  type="button"
                  className={`landing-option${guestIsPrimary ? ' landing-option-primary' : ''}`}
                  onClick={onOpenGuest}
                >
                  {guestIcon}
                  <span className="option-copy">
                    <strong>Vào nhanh bằng Chế độ Khách</strong>
                    <small>Không cần tài khoản · Dạo bước khám phá khuôn viên ngay.</small>
                  </span>
                  <span className="option-arrow" aria-hidden="true">→</span>
                </button>
              )}
            </div>
          </div>

          <nav aria-label="Điều hướng chính" className="landing-nav">
            <button type="button" onClick={() => (hasEntryIdentity ? onEnterPlay() : onOpenGuest())}>Khám phá</button>
            <button type="button" onClick={onNavigateProfile}>Hồ sơ</button>
            <button type="button" onClick={onNavigateSettings}>Cài đặt</button>
          </nav>
        </div>
      </div>

      <footer className="landing-meta">
        <div className="landing-status" aria-label="Trạng thái ứng dụng">
          <span><span className="dot ready" />Giao diện đã sẵn sàng.</span>
          <span role="status">
            <span className={`dot ${connectionReady ? 'ready' : ''}`} />
            {connectionMessage}
          </span>
        </div>
        <p className="landing-independent">
          CVPverse là dự án độc lập do cộng đồng thực hiện, không phải sản phẩm chính thức của nhà trường.
        </p>
      </footer>
    </section>
  );
}
