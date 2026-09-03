import { useCallback, useEffect, useState } from 'react';

export type InstallAppStatus =
  | 'installed'
  | 'installing'
  | 'prompt-available'
  | 'ios-manual'
  | 'mac-safari-manual'
  | 'browser-manual';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

export interface InstallAppViewModel {
  status: InstallAppStatus;
  promptInstall: () => Promise<void>;
}

function isStandalone(): boolean {
  const navigatorWithStandalone = navigator as NavigatorWithStandalone;
  return (
    navigatorWithStandalone.standalone === true ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches)
  );
}

function isIosOrIpados(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isDesktopSafari(): boolean {
  return (
    /Macintosh|Mac OS X/.test(navigator.userAgent) &&
    /Safari/.test(navigator.userAgent) &&
    !/Chrome|Chromium|CriOS|Edg|OPR|FxiOS/.test(navigator.userAgent)
  );
}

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
