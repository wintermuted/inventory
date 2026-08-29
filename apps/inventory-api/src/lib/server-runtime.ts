import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { InventoryServerConfig } from './server-config.js';

export interface StartedInventoryServer {
  url: URL;
  stop: () => Promise<void>;
}

export function startInventoryHttpServer(
  server: Server,
  config: InventoryServerConfig
): Promise<StartedInventoryServer> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      const address = server.address() as AddressInfo;
      resolve({
        url: new URL(`http://${config.host}:${address.port.toString()}`),
        stop: () =>
          new Promise<void>((stopResolve, stopReject) => {
            server.close((error) => {
              if (error) {
                stopReject(error);
                return;
              }
              stopResolve();
            });
          }),
      });
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(config.port, config.host);
  });
}

export function registerShutdownHandlers(
  server: StartedInventoryServer,
  signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM']
): () => void {
  const handlers = signals.map((signal) => {
    const handler = () => {
      void server.stop().finally(() => {
        process.exit(0);
      });
    };
    process.once(signal, handler);
    return { signal, handler };
  });

  return () => {
    for (const { signal, handler } of handlers) {
      process.off(signal, handler);
    }
  };
}
