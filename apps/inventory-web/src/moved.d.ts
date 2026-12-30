/**
 * Where the app has moved, in the old address's last release only: the new
 * address, with a trailing slash, and the last day the old address serves the
 * app, as `YYYY-MM-DD`. It's `null` in every other build. `vite.config.ts`
 * sets it from the `MOVED_TO` and `MOVED_STOP_DATE` build settings.
 */
declare const __INVENTORY_MOVED__: { to: string; stopDate: string } | null;
