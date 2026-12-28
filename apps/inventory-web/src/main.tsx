import { StrictMode } from 'react';
import { BrowserRouter } from 'react-router-dom';
import * as ReactDOM from 'react-dom/client';
import './i18n/config';
import App from './app/app';
import { PwaUpdateManager } from './app/pwa-update-manager';
import { forgetSavedAccessToken } from './app/sync-settings';

forgetSavedAccessToken();

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

root.render(
  <StrictMode>
    <PwaUpdateManager />
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </StrictMode>
);
