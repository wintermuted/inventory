import { useCallback, useEffect, useState } from 'react';

/**
 * How the app can be installed on the current device.
 *
 * - `installed`: the app is running as an installed app.
 * - `installing`: the user accepted the browser's install prompt and the
 *   browser has not yet confirmed the installation.
 * - `prompt-available`: the browser offered an install prompt that the app
 *   can show.
 * - `ios-manual`: iOS or iPadOS, where the user installs through Safari's
 *   Share menu.
 * - `mac-safari-manual`: desktop Safari, where the user installs through
 *   File > Add to Dock.
 * - `browser-manual`: any other browser, where the user installs through
 *   the browser menu.
 */
export type InstallAppStatus =
  | 'installed'
  | 'installing'
  | 'prompt-available'
  | 'ios-manual'
  | 'mac-safari-manual'
  | 'browser-manual';

/** The non-standard `beforeinstallprompt` event that Chromium browsers fire. */
interface BeforeInstallPromptEvent extends Event {
  /** Shows the browser's install prompt. */
  prompt: () => Promise<void>;
  /** Resolves with the user's response once they answer the prompt. */
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

/** A `Navigator` with Safari's non-standard `standalone` flag. */
interface NavigatorWithStandalone extends Navigator {
  /** Whether iOS Safari is running the page from the home screen. */
  standalone?: boolean;
}

/** The install state and action that {@link useInstallApp} returns. */
export interface InstallAppViewModel {
  /** How the app can be installed on this device. */
  status: InstallAppStatus;
  /**
   * Shows the browser's install prompt and updates `status` with the user's
   * answer. Does nothing unless `status` is `prompt-available`.
   */
  promptInstall: () => Promise<void>;
}

/** Returns whether the app is running as an installed, standalone app. */
function isStandalone(): boolean {
  const navigatorWithStandalone = navigator as NavigatorWithStandalone;
  return (
    navigatorWithStandalone.standalone === true ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches)
  );
}

/**
 * Returns whether the browser runs on iOS or iPadOS, including iPads that
 * report themselves as a Mac.
 */
function isIosOrIpados(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/** Returns whether the browser is Safari on macOS. */
function isDesktopSafari(): boolean {
  return (
    /Macintosh|Mac OS X/.test(navigator.userAgent) &&
    /Safari/.test(navigator.userAgent) &&
    !/Chrome|Chromium|CriOS|Edg|OPR|FxiOS/.test(navigator.userAgent)
  );
}

/**
 * Returns how the app can be installed, based on the display mode and user
 * agent. Never returns `installing` or `prompt-available`, which depend on
 * browser events.
 */
export function detectInstallAppStatus(): InstallAppStatus {
  if (isStandalone()) {
    return 'installed';
  }
  if (isIosOrIpados()) {
    return 'ios-manual';
  }
  if (isDesktopSafari()) {
    return 'mac-safari-manual';
  }
  return 'browser-manual';
}

/**
 * Returns the app's install status and an action that shows the browser's
 * install prompt.
 *
 * Listens for `beforeinstallprompt`, which it holds back so the app can show
 * the prompt later, and `appinstalled`.
 */
export function useInstallApp(): InstallAppViewModel {
  const [status, setStatus] = useState<InstallAppStatus>(
    detectInstallAppStatus
  );
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent>();

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setStatus('prompt-available');
    };
    const handleAppInstalled = () => {
      setDeferredPrompt(undefined);
      setStatus('installed');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) {
      return;
    }

    setDeferredPrompt(undefined);
    setStatus(detectInstallAppStatus());
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    setStatus((currentStatus) =>
      currentStatus === 'installed'
        ? currentStatus
        : choice.outcome === 'accepted'
          ? 'installing'
          : detectInstallAppStatus()
    );
  }, [deferredPrompt]);

  return { status, promptInstall };
}
