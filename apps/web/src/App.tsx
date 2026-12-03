import {
  HEALTH_PATH,
  isHealthResponse,
  type AuthConfigResponse,
  type UserProfileSummary,
} from '@cvpverse/shared';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_AUTH_CONFIG,
  fetchAuthConfig,
  fetchSession,
  loginWithGmail,
  logoutSession,
} from './api';
import { CampusOverview } from './CampusOverview';
import { GameViewport } from './GameViewport';
import { VerificationSection } from './VerificationSection';

type ConnectionState = 'checking' | 'connected' | 'unavailable' | 'invalid';
type View = 'home' | 'play' | 'profile' | 'settings';
type EntryDialog = 'guest' | 'gmail' | null;

const pillars: ReadonlyArray<readonly [string, string, string]> = [
  ['01', 'Khám phá', 'Dạo bước qua Cổng chính, Đại sảnh, Hồ tròn, Cầu Thư viện, Sân bóng và Ký túc xá.'],
  ['02', 'Kết nối', 'Gặp gỡ cộng đồng học sinh và cựu học sinh trong không gian an toàn, văn minh.'],
  ['03', 'Vui chơi', 'Trải nghiệm trò chơi sân trường và các hoạt động tập thể cùng bạn bè.'],
  ['04', 'Lưu giữ', 'Lưu lại hồ sơ, huy hiệu xác thực và những câu chuyện đáng nhớ của riêng bạn.'],
];

const journeySteps: ReadonlyArray<readonly [string, string, string]> = [
  ['Bước 1', 'Chọn cách vào', 'Dạo bước ngay với tư cách Khách (không cần tài khoản) hoặc đăng nhập bằng Gmail để lưu hồ sơ.'],
  ['Bước 2', 'Khám phá khuôn viên', 'Di chuyển bằng WASD / phím mũi tên trên máy tính hoặc cần điều khiển cảm ứng trên điện thoại.'],
  ['Bước 3', 'Xác thực qua Messenger', 'Gửi mã xác thực CVP riêng cho admin qua Messenger để được duyệt và nhận huy hiệu xác thực.'],
];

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

function PillarIcon({ chapter }: { chapter: string }) {
  return <svg viewBox="0 0 32 32" aria-hidden="true" shapeRendering="crispEdges">
    {chapter === '01' && <><path d="M5 7h9l4 3h9v15h-9l-4-3H5z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M16 11v12M9 12h3M21 15h3" stroke="currentColor" strokeWidth="2"/></>}
    {chapter === '02' && <><path d="M8 6h6v6H8zM19 6h6v6h-6zM5 16h12v9H5zM18 16h9v9h-9z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M14 20h5" stroke="currentColor" strokeWidth="2"/></>}
    {chapter === '03' && <><path d="M6 10h20v13H6z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M10 16h7M13 13v7M22 14h2v2h-2zM20 18h2v2h-2z" stroke="currentColor" strokeWidth="2"/></>}
    {chapter === '04' && <><path d="M6 7h20v19H6zM10 11h12v10H10z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M11 19l3-3 2 2 3-4 3 5" fill="none" stroke="currentColor" strokeWidth="2"/></>}
  </svg>;
}

