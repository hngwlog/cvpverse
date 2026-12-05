import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluateSwimmingResult, type SportActivityPoint } from './game/sportsGames';

interface SportsActivityModalProps {
  activity: SportActivityPoint;
  bestScore?: number;
  reducedMotion: boolean;
  onComplete?: (activity: SportActivityPoint, score: number) => void;
  onClose: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export function SportsActivityModal({
  activity,
  bestScore,
  reducedMotion,
  onComplete,
  onClose,
}: SportsActivityModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [subMetric, setSubMetric] = useState('');
  const [statusBanner, setStatusBanner] = useState('Sẵn sàng thi đấu!');
  const [done, setDone] = useState(false);
  const [runId, setRunId] = useState(0);

  const reportedRef = useRef(false);
  const actionRef = useRef<(kind?: 'primary' | 'left' | 'right' | 'boost') => void>(() => {});
  const releaseRef = useRef<() => void>(() => {});

  const finishMatch = useCallback(
    (finalScore: number, summary: string) => {
      setScore(finalScore);
      setStatusBanner(summary);
      setDone(true);
      if (!reportedRef.current) {
        reportedRef.current = true;
        onComplete?.(activity, finalScore);
      }
    },
    [activity, onComplete],
  );

  const restart = useCallback(() => {
    reportedRef.current = false;
    setScore(0);
    setDone(false);
    setStatusBanner('Bắt đầu thi đấu!');
    setRunId(id => id + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(240, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let lastTime = performance.now();
    let ended = false;
    const keys = new Set<string>();
    const particles: Particle[] = [];
    const floats: FloatingText[] = [];

    const spawnBurst = (x: number, y: number, color: string, count = 18) => {
      if (reducedMotion) return;
      for (let i = 0; i < count; i += 1) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 65 + Math.random() * 165;
        particles.push({
          x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 45,
          life: 0.75, maxLife: 0.75, color, size: 3 + Math.random() * 3.5,
        });
      }
    };
    const spawnFloat = (x: number, y: number, text: string, color = '#fde047') => {
      floats.push({ x, y, text, color, life: 1.15 });
    };

    const tickEffects = (dt: number) => {
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i]!;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = floats.length - 1; i >= 0; i -= 1) {
        const f = floats[i]!;
        f.y -= 36 * dt;
        f.life -= dt;
        if (f.life <= 0) floats.splice(i, 1);
      }
    };

    const drawEffects = () => {
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      for (const f of floats) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, f.life * 1.4);
        ctx.font = '800 22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(f.text, f.x + 2, f.y + 2);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.restore();
      }
    };

    // =========================================================================
    // 1. FOOTBALL: FULLSCREEN 3D-PERSPECTIVE PENALTY & FREE-KICK ARENA
    // =========================================================================
    const fb = {
      round: 1,
      maxRounds: 5,
      score: 0,
      streak: 0,
      aimX: 0.5, // 0..1 across goal width
      aimY: 0.42, // 0..1 top to bottom inside goal
      keeperX: 0.5,
      keeperDir: 1,
      keeperTargetX: 0.5,
      wind: (Math.random() - 0.5) * 0.14,
      charging: false,
      power: 0,
      powerDir: 1,
      shot: null as null | { t: number; startX: number; startY: number; targetX: number; targetY: number; curve: number; resolved: boolean },
      netRipple: 0,
    };

    // =========================================================================
    // 2. BASKETBALL: FULLSCREEN 2D PHYSICS ARC COURT (45s + STREAK FIRE)
    // =========================================================================
    const bb = {
      score: 0,
      streak: 0,
      shots: 0,
      timeLeft: 45,
      spotIdx: 0, // changes shooting distance & arc!
      charging: false,
      power: 0.48,
      powerDir: 1,
      angleDeg: 58,
      dragStart: null as null | { x: number; y: number },
      dragNow: null as null | { x: number; y: number },
      ball: null as null | { x: number; y: number; vx: number; vy: number; money: boolean; scored: boolean; hitRim: boolean; trail: Array<{ x: number; y: number }> },
      netSwish: 0,
    };

    // =========================================================================
    // 3. BADMINTON: FULLSCREEN SIDE-VIEW 1v1 VS AI (FIRST TO 7)
    // =========================================================================
    const bd = {
      pScore: 0,
      aiScore: 0,
      rally: 0,
      bestRally: 0,
      playerX: 0.24,
      playerSwing: 0,
      aiX: 0.76,
      aiSwing: 0,
      shuttle: { x: 0.28, y: 0.42, vx: 0.36, vy: -0.34, smash: false, trail: [] as Array<{ x: number; y: number }> },
      servePause: 0.4,
      pointerXNorm: null as number | null,
    };

    // =========================================================================
    // 4. SWIMMING: FULLSCREEN 5-LANE 50M CHAMPIONSHIP WITH L/R RHYTHM + BOOST
    // =========================================================================
    const sw = {
      lanes: [0, 0, 0, 0, 0], // meters 0..50
      vel: [3.6, 4.1, 1.4, 3.9, 3.4],
      aiBase: [3.95, 4.45, 0, 4.2, 3.7],
      lastSide: '' as '' | 'left' | 'right',
      stamina: 65,
      boostTimer: 0,
      elapsed: 0,
      strokeAnim: 0,
      ripples: [] as Array<{ x: number; y: number; r: number; a: number }>,
    };

    // Initial HUD text
    if (activity.sport === 'football') {
      setSubMetric('Lượt 1/5');
      setStatusBanner('Di chuột ngắm góc khung thành · Giữ Space/Click để lấy lực rồi thả!');
    } else if (activity.sport === 'basketball') {
      setSubMetric('45s · Chuỗi 0');
      setStatusBanner('Kéo thả trên sân để chỉnh quỹ đạo (hoặc giữ Space rồi thả để ném)!');
    } else if (activity.sport === 'badminton') {
      setSubMetric('Bạn 0 – 0 AI · Chạm 7 thắng');
      setStatusBanner('Di chuyển A/D (hoặc di chuột) đón cầu · Bấm Space/Click để đánh & Đập cầu!');
    } else {
      setSubMetric('0.0m / 50m · Hạng 3/5');
      setStatusBanner('Bấm luân phiên A – D (hoặc Trái – Phải) để bơi · Space để Bứt tốc cá heo!');
    }

