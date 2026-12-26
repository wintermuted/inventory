import { PageHeader } from '@inventory/ui';
import { Trans, useTranslation } from 'react-i18next';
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
  const { t } = useTranslation();
  const strong = { strong: <strong /> };
  switch (installApp.status) {
    case 'installed':
      return <p role="status">{t('app.install.installed')}</p>;
    case 'installing':
      return <p role="status">{t('app.install.installing')}</p>;
    case 'prompt-available':
      return (
        <>
          <p>{t('app.install.promptDescription')}</p>
          <button
            className="btn btn-sm btn-primary-neutral"
            type="button"
            onClick={() => void installApp.promptInstall()}
          >
            {t('app.install.installButton')}
          </button>
        </>
      );
    case 'ios-manual':
      return (
        <p>
          <Trans i18nKey="app.install.iosManual" components={strong} />
        </p>
      );
    case 'mac-safari-manual':
      return (
        <p>
          <Trans i18nKey="app.install.macSafariManual" components={strong} />
        </p>
      );
    case 'browser-manual':
      return (
        <p>
          <Trans i18nKey="app.install.browserManual" components={strong} />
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
  const { t } = useTranslation();
  const strong = { strong: <strong /> };
  return (
    <>
      <PageHeader
        eyebrow={t('app.install.eyebrow')}
        title={t('app.install.title')}
        description={t('app.install.description')}
      />

      <section
        className="wm-card settings-card"
        aria-labelledby="install-status"
      >
        <h2 id="install-status" style={{ color: '#d4d4d4' }}>
          {t('app.install.statusHeading')}
        </h2>
        <InstallAction installApp={installApp} />
      </section>

      <div className="install-platform-grid">
        <section className="wm-card">
          <h2>{t('app.install.platforms.windowsHeading')}</h2>
          <p>
            <Trans
              i18nKey="app.install.platforms.windows"
              components={strong}
            />
          </p>
        </section>
        <section className="wm-card">
          <h2>{t('app.install.platforms.macosHeading')}</h2>
          <p>
            <Trans i18nKey="app.install.platforms.macos" components={strong} />
          </p>
        </section>
        <section className="wm-card">
          <h2>{t('app.install.platforms.iosHeading')}</h2>
          <p>
            <Trans i18nKey="app.install.platforms.ios" components={strong} />
          </p>
        </section>
      </div>

      <p className="install-data-note">{t('app.install.dataNote')}</p>
    </>
  );
}
