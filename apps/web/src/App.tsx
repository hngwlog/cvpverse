import { HEALTH_PATH, isHealthResponse } from '@cvpverse/shared';
import { useEffect, useRef, useState } from 'react';
import { GameViewport } from './GameViewport';
import { CampusOverview } from './CampusOverview';

type ConnectionState = 'checking' | 'connected' | 'unavailable' | 'invalid';
type View = 'home' | 'play' | 'profile' | 'settings';
const pillars: ReadonlyArray<readonly [string, string, string]> = [
  ['01', 'Khám phá', 'Dạo bước và tìm những góc quen theo cách của bạn.'],
  ['02', 'Kết nối', 'Gặp gỡ cộng đồng trong một không gian an toàn.'],
  ['03', 'Vui chơi', 'Cùng tạo nên những khoảnh khắc thật vui.'],
  ['04', 'Lưu giữ', 'Gom những câu chuyện để nhớ về mai sau.'],
];
const messages: Record<ConnectionState, string> = {
  checking: 'Đang kiểm tra kết nối máy chủ…', connected: 'Máy chủ đã kết nối.',
  unavailable: 'Chưa kết nối được máy chủ.', invalid: 'Máy chủ trả về dữ liệu không hợp lệ.',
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
  const [dialog, setDialog] = useState(false);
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
    void checkHealth();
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
      if (event.key === 'Escape') { setDialog(false); return; }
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
  function openGuest() { openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setName(guest); setDialog(true); }
  function enterGuest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuest(name.trim() || 'Người bạn'); setDialog(false); setView('play');
  }
  function navigate(next: View) { setView(next); window.scrollTo(0, 0); }

  return <div className={`app ${reducedMotion ? 'reduce-motion' : ''}`}>
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    {view !== 'play' && <header className="site-header"><div className="header-inner">
      <button className="brand-button" onClick={() => navigate('home')} aria-label="CVPverse - Trang chủ"><Brand /></button>
      <nav aria-label="Điều hướng chính" className="main-nav">
        <button aria-current={view === 'home' ? 'page' : undefined} onClick={() => navigate('home')}>Trang chủ</button>
        <button onClick={() => guest ? navigate('play') : openGuest()}>Khám phá</button>
        <button aria-current={view === 'profile' ? 'page' : undefined} onClick={() => navigate('profile')}>Hồ sơ</button>
        <button aria-current={view === 'settings' ? 'page' : undefined} onClick={() => navigate('settings')}>Cài đặt</button>
      </nav>
      <button className="button button-small header-cta" onClick={() => guest ? navigate('play') : openGuest()}>{guest ? 'Vào thế giới' : 'Bắt đầu' } <span aria-hidden="true">↗</span></button>
    </div></header>}

    <main id="main" tabIndex={-1}>
      {view === 'home' && <>
        <section className="hero page-width"><div className="hero-copy">
          <p className="eyebrow"><span aria-hidden="true">✦</span> MỘT THẾ GIỚI, MỘT MÁI NHÀ</p>
          <h1>Dù đi đâu,<br /><em>CVP vẫn là nhà.</em></h1>
          <p className="hero-description">Một góc nhỏ để trở về, gặp lại những điều thân quen và cùng nhau viết tiếp những câu chuyện mới.</p>
          <div className="actions"><button className="button" onClick={openGuest}>Bắt đầu hành trình <span aria-hidden="true">→</span></button><button className="text-button" onClick={() => document.getElementById('about')?.scrollIntoView({ behavior: reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>Tìm hiểu thêm <span aria-hidden="true">↓</span></button></div>
          <p className="guest-note"><span aria-hidden="true">✧</span> Ghé thăm với tư cách khách · Không cần tài khoản</p>
        </div><figure className="hero-art"><img src="/art/m02-school-concept.png" alt="" /><figcaption className="art-label">CẢNH Ý TƯỞNG HƯ CẤU · KHÔNG PHẢI KHUÔN VIÊN CVP</figcaption></figure></section>
        <section className="pillars page-width" id="about"><div className="section-heading"><div><p className="eyebrow">CHÀO MỪNG VỀ NHÀ</p><h2>Một nơi để thuộc về.</h2></div><p>Những điều nhỏ bé làm nên một thế giới thật đặc biệt.</p></div><div className="pillar-grid">
          {pillars.map(([n, title, copy]) => <article className="pillar" key={n}><div className="pillar-top"><span className="pillar-number"><PillarIcon chapter={n} /></span><span>CHƯƠNG {n}</span></div><h3>{title}</h3><p>{copy}</p><span className="coming">Đang xây dựng</span></article>)}
        </div></section>
      </>}
      {view === 'play' && <section className="immersive-game" ref={gameShellRef} aria-label="Thế giới thử nghiệm">
        <GameViewport active={!dialog && !gamePanel} reducedMotion={reducedMotion} mapId={previewMap} guestName={guest || 'Người bạn'}>
          <div className="immersive-identity"><Brand /><span>Khách: {guest || 'Người bạn'}</span></div>
          <nav aria-label="Điều khiển trò chơi" className="game-actions">
            <button type="button" onClick={() => openGamePanel('help')}>Hướng dẫn</button>
            <button type="button" onClick={() => openGamePanel('settings')}>Cài đặt</button>
            <button type="button" onClick={() => void toggleFullscreen()}>{fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}</button>
            <button type="button" onClick={() => { if (document.fullscreenElement === gameShellRef.current) void document.exitFullscreen(); navigate('home'); }}>Về trang chủ</button>
          </nav>
        </GameViewport>
        <p className="game-disclosure">{campusPreview ? "CVP mô phỏng · Hiện trạng chưa xác minh" : "Cảnh hư cấu · Không phải khuôn viên CVP"}</p>
        <p id="game-instructions" className="game-instructions">WASD / phím mũi tên để di chuyển · Cảm ứng: giữ và kéo cần điều khiển</p>
        {fullscreenError && <p className="fullscreen-note" role="status">Trình duyệt không hỗ trợ toàn màn hình; bạn vẫn có thể chơi trong cửa sổ.</p>}
        {gamePanel && <div className="game-panel-backdrop"><div className="game-panel" ref={gamePanelRef} role="dialog" aria-modal="true" aria-labelledby="game-panel-title">
          <button className="close" type="button" onClick={() => setGamePanel(null)} aria-label="Đóng">×</button>
          {gamePanel === 'help' ? <><h2 id="game-panel-title">Cùng dạo bước</h2><p>Chọn khu vực trò chơi rồi dùng WASD hoặc phím mũi tên để di chuyển. Trên màn hình cảm ứng, giữ và kéo cần điều khiển.</p>{campusPreview ? <><p>Vị trí tương đối tham chiếu hồ sơ kiến trúc lịch sử. Hướng cầu và cụm hồ–bậc lấy từ sơ đồ lịch sử. Tỷ lệ, số bậc và lối đi được cách điệu; hiện trạng chưa xác minh.</p><CampusOverview /></> : <p>Đây là không gian hư cấu để thử nghiệm, không mô tả khuôn viên CVP.</p>}</> : <><h2 id="game-panel-title">Cài đặt</h2><label className="setting"><span><strong>Âm thanh</strong><small>Âm thanh sẽ có trong phiên bản sau.</small></span><input type="checkbox" role="switch" checked={sound} onChange={e => setSound(e.target.checked)} /></label><label className="setting"><span><strong>Giảm chuyển động</strong><small>Hạn chế chuyển động trong giao diện.</small></span><input type="checkbox" role="switch" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} /></label><p className="setting-note">Lựa chọn được lưu trên thiết bị này, nếu trình duyệt cho phép.</p></>}
        </div></div>}
      </section>}
      {view === 'profile' && <section className="page-width inner-page narrow"><p className="eyebrow">MỘT CHÚT VỀ BẠN</p><h1>Góc <em>của mình.</em></h1><p className="lead">Một chỗ nhỏ dành riêng cho câu chuyện của bạn.</p><div className="panel profile-panel"><div className="avatar" aria-hidden="true">✦</div><div><span className="badge">KHÁCH GHÉ THĂM</span><h2>{guest || 'Người bạn mới'}</h2><p>{guest ? 'Tên này chỉ tồn tại trong phiên hiện tại trên thiết bị này.' : 'Chọn một tên gọi để bắt đầu chuyến ghé thăm.'}</p><button className="button button-small" onClick={openGuest}>{guest ? 'Đổi tên khách' : 'Chọn tên khách'} →</button></div></div><div className="notice"><strong>Hồ sơ và thẻ nhân vật · Sắp ra mắt</strong><p>Hiện chưa có tài khoản hay hồ sơ được lưu trên máy chủ.</p></div></section>}
      {view === 'settings' && <section className="page-width inner-page narrow"><p className="eyebrow">THEO CÁCH CỦA BẠN</p><h1>Cài <em>đặt.</em></h1><p className="lead">Điều chỉnh trải nghiệm cho thoải mái hơn.</p><div className="panel settings-panel"><h2>Trải nghiệm</h2><label className="setting"><span><strong>Âm thanh</strong><small>Lưu lựa chọn của bạn; âm thanh sẽ có trong phiên bản sau.</small></span><input type="checkbox" role="switch" checked={sound} onChange={e => setSound(e.target.checked)} /></label><label className="setting"><span><strong>Giảm chuyển động</strong><small>Hạn chế chuyển động trong giao diện.</small></span><input type="checkbox" role="switch" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} /></label><p className="setting-note">Các lựa chọn được lưu trên thiết bị này, nếu trình duyệt cho phép.</p></div></section>}
    </main>
    {view !== 'play' && <footer className="site-footer"><div className="page-width footer-inner"><div><Brand /><p>Dù đi đâu, CVP vẫn là nhà.</p></div><div className="footer-status" aria-label="Trạng thái ứng dụng"><p><span className="dot ready" />Giao diện đã sẵn sàng.</p><p role="status"><span className={`dot ${connection === 'connected' ? 'ready' : ''}`} />{messages[connection]}</p></div><p className="independent">CVPverse là dự án độc lập do cộng đồng thực hiện, không phải sản phẩm chính thức của nhà trường.</p></div></footer>}
    {dialog && <div className="dialog-backdrop"><div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="dialog-description" ref={dialogRef}><button className="close" type="button" onClick={() => setDialog(false)} aria-label="Đóng">×</button><p className="eyebrow">CHÀO MỪNG BẠN ĐẾN NHÀ</p><h2 id="dialog-title">Bạn muốn được gọi là gì?</h2><p id="dialog-description">Chọn một biệt danh cho chuyến ghé thăm. Tên chỉ dùng trong phiên này và không được gửi lên máy chủ.</p><form onSubmit={enterGuest}><label htmlFor="guest-name">Tên của bạn <span>(không bắt buộc)</span></label><input id="guest-name" value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Ví dụ: Mây" autoComplete="off" /><p className="form-hint">Đừng dùng thông tin cá nhân nhé.</p><button className="button" type="submit">Tiếp tục với tư cách khách →</button></form><p className="dialog-note">Khách có thể xem nội dung công khai; các tính năng cộng đồng chưa khả dụng.</p></div></div>}
  </div>;
}
