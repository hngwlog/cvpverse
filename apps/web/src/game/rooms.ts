import type { MapObject } from './mapValidator.mjs';
import type { Vector } from './movement';

export type RoomKind =
  | 'exterior'
  | 'lobby'
  | 'corridor'
  | 'classroom'
  | 'computer-lab'
  | 'science-lab'
  | 'lounge'
  | 'library'
  | 'community'
  | 'dorm-corridor'
  | 'dorm-room'
  | 'sports-hall'
  | 'pool'
  | 'garage';

export type FloorNumber = 1 | 2 | 3;
export type DormFloorNumber = 1 | 2 | 3 | 4;
export type DormBuildingNumber = 1 | 2 | 3 | 4;
export type DormRoomSlot = 1 | 2 | 3 | 4 | 5 | 6;
export type GradeNumber = 10 | 11 | 12;
export type WingNumber = 1 | 2 | 3 | 4;
export type ClassSlotNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

export interface RoomContext {
  floor: FloorNumber;
  slot: ClassSlotNumber;
  doorId?: string;
  dormFloor?: DormFloorNumber;
}

export interface RoomDefinition {
  id: string;
  mapId: string;
  title: string;
  shortTitle: string;
  kind: RoomKind;
  genericLabel: string;
  backgroundColor: string;
  defaultExitSpawn?: string;
}

export interface CvpClassSpec {
  slot: ClassSlotNumber;
  shortCode: `A${ClassSlotNumber}`;
  wing: WingNumber;
  branch: 'north' | 'south';
  positionInBranch: 1 | 2 | 3;
  subject: string;
  shortSubject: string;
}

export interface ResolvedClassroomInfo extends CvpClassSpec {
  floor: FloorNumber;
  grade: GradeNumber;
  code: string;
  plaqueText: string;
  fullTitle: string;
}

export interface ResolvedDoorDestination {
  doorId: string;
  targetMap: 'room-classroom' | 'room-computer-lab' | 'room-science-lab' | 'room-lounge';
  plaqueText: string;
  roomTitle: string;
  roomSubtitle: string;
  actionLabel: string;
  returnSpawn: string;
  classSlot?: ClassSlotNumber;
}

export interface ClassroomEraConfig {
  id: string;
  label: string;
  shortLabel: string;
}

export interface PortalMetadata {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  destinationMap: string;
  destinationSpawn: string;
}

export interface SeatPoint {
  name: string;
  x: number;
  y: number;
}

export type InteractionPrompt =
  | {
      kind: 'portal';
      id: string;
      actionLabel: string;
      destinationMap: string;
      destinationSpawn: string;
      isStairs?: boolean;
    }
  | {
      kind: 'seat';
      id: string;
      actionLabel: string;
      x: number;
      y: number;
    };

export type PortalResolution =
  | {
      ok: true;
      destinationMap: string;
      destinationSpawn: string;
      room: RoomDefinition;
    }
  | {
      ok: false;
      reason: 'missing-portal' | 'missing-room' | 'missing-spawn';
      fallbackMessage: string;
    };

/**
 * Exact CVP East 4-Wing classroom distribution (A1 -> A15):
 * - Dãy 1: North (lên trên) = A1, A2, A3; South (xuống dưới) = A4 + Phòng trống
 * - Dãy 2: North (lên trên) = A7, A8, A9; South (xuống dưới) = A5, A6
 * - Dãy 3 (gần ngoài cùng): North (lên trên) = A10, A11, A12; South = Đội tuyển / Tin học / Phòng chờ theo tầng
 * - Khối nối giữa Dãy 3–4 (cả 3 tầng): Phòng Tin học
 * - Dãy 4 (ngoài cùng): North (lên trên) = A13, A14, A15
 * - 2 Block trái (4 dãy): Khu Phòng Thí nghiệm (không gán cho lớp nào hết)
 */
