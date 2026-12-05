import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_CONTEXT_HEADER, ACCOUNT_PROFILE_IMPORT_PATH, ACCOUNT_PROFILE_PATH, AUTH_CONFIG_PATH,
  AUTH_GOOGLE_PATH, AUTH_LOGOUT_PATH, AUTH_SESSION_PATH, HEALTH_PATH, isAccountProfile, type AccountProfile,
} from '@cvpverse/shared';
import { App } from './App';
import { DEFAULT_APPEARANCE } from './playerProfile';

const game = vi.hoisted(() => ({ destroy: vi.fn(), setInput: vi.fn(), setActive: vi.fn(), mount: vi.fn() }));
vi.mock('./game/mountGame', () => ({ mountGame: game.mount }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

describe('hồ sơ tài khoản Google', () => {
  const firstId = '00000000-0000-0000-0000-000000000001';
  const secondId = '00000000-0000-0000-0000-000000000002';
  const guestProfile = { displayName: 'Khách Mây', cohort: 'K28', className: 'Chuyên Tin', role: 'student', appearance: DEFAULT_APPEARANCE };
  const storedGuest = JSON.stringify({ version: 1, profile: guestProfile });
  const profile: AccountProfile = { displayName: 'Mây Google', cohort: '', className: '', appearance: DEFAULT_APPEARANCE };

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('cvp-guest-profile', storedGuest);
    window.history.replaceState(null, '', '/');
    vi.stubGlobal('scrollTo', vi.fn());
  });

  function mockAccount(initialId: string | null, initialProfile: AccountProfile | null, safetyAvailable = false) {
    let id = initialId;
    let saved = initialProfile;
    let sessionStatus = 200;
    const fetchMock = vi.fn(async (path: string, request?: RequestInit) => {
      if (path === '/api/safety/features') return Response.json({ available: safetyAvailable });
      if (path === HEALTH_PATH) return Response.json({ status: 'ok' });
      if (path === AUTH_CONFIG_PATH) return Response.json({
        googleOAuthEnabled: true, googleClientId: null, devGmailLoginEnabled: false,
        messengerAdminUrl: null, messengerConfigured: false,
      });
      if (path === AUTH_SESSION_PATH) return Response.json({
        user: null, account: id ? { id, membership: 'unverified', ageEligibility: 'unknown' } : undefined,
      }, { status: sessionStatus });
      if (path === AUTH_LOGOUT_PATH) {
        id = null;
        return new Response(null, { status: 204 });
      }
      if (path === ACCOUNT_PROFILE_IMPORT_PATH || path === ACCOUNT_PROFILE_PATH) {
        if (!id) return Response.json({}, { status: 401 });
        if (new Headers(request?.headers).get(ACCOUNT_CONTEXT_HEADER) !== id) return Response.json({}, { status: 409 });
        if (typeof request?.body === 'string') {
          const payload: unknown = JSON.parse(request.body);
          const candidate = path === ACCOUNT_PROFILE_IMPORT_PATH && payload && typeof payload === 'object' && 'profile' in payload
            ? payload.profile : payload;
          if (!isAccountProfile(candidate)) return Response.json({}, { status: 400 });
          saved = candidate;
        }
        return Response.json({ profile: saved });
      }
      return Response.json({}, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    return {
      fetchMock,
      switchAccount(nextId: string) { id = nextId; saved = null; },
      invalidate(status: number) { sessionStatus = status; },
    };
  }

  async function clickButton(label: string) {
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.trim() === label);
    if (!button) throw new Error(`Missing button: ${label}`);
    await act(async () => button.click());
  }

  it('mở Google OAuth bằng điều hướng cùng nguồn và không hiện luồng Gmail mẫu', async () => {
    mockAccount(null, null);
    await render();
    const signIn = container.querySelector(`a[href="${AUTH_GOOGLE_PATH}"]`);
    expect(signIn?.textContent).toContain('Đăng nhập bằng Google');
    expect(container.textContent).toContain('Chế độ Khách');
    expect(container.textContent).not.toContain('Đăng nhập bằng Gmail');
    expect(container.querySelector('input[type="email"]')).toBeNull();
  });

  it('không tự mở phiên khách khi tài khoản đang chơi cùng bị mất phiên đăng nhập', async () => {
    const { invalidate } = mockAccount(firstId, profile, true);
    game.mount.mockClear();
    game.mount.mockImplementation((_container, callbacks: { onReady: () => void }) => {
      callbacks.onReady();
      return { destroy: game.destroy, setInput: game.setInput, setActive: game.setActive };
    });
    window.history.replaceState(null, '', '/?auth=success');
    await render();
    await clickButton('Vào khuôn viên →');
    await clickButton('Chơi cùng (thử nghiệm)');
    expect(game.mount).toHaveBeenLastCalledWith(expect.any(HTMLElement),
      expect.objectContaining({ multiplayer: true, multiplayerAccountId: firstId }));

    invalidate(401);
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'cvp-account-change' })));
    expect(game.mount).toHaveBeenLastCalledWith(expect.any(HTMLElement),
      expect.objectContaining({ multiplayer: true, multiplayerAccountId: firstId }));
  });

  it('đọc phiên máy chủ, tách xác minh và không lưu hồ sơ vào máy khi đăng xuất', async () => {
    const { fetchMock } = mockAccount(firstId, profile);
    window.history.replaceState(null, '', '/?auth=success');
    await render();
    expect(location.search).toBe('');
    expect(container.textContent).toContain('Mây Google');
    expect(container.textContent).toContain('Tư cách thành viên CVP: Chưa xác minh');
    expect(container.textContent).toContain('Điều kiện độ tuổi: Chưa xác minh');
    expect(container.textContent).not.toContain('Khách Mây');
    expect(container.textContent).not.toContain('Chuyên Tin');
    await clickButton('Đăng xuất');
    expect(fetchMock).toHaveBeenCalledWith(AUTH_LOGOUT_PATH, expect.objectContaining({ method: 'POST' }));
    expect(container.textContent).not.toContain('Mây Google');
    expect(container.textContent).toContain('Khách Mây');
    expect(localStorage.getItem('cvp-guest-profile')).toBe(storedGuest);
  });

  it.each(['phiên hết hạn', 'phản hồi không hợp lệ'])('rời hồ sơ cũ khi %s', async reason => {
    const { invalidate, switchAccount } = mockAccount(firstId, profile);
    await render();
    expect(container.textContent).toContain('Mây Google');
    if (reason === 'phiên hết hạn') {
      invalidate(401);
      await act(async () => window.dispatchEvent(new Event('focus')));
    } else {
      switchAccount('malformed-account-id');
      await act(async () => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    }
    expect(container.textContent).not.toContain('Mây Google');
    expect(container.textContent).toContain('Chế độ Khách');
    expect(container.querySelector(`a[href="${AUTH_GOOGLE_PATH}"]`)).not.toBeNull();
  });

  it('yêu cầu đồng ý riêng cho mỗi tài khoản và không gửi vai trò khách', async () => {
    const { fetchMock, switchAccount } = mockAccount(firstId, null);
    await render();
    await clickButton('Hồ sơ');
    const consent = () => container.querySelector<HTMLInputElement>('[aria-labelledby="import-profile-title"] input');
    const copy = () => container.querySelector<HTMLButtonElement>('[aria-labelledby="import-profile-title"] button');
    expect(copy()?.disabled).toBe(true);
    expect(fetchMock.mock.calls.some(([path]) => path === ACCOUNT_PROFILE_IMPORT_PATH)).toBe(false);
    await act(async () => consent()?.click());
    expect(copy()?.disabled).toBe(false);
    switchAccount(secondId);
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'cvp-account-change' })));
    expect(consent()?.checked).toBe(false);
    expect(copy()?.disabled).toBe(true);
    await act(async () => consent()?.click());
    await act(async () => copy()?.click());
    const request = fetchMock.mock.calls.find(([path]) => path === ACCOUNT_PROFILE_IMPORT_PATH)?.[1];
    const { displayName, cohort, className, appearance } = guestProfile;
    expect(request?.method).toBe('POST');
    expect(new Headers(request?.headers).get(ACCOUNT_CONTEXT_HEADER)).toBe(secondId);
    expect(request?.body).toBe(JSON.stringify({ consent: true, profile: { displayName, cohort, className, appearance } }));
    expect(copy()).toBeNull();
    expect(container.querySelector('.profile-meta h2')?.textContent).toBe(displayName);
    expect(localStorage.getItem('cvp-guest-profile')).toBe(storedGuest);
  });

  it('tạo hồ sơ riêng không dùng biệt danh email và không ghi đè thông tin khách', async () => {
    const { fetchMock } = mockAccount(firstId, null);
    await render();
    await clickButton('Hồ sơ');
    await clickButton('Tạo hồ sơ mới');
    const name = container.querySelector<HTMLInputElement>('#account-name');
    if (!name) throw new Error('Missing account alias');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    async function enterAlias(value: string) {
      await act(async () => {
        setter?.call(name, value);
        name?.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    expect(name.value).toBe('');
    await enterAlias('may@example.test');
    expect(container.querySelector<HTMLButtonElement>('[role="dialog"] button[type="submit"]')?.disabled).toBe(true);
    await enterAlias('Mây Mới');
    await clickButton('Lưu hồ sơ');
    expect(fetchMock).toHaveBeenCalledWith(ACCOUNT_PROFILE_PATH, expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ displayName: 'Mây Mới', cohort: '', className: '', appearance: DEFAULT_APPEARANCE }),
    }));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('.profile-meta h2')?.textContent).toBe('Mây Mới');
    expect(localStorage.getItem('cvp-guest-profile')).toBe(storedGuest);
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render() {
  await act(async () => { root.render(<App />); });
}

