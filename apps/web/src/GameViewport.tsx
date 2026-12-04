import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PlayerAppearance } from './playerProfile';
import { campusLandmarkName } from './game/campusLabels';

type GameHandle = { setInput(vector: { x: number; y: number }): void; setActive(active: boolean): void; destroy(): void };
type GameStatus = 'loading' | 'ready' | 'error';

export function GameViewport({ active, reducedMotion, mapId, guestName, playerAppearance, children }: { active: boolean; reducedMotion: boolean; mapId?: string; guestName?: string; playerAppearance?: PlayerAppearance; children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GameHandle | null>(null);
  const pointerRef = useRef<number | null>(null);
  const activeRef = useRef(active);
  const [status, setStatus] = useState<GameStatus>('loading');
  const [landmark, setLandmark] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [systemReducedMotion, setSystemReducedMotion] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  activeRef.current = active;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    let cancelled = false;
    function fail(error: unknown) {
      if (cancelled) return;
      if (import.meta.env.DEV) console.error('Không thể khởi tạo bản đồ:', error);
      setStatus('error');
    }
    setStatus('loading');
    void import('./game/mountGame').then(({ mountGame }) => {
      if (cancelled || !containerRef.current) return;
      try {
        const game = mountGame(containerRef.current, {
          mapId,
          guestName,
          playerAppearance,
          onLandmark: mapId === 'campus-cvp' ? setLandmark : undefined,
          reducedMotion: reducedMotion || systemReducedMotion,
          onReady: () => {
            if (cancelled) return;
            setStatus('ready');
            if (activeRef.current && document.activeElement === document.body) containerRef.current?.focus({ preventScroll: true });
          },
          onError: fail,
        });
        gameRef.current = game;
        game.setActive(activeRef.current);
      } catch (error) {
        fail(error);
      }
    }).catch(fail);
    return () => { cancelled = true; gameRef.current?.destroy(); gameRef.current = null; };
  }, [attempt, guestName, mapId, playerAppearance, reducedMotion, systemReducedMotion]);

  useEffect(() => {
    gameRef.current?.setActive(active);
    if (!active) {
      pointerRef.current = null;
      gameRef.current?.setInput({ x: 0, y: 0 });
      setStick({ x: 0, y: 0 });
    }
  }, [active]);

  useEffect(() => {
    function stop() {
      pointerRef.current = null;
      gameRef.current?.setInput({ x: 0, y: 0 });
      setStick({ x: 0, y: 0 });
    }
    window.addEventListener('blur', stop);
    return () => window.removeEventListener('blur', stop);
  }, []);

  function move(event: React.PointerEvent<HTMLDivElement>) {
    if (pointerRef.current !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const radius = Math.min(bounds.width, bounds.height) / 2;
    const x = (event.clientX - bounds.left - bounds.width / 2) / radius;
    const y = (event.clientY - bounds.top - bounds.height / 2) / radius;
    const length = Math.max(1, Math.hypot(x, y));
    const vector = { x: x / length, y: y / length };
    setStick(vector);
    gameRef.current?.setInput(vector);
  }
  function release(event: React.PointerEvent<HTMLDivElement>) {
    if (pointerRef.current !== event.pointerId) return;
    pointerRef.current = null;
    gameRef.current?.setInput({ x: 0, y: 0 });
    setStick({ x: 0, y: 0 });
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return <div className="game-frame">
    <div className="game-viewport" role="region" tabIndex={0} aria-label="Khu vực trò chơi thử nghiệm" aria-describedby="game-instructions" ref={containerRef} />
    {status !== 'ready' && <div className="game-overlay" role={status === 'error' ? 'alert' : 'status'}>
      {status === 'loading' ? <p>Đang tải bản đồ thử nghiệm…</p> : <><p>Không thể tải bản đồ thử nghiệm. Vui lòng thử lại.</p><button className="button button-small" onClick={() => setAttempt(value => value + 1)}>Thử lại</button></>}
    </div>}
    <div className="immersive-hud">
      <div className="immersive-hud-row">{children}</div>
      {status === 'ready' && mapId === 'campus-cvp' && landmark && <p className="campus-landmark" role="status">{campusLandmarkName(landmark)} · vị trí mô phỏng</p>}
    </div>
    {status === 'ready' && <div className="joystick" aria-label="Cần điều khiển cảm ứng" onPointerDown={event => {
      if (!active || pointerRef.current !== null) return;
      pointerRef.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      move(event);
    }} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <span className="joystick-knob" style={{ transform: `translate(${stick.x * 30}px, ${stick.y * 30}px)` }} />
    </div>}
  </div>;
}