export const CVP_CLASSES: ReadonlyArray<CvpClassSpec> = [
  // Dãy 1
  { slot: 1, shortCode: 'A1', wing: 1, branch: 'north', positionInBranch: 1, subject: 'Chuyên Toán 1', shortSubject: 'Toán 1' },
  { slot: 2, shortCode: 'A2', wing: 1, branch: 'north', positionInBranch: 2, subject: 'Chuyên Toán 2', shortSubject: 'Toán 2' },
  { slot: 3, shortCode: 'A3', wing: 1, branch: 'north', positionInBranch: 3, subject: 'Chuyên Tin 1', shortSubject: 'Tin 1' },
  { slot: 4, shortCode: 'A4', wing: 1, branch: 'south', positionInBranch: 1, subject: 'Chuyên Tin 2', shortSubject: 'Tin 2' },
  // Dãy 2 (South: A5, A6; North: A7, A8, A9)
  { slot: 5, shortCode: 'A5', wing: 2, branch: 'south', positionInBranch: 1, subject: 'Chuyên Lý', shortSubject: 'Lý' },
  { slot: 6, shortCode: 'A6', wing: 2, branch: 'south', positionInBranch: 2, subject: 'Chuyên Hóa', shortSubject: 'Hóa' },
  { slot: 7, shortCode: 'A7', wing: 2, branch: 'north', positionInBranch: 1, subject: 'Chuyên Sinh', shortSubject: 'Sinh' },
  { slot: 8, shortCode: 'A8', wing: 2, branch: 'north', positionInBranch: 2, subject: 'Chuyên Văn 1', shortSubject: 'Văn 1' },
  { slot: 9, shortCode: 'A9', wing: 2, branch: 'north', positionInBranch: 3, subject: 'Chuyên Văn 2', shortSubject: 'Văn 2' },
  // Dãy 3 (North: A10, A11, A12)
  { slot: 10, shortCode: 'A10', wing: 3, branch: 'north', positionInBranch: 1, subject: 'Chuyên Sử', shortSubject: 'Sử' },
  { slot: 11, shortCode: 'A11', wing: 3, branch: 'north', positionInBranch: 2, subject: 'Chuyên Địa', shortSubject: 'Địa' },
  { slot: 12, shortCode: 'A12', wing: 3, branch: 'north', positionInBranch: 3, subject: 'Chuyên Anh 1', shortSubject: 'Anh 1' },
  // Dãy 4 (North: A13, A14, A15)
  { slot: 13, shortCode: 'A13', wing: 4, branch: 'north', positionInBranch: 1, subject: 'Chuyên Anh 2', shortSubject: 'Anh 2' },
  { slot: 14, shortCode: 'A14', wing: 4, branch: 'north', positionInBranch: 2, subject: 'Chuyên Pháp', shortSubject: 'Pháp' },
  { slot: 15, shortCode: 'A15', wing: 4, branch: 'north', positionInBranch: 3, subject: 'Chuyên Nhật', shortSubject: 'Nhật' },
];

const SCIENCE_LABS: Readonly<Record<string, { plaque: string; title: string; zone: string }>> = {
  'door-lab-ly1': { plaque: 'PTN Vật lý 1', title: 'Phòng Thí nghiệm Vật lý 1', zone: 'Block Lab Tây 1 · Không của lớp nào' },
  'door-lab-ly2': { plaque: 'PTN Vật lý 2', title: 'Phòng Thí nghiệm Vật lý 2', zone: 'Block Lab Tây 1 · Không của lớp nào' },
  'door-lab-stem': { plaque: 'Thực hành STEM', title: 'Phòng Thực hành STEM', zone: 'Block Lab Tây 1 · Không của lớp nào' },
  'door-lab-hoa1': { plaque: 'PTN Hóa học 1', title: 'Phòng Thí nghiệm Hóa học 1', zone: 'Block Lab Tây 1 (Dưới) · Không của lớp nào' },
  'door-lab-hoa2': { plaque: 'PTN Hóa học 2', title: 'Phòng Thí nghiệm Hóa học 2', zone: 'Block Lab Tây 1 (Dưới) · Không của lớp nào' },
  'door-lab-sinh1': { plaque: 'PTN Sinh học 1', title: 'Phòng Thí nghiệm Sinh học 1', zone: 'Block Lab Tây 2 · Không của lớp nào' },
  'door-lab-sinh2': { plaque: 'PTN Sinh học 2', title: 'Phòng Thí nghiệm Sinh học 2', zone: 'Block Lab Tây 2 · Không của lớp nào' },
  'door-lab-th': { plaque: 'Thực hành TH', title: 'Phòng Thực hành Tổng hợp', zone: 'Block Lab Tây 2 · Không của lớp nào' },
  'door-lab-nn': { plaque: 'Lab Ngoại ngữ', title: 'Phòng Thực hành Ngoại ngữ', zone: 'Block Lab Tây 2 (Dưới) · Không của lớp nào' },
  'door-lab-tb': { plaque: 'Thiết bị PTN', title: 'Phòng Thiết bị Thí nghiệm', zone: 'Block Lab Tây 2 (Dưới) · Không của lớp nào' },
};

