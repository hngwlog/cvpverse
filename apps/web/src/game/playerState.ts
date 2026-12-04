export type InventoryItemId =
  | 'item-student-card'
  | 'item-water-bottle'
  | 'item-parking-card'
  | 'item-notebook'
  | 'item-bookmark'
  | 'item-football-badge'
  | 'item-basketball-badge'
  | 'item-badminton-badge'
  | 'item-swim-badge';

export interface InventoryItemSpec {
  id: InventoryItemId;
  icon: string;
  name: string;
  category: 'Thẻ & Vật dụng' | 'Huy hiệu hoạt động';
  description: string;
  useMessage: string;
}

export interface RoomChatMessage {
  id: string;
  sender: string;
  tag?: string;
  text: string;
  kind: 'system' | 'npc' | 'player';
  timestamp: string;
}

export interface CampusBuddy {
  id: string;
  alias: string;
  cohortTag: string;
  zone: string;
  online: boolean;
}

export interface SportsBestScores {
  football: number;
  basketball: number;
  badminton: number;
  swimming: number;
}

export interface LocalPlayerState {
  items: InventoryItemId[];
  visitedRooms: string[];
  talkedNpcIds: string[];
  points: number;
  bestScores: SportsBestScores;
  addedBuddyIds: string[];
}

export const ITEM_CATALOG: Readonly<Record<InventoryItemId, InventoryItemSpec>> = {
  'item-student-card': {
    id: 'item-student-card',
    icon: '🪪',
    name: 'Thẻ CVPverse (Mô phỏng)',
    category: 'Thẻ & Vật dụng',
    description: 'Thẻ thành viên cộng đồng hiển thị biệt danh và niên khóa đã chọn.',
    useMessage: 'Đã giơ Thẻ CVPverse chào mọi người!',
  },
  'item-water-bottle': {
    id: 'item-water-bottle',
    icon: '🥤',
    name: 'Bình nước thể thao',
    category: 'Thẻ & Vật dụng',
    description: 'Bình nước mát mang theo khi dạo quanh sân trường và nhà đa năng.',
    useMessage: 'Uống một ngụm nước mát, tràn đầy năng lượng!',
  },
  'item-parking-card': {
    id: 'item-parking-card',
    icon: '🎫',
    name: 'Thẻ gửi xe Hầm B1',
    category: 'Thẻ & Vật dụng',
    description: 'Bác bảo vệ gửi tặng để ra vào dốc Hầm để xe B1 và lái thử phương tiện.',
    useMessage: 'Đã quẹt Thẻ gửi xe Hầm B1 · Chúc bạn lái xe an toàn!',
  },
  'item-notebook': {
    id: 'item-notebook',
    icon: '📓',
    name: 'Sổ tay Chuyên Toán',
    category: 'Thẻ & Vật dụng',
    description: 'Quà lưu niệm từ thầy cô khi trò chuyện trong khuôn viên CVP.',
    useMessage: 'Đã mở Sổ tay ghi chú thêm kỷ niệm mới ở CVP!',
  },
  'item-bookmark': {
    id: 'item-bookmark',
    icon: '🔖',
    name: 'Thẻ kẹp sách Thư viện',
    category: 'Thẻ & Vật dụng',
    description: 'Kỷ vật nhỏ từ Cô dạy Văn gần Thư viện Cầu nối tầng 2.',
    useMessage: 'Kẹp trang sách đẹp và ngắm Hồ tròn từ cầu kính!',
  },
  'item-football-badge': {
    id: 'item-football-badge',
    icon: '⚽',
    name: 'Huy hiệu Sân bóng CVP',
    category: 'Huy hiệu hoạt động',
    description: 'Đạt được khi ghi bàn ở trò chơi Sút cầu môn ngoài sân vận động.',
    useMessage: 'Đang khoe Huy hiệu Sân bóng CVP!',
  },
  'item-basketball-badge': {
    id: 'item-basketball-badge',
    icon: '🏀',
    name: 'Huy hiệu Ném rổ 3 điểm',
    category: 'Huy hiệu hoạt động',
    description: 'Đạt được khi ghi điểm trong thử thách Ném rổ tại Nhà đa năng / Sân bóng rổ.',
    useMessage: 'Đang khoe Huy hiệu Ném rổ 3 điểm!',
  },
  'item-badminton-badge': {
    id: 'item-badminton-badge',
    icon: '🏸',
    name: 'Huy hiệu Đỡ cầu CVP',
    category: 'Huy hiệu hoạt động',
    description: 'Đạt được khi giữ nhịp cầu liên tiếp tại Nhà thể thao đa năng.',
    useMessage: 'Đang khoe Huy hiệu Đỡ cầu CVP!',
  },
  'item-swim-badge': {
    id: 'item-swim-badge',
    icon: '🏊',
    name: 'Huy hiệu Đường đua xanh',
    category: 'Huy hiệu hoạt động',
    description: 'Đạt được khi hoàn thành đường bơi 50m tại Bể bơi 5 làn.',
    useMessage: 'Đang khoe Huy hiệu Đường đua xanh!',
  },
};

