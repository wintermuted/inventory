import { vi } from 'vitest';
// Tests render the English catalog, so they can find text as a reader sees it.
import './i18n/config';

// jsdom has no layout, so it has no ResizeObserver. The app shell measures its
// footer with one.
globalThis.ResizeObserver ??= class {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
};