describe('trạng thái khởi động', () => {
  it.each([
    ['https://example.org/appeals', true],
    ['https://user:secret@example.org/appeals', false],
    ['javascript:alert(1)', false],
  ])('chỉ hiển thị liên hệ đã cấu hình bằng URL HTTPS hợp lệ: %s', async (privacyHelpUrl, displayed) => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => path === '/api/safety/features'
      ? Response.json({ available: false, privacyHelpUrl })
      : Response.json({ status: 'ok' })));
    await render();
    const link = [...container.querySelectorAll('a')].find(item => item.textContent === 'Liên hệ về dữ liệu và khiếu nại');
    expect(link?.href).toBe(displayed ? privacyHelpUrl : undefined);
  });

  it('thông báo giao diện sẵn sàng và máy chủ đã kết nối', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'ok' }) });
    vi.stubGlobal('fetch', fetchMock);
    await render();
    expect(container.textContent).toContain('Giao diện đã sẵn sàng');
    expect(container.textContent).toContain('Máy chủ đã kết nối');
    expect(fetchMock).toHaveBeenCalledWith(HEALTH_PATH, expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it.each([
    ['lỗi HTTP', () => Promise.resolve({ ok: false })],
    ['lỗi mạng', () => Promise.reject(new Error('offline'))],
  ])('hiển thị mất kết nối khi gặp %s', async (_label, fetchResult) => {
    vi.stubGlobal('fetch', vi.fn(fetchResult));
    await render();
    expect(container.textContent).toContain('Chưa kết nối được máy chủ');
  });

  it.each([
    ['sai cấu trúc', async () => ({ status: 'unknown' })],
    ['JSON không hợp lệ', async () => { throw new SyntaxError(); }],
  ])('báo dữ liệu không hợp lệ khi %s', async (_label, json) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json }));
    await render();
    expect(container.textContent).toContain('dữ liệu không hợp lệ');
  });

  it('thông báo đang kiểm tra trong khi chờ phản hồi', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    await render();
    expect(container.querySelector('[role="status"]')?.textContent).toContain('Đang kiểm tra');
  });
});