export const CLASSROOM_ERAS: ReadonlyArray<ClassroomEraConfig> = [
  { id: 'era-2025-2026', label: 'Năm học 2025–2026 (15 lớp chuyên)', shortLabel: '2025–2026' },
  { id: 'era-k26-k28', label: 'Niên khóa K26–K28', shortLabel: 'K26–K28' },
  { id: 'era-alumni', label: 'Cựu học sinh các khóa trước', shortLabel: 'Cựu HS' },
];

export const ROOM_REGISTRY: Readonly<Record<string, RoomDefinition>> = {
  'campus-cvp': {
    id: 'campus-cvp',
    mapId: 'campus-cvp',
    title: 'Khuôn viên CVP',
    shortTitle: 'Sân trường CVP',
    kind: 'exterior',
    genericLabel: 'CVP mô phỏng · Hiện trạng chưa xác minh',
    backgroundColor: '#70b05e',
  },
  'room-lobby': {
    id: 'room-lobby',
    mapId: 'room-lobby',
    title: 'Đại sảnh chính · Tầng 1',
    shortTitle: 'Đại sảnh chính',
    kind: 'lobby',
    genericLabel: 'Đại sảnh mô phỏng theo ảnh bàn giao công khai · Không có thang máy',
    backgroundColor: '#1b2b3a',
    defaultExitSpawn: 'return-lobby',
  },
  'room-corridor': {
    id: 'room-corridor',
    mapId: 'room-corridor',
    title: 'Khu Nhà học & Phòng thí nghiệm CVP',
    shortTitle: 'Nhà học & Phòng TN',
    kind: 'corridor',
    genericLabel: 'Trái: Khu Phòng thí nghiệm · Phải: 4 Dãy A1–A15, Đội tuyển & Tin học',
    backgroundColor: '#2c4c34',
    defaultExitSpawn: 'return-classroom',
  },
  'room-classroom': {
    id: 'room-classroom',
    mapId: 'room-classroom',
    title: 'Phòng học CVP',
    shortTitle: 'Phòng học',
    kind: 'classroom',
    genericLabel: 'Phòng học mô phỏng theo ảnh bàn giao · Không hiển thị danh sách học sinh',
    backgroundColor: '#1b2b3a',
    defaultExitSpawn: 'return-classroom',
  },
  'room-computer-lab': {
    id: 'room-computer-lab',
    mapId: 'room-computer-lab',
    title: 'Phòng Tin học CVP',
    shortTitle: 'Phòng Tin học',
    kind: 'computer-lab',
    genericLabel: 'Phòng máy tính & Đội tuyển Tin học mô phỏng',
    backgroundColor: '#1b2b3a',
    defaultExitSpawn: 'return-classroom',
  },
  'room-science-lab': {
    id: 'room-science-lab',
    mapId: 'room-science-lab',
    title: 'Phòng Thí nghiệm CVP',
    shortTitle: 'Phòng Thí nghiệm',
    kind: 'science-lab',
    genericLabel: 'Khu Phòng Thí nghiệm phía Tây (không của lớp nào) · Mô phỏng công cộng',
    backgroundColor: '#1b2b3a',
    defaultExitSpawn: 'return-lab',
  },
  'room-lounge': {
    id: 'room-lounge',
    mapId: 'room-lounge',
    title: 'Phòng chờ · Tầng 3',
    shortTitle: 'Phòng chờ',
    kind: 'lounge',
    genericLabel: 'Phòng chờ tầng 3 (Dãy 3 dưới) · Không gian nghỉ ngơi mô phỏng',
    backgroundColor: '#1b2b3a',
    defaultExitSpawn: 'return-classroom',
  },
  'room-library': {
    id: 'room-library',
    mapId: 'room-library',
    title: 'Thư viện Cầu nối · Tầng 2',
    shortTitle: 'Thư viện Cầu nối',
    kind: 'library',
    genericLabel: 'Thư viện mặt kính spider mô phỏng theo ảnh bàn giao công khai',
    backgroundColor: '#233b4d',
    defaultExitSpawn: 'return-library',
  },
  'room-community': {
    id: 'room-community',
    mapId: 'room-community',
    title: 'Nhà ăn mặt kính · KTX Nam (Tầng 1)',
    shortTitle: 'Nhà ăn mặt kính',
    kind: 'community',
    genericLabel: 'Nhà ăn mặt kính mô phỏng theo ảnh bàn giao · Dưới KTX C3–C4',
    backgroundColor: '#233b4d',
    defaultExitSpawn: 'return-community',
  },
  'room-dorm-corridor': {
    id: 'room-dorm-corridor',
    mapId: 'room-dorm-corridor',
    title: 'Ký túc xá CVP · Toà C1–C4',
    shortTitle: 'Ký túc xá C1–C4',
    kind: 'dorm-corridor',
    genericLabel: 'Ký túc xá C1–C4 (4 tầng × 6 phòng/tầng, mã C<toà>.<tầng>.<phòng>) · Mô phỏng công cộng',
    backgroundColor: '#2c4c34',
    defaultExitSpawn: 'return-dorm',
  },
  'room-dorm-room': {
    id: 'room-dorm-room',
    mapId: 'room-dorm-room',
    title: 'Phòng Ký túc xá mẫu',
    shortTitle: 'Phòng KTX',
    kind: 'dorm-room',
    genericLabel: 'Phòng Ký túc xá mẫu mô phỏng theo ảnh bàn giao · Không hiển thị thông tin cá nhân',
    backgroundColor: '#1b2b3a',
    defaultExitSpawn: 'return-dorm',
  },
  'room-sports-hall': {
    id: 'room-sports-hall',
    mapId: 'room-sports-hall',
    title: 'Nhà thể thao đa năng CVP',
    shortTitle: 'Nhà đa năng',
    kind: 'sports-hall',
    genericLabel: 'Nhà đa năng mô phỏng · Sân bóng rổ, bóng chuyền, cầu lông, khán đài & sân khấu nhỏ',
    backgroundColor: '#1b2b3a',
    defaultExitSpawn: 'return-sports',
  },
  'room-pool': {
    id: 'room-pool',
    mapId: 'room-pool',
    title: 'Bể bơi trong nhà · 5 làn tiêu chuẩn',
    shortTitle: 'Bể bơi trong nhà',
    kind: 'pool',
    genericLabel: 'Bể bơi trong nhà cốt thấp phía Bắc Nhà đa năng · Mô phỏng theo ảnh bàn giao',
    backgroundColor: '#1b2b3a',
    defaultExitSpawn: 'return-pool',
  },
  'room-garage': {
    id: 'room-garage',
    mapId: 'room-garage',
    title: 'Hầm để xe CVP · Tầng hầm B1',
    shortTitle: 'Hầm để xe B1',
    kind: 'garage',
    genericLabel: 'Hầm xe mô phỏng · Ô tô giáo viên (Khu A), Xe điện & 50cc học sinh (Khu B–C) & Hệ thống PCCC',
    backgroundColor: '#1e242b',
    defaultExitSpawn: 'return-garage',
  },
};

