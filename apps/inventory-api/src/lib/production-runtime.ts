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

interface ClosableBackendStore extends BackendStore {
  close: () => Promise<void>;
  checkReady?: () => Promise<void>;
}

export interface ProductionInventoryRuntime {
  server: Server;
  close: () => Promise<void>;
}

export interface ProductionInventoryRuntimeDependencies {
  createStore?: (databaseUrl: string) => ClosableBackendStore;
  createIdentityVerifier?: (
    config: ProductionInventoryServerConfig['identity']
  ) => IdentityVerifier;
}

export interface StartedProductionInventoryServer
  extends StartedInventoryServer {
  unregisterShutdownHandlers: () => void;
}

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
