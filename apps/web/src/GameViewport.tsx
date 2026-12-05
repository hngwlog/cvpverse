import { dormFloorLabel } from './game/dormLayout';
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { DEFAULT_APPEARANCE, type PlayerAppearance } from './playerProfile';
import type { SeasonThemeId } from './seasonTheme';
import { campusLandmarkName } from './game/campusLabels';
import type { ActiveInteraction, GameHandle } from './game/mountGame';
import type { RoomSafetyRoster } from './game/multiplayer';
import type { NpcDialogue } from './game/npcs';
import { RoomSafety } from './RoomSafety';
import { CommunityChat } from './CommunityChat';
import {
  ITEM_CATALOG,
  formatClockNow,
  grantInventoryItem,
  loadPlayerState,
  recordRoomVisit,
  savePlayerState,
  type InventoryItemId,
  type LocalPlayerState,
  type RoomChatMessage,
} from './game/playerState';
import { SPORT_ACTIVITIES, type SportActivityPoint } from './game/sportsGames';
import type { ActiveVehicleState } from './game/vehicles';
import { GameDock, NpcDialogueBox, type DockTab } from './GameDock';
import { SportsActivityModal } from './SportsActivityModal';
import {
  CLASSROOM_ERAS,
  CVP_CLASSES,
  floorLabel,
  floorToGrade,
  getRoomDefinition,
  resolveActiveRoomHeader,
  type ClassSlotNumber,
  type DormFloorNumber,
  type FloorNumber,
  type RoomContext,
  type RoomDefinition,
} from './game/rooms';

type GameStatus = 'loading' | 'ready' | 'error';

export type GameViewportHandle = {
  enterRoom: (mapId: string, spawnName?: string, context?: Partial<RoomContext>) => boolean;
  triggerInteract: () => void;
};