/** Floor 1 = Grade 12, Floor 2 = Grade 11, Floor 3 = Grade 10 (real CVP convention). */
export function floorToGrade(floor: FloorNumber): GradeNumber {
  if (floor === 1) return 12;
  if (floor === 2) return 11;
  return 10;
}

export function floorLabel(floor: FloorNumber): string {
  return `Tầng ${floor} · Khối ${floorToGrade(floor)}`;
}

export function getClassroomInfo(floor: FloorNumber, slot: ClassSlotNumber): ResolvedClassroomInfo {
  const spec = CVP_CLASSES[slot - 1] ?? CVP_CLASSES[0]!;
  const grade = floorToGrade(floor);
  const code = `${grade}${spec.shortCode}`;
  return {
    ...spec,
    floor,
    grade,
    code,
    plaqueText: `${code} · ${spec.shortSubject}`,
    fullTitle: `${code} · ${spec.subject} (Dãy ${spec.wing})`,
  };
}

/** Single source of truth for EVERY corridor door (A1-A15, Empty, Teams, IT Labs, Bridge IT, Science Labs, Lounge). */
export function resolveCorridorDoor(doorId: string, floor: FloorNumber): ResolvedDoorDestination | null {
  // 1. Specialized classrooms A1..A15
  const classMatch = /^door-a(\d+)$/.exec(doorId);
  if (classMatch) {
    const num = Number(classMatch[1]);
    if (Number.isInteger(num) && num >= 1 && num <= 15) {
      const slot = num as ClassSlotNumber;
      const info = getClassroomInfo(floor, slot);
      const posLabel = info.branch === 'north' ? 'Trên sảnh chính' : 'Dưới sảnh chính';
      return {
        doorId,
        targetMap: 'room-classroom',
        plaqueText: info.plaqueText,
        roomTitle: `${info.code} · ${info.subject}`,
        roomSubtitle: `Dãy ${info.wing} (${posLabel}) · ${floorLabel(floor)}`,
        actionLabel: `Vào lớp ${info.code} · ${info.subject}`,
        returnSpawn: `return-${doorId}`,
        classSlot: slot,
      };
    }
  }

  // 2. Empty spare room under Dãy 1 (next to A4)
  if (doorId === 'door-empty') {
    return {
      doorId,
      targetMap: 'room-classroom',
      plaqueText: 'Phòng trống',
      roomTitle: `Phòng trống · Dãy 1 (${floorLabel(floor)})`,
      roomSubtitle: 'Dãy 1 (Dưới sảnh chính, cạnh phòng A4) · Phòng dự phòng',
      actionLabel: 'Vào Phòng trống (Dãy 1)',
      returnSpawn: 'return-door-empty',
    };
  }

  // 3. Dãy 3 (gần ngoài cùng) South branch — changes by floor!
  if (doorId === 'door-w3-s1') {
    if (floor === 1) {
      return {
        doorId,
        targetMap: 'room-classroom',
        plaqueText: 'ĐT Vật lý',
        roomTitle: 'Phòng Đội tuyển Vật lý · Tầng 1',
        roomSubtitle: 'Dãy 3 (Dưới sảnh chính) · Không gian bồi dưỡng đội tuyển',
        actionLabel: 'Vào Phòng Đội tuyển Vật lý',
        returnSpawn: 'return-door-w3-s1',
      };
    }
    if (floor === 2) {
      return {
        doorId,
        targetMap: 'room-computer-lab',
        plaqueText: 'Tin học 1',
        roomTitle: 'Phòng Tin học 1 · Tầng 2',
        roomSubtitle: 'Dãy 3 (Dưới sảnh chính) · Phòng máy tính thực hành',
        actionLabel: 'Vào Phòng Tin học 1 (Tầng 2)',
        returnSpawn: 'return-door-w3-s1',
      };
    }
    return {
      doorId,
      targetMap: 'room-computer-lab',
      plaqueText: 'ĐT Tin học',
      roomTitle: 'Phòng Đội tuyển Tin học · Tầng 3',
      roomSubtitle: 'Dãy 3 (Dưới sảnh chính) · Không gian luyện thi đội tuyển Tin',
      actionLabel: 'Vào Phòng Đội tuyển Tin học (Tầng 3)',
      returnSpawn: 'return-door-w3-s1',
    };
  }

  if (doorId === 'door-w3-s2') {
    if (floor === 1) {
      return {
        doorId,
        targetMap: 'room-classroom',
        plaqueText: 'ĐT Toán',
        roomTitle: 'Phòng Đội tuyển Toán · Tầng 1',
        roomSubtitle: 'Dãy 3 (Dưới sảnh chính) · Không gian bồi dưỡng đội tuyển',
        actionLabel: 'Vào Phòng Đội tuyển Toán',
        returnSpawn: 'return-door-w3-s2',
      };
    }
    if (floor === 2) {
      return {
        doorId,
        targetMap: 'room-computer-lab',
        plaqueText: 'Tin học 2',
        roomTitle: 'Phòng Tin học 2 · Tầng 2',
        roomSubtitle: 'Dãy 3 (Dưới sảnh chính) · Phòng máy tính thực hành',
        actionLabel: 'Vào Phòng Tin học 2 (Tầng 2)',
        returnSpawn: 'return-door-w3-s2',
      };
    }
    return {
      doorId,
      targetMap: 'room-lounge',
      plaqueText: 'Phòng chờ',
      roomTitle: 'Phòng chờ · Tầng 3 (Dãy 3)',
      roomSubtitle: 'Không gian nghỉ ngơi & trao đổi cạnh phòng Đội tuyển Tin',
      actionLabel: 'Vào Phòng chờ (Tầng 3)',
      returnSpawn: 'return-door-w3-s2',
    };
  }

  // 4. Bridge IT room connecting Dãy 3 & Dãy 4 on ALL 3 floors!
  if (doorId === 'door-bridge-it') {
    return {
      doorId,
      targetMap: 'room-computer-lab',
      plaqueText: `Tin học (Nối 3–4)`,
      roomTitle: `Phòng Tin học · Nối Dãy 3–4 (Tầng ${floor})`,
      roomSubtitle: `Khối nối giữa Dãy 3 & Dãy 4 · Phòng máy tính Tầng ${floor}`,
      actionLabel: `Vào Phòng Tin học nối Dãy 3–4 (Tầng ${floor})`,
      returnSpawn: 'return-door-bridge-it',
    };
  }

  // 5. West 2 Lab Blocks (4 branches — no class assigned!)
  const lab = SCIENCE_LABS[doorId];
  if (lab) {
    return {
      doorId,
      targetMap: 'room-science-lab',
      plaqueText: lab.plaque,
      roomTitle: `${lab.title} · Tầng ${floor}`,
      roomSubtitle: `${lab.zone} · Tầng ${floor}`,
      actionLabel: `Vào ${lab.title}`,
      returnSpawn: `return-${doorId}`,
    };
  }

  return null;
}

