import {
  HEALTH_PATH,
  isHealthResponse,
  type AuthConfigResponse,
  type UserProfileSummary,
} from '@cvpverse/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_AUTH_CONFIG,
  fetchAuthConfig,
  fetchSession,
  loginWithGmail,
  logoutSession,
} from './api';
import { CampusOverview } from './CampusOverview';
import { GameViewport, type GameViewportHandle } from './GameViewport';
import { getRoomDefinition, type RoomDefinition } from './game/rooms';
import { ChibiPreview, PlayerSetupModal } from './PlayerSetupModal';
import { readOrCreateCardId } from './communityCard';
import {
  formatClassCohort,
  formatShortClassTag,
  parseClassCohort,
  readStoredGuestProfile,
  roleLabel,
  saveStoredGuestProfile,
  type GuestProfile,
  type PlayerAppearance,
  type PlayerRole,
} from './playerProfile';
import { VerificationSection } from './VerificationSection';

type ConnectionState = 'checking' | 'connected' | 'unavailable' | 'invalid';
type View = 'home' | 'play' | 'profile' | 'settings';
type EntryDialog = 'guest' | 'gmail' | null;

const messages: Record<ConnectionState, string> = {
  checking: 'Đang kiểm tra kết nối máy chủ…',
  connected: 'Máy chủ đã kết nối.',
  unavailable: 'Chưa kết nối được máy chủ.',
  invalid: 'Máy chủ trả về dữ liệu không hợp lệ.',
};

function readPreference(key: string): boolean {
  try { return localStorage.getItem(key) === 'true'; } catch { return false; }
}

function Brand() {
  return <span className="brand"><span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M5 19 20 7l15 12v14H5z" fill="none" stroke="currentColor" strokeWidth="3"/><path d="M15 33V22h10v11M10 13V7h6" fill="none" stroke="currentColor" strokeWidth="3"/><path d="M18 15h4v4h-4z" fill="currentColor"/></svg></span><span>CVP<span>verse</span><small>THE WORLD WE BELONG TO</small></span></span>;
}

const customLogoModules = import.meta.glob<string>(
  './assets/custom-logo/*.{png,svg,webp,jpg,jpeg}',
  { eager: true, import: 'default' },
);
const CUSTOM_LOGO_URL = Object.values(customLogoModules)[0] ?? null;

function CvpEmblem() {
  if (CUSTOM_LOGO_URL) {
    return (
      <div className="landing-emblem landing-emblem-custom" role="img" aria-label="Biểu trưng cộng đồng CVPverse">
        <img src={CUSTOM_LOGO_URL} alt="" />
      </div>
    );
  }
  return (
    <div className="landing-emblem" role="img" aria-label="Biểu trưng cộng đồng CVPverse">
      <svg viewBox="0 0 96 96" width="76" height="76" aria-hidden="true">
        <defs>
          <linearGradient id="cvpRingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1b4370" />
            <stop offset="100%" stopColor="#2c638c" />
          </linearGradient>
        </defs>
        <circle cx="48" cy="48" r="45" fill="url(#cvpRingGrad)" />
        <circle cx="48" cy="48" r="39" fill="#fffdf6" stroke="#e3bc72" strokeWidth="2.5" />
        <circle cx="48" cy="48" r="34.5" fill="none" stroke="#d4e2db" strokeWidth="1" strokeDasharray="3 3" />
        <path d="M48 18 50.4 23.2 56 23.9 51.9 27.8 53 33.4 48 30.6 43 33.4 44.1 27.8 40 23.9 45.6 23.2Z" fill="#e3bc72" />
        <text x="48" y="57" textAnchor="middle" fill="#1b3e66" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="800" fontSize="24" letterSpacing="1">CVP</text>
        <path d="M27 64 Q48 70 69 64" fill="none" stroke="#5f9178" strokeWidth="2.4" strokeLinecap="round" />
        <text x="48" y="75.5" textAnchor="middle" fill="#4f7c69" fontFamily="system-ui, sans-serif" fontWeight="800" fontSize="7.4" letterSpacing="2.2">VERSE</text>
      </svg>
    </div>
  );
}

