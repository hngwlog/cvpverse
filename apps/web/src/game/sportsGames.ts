import type { InventoryItemId } from './playerState';
import type { Vector } from './movement';

export type SportGameId = 'football' | 'basketball' | 'badminton' | 'swimming';

export interface SportActivityPoint {
  id: string;
  sport: SportGameId;
  mapId: string;
  x: number;
  y: number;
  radius: number;
  icon: string;
  title: string;
  actionLabel: string;
  subtitle: string;
  badgeItemId: InventoryItemId;
  unitLabel: string;
  badgeThreshold: number;
}

export const SPORT_ACTIVITIES: ReadonlyArray<SportActivityPoint> = [
  {
    id: 'sport-campus-football',
    sport: 'football',
    mapId: 'campus-cvp',
    x: 1664,
    y: 832,
    radius: 130,
    icon: '⚽',
    title: 'Sút cầu môn CVP',
    actionLabel: 'Chơi Sút cầu môn (Sân bóng)',
    subtitle: 'Canh góc sút qua thủ môn trong 5 lượt đá · Bấm Space hoặc nút Sút',
    badgeItemId: 'item-football-badge',
    unitLabel: 'bàn',
    badgeThreshold: 2,
  },
  {
    id: 'sport-campus-basketball',
    sport: 'basketball',
    mapId: 'campus-cvp',
    x: 2112,
    y: 1120,
    radius: 100,
    icon: '🏀',
    title: 'Ném rổ 3 điểm',
    actionLabel: 'Chơi Ném rổ ngoài trời',
    subtitle: 'Canh lực ném vào vùng xanh trong 6 lượt · Bấm Space hoặc nút Ném',
    badgeItemId: 'item-basketball-badge',
    unitLabel: 'điểm',
    badgeThreshold: 6,
  },
  {
    id: 'sport-hall-basketball',
    sport: 'basketball',
    mapId: 'room-sports-hall',
    x: 288,
    y: 384,
    radius: 96,
    icon: '🏀',
    title: 'Ném rổ 3 điểm · Nhà đa năng',
    actionLabel: 'Chơi Ném rổ 3 điểm',
    subtitle: 'Canh lực ném chuẩn vào vùng xanh để ghi 3 điểm · 6 lượt ném',
    badgeItemId: 'item-basketball-badge',
    unitLabel: 'điểm',
    badgeThreshold: 6,
  },
  {
    id: 'sport-hall-badminton',
    sport: 'badminton',
    mapId: 'room-sports-hall',
    x: 544,
    y: 384,
    radius: 96,
    icon: '🏸',
    title: 'Đỡ cầu phản xạ',
    actionLabel: 'Chơi Đỡ cầu lông / Bóng chuyền',
    subtitle: 'Bấm Space hoặc Đập cầu đúng lúc cầu vào vùng sáng để nối chuỗi rally',
    badgeItemId: 'item-badminton-badge',
    unitLabel: 'nhịp',
    badgeThreshold: 5,
  },
  {
    id: 'sport-pool-swim',
    sport: 'swimming',
    mapId: 'room-pool',
    x: 268,
    y: 336,
    radius: 120,
    icon: '🏊',
    title: 'Đường đua bơi 50m tự do',
    actionLabel: 'Thi đấu Bơi 50m (5 làn)',
    subtitle: 'Bấm Space hoặc Quạt tay liên tục đúng nhịp để về đích sớm nhất ở Làn 3',
    badgeItemId: 'item-swim-badge',
    unitLabel: 'điểm',
    badgeThreshold: 60,
  },
];

export function getSportsActivitiesForMap(mapId: string): SportActivityPoint[] {
  return SPORT_ACTIVITIES.filter(item => item.mapId === mapId);
}

export function findNearestSportActivity(position: Vector, mapId: string): SportActivityPoint | null {
  let best: SportActivityPoint | null = null;
  let bestDistSq = Infinity;
  for (const act of SPORT_ACTIVITIES) {
    if (act.mapId !== mapId) continue;
    const dSq = (position.x - act.x) ** 2 + (position.y - act.y) ** 2;
    if (dSq <= act.radius * act.radius && dSq < bestDistSq) {
      bestDistSq = dSq;
      best = act;
    }
  }
  return best;
}

/** Pure shot evaluation for Football Penalty: returns 0 (saved/missed), 1 (goal), or 2 (top-corner). */
export function evaluateFootballShot(aimPos: number, keeperPos: number): { goals: number; feedback: string } {
  if (aimPos < 8 || aimPos > 92) {
    return { goals: 0, feedback: 'Chệch cột dọc! Thử canh vào trong khung thành nhé.' };
  }
  const distFromKeeper = Math.abs(aimPos - keeperPos);
  if (distFromKeeper < 14) {
    return { goals: 0, feedback: 'Thủ môn cản phá xuất sắc!' };
  }
  if (aimPos <= 24 || aimPos >= 76) {
    return { goals: 2, feedback: 'SIÊU PHẨM GÓC CHỮ A! +2 điểm' };
  }
  return { goals: 1, feedback: 'VÀO LƯỚI! +1 điểm' };
}

/** Pure shot evaluation for Basketball 3-Point meter (0..100, sweet spot around 50). */
export function evaluateBasketballShot(meterPos: number): { points: number; feedback: string } {
  const delta = Math.abs(meterPos - 50);
  if (delta <= 7) return { points: 3, feedback: 'SWISH! Ném rổ chuẩn xác +3 điểm!' };
  if (delta <= 16) return { points: 2, feedback: 'Đập bảng vào rổ! +2 điểm' };
  return { points: 0, feedback: 'Bật vành rổ mất rồi! Canh sát tâm xanh nhé.' };
}

/** Pure timing evaluation for Badminton Rally (0..100, strike zone 66..92). */
export function evaluateBadmintonHit(shuttlePos: number): { hit: boolean; perfect: boolean; feedback: string } {
  if (shuttlePos >= 74 && shuttlePos <= 86) {
    return { hit: true, perfect: true, feedback: 'ĐẬP CẦU CHÁY SÂN! Nhịp hoàn hảo!' };
  }
  if (shuttlePos >= 64 && shuttlePos <= 94) {
    return { hit: true, perfect: false, feedback: 'Đỡ cầu tốt! Giữ vững nhịp nhé!' };
  }
  return { hit: false, perfect: false, feedback: 'Lỡ nhịp cầu rồi!' };
}

/** Computes a 0..100 swimming finish score from rank (1..5) and elapsed seconds. */
export function evaluateSwimmingResult(rank: number, seconds: number): { score: number; feedback: string } {
  const timeBonus = Math.max(0, Math.round((14 - seconds) * 5));
  const rankBase = rank === 1 ? 85 : rank === 2 ? 72 : rank === 3 ? 60 : 48;
  const score = Math.min(100, rankBase + timeBonus);
  const feedback =
    rank === 1
      ? `HẠNG 1 · VỀ ĐÍCH ĐẦU TIÊN (${seconds.toFixed(1)}s)!`
      : `HẠNG ${rank} · HOÀN THÀNH 50M (${seconds.toFixed(1)}s)!`;
  return { score, feedback };
}