export interface ResolvedDormDoor {
  doorId: string;
  building: DormBuildingNumber;
  dormFloor: DormFloorNumber;
  roomNumber: DormRoomSlot;
  code: string;
  zoneLabel: string;
  actionLabel: string;
  roomTitle: string;
  roomSubtitle: string;
  returnSpawn: string;
}

/** Formats real CVP dorm room code: C<building>.<floor>.<room>, e.g., C1.1.3. */
export function formatDormRoomCode(
  building: DormBuildingNumber,
  dormFloor: DormFloorNumber,
  roomNumber: DormRoomSlot,
): string {
  return `C${building}.${dormFloor}.${roomNumber}`;
}

export function resolveDormDoor(doorId: string, dormFloor: DormFloorNumber = 1): ResolvedDormDoor | null {
  const match = /^door-c([1-4])-r([1-6])$/.exec(doorId);
  if (!match) return null;
  const building = Number(match[1]) as DormBuildingNumber;
  const roomNumber = Number(match[2]) as DormRoomSlot;
  const code = formatDormRoomCode(building, dormFloor, roomNumber);
  const zoneLabel = building <= 2 ? 'KTX Nữ' : 'KTX Nam';
  return {
    doorId,
    building,
    dormFloor,
    roomNumber,
    code,
    zoneLabel,
    actionLabel: `Vào phòng ${code} (${zoneLabel})`,
    roomTitle: `Phòng KTX ${code} · Toà C${building} (${zoneLabel})`,
    roomSubtitle: `Tầng ${dormFloor} · Phòng ${roomNumber} (mẫu nội trú CVP)`,
    returnSpawn: `return-${doorId}`,
  };
}

