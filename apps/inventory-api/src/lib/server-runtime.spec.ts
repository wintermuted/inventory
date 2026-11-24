import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  registerShutdownHandlers,
  startInventoryHttpServer,
} from './server-runtime.js';

describe('server runtime lifecycle', () => {
  it('loads the production entry through vite-node before checking its mode', () => {
    const result = spawnSync(
      process.execPath,
      [
        createRequire(import.meta.url).resolve('vite-node/cli'),
        fileURLToPath(new URL('../server.ts', import.meta.url)),
      ],
      {
        cwd: fileURLToPath(new URL('../../../../', import.meta.url)),
        env: { ...process.env, INVENTORY_API_MODE: 'development' },
        encoding: 'utf8',
        timeout: 10_000,
      }
    );

    expect(result.error).toBeUndefined();
    expect(result.status, result.stdout + result.stderr).toBe(1);
    expect(result.stderr).toContain(
      'Use server.dev.ts for the local development API server.'
    );
  }, 15_000);

  it('starts and stops an HTTP server', async () => {
    const server = createServer((_request, response) => {
      response.end('ok');
    });
    const started = await startInventoryHttpServer(server, {
      mode: 'development',
      host: '127.0.0.1',
      port: 0,
      allowedOrigins: [],
      maximumBodyBytes: 100,
      logRequests: false,
    });

    try {
      await expect(fetch(started.url)).resolves.toMatchObject({ status: 200 });
    } finally {
      await started.stop();
    }
  });

  it('registers removable shutdown handlers', async () => {
    const stopped = vi.fn();
    const cleanup = registerShutdownHandlers(
      { url: new URL('http://localhost:1'), stop: async () => stopped() },
      ['SIGUSR2']
    );

    cleanup();
    process.emit('SIGUSR2', 'SIGUSR2');

    expect(stopped).not.toHaveBeenCalled();
  });
});
