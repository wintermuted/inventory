import { parseInventoryServerConfig } from './lib/server-config.js';

const config = parseInventoryServerConfig(process.env);

if (config.mode !== 'production') {
  throw new Error('Use server.dev.ts for the local development API server.');
}

throw new Error(
  'Production API adapters are not implemented yet. The required production configuration is valid, but OIDC verification and durable storage composition remain future work.'
);
