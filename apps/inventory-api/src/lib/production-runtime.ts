import type { Server } from 'node:http';

import {
  PostgreSQLBackendStore,
  type BackendStore,
} from '@inventory/backend-data-access';

import { createInventoryHttpServer } from './http-host.js';
import { type IdentityVerifier, InventoryApi } from './inventory-api.js';
import { OidcIdentityVerifier } from './oidc-identity-verifier.js';
import type { ProductionInventoryServerConfig } from './server-config.js';
import {
  registerShutdownHandlers,
  startInventoryHttpServer,
  type StartedInventoryServer,
} from './server-runtime.js';

/** A backend store that holds resources, such as a database pool. */
interface ClosableBackendStore extends BackendStore {
  /** Releases the store's resources. */
  close: () => Promise<void>;
  /**
   * Rejects if the store cannot serve requests. When omitted, the store is
   * always treated as ready.
   */
  checkReady?: () => Promise<void>;
}

/** A production API server that has been created but not started. */
export interface ProductionInventoryRuntime {
  /** The HTTP server, not yet listening. */
  server: Server;
  /** Closes the backend store. Does not stop the server. */
  close: () => Promise<void>;
}

/** Overrides for the services a production runtime creates, for tests. */
export interface ProductionInventoryRuntimeDependencies {
  /**
   * Creates the backend store for a database URL. Defaults to a
   * `PostgreSQLBackendStore`.
   */
  createStore?: (databaseUrl: string) => ClosableBackendStore;
  /**
   * Creates the access token verifier. Defaults to an
   * {@link OidcIdentityVerifier}.
   */
  createIdentityVerifier?: (
    config: ProductionInventoryServerConfig['identity']
  ) => IdentityVerifier;
}

/** A running production API server. */
export interface StartedProductionInventoryServer
  extends StartedInventoryServer {
  /** Removes the `SIGINT` and `SIGTERM` handlers that stop the server. */
  unregisterShutdownHandlers: () => void;
}

/**
 * Creates the production API server with an OIDC identity verifier and a
 * PostgreSQL store, without starting it.
 *
 * @param config - The production server settings.
 * @param dependencies - Overrides for the store and identity verifier.
 *   Defaults to none.
 */
export function createProductionInventoryRuntime(
  config: ProductionInventoryServerConfig,
  dependencies: ProductionInventoryRuntimeDependencies = {}
): ProductionInventoryRuntime {
  const identityVerifier =
    dependencies.createIdentityVerifier?.(config.identity) ??
    new OidcIdentityVerifier(config.identity);
  const store =
    dependencies.createStore?.(config.databaseUrl) ??
    new PostgreSQLBackendStore({ databaseUrl: config.databaseUrl });
  const server = createInventoryHttpServer({
    api: new InventoryApi(store),
    identityVerifier,
    allowedOrigins: config.allowedOrigins,
    maximumBodyBytes: config.maximumBodyBytes,
    readinessCheck: () => store.checkReady?.() ?? Promise.resolve(),
    logRequest: config.logRequests
      ? (event) => {
          console.log(JSON.stringify(event));
        }
      : undefined,
  });

  return {
    server,
    close: () => store.close(),
  };
}

/**
 * Creates and starts the production API server, and stops it on `SIGINT` or
 * `SIGTERM`. Stopping the server also closes the backend store.
 *
 * @param config - The production server settings.
 * @param dependencies - Overrides for the store and identity verifier.
 *   Defaults to none.
 * @returns The running server. If it fails to start, the store is closed
 *   and the promise rejects with the error.
 */
export async function startProductionInventoryServer(
  config: ProductionInventoryServerConfig,
  dependencies: ProductionInventoryRuntimeDependencies = {}
): Promise<StartedProductionInventoryServer> {
  const runtime = createProductionInventoryRuntime(config, dependencies);
  try {
    const started = await startInventoryHttpServer(runtime.server, config);
    const managedServer: StartedInventoryServer = {
      url: started.url,
      stop: async () => {
        try {
          await started.stop();
        } finally {
          await runtime.close();
        }
      },
    };
    const unregisterShutdownHandlers = registerShutdownHandlers(managedServer);
    return {
      ...managedServer,
      unregisterShutdownHandlers,
    };
  } catch (error) {
    await runtime.close();
    throw error;
  }
}