describe('giao diện khách', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: 'ok' }) }));
    vi.stubGlobal('scrollTo', vi.fn());
    game.mount.mockReset();
    game.destroy.mockClear();
    game.setInput.mockClear();
    game.setActive.mockClear();
    game.mount.mockImplementation((_container, callbacks: { onReady: () => void }) => {
      callbacks.onReady();
      return { destroy: game.destroy, setInput: game.setInput, setActive: game.setActive };
    });
  });

  it('hiển thị logo CVPverse và chỉ mở Chế độ Khách khi chưa có cấu hình tài khoản', async () => {
    await render();
    expect(container.querySelector('[aria-label="Biểu trưng cộng đồng CVPverse"]')).not.toBeNull();
    expect(container.querySelector('.landing-sheet h1')?.textContent).toContain('Chào mừng về nhà, CVP!');
    expect(container.textContent).not.toContain('Đăng nhập bằng Gmail');
    expect(container.textContent).toContain('Vào nhanh bằng Chế độ Khách');
    expect(container.textContent).toContain('dự án độc lập do cộng đồng thực hiện');
  });

  it('chuyển đổi hiệu ứng Giáng sinh và Năm mới trên trang chủ và lưu vào thiết bị', async () => {
    await render();
    const landing = () => container.querySelector<HTMLElement>('.landing-simple');
    expect(landing()?.dataset.season).toBe('default');
    expect(container.querySelectorAll('.landing-fx-particle')).toHaveLength(10);
    expect(container.querySelector('.landing-firework')).toBeNull();

    const christmasBtn = Array.from(container.querySelectorAll('button')).find(btn => btn.textContent?.includes('Giáng sinh'));
    expect(christmasBtn).toBeDefined();
    await act(async () => christmasBtn?.click());
    expect(landing()?.dataset.season).toBe('christmas');
    expect(landing()?.querySelector('[data-season-decor="christmas"]')).not.toBeNull();
    expect(container.querySelector('.landing-fx-layer')).not.toBeNull();
    expect(localStorage.getItem('cvp-season-theme')).toBe('christmas');

    const newYearBtn = Array.from(container.querySelectorAll('button')).find(btn => btn.textContent?.includes('Năm mới'));
    expect(newYearBtn).toBeDefined();
    await act(async () => newYearBtn?.click());
    expect(landing()?.dataset.season).toBe('new-year');
    expect(landing()?.querySelector('[data-season-decor="new-year"]')).not.toBeNull();
    expect(container.querySelector('.landing-firework')).not.toBeNull();
    expect(localStorage.getItem('cvp-season-theme')).toBe('new-year');
    const defaultButton = landing()?.querySelector<HTMLButtonElement>('button');
    await act(async () => defaultButton?.click());
    expect(defaultButton?.getAttribute('aria-pressed')).toBe('true');
    expect(landing()?.dataset.season).toBe('default');
    expect(landing()?.querySelector('[data-season-decor]')).toBeNull();
    expect(container.querySelector('.landing-firework')).toBeNull();
  });

  it('mở hộp thoại, nhập tên và vào giao diện khám phá', async () => {
    await render();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    await act(async () => button?.click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    const input = container.querySelector<HTMLInputElement>('#guest-name');
    expect(document.activeElement).toBe(input);
    if (!input) throw new Error('Missing guest input');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => { setter?.call(input, 'Mây'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.textContent).toContain('Khách: Mây');
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.textContent).toContain('CVP mô phỏng');
    expect(container.querySelector('[aria-label="Khu vực trò chơi thử nghiệm"]')).not.toBeNull();
    expect(game.mount).toHaveBeenCalledOnce();
    expect(game.mount).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ mapId: 'campus-cvp', playerAppearance: DEFAULT_APPEARANCE }));
    expect(container.querySelector('audio')).toBeNull();
    const home = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Về trang chủ'));
    await act(async () => home?.click());
    expect(game.destroy).toHaveBeenCalledOnce();
  });

  it('lưu nhạc nền và chỉ phát khi đang chơi, kể cả khi lần phát đầu bị chặn', async () => {
    localStorage.setItem('cvp-guest-profile', JSON.stringify({
      version: 1,
      profile: { displayName: 'Mây', cohort: '', className: '', role: 'student', appearance: DEFAULT_APPEARANCE },
    }));
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play')
      .mockResolvedValue(undefined)
      .mockRejectedValueOnce(new DOMException('Autoplay blocked', 'NotAllowedError'));
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    await render();
    async function clickButton(label: string) {
      const button = Array.from(container.querySelectorAll('button'))
        .find(item => item.textContent?.trim() === label || item.getAttribute('aria-label') === label);
      if (!button) throw new Error(`Missing button: ${label}`);
      await act(async () => button.click());
    }
    async function toggleMusic() {
      const toggle = container.querySelector<HTMLInputElement>('input[aria-label="Nhạc nền"]');
      if (!toggle) throw new Error('Missing music setting');
      await act(async () => toggle.click());
    }

    await clickButton('Cài đặt');
    await toggleMusic();
    expect(localStorage.getItem('cvp-sound')).toBe('true');
    expect(play).not.toHaveBeenCalled();
    await clickButton('Khám phá');
    expect(container.querySelector('audio')?.loop).toBe(true);
    expect(play).toHaveBeenCalledOnce();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(play).toHaveBeenCalledTimes(2);
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pause).toHaveBeenCalledOnce();
    hidden.mockReturnValue(false);
    await clickButton('Cài đặt');
    await toggleMusic();
    expect(localStorage.getItem('cvp-sound')).toBe('false');
    expect(container.querySelector('audio')).toBeNull();
    await toggleMusic();
    expect(container.querySelector('audio')).not.toBeNull();
    const beforeExit = pause.mock.calls.length;
    await clickButton('Về trang chủ');
    expect(pause).toHaveBeenCalledTimes(beforeExit + 1);
    expect(container.querySelector('audio')).toBeNull();
  });

  it('cho phép chọn niên khóa, lớp chuyên và ngoại hình chibi rồi truyền vào bản đồ CVP', async () => {
    await render();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    await act(async () => button?.click());
    const nameInput = container.querySelector<HTMLInputElement>('#guest-name');
    const cohortSelect = container.querySelector<HTMLSelectElement>('#guest-cohort');
    const classSelect = container.querySelector<HTMLSelectElement>('#guest-class');
    if (!nameInput || !cohortSelect || !classSelect) throw new Error('Missing setup controls');
    const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    const selectSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    const hairStyle = container.querySelector<HTMLSelectElement>('#avatar-hairStyle');
    const hairBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Tóc nâu hạt dẻ"]');
    await act(async () => {
      inputSetter?.call(nameInput, 'An');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      selectSetter?.call(cohortSelect, 'K28');
      cohortSelect.dispatchEvent(new Event('change', { bubbles: true }));
      selectSetter?.call(classSelect, 'Chuyên Tin');
      classSelect.dispatchEvent(new Event('change', { bubbles: true }));
      selectSetter?.call(hairStyle, 'long');
      hairStyle?.dispatchEvent(new Event('change', { bubbles: true }));
      hairBtn?.click();
    });
    const card = container.querySelector('.setup-id-card');
    expect(card?.textContent).not.toContain('Chuyên Tin');
    const consent = container.querySelector<HTMLInputElement>('.setup-card-consent input');
    expect(consent?.checked).toBe(false);
    await act(async () => consent?.click());
    expect(card?.textContent).toContain('K28 · Chuyên Tin');
    await act(async () => consent?.click());
    expect(card?.textContent).not.toContain('Chuyên Tin');
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.textContent).toContain('Khách: An');
    expect(container.textContent).toContain('K28 · Tin');
    expect(game.mount).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        mapId: 'campus-cvp',
        guestName: 'An',
        playerAppearance: expect.objectContaining({
          hairStyle: 'long',
          hairColor: '#6e442c',
        }),
      }),
    );
  });

  it('tạm dừng điều khiển khi mở hướng dẫn và trả tiêu điểm khi đóng', async () => {
    await render();
    const start = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    await act(async () => start?.click());
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    const help = Array.from(container.querySelectorAll('button')).find(item => item.textContent === 'Hướng dẫn');
    help?.focus();
    await act(async () => help?.click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('Cùng dạo bước');
    expect(game.setActive).toHaveBeenLastCalledWith(false);
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(game.setActive).toHaveBeenLastCalledWith(true);
    expect(document.activeElement).toBe(help);
  });

  it('giải thích khi trình duyệt không hỗ trợ toàn màn hình', async () => {
    await render();
    const start = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    await act(async () => start?.click());
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent === 'Toàn màn hình');
    await act(async () => button?.click());
    expect(container.textContent).toContain('Trình duyệt không hỗ trợ toàn màn hình');
  });

  it('hiển thị lỗi khởi tạo và cho phép thử lại', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    game.mount.mockImplementationOnce(() => { throw new Error('Không thể khởi tạo'); });
    await render();
    const start = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    await act(async () => start?.click());
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Không thể tải bản đồ');
    const retry = Array.from(container.querySelectorAll('button')).find(item => item.textContent === 'Thử lại');
    await act(async () => retry?.click());
    expect(game.mount).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    log.mockRestore();
  });

  it('thông báo lỗi tải bản đồ bất đồng bộ và hủy phiên cũ khi thử lại', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail: ((error: Error) => void) | undefined;
    game.mount.mockImplementationOnce((_container, callbacks: { onError: (error: Error) => void }) => {
      fail = callbacks.onError;
      return { destroy: game.destroy, setInput: game.setInput, setActive: game.setActive };
    });
    await render();
    const start = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    await act(async () => start?.click());
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.querySelector('.game-overlay[role="status"]')?.textContent).toContain('Đang tải bản đồ');
    const error = new Error('Missing tileset: demo.png');
    await act(async () => fail?.(error));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Không thể tải bản đồ');
    expect(container.querySelector('[role="alert"]')?.textContent).not.toContain(error.message);
    expect(log).toHaveBeenCalledWith('Không thể khởi tạo bản đồ:', error);
    expect(container.querySelector('.joystick')).toBeNull();
    const retry = Array.from(container.querySelectorAll('button')).find(item => item.textContent === 'Thử lại');
    await act(async () => retry?.click());
    expect(game.destroy).toHaveBeenCalledOnce();
    expect(game.mount).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector('.joystick')).not.toBeNull();
    log.mockRestore();
  });

  it('truyền lựa chọn giảm chuyển động của khách vào trò chơi', async () => {
    localStorage.setItem('cvp-reduced-motion', 'true');
    await render();
    const start = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    await act(async () => start?.click());
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(game.mount).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({ reducedMotion: true }));
  });

  it('áp dụng thay đổi giảm chuyển động của hệ thống khi đang chơi', async () => {
    let listener: (() => void) | undefined;
    const query = { matches: false, addEventListener: vi.fn((_type: string, callback: () => void) => { listener = callback; }), removeEventListener: vi.fn() };
    vi.stubGlobal('matchMedia', vi.fn(() => query));
    await render();
    const start = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    await act(async () => start?.click());
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(game.mount).toHaveBeenLastCalledWith(expect.any(HTMLElement), expect.objectContaining({ reducedMotion: false }));
    query.matches = true;
    await act(async () => listener?.());
    expect(game.destroy).toHaveBeenCalledOnce();
    expect(game.mount).toHaveBeenLastCalledWith(expect.any(HTMLElement), expect.objectContaining({ reducedMotion: true }));
  });

  it('đóng hộp thoại bằng Escape và trả lại tiêu điểm', async () => {
    await render();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Vào nhanh bằng Chế độ Khách'));
    button?.focus();
    await act(async () => button?.click());
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('lưu tùy chọn giảm chuyển động trên thiết bị', async () => {
    await render();
    const button = Array.from(container.querySelectorAll('button')).find(item => item.textContent === 'Cài đặt');
    await act(async () => button?.click());
    const switches = container.querySelectorAll<HTMLInputElement>('[role="switch"]');
    await act(async () => switches[1]?.click());
    expect(localStorage.getItem('cvp-reduced-motion')).toBe('true');
    expect(container.querySelector('.reduce-motion')).not.toBeNull();
  });

  it('cho phép đăng nhập bằng Gmail, gửi yêu cầu xác thực Messenger và không hiển thị email công khai', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url === HEALTH_PATH) return { ok: true, json: async () => ({ status: 'ok' }) };
      if (url === '/api/auth/config') {
        return {
          ok: true,
          json: async () => ({
            googleClientId: null,
            devGmailLoginEnabled: true,
            messengerAdminUrl: 'https://m.me/cvpverse',
            messengerConfigured: true,
          }),
        };
      }
      if (url === '/api/auth/session') return { ok: true, json: async () => ({ user: null }) };
      if (url === '/api/auth/gmail') {
        return {
          ok: true,
          json: async () => ({
            user: {
              id: 'usr_1',
              displayName: 'Minh Anh',
              authMode: 'gmail',
              verificationStatus: 'unverified',
              verificationCode: 'CVP-9K2M4P',
              classCohort: 'K33 · Toán',
            },
          }),
        };
      }
      if (url === '/api/verification/request') {
        return {
          ok: true,
          json: async () => ({
            user: {
              id: 'usr_1',
              displayName: 'Minh Anh',
              authMode: 'gmail',
              verificationStatus: 'pending',
              verificationCode: 'CVP-9K2M4P',
              classCohort: 'K33 · Toán',
              messengerHandle: 'fb.com/minhanh.cvp',
            },
            request: {
              id: 'ver_1',
              userId: 'usr_1',
              displayName: 'Minh Anh',
              verificationCode: 'CVP-9K2M4P',
              messengerHandle: 'fb.com/minhanh.cvp',
              status: 'pending',
              createdAt: '2026-12-04T02:00:00.000Z',
            },
          }),
        };
      }
      return { ok: false, json: async () => ({ error: 'Not found' }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    await render();
    const gmailBtn = Array.from(container.querySelectorAll('button')).find(item => item.textContent?.includes('Đăng nhập bằng Gmail'));
    await act(async () => gmailBtn?.click());

    const emailInput = container.querySelector<HTMLInputElement>('#gmail-email');
    const nameInput = container.querySelector<HTMLInputElement>('#gmail-name');
    const cohortSelect = container.querySelector<HTMLSelectElement>('#gmail-cohort');
    const classSelect = container.querySelector<HTMLSelectElement>('#gmail-class');
    if (!emailInput || !nameInput || !cohortSelect || !classSelect) throw new Error('Missing Gmail inputs');

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    const selectSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
    await act(async () => {
      setter?.call(emailInput, 'minhanh.cvp@gmail.com');
      emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      setter?.call(nameInput, 'Minh Anh');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
      selectSetter?.call(cohortSelect, 'K28');
      cohortSelect.dispatchEvent(new Event('change', { bubbles: true }));
      selectSetter?.call(classSelect, 'Chuyên Toán');
      classSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

    expect(container.textContent).toContain('Minh Anh');
    expect(container.textContent).toContain('CVP-9K2M4P');
    expect(container.textContent).not.toContain('minhanh.cvp@gmail.com');

    const messengerInput = container.querySelector<HTMLInputElement>('#verify-messenger');
    if (!messengerInput) throw new Error('Missing Messenger input');
    await act(async () => {
      setter?.call(messengerInput, 'fb.com/minhanh.cvp');
      messengerInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => container.querySelector('.verify-form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(container.textContent).toContain('Đang chờ admin duyệt');
  });
});
