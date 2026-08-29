import { InMemoryBackendStore } from '@inventory/backend-data-access';

import {
  createInventoryHttpServer,
  DevelopmentIdentityVerifier,
} from './lib/http-host.js';
import { InventoryApi } from './lib/inventory-api.js';

const host = 'localhost';
const port = Number(process.env['INVENTORY_API_PORT'] ?? '3333');

if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
  throw new Error('INVENTORY_API_PORT must be an integer from 1 to 65535.');
}

const server = createInventoryHttpServer({
  api: new InventoryApi(new InMemoryBackendStore()),
  identityVerifier: new DevelopmentIdentityVerifier(),
  allowedOrigins: ['http://localhost:4200'],
});

server.listen(port, host, () => {
  console.log(`Inventory API listening on http://${host}:${port.toString()}`);
  console.log('Development authorization: Bearer dev:<subject>');
});
