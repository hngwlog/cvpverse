import { useCallback, useEffect, useRef, useState } from 'react';
import {
  evaluateBadmintonHit,
  evaluateBasketballShot,
  evaluateFootballShot,
  evaluateSwimmingResult,
  type SportActivityPoint,
} from './game/sportsGames';

interface SportsActivityModalProps {
  activity: SportActivityPoint;
  bestScore: number;
  reducedMotion: boolean;
  onComplete: (activity: SportActivityPoint, score: number) => void;
  onClose: () => void;
}

export function SportsActivityModal({
  activity,
  bestScore,
  reducedMotion,
  onComplete,
  onClose,
}: SportsActivityModalProps) {
  const [phase, setPhase] = useState<'ready' | 'playing' | 'done'>('playing');
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(1);
  const [feedback, setFeedback] = useState('Canh đúng nhịp rồi bấm Space hoặc nút hành động!');
  const [cursor, setCursor] = useState(20);
  const [keeper, setKeeper] = useState(50);
  const [lanes, setLanes] = useState<number[]>([0, 0, 0, 0, 0]);
  const [strokeBoost, setStrokeBoost] = useState(0);

  const cursorRef = useRef(20);
  const dirRef = useRef(1);
  const keeperRef = useRef(50);
  const keeperDirRef = useRef(1);
  const scoreRef = useRef(0);
  const roundRef = useRef(1);
  const lanesRef = useRef<number[]>([0, 0, 0, 0, 0]);
  const startMsRef = useRef<number>(performance.now());
  const reportedRef = useRef(false);

  const maxRounds = activity.sport === 'football' ? 5 : activity.sport === 'basketball' ? 6 : 99;

  const finishGame = useCallback(
    (finalScore: number, summary: string) => {
      setPhase('done');
      setFeedback(summary);
      if (!reportedRef.current) {
        reportedRef.current = true;
        onComplete(activity, finalScore);
      }
    },
    [activity, onComplete],
  );

  const restart = useCallback(() => {
    reportedRef.current = false;
    scoreRef.current = 0;
    roundRef.current = 1;
    cursorRef.current = 16;
    dirRef.current = 1;
    keeperRef.current = 50;
    keeperDirRef.current = 1;
    lanesRef.current = [0, 0, 0, 0, 0];
    startMsRef.current = performance.now();
    setScore(0);
    setRound(1);
    setCursor(16);
    setKeeper(50);
    setLanes([0, 0, 0, 0, 0]);
    setStrokeBoost(0);
    setFeedback('Sẵn sàng! Canh đúng nhịp để ghi điểm.');
    setPhase('playing');
  }, []);

  useEffect(() => {
    restart();
  }, [activity.id, restart]);

  // Animation loop for timing bar / goalkeeper / swimming race
  useEffect(() => {
    if (phase !== 'playing') return;
    let raf = 0;
    let last = performance.now();
    const speedScale = reducedMotion ? 0.65 : 1;

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.08);
      last = now;

      if (activity.sport === 'football') {
        cursorRef.current += dirRef.current * 95 * speedScale * dt;
        if (cursorRef.current >= 96) { cursorRef.current = 96; dirRef.current = -1; }
        if (cursorRef.current <= 4) { cursorRef.current = 4; dirRef.current = 1; }
        keeperRef.current += keeperDirRef.current * 58 * speedScale * dt;
        if (keeperRef.current >= 78) { keeperRef.current = 78; keeperDirRef.current = -1; }
        if (keeperRef.current <= 22) { keeperRef.current = 22; keeperDirRef.current = 1; }
        setCursor(cursorRef.current);
        setKeeper(keeperRef.current);
      } else if (activity.sport === 'basketball') {
        cursorRef.current += dirRef.current * 112 * speedScale * dt;
        if (cursorRef.current >= 98) { cursorRef.current = 98; dirRef.current = -1; }
        if (cursorRef.current <= 2) { cursorRef.current = 2; dirRef.current = 1; }
        setCursor(cursorRef.current);
      } else if (activity.sport === 'badminton') {
        const rallySpeed = (78 + Math.min(scoreRef.current * 9, 75)) * speedScale;
        cursorRef.current += rallySpeed * dt;
        if (cursorRef.current > 100) {
          finishGame(scoreRef.current, `Kết thúc chuỗi! Bạn đỡ thành công ${scoreRef.current} nhịp liên tiếp.`);
          return;
        }
        setCursor(cursorRef.current);
      } else if (activity.sport === 'swimming') {
        // Tempo bar sweeps 0..100 while 4 AI lanes swim smoothly
        cursorRef.current += dirRef.current * 110 * speedScale * dt;
        if (cursorRef.current >= 98) { cursorRef.current = 98; dirRef.current = -1; }
        if (cursorRef.current <= 2) { cursorRef.current = 2; dirRef.current = 1; }
        setCursor(cursorRef.current);

        const next = [...lanesRef.current];
        const aiSpeeds = [11.2, 12.6, 0, 11.9, 10.6];
        for (let i = 0; i < 5; i += 1) {
          if (i === 2) {
            next[i] = Math.min(100, (next[i] ?? 0) + 4.2 * dt);
          } else {
            next[i] = Math.min(100, (next[i] ?? 0) + (aiSpeeds[i] ?? 11) * dt);
          }
        }
        lanesRef.current = next;
        setLanes(next);

        if ((next[2] ?? 0) >= 100) {
          const elapsed = Math.max(1.5, (now - startMsRef.current) / 1000);
          const aheadCount = next.filter((dist, idx) => idx !== 2 && dist >= 100).length;
          const rank = aheadCount + 1;
          const res = evaluateSwimmingResult(rank, elapsed);
          scoreRef.current = res.score;
          setScore(res.score);
          finishGame(res.score, res.feedback);
          return;
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [activity.sport, finishGame, phase, reducedMotion]);

  const performAction = useCallback(() => {
    if (phase !== 'playing') return;

    if (activity.sport === 'football') {
      const res = evaluateFootballShot(cursorRef.current, keeperRef.current);
      scoreRef.current += res.goals;
      setScore(scoreRef.current);
      setFeedback(res.feedback);
      if (roundRef.current >= maxRounds) {
        finishGame(scoreRef.current, `Hoàn thành 5 lượt sút · Tổng ${scoreRef.current} điểm!`);
      } else {
        roundRef.current += 1;
        setRound(roundRef.current);
      }
    } else if (activity.sport === 'basketball') {
      const res = evaluateBasketballShot(cursorRef.current);
      scoreRef.current += res.points;
      setScore(scoreRef.current);
      setFeedback(res.feedback);
      if (roundRef.current >= maxRounds) {
        finishGame(scoreRef.current, `Hết 6 lượt ném · Tổng ${scoreRef.current} điểm!`);
      } else {
        roundRef.current += 1;
        setRound(roundRef.current);
      }
    } else if (activity.sport === 'badminton') {
      const res = evaluateBadmintonHit(cursorRef.current);
      if (res.hit) {
        scoreRef.current += 1;
        setScore(scoreRef.current);
        setFeedback(res.feedback);
        cursorRef.current = 6;
        setCursor(6);
      } else {
        finishGame(scoreRef.current, `${res.feedback} Chuỗi rally đạt ${scoreRef.current} nhịp.`);
      }
    } else if (activity.sport === 'swimming') {
      const sweetDelta = Math.abs(cursorRef.current - 50);
      const gain = sweetDelta <= 14 ? 9.5 : sweetDelta <= 26 ? 6.2 : 3.2;
      const next = [...lanesRef.current];
      next[2] = Math.min(100, (next[2] ?? 0) + gain);
      lanesRef.current = next;
      setLanes(next);
      setStrokeBoost(v => v + 1);
      setFeedback(sweetDelta <= 14 ? 'Quạt tay chuẩn nhịp! Tăng tốc mạnh!' : 'Tiếp tục giữ đều nhịp quạt tay!');
    }
  }, [activity.sport, finishGame, maxRounds, phase]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if ((event.key === ' ' || event.key === 'Enter') && phase === 'playing') {
        event.preventDefault();
        performAction();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, performAction, phase]);

  const actionButtonLabel =
    activity.sport === 'football'
      ? '⚽ Sút bóng (Space)'
      : activity.sport === 'basketball'
        ? '🏀 Ném rổ (Space)'
        : activity.sport === 'badminton'
          ? '🏸 Đập cầu (Space)'
          : '🏊 Quạt tay (Space)';

  return (
    <div className="game-panel-backdrop" onClick={onClose}>
      <div
        className="sport-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sport-modal-title"
        onClick={e => e.stopPropagation()}
      >
        <button className="close" type="button" onClick={onClose} aria-label="Đóng">×</button>
        <p className="stair-eyebrow">HOẠT ĐỘNG THỂ THAO CVP</p>
        <h2 id="sport-modal-title">{activity.icon} {activity.title}</h2>
        <p className="stair-sub">{activity.subtitle}</p>

        <div className="sport-stats">
          <span>Điểm: <strong>{score}</strong> {activity.unitLabel}</span>
          {(activity.sport === 'football' || activity.sport === 'basketball') && (
            <span>Lượt: <strong>{Math.min(round, maxRounds)}/{maxRounds}</strong></span>
          )}
          <span>Kỷ lục: <strong>{Math.max(bestScore, score)}</strong></span>
        </div>

        {activity.sport === 'football' && (
          <div className="sport-arena sport-arena-football" aria-label="Khung thành bóng đá">
            <div className="sport-goal-frame">
              <div className="sport-corner-zone left" />
              <div className="sport-corner-zone right" />
              <div className="sport-keeper" style={{ left: `${keeper}%` }}>🧤</div>
              <div className="sport-aim-cursor" style={{ left: `${cursor}%` }}>⚽</div>
            </div>
          </div>
        )}

        {activity.sport === 'basketball' && (
          <div className="sport-arena sport-arena-basketball" aria-label="Thanh lực ném rổ">
            <div className="sport-hoop-icon">🏀 ⎯ 🥅</div>
            <div className="sport-meter">
              <div className="sport-zone-good" style={{ left: '34%', width: '32%' }} />
              <div className="sport-zone-perfect" style={{ left: '43%', width: '14%' }} />
              <div className="sport-needle" style={{ left: `${cursor}%` }} />
            </div>
          </div>
        )}

        {activity.sport === 'badminton' && (
          <div className="sport-arena sport-arena-badminton" aria-label="Sân cầu lông phản xạ">
            <div className="sport-meter">
              <div className="sport-zone-good" style={{ left: '64%', width: '30%' }} />
              <div className="sport-zone-perfect" style={{ left: '74%', width: '12%' }} />
              <div className="sport-aim-cursor" style={{ left: `${cursor}%` }}>🏸</div>
            </div>
          </div>
        )}

        {activity.sport === 'swimming' && (
          <div className="sport-arena sport-arena-pool" aria-label="Đường đua bể bơi 5 làn">
            <div className="pool-lanes">
              {lanes.map((dist, idx) => (
                <div key={idx} className={`pool-lane-row ${idx === 2 ? 'player-lane' : ''}`}>
                  <span className="pool-lane-num">L{idx + 1}</span>
                  <div className="pool-lane-track">
                    <span className="pool-swimmer" style={{ left: `${Math.min(94, dist)}%` }}>
                      {idx === 2 ? '🏊‍♂️' : '🏊'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="sport-meter" data-strokes={strokeBoost}>
              <div className="sport-zone-good" style={{ left: '24%', width: '52%' }} />
              <div className="sport-zone-perfect" style={{ left: '36%', width: '28%' }} />
              <div className="sport-needle" style={{ left: `${cursor}%` }} />
            </div>
          </div>
        )}

        <p className="sport-feedback" role="status">{feedback}</p>

        <div className="sport-actions">
          {phase === 'playing' ? (
            <button type="button" className="button" onClick={performAction}>
              {actionButtonLabel}
            </button>
          ) : (
            <>
              <button type="button" className="button" onClick={restart}>Chơi lại</button>
              <button type="button" className="button button-outline" onClick={onClose}>Quay lại sân</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