export function isStairPortal(portalName: string): boolean {
  return (
    portalName === 'lobby-stairs-west' ||
    portalName === 'lobby-stairs-east' ||
    portalName.startsWith('corridor-stairs-') ||
    portalName.startsWith('corridor-spiral-') ||
    portalName.startsWith('dorm-stairs-')
  );
}

export function getRoomDefinition(mapId: string): RoomDefinition {
  return (
    ROOM_REGISTRY[mapId] ?? {
      id: mapId,
      mapId,
      title: 'Khu vực thử nghiệm',
      shortTitle: 'Khu vực thử nghiệm',
      kind: 'exterior',
      genericLabel: 'Cảnh hư cấu · Không phải khuôn viên CVP',
      backgroundColor: '#70b05e',
    }
  );
}

export function extractPortals(objects: ReadonlyArray<MapObject> | undefined): PortalMetadata[] {
  if (!objects) return [];
  const result: PortalMetadata[] = [];
  for (const obj of objects) {
    const props = obj.properties ?? [];
    const destMap = props.find(p => p.name === 'destinationMap')?.value;
    const destSpawn = props.find(p => p.name === 'destinationSpawn')?.value;
    if (typeof destMap === 'string' && typeof destSpawn === 'string') {
      result.push({
        name: obj.name,
        x: obj.x,
        y: obj.y,
        width: obj.width,
        height: obj.height,
        destinationMap: destMap,
        destinationSpawn: destSpawn,
      });
    }
  }
  return result;
}

export function extractSeats(objects: ReadonlyArray<MapObject> | undefined): SeatPoint[] {
  if (!objects) return [];
  return objects
    .filter(obj => obj.name.startsWith('seat-'))
    .map(obj => ({ name: obj.name, x: obj.x, y: obj.y }));
}

