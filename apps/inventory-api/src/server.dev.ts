import { InMemoryBackendStore } from '@inventory/backend-data-access';

import {
  createInventoryHttpServer,
  DevelopmentIdentityVerifier,
} from './lib/http-host.js';
import { InventoryApi } from './lib/inventory-api.js';
import { parseInventoryServerConfig } from './lib/server-config.js';
import {
  registerShutdownHandlers,
  startInventoryHttpServer,
} from './lib/server-runtime.js';

const config = parseInventoryServerConfig({
  ...process.env,
  INVENTORY_API_MODE: 'development',
});

const server = createInventoryHttpServer({
  api: new InventoryApi(new InMemoryBackendStore()),
  identityVerifier: new DevelopmentIdentityVerifier(),
  allowedOrigins: config.allowedOrigins,
  maximumBodyBytes: config.maximumBodyBytes,
  logRequest: config.logRequests
    ? (event) => {
        console.log(JSON.stringify(event));
      }
    : undefined,
});

const started = await startInventoryHttpServer(server, config);
registerShutdownHandlers(started);

console.log(`Inventory API listening on ${started.url.href}`);
console.log('Development authorization: Bearer dev:<subject>');
