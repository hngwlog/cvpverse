import {
  AUTH_GOOGLE_PATH,
  HEALTH_PATH,
  MULTIPLAYER_FEATURES_PATH,
  isHealthResponse,
  normalizeAlias,
  type AuthConfigResponse,
} from '@cvpverse/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_AUTH_CONFIG,
  fetchAuthConfig,
  loginWithGmail,
} from './api';
import { CampusOverview } from './CampusOverview';
import { AccountSafety } from './AccountSafety';
import { GameViewport, type GameViewportHandle } from './GameViewport';
import { LandingPage } from './LandingPage';
import { getRoomDefinition, type RoomDefinition } from './game/rooms';
import { ChibiPreview, PlayerSetupModal } from './PlayerSetupModal';
import { readOrCreateCardId } from './communityCard';
import {
  DEFAULT_APPEARANCE,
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
import { useAccountSession } from './useAccountSession';
import { fetchSafetyFeatures, type SafetyFeatures } from './safetyApi';
import {
  readStoredSeasonTheme,
  saveStoredSeasonTheme,
  SEASON_THEMES,
  type SeasonThemeId,
} from './seasonTheme';
import { VerificationSection } from './VerificationSection';

type ConnectionState = 'checking' | 'connected' | 'unavailable' | 'invalid';
type View = 'home' | 'play' | 'profile' | 'settings';
type EntryDialog = 'guest' | 'gmail' | 'account' | null;

const messages: Record<ConnectionState, string> = {
  checking: 'Đang kiểm tra kết nối máy chủ…',
  connected: 'Máy chủ đã kết nối.',
  unavailable: 'Chưa kết nối được máy chủ.',
  invalid: 'Máy chủ trả về dữ liệu không hợp lệ.',
};

const ACCOUNT_CHANGE_KEY = 'cvp-account-change';

function notifyOtherTabsOfAccountChange() {
  try { localStorage.setItem(ACCOUNT_CHANGE_KEY, crypto.randomUUID()); } catch { /* Focus also revalidates the session. */ }
}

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

function GoogleIcon() {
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

function GuestProfileImport({ guestProfile, busy, onImport }: {
  guestProfile: GuestProfile;
  busy: boolean;
  onImport: () => Promise<boolean>;
}) {
  const [consent, setConsent] = useState(false);
  const alias = normalizeAlias(guestProfile.displayName);
  const classCohort = formatClassCohort(guestProfile.cohort, guestProfile.className);
  return <section className="panel settings-panel" aria-labelledby="import-profile-title">
    <h2 id="import-profile-title">Sao chép hồ sơ khách</h2>
    <p className="setting-note">Chỉ sao chép nếu hồ sơ khách{alias ? ` “${alias}”` : ''} trên thiết bị này là của bạn{classCohort ? ` (${classCohort})` : ''}.</p>
    {!alias && <p className="setting-note">Biệt danh khách không hợp lệ. Hãy tạo hồ sơ tài khoản mới.</p>}
    <form onSubmit={event => {
      event.preventDefault();
      if (consent && !busy) void onImport();
    }}>
      <label className="setup-card-consent">
        <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} disabled={busy || !alias} />
        Tôi đồng ý lưu biệt danh, ngoại hình và lớp/niên khóa đã chọn vào tài khoản này
      </label>
      <button className="button button-small" type="submit" disabled={!consent || busy || !alias}>Sao chép vào tài khoản</button>
    </form>
  </section>;
}

export function App() {
  const [connection, setConnection] = useState<ConnectionState>('checking');
  const [oauthResult] = useState(() => new URLSearchParams(window.location.search).get('auth'));
  const [view, setView] = useState<View>(() => oauthResult === 'success' ? 'profile' : 'home');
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
  const {
    legacyAccount, setLegacyAccount, googleAccount, refresh: refreshSession, save: saveProfile,
    logout, busy: accountBusy, error: accountError,
  } = useAccountSession();
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse>(DEFAULT_AUTH_CONFIG);
  const [dialog, setDialog] = useState<EntryDialog>(null);
  const [draftAccountId, setDraftAccountId] = useState<string>();
  const [gmailEmail, setGmailEmail] = useState('');
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [gmailBusy, setGmailBusy] = useState(false);

  const [gamePanel, setGamePanel] = useState<'help' | 'settings' | null>(null);
  const [multiplayerSession, setMultiplayerSession] = useState<{ accountId?: string } | null>(null);
  const [hostedMultiplayer, setHostedMultiplayer] = useState(false);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    const controller = new AbortController();
    void fetch(MULTIPLAYER_FEATURES_PATH, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        const data: unknown = response.ok ? await response.json() : null;
        if (!controller.signal.aborted && data && typeof data === 'object' && 'enabled' in data && data.enabled === true) {
          setHostedMultiplayer(true);
        }
      })
      .catch(() => { /* Playing alone remains available. */ });
    return () => controller.abort();
  }, []);
  const [safetyFeatures, setSafetyFeatures] = useState<SafetyFeatures | null>(null);
  const multiplayer = multiplayerSession !== null;
  const safetyAvailable = safetyFeatures?.available === true;
  const [activeRoom, setActiveRoom] = useState<RoomDefinition>(() => getRoomDefinition(activeMap));
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const gameShellRef = useRef<HTMLElement>(null);
  const gameViewportRef = useRef<GameViewportHandle>(null);
  const gamePanelRef = useRef<HTMLDivElement>(null);
  const gameOpenerRef = useRef<HTMLElement | null>(null);
  const [sound, setSound] = useState(() => readPreference('cvp-sound'));
  const [reducedMotion, setReducedMotion] = useState(() => readPreference('cvp-reduced-motion'));
  const [seasonTheme, setSeasonTheme] = useState<SeasonThemeId>(() => readStoredSeasonTheme());
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const handleRoomChange = useCallback((room: RoomDefinition) => { setActiveRoom(room); }, []);

  const fixtureEnabled = import.meta.env.DEV && authConfig.devGmailLoginEnabled;
  const account = fixtureEnabled ? legacyAccount : null;
  const googleEnabled = authConfig.googleOAuthEnabled === true;
  const googleSignedIn = Boolean(googleAccount);
  const activeDialog = dialog === 'account' && draftAccountId !== googleAccount?.identity.id ? null : dialog;
  const googleProfile = googleAccount?.profile;
  const guestClassCohort = formatClassCohort(guestProfile.cohort, guestProfile.className);
  const activeClassCohort = googleAccount
    ? formatClassCohort(googleProfile?.cohort ?? '', googleProfile?.className ?? '')
    : account?.classCohort || guestClassCohort;
  const activeShortTag = formatShortClassTag(activeClassCohort);
  const activeBaseName = (googleAccount ? googleProfile?.displayName : account?.displayName || guestProfile.displayName) || 'Người bạn';
  const activeAppearance = googleAccount ? googleProfile?.appearance ?? DEFAULT_APPEARANCE : guestProfile.appearance;
  const signedIn = Boolean(googleAccount || account);
  const hasEntryIdentity = signedIn || guestEntered;
  const privacyLink = safetyFeatures?.privacyHelpUrl
    ? <a className="safety-help-link" href={safetyFeatures.privacyHelpUrl} referrerPolicy="no-referrer">Liên hệ về dữ liệu và khiếu nại</a>
    : null;

  useEffect(() => {
    const controller = new AbortController();
    void fetchSafetyFeatures(controller.signal).then(features => {
      if (!controller.signal.aborted) setSafetyFeatures(features);
    }).catch(() => {
      if (!controller.signal.aborted) setSafetyFeatures({ available: false });
    });
    return () => controller.abort();
  }, []);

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
      const cfg = await fetchAuthConfig(controller.signal);
      if (controller.signal.aborted) return;
      setAuthConfig(cfg);
    }
    void checkHealth();
    void hydrateAuth();
    void refreshSession(controller.signal);
    return () => controller.abort();
  }, [refreshSession]);

  useEffect(() => {
    if (oauthResult !== 'success' && oauthResult !== 'error') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('auth');
    window.history.replaceState(window.history.state, '', url);
    if (oauthResult === 'success') notifyOtherTabsOfAccountChange();
  }, [oauthResult]);

  useEffect(() => {
    const controller = new AbortController();
    const checkSession = () => { if (!document.hidden) void refreshSession(controller.signal); };
    const checkRestoredSession = (event: PageTransitionEvent) => {
      if (event.persisted) void refreshSession(controller.signal, true);
    };
    const checkAccountChange = (event: StorageEvent) => {
      if (event.key === ACCOUNT_CHANGE_KEY) void refreshSession(controller.signal, true);
    };
    window.addEventListener('focus', checkSession);
    window.addEventListener('pageshow', checkRestoredSession);
    window.addEventListener('storage', checkAccountChange);
    document.addEventListener('visibilitychange', checkSession);
    const timer = googleEnabled ? window.setInterval(checkSession, 60_000) : undefined;
    return () => {
      controller.abort();
      window.removeEventListener('focus', checkSession);
      window.removeEventListener('pageshow', checkRestoredSession);
      window.removeEventListener('storage', checkAccountChange);
      document.removeEventListener('visibilitychange', checkSession);
      window.clearInterval(timer);
    };
  }, [googleEnabled, refreshSession]);

  useEffect(() => {
    try { localStorage.setItem('cvp-sound', String(sound)); localStorage.setItem('cvp-reduced-motion', String(reducedMotion)); } catch { /* Storage is optional. */ }
  }, [sound, reducedMotion]);

  useEffect(() => {
    saveStoredSeasonTheme(seasonTheme);
  }, [seasonTheme]);

  useEffect(() => {
    if (!activeDialog) return;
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
  }, [activeDialog]);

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

  function openAccountProfile() {
    if (!googleAccount?.loaded) return;
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDraftAccountId(googleAccount.identity.id);
    setDraftName(googleProfile?.displayName ?? '');
    setDraftCohort(googleProfile?.cohort ?? '');
    setDraftClassName(googleProfile?.className ?? '');
    setDraftAppearance(googleProfile?.appearance ?? DEFAULT_APPEARANCE);
    setDialog('account');
  }

  async function saveAccountDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const alias = normalizeAlias(draftName);
    if (!draftAccountId || !alias) return;
    const saved = await saveProfile(draftAccountId, {
      displayName: alias, cohort: draftCohort, className: draftClassName, appearance: draftAppearance,
    });
    if (saved) setDialog(null);
  }

  async function importGuestProfile(accountId: string) {
    const { displayName, cohort, className, appearance } = guestProfile;
    const alias = normalizeAlias(displayName);
    if (!alias) return false;
    return saveProfile(accountId, { displayName: alias, cohort, className, appearance }, true);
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
      setLegacyAccount(user);
      setDialog(null);
      setView('profile');
    } catch (err) {
      setGmailError(err instanceof Error ? err.message : 'Không thể đăng nhập bằng Gmail.');
    } finally {
      setGmailBusy(false);
    }
  }

  async function handleLogout() {
    if (await logout()) {
      setDialog(null);
      notifyOtherTabsOfAccountChange();
    }
  }

  function navigate(next: View) {
    if (next !== 'play') setMultiplayerSession(null);
    setView(next);
    window.scrollTo(0, 0);
  }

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
        {!signedIn && googleEnabled && <a className="button button-small button-outline" href={AUTH_GOOGLE_PATH}>Google</a>}
        {!signedIn && !googleEnabled && fixtureEnabled && (
          <button className="button button-small button-outline" onClick={openGmail}>Gmail mẫu</button>
        )}
        <button className="button button-small header-cta" onClick={() => hasEntryIdentity ? navigate('play') : openGuest()}>
          {hasEntryIdentity ? 'Vào thế giới' : 'Bắt đầu'} <span aria-hidden="true">↗</span>
        </button>
      </div>
    </div></header>}

    <main id="main" tabIndex={-1}>
      {view === 'home' && (
        <LandingPage
          emblem={<CvpEmblem />}
          googleIcon={<GoogleIcon />}
          guestIcon={<GuestIcon />}
          oauthResult={oauthResult}
          signedIn={signedIn}
          googleEnabled={googleEnabled}
          googleSignedIn={googleSignedIn}
          fixtureEnabled={fixtureEnabled}
          verified={googleAccount?.identity.membership === 'verified' || account?.verificationStatus === 'verified'}
          hasEntryIdentity={hasEntryIdentity}
          activeBaseName={activeBaseName}
          connectionReady={connection === 'connected'}
          connectionMessage={messages[connection]}
          privacyLink={privacyLink}
          seasonTheme={seasonTheme}
          onSeasonChange={setSeasonTheme}
          onEnterPlay={() => navigate('play')}
          onOpenGuest={openGuest}
          onOpenGmail={openGmail}
          onNavigateProfile={() => navigate('profile')}
          onNavigateSettings={() => navigate('settings')}
        />
      )}

      {view === 'play' && <section className="immersive-game" ref={gameShellRef} aria-label="Thế giới thử nghiệm">
        <GameViewport
          active={!activeDialog && !gamePanel}
          reducedMotion={reducedMotion}
          seasonTheme={seasonTheme}
          mapId={activeMap}
          multiplayer={multiplayer}
          multiplayerAccountId={multiplayerSession?.accountId}
          roomSafetyEnabled={safetyAvailable}
          communityChatEnabled={safetyFeatures?.chat === true}
          communityChatAccountId={googleAccount?.identity.id}
          guestName={activeBaseName}
          cohortTag={activeShortTag || undefined}
          roleLabel={googleAccount ? 'Tài khoản CVPverse' : account ? 'Tài khoản thử nghiệm' : roleLabel(guestProfile.role)}
          isSignedIn={signedIn}
          playerAppearance={activeAppearance}
          onRoomChange={handleRoomChange}
          viewportRef={gameViewportRef}
        >
          <div className="immersive-identity">
            <span className="hud-dot" aria-hidden="true" />
            <span>
              {multiplayer ? 'Khách trực tuyến' : signedIn ? activeBaseName : `Khách: ${guestProfile.displayName || 'Người bạn'}`}
              {!multiplayer && activeShortTag && <em className="hud-cohort-tag"> · {activeShortTag}</em>}
              {!multiplayer && (googleAccount?.identity.membership === 'verified' || account?.verificationStatus === 'verified') && <strong className="hud-verified-badge" aria-label="Đã xác thực CVP"> ✓ CVP</strong>}
            </span>
          </div>
          <nav aria-label="Điều khiển trò chơi" className="game-actions">
            {campusPreview && (import.meta.env.DEV || hostedMultiplayer) && (
              <button type="button" disabled={!multiplayer && Boolean(googleAccount) && !safetyFeatures}
                onClick={() => setMultiplayerSession(multiplayer ? null : {
                  // Pin the account context until the player explicitly leaves this play session.
                  accountId: safetyAvailable ? googleAccount?.identity.id : undefined,
                })}>
                {multiplayer ? 'Về chơi đơn' : 'Chơi cùng (thử nghiệm)'}
              </button>
            )}
            <button type="button" onClick={() => openGamePanel('help')}>Hướng dẫn</button>
            <button type="button" onClick={() => openGamePanel('settings')}>Cài đặt</button>
            <button type="button" onClick={() => void toggleFullscreen()}>{fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}</button>
            <button type="button" onClick={() => { if (document.fullscreenElement === gameShellRef.current) void document.exitFullscreen(); navigate('home'); }}>Về trang chủ</button>
          </nav>
        </GameViewport>
        <p className="game-disclosure">{activeRoom.genericLabel}</p>
        <p id="game-instructions" className="game-instructions">
          {multiplayer ? 'WASD / Click / Cần cảm ứng · E tương tác' : 'WASD / Click · E tương tác · F đỗ xe'}
        </p>
        {fullscreenError && <p className="fullscreen-note" role="status">Trình duyệt không hỗ trợ toàn màn hình; bạn vẫn có thể chơi trong cửa sổ.</p>}
        {gamePanel && <div className="game-panel-backdrop"><div className="game-panel" ref={gamePanelRef} role="dialog" aria-modal="true" aria-labelledby="game-panel-title">
          <button className="close" type="button" onClick={() => setGamePanel(null)} aria-label="Đóng">×</button>
          {gamePanel === 'help' ? <>
            <h2 id="game-panel-title">Cùng dạo bước</h2>
            {multiplayer ? (
              <p>Dùng <strong>WASD, phím mũi tên, click bản đồ hoặc cần cảm ứng</strong> để di chuyển. Khi ở gần cửa, cầu thang hoặc ghế, bấm <strong>E</strong> hoặc chạm nút tương tác.</p>
            ) : (
              <p>Dùng <strong>WASD / phím mũi tên</strong> hoặc <strong>click chuột trực tiếp trên bản đồ</strong> để di chuyển, bấm <strong>E</strong> khi đứng gần cửa phòng, ghế ngồi hoặc xe trong hầm để lên lái (bấm <strong>F</strong> để đỗ xe).</p>
            )}
            {!multiplayer && (campusPreview ? <>
              <div className="quick-rooms" aria-label="Đi nhanh tới không gian trong nhà">
                <span className="quick-rooms-label">Không gian trong nhà (mô phỏng):</span>
                <div className="quick-rooms-row">
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-lobby', 'from-campus', { floor: 1 }); setGamePanel(null); }}>Đại sảnh chính</button>
                  {import.meta.env.DEV && <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-garage', 'from-campus'); setGamePanel(null); }}>Hầm để xe B1 (Lái xe)</button>}
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-corridor', 'zone-lab', { floor: 1 }); setGamePanel(null); }}>Khu Phòng Thí nghiệm (Trái)</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-corridor', 'wing-1', { floor: 1 }); setGamePanel(null); }}>4 Dãy Phòng học (A1–A15)</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-classroom', 'from-corridor', { floor: 1, slot: 1, doorId: 'door-a1' }); setGamePanel(null); }}>Phòng học 12A1</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-computer-lab', 'from-corridor', { floor: 2, doorId: 'door-bridge-it' }); setGamePanel(null); }}>Phòng Tin học (Nối 3–4)</button>
                  <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-library', 'from-lobby', { floor: 2 }); setGamePanel(null); }}>Thư viện Cầu nối</button>
                  {import.meta.env.DEV && <button type="button" className="setup-pill" onClick={() => { gameViewportRef.current?.enterRoom('room-dorm-corridor', 'bldg-c1', { dormFloor: 1 }); setGamePanel(null); }}>Ký túc xá C1–C4</button>}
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
            </> : <p>Đây là không gian hư cấu để thử nghiệm, không mô tả khuôn viên CVP.</p>)}
          </> : <><h2 id="game-panel-title">Cài đặt</h2><div className="season-setting-block"><span className="season-setting-title">Hiệu ứng mùa / lễ hội</span><div className="season-setting-pills" role="group" aria-label="Hiệu ứng mùa và lễ hội">{SEASON_THEMES.map(theme => <button key={theme.id} type="button" className={`season-pill${seasonTheme === theme.id ? ' active' : ''}`} aria-pressed={seasonTheme === theme.id} onClick={() => setSeasonTheme(theme.id)}><span aria-hidden="true">{theme.icon}</span> {theme.label}</button>)}</div></div><label className="setting"><span><strong>Âm thanh</strong><small>Âm thanh sẽ có trong phiên bản sau.</small></span><input type="checkbox" role="switch" checked={sound} onChange={e => setSound(e.target.checked)} /></label><label className="setting"><span><strong>Giảm chuyển động</strong><small>Hạn chế chuyển động trong giao diện.</small></span><input type="checkbox" role="switch" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} /></label><p className="setting-note">Lựa chọn được lưu trên thiết bị này, nếu trình duyệt cho phép.</p></>}
        </div></div>}
      </section>}

      {view === 'profile' && <section className="page-width inner-page narrow">
        <p className="eyebrow">MỘT CHÚT VỀ BẠN</p>
        <h1>Góc <em>của mình.</em></h1>
        <p className="lead">Quản lý nhân vật, niên khóa và lớp chuyên.</p>

        <div className="panel profile-panel">
          <div className="avatar avatar-chibi" aria-hidden="true">
            <ChibiPreview appearance={activeAppearance} size={78} />
          </div>
          <div className="profile-meta">
            <div className="profile-badges">
              <span className="badge">{googleAccount ? 'ĐÃ ĐĂNG NHẬP GOOGLE' : account ? 'TÀI KHOẢN THỬ NGHIỆM' : 'KHÁCH GHÉ THĂM'}</span>
              {!googleAccount && <span className="badge">{roleLabel(guestProfile.role).toUpperCase()}</span>}
              {account?.verificationStatus === 'verified' && (
                <span className="badge status-verified">✓ {account.badgeLabel ?? 'CVP đã xác thực'}</span>
              )}
            </div>
            <h2>{googleAccount ? googleProfile?.displayName ?? 'Hồ sơ tài khoản' : account?.displayName ?? (guestProfile.displayName || 'Người bạn mới')}</h2>
            {googleAccount ? (
              <>
                <p>{activeClassCohort ? `Khóa / Lớp tự khai: ${activeClassCohort}. ` : ''}Hồ sơ này là riêng tư.</p>
                <p>Tư cách thành viên CVP: {googleAccount.identity.membership === 'verified' ? 'Đã xác minh' : 'Chưa xác minh'}.</p>
                <p>Điều kiện độ tuổi: {googleAccount.identity.ageEligibility === 'adult' ? 'Đủ 18 tuổi' : googleAccount.identity.ageEligibility === 'minor' ? 'Dưới 18 tuổi' : 'Chưa xác minh'}.</p>
                <p className="setting-note">Đăng nhập không xác minh tư cách thành viên CVP hoặc độ tuổi.</p>
              </>
            ) : account ? (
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
              {googleAccount ? (
                <>
                  <button className="button button-small" onClick={() => navigate('play')}>Vào khuôn viên →</button>
                  {googleAccount.loaded
                    ? <button className="button button-small button-outline" onClick={openAccountProfile} disabled={accountBusy}>{googleProfile ? 'Chỉnh hồ sơ' : 'Tạo hồ sơ mới'}</button>
                    : <button className="button button-small button-outline" onClick={() => void refreshSession()} disabled={accountBusy}>Tải lại hồ sơ</button>}
                  <button className="button button-small button-outline" onClick={() => void handleLogout()} disabled={accountBusy}>Đăng xuất</button>
                </>
              ) : account ? (
                <>
                  <button className="button button-small" onClick={() => navigate('play')}>Vào khuôn viên →</button>
                  <button className="button button-small button-outline" onClick={openGuest}>Chỉnh nhân vật</button>
                  <button className="button button-small button-outline" onClick={() => void handleLogout()} disabled={accountBusy}>Đăng xuất</button>
                </>
              ) : (
                <>
                  {googleEnabled && <a className="button button-small" href={AUTH_GOOGLE_PATH}>Đăng nhập bằng Google →</a>}
                  {!googleEnabled && fixtureEnabled && <button className="button button-small" onClick={openGmail}>Đăng nhập bằng Gmail →</button>}
                  <button className="button button-small button-outline" onClick={openGuest}>{guestEntered ? 'Chỉnh thông tin & nhân vật' : 'Thiết lập nhân vật khách'}</button>
                </>
              )}
            </div>
          </div>
        </div>
        {accountError && activeDialog !== 'account' && <p className="form-error" role="alert">{accountError}</p>}
        {safetyAvailable && googleAccount && <AccountSafety key={googleAccount.identity.id} accountId={googleAccount.identity.id} />}

        {googleAccount?.loaded && !googleProfile && guestEntered && guestProfile.displayName && (
          <GuestProfileImport key={googleAccount.identity.id} guestProfile={guestProfile} busy={accountBusy} onImport={() => importGuestProfile(googleAccount.identity.id)} />
        )}
        {fixtureEnabled && !googleEnabled && !googleAccount && <VerificationSection
          account={account}
          authConfig={authConfig}
          onAccountUpdate={setLegacyAccount}
          onOpenGmail={openGmail}
          onRefreshSession={() => refreshSession()}
        />}
      </section>}

      {view === 'settings' && <section className="page-width inner-page narrow"><p className="eyebrow">THEO CÁCH CỦA BẠN</p><h1>Cài <em>đặt.</em></h1><p className="lead">Điều chỉnh trải nghiệm cho thoải mái hơn.</p><div className="panel settings-panel"><h2>Trải nghiệm</h2><div className="season-setting-block"><span className="season-setting-title">Hiệu ứng mùa / lễ hội</span><small className="season-setting-desc">Áp dụng đồng bộ cho cả trang chủ và khuôn viên 2D.</small><div className="season-setting-pills" role="group" aria-label="Hiệu ứng mùa và lễ hội">{SEASON_THEMES.map(theme => <button key={theme.id} type="button" className={`season-pill${seasonTheme === theme.id ? ' active' : ''}`} aria-pressed={seasonTheme === theme.id} onClick={() => setSeasonTheme(theme.id)}><span aria-hidden="true">{theme.icon}</span> {theme.label}</button>)}</div></div><label className="setting"><span><strong>Âm thanh</strong><small>Lưu lựa chọn của bạn; âm thanh sẽ có trong phiên bản sau.</small></span><input type="checkbox" role="switch" checked={sound} onChange={e => setSound(e.target.checked)} /></label><label className="setting"><span><strong>Giảm chuyển động</strong><small>Hạn chế chuyển động trong giao diện.</small></span><input type="checkbox" role="switch" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} /></label><p className="setting-note">Các lựa chọn được lưu trên thiết bị này, nếu trình duyệt cho phép.</p></div></section>}
    </main>

    {view !== 'play' && view !== 'home' && <footer className="site-footer"><div className="page-width footer-inner"><div><Brand /><p>Dù đi đâu, CVP vẫn là nhà.</p>{privacyLink}</div><div className="footer-status" aria-label="Trạng thái ứng dụng"><p><span className="dot ready" />Giao diện đã sẵn sàng.</p><p role="status"><span className={`dot ${connection === 'connected' ? 'ready' : ''}`} />{messages[connection]}</p></div><p className="independent">CVPverse là dự án độc lập do cộng đồng thực hiện, không phải sản phẩm chính thức của nhà trường.</p></div></footer>}

    {activeDialog && (
      <PlayerSetupModal
        mode={activeDialog}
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
        accountError={accountError}
        accountBusy={accountBusy}
        onClose={() => setDialog(null)}
        onSubmit={activeDialog === 'gmail' ? e => void enterGmail(e) : activeDialog === 'account' ? e => void saveAccountDraft(e) : enterGuest}
      />
    )}
  </div>;
}