export function GameViewport({
  active,
  reducedMotion,
  seasonTheme = 'default',
  mapId,
  multiplayer = false,
  multiplayerAccountId,
  roomSafetyEnabled = false,
  communityChatEnabled = false,
  communityChatAccountId,
  guestName,
  cohortTag,
  roleLabel,
  isSignedIn = false,
  playerAppearance,
  onRoomChange,
  viewportRef,
  children,
}: {
  active: boolean;
  reducedMotion: boolean;
  seasonTheme?: SeasonThemeId;
  mapId?: string;
  multiplayer?: boolean;
  multiplayerAccountId?: string;
  roomSafetyEnabled?: boolean;
  communityChatEnabled?: boolean;
  communityChatAccountId?: string;
  guestName?: string;
  cohortTag?: string;
  roleLabel?: string;
  isSignedIn?: boolean;
  playerAppearance?: PlayerAppearance;
  onRoomChange?: (room: RoomDefinition, context: RoomContext) => void;
  viewportRef?: Ref<GameViewportHandle>;
  children: ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GameHandle | null>(null);
  const pointerRef = useRef<number | null>(null);
  const [status, setStatus] = useState<GameStatus>('loading');
  const [landmark, setLandmark] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomDefinition>(() => getRoomDefinition(mapId ?? 'demo'));
  const [roomCtx, setRoomCtx] = useState<RoomContext>({ floor: 1, slot: 1 });
  const [interaction, setInteraction] = useState<ActiveInteraction | null>(null);
  const [vehicle, setVehicle] = useState<ActiveVehicleState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [networkStatus, setNetworkStatus] = useState({ message: 'Đang kết nối…', peers: 0 });
  const [safetyRoster, setSafetyRoster] = useState<RoomSafetyRoster | null>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [relationshipRevision, setRelationshipRevision] = useState(0);
  const [stairsOpen, setStairsOpen] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab | null>(null);
  const [activeDialogue, setActiveDialogue] = useState<NpcDialogue | null>(null);
  const [dialogueRewardNote, setDialogueRewardNote] = useState<string | null>(null);
  const [activeSport, setActiveSport] = useState<SportActivityPoint | null>(null);
  const [playerState, setPlayerState] = useState<LocalPlayerState>(() => loadPlayerState());
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>(() => [
    {
      id: 'welcome-1',
      sender: 'CVPverse',
      text: 'Chào mừng về CVP! Bấm E gần Bác bảo vệ, thầy cô, xe dưới hầm B1 hoặc sân thể thao để tương tác.',
      kind: 'system',
      timestamp: formatClockNow(),
    },
  ]);
  const [classroomEraId, setClassroomEraId] = useState<string>(CLASSROOM_ERAS[0]?.id ?? 'era-2025-2026');
  const [attempt, setAttempt] = useState(0);
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [systemReducedMotion, setSystemReducedMotion] = useState(() => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const activeDockTab = communityChatEnabled && (dockTab === 'chat' || dockTab === 'friends') ? null : dockTab;
  const getAccountChatRoomToken = useCallback(() => gameRef.current?.getAccountChatRoomToken?.(), []);
  const getGuestChatToken = useCallback(() => gameRef.current?.getGuestChatToken?.(), []);
  const effectiveActive = active && !stairsOpen && !activeDialogue && !activeSport && activeDockTab !== 'chat'
    && !(multiplayer && roomSafetyEnabled && safetyOpen);
  const activeRef = useRef(effectiveActive);
  activeRef.current = effectiveActive;
  const seasonRef = useRef<SeasonThemeId>(seasonTheme);
  seasonRef.current = seasonTheme;

  const appendChat = useCallback((sender: string, text: string, kind: RoomChatMessage['kind'], tag?: string) => {
    setChatMessages(prev => [
      ...prev.slice(-39),
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, sender, tag, text, kind, timestamp: formatClockNow() },
    ]);
  }, []);

  const updatePlayerState = useCallback((updater: (prev: LocalPlayerState) => LocalPlayerState) => {
    setPlayerState(prev => {
      const next = updater(prev);
      savePlayerState(next);
      return next;
    });
  }, []);

  const handleNpcDialogue = useCallback((dialogue: NpcDialogue) => {
    setActiveDialogue(dialogue);
    if (multiplayer) return;
    let rewardMsg: string | null = null;
    updatePlayerState(prev => {
      let next = prev;
      if (!prev.talkedNpcIds.includes(dialogue.npcId)) {
        next = { ...next, talkedNpcIds: [...next.talkedNpcIds, dialogue.npcId], points: next.points + 5 };
      }
      if (dialogue.rewardItemId && Object.hasOwn(ITEM_CATALOG, dialogue.rewardItemId)) {
        const itemId = dialogue.rewardItemId as InventoryItemId;
        const granted = grantInventoryItem(next, itemId);
        next = granted.state;
        if (granted.added) {
          rewardMsg = `🎁 Đã nhận vật phẩm mới: ${ITEM_CATALOG[itemId].icon} ${ITEM_CATALOG[itemId].name}`;
        }
      }
      return next;
    });
    setDialogueRewardNote(rewardMsg);
    appendChat(dialogue.name, dialogue.lines[0] ?? 'Chào em!', 'npc', dialogue.roleTitle);
  }, [appendChat, multiplayer, updatePlayerState]);

  const handleSportComplete = useCallback((activity: SportActivityPoint, finalScore: number) => {
    let earnedBadge: string | null = null;
    updatePlayerState(prev => {
      const best = Math.max(prev.bestScores[activity.sport], finalScore);
      let next: LocalPlayerState = {
        ...prev,
        points: prev.points + Math.max(5, finalScore * 2),
        bestScores: { ...prev.bestScores, [activity.sport]: best },
      };
      if (finalScore >= activity.badgeThreshold) {
        const granted = grantInventoryItem(next, activity.badgeItemId);
        next = granted.state;
        if (granted.added) {
          earnedBadge = ITEM_CATALOG[activity.badgeItemId].name;
        }
      }
      return next;
    });
    const who = guestName || 'Bạn';
    appendChat(
      'Hoạt động thể thao',
      `${who} vừa đạt ${finalScore} ${activity.unitLabel} ở ${activity.title}${earnedBadge ? ` và nhận ${earnedBadge}!` : '!'}`,
      'system',
    );
    if (earnedBadge) {
      setNotice(`🏆 Đã mở khóa ${earnedBadge} trong Túi đồ!`);
    }
  }, [appendChat, guestName, updatePlayerState]);

  const handleUseItem = useCallback((itemId: InventoryItemId) => {
    const spec = ITEM_CATALOG[itemId];
    if (!spec) return;
    setNotice(`${spec.icon} ${spec.useMessage}`);
    appendChat(guestName || 'Bạn', spec.useMessage, 'system');
  }, [appendChat, guestName]);

  const handleToggleBuddy = useCallback((buddyId: string) => {
    updatePlayerState(prev => {
      const exists = prev.addedBuddyIds.includes(buddyId);
      return {
        ...prev,
        addedBuddyIds: exists ? prev.addedBuddyIds.filter(id => id !== buddyId) : [...prev.addedBuddyIds, buddyId],
      };
    });
  }, [updatePlayerState]);

  const handleSendChat = useCallback((text: string) => {
    appendChat(guestName || 'Thành viên CVP', text, 'player', cohortTag);
  }, [appendChat, cohortTag, guestName]);

  useImperativeHandle(viewportRef, () => ({
    enterRoom(targetMapId: string, targetSpawnName?: string, context?: Partial<RoomContext>) {
      setStairsOpen(false);
      return gameRef.current?.enterRoom(targetMapId, targetSpawnName, context) ?? false;
    },
    triggerInteract() {
      gameRef.current?.triggerInteract();
    },
  }), []);

  useEffect(() => {
    if (!stairsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setStairsOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [stairsOpen]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setSystemReducedMotion(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => { setSafetyOpen(false); }, [multiplayerAccountId]);

  useEffect(() => {
    let cancelled = false;
    function fail(error: unknown) {
      if (cancelled) return;
      if (import.meta.env.DEV) console.error('Không thể khởi tạo bản đồ:', error);
      setStatus('error');
    }
    const initialRoom = getRoomDefinition(mapId ?? 'demo');
    const initialCtx: RoomContext = { floor: 1, slot: 1 };
    setStatus('loading');
    setRoom(initialRoom);
    setRoomCtx(initialCtx);
    setInteraction(null);
    setVehicle(null);
    setNotice(null);
    setNetworkStatus({ message: 'Đang kết nối…', peers: 0 });
    setSafetyRoster(null);
    if (!multiplayer || !roomSafetyEnabled) setSafetyOpen(false);
    if (multiplayer) setDockTab(null);
    setStairsOpen(false);
    onRoomChange?.(initialRoom, initialCtx);
    void import('./game/mountGame').then(({ mountGame }) => {
      if (cancelled || !containerRef.current) return;
      try {
        const game = mountGame(containerRef.current, {
          mapId,
          multiplayer,
          multiplayerAccountId,
          onRoomSafetyRoster: roomSafetyEnabled ? roster => {
            if (!cancelled) setSafetyRoster(roster);
          } : undefined,
          onMultiplayerStatus: nextStatus => {
            if (!cancelled) setNetworkStatus(nextStatus);
          },
          guestName,
          playerAppearance,
          onLandmark: mapId === 'campus-cvp' ? setLandmark : undefined,
          onRoomChange: (nextRoom, nextCtx) => {
            if (cancelled) return;
            setRoom(nextRoom);
            setRoomCtx(nextCtx);
            setActiveDialogue(null);
            setActiveSport(null);
            if (!multiplayer) updatePlayerState(prev => recordRoomVisit(prev, nextRoom.mapId));
            onRoomChange?.(nextRoom, nextCtx);
          },
          onInteractionChange: nextInteraction => {
            if (cancelled) return;
            setInteraction(nextInteraction);
          },
          onVehicleChange: nextVehicle => {
            if (cancelled) return;
            setVehicle(nextVehicle);
          },
          onNpcDialogue: dialogue => {
            if (cancelled) return;
            handleNpcDialogue(dialogue);
          },
          onSportOpen: activity => {
            if (cancelled) return;
            setActiveSport(activity);
          },
          onNotice: nextNotice => {
            if (cancelled) return;
            setNotice(nextNotice);
          },
          onStairsOpen: () => {
            if (cancelled) return;
            setStairsOpen(true);
          },
          reducedMotion: reducedMotion || systemReducedMotion,
          season: seasonRef.current,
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
  }, [attempt, guestName, handleNpcDialogue, mapId, multiplayer, multiplayerAccountId, onRoomChange, playerAppearance, reducedMotion, roomSafetyEnabled, systemReducedMotion, updatePlayerState]);

  useEffect(() => {
    gameRef.current?.setActive(effectiveActive);
    if (!effectiveActive) {
      pointerRef.current = null;
      gameRef.current?.setInput({ x: 0, y: 0 });
      setStick({ x: 0, y: 0 });
    }
  }, [effectiveActive]);

  useEffect(() => {
    gameRef.current?.setSeason?.(seasonTheme);
  }, [seasonTheme]);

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

  function pickStairDestination(targetMapId: string, spawnName: string, nextCtx?: Partial<RoomContext>) {
    setStairsOpen(false);
    if (multiplayer) {
      if (targetMapId === 'room-corridor' && nextCtx?.floor) gameRef.current?.setFloor(nextCtx.floor);
      return;
    }
    if (targetMapId === room.mapId && nextCtx?.floor && room.kind === 'corridor') {
      gameRef.current?.setFloor(nextCtx.floor);
      return;
    }
    gameRef.current?.enterRoom(targetMapId, spawnName, nextCtx);
  }

  const isInterior = room.kind !== 'exterior';
  const isCorridorSubRoom =
    room.kind === 'classroom' ||
    room.kind === 'computer-lab' ||
    room.kind === 'science-lab' ||
    room.kind === 'lounge';
  const grade = floorToGrade(roomCtx.floor);
  const dormFloor: DormFloorNumber = roomCtx.dormFloor ?? 1;
  const activeHeader = resolveActiveRoomHeader(room, roomCtx, classroomEraId);
  const roomHeading =
    room.kind === 'corridor'
      ? `Nhà học & Lab · ${floorLabel(roomCtx.floor)} (${grade}A1–${grade}A15)`
      : room.kind === 'dorm-corridor'
        ? `Ký túc xá · ${dormFloorLabel(dormFloor)}`
        : room.kind === 'dorm-room' || isCorridorSubRoom
          ? activeHeader.title
          : room.title;
  const isRegularClass = room.kind === 'classroom' && (!roomCtx.doorId || roomCtx.doorId.startsWith('door-a'));

  return <div className="game-frame">
    <div className="game-viewport" role="region" tabIndex={0} aria-label="Khu vực trò chơi thử nghiệm" aria-describedby="game-instructions" ref={containerRef} />
    {status !== 'ready' && <div className="game-overlay" role={status === 'error' ? 'alert' : 'status'}>
      {status === 'loading' ? <p>Đang tải bản đồ thử nghiệm…</p> : <><p>Không thể tải bản đồ thử nghiệm. Vui lòng thử lại.</p><button className="button button-small" onClick={() => setAttempt(value => value + 1)}>Thử lại</button></>}
    </div>}
    <div className="immersive-hud">
      <div className="immersive-hud-row">{children}</div>
      {multiplayer && (
        <p className="multiplayer-status" role="status" aria-label="Trạng thái chơi cùng">
          {networkStatus.message} · {networkStatus.peers} khách khác trong phòng
        </p>
      )}
      {multiplayer && roomSafetyEnabled && <RoomSafety
        key={multiplayerAccountId ?? 'guest'}
        roster={safetyRoster}
        onOpenChange={setSafetyOpen}
        submit={async (id, action) => {
          const submit = gameRef.current?.submitRoomSafety;
          if (!submit) throw new Error('Không còn kết nối với phòng.');
          await submit(id, action);
          if (action.action !== 'report') setRelationshipRevision(value => value + 1);
        }}
      />}
      {status === 'ready' && !isInterior && mapId === 'campus-cvp' && landmark && (
        <p className="campus-landmark" role="status">{campusLandmarkName(landmark)} · vị trí mô phỏng</p>
      )}
      {status === 'ready' && isInterior && (
        <div className="room-banner-wrap">
          <div className="room-banner" role="status">
            <span>{roomHeading}</span>
            {!multiplayer && isCorridorSubRoom && (
              <button
                type="button"
                className="room-nav-btn"
                onClick={() => gameRef.current?.enterRoom('room-corridor', activeHeader.returnSpawn, { floor: roomCtx.floor, slot: roomCtx.slot, doorId: undefined })}
              >
                Hành lang
              </button>
            )}
            {room.kind === 'dorm-room' && (
              <button
                type="button"
                className="room-nav-btn"
                onClick={() => gameRef.current?.enterRoom('room-dorm-corridor', activeHeader.returnSpawn, { dormFloor, doorId: undefined })}
              >
                Hành lang KTX
              </button>
            )}
            {import.meta.env.DEV && !multiplayer && room.kind === 'community' && (
              <button
                type="button"
                className="room-nav-btn"
                onClick={() => gameRef.current?.enterRoom('room-dorm-corridor', 'from-dining')}
              >
                Lên sân chung · Tầng 2
              </button>
            )}
            {!multiplayer && room.kind === 'sports-hall' && (
              <>
                <button
                  type="button"
                  className="room-nav-btn"
                  onClick={() => {
                    const act = SPORT_ACTIVITIES.find(item => item.id === 'sport-hall-basketball');
                    if (act) setActiveSport(act);
                  }}
                >
                  🏀 Ném rổ
                </button>
                <button
                  type="button"
                  className="room-nav-btn"
                  onClick={() => {
                    const act = SPORT_ACTIVITIES.find(item => item.id === 'sport-hall-badminton');
                    if (act) setActiveSport(act);
                  }}
                >
                  🏸 Cầu lông
                </button>
                <button
                  type="button"
                  className="room-nav-btn"
                  onClick={() => gameRef.current?.enterRoom('room-pool', 'from-sports')}
                >
                  Xuống Bể bơi
                </button>
              </>
            )}
            {!multiplayer && room.kind === 'pool' && (
              <>
                <button
                  type="button"
                  className="room-nav-btn"
                  onClick={() => {
                    const act = SPORT_ACTIVITIES.find(item => item.id === 'sport-pool-swim');
                    if (act) setActiveSport(act);
                  }}
                >
                  🏊 Bơi 50m
                </button>
                <button
                  type="button"
                  className="room-nav-btn"
                  onClick={() => gameRef.current?.enterRoom('room-sports-hall', 'from-pool')}
                >
                  Lên Nhà đa năng
                </button>
              </>
            )}
            {room.kind === 'garage' && (
              <button
                type="button"
                className="room-nav-btn"
                onClick={() => gameRef.current?.enterRoom('room-lobby', 'from-stairs', { floor: 1 })}
              >
                Đại sảnh
              </button>
            )}
            {!multiplayer && room.kind === 'library' && (
              <>
                <button
                  type="button"
                  className="room-nav-btn"
                  onClick={() => gameRef.current?.enterRoom('room-lobby', 'from-library', { floor: 1 })}
                >
                  Đại sảnh
                </button>
                <button
                  type="button"
                  className="room-nav-btn"
                  onClick={() => gameRef.current?.enterRoom('room-corridor', 'from-library', { floor: 2 })}
                >
                  T2 · K11
                </button>
              </>
            )}
            {!multiplayer && room.defaultExitSpawn && room.kind !== 'dorm-room' && (
              <button
                type="button"
                className="room-exit-btn"
                onClick={() => gameRef.current?.enterRoom('campus-cvp', room.defaultExitSpawn)}
              >
                Ra sân ↗
              </button>
            )}
          </div>
          {!multiplayer && room.kind === 'corridor' && (
            <div className="classroom-switcher" role="group" aria-label="Chọn tầng và khu nhà học">
              {([1, 2, 3] as ReadonlyArray<FloorNumber>).map(floorNum => (
                <button
                  key={floorNum}
                  type="button"
                  className={`floor-chip ${roomCtx.floor === floorNum ? 'active' : ''}`}
                  aria-pressed={roomCtx.floor === floorNum}
                  onClick={() => gameRef.current?.setFloor(floorNum)}
                >
                  T{floorNum} · K{floorToGrade(floorNum)}
                </button>
              ))}
              <span className="switcher-sep" aria-hidden="true">|</span>
              <button
                type="button"
                className="floor-chip"
                onClick={() => gameRef.current?.enterRoom('room-corridor', 'zone-lab', { floor: roomCtx.floor })}
              >
                Khu Lab
              </button>
              {([1, 2, 3, 4] as const).map(wingNum => (
                <button
                  key={wingNum}
                  type="button"
                  className="floor-chip"
                  onClick={() => gameRef.current?.enterRoom('room-corridor', `wing-${wingNum}`, { floor: roomCtx.floor })}
                >
                  Dãy {wingNum}
                </button>
              ))}
              <button
                type="button"
                className="floor-chip"
                onClick={() => gameRef.current?.enterRoom('room-corridor', 'zone-it', { floor: roomCtx.floor })}
              >
                Tin 3–4
              </button>
              <span className="switcher-sep" aria-hidden="true">|</span>
              <button
                type="button"
                className="floor-chip"
                onClick={() => gameRef.current?.enterRoom('room-lobby', 'from-corridor', { floor: 1 })}
              >
                Đại sảnh
              </button>
              <button
                type="button"
                className="floor-chip"
                onClick={() => gameRef.current?.enterRoom('room-library', 'from-corridor', { floor: 2 })}
              >
                Thư viện
              </button>
            </div>
          )}
          {room.kind === 'dorm-corridor' && (
            <div className="classroom-switcher" role="group" aria-label="Chọn tầng và toà Ký túc xá">
              {([1, 2, 3, 4] as ReadonlyArray<DormFloorNumber>).map(fNum => (
                <button
                  key={fNum}
                  type="button"
                  className={`floor-chip ${dormFloor === fNum ? 'active' : ''}`}
                  aria-pressed={dormFloor === fNum}
                  onClick={() => gameRef.current?.setDormFloor(fNum)}
                >
                  Tầng {fNum}
                </button>
              ))}
              {dormFloor === 2 && ([1, 2, 3, 4] as const).map(bNum => (
                <button
                  key={bNum}
                  type="button"
                  className="floor-chip"
                  onClick={() => gameRef.current?.enterRoom('room-dorm-corridor', `bldg-c${bNum}`, { dormFloor })}
                >
                  Toà C{bNum}
                </button>
              ))}
            </div>
          )}
          {room.kind === 'garage' && (
            <div className="classroom-switcher" role="group" aria-label="Chọn khu đỗ xe và phương tiện">
              <button
                type="button"
                className="floor-chip"
                onClick={() => gameRef.current?.enterRoom('room-garage', 'zone-cars')}
              >
                Khu A · Ô tô
              </button>
              <button
                type="button"
                className="floor-chip"
                onClick={() => gameRef.current?.enterRoom('room-garage', 'zone-ebikes')}
              >
                Khu B · Xe điện
              </button>
              <button
                type="button"
                className="floor-chip"
                onClick={() => gameRef.current?.enterRoom('room-garage', 'zone-50cc')}
              >
                Khu C · Xe 50cc
              </button>
              <span className="switcher-sep" aria-hidden="true">|</span>
              <button
                type="button"
                className={`floor-chip ${vehicle?.kind === 'car' ? 'active' : ''}`}
                onClick={() => gameRef.current?.mountVehicle('vehicle-car-white')}
              >
                Lái Ô tô
              </button>
              <button
                type="button"
                className={`floor-chip ${vehicle?.kind === 'ebike' ? 'active' : ''}`}
                onClick={() => gameRef.current?.mountVehicle('vehicle-ebike-mint')}
              >
                Lái Xe điện
              </button>
              <button
                type="button"
                className={`floor-chip ${vehicle?.kind === 'moto50' ? 'active' : ''}`}
                onClick={() => gameRef.current?.mountVehicle('vehicle-50cc-red')}
              >
                Lái Xe 50cc
              </button>
            </div>
          )}
          {!multiplayer && isRegularClass && (
            <div className="classroom-switcher" aria-label="Chọn khối, lớp và niên khóa">
              {([1, 2, 3] as ReadonlyArray<FloorNumber>).map(floorNum => (
                <button
                  key={floorNum}
                  type="button"
                  className={`floor-chip ${roomCtx.floor === floorNum ? 'active' : ''}`}
                  aria-pressed={roomCtx.floor === floorNum}
                  onClick={() => gameRef.current?.setFloor(floorNum)}
                >
                  Khối {floorToGrade(floorNum)}
                </button>
              ))}
              <label className="sr-only" htmlFor="classroom-subject">Chọn lớp từ A1 đến A15</label>
              <select
                id="classroom-subject"
                aria-label="Chọn lớp từ A1 đến A15"
                value={roomCtx.slot}
                onChange={e => gameRef.current?.setClassSlot(Number(e.target.value) as ClassSlotNumber)}
              >
                {CVP_CLASSES.map(cls => (
                  <option key={cls.slot} value={cls.slot}>
                    {grade}{cls.shortCode} · {cls.subject} (Dãy {cls.wing})
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor="classroom-era">Niên khóa mẫu</label>
              <select
                id="classroom-era"
                aria-label="Niên khóa mẫu"
                value={classroomEraId}
                onChange={e => setClassroomEraId(e.target.value)}
              >
                {CLASSROOM_ERAS.map(era => (
                  <option key={era.id} value={era.id}>{era.shortLabel}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      {status === 'ready' && vehicle && (
        <div className="vehicle-pill" role="status" aria-label="Trạng thái lái xe">
          <span>
            {vehicle.kind === 'car' ? '🚗' : '🛵'} <strong>{vehicle.shortLabel}</strong> · {vehicle.speedKmh} km/h
          </span>
          <button
            type="button"
            className="room-nav-btn"
            onClick={() => gameRef.current?.dismountVehicle()}
          >
            Đỗ xe (F)
          </button>
        </div>
      )}
      {notice && (
        <p className="room-notice" role="status">
          {notice}
          <button type="button" onClick={() => setNotice(null)} aria-label="Đóng thông báo">×</button>
        </p>
      )}
      {communityChatEnabled && (communityChatAccountId || (multiplayer && !multiplayerAccountId)) && (
        <CommunityChat key={communityChatAccountId ?? 'guest'} accountId={communityChatAccountId}
          getGuestToken={getGuestChatToken} getAccountRoomToken={getAccountChatRoomToken} relationshipRevision={relationshipRevision} />
      )}
    </div>
    {status === 'ready' && interaction && !stairsOpen && !activeDialogue && !activeSport && (
      <button
        type="button"
        className="interact-pill"
        onClick={() => gameRef.current?.triggerInteract()}
      >
        <kbd aria-hidden="true">E</kbd>
        <span>{interaction.actionLabel}</span>
      </button>
    )}
    {status === 'ready' && activeDialogue && (
      <NpcDialogueBox
        dialogue={activeDialogue}
        rewardNotice={multiplayer ? null : dialogueRewardNote}
        onClose={() => {
          setActiveDialogue(null);
          setDialogueRewardNote(null);
        }}
      />
    )}
    {status === 'ready' && activeSport && (
      <SportsActivityModal
        activity={activeSport}
        bestScore={multiplayer ? undefined : playerState.bestScores[activeSport.sport]}
        reducedMotion={reducedMotion || systemReducedMotion}
        onComplete={multiplayer ? undefined : handleSportComplete}
        onClose={() => setActiveSport(null)}
      />
    )}
    {!multiplayer && status === 'ready' && !stairsOpen && !activeSport && (
      <GameDock
        activeTab={activeDockTab}
        hideLocalSocial={communityChatEnabled}
        onToggleTab={setDockTab}
        playerState={playerState}
        displayName={guestName || 'Người bạn'}
        cohortTag={cohortTag}
        roleLabel={roleLabel || 'Khám phá CVP'}
        appearance={playerAppearance ?? DEFAULT_APPEARANCE}
        isSignedIn={isSignedIn}
        roomTitle={room.shortTitle}
        chatMessages={chatMessages}
        onSendChat={handleSendChat}
        onUseItem={handleUseItem}
        onToggleBuddy={handleToggleBuddy}
      />
    )}
    {stairsOpen && (
      <div className="game-panel-backdrop" onClick={() => setStairsOpen(false)}>
        <div
          className="stair-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stair-modal-title"
          onClick={e => e.stopPropagation()}
        >
          <button className="close" type="button" onClick={() => setStairsOpen(false)} aria-label="Đóng">×</button>
          <p className="stair-eyebrow">{room.kind === 'dorm-corridor' ? 'CẦU THANG KÝ TÚC XÁ C1–C4' : 'CẦU THANG BỘ CVP'}</p>
          <h2 id="stair-modal-title">Chọn tầng hoặc không gian muốn đến</h2>
          <p className="stair-sub">Vị trí hiện tại: <strong>{room.kind === 'dorm-corridor' ? dormFloorLabel(dormFloor) : room.kind === 'corridor' ? floorLabel(roomCtx.floor) : room.title}</strong></p>
          {room.kind === 'dorm-corridor' ? (
            <div className="stair-cards">
              {([4, 3, 2, 1] as ReadonlyArray<DormFloorNumber>).map(fNum => (
                <button
                  key={fNum}
                  type="button"
                  className={`stair-card ${dormFloor === fNum ? 'current' : ''}`}
                  onClick={() => {
                    setStairsOpen(false);
                    gameRef.current?.setDormFloor(fNum);
                  }}
                >
                  <strong>Tầng {fNum}</strong>
                  <small>{fNum === 1 ? 'KTX nữ C1–C2 hoặc Nhà ăn C3–C4' : dormFloorLabel(fNum)}</small>
                </button>
              ))}
              <button
                type="button"
                className="stair-card stair-card-out"
                onClick={() => pickStairDestination('campus-cvp', 'return-dorm')}
              >
                <strong>Ra sân Ký túc xá ↗</strong>
                <small>Quay về khuôn viên ngoài trời</small>
              </button>
            </div>
          ) : (
          <div className="stair-cards">
            <button
              type="button"
              className={`stair-card ${room.kind === 'corridor' && roomCtx.floor === 3 ? 'current' : ''}`}
              onClick={() => pickStairDestination('room-corridor', 'wing-1', { floor: 3 })}
            >
              <strong>Tầng 3 · Khối 10</strong>
              <small>10A1–10A15 · ĐT Tin, Phòng chờ &amp; Tin 3–4</small>
            </button>
            <button
              type="button"
              className={`stair-card ${room.kind === 'corridor' && roomCtx.floor === 2 ? 'current' : ''}`}
              onClick={() => pickStairDestination('room-corridor', 'wing-1', { floor: 2 })}
            >
              <strong>Tầng 2 · Khối 11</strong>
              <small>11A1–11A15 · Phòng Tin học &amp; Thư viện</small>
            </button>
            <button
              type="button"
              className={`stair-card ${room.kind === 'corridor' && roomCtx.floor === 1 ? 'current' : ''}`}
              onClick={() => pickStairDestination('room-corridor', 'wing-1', { floor: 1 })}
            >
              <strong>Tầng 1 · Khối 12</strong>
              <small>12A1–12A15 · ĐT Lý, ĐT Toán &amp; Tin 3–4</small>
            </button>
            {!multiplayer && <>
            <button
              type="button"
              className="stair-card"
              onClick={() => pickStairDestination('room-corridor', 'zone-lab', { floor: roomCtx.floor })}
            >
              <strong>Khu Phòng Thí nghiệm (Trái)</strong>
              <small>2 block Lý · Hóa · Sinh · STEM (không của lớp nào)</small>
            </button>
            <button
              type="button"
              className="stair-card"
              onClick={() => pickStairDestination('room-library', 'from-lobby', { floor: 2 })}
            >
              <strong>Thư viện Cầu nối · Tầng 2</strong>
              <small>Vách kính spider, giá sách mở &amp; bàn tự học</small>
            </button>
            <button
              type="button"
              className={`stair-card ${room.kind === 'lobby' ? 'current' : ''}`}
              onClick={() => pickStairDestination('room-lobby', 'from-stairs', { floor: 1 })}
            >
              <strong>Đại sảnh chính · Tầng 1</strong>
              <small>Sảnh 5 nhịp mở &amp; cầu thang bộ lên tầng</small>
            </button>
            <button
              type="button"
              className="stair-card stair-card-out"
              onClick={() => pickStairDestination('campus-cvp', room.defaultExitSpawn ?? 'return-lobby')}
            >
              <strong>Ra sân trường CVP ↗</strong>
              <small>Quay về khuôn viên ngoài trời</small>
            </button>
            </>}
          </div>
          )}
        </div>
      </div>
    )}
    {status === 'ready' && <div className="joystick" aria-label="Cần điều khiển cảm ứng" onPointerDown={event => {
      if (!effectiveActive || pointerRef.current !== null) return;
      pointerRef.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      move(event);
    }} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <span className="joystick-knob" style={{ transform: `translate(${stick.x * 30}px, ${stick.y * 30}px)` }} />
    </div>}
  </div>;
}
