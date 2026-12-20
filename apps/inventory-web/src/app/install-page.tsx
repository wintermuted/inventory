import { PageHeader } from '@inventory/ui';
import type { InstallAppViewModel } from './install-app';

/**
 * Shows the install instructions for the current device, with an install
 * button when the browser offers an install prompt.
 */
export function InstallAction({
  installApp,
}: {
  installApp: InstallAppViewModel;
}) {
  switch (installApp.status) {
    case 'installed':
      return <p role="status">Inventory is installed on this device.</p>;
    case 'installing':
      return (
        <p role="status">
          Installation requested. Inventory will confirm when it is installed.
        </p>
      );
    case 'prompt-available':
      return (
        <>
          <p>
            Install Inventory in its own window for quick access from your
            taskbar or Dock.
          </p>
          <button
            className="btn btn-sm btn-primary-neutral"
            type="button"
            onClick={() => void installApp.promptInstall()}
          >
            Install Inventory
          </button>
        </>
      );
    case 'ios-manual':
      return (
        <p>
          In Safari, tap <strong>Share</strong>, then{' '}
          <strong>Add to Home Screen</strong>.
        </p>
      );
    case 'mac-safari-manual':
      return (
        <p>
          In Safari, choose <strong>File</strong>, then{' '}
          <strong>Add to Dock</strong>.
        </p>
      );
    case 'browser-manual':
      return (
        <p>
          Open your browser menu and choose <strong>Install Inventory</strong>{' '}
          or <strong>Add to Home Screen</strong>.
        </p>
      );
  }
}

/**
 * Shows the install page, with the install status for this device and
 * instructions for Windows, macOS, iPhone and iPad.
 */
export function InstallPage({
  installApp,
}: {
  installApp: InstallAppViewModel;
}) {
  return (
    <>
      <PageHeader
        eyebrow="Use it anywhere"
        title="Install Inventory"
        description="Keep using Inventory on the web, or install it for quicker access in its own window."
      />

      <section
        className="wm-card settings-card"
        aria-labelledby="install-status"
      >
        <h2 id="install-status">Install on this device</h2>
        <InstallAction installApp={installApp} />
      </section>

      <div className="install-platform-grid">
        <section className="wm-card">
          <h2>Windows</h2>
          <p>
            Open Inventory in Microsoft Edge or Google Chrome, then use{' '}
            <strong>Install Inventory</strong> on this page or in the browser
            menu. You can pin the installed app to the taskbar.
          </p>
        </section>
        <section className="wm-card">
          <h2>macOS</h2>
          <p>
            In Safari, choose <strong>File &gt; Add to Dock</strong>. In Chrome
            or Edge, choose <strong>Install Inventory</strong> from the browser
            menu.
          </p>
        </section>
        <section className="wm-card">
          <h2>iPhone and iPad</h2>
          <p>
            Open Inventory in Safari, tap <strong>Share</strong>, then tap{' '}
            <strong>Add to Home Screen</strong>. Inventory will launch from its
            own home-screen icon.
          </p>
        </section>
      </div>

      <p className="install-data-note">
        Inventory is local-first. Data saved without account sync belongs to
        this browser or installed app and can be removed by clearing its site
        data.
      </p>
    </>
  );
}