    const fireFootballShot = (powerRatio: number) => {
      if (fb.shot || ended) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const goalW = Math.min(W * 0.56, 560);
      const goalH = Math.min(H * 0.34, 240);
      const goalLeft = (W - goalW) / 2;
      const goalTop = H * 0.18;
      // Overpower > 0.92 lifts shot slightly high toward crossbar
      const liftErr = powerRatio > 0.9 ? (powerRatio - 0.9) * 1.9 : 0;
      const finalAimX = Math.max(-0.08, Math.min(1.08, fb.aimX + fb.wind));
      const finalAimY = Math.max(-0.18, Math.min(0.96, fb.aimY - liftErr));
      fb.keeperTargetX = Math.max(0.12, Math.min(0.88, fb.keeperX + (Math.random() - 0.5) * 0.52));
      fb.shot = {
        t: 0,
        startX: W / 2,
        startY: H * 0.84,
        targetX: goalLeft + finalAimX * goalW,
        targetY: goalTop + finalAimY * goalH,
        curve: fb.wind * goalW * 0.8,
        resolved: false,
      };
      fb.charging = false;
      fb.power = 0;
    };

    const fireBasketballShot = (vx: number, vy: number) => {
      if (bb.ball || ended) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const spots = [0.22, 0.32, 0.16, 0.38, 0.12];
      const px = W * (spots[bb.spotIdx % spots.length] ?? 0.25);
      const py = H * 0.72;
      bb.shots += 1;
      const isMoney = bb.shots % 5 === 0;
      bb.ball = { x: px, y: py, vx, vy, money: isMoney, scored: false, hitRim: false, trail: [] };
      bb.charging = false;
      bb.dragStart = null;
      bb.dragNow = null;
    };

    const swingBadminton = () => {
      if (ended) return;
      bd.playerSwing = 0.28;
      const dist = Math.hypot(bd.shuttle.x - bd.playerX, bd.shuttle.y - 0.72);
      const inHoriz = Math.abs(bd.shuttle.x - bd.playerX) < 0.14 && bd.shuttle.x < 0.5;
      const inVert = bd.shuttle.y > 0.3 && bd.shuttle.y < 0.86;
      if (inHoriz && inVert && dist < 0.36) {
        const isSmash = bd.shuttle.y < 0.56;
        bd.rally += 1;
        bd.bestRally = Math.max(bd.bestRally, bd.rally);
        bd.shuttle.smash = isSmash;
        bd.shuttle.vx = isSmash ? 0.74 : 0.44 + Math.random() * 0.14;
        bd.shuttle.vy = isSmash ? 0.08 : -0.52 - Math.random() * 0.1;
        const W = window.innerWidth;
        const H = window.innerHeight;
        spawnBurst(bd.shuttle.x * W, bd.shuttle.y * H, isSmash ? '#facc15' : '#38bdf8', isSmash ? 22 : 10);
        if (isSmash) {
          spawnFloat(bd.shuttle.x * W, bd.shuttle.y * H - 20, '⚡ SMASH!!', '#fde047');
        }
        setStatusBanner(isSmash ? '⚡ Cú Đập cầu cháy sân!' : `Chuỗi rally: ${bd.rally} nhịp!`);
      }
    };

    const strokeSwim = (side: 'left' | 'right') => {
      if (ended) return;
      const isAlt = sw.lastSide !== side;
      sw.lastSide = side;
      sw.strokeAnim += 1;
      const boost = isAlt ? 1.55 : 0.55;
      sw.vel[2] = Math.min(6.4, (sw.vel[2] ?? 1) + boost);
      if (isAlt) sw.stamina = Math.min(100, sw.stamina + 9);
      const W = window.innerWidth;
      const H = window.innerHeight;
      const px = W * 0.12 + ((sw.lanes[2] ?? 0) / 50) * (W * 0.76);
      const py = H * 0.5;
      sw.ripples.push({ x: px - 12, y: py, r: 6, a: 0.75 });
    };

    const triggerSwimBoost = () => {
      if (ended || sw.stamina < 35 || sw.boostTimer > 0) return;
      sw.stamina = Math.max(0, sw.stamina - 40);
      sw.boostTimer = 1.35;
      sw.vel[2] = 7.4;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const px = W * 0.12 + ((sw.lanes[2] ?? 0) / 50) * (W * 0.76);
      spawnBurst(px, H * 0.5, '#38bdf8', 18);
      spawnFloat(px, H * 0.44, '⚡ BỨT TỐC CÁ HEO!', '#67e8f9');
    };

    actionRef.current = (kind = 'primary') => {
      if (ended) return;
      if (activity.sport === 'football') {
        if (!fb.shot) {
          if (fb.charging) fireFootballShot(fb.power);
          else { fb.charging = true; fb.power = 0.2; fb.powerDir = 1; }
        }
      } else if (activity.sport === 'basketball') {
        if (!bb.ball) {
          const W = window.innerWidth;
          const hoopX = W * 0.8;
          const spots = [0.22, 0.32, 0.16, 0.38, 0.12];
          const px = W * (spots[bb.spotIdx % spots.length] ?? 0.25);
          const dx = hoopX - px;
          // Power around 0.55..0.72 hits ideal parabolic arc!
          const p = bb.charging ? bb.power : 0.62;
          const speed = Math.sqrt(Math.max(300, dx) * 980) * (0.72 + p * 0.5);
          const rad = (bb.angleDeg * Math.PI) / 180;
          fireBasketballShot(Math.cos(rad) * speed, -Math.sin(rad) * speed);
        }
      } else if (activity.sport === 'badminton') {
        swingBadminton();
      } else if (activity.sport === 'swimming') {
        if (kind === 'left') strokeSwim('left');
        else if (kind === 'right') strokeSwim('right');
        else if (kind === 'boost') triggerSwimBoost();
        else strokeSwim(sw.lastSide === 'left' ? 'right' : 'left');
      }
    };

