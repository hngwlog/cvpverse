import type Phaser from 'phaser';
import {
  floorLabel,
  getRoomDefinition,
  resolveActiveRoomHeader,
  resolveCorridorDoor,
  resolveDormDoor,
  type RoomContext,
  type RoomKind,
} from './rooms';

export interface InteriorSignageHandle {
  updateContext: (ctx: RoomContext) => void;
  destroy: () => void;
}

const TILE = 32;

/** Exact plaque positions matching the 3 Paired-Facing U-Courtyard blocks in room-corridor.json (80x40). */
const CORRIDOR_DOORS: ReadonlyArray<{ doorId: string; x: number; y: number; accentBg?: string }> = [
  // Pair 1 — West Block Lab 1 (faces East ->, wall x=5)
  { doorId: 'door-lab-ly1', x: 5.45, y: 13.65, accentBg: '#1c4d4ae8' },
  { doorId: 'door-lab-ly2', x: 5.45, y: 8.65, accentBg: '#1c4d4ae8' },
  { doorId: 'door-lab-stem', x: 5.45, y: 3.65, accentBg: '#1c4d4ae8' },
  { doorId: 'door-lab-hoa1', x: 5.45, y: 23.65, accentBg: '#1c4d4ae8' },
  { doorId: 'door-lab-hoa2', x: 5.45, y: 28.65, accentBg: '#1c4d4ae8' },
  // Pair 1 — West Block Lab 2 (faces West <-, wall x=20)
  { doorId: 'door-lab-sinh1', x: 20.55, y: 13.65, accentBg: '#1c4d4ae8' },
  { doorId: 'door-lab-sinh2', x: 20.55, y: 8.65, accentBg: '#1c4d4ae8' },
  { doorId: 'door-lab-th', x: 20.55, y: 3.65, accentBg: '#1c4d4ae8' },
  { doorId: 'door-lab-nn', x: 20.55, y: 23.65, accentBg: '#1c4d4ae8' },
  { doorId: 'door-lab-tb', x: 20.55, y: 28.65, accentBg: '#1c4d4ae8' },
  // Pair 2 — East Dãy 1 (faces East ->, wall x=33): North A1-A3 | South A4, Phòng trống
  { doorId: 'door-a1', x: 33.45, y: 13.65 },
  { doorId: 'door-a2', x: 33.45, y: 8.65 },
  { doorId: 'door-a3', x: 33.45, y: 3.65 },
  { doorId: 'door-a4', x: 33.45, y: 23.65 },
  { doorId: 'door-empty', x: 33.45, y: 28.65, accentBg: '#465260e6' },
  // Pair 2 — East Dãy 2 (faces West <-, wall x=48): North A7-A9 | South A5-A6
  { doorId: 'door-a7', x: 48.55, y: 13.65 },
  { doorId: 'door-a8', x: 48.55, y: 8.65 },
  { doorId: 'door-a9', x: 48.55, y: 3.65 },
  { doorId: 'door-a5', x: 48.55, y: 23.65 },
  { doorId: 'door-a6', x: 48.55, y: 28.65 },
  // Pair 3 — East Dãy 3 (faces East ->, wall x=59): North A10-A12 | South Floor-Aware (ĐT Lý/Toán · Tin học · ĐT Tin/Phòng chờ)
  { doorId: 'door-a10', x: 59.45, y: 13.65 },
  { doorId: 'door-a11', x: 59.45, y: 8.65 },
  { doorId: 'door-a12', x: 59.45, y: 3.65 },
  { doorId: 'door-w3-s1', x: 59.45, y: 23.65, accentBg: '#1e4b72e8' },
  { doorId: 'door-w3-s2', x: 59.45, y: 28.65, accentBg: '#1e4b72e8' },
  // Pair 3 — East Dãy 4 (faces West <-, wall x=74): North A13-A15
  { doorId: 'door-a13', x: 74.55, y: 13.65 },
  { doorId: 'door-a14', x: 74.55, y: 8.65 },
  { doorId: 'door-a15', x: 74.55, y: 3.65 },
  // South Connecting IT Bridge below ĐT Toán bridging Dãy 3 -> Dãy 4 on ALL 3 floors!
  { doorId: 'door-bridge-it', x: 67, y: 37.25, accentBg: '#1b507ae8' },
];