export function portalActionLabel(
  portal: PortalMetadata,
  floor: FloorNumber = 1,
  dormFloor: DormFloorNumber = 1,
): string {
  if (portal.name === 'portal-lobby') return 'Vào Đại sảnh chính';
  if (portal.name === 'portal-corridor') return 'Vào Khu 4 Dãy phòng học';
  if (portal.name === 'portal-lab') return 'Vào Khu Phòng Thí nghiệm (Trái)';
  if (portal.name === 'portal-community') return 'Vào Nhà ăn mặt kính (KTX Nam)';
  if (portal.name === 'portal-dorm') return 'Vào Ký túc xá C1–C4';
  if (portal.name === 'portal-sports') return 'Vào Nhà thể thao đa năng';
  if (portal.name === 'portal-pool') return 'Vào Bể bơi trong nhà (5 làn)';
  if (portal.name === 'lobby-to-library') return 'Đi cầu nối sang Thư viện';
  if (portal.name === 'to-corridor-west') return 'Sang Khu Phòng Thí nghiệm (Trái)';
  if (portal.name === 'to-corridor-east') return 'Sang 4 Dãy phòng học (Tầng 1 · Khối 12)';
  if (portal.name.startsWith('corridor-spiral-')) return 'Đi cầu thang xoắn · Chọn tầng';
  if (portal.name.startsWith('dorm-stairs-')) return 'Cầu thang Ký túc xá · Chọn tầng (T1–T4)';
  if (isStairPortal(portal.name)) return 'Đi cầu thang bộ · Chọn tầng';

  const resolvedDorm = resolveDormDoor(portal.name, dormFloor);
  if (resolvedDorm) return resolvedDorm.actionLabel;

  const resolvedDoor = resolveCorridorDoor(portal.name, floor);
  if (resolvedDoor) return resolvedDoor.actionLabel;

  if (portal.name === 'portal-garage') return 'Xuống Hầm để xe (Tầng hầm B1)';
  if (portal.name === 'garage-to-campus') return 'Lên Dốc ra Sân trường';
  if (portal.name === 'garage-to-lobby') return 'Lên cầu thang về Đại sảnh chính';
  if (portal.name === 'dorm-to-dining') return 'Xuống Nhà ăn mặt kính (Tầng 1)';
  if (portal.name === 'dining-to-dorm') return 'Lên Ký túc xá C1–C4';
  if (portal.name === 'exit-dorm-corridor') return `Ra Hành lang KTX (Tầng ${dormFloor})`;
  if (portal.name === 'sports-to-pool') return 'Xuống Bể bơi trong nhà (Khu dưới)';
  if (portal.name === 'pool-to-sports') return 'Lên Nhà thể thao đa năng (Khu trên)';
  if (portal.name === 'corridor-to-lobby') return 'Về Đại sảnh chính';
  if (portal.name === 'corridor-to-library') return 'Sang Thư viện Cầu nối (Tầng 2)';
  if (portal.name === 'corridor-to-campus' || portal.name === 'dorm-to-campus' || portal.destinationMap === 'campus-cvp') return 'Ra sân trường';
  if (portal.name === 'exit-corridor-front' || portal.name === 'exit-corridor-rear') {
    return `Ra Hành lang (${floorLabel(floor)})`;
  }
  if (portal.name === 'exit-lobby') return 'Về Đại sảnh chính';
  if (portal.name === 'exit-corridor') return 'Sang Hành lang Tầng 2 (Khối 11)';

  const target = ROOM_REGISTRY[portal.destinationMap];
  if (target) return `Vào ${target.title}`;
  return 'Đi qua cửa';
}

export function resolvePortalTransition(
  portal: Pick<PortalMetadata, 'destinationMap' | 'destinationSpawn'> | null | undefined,
  availableMaps: ReadonlyArray<string>,
  destinations: Readonly<Record<string, ReadonlyArray<string>>>,
): PortalResolution {
  if (!portal) {
    return {
      ok: false,
      reason: 'missing-portal',
      fallbackMessage: 'Không tìm thấy lối vào hợp lệ; bạn vẫn an toàn tại vị trí hiện tại.',
    };
  }
  if (!availableMaps.includes(portal.destinationMap)) {
    return {
      ok: false,
      reason: 'missing-room',
      fallbackMessage: 'Phòng đích chưa sẵn sàng; bạn được giữ an toàn tại vị trí hiện tại.',
    };
  }
  const spawns = destinations[portal.destinationMap] ?? [];
  if (!spawns.includes(portal.destinationSpawn)) {
    return {
      ok: false,
      reason: 'missing-spawn',
      fallbackMessage: 'Điểm xuất hiện của phòng không hợp lệ; đã hủy chuyển cảnh an toàn.',
    };
  }
  return {
    ok: true,
    destinationMap: portal.destinationMap,
    destinationSpawn: portal.destinationSpawn,
    room: getRoomDefinition(portal.destinationMap),
  };
}

