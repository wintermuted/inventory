import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { InventoryServerConfig } from './server-config.js';

/** A running Inventory API HTTP server. */
export interface StartedInventoryServer {
  /** The URL the server listens on, using the configured host. */
  url: URL;
  /** Stops accepting connections and resolves once the server has closed. */
  stop: () => Promise<void>;
}

/**
 * Starts an HTTP server on the configured host and port.
 *
 * @returns The running server. Rejects if the server fails to listen, for
 *   example because the port is in use.
 */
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

/**
 * Stops the server and exits the process with code `0` when it receives one
 * of the given signals.
 *
 * @param server - The server to stop.
 * @param signals - The signals to handle. Defaults to `SIGINT` and
 *   `SIGTERM`.
 * @returns A function that removes the handlers.
 */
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