export function createInteriorSignage(
  scene: Phaser.Scene,
  kind: RoomKind,
  mapId: string,
  worldHeight: number,
  initialCtx: RoomContext,
): InteriorSignageHandle {
  if (typeof scene.add?.text !== 'function') {
    return {
      updateContext() {},
      destroy() {},
    };
  }

  const created: Phaser.GameObjects.Text[] = [];
  const depth = worldHeight + 3;

  const addBadge = (
    x: number,
    y: number,
    label: string,
    opts?: { bg?: string; color?: string; size?: string; originX?: number; originY?: number },
  ) => {
    const text = scene.add
      .text(x, y, label, {
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        fontSize: opts?.size ?? '7.5px',
        fontStyle: 'bold',
        color: opts?.color ?? '#f8fafc',
        backgroundColor: opts?.bg ?? '#16314fd9',
        padding: { left: 4, right: 4, top: 2, bottom: 2 },
        resolution: 3,
      })
      .setOrigin(opts?.originX ?? 0.5, opts?.originY ?? 0.5)
      .setDepth(depth);
    created.push(text);
    return text;
  };

  let doorPlaques: Array<{ doorId: string; node: Phaser.GameObjects.Text }> = [];
  let dormPlaques: Array<{ doorId: string; node: Phaser.GameObjects.Text }> = [];
  let floorBadges: Phaser.GameObjects.Text[] = [];
  let boardTitle: Phaser.GameObjects.Text | null = null;
  let boardSubtitle: Phaser.GameObjects.Text | null = null;

  if (kind === 'corridor') {
    // Zone headers along the horizontal main spine
    addBadge(13 * TILE, 18.6 * TILE, 'KHU PHÒNG THÍ NGHIỆM (LAB 1 ↔ LAB 2 ĐỐI MẶT)', { bg: '#164542e8', color: '#c7f5e8', size: '7.5px' });
    addBadge(35.5 * TILE, 18.6 * TILE, 'DÃY 1 (→) · A1–A3 / A4', { bg: '#143352e8', color: '#f6d88b', size: '7.5px' });
    addBadge(46.5 * TILE, 18.6 * TILE, 'DÃY 2 (←) · A7–A9 / A5–A6', { bg: '#143352e8', color: '#f6d88b', size: '7.5px' });
    addBadge(61.5 * TILE, 18.6 * TILE, 'DÃY 3 (→) · A10–A12 / ĐT·TIN', { bg: '#143352e8', color: '#f6d88b', size: '7.5px' });
    addBadge(72.5 * TILE, 18.6 * TILE, 'DÃY 4 (←) · A13–A15', { bg: '#143352e8', color: '#f6d88b', size: '7.5px' });

    // Iconic Spiral Staircase badges inside both U-courtyards (between Dãy 1–2 and Dãy 3–4!)
    addBadge(40.5 * TILE, 24.3 * TILE, '🌀 CẦU THANG XOẮN · SÂN 1–2', { bg: '#1f4e5fe8', color: '#fef3c7', size: '7px' });
    addBadge(66.5 * TILE, 24.3 * TILE, '🌀 CẦU THANG XOẮN · SÂN 3–4', { bg: '#1f4e5fe8', color: '#fef3c7', size: '7px' });
    addBadge(67 * TILE, 32.6 * TILE, '↓ LỐI NỐI DƯỚI DÃY 3–4 · PHÒNG TIN HỌC', { bg: '#1b507ae6', color: '#e0f2fe', size: '7px' });

    for (const item of CORRIDOR_DOORS) {
      const resolved = resolveCorridorDoor(item.doorId, initialCtx.floor);
      const node = addBadge(item.x * TILE, item.y * TILE, resolved?.plaqueText ?? item.doorId, {
        bg: item.accentBg ?? '#152f4ee8',
        color: '#ffffff',
        size: '7px',
      });
      doorPlaques.push({ doorId: item.doorId, node });
    }

    floorBadges = [
      addBadge(3.2 * TILE, 18.2 * TILE, `🪜 ${floorLabel(initialCtx.floor)}`, { bg: '#1f4e5fe8', color: '#fef3c7', size: '7.5px' }),
      addBadge(26.5 * TILE, 16.5 * TILE, `🪜 ${floorLabel(initialCtx.floor)}`, { bg: '#1f4e5fe8', color: '#fef3c7', size: '7.5px' }),
      addBadge(76.5 * TILE, 18.2 * TILE, `🪜 ${floorLabel(initialCtx.floor)}`, { bg: '#1f4e5fe8', color: '#fef3c7', size: '7.5px' }),
    ];

    addBadge(27 * TILE, 25.3 * TILE, '↓ ĐẠI SẢNH CHÍNH', { bg: '#16314fe0', size: '7.5px' });
    addBadge(25.7 * TILE, 21.7 * TILE, '📚 THƯ VIỆN', { bg: '#1d4d6bd8', size: '6.5px' });
    addBadge(28.3 * TILE, 21.7 * TILE, '☀️ SÂN TRƯỜNG', { bg: '#215342d8', size: '6.5px' });
  } else if (kind === 'classroom' || kind === 'science-lab') {
    const header = resolveActiveRoomHeader(getRoomDefinition(mapId), initialCtx, 'era-2025-2026');
    boardTitle = addBadge(12 * TILE, 1.48 * TILE, header.title.toUpperCase(), {
      bg: '#1c5c4400',
      color: '#f4f8f5',
      size: '8.5px',
    });
    boardSubtitle = addBadge(12 * TILE, 1.98 * TILE, header.subtitle, {
      bg: '#1c5c4400',
      color: '#d4efe2',
      size: '6.5px',
    });
    addBadge(2.1 * TILE, 3.6 * TILE, 'Cửa trước', { bg: '#16314fc8', size: '6.5px' });
    addBadge(2.1 * TILE, 11.6 * TILE, 'Cửa sau', { bg: '#16314fc8', size: '6.5px' });
  } else if (kind === 'computer-lab') {
    const header = resolveActiveRoomHeader(getRoomDefinition(mapId), initialCtx, 'era-2025-2026');
    boardTitle = addBadge(12 * TILE, 1.45 * TILE, header.title.toUpperCase(), {
      bg: '#183a5c00',
      color: '#bae6fd',
      size: '8px',
    });
    boardSubtitle = addBadge(12 * TILE, 1.88 * TILE, header.subtitle, {
      bg: '#183a5c00',
      color: '#e0f2fe',
      size: '6px',
    });
    addBadge(2.1 * TILE, 3.6 * TILE, 'Cửa trước', { bg: '#16314fc8', size: '6.5px' });
    addBadge(2.1 * TILE, 11.6 * TILE, 'Cửa sau', { bg: '#16314fc8', size: '6.5px' });
  } else if (kind === 'lounge') {
    boardTitle = addBadge(10 * TILE, 1.45 * TILE, 'PHÒNG CHỜ · TẦNG 3 (DÃY 3)', {
      bg: '#ffffff00',
      color: '#17375e',
      size: '7px',
    });
    addBadge(2.1 * TILE, 4.6 * TILE, 'Ra Hành lang', { bg: '#16314fc8', size: '6.5px' });
  } else if (kind === 'lobby') {
    addBadge(16 * TILE, 1.5 * TILE, '↑ CẦU NỐI SANG THƯ VIỆN (TẦNG 2)', {
      bg: '#153250e6',
      color: '#f6d88b',
      size: '8px',
    });
    addBadge(16 * TILE, 15.1 * TILE, '↓ RA SÂN TRƯỜNG CVP', {
      bg: '#1f4d3de6',
      color: '#ffffff',
      size: '8px',
    });
    addBadge(4.2 * TILE, 8.6 * TILE, '← KHU PHÒNG THÍ NGHIỆM', { bg: '#164542e0', color: '#c7f5e8', size: '7.5px' });
    addBadge(27.8 * TILE, 8.6 * TILE, '4 DÃY PHÒNG HỌC (A1–A15) →', { bg: '#16314fe0', color: '#f6d88b', size: '7.5px' });
    addBadge(4 * TILE, 4.4 * TILE, '🪜 CẦU THANG BỘ', { bg: '#20495ee6', color: '#fef3c7', size: '7px' });
    addBadge(28 * TILE, 4.4 * TILE, '🪜 CẦU THANG BỘ', { bg: '#20495ee6', color: '#fef3c7', size: '7px' });
  } else if (kind === 'library') {
    addBadge(17 * TILE, 2.4 * TILE, 'THƯ VIỆN CẦU NỐI CVP · KHU TỰ HỌC MẶT KÍNH', {
      bg: '#153250e6',
      color: '#f6d88b',
      size: '8px',
    });
    addBadge(13.5 * TILE, 5.3 * TILE, 'GIÁ SÁCH MỞ & HỌC NHÓM', { bg: '#1a425cd0', size: '7px' });
    addBadge(24.5 * TILE, 5.3 * TILE, 'BÀN TỰ HỌC CÁ NHÂN', { bg: '#6b4220d8', color: '#fef3c7', size: '7px' });
    addBadge(4.5 * TILE, 4.3 * TILE, 'QUẦY THỦ THƯ', { bg: '#16314fd0', size: '6.5px' });
    addBadge(2.7 * TILE, 6.6 * TILE, '← ĐẠI SẢNH', { bg: '#16314fd8', size: '6.5px' });
    addBadge(2.7 * TILE, 11.4 * TILE, '← TẦNG 2', { bg: '#16314fd8', size: '6.5px' });
  } else if (kind === 'community') {
    addBadge(13.5 * TILE, 1.55 * TILE, 'QUẦY PHÁT CƠM · NHÀ ĂN MẶT KÍNH CVP', { bg: '#153250e6', color: '#f6d88b', size: '8px' });
    addBadge(24 * TILE, 3.6 * TILE, '↑ LÊN KTX C1–C4', { bg: '#1e4b72e6', color: '#fef3c7', size: '7px' });
    addBadge(14 * TILE, 15.5 * TILE, '↓ RA SÂN TRƯỜNG KTX', { bg: '#1f4d3de6', size: '7.5px' });
  } else if (kind === 'dorm-corridor') {
    const dormFloor = initialCtx.dormFloor ?? 1;
    addBadge(7 * TILE, 28.4 * TILE, 'TOÀ C1 (KTX NỮ · →)', { bg: '#153250e8', color: '#f6d88b', size: '7.5px' });
    addBadge(21 * TILE, 28.4 * TILE, 'TOÀ C2 (KTX NỮ · ←)', { bg: '#153250e8', color: '#f6d88b', size: '7.5px' });
    addBadge(39 * TILE, 28.4 * TILE, 'TOÀ C3 (KTX NAM · →)', { bg: '#153250e8', color: '#f6d88b', size: '7.5px' });
    addBadge(53 * TILE, 28.4 * TILE, 'TOÀ C4 (KTX NAM · ←)', { bg: '#153250e8', color: '#f6d88b', size: '7.5px' });
    addBadge(30 * TILE, 28.4 * TILE, 'CẦU NỐI KTX NỮ ↔ NAM', { bg: '#20495ee6', color: '#e0f2fe', size: '7px' });
    addBadge(14 * TILE, 32.3 * TILE, '↓ RA SÂN KTX', { bg: '#1f4d3de6', size: '7.5px' });
    addBadge(45 * TILE, 32.3 * TILE, '↓ NHÀ ĂN MẶT KÍNH (TẦNG 1)', { bg: '#1e4b72e6', color: '#fef3c7', size: '7.5px' });

    const roomYs = [26, 22, 18, 14, 10, 6];
    const bldgConfigs: ReadonlyArray<{ bldg: number; px: number; stairX: number }> = [
      { bldg: 1, px: 5.45, stairX: 7 },
      { bldg: 2, px: 22.55, stairX: 21 },
      { bldg: 3, px: 37.45, stairX: 39 },
      { bldg: 4, px: 54.55, stairX: 53 },
    ];
    for (const cfg of bldgConfigs) {
      floorBadges.push(
        addBadge(cfg.stairX * TILE, 1.55 * TILE, `🪜 C${cfg.bldg} · TẦNG ${dormFloor}`, {
          bg: '#1f4e5fe8',
          color: '#fef3c7',
          size: '7px',
        }),
      );
      roomYs.forEach((dy, idx) => {
        const doorId = `door-c${cfg.bldg}-r${idx + 1}`;
        const resolved = resolveDormDoor(doorId, dormFloor);
        const node = addBadge(cfg.px * TILE, (dy - 1.35) * TILE, resolved?.code ?? doorId, {
          bg: cfg.bldg <= 2 ? '#1e3e66e8' : '#1b4764e8',
          color: '#ffffff',
          size: '7px',
        });
        dormPlaques.push({ doorId, node });
      });
    }
  } else if (kind === 'dorm-room') {
    const header = resolveActiveRoomHeader(getRoomDefinition(mapId), initialCtx, 'era-2025-2026');
    boardTitle = addBadge(10 * TILE, 3.65 * TILE, header.title.toUpperCase(), {
      bg: '#153250e6',
      color: '#f6d88b',
      size: '7.5px',
    });
    addBadge(10 * TILE, 12.6 * TILE, '↓ RA HÀNH LANG KTX', { bg: '#16314fd8', size: '7px' });
  } else if (kind === 'sports-hall') {
    addBadge(11.5 * TILE, 1.45 * TILE, 'KHÁN ĐÀI BẮC (NHÌN XUỐNG SÂN)', { bg: '#153250e6', color: '#f6d88b', size: '7.5px' });
    addBadge(18 * TILE, 21.5 * TILE, 'KHÁN ĐÀI NAM (NHÌN XUỐNG SÂN)', { bg: '#153250d8', color: '#e0f2fe', size: '7px' });
    addBadge(16.5 * TILE, 6.45 * TILE, 'SÂN BÓNG RỔ · BÓNG CHUYỀN · CẦU LÔNG', { bg: '#144c3de0', color: '#fef3c7', size: '7.5px' });
    addBadge(32 * TILE, 7.5 * TILE, 'SÂN KHẤU NHỎ', { bg: '#7d1e24e6', color: '#fde68a', size: '7.5px' });
    addBadge(5 * TILE, 1.55 * TILE, '↓ XUỐNG BỂ BƠI', { bg: '#145a7ae8', color: '#e0f2fe', size: '7.5px' });
    addBadge(2.6 * TILE, 10.6 * TILE, '← RA SÂN', { bg: '#1f4d3de0', size: '7px' });
  } else if (kind === 'pool') {
    addBadge(17 * TILE, 1.45 * TILE, 'BỂ BƠI TRONG NHÀ CVP · 5 LÀN TIÊU CHUẨN', { bg: '#124a6ce8', color: '#f6d88b', size: '8px' });
    addBadge(18.5 * TILE, 16.45 * TILE, 'KHÁN ĐÀI BỂ BƠI', { bg: '#153250e0', color: '#e0f2fe', size: '7.5px' });
    addBadge(5 * TILE, 17.35 * TILE, '↑ LÊN NHÀ ĐA NĂNG', { bg: '#1f4e5fe8', color: '#fef3c7', size: '7.5px' });
    addBadge(2.6 * TILE, 1.55 * TILE, '← RA SÂN', { bg: '#1f4d3de0', size: '7px' });
  } else if (kind === 'garage') {
    // Ramp & Lobby Stairwell
    addBadge(5 * TILE, 1.45 * TILE, '↑ DỐC LÊN SÂN TRƯỜNG (Ô TÔ & XE MÁY)', { bg: '#1f4d3de8', color: '#fde68a', size: '7.5px' });
    addBadge(39 * TILE, 2.35 * TILE, 'EXIT · LÊN ĐẠI SẢNH ↑', { bg: '#147a44e8', color: '#ecfdf5', size: '7px' });
    addBadge(8.5 * TILE, 2.35 * TILE, 'BỐT QUẸT THẺ', { bg: '#1e3a5fe0', color: '#e0f2fe', size: '6.5px' });

    // Divided Parking Zones (A: Teacher Cars, B: Student E-Bikes, C: Student 50cc)
    addBadge(14.5 * TILE, 2.35 * TILE, 'KHU A · Ô TÔ GIÁO VIÊN (LOT A1–A9)', { bg: '#153250e8', color: '#f6d88b', size: '7.5px' });
    addBadge(29.5 * TILE, 2.35 * TILE, 'KHU B · XE ĐIỆN HỌC SINH (LOT B1–B10) · SẠC EV', { bg: '#145a52e8', color: '#d1fae5', size: '7.5px' });
    addBadge(29.5 * TILE, 13.15 * TILE, 'KHU C · XE 50CC HỌC SINH (LOT C1–C10)', { bg: '#5a1e24e8', color: '#fee2e2', size: '7.5px' });

    // Lot Number Markers
    for (const [lx, ly, txt, drive] of [
      [11.5, 6.2, 'A1', false],
      [14.5, 6.2, 'A2', false],
      [17.5, 6.2, 'A3 · E LÁI Ô TÔ', true],
      [9.5, 11.4, 'A4', false],
      [12.5, 11.4, 'A5 · TRỐNG', false],
      [15.5, 11.4, 'A6 · E LÁI Ô TÔ', true],
      [9.5, 23.35, 'A7', false],
      [12.5, 23.35, 'A8', false],
      [15.5, 23.35, 'A9 · TRỐNG', false],
      [26.5, 6.1, 'B3 · E LÁI XE ĐIỆN', true],
      [32.5, 10.6, 'B8 · E LÁI XE ĐIỆN', true],
      [26.5, 15.5, 'C3 · E LÁI XE 50CC', true],
      [32.5, 23.35, 'C8 · E LÁI XE 50CC', true],
    ] as ReadonlyArray<readonly [number, number, string, boolean]>) {
      addBadge(lx * TILE, ly * TILE, txt, {
        bg: drive ? '#b45309e8' : '#1e293bd8',
        color: drive ? '#fef3c7' : '#e2e8f0',
        size: '6.5px',
      });
    }

    // PCCC Fire Protection System Labels
    addBadge(3.8 * TILE, 8.2 * TILE, 'PCCC · TỦ VÒI RỒNG', { bg: '#991b1be8', color: '#fef2f2', size: '6.5px' });
    addBadge(40.2 * TILE, 8.2 * TILE, 'PCCC · BÌNH & CÁT', { bg: '#991b1be8', color: '#fef2f2', size: '6.5px' });
    addBadge(20.5 * TILE, 2.35 * TILE, 'PCCC · BÁO CHÁY & SPRINKLER', { bg: '#991b1be8', color: '#fef2f2', size: '6.5px' });
  }

  return {
    updateContext(ctx: RoomContext) {
      if (kind === 'corridor') {
        for (const item of doorPlaques) {
          const resolved = resolveCorridorDoor(item.doorId, ctx.floor);
          if (resolved) item.node.setText(resolved.plaqueText);
        }
        const fText = `🪜 ${floorLabel(ctx.floor)}`;
        for (const badge of floorBadges) {
          badge.setText(fText);
        }
      } else if (kind === 'dorm-corridor') {
        const dormFloor = ctx.dormFloor ?? 1;
        for (const item of dormPlaques) {
          const resolved = resolveDormDoor(item.doorId, dormFloor);
          if (resolved) item.node.setText(resolved.code);
        }
        floorBadges.forEach((badge, idx) => {
          badge.setText(`🪜 C${idx + 1} · TẦNG ${dormFloor}`);
        });
      } else if (kind === 'classroom' || kind === 'science-lab' || kind === 'computer-lab') {
        const header = resolveActiveRoomHeader(getRoomDefinition(mapId), ctx, 'era-2025-2026');
        boardTitle?.setText(header.title.toUpperCase());
        boardSubtitle?.setText(header.subtitle);
      } else if (kind === 'dorm-room') {
        const header = resolveActiveRoomHeader(getRoomDefinition(mapId), ctx, 'era-2025-2026');
        boardTitle?.setText(header.title.toUpperCase());
      }
    },
    destroy() {
      for (const node of created) {
        if (typeof node.destroy === 'function') node.destroy();
      }
      created.length = 0;
      doorPlaques = [];
      dormPlaques = [];
      floorBadges = [];
      boardTitle = null;
      boardSubtitle = null;
    },
  };
}