    releaseRef.current = () => {
      if (ended) return;
      if (activity.sport === 'football' && fb.charging) {
        fireFootballShot(fb.power);
      } else if (activity.sport === 'basketball' && bb.charging) {
        actionRef.current('primary');
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys.add(k);
      if (ended) return;
      if (k === ' ') {
        e.preventDefault();
        if (e.repeat) return;
        if (activity.sport === 'football') {
          if (!fb.shot && !fb.charging) { fb.charging = true; fb.power = 0.18; fb.powerDir = 1; }
        } else if (activity.sport === 'basketball') {
          if (!bb.ball && !bb.charging) { bb.charging = true; bb.power = 0.25; bb.powerDir = 1; }
        } else if (activity.sport === 'badminton') {
          swingBadminton();
        } else if (activity.sport === 'swimming') {
          triggerSwimBoost();
        }
      } else if (activity.sport === 'swimming' && !e.repeat) {
        if (k === 'a' || k === 'arrowleft') { e.preventDefault(); strokeSwim('left'); }
        if (k === 'd' || k === 'arrowright') { e.preventDefault(); strokeSwim('right'); }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keys.delete(k);
      if (k === ' ') releaseRef.current();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (ended) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const W = rect.width;
      const H = rect.height;

      if (activity.sport === 'football') {
        const goalW = Math.min(W * 0.56, 560);
        const goalH = Math.min(H * 0.34, 240);
        const goalLeft = (W - goalW) / 2;
        const goalTop = H * 0.18;
        fb.aimX = Math.max(0.02, Math.min(0.98, (x - goalLeft) / goalW));
        fb.aimY = Math.max(0.06, Math.min(0.92, (y - goalTop) / goalH));
        if (!fb.shot) { fb.charging = true; fb.power = 0.25; fb.powerDir = 1; }
      } else if (activity.sport === 'basketball') {
        if (!bb.ball) {
          bb.dragStart = { x, y };
          bb.dragNow = { x, y };
        }
      } else if (activity.sport === 'badminton') {
        bd.pointerXNorm = Math.max(0.07, Math.min(0.46, x / W));
        swingBadminton();
      } else if (activity.sport === 'swimming') {
        strokeSwim(x < W / 2 ? 'left' : 'right');
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (ended) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const W = rect.width;
      const H = rect.height;

      if (activity.sport === 'football' && !fb.shot) {
        const goalW = Math.min(W * 0.56, 560);
        const goalH = Math.min(H * 0.34, 240);
        const goalLeft = (W - goalW) / 2;
        const goalTop = H * 0.18;
        fb.aimX = Math.max(0.02, Math.min(0.98, (x - goalLeft) / goalW));
        fb.aimY = Math.max(0.06, Math.min(0.92, (y - goalTop) / goalH));
      } else if (activity.sport === 'basketball' && bb.dragStart) {
        bb.dragNow = { x, y };
      } else if (activity.sport === 'badminton') {
        bd.pointerXNorm = Math.max(0.07, Math.min(0.46, x / W));
      }
    };

    const onPointerUp = () => {
      if (ended) return;
      if (activity.sport === 'football' && fb.charging) {
        fireFootballShot(fb.power);
      } else if (activity.sport === 'basketball' && bb.dragStart && bb.dragNow) {
        const dx = bb.dragStart.x - bb.dragNow.x;
        const dy = bb.dragStart.y - bb.dragNow.y;
        if (Math.hypot(dx, dy) > 18) {
          const scale = 5.4;
          fireBasketballShot(Math.max(180, Math.min(980, dx * scale)), Math.min(-240, Math.max(-1080, dy * scale)));
        } else {
          // Short tap shoots a crisp auto-arc!
          bb.dragStart = null;
          bb.dragNow = null;
          actionRef.current('primary');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // =========================================================================
    // MAIN 60FPS GAME LOOP & RENDERER
    // =========================================================================
    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const W = window.innerWidth;
      const H = window.innerHeight;
      const speedMul = reducedMotion ? 0.72 : 1;

      if (activity.sport === 'football') {
        // --- UPDATE FOOTBALL ---
        if (!ended) {
          const moveAim = 0.65 * dt;
          if (keys.has('a') || keys.has('arrowleft')) fb.aimX = Math.max(0.04, fb.aimX - moveAim);
          if (keys.has('d') || keys.has('arrowright')) fb.aimX = Math.min(0.96, fb.aimX + moveAim);
          if (keys.has('w') || keys.has('arrowup')) fb.aimY = Math.max(0.08, fb.aimY - moveAim);
          if (keys.has('s') || keys.has('arrowdown')) fb.aimY = Math.min(0.9, fb.aimY + moveAim);
          if (fb.charging) {
            fb.power += fb.powerDir * 1.25 * speedMul * dt;
            if (fb.power >= 1) { fb.power = 1; fb.powerDir = -1; }
            if (fb.power <= 0.12) { fb.power = 0.12; fb.powerDir = 1; }
          }
          if (!fb.shot) {
            fb.keeperX += fb.keeperDir * 0.42 * speedMul * dt;
            if (fb.keeperX > 0.82) { fb.keeperX = 0.82; fb.keeperDir = -1; }
            if (fb.keeperX < 0.18) { fb.keeperX = 0.18; fb.keeperDir = 1; }
          } else {
            fb.shot.t += dt * 1.95;
            fb.keeperX += (fb.keeperTargetX - fb.keeperX) * Math.min(1, dt * 6);
            if (fb.shot.t >= 1 && !fb.shot.resolved) {
              fb.shot.resolved = true;
              const goalW = Math.min(W * 0.56, 560);
              const goalH = Math.min(H * 0.34, 240);
              const goalLeft = (W - goalW) / 2;
              const goalTop = H * 0.18;
              const rx = (fb.shot.targetX - goalLeft) / goalW;
              const ry = (fb.shot.targetY - goalTop) / goalH;
              const keeperScreenX = goalLeft + fb.keeperX * goalW;
              const distKeeper = Math.hypot(fb.shot.targetX - keeperScreenX, fb.shot.targetY - (goalTop + goalH * 0.62));

              if (rx < 0.02 || rx > 0.98 || ry < 0.02) {
                fb.streak = 0;
                spawnBurst(fb.shot.targetX, Math.max(goalTop, fb.shot.targetY), '#f87171', 12);
                spawnFloat(fb.shot.targetX, Math.max(goalTop, fb.shot.targetY), 'CHỆCH XÀ NGANG!', '#fca5a5');
                setStatusBanner('Bóng vọt xà / chệch cột! Giữ lực ở vùng xanh để sút chuẩn hơn.');
              } else if (distKeeper < goalW * 0.13) {
                fb.streak = 0;
                spawnBurst(keeperScreenX, goalTop + goalH * 0.6, '#60a5fa', 14);
                spawnFloat(keeperScreenX, goalTop + goalH * 0.45, 'THỦ MÔN CẢN PHÁ!', '#93c5fd');
                setStatusBanner('Thủ môn đổ người quá nhanh! Thử nhắm góc cao chữ A!');
              } else {
                const topCorner = (rx <= 0.22 || rx >= 0.78) && ry <= 0.38;
                fb.streak += 1;
                const pts = (topCorner ? 3 : 1) + (fb.streak >= 3 ? 1 : 0);
                fb.score += pts;
                fb.netRipple = 1;
                setScore(fb.score);
                spawnBurst(fb.shot.targetX, fb.shot.targetY, topCorner ? '#facc15' : '#4ade80', topCorner ? 28 : 18);
                spawnFloat(fb.shot.targetX, fb.shot.targetY - 12, topCorner ? `SIÊU PHẨM GÓC A! +${pts}` : `VÀO!! +${pts}`, topCorner ? '#fde047' : '#86efac');
                setStatusBanner(topCorner ? `🔥 Góc chữ A tuyệt đẹp! Chuỗi ${fb.streak} bàn liên tiếp!` : `⚽ VÀO LƯỚI! Tổng ${fb.score} điểm!`);
              }
            }
            if (fb.shot.t >= 1.65) {
              fb.shot = null;
              if (fb.round >= fb.maxRounds) {
                ended = true;
                finishMatch(fb.score, `Kết thúc 5 lượt sút phạt · Tổng ${fb.score} điểm!`);
              } else {
                fb.round += 1;
                fb.wind = (Math.random() - 0.5) * 0.16;
                setSubMetric(`Lượt ${fb.round}/${fb.maxRounds} · Gió ${fb.wind >= 0 ? '→' : '←'} ${Math.abs(fb.wind * 18).toFixed(1)}m/s`);
              }
            }
          }
          if (fb.netRipple > 0) fb.netRipple = Math.max(0, fb.netRipple - dt * 2.2);
        }

        // --- DRAW FOOTBALL STADIUM ---
        const sky = ctx.createLinearGradient(0, 0, 0, H * 0.55);
        sky.addColorStop(0, '#0f2744');
        sky.addColorStop(1, '#22577a');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H * 0.55);

        // Stadium stands silhouette & floodlights
        ctx.fillStyle = '#18344c';
        ctx.fillRect(0, H * 0.38, W, H * 0.16);
        for (const lx of [W * 0.16, W * 0.84]) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(lx, H * 0.14, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(254,240,138,0.12)';
          ctx.beginPath();
          ctx.arc(lx, H * 0.14, 54, 0, Math.PI * 2);
          ctx.fill();
        }

        // Mowed stadium pitch with perspective stripes
        for (let i = 0; i < 8; i += 1) {
          const y0 = H * 0.48 + (H * 0.52 * i) / 8;
          const y1 = H * 0.48 + (H * 0.52 * (i + 1)) / 8;
          ctx.fillStyle = i % 2 === 0 ? '#27794a' : '#2d8954';
          ctx.fillRect(0, y0, W, y1 - y0 + 1);
        }
        // Penalty box lines
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(W * 0.14, H * 0.54);
        ctx.lineTo(W * 0.86, H * 0.54);
        ctx.lineTo(W * 0.94, H * 0.86);
        ctx.lineTo(W * 0.06, H * 0.86);
        ctx.closePath();
        ctx.stroke();

        // 3D Goal Net & Frame
        const goalW = Math.min(W * 0.56, 560);
        const goalH = Math.min(H * 0.34, 240);
        const goalLeft = (W - goalW) / 2;
        const goalTop = H * 0.18;
        const ripple = Math.sin(now / 40) * fb.netRipple * 8;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
        ctx.fillRect(goalLeft, goalTop, goalW, goalH);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.2;
        for (let gx = goalLeft; gx <= goalLeft + goalW; gx += 22) {
          ctx.beginPath();
          ctx.moveTo(gx, goalTop);
          ctx.lineTo(gx + ripple, goalTop + goalH);
          ctx.stroke();
        }
        for (let gy = goalTop; gy <= goalTop + goalH; gy += 22) {
          ctx.beginPath();
          ctx.moveTo(goalLeft, gy);
          ctx.lineTo(goalLeft + goalW, gy + ripple * 0.4);
          ctx.stroke();
        }
        // Bonus top-corner rings (+3!)
        for (const cx of [goalLeft + goalW * 0.12, goalLeft + goalW * 0.88]) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, goalTop + goalH * 0.2, 24, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#fde047';
          ctx.font = '800 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('+3', cx, goalTop + goalH * 0.2 + 4);
        }
        // White steel goal posts
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(goalLeft, goalTop + goalH);
        ctx.lineTo(goalLeft, goalTop);
        ctx.lineTo(goalLeft + goalW, goalTop);
        ctx.lineTo(goalLeft + goalW, goalTop + goalH);
        ctx.stroke();

        // Goalkeeper
        const kx = goalLeft + fb.keeperX * goalW;
        const ky = goalTop + goalH * 0.66;
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(kx, goalTop + goalH - 4, 24, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(kx - 16, ky - 26, 32, 34);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(kx - 14, ky + 8, 28, 18);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(kx, ky - 36, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(kx - 24, ky - 14, 9, 0, Math.PI * 2);
        ctx.arc(kx + 24, ky - 14, 9, 0, Math.PI * 2);
        ctx.fill();

        // Aim target reticle
        if (!fb.shot && !ended) {
          const ax = goalLeft + fb.aimX * goalW;
          const ay = goalTop + fb.aimY * goalH;
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(ax, ay, 18, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(ax - 24, ay); ctx.lineTo(ax + 24, ay);
          ctx.moveTo(ax, ay - 24); ctx.lineTo(ax, ay + 24);
          ctx.stroke();
        }

        // Power bar while charging
        if (fb.charging) {
          const bw = 220;
          const bx = W / 2 - bw / 2;
          const by = H * 0.91;
          ctx.fillStyle = 'rgba(15,23,42,0.75)';
          ctx.fillRect(bx, by, bw, 16);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(bx + bw * 0.52, by, bw * 0.34, 16);
          ctx.fillStyle = fb.power > 0.88 ? '#ef4444' : '#fde047';
          ctx.fillRect(bx + 2, by + 2, (bw - 4) * fb.power, 12);
        }

        // Soccer Ball (3D shrinking projection!)
        let bx = W / 2;
        let by = H * 0.84;
        let br = 22;
        if (fb.shot) {
          const t = Math.min(1, fb.shot.t);
          const arcY = -Math.sin(t * Math.PI) * 95;
          const curveX = Math.sin(t * Math.PI) * fb.shot.curve;
          bx = fb.shot.startX + (fb.shot.targetX - fb.shot.startX) * t + curveX;
          by = fb.shot.startY + (fb.shot.targetY - fb.shot.startY) * t + arcY;
          br = 22 * (1 - t * 0.55);
        }
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(bx, Math.min(H * 0.86, by + br + 6), br * 0.9, br * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(bx, by, br * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else if (activity.sport === 'basketball') {
        // --- UPDATE BASKETBALL ---
        const hoopX = W * 0.8;
        const hoopY = H * 0.36;
        const rimLeft = hoopX - 34;
        const rimRight = hoopX + 34;
        const boardX = hoopX + 42;
        const spots = [0.22, 0.32, 0.16, 0.38, 0.12];
        const shooterX = W * (spots[bb.spotIdx % spots.length] ?? 0.25);
        const shooterY = H * 0.72;

        if (!ended) {
          bb.timeLeft = Math.max(0, bb.timeLeft - dt);
          setSubMetric(`${Math.ceil(bb.timeLeft)}s · Chuỗi ${bb.streak}${bb.streak >= 2 ? ' 🔥' : ''}`);
          if (bb.timeLeft <= 0 && !bb.ball) {
            ended = true;
            finishMatch(bb.score, `Hết giờ 45 giây · Tổng ${bb.score} điểm!`);
          }
          if (bb.charging) {
            bb.power += bb.powerDir * 0.95 * speedMul * dt;
            if (bb.power >= 1) { bb.power = 1; bb.powerDir = -1; }
            if (bb.power <= 0.18) { bb.power = 0.18; bb.powerDir = 1; }
          }
          if (bb.ball) {
            const b = bb.ball;
            const prevY = b.y;
            b.trail.push({ x: b.x, y: b.y });
            if (b.trail.length > 14) b.trail.shift();
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.vy += 980 * dt;

            // Backboard bounce
            if (b.x + 15 >= boardX && b.x - 15 <= boardX + 12 && b.y >= hoopY - 72 && b.y <= hoopY + 18 && b.vx > 0) {
              b.x = boardX - 16;
              b.vx = -b.vx * 0.65;
              b.hitRim = true;
            }
            // Rim edge bounces
            for (const rx of [rimLeft, rimRight]) {
              const dist = Math.hypot(b.x - rx, b.y - hoopY);
              if (dist < 18) {
                const nx = (b.x - rx) / Math.max(1, dist);
                const ny = (b.y - hoopY) / Math.max(1, dist);
                b.vx = nx * Math.hypot(b.vx, b.vy) * 0.55;
                b.vy = ny * Math.hypot(b.vx, b.vy) * 0.55;
                b.x = rx + nx * 19;
                b.y = hoopY + ny * 19;
                b.hitRim = true;
              }
            }
            // Score check: crossing downward cleanly through the rim!
            if (!b.scored && prevY <= hoopY && b.y > hoopY && b.x > rimLeft + 4 && b.x < rimRight - 4 && b.vy > 0) {
              b.scored = true;
              bb.streak += 1;
              bb.netSwish = 1;
              const isThree = shooterX < W * 0.28;
              const base = (isThree ? 3 : 2) * (b.money ? 2 : 1);
              const bonus = (!b.hitRim ? 1 : 0) + (bb.streak >= 2 ? 1 : 0);
              const total = base + bonus;
              bb.score += total;
              setScore(bb.score);
              bb.spotIdx += 1;
              spawnBurst(hoopX, hoopY + 14, bb.streak >= 2 ? '#f97316' : '#4ade80', 26);
              spawnFloat(hoopX, hoopY - 24, `${!b.hitRim ? 'SWISH!' : 'VÀO RỔ!'} +${total}${bb.streak >= 2 ? ' 🔥' : ''}`, '#fde047');
              setStatusBanner(b.money ? `🌟 Bóng Vàng x2! +${total} điểm!` : `🏀 Chuỗi ${bb.streak} cú vào liên tiếp!`);
            }
            if (b.y > H + 40 || b.x > W + 60 || b.x < -60) {
              if (!b.scored) {
                bb.streak = 0;
                setStatusBanner('Trượt rổ! Kéo ngắn hơn hoặc chỉnh góc cao hơn một chút.');
              }
              bb.ball = null;
            }
          }
          if (bb.netSwish > 0) bb.netSwish = Math.max(0, bb.netSwish - dt * 2.5);
        }

        // --- DRAW BASKETBALL ARENA ---
        ctx.fillStyle = '#132c42';
        ctx.fillRect(0, 0, W, H * 0.72);
        // Court floor (CVP green-teal PVC!)
        ctx.fillStyle = '#1e745c';
        ctx.fillRect(0, H * 0.72, W, H * 0.28);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.72);
        ctx.lineTo(W, H * 0.72);
        ctx.stroke();

        // Grandstand silhouette in background
        ctx.fillStyle = '#1b3d5a';
        ctx.fillRect(W * 0.08, H * 0.24, W * 0.84, H * 0.34);
        ctx.fillStyle = '#2563eb';
        for (let r = 0; r < 3; r += 1) {
          for (let c = 0; c < 14; c += 1) {
            ctx.fillRect(W * 0.12 + c * (W * 0.055), H * 0.29 + r * 30, W * 0.036, 16);
          }
        }

        // Tempered-glass backboard & steel pole
        ctx.fillStyle = '#475569';
        ctx.fillRect(boardX + 10, hoopY - 10, 14, H * 0.72 - hoopY + 10);
        ctx.fillStyle = 'rgba(226, 240, 250, 0.88)';
        ctx.fillRect(boardX, hoopY - 74, 12, 96);
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 3;
        ctx.strokeRect(boardX, hoopY - 40, 12, 34);

        // Net & orange rim
        const swish = Math.sin(now / 35) * bb.netSwish * 9;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2;
        for (let i = 0; i <= 5; i += 1) {
          const nx = rimLeft + (i * 68) / 5;
          ctx.beginPath();
          ctx.moveTo(nx, hoopY);
          ctx.lineTo(hoopX - 20 + (i * 40) / 5 + swish, hoopY + 46);
          ctx.stroke();
        }
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(rimLeft, hoopY);
        ctx.lineTo(rimRight + 8, hoopY);
        ctx.stroke();

        // Shooter marker on court
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.ellipse(shooterX, H * 0.76, 26, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dotted parabolic aim preview (when dragging or holding Space!)
        if (!bb.ball && !ended) {
          let previewVx = 0;
          let previewVy = 0;
          let showPreview = false;
          if (bb.dragStart && bb.dragNow) {
            const dx = bb.dragStart.x - bb.dragNow.x;
            const dy = bb.dragStart.y - bb.dragNow.y;
            if (Math.hypot(dx, dy) > 12) {
              previewVx = Math.max(180, Math.min(980, dx * 5.4));
              previewVy = Math.min(-240, Math.max(-1080, dy * 5.4));
              showPreview = true;
            }
          } else if (bb.charging) {
            const speed = Math.sqrt(Math.max(300, hoopX - shooterX) * 980) * (0.72 + bb.power * 0.5);
            const rad = (bb.angleDeg * Math.PI) / 180;
            previewVx = Math.cos(rad) * speed;
            previewVy = -Math.sin(rad) * speed;
            showPreview = true;
          }
          if (showPreview) {
            ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
            for (let step = 1; step <= 11; step += 1) {
              const t = step * 0.085;
              const px = shooterX + previewVx * t;
              const py = shooterY + previewVy * t + 0.5 * 980 * t * t;
              ctx.beginPath();
              ctx.arc(px, py, Math.max(2.5, 6 - step * 0.3), 0, Math.PI * 2);
              ctx.fill();
            }
          }
          // Held basketball ready to shoot
          const nextMoney = (bb.shots + 1) % 5 === 0;
          ctx.fillStyle = nextMoney ? '#facc15' : '#ea580c';
          ctx.beginPath();
          ctx.arc(shooterX, shooterY, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Flying Basketball + ON FIRE trail
        if (bb.ball) {
          const b = bb.ball;
          for (let i = 0; i < b.trail.length; i += 1) {
            const pt = b.trail[i]!;
            ctx.fillStyle = bb.streak >= 2 ? `rgba(251, 146, 60, ${i / 18})` : `rgba(253, 224, 71, ${i / 28})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4 + i * 0.7, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = b.money ? '#facc15' : '#ea580c';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else if (activity.sport === 'badminton') {
        // --- UPDATE BADMINTON 1v1 ---
        if (!ended) {
          const moveSpd = 0.62 * dt;
          if (keys.has('a') || keys.has('arrowleft')) { bd.playerX = Math.max(0.07, bd.playerX - moveSpd); bd.pointerXNorm = null; }
          if (keys.has('d') || keys.has('arrowright')) { bd.playerX = Math.min(0.46, bd.playerX + moveSpd); bd.pointerXNorm = null; }
          if (bd.pointerXNorm !== null) {
            bd.playerX += (bd.pointerXNorm - bd.playerX) * Math.min(1, dt * 12);
          }
          if (bd.playerSwing > 0) bd.playerSwing = Math.max(0, bd.playerSwing - dt);
          if (bd.aiSwing > 0) bd.aiSwing = Math.max(0, bd.aiSwing - dt);

          if (bd.servePause > 0) {
            bd.servePause -= dt;
          } else {
            const s = bd.shuttle;
            s.trail.push({ x: s.x, y: s.y });
            if (s.trail.length > 10) s.trail.shift();
            s.x += s.vx * dt * speedMul;
            s.y += s.vy * dt * speedMul;
            s.vy += 0.68 * dt * speedMul;
            s.vx *= 1 - 0.32 * dt; // shuttlecock air drag!

            // Center net collision
            if (Math.abs(s.x - 0.5) < 0.015 && s.y > 0.6) {
              s.vx = -s.vx * 0.4;
              s.x = s.x < 0.5 ? 0.48 : 0.52;
            }
            // Side wall bounce
            if (s.x < 0.04) { s.x = 0.04; s.vx = Math.abs(s.vx) * 0.5; }
            if (s.x > 0.96) { s.x = 0.96; s.vx = -Math.abs(s.vx) * 0.5; }

            // AI opponent movement & return
            const aiTarget = s.x > 0.48 ? Math.max(0.55, Math.min(0.92, s.x)) : 0.75;
            bd.aiX += Math.sign(aiTarget - bd.aiX) * Math.min(Math.abs(aiTarget - bd.aiX), 0.46 * speedMul * dt);
            if (s.x > 0.54 && s.vx > 0 && Math.abs(s.x - bd.aiX) < 0.08 && s.y > 0.34 && s.y < 0.8) {
              // Fast smash can beat AI if AI is slightly out of position!
              const missChance = s.smash ? 0.42 : 0.1;
              if (Math.random() > missChance) {
                bd.aiSwing = 0.25;
                s.smash = false;
                s.vx = -(0.42 + Math.random() * 0.16);
                s.vy = -(0.48 + Math.random() * 0.14);
                spawnBurst(s.x * W, s.y * H, '#60a5fa', 8);
              }
            }

            // Floor landing -> award point!
            if (s.y >= 0.82) {
              const playerWonPoint = s.x >= 0.5;
              if (playerWonPoint) {
                bd.pScore += 1;
                setScore(bd.pScore);
                spawnBurst(s.x * W, 0.82 * H, '#4ade80', 22);
                spawnFloat(s.x * W, 0.72 * H, '+1 ĐIỂM!', '#86efac');
                setStatusBanner(`🏸 Ghi điểm! Tỉ số ${bd.pScore} – ${bd.aiScore}`);
              } else {
                bd.aiScore += 1;
                spawnBurst(s.x * W, 0.82 * H, '#f87171', 14);
                spawnFloat(s.x * W, 0.72 * H, 'ĐỐI THỦ GHI ĐIỂM', '#fca5a5');
                setStatusBanner(`Đối thủ ghi điểm (${bd.pScore} – ${bd.aiScore}). Di chuyển nhanh hơn nhé!`);
              }
              setSubMetric(`Bạn ${bd.pScore} – ${bd.aiScore} AI · Rally max ${bd.bestRally}`);
              bd.rally = 0;

              if (bd.pScore >= 7 || bd.aiScore >= 7) {
                ended = true;
                const finalPts = bd.pScore * 2 + bd.bestRally;
                finishMatch(
                  finalPts,
                  bd.pScore >= 7
                    ? `🏆 CHIẾN THẮNG ${bd.pScore}–${bd.aiScore}! Tổng ${finalPts} điểm (Rally max ${bd.bestRally})!`
                    : `Kết thúc trận ${bd.pScore}–${bd.aiScore} · Tổng ${finalPts} điểm!`,
                );
              } else {
                // Next serve
                bd.servePause = 0.65;
                bd.shuttle = {
                  x: playerWonPoint ? 0.28 : 0.72,
                  y: 0.44,
                  vx: playerWonPoint ? 0.38 : -0.38,
                  vy: -0.34,
                  smash: false,
                  trail: [],
                };
              }
            }
          }
        }

        // --- DRAW BADMINTON COURT ---
        ctx.fillStyle = '#12283d';
        ctx.fillRect(0, 0, W, H * 0.82);
        ctx.fillStyle = '#1d765c';
        ctx.fillRect(0, H * 0.82, W, H * 0.18);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(W * 0.05, H * 0.82);
        ctx.lineTo(W * 0.95, H * 0.82);
        ctx.stroke();

        // Center Badminton Net
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(W * 0.5 - 3, H * 0.58, 6, H * 0.24);
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1.5;
        for (let ny = H * 0.59; ny < H * 0.82; ny += 12) {
          ctx.beginPath();
          ctx.moveTo(W * 0.5 - 3, ny);
          ctx.lineTo(W * 0.5 + 3, ny);
          ctx.stroke();
        }

        // Draw Player (left) & AI (right)
        const drawRacketPlayer = (pxNorm: number, swing: number, jersey: string, facingRight: boolean) => {
          const px = pxNorm * W;
          const py = H * 0.82;
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.beginPath();
          ctx.ellipse(px, py + 2, 20, 6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(px - 10, py - 24, 20, 24);
          ctx.fillStyle = jersey;
          ctx.fillRect(px - 13, py - 54, 26, 32);
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(px, py - 66, 12, 0, Math.PI * 2);
          ctx.fill();
          // Racket arc
          const dir = facingRight ? 1 : -1;
          const ang = (swing > 0 ? -1.1 : -0.3) * dir;
          ctx.save();
          ctx.translate(px + dir * 12, py - 44);
          ctx.rotate(ang);
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(dir * 24, -26);
          ctx.stroke();
          ctx.strokeStyle = '#fde047';
          ctx.beginPath();
          ctx.ellipse(dir * 30, -34, 11, 14, dir * 0.4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        };
        drawRacketPlayer(bd.playerX, bd.playerSwing, '#38bdf8', true);
        drawRacketPlayer(bd.aiX, bd.aiSwing, '#f43f5e', false);

        // Shuttlecock & trail
        const s = bd.shuttle;
        for (let i = 0; i < s.trail.length; i += 1) {
          const pt = s.trail[i]!;
          ctx.fillStyle = s.smash ? `rgba(250, 204, 21, ${i / 12})` : `rgba(255,255,255,${i / 20})`;
          ctx.beginPath();
          ctx.arc(pt.x * W, pt.y * H, 3 + i * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s.x * W, s.y * H, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = s.smash ? '#facc15' : '#ef4444';
        ctx.beginPath();
        ctx.arc(s.x * W, s.y * H, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // --- UPDATE SWIMMING 50M ---
        if (!ended) {
          sw.elapsed += dt;
          if (sw.boostTimer > 0) {
            sw.boostTimer = Math.max(0, sw.boostTimer - dt);
            sw.vel[2] = Math.max(sw.vel[2] ?? 0, 6.8);
          } else {
            sw.vel[2] = Math.max(1.2, (sw.vel[2] ?? 1.2) - 2.6 * dt);
            sw.stamina = Math.min(100, sw.stamina + 6 * dt);
          }
          for (let i = 0; i < 5; i += 1) {
            if (i === 2) {
              sw.lanes[i] = Math.min(50, (sw.lanes[i] ?? 0) + (sw.vel[2] ?? 1.2) * dt);
            } else {
              const wave = Math.sin(now / 500 + i * 1.7) * 0.45;
              sw.lanes[i] = Math.min(50, (sw.lanes[i] ?? 0) + ((sw.aiBase[i] ?? 4) + wave) * speedMul * dt);
            }
          }
          const playerDist = sw.lanes[2] ?? 0;
          const rank = 1 + sw.lanes.filter((d, idx) => idx !== 2 && d > playerDist).length;
          setSubMetric(`${playerDist.toFixed(1)}m / 50m · Hạng ${rank}/5 · ${sw.elapsed.toFixed(1)}s`);
          if (playerDist >= 50) {
            ended = true;
            const res = evaluateSwimmingResult(rank, sw.elapsed);
            finishMatch(res.score, res.feedback);
          }
        }
        for (let i = sw.ripples.length - 1; i >= 0; i -= 1) {
          const r = sw.ripples[i]!;
          r.r += 48 * dt;
          r.a -= 1.1 * dt;
          if (r.a <= 0) sw.ripples.splice(i, 1);
        }

        // --- DRAW 5-LANE CVP INDOOR POOL ---
        ctx.fillStyle = '#d6d0c0';
        ctx.fillRect(0, 0, W, H);
        const poolLeft = W * 0.08;
        const poolW = W * 0.84;
        const poolTop = H * 0.2;
        const poolH = H * 0.62;
        const laneH = poolH / 5;

        // Sky-blue pool water with caustics
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(poolLeft, poolTop, poolW, poolH);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        for (let i = 0; i < 16; i += 1) {
          const wx = poolLeft + ((i * 97 + now * 0.03) % poolW);
          const wy = poolTop + ((i * 53) % poolH);
          ctx.fillRect(wx, wy, 36, 4);
        }

        // 5 Lanes: navy bottom centerlines + end T-marks + blue-yellow-red floating ropes
        for (let i = 0; i < 5; i += 1) {
          const ly = poolTop + i * laneH;
          const cy = ly + laneH / 2;
          ctx.fillStyle = '#0f3d6e';
          ctx.fillRect(poolLeft + 28, cy - 3, poolW - 56, 6);
          ctx.fillRect(poolLeft + 26, cy - 16, 6, 32);
          ctx.fillRect(poolLeft + poolW - 32, cy - 16, 6, 32);
          // Starting block on left deck
          ctx.fillStyle = i === 2 ? '#14b8a6' : '#64748b';
          ctx.fillRect(poolLeft - 24, cy - 12, 20, 24);
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(i + 1), poolLeft - 14, cy + 4);

          if (i > 0) {
            for (let rx = poolLeft; rx < poolLeft + poolW; rx += 14) {
              const nearEnd = rx < poolLeft + 70 || rx > poolLeft + poolW - 70;
              ctx.fillStyle = nearEnd ? '#dc2626' : (Math.floor(rx / 14) % 2 === 0 ? '#1d4ed8' : '#facc15');
              ctx.fillRect(rx, ly - 3, 11, 6);
            }
          }
        }
        // Finish line checkerboard
        ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
        ctx.fillRect(poolLeft + poolW - 8, poolTop, 8, poolH);

        // Water ripples
        for (const r of sw.ripples) {
          ctx.strokeStyle = `rgba(255,255,255,${r.a})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 5 Animated Swimmers
        for (let i = 0; i < 5; i += 1) {
          const dist = sw.lanes[i] ?? 0;
          const sx = poolLeft + 20 + (dist / 50) * (poolW - 44);
          const sy = poolTop + i * laneH + laneH / 2;
          const isPlayer = i === 2;
          const armSwing = Math.sin(now / (isPlayer ? 110 : 150) + i * 2) * 12;
          // Foam wake
          ctx.fillStyle = isPlayer && sw.boostTimer > 0 ? 'rgba(103, 232, 249, 0.7)' : 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.ellipse(sx - 24, sy, 22, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          // Swimmer torso & animated arms
          ctx.fillStyle = isPlayer ? '#fde047' : '#e2e8f0';
          ctx.fillRect(sx - 16, sy - 6, 26, 12);
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(sx + 4, sy - 5);
          ctx.lineTo(sx + 4 + armSwing, sy - 16);
          ctx.moveTo(sx + 4, sy + 5);
          ctx.lineTo(sx + 4 - armSwing, sy + 16);
          ctx.stroke();
          // Swim cap
          ctx.fillStyle = isPlayer ? '#ef4444' : '#1e3a8a';
          ctx.beginPath();
          ctx.arc(sx + 12, sy, 8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Stamina / Dolphin Boost Bar at bottom
        const bw = 280;
        const bx = W / 2 - bw / 2;
        const by = H * 0.86;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(bx, by, bw, 18);
        ctx.fillStyle = sw.stamina >= 35 ? '#38bdf8' : '#94a3b8';
        ctx.fillRect(bx + 2, by + 2, ((bw - 4) * sw.stamina) / 100, 14);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sw.stamina >= 35 ? '⚡ BỨT TỐC SẴN SÀNG (SPACE)' : 'ĐANG NẠP BỨT TỐC...', W / 2, by + 13);
      }

      tickEffects(dt);
      drawEffects();
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [activity.sport, finishMatch, reducedMotion, runId]);

  const primaryActionLabel =
    activity.sport === 'football'
      ? '⚽ Sút bóng (Space)'
      : activity.sport === 'basketball'
        ? '🏀 Ném rổ (Space)'
        : activity.sport === 'badminton'
          ? '🏸 Đập cầu (Space)'
          : '🏊 Quạt tay (Space)';

  return (
    <div
      className="sport-fullscreen"
      role="dialog"
      aria-modal="true"
      aria-label={`${activity.icon} ${activity.title}`}
    >
      <canvas ref={canvasRef} className="sport-fullscreen-canvas" />

      <div className="sport-fs-top">
        <div className="sport-fs-title">
          <strong>{activity.icon} {activity.title}</strong>
          <span>{subMetric}</span>
        </div>
        <div className="sport-fs-score">
          <span>Điểm: <strong>{score}</strong></span>
          {bestScore === undefined
            ? <span>Tập cá nhân · Không lưu điểm hoặc trao thưởng</span>
            : <span>Kỷ lục: <strong>{Math.max(bestScore, score)}</strong></span>}
          <button type="button" className="room-exit-btn" onClick={onClose}>
            Thoát (Esc)
          </button>
        </div>
      </div>

      <div className="sport-fs-bottom">
        <p className="sport-fs-banner" role="status">{statusBanner}</p>
        {!done ? (
          <div className="sport-fs-controls">
            {activity.sport === 'swimming' ? (
              <>
                <button type="button" className="button button-small" onClick={() => actionRef.current('left')}>
                  ⬅ Quạt Trái (A)
                </button>
                <button type="button" className="button button-small" onClick={() => actionRef.current('right')}>
                  Quạt Phải (D) ➡
                </button>
                <button type="button" className="button button-small" onClick={() => actionRef.current('boost')}>
                  ⚡ Bứt tốc (Space)
                </button>
              </>
            ) : (
              <button
                type="button"
                className="button button-small"
                onMouseDown={() => actionRef.current('primary')}
                onMouseUp={() => releaseRef.current()}
                onClick={() => {
                  if (activity.sport === 'badminton' || activity.sport === 'basketball') {
                    actionRef.current('primary');
                  }
                }}
              >
                {primaryActionLabel}
              </button>
            )}
          </div>
        ) : (
          <div className="sport-fs-controls">
            <button type="button" className="button" onClick={restart}>Chơi lại</button>
            <button type="button" className="button button-outline" onClick={onClose}>Về sân trường</button>
          </div>
        )}
      </div>
    </div>
  );
}
