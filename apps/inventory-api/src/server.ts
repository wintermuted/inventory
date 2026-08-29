import { parseInventoryServerConfig } from './lib/server-config.js';
import { startProductionInventoryServer } from './lib/production-runtime.js';

const config = parseInventoryServerConfig(process.env);

if (config.mode !== 'production') {
  throw new Error('Use server.dev.ts for the local development API server.');
}

const started = await startProductionInventoryServer(config);

console.log(`Inventory API listening on ${started.url.href}`);