export function App() {
  const [connection, setConnection] = useState<ConnectionState>('checking');
  const [view, setView] = useState<View>('home');
  const mapId = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('map') : null;
  const campusPreview = mapId === 'campus-cvp';
  const previewMap = campusPreview ? 'campus-cvp' : mapId === 'campus-asset-test' ? mapId : undefined;
  const [guest, setGuest] = useState('');
  const [name, setName] = useState('');
  const [account, setAccount] = useState<UserProfileSummary | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse>(DEFAULT_AUTH_CONFIG);
  const [dialog, setDialog] = useState<EntryDialog>(null);
  const [gmailEmail, setGmailEmail] = useState('');
  const [gmailName, setGmailName] = useState('');
  const [gmailCohort, setGmailCohort] = useState('');
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [gmailBusy, setGmailBusy] = useState(false);

  const [gamePanel, setGamePanel] = useState<'help' | 'settings' | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const gameShellRef = useRef<HTMLElement>(null);
  const gamePanelRef = useRef<HTMLDivElement>(null);
  const gameOpenerRef = useRef<HTMLElement | null>(null);
  const [sound, setSound] = useState(() => readPreference('cvp-sound'));
  const [reducedMotion, setReducedMotion] = useState(() => readPreference('cvp-reduced-motion'));
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const activePlayerName = account?.displayName || guest || 'Người bạn';
  const hasEntryIdentity = Boolean(account || guest);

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
      if (user) setAccount(user);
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
    node?.querySelector<HTMLInputElement>('input')?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { setDialog(null); return; }
      if (event.key !== 'Tab' || !node) return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'));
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
      const controls = Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'));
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
    setName(guest);
    setDialog('guest');
  }

  function openGmail() {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setGmailError(null);
    setGmailName(account?.displayName || guest || '');
    setGmailCohort(account?.classCohort || '');
    setDialog('gmail');
  }

  function enterGuest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuest(name.trim() || 'Người bạn');
    setDialog(null);
    setView('play');
  }

  async function enterGmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGmailError(null);
    setGmailBusy(true);
    try {
      const user = await loginWithGmail({
        email: gmailEmail.trim(),
        displayName: gmailName.trim() || 'Thành viên CVP',
        classCohort: gmailCohort.trim() || undefined,
      });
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
    {view !== 'play' && <header className="site-header"><div className="header-inner">
      <button className="brand-button" onClick={() => navigate('home')} aria-label="CVPverse - Trang chủ"><Brand /></button>
      <nav aria-label="Điều hướng chính" className="main-nav">
        <button aria-current={view === 'home' ? 'page' : undefined} onClick={() => navigate('home')}>Trang chủ</button>
        <button onClick={() => hasEntryIdentity ? navigate('play') : openGuest()}>Khám phá</button>
        <button aria-current={view === 'profile' ? 'page' : undefined} onClick={() => navigate('profile')}>Hồ sơ</button>
        <button aria-current={view === 'settings' ? 'page' : undefined} onClick={() => navigate('settings')}>Cài đặt</button>
      </nav>
      <div className="header-actions">
        {!account && (
          <button className="button button-small button-outline" onClick={openGmail}>Gmail</button>
        )}
        <button className="button button-small header-cta" onClick={() => hasEntryIdentity ? navigate('play') : openGuest()}>
          {hasEntryIdentity ? 'Vào thế giới' : 'Bắt đầu'} <span aria-hidden="true">↗</span>
        </button>
      </div>
    </div></header>}

    <main id="main" tabIndex={-1}>
      {view === 'home' && <>
        <section className="hero page-width"><div className="hero-copy">
          <p className="eyebrow"><span aria-hidden="true">✦</span> KHÔNG GIAN 2D CỘNG ĐỒNG CVP</p>
          <h1>Dù đi đâu,<br /><em>CVP vẫn là nhà.</em></h1>
          <p className="hero-description">
            Dạo bước khuôn viên 2D lấy cảm hứng từ Chuyên Vĩnh Phúc, vào nhanh bằng Khách hoặc Gmail và nhận huy hiệu xác thực qua Messenger.
          </p>
          <div className="actions">
            <button className="button" onClick={openGuest}>Bắt đầu hành trình <span aria-hidden="true">→</span></button>
            <button className="button button-outline" onClick={openGmail}>Đăng nhập bằng Gmail</button>
            <button className="text-button" onClick={() => document.getElementById('about')?.scrollIntoView({ behavior: reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>Tìm hiểu thêm <span aria-hidden="true">↓</span></button>
          </div>
          <ul className="entry-highlights" aria-label="Các hình thức tham gia">
            <li><span aria-hidden="true">✧</span> Khách · Không cần tài khoản</li>
            <li><span aria-hidden="true">✦</span> Gmail · Lưu hồ sơ &amp; mã xác thực</li>
            <li><span aria-hidden="true">✓</span> Huy hiệu CVP · Admin duyệt qua Messenger</li>
          </ul>
        </div><figure className="hero-art"><img src="/art/m02-school-concept.png" alt="" /><figcaption className="art-label">CẢNH Ý TƯỞNG HƯ CẤU · KHÔNG PHẢI KHUÔN VIÊN CVP</figcaption></figure></section>

        <section className="pillars page-width" id="about">
          <div className="section-heading">
            <div><p className="eyebrow">CHÀO MỪNG VỀ NHÀ</p><h2>Gọn gàng, quen thuộc và dễ bắt đầu.</h2></div>
            <p>Bốn trải nghiệm cốt lõi đang từng bước hoàn thiện cho cộng đồng CVP.</p>
          </div>
          <div className="pillar-grid">
            {pillars.map(([n, title, copy]) => (
              <article className="pillar" key={n}>
                <div className="pillar-top"><span className="pillar-number"><PillarIcon chapter={n} /></span><span>CHƯƠNG {n}</span></div>
                <h3>{title}</h3>
                <p>{copy}</p>
                <span className="coming">Đang xây dựng</span>
              </article>
            ))}
          </div>
          <div className="journey-strip" aria-label="Cách tham gia CVPverse">
            {journeySteps.map(([step, title, copy]) => (
              <article className="journey-card" key={step}>
                <span className="eyebrow">{step}</span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
      </>}

      {view === 'play' && <section className="immersive-game" ref={gameShellRef} aria-label="Thế giới thử nghiệm">
        <GameViewport active={!dialog && !gamePanel} reducedMotion={reducedMotion} mapId={previewMap} guestName={activePlayerName}>
          <div className="immersive-identity">
            <Brand />
            <span>
              {account ? account.displayName : `Khách: ${guest || 'Người bạn'}`}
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
        <p className="game-disclosure">{campusPreview ? 'CVP mô phỏng · Hiện trạng chưa xác minh' : 'Cảnh hư cấu · Không phải khuôn viên CVP'}</p>
        <p id="game-instructions" className="game-instructions">WASD / phím mũi tên để di chuyển · Cảm ứng: giữ và kéo cần điều khiển</p>
        {fullscreenError && <p className="fullscreen-note" role="status">Trình duyệt không hỗ trợ toàn màn hình; bạn vẫn có thể chơi trong cửa sổ.</p>}
        {gamePanel && <div className="game-panel-backdrop"><div className="game-panel" ref={gamePanelRef} role="dialog" aria-modal="true" aria-labelledby="game-panel-title">
          <button className="close" type="button" onClick={() => setGamePanel(null)} aria-label="Đóng">×</button>
          {gamePanel === 'help' ? <><h2 id="game-panel-title">Cùng dạo bước</h2><p>Chọn khu vực trò chơi rồi dùng WASD hoặc phím mũi tên để di chuyển. Trên màn hình cảm ứng, giữ và kéo cần điều khiển.</p>{campusPreview ? <><p>Vị trí tương đối tham chiếu ảnh bàn giao công khai. Tỷ lệ, số bậc và lối đi được cách điệu cho bản đồ 2D; hiện trạng chưa xác minh.</p><CampusOverview /></> : <p>Đây là không gian hư cấu để thử nghiệm, không mô tả khuôn viên CVP.</p>}</> : <><h2 id="game-panel-title">Cài đặt</h2><label className="setting"><span><strong>Âm thanh</strong><small>Âm thanh sẽ có trong phiên bản sau.</small></span><input type="checkbox" role="switch" checked={sound} onChange={e => setSound(e.target.checked)} /></label><label className="setting"><span><strong>Giảm chuyển động</strong><small>Hạn chế chuyển động trong giao diện.</small></span><input type="checkbox" role="switch" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} /></label><p className="setting-note">Lựa chọn được lưu trên thiết bị này, nếu trình duyệt cho phép.</p></>}
        </div></div>}
      </section>}

      {view === 'profile' && <section className="page-width inner-page narrow">
        <p className="eyebrow">MỘT CHÚT VỀ BẠN</p>
        <h1>Góc <em>của mình.</em></h1>
        <p className="lead">Quản lý biệt danh, đăng nhập Gmail và gửi yêu cầu nhận huy hiệu xác thực qua Messenger.</p>

        <div className="panel profile-panel">
          <div className="avatar" aria-hidden="true">{account?.verificationStatus === 'verified' ? '✓' : '✦'}</div>
          <div className="profile-meta">
            <div className="profile-badges">
              <span className="badge">{account ? 'TÀI KHOẢN GMAIL' : 'KHÁCH GHÉ THĂM'}</span>
              {account?.verificationStatus === 'verified' && (
                <span className="badge status-verified">✓ {account.badgeLabel ?? 'CVP đã xác thực'}</span>
              )}
            </div>
            <h2>{account ? account.displayName : (guest || 'Người bạn mới')}</h2>
            {account ? (
              <p>
                {account.classCohort ? `Khóa / Lớp: ${account.classCohort} · ` : ''}
                Email đăng nhập được giữ kín và không hiển thị công khai.
              </p>
            ) : (
              <p>{guest ? 'Tên khách chỉ tồn tại trong phiên hiện tại trên thiết bị này.' : 'Chọn vào nhanh với tư cách khách hoặc đăng nhập bằng Gmail.'}</p>
            )}
            <div className="profile-actions">
              {account ? (
                <>
                  <button className="button button-small" onClick={() => navigate('play')}>Vào khuôn viên →</button>
                  <button className="button button-small button-outline" onClick={() => void handleLogout()}>Đăng xuất</button>
                </>
              ) : (
                <>
                  <button className="button button-small" onClick={openGmail}>Đăng nhập bằng Gmail →</button>
                  <button className="button button-small button-outline" onClick={openGuest}>{guest ? 'Đổi tên khách' : 'Chọn tên khách'}</button>
                </>
              )}
            </div>
          </div>
        </div>

        <VerificationSection
          account={account}
          authConfig={authConfig}
          onAccountUpdate={setAccount}
          onOpenGmail={openGmail}
          onRefreshSession={refreshSession}
        />
      </section>}

      {view === 'settings' && <section className="page-width inner-page narrow"><p className="eyebrow">THEO CÁCH CỦA BẠN</p><h1>Cài <em>đặt.</em></h1><p className="lead">Điều chỉnh trải nghiệm cho thoải mái hơn.</p><div className="panel settings-panel"><h2>Trải nghiệm</h2><label className="setting"><span><strong>Âm thanh</strong><small>Lưu lựa chọn của bạn; âm thanh sẽ có trong phiên bản sau.</small></span><input type="checkbox" role="switch" checked={sound} onChange={e => setSound(e.target.checked)} /></label><label className="setting"><span><strong>Giảm chuyển động</strong><small>Hạn chế chuyển động trong giao diện.</small></span><input type="checkbox" role="switch" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} /></label><p className="setting-note">Các lựa chọn được lưu trên thiết bị này, nếu trình duyệt cho phép.</p></div></section>}
    </main>

    {view !== 'play' && <footer className="site-footer"><div className="page-width footer-inner"><div><Brand /><p>Dù đi đâu, CVP vẫn là nhà.</p></div><div className="footer-status" aria-label="Trạng thái ứng dụng"><p><span className="dot ready" />Giao diện đã sẵn sàng.</p><p role="status"><span className={`dot ${connection === 'connected' ? 'ready' : ''}`} />{messages[connection]}</p></div><p className="independent">CVPverse là dự án độc lập do cộng đồng thực hiện, không phải sản phẩm chính thức của nhà trường.</p></div></footer>}

    {dialog === 'guest' && <div className="dialog-backdrop"><div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="dialog-description" ref={dialogRef}>
      <button className="close" type="button" onClick={() => setDialog(null)} aria-label="Đóng">×</button>
      <p className="eyebrow">CHẾ ĐỘ KHÁCH · KHÔNG CẦN TÀI KHOẢN</p>
      <h2 id="dialog-title">Bạn muốn được gọi là gì?</h2>
      <p id="dialog-description">Chọn một biệt danh cho chuyến ghé thăm. Tên chỉ dùng trong phiên này và không được gửi lên máy chủ.</p>
      <form onSubmit={enterGuest}>
        <label htmlFor="guest-name">Tên của bạn <span>(không bắt buộc)</span></label>
        <input id="guest-name" value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Ví dụ: Mây" autoComplete="off" />
        <p className="form-hint">Đừng dùng thông tin cá nhân nhé.</p>
        <button className="button" type="submit">Tiếp tục với tư cách khách →</button>
      </form>
      <p className="dialog-note">Khách có thể khám phá khuôn viên công khai; đăng nhập Gmail ở trang chủ để lưu hồ sơ và xin huy hiệu xác thực.</p>
    </div></div>}

    {dialog === 'gmail' && <div className="dialog-backdrop"><div className="dialog" role="dialog" aria-modal="true" aria-labelledby="gmail-dialog-title" aria-describedby="gmail-dialog-desc" ref={dialogRef}>
      <button className="close" type="button" onClick={() => setDialog(null)} aria-label="Đóng">×</button>
      <p className="eyebrow">ĐĂNG NHẬP BẰNG GMAIL</p>
      <h2 id="gmail-dialog-title">Vào bằng tài khoản Gmail</h2>
      <p id="gmail-dialog-desc">
        Email chỉ dùng làm khóa tài khoản và <strong>không hiển thị công khai</strong>. Sau khi đăng nhập, bạn sẽ nhận mã riêng để gửi xác thực qua Messenger.
      </p>
      {authConfig.devGmailLoginEnabled && (
        <p className="dev-auth-banner">Chế độ phát triển cục bộ · Chưa gắn Google OAuth Client ID (chỉ dùng thử nghiệm trên máy cục bộ).</p>
      )}
      <form onSubmit={e => void enterGmail(e)}>
        <label htmlFor="gmail-email">Địa chỉ Gmail</label>
        <input
          id="gmail-email"
          type="email"
          value={gmailEmail}
          onChange={e => setGmailEmail(e.target.value)}
          maxLength={120}
          placeholder="ten.cua.ban@gmail.com"
          autoComplete="email"
          required
        />
        <label htmlFor="gmail-name">Biệt danh hiển thị</label>
        <input
          id="gmail-name"
          value={gmailName}
          onChange={e => setGmailName(e.target.value)}
          maxLength={30}
          placeholder="Ví dụ: Mây"
          autoComplete="nickname"
          required
        />
        <label htmlFor="gmail-cohort">Khóa / Lớp chuyên <span>(không bắt buộc)</span></label>
        <input
          id="gmail-cohort"
          value={gmailCohort}
          onChange={e => setGmailCohort(e.target.value)}
          maxLength={24}
          placeholder="Ví dụ: K32 · Tin"
          autoComplete="off"
        />
        {gmailError && <p className="form-error" role="alert">{gmailError}</p>}
        <button className="button" type="submit" disabled={gmailBusy}>
          {gmailBusy ? 'Đang đăng nhập…' : 'Đăng nhập bằng Gmail →'}
        </button>
      </form>
      <p className="dialog-note">Đăng nhập Gmail không tự động xác minh bạn là học sinh CVP; huy hiệu được admin duyệt thủ công qua Messenger.</p>
    </div></div>}
  </div>;
}