export const PREVIEW_BUDDIES: ReadonlyArray<CampusBuddy> = [
  { id: 'buddy-minh', alias: 'Minh Khôi', cohortTag: 'K26 · Toán', zone: 'Sân vận động', online: true },
  { id: 'buddy-linh', alias: 'Khánh Linh', cohortTag: 'K27 · Văn', zone: 'Thư viện Cầu nối', online: true },
  { id: 'buddy-nam', alias: 'Hoàng Nam', cohortTag: 'K25 · Tin', zone: 'Hầm để xe B1', online: true },
  { id: 'buddy-ha', alias: 'Thu Hà', cohortTag: 'K28 · Anh', zone: 'Nhà ăn mặt kính', online: false },
];

const STORAGE_KEY = 'cvpverse.playerState.v1';

export function createDefaultPlayerState(): LocalPlayerState {
  return {
    items: ['item-student-card', 'item-water-bottle'],
    visitedRooms: ['campus-cvp'],
    talkedNpcIds: [],
    points: 0,
    bestScores: { football: 0, basketball: 0, badminton: 0, swimming: 0 },
    addedBuddyIds: ['buddy-minh', 'buddy-linh'],
  };
}

export function loadPlayerState(): LocalPlayerState {
  const fallback = createDefaultPlayerState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LocalPlayerState>;
    const validItems = Array.isArray(parsed.items)
      ? parsed.items.filter((id): id is InventoryItemId => typeof id === 'string' && Object.hasOwn(ITEM_CATALOG, id))
      : fallback.items;
    return {
      items: validItems.length > 0 ? Array.from(new Set(['item-student-card', ...validItems])) : fallback.items,
      visitedRooms: Array.isArray(parsed.visitedRooms)
        ? parsed.visitedRooms.filter((r): r is string => typeof r === 'string')
        : fallback.visitedRooms,
      talkedNpcIds: Array.isArray(parsed.talkedNpcIds)
        ? parsed.talkedNpcIds.filter((r): r is string => typeof r === 'string')
        : [],
      points: typeof parsed.points === 'number' && Number.isFinite(parsed.points) ? Math.max(0, Math.floor(parsed.points)) : 0,
      bestScores: {
        football: typeof parsed.bestScores?.football === 'number' ? Math.max(0, parsed.bestScores.football) : 0,
        basketball: typeof parsed.bestScores?.basketball === 'number' ? Math.max(0, parsed.bestScores.basketball) : 0,
        badminton: typeof parsed.bestScores?.badminton === 'number' ? Math.max(0, parsed.bestScores.badminton) : 0,
        swimming: typeof parsed.bestScores?.swimming === 'number' ? Math.max(0, parsed.bestScores.swimming) : 0,
      },
      addedBuddyIds: Array.isArray(parsed.addedBuddyIds)
        ? parsed.addedBuddyIds.filter((id): id is string => typeof id === 'string')
        : fallback.addedBuddyIds,
    };
  } catch {
    return fallback;
  }
}

export function savePlayerState(state: LocalPlayerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* Ignore storage restrictions in private mode. */
  }
}

export function grantInventoryItem(state: LocalPlayerState, itemId: InventoryItemId): { state: LocalPlayerState; added: boolean } {
  if (state.items.includes(itemId)) return { state, added: false };
  return {
    state: { ...state, items: [...state.items, itemId], points: state.points + 15 },
    added: true,
  };
}

export function recordRoomVisit(state: LocalPlayerState, mapId: string): LocalPlayerState {
  if (state.visitedRooms.includes(mapId)) return state;
  return { ...state, visitedRooms: [...state.visitedRooms, mapId], points: state.points + 5 };
}

export function sanitizeChatInput(raw: string): string {
  return raw.replace(/\s+/g, ' ').replace(/[<>]/g, '').trim().slice(0, 140);
}

export function formatClockNow(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
