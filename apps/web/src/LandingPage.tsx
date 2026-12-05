import { AUTH_GOOGLE_PATH } from '@cvpverse/shared';
import type { CSSProperties, ReactNode } from 'react';
import { SEASON_THEMES, type SeasonThemeId } from './seasonTheme';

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
  privacyLink?: ReactNode;
  seasonTheme: SeasonThemeId;
  onSeasonChange: (season: SeasonThemeId) => void;
  onEnterPlay: () => void;
  onOpenGuest: () => void;
  onOpenGmail: () => void;
  onNavigateProfile: () => void;
  onNavigateSettings: () => void;
}

const SEASON_PARTICLES = [4, 94, 9, 88, 14, 83, 20, 77, 26, 71].map((left, index) => ({
  id: index,
  left: `${left}%`,
  delay: `${-(index * 2.3)}s`,
  duration: `${13 + (index % 4) * 2}s`,
  size: `${index % 3 === 0 ? 10 : 7}px`,
  alt: index % 2 === 1,
}));

function SeasonParticles({ season }: { season: SeasonThemeId }) {
  return (
    <div className="landing-fx-layer" aria-hidden="true">
      {SEASON_PARTICLES.map(particle => {
        const style: CSSProperties = {
          left: particle.left,
          animationDelay: particle.delay,
          animationDuration: particle.duration,
          fontSize: particle.size,
        };
        return (
          <span
            key={particle.id}
            className={`landing-fx-particle${particle.alt ? ' is-alt' : ''}`}
            style={style}
          >
            {season === 'christmas' ? '❄' : season === 'new-year' ? (particle.alt ? '✿' : '❀') : null}
          </span>
        );
      })}
      {season === 'new-year' && (
        <>
          <span className="landing-firework fw-left" />
          <span className="landing-firework fw-right" />
        </>
      )}
    </div>
  );
}

function CampusSilhouette({ season }: { season: SeasonThemeId }) {
  const orbColor = season === 'christmas' ? '#ffd996' : season === 'new-year' ? '#ffcf5c' : '#f2d282';
  const hillColor = season === 'christmas' ? '#235c50' : season === 'new-year' ? '#a14d43' : '#295f4e';
  const buildingColor = season === 'christmas' ? '#173d59' : season === 'new-year' ? '#7c2d2a' : '#163a5f';
  const treeColor = season === 'christmas' ? '#1f6452' : season === 'new-year' ? '#d96b7e' : '#2f6f5b';

  return (
    <svg className="landing-silhouette" viewBox="0 0 360 88" aria-hidden="true">
      <circle cx="306" cy="24" r="14" fill={orbColor} opacity="0.9" />
      <path d="M0 72 Q90 54 180 68 T360 62 L360 88 L0 88 Z" fill={hillColor} opacity="0.32" />
      <g fill={buildingColor} opacity="0.22">
        <rect x="24" y="42" width="76" height="32" rx="2" />
        <rect x="20" y="36" width="84" height="7" rx="2" />
        <path d="M100 50 Q142 38 184 50 L184 62 Q142 52 100 62 Z" />
        <rect x="182" y="38" width="78" height="36" rx="2" />
        <path d="M176 39 L221 20 L266 39 Z" />
      </g>
      <g fill={treeColor} opacity="0.42">
        <circle cx="294" cy="64" r="14" />
        <circle cx="314" cy="68" r="11" />
        <circle cx="14" cy="68" r="12" />
      </g>
      <path d="M0 74 L360 74 L360 88 L0 88 Z" fill={treeColor} opacity="0.26" />
      {season === 'christmas' && (
        <g data-season-decor="christmas">
          {[48, 319].map(x => (
            <g key={x} transform={`translate(${x} 72)`}>
              <path d="M-3 0V8H3V0" fill="#936244" />
              <path d="M0-49 13-28H8L19-12H13L24 2H-24L-13-12H-19L-8-28H-13Z" fill="#246451" />
              <path d="M0-55 2-51 7-50 3-47 4-42 0-45-4-42-3-47-7-50-2-51Z" fill="#e8ad42" />
              <circle cx="-7" cy="-17" r="2.5" fill="#ffd480" />
              <circle cx="8" cy="-9" r="3" fill="#d95050" />
              <circle cx="4" cy="-28" r="2.5" fill="#f1c45e" />
            </g>
          ))}
        </g>
      )}
      {season === 'new-year' && (
        <g data-season-decor="new-year">
          {[46, 314].map((x, index) => (
            <g key={x} transform={`translate(${x} 57)`}>
              <path d="M-18 23Q-12 2-23-13M-14 13Q-5 5-5-9M-17 6-29-1" fill="none" stroke="#8b5945" strokeWidth="2" />
              <g fill={index === 0 ? '#ce6887' : '#dc9b28'}>
                <circle cx="-23" cy="-13" r="5" /><circle cx="-5" cy="-9" r="5" /><circle cx="-29" cy="-1" r="4" />
              </g>
              <path d="M10-31v8m0 24v8" stroke="#b18332" strokeWidth="2" />
              <ellipse cx="10" cy="-11" rx="12" ry="13" fill="#bf403d" />
              <ellipse cx="10" cy="-11" rx="6" ry="13" fill="none" stroke="#e88958" />
              <path d="M5-24h10M5 2h10" stroke="#e3a83d" strokeWidth="3" />
            </g>
          ))}
        </g>
      )}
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
  privacyLink,
  seasonTheme,
  onSeasonChange,
  onEnterPlay,
  onOpenGuest,
  onOpenGmail,
  onNavigateProfile,
  onNavigateSettings,
}: LandingPageProps) {
  const guestIsPrimary = !signedIn && !googleEnabled && !fixtureEnabled;

  return (
    <section className="landing-simple" data-season={seasonTheme} aria-label="Chào mừng về nhà, CVP">
      <SeasonParticles season={seasonTheme} />

      <div className="landing-season-bar" role="group" aria-label="Chọn hiệu ứng mùa và lễ hội">
        {SEASON_THEMES.map(theme => (
          <button
            key={theme.id}
            type="button"
            className={`season-pill${seasonTheme === theme.id ? ' active' : ''}`}
            aria-pressed={seasonTheme === theme.id}
            title={theme.description}
            onClick={() => onSeasonChange(theme.id)}
          >
            <span aria-hidden="true">{theme.icon}</span> {theme.label}
          </button>
        ))}
      </div>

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
          <CampusSilhouette season={seasonTheme} />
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
        {privacyLink}
      </footer>
    </section>
  );
}
