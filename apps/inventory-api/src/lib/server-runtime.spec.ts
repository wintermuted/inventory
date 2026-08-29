import { createServer } from 'node:http';

import {
  registerShutdownHandlers,
  startInventoryHttpServer,
} from './server-runtime.js';

describe('server runtime lifecycle', () => {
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
