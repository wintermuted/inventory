import { act, render } from '@testing-library/react';
import { PwaUpdateManager } from './pwa-update-manager';

const updateServiceWorker = vi.fn().mockResolvedValue(undefined);
let capturedOptions: {
  onRegisteredSW?: (
    swScriptUrl: string,
    registration: ServiceWorkerRegistration | undefined
  ) => void;
  onNeedRefresh?: () => void;
} = {};

vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options: typeof capturedOptions) => {
    capturedOptions = options;
    return {
      needRefresh: [false, vi.fn()],
      offlineReady: [false, vi.fn()],
      updateServiceWorker,
    };
  },
}));

describe('PwaUpdateManager', () => {
  beforeEach(() => {
    updateServiceWorker.mockClear();
    capturedOptions = {};
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('forces a reload once a new service worker is available', () => {
    render(<PwaUpdateManager />);

    expect(capturedOptions.onNeedRefresh).toBeDefined();
    capturedOptions.onNeedRefresh?.();

    expect(updateServiceWorker).toHaveBeenCalledWith(true);
  });

  it('polls the registration for updates on an interval', () => {
    const registration = {
      update: vi.fn().mockResolvedValue(undefined),
    } as unknown as ServiceWorkerRegistration;

    render(<PwaUpdateManager />);
    capturedOptions.onRegisteredSW?.('/sw.js', registration);

    act(() => {
      vi.advanceTimersByTime(60 * 60 * 1000);
    });

    expect(registration.update).toHaveBeenCalledTimes(1);
  });
});
