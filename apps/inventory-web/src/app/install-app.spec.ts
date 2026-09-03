import { act, renderHook } from '@testing-library/react';
import { detectInstallAppStatus, useInstallApp } from './install-app';

function setNavigator(
  values: Partial<
    Navigator & {
      standalone: boolean;
    }
  >
) {
  vi.stubGlobal('navigator', {
    userAgent: 'Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36',
    platform: 'Win32',
    maxTouchPoints: 0,
    ...values,
  });
}

function setStandalone(matches: boolean) {
  const matchMedia = (query: string) =>
    ({
      matches: query === '(display-mode: standalone)' && matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }) as MediaQueryList;

  if (typeof Reflect.get(window, 'matchMedia') === 'function') {
    vi.spyOn(window, 'matchMedia').mockImplementation(matchMedia);
  } else {
    vi.stubGlobal('matchMedia', matchMedia);
  }
}

describe('install app state', () => {
  beforeEach(() => {
    setNavigator({});
    setStandalone(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('detects standalone display mode and iOS standalone mode', () => {
    setStandalone(true);
    expect(detectInstallAppStatus()).toBe('installed');

    vi.restoreAllMocks();
    setStandalone(false);
    setNavigator({ standalone: true });
    expect(detectInstallAppStatus()).toBe('installed');
  });

  it('detects iPhone, iPadOS, and desktop Safari manual installation', () => {
    setNavigator({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
    });
    expect(detectInstallAppStatus()).toBe('ios-manual');

    setNavigator({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
      platform: 'MacIntel',
      maxTouchPoints: 5,
    });
    expect(detectInstallAppStatus()).toBe('ios-manual');

    setNavigator({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
      platform: 'MacIntel',
      maxTouchPoints: 0,
    });
    expect(detectInstallAppStatus()).toBe('mac-safari-manual');
  });

  it('captures, invokes, and consumes the browser install prompt', async () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useInstallApp());
    const event = Object.assign(
      new Event('beforeinstallprompt', { cancelable: true }),
      {
        prompt,
        userChoice: Promise.resolve({
          outcome: 'accepted' as const,
          platform: 'web',
        }),
      }
    );

    act(() => window.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    expect(result.current.status).toBe('prompt-available');

    await act(() => result.current.promptInstall());

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('installing');

    await act(() => result.current.promptInstall());
    expect(prompt).toHaveBeenCalledTimes(1);

    act(() => window.dispatchEvent(new Event('appinstalled')));
    expect(result.current.status).toBe('installed');
  });

  it('returns to manual guidance when the browser prompt is dismissed', async () => {
    const { result } = renderHook(() => useInstallApp());
    const event = Object.assign(new Event('beforeinstallprompt'), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({
        outcome: 'dismissed' as const,
        platform: 'web',
      }),
    });

    act(() => window.dispatchEvent(event));
    await act(() => result.current.promptInstall());

    expect(result.current.status).toBe('browser-manual');
  });

  it('updates when the browser reports that installation completed', () => {
    const { result } = renderHook(() => useInstallApp());

    act(() => window.dispatchEvent(new Event('appinstalled')));

    expect(result.current.status).toBe('installed');
  });
});
