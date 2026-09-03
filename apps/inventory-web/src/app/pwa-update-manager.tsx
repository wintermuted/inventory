import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Registers the service worker and keeps an already-open tab in sync with
 * the latest deploy. `vite-plugin-pwa`'s default injected script only
 * registers once and never checks again, so a long-lived tab (or a tab
 * reloaded before the new worker has activated) can be stuck on a stale
 * build indefinitely. This component polls the registration for updates
 * and forces a reload as soon as a new service worker takes control,
 * matching the app's `registerType: 'autoUpdate'` configuration.
 */
export function PwaUpdateManager() {
  const registrationRef = useRef<ServiceWorkerRegistration | undefined>(
    undefined
  );

  const { updateServiceWorker } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_swScriptUrl, registration) {
      registrationRef.current = registration;
    },
    onNeedRefresh() {
      void updateServiceWorker(true);
    },
  });

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      registrationRef.current?.update().catch(() => {
        // Transient failures (e.g. offline) are expected; the next
        // scheduled poll will simply try again.
      });
    }, UPDATE_CHECK_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, []);

  return null;
}