function GmailIcon() {
  return (
    <span className="option-icon option-icon-gmail" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20">
        <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.47 0-.72-.07-1.41-.19-2.03H12z" />
        <path fill="#34A853" d="M6.53 14.32l-.74.57-2.63 2.05C4.83 20.25 8.15 22.5 12 22.5c2.97 0 5.46-.98 7.28-2.66l-3.3-2.56c-.98.66-2.23 1.06-3.98 1.06-3.06 0-5.66-2.06-6.59-4.84l.12.82z" />
        <path fill="#FBBC05" d="M3.16 7.06C2.42 8.53 2 10.21 2 12s.42 3.47 1.16 4.94l3.37-2.62c-.2-.6-.32-1.24-.32-1.91s.12-1.31.32-1.91L3.16 7.06z" />
        <path fill="#4285F4" d="M12 5.66c1.62 0 3.07.56 4.21 1.65l3.15-3.15C17.45 2.38 14.97 1.5 12 1.5 8.15 1.5 4.83 3.75 3.16 7.06l3.37 2.62C7.46 6.9 9.06 5.66 12 5.66z" />
      </svg>
    </span>
  );
}

function GuestIcon() {
  return (
    <span className="option-icon option-icon-guest" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="4" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </svg>
    </span>
  );
}

export function App() {
  const [connection, setConnection] = useState<ConnectionState>('checking');
  const [view, setView] = useState<View>('home');
  const requestedMap = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('map') : null;
  const activeMap = requestedMap === 'demo' || requestedMap === 'campus-asset-test' ? requestedMap : 'campus-cvp';
  const campusPreview = activeMap === 'campus-cvp';
  const [guestProfile, setGuestProfile] = useState<GuestProfile>(() => readStoredGuestProfile());
  const [cardId, setCardId] = useState<string>();
  const [guestEntered, setGuestEntered] = useState(() => Boolean(readStoredGuestProfile().displayName));
  const [draftName, setDraftName] = useState('');
  const [draftCohort, setDraftCohort] = useState('');
  const [draftClassName, setDraftClassName] = useState('');
  const [draftRole, setDraftRole] = useState<PlayerRole>('student');
  const [draftAppearance, setDraftAppearance] = useState<PlayerAppearance>(() => readStoredGuestProfile().appearance);
  const [account, setAccount] = useState<UserProfileSummary | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse>(DEFAULT_AUTH_CONFIG);
  const [dialog, setDialog] = useState<EntryDialog>(null);
  const [gmailEmail, setGmailEmail] = useState('');
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [gmailBusy, setGmailBusy] = useState(false);

  const [gamePanel, setGamePanel] = useState<'help' | 'settings' | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomDefinition>(() => getRoomDefinition(activeMap));
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const gameShellRef = useRef<HTMLElement>(null);
  const gameViewportRef = useRef<GameViewportHandle>(null);
  const gamePanelRef = useRef<HTMLDivElement>(null);
  const gameOpenerRef = useRef<HTMLElement | null>(null);
  const [sound, setSound] = useState(() => readPreference('cvp-sound'));
  const [reducedMotion, setReducedMotion] = useState(() => readPreference('cvp-reduced-motion'));
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const handleRoomChange = useCallback((room: RoomDefinition) => { setActiveRoom(room); }, []);

  const guestClassCohort = formatClassCohort(guestProfile.cohort, guestProfile.className);
  const activeClassCohort = account?.classCohort || guestClassCohort;
  const activeShortTag = formatShortClassTag(activeClassCohort);
  const activeBaseName = account?.displayName || guestProfile.displayName || 'Người bạn';
  const accountEnabled = authConfig.devGmailLoginEnabled;
  const hasEntryIdentity = Boolean(account || guestEntered);

  useEffect(() => {
    const controller = new AbortController();
    async function checkHealth() {
      try {
        const response = await fetch(HEALTH_PATH, { signal: controller.signal });
        if (!response.ok) { if (!controller.signal.aborted) setConnection('unavailable'); return; }
        let data: unknown;
        try { data = await response.json(); } catch { if (!controller.signal.aborted) setConnection('invalid'); return; }
        if (!controller.signal.aborted) setConnection(isHealthResponse(data) ? 'connected' : 'invalid');
      } catch { if (!controller.signal.aborted) setConnection('unavailable'); }
    }
    async function hydrateAuth() {
      const [cfg, user] = await Promise.all([
        fetchAuthConfig(controller.signal),
        fetchSession(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setAuthConfig(cfg);
      if (cfg.devGmailLoginEnabled && user) setAccount(user);
    }
    void checkHealth();
    void hydrateAuth();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    try { localStorage.setItem('cvp-sound', String(sound)); localStorage.setItem('cvp-reduced-motion', String(reducedMotion)); } catch { /* Storage is optional. */ }
  }, [sound, reducedMotion]);

  useEffect(() => {
    if (!dialog) return;
    const node = dialogRef.current;
    node?.querySelector<HTMLInputElement>('form input')?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { setDialog(null); return; }
      if (event.key !== 'Tab' || !node) return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)'));
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); openerRef.current?.focus(); };
  }, [dialog]);

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === gameShellRef.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  useEffect(() => {
    if (!gamePanel) return;
    const node = gamePanelRef.current;
    node?.querySelector<HTMLElement>('button, input')?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); setGamePanel(null); return; }
      if (event.key !== 'Tab' || !node) return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)'));
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); gameOpenerRef.current?.focus(); };
  }, [gamePanel]);

  function openGamePanel(panel: 'help' | 'settings') {
    gameOpenerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setGamePanel(panel);
  }

  async function toggleFullscreen() {
    try {
      setFullscreenError(false);
      if (document.fullscreenElement === gameShellRef.current) await document.exitFullscreen();
      else if (gameShellRef.current?.requestFullscreen) await gameShellRef.current.requestFullscreen();
      else setFullscreenError(true);
    } catch { setFullscreenError(true); }
  }

  function openGuest() {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDraftName(guestProfile.displayName);
    setDraftCohort(guestProfile.cohort);
    setDraftClassName(guestProfile.className);
    setDraftRole(guestProfile.role);
    setDraftAppearance(guestProfile.appearance);
    if (!cardId) setCardId(readOrCreateCardId());
    setDialog('guest');
  }

  function openGmail() {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setGmailError(null);
    setDraftName(account?.displayName || guestProfile.displayName || '');
    const parsed = parseClassCohort(account?.classCohort || guestClassCohort);
    setDraftCohort(parsed.cohort);
    setDraftClassName(parsed.className);
    setDraftRole(guestProfile.role);
    setDraftAppearance(guestProfile.appearance);
    setDialog('gmail');
  }

  function enterGuest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextProfile: GuestProfile = {
      displayName: draftName.trim() || 'Người bạn',
      cohort: draftCohort,
      className: draftClassName,
      role: draftRole,
      appearance: draftAppearance,
    };
    setGuestProfile(nextProfile);
    setGuestEntered(true);
    saveStoredGuestProfile(nextProfile);
    setDialog(null);
    setView('play');
  }

  async function enterGmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGmailError(null);
    setGmailBusy(true);
    try {
      const combinedCohort = formatClassCohort(draftCohort, draftClassName);
      const user = await loginWithGmail({
        email: gmailEmail.trim(),
        displayName: draftName.trim() || 'Thành viên CVP',
        classCohort: combinedCohort || undefined,
      });
      const updatedLocal: GuestProfile = {
        displayName: user.displayName,
        cohort: draftCohort,
        className: draftClassName,
        role: draftRole,
        appearance: draftAppearance,
      };
      setGuestProfile(updatedLocal);
      saveStoredGuestProfile(updatedLocal);
      setAccount(user);
      setDialog(null);
      setView('profile');
    } catch (err) {
      setGmailError(err instanceof Error ? err.message : 'Không thể đăng nhập bằng Gmail.');
    } finally {
      setGmailBusy(false);
    }
  }

  async function handleLogout() {
    try { await logoutSession(); } catch { /* Ignore offline logout errors. */ }
    setAccount(null);
  }

  async function refreshSession() {
    const user = await fetchSession();
    setAccount(user);
  }

  function navigate(next: View) { setView(next); window.scrollTo(0, 0); }

  return <div className={`app ${reducedMotion ? 'reduce-motion' : ''}`}>
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    {view !== 'play' && view !== 'home' && <header className="site-header"><div className="header-inner">
      <button className="brand-button" onClick={() => navigate('home')} aria-label="CVPverse - Trang chủ"><Brand /></button>
      <nav aria-label="Điều hướng chính" className="main-nav">
        <button onClick={() => navigate('home')}>Trang chủ</button>
        <button onClick={() => hasEntryIdentity ? navigate('play') : openGuest()}>Khám phá</button>
        <button aria-current={view === 'profile' ? 'page' : undefined} onClick={() => navigate('profile')}>Hồ sơ</button>
        <button aria-current={view === 'settings' ? 'page' : undefined} onClick={() => navigate('settings')}>Cài đặt</button>
      </nav>
      <div className="header-actions">
        {!account && accountEnabled && (
          <button className="button button-small button-outline" onClick={openGmail}>Gmail</button>
        )}
        <button className="button button-small header-cta" onClick={() => hasEntryIdentity ? navigate('play') : openGuest()}>
          {hasEntryIdentity ? 'Vào thế giới' : 'Bắt đầu'} <span aria-hidden="true">↗</span>
        </button>
      </div>
    </div></header>}

    <main id="main" tabIndex={-1}>
      {view === 'home' && <section className="landing-stage" aria-label="Chào mừng về nhà, CVP">
        <div className="landing-card">
          <div className="landing-banner">KHÔNG GIAN 2D CỘNG ĐỒNG CVP</div>
          <div className="landing-body">
            <CvpEmblem />
            <h1>Chào mừng về nhà, CVP!</h1>
            <p className="landing-subtitle">
              Dù đi đâu, CVP vẫn là nhà.
            </p>

            {account && (
              <div className="landing-signed-in">
                <span>
                  Xin chào, <strong>{account.displayName}</strong>
                  {account.verificationStatus === 'verified' && <strong className="hud-verified-badge">✓ CVP</strong>}
                </span>
                <button type="button" className="button button-small" onClick={() => navigate('play')}>
                  Vào khuôn viên →
                </button>
              </div>
            )}

            <div className="landing-options">
              {accountEnabled && <button type="button" className="landing-option landing-option-primary" onClick={openGmail}>
                <GmailIcon />
                <span className="option-copy">
                  <strong>Đăng nhập bằng Gmail</strong>
                  <small>Chỉ dùng dữ liệu giả để kiểm thử.</small>
                </span>
                <span className="option-arrow" aria-hidden="true">→</span>
              </button>}

              <button type="button" className="landing-option" onClick={openGuest}>
                <GuestIcon />
                <span className="option-copy">
                  <strong>Vào nhanh bằng Chế độ Khách</strong>
                  <small>Không cần tài khoản · Dạo bước khám phá khuôn viên ngay.</small>
                </span>
                <span className="option-arrow" aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <nav aria-label="Điều hướng chính" className="landing-nav">
            <button type="button" onClick={() => hasEntryIdentity ? navigate('play') : openGuest()}>Khám phá</button>
            <button type="button" onClick={() => navigate('profile')}>Hồ sơ</button>
            <button type="button" onClick={() => navigate('settings')}>Cài đặt</button>
          </nav>
        </div>

        <footer className="landing-meta">
          <div className="landing-status" aria-label="Trạng thái ứng dụng">
            <span><span className="dot ready" />Giao diện đã sẵn sàng.</span>
            <span role="status"><span className={`dot ${connection === 'connected' ? 'ready' : ''}`} />{messages[connection]}</span>
          </div>
          <p className="landing-independent">
            CVPverse là dự án độc lập do cộng đồng thực hiện, không phải sản phẩm chính thức của nhà trường.
          </p>
        </footer>
      </section>}

      {view === 'play' && <section className="immersive-game" ref={gameShellRef} aria-label="Thế giới thử nghiệm">
        <GameViewport
          active={!dialog && !gamePanel}
          reducedMotion={reducedMotion}
          mapId={activeMap}
          guestName={activeBaseName}
          cohortTag={activeShortTag || undefined}
          roleLabel={account ? 'Thành viên CVP' : guestProfile.role === 'alumni' ? 'Cựu học sinh' : guestProfile.role === 'visitor' ? 'Khách tham quan' : 'Học sinh CVP'}
          isSignedIn={Boolean(account)}
          playerAppearance={guestProfile.appearance}
          onRoomChange={handleRoomChange}
          viewportRef={gameViewportRef}
        >
          <div className="immersive-identity">
            <span className="hud-dot" aria-hidden="true" />
            <span>
              {account ? account.displayName : `Khách: ${guestProfile.displayName || 'Người bạn'}`}
              {activeShortTag && <em className="hud-cohort-tag"> · {activeShortTag}</em>}
              {account?.verificationStatus === 'verified' && <strong className="hud-verified-badge" aria-label="Đã xác thực CVP"> ✓ CVP</strong>}
            </span>
          </div>
          <nav aria-label="Điều khiển trò chơi" className="game-actions">
            <button type="button" onClick={() => openGamePanel('help')}>Hướng dẫn</button>
            <button type="button" onClick={() => openGamePanel('settings')}>Cài đặt</button>
            <button type="button" onClick={() => void toggleFullscreen()}>{fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}</button>
            <button type="button" onClick={() => { if (document.fullscreenElement === gameShellRef.current) void document.exitFullscreen(); navigate('home'); }}>Về trang chủ</button>
          </nav>
        </GameViewport>
        <p className="game-disclosure">{activeRoom.genericLabel}</p>
        <p id="game-instructions" className="game-instructions">WASD / Click · E tương tác · F đỗ xe</p>
        {fullscreenError && <p className="fullscreen-note" role="status">Trình duyệt không hỗ trợ toàn màn hình; bạn vẫn có thể chơi trong cửa sổ.</p>}
        {gamePanel && <div className="game-panel-backdrop"><div className="game-panel" ref={gamePanelRef} role="dialog" aria-modal="true" aria-labelledby="game-panel-title">
          <button className="close" type="button" onClick={() => setGamePanel(null)} aria-label="Đóng">×</button>
          {gamePanel === 'help' ? <>
            <h2 id="game-panel-title">Cùng dạo bước</h2>
            <p>Dùng <strong>WASD / phím mũi tên</strong> hoặc <strong>click chuột trực tiếp trên bản đồ</strong> để di chuyển, bấm <strong>E</strong> khi đứng gần cửa phòng, ghế ngồi hoặc xe trong hầm để lên lái (bấm <strong>F</strong> để đỗ xe).</p>
            {campusPreview ? <>
              <div className="quick-rooms" aria-label="Đi nhanh tới không gian trong nhà">
                <span className="quick-rooms-label">Không gian trong nhà (mô phỏng):</span>
                <div className="quick-rooms-row">
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-lobby', 'from-campus', { floor: 1 }); setGamePanel(null); }}>Đại sảnh chính</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-garage', 'from-campus'); setGamePanel(null); }}>Hầm để xe B1 (Lái xe)</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-corridor', 'zone-lab', { floor: 1 }); setGamePanel(null); }}>Khu Phòng Thí nghiệm (Trái)</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-corridor', 'wing-1', { floor: 1 }); setGamePanel(null); }}>4 Dãy Phòng học (A1–A15)</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-classroom', 'from-corridor', { floor: 1, slot: 1, doorId: 'door-a1' }); setGamePanel(null); }}>Phòng học 12A1</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-computer-lab', 'from-corridor', { floor: 2, doorId: 'door-bridge-it' }); setGamePanel(null); }}>Phòng Tin học (Nối 3–4)</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-library', 'from-lobby', { floor: 2 }); setGamePanel(null); }}>Thư viện Cầu nối</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-dorm-corridor', 'bldg-c1', { dormFloor: 1 }); setGamePanel(null); }}>Ký túc xá C1–C4</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-community', 'from-campus'); setGamePanel(null); }}>Nhà ăn mặt kính</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-sports-hall', 'from-campus'); setGamePanel(null); }}>Nhà đa năng</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-pool', 'from-campus'); setGamePanel(null); }}>Bể bơi trong nhà</button>
                  {activeRoom.kind !== 'exterior' && (
                    <button type="button" className="setup-pill active" onClick={() => { gameViewportRef.current?.enterRoom('campus-cvp', activeRoom.defaultExitSpawn ?? 'default'); setGamePanel(null); }}>Ra sân trường</button>
                  )}
                </div>
              </div>
              <p>Vị trí tương đối tham chiếu ảnh bàn giao công khai. Tỷ lệ, số bậc và lối đi được cách điệu cho bản đồ 2D; hiện trạng chưa xác minh.</p>
              <CampusOverview />
            </> : <p>Đây là không gian hư cấu để thử nghiệm, không mô tả khuôn viên CVP.</p>}
          </> : <><h2 id="game-panel-title">Cài đặt</h2><label className="setting"><span><strong>Âm thanh</strong><small>Âm thanh sẽ có trong phiên bản sau.</small></span><input type="checkbox" role="switch" checked={sound} onChange={e => setSound(e.target.checked)} /></label><label className="setting"><span><strong>Giảm chuyển động</strong><small>Hạn chế chuyển động trong giao diện.</small></span><input type="checkbox" role="switch" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} /></label><p className="setting-note">Lựa chọn được lưu trên thiết bị này, nếu trình duyệt cho phép.</p></>}
        </div></div>}
      </section>}

      {view === 'profile' && <section className="page-width inner-page narrow">
        <p className="eyebrow">MỘT CHÚT VỀ BẠN</p>
        <h1>Góc <em>của mình.</em></h1>
        <p className="lead">Quản lý nhân vật, niên khóa và lớp chuyên.</p>

        <div className="panel profile-panel">
          <div className="avatar avatar-chibi" aria-hidden="true">
            <ChibiPreview appearance={guestProfile.appearance} size={78} />
          </div>
          <div className="profile-meta">
            <div className="profile-badges">
              <span className="badge">{account ? 'TÀI KHOẢN GMAIL' : 'KHÁCH GHÉ THĂM'}</span>
              <span className="badge">{roleLabel(guestProfile.role).toUpperCase()}</span>
              {account?.verificationStatus === 'verified' && (
                <span className="badge status-verified">✓ {account.badgeLabel ?? 'CVP đã xác thực'}</span>
              )}
            </div>
            <h2>{account ? account.displayName : (guestProfile.displayName || 'Người bạn mới')}</h2>
            {account ? (
              <p>
                {activeClassCohort ? `Khóa / Lớp: ${activeClassCohort} · ` : ''}
                Email đăng nhập được giữ kín và không hiển thị công khai.
              </p>
            ) : (
              <p>
                {activeClassCohort ? `Khóa / Lớp: ${activeClassCohort} · ` : ''}
                {guestEntered ? 'Thông tin khách và ngoại hình nhân vật được lưu cục bộ trên thiết bị này.' : 'Bạn có thể khám phá khuôn viên mà không cần tài khoản.'}
              </p>
            )}
            <div className="profile-actions">
              {account ? (
                <>
                  <button className="button button-small" onClick={() => navigate('play')}>Vào khuôn viên →</button>
                  <button className="button button-small button-outline" onClick={openGuest}>Chỉnh nhân vật</button>
                  <button className="button button-small button-outline" onClick={() => void handleLogout()}>Đăng xuất</button>
                </>
              ) : (
                <>
                  {accountEnabled && <button className="button button-small" onClick={openGmail}>Đăng nhập bằng Gmail →</button>}
                  <button className="button button-small button-outline" onClick={openGuest}>{guestEntered ? 'Chỉnh thông tin & nhân vật' : 'Thiết lập nhân vật khách'}</button>
                </>
              )}
            </div>
          </div>
        </div>

        {accountEnabled && <VerificationSection
          account={account}
          authConfig={authConfig}
          onAccountUpdate={setAccount}
          onOpenGmail={openGmail}
          onRefreshSession={refreshSession}
        />}
      </section>}

      {view === 'settings' && <section className="page-width inner-page narrow"><p className="eyebrow">THEO CÁCH CỦA BẠN</p><h1>Cài <em>đặt.</em></h1><p className="lead">Điều chỉnh trải nghiệm cho thoải mái hơn.</p><div className="panel settings-panel"><h2>Trải nghiệm</h2><label className="setting"><span><strong>Âm thanh</strong><small>Lưu lựa chọn của bạn; âm thanh sẽ có trong phiên bản sau.</small></span><input type="checkbox" role="switch" checked={sound} onChange={e => setSound(e.target.checked)} /></label><label className="setting"><span><strong>Giảm chuyển động</strong><small>Hạn chế chuyển động trong giao diện.</small></span><input type="checkbox" role="switch" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} /></label><p className="setting-note">Các lựa chọn được lưu trên thiết bị này, nếu trình duyệt cho phép.</p></div></section>}
    </main>

    {view !== 'play' && view !== 'home' && <footer className="site-footer"><div className="page-width footer-inner"><div><Brand /><p>Dù đi đâu, CVP vẫn là nhà.</p></div><div className="footer-status" aria-label="Trạng thái ứng dụng"><p><span className="dot ready" />Giao diện đã sẵn sàng.</p><p role="status"><span className={`dot ${connection === 'connected' ? 'ready' : ''}`} />{messages[connection]}</p></div><p className="independent">CVPverse là dự án độc lập do cộng đồng thực hiện, không phải sản phẩm chính thức của nhà trường.</p></div></footer>}

    {dialog && (
      <PlayerSetupModal
        mode={dialog}
        cardId={cardId}
        dialogRef={dialogRef}
        authConfig={authConfig}
        displayName={draftName}
        onDisplayNameChange={setDraftName}
        cohort={draftCohort}
        onCohortChange={setDraftCohort}
        className={draftClassName}
        onClassNameChange={setDraftClassName}
        role={draftRole}
        onRoleChange={setDraftRole}
        appearance={draftAppearance}
        onAppearanceChange={patch => setDraftAppearance(prev => ({ ...prev, ...patch }))}
        gmailEmail={gmailEmail}
        onGmailEmailChange={setGmailEmail}
        gmailError={gmailError}
        gmailBusy={gmailBusy}
        onClose={() => setDialog(null)}
        onSubmit={dialog === 'gmail' ? e => void enterGmail(e) : enterGuest}
      />
    )}
  </div>;
}