export function findNearestInteraction(
  position: Vector,
  portals: ReadonlyArray<PortalMetadata>,
  seats: ReadonlyArray<SeatPoint>,
  floor: FloorNumber = 1,
  portalPadding = 22,
  seatRadius = 30,
  dormFloor: DormFloorNumber = 1,
): InteractionPrompt | null {
  let nearestPortal: { portal: PortalMetadata; distSq: number } | null = null;
  for (const portal of portals) {
    const inside =
      position.x >= portal.x - portalPadding &&
      position.x <= portal.x + portal.width + portalPadding &&
      position.y >= portal.y - portalPadding &&
      position.y <= portal.y + portal.height + portalPadding;
    if (!inside) continue;
    const cx = portal.x + portal.width / 2;
    const cy = portal.y + portal.height / 2;
    const distSq = (position.x - cx) ** 2 + (position.y - cy) ** 2;
    if (!nearestPortal || distSq < nearestPortal.distSq) {
      nearestPortal = { portal, distSq };
    }
  }
  if (nearestPortal) {
    return {
      kind: 'portal',
      id: nearestPortal.portal.name,
      actionLabel: portalActionLabel(nearestPortal.portal, floor, dormFloor),
      destinationMap: nearestPortal.portal.destinationMap,
      destinationSpawn: nearestPortal.portal.destinationSpawn,
      isStairs: isStairPortal(nearestPortal.portal.name),
    };
  }

  let nearestSeat: { seat: SeatPoint; distSq: number } | null = null;
  const maxSeatDistSq = seatRadius * seatRadius;
  for (const seat of seats) {
    const distSq = (position.x - seat.x) ** 2 + (position.y - seat.y) ** 2;
    if (distSq <= maxSeatDistSq && (!nearestSeat || distSq < nearestSeat.distSq)) {
      nearestSeat = { seat, distSq };
    }
  }
  if (nearestSeat) {
    return {
      kind: 'seat',
      id: nearestSeat.seat.name,
      actionLabel: 'Ngồi xuống',
      x: nearestSeat.seat.x,
      y: nearestSeat.seat.y,
    };
  }

  return null;
}

export function resolveActiveRoomHeader(
  room: RoomDefinition,
  ctx: RoomContext,
  eraId: string,
): { title: string; subtitle: string; returnSpawn: string } {
  const era = CLASSROOM_ERAS.find(item => item.id === eraId) ?? CLASSROOM_ERAS[0]!;
  if (ctx.doorId) {
    const door = resolveCorridorDoor(ctx.doorId, ctx.floor);
    if (door) {
      const suffix = door.classSlot ? ` (${era.shortLabel})` : '';
      return {
        title: `${door.roomTitle}${suffix}`,
        subtitle: door.roomSubtitle,
        returnSpawn: door.returnSpawn,
      };
    }
  }
  if (room.kind === 'classroom') {
    const info = getClassroomInfo(ctx.floor, ctx.slot);
    return {
      title: `${info.code} · ${info.subject} · Dãy ${info.wing} (${era.shortLabel})`,
      subtitle: `${floorLabel(ctx.floor)} · Chào mừng về CVP`,
      returnSpawn: `return-door-a${ctx.slot}`,
    };
  }
  if (room.kind === 'computer-lab') {
    return {
      title: `Phòng Tin học · Nối Dãy 3–4 (Tầng ${ctx.floor})`,
      subtitle: `Phòng máy tính thực hành · ${floorLabel(ctx.floor)}`,
      returnSpawn: 'return-door-bridge-it',
    };
  }
  if (room.kind === 'science-lab') {
    return {
      title: `Phòng Thí nghiệm · Tầng ${ctx.floor}`,
      subtitle: 'Khu Phòng Thí nghiệm phía Tây (không của lớp nào)',
      returnSpawn: 'return-door-lab-ly1',
    };
  }
  if (room.kind === 'dorm-room') {
    const dormFloor = ctx.dormFloor ?? 1;
    const resolved = ctx.doorId ? resolveDormDoor(ctx.doorId, dormFloor) : null;
    if (resolved) {
      return {
        title: resolved.roomTitle,
        subtitle: resolved.roomSubtitle,
        returnSpawn: resolved.returnSpawn,
      };
    }
    return {
      title: `Phòng KTX C1.${dormFloor}.1 · Toà C1 (KTX Nữ)`,
      subtitle: `Tầng ${dormFloor} · Phòng 1 (mẫu nội trú CVP)`,
      returnSpawn: 'return-door-c1-r1',
    };
  }
  if (room.kind === 'lounge') {
    return {
      title: 'Phòng chờ · Tầng 3 (Dãy 3)',
      subtitle: 'Không gian nghỉ ngơi cạnh phòng Đội tuyển Tin học',
      returnSpawn: 'return-door-w3-s2',
    };
  }
  return {
    title: room.title,
    subtitle: room.genericLabel,
    returnSpawn: 'from-lobby',
  };
}
