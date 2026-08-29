CREATE TABLE IF NOT EXISTS schema_migrations (
  version text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE accounts (
  account_id uuid PRIMARY KEY,
  next_server_version bigint NOT NULL DEFAULT 1 CHECK (next_server_version >= 1),
  deletion_requested_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE account_identities (
  account_id uuid NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  issuer text NOT NULL,
  subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, issuer, subject),
  CONSTRAINT account_identities_external_identity_unique UNIQUE (issuer, subject)
);

CREATE TABLE devices (
  account_id uuid NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  device_id text NOT NULL,
  display_name text NULL,
  last_accepted_client_sequence bigint NOT NULL DEFAULT 0 CHECK (last_accepted_client_sequence >= 0),
  last_pulled_version bigint NOT NULL DEFAULT 0 CHECK (last_pulled_version >= 0),
  last_seen_at timestamptz NOT NULL,
  retired_at timestamptz NULL,
  PRIMARY KEY (account_id, device_id)
);

CREATE TABLE account_records (
  account_id uuid NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (
    entity_type IN (
      'ingredient',
      'tool',
      'recipe',
      'recipeBook',
      'leftover',
      'location',
      'mealPlanEntry',
      'mealPlanCandidate'
    )
  ),
  entity_id text NOT NULL,
  payload jsonb NULL,
  deleted boolean NOT NULL,
  server_version bigint NOT NULL CHECK (server_version >= 1),
  server_updated_at timestamptz NOT NULL,
  schema_version integer NOT NULL CHECK (schema_version >= 1),
  PRIMARY KEY (account_id, entity_type, entity_id),
  CONSTRAINT account_records_version_unique UNIQUE (account_id, server_version),
  CONSTRAINT account_records_payload_matches_deleted CHECK (
    (deleted = true AND payload IS NULL)
    OR (deleted = false AND payload IS NOT NULL)
  )
);

CREATE INDEX account_records_pull_idx ON account_records (account_id, server_version);

CREATE TABLE mutation_receipts (
  account_id uuid NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  mutation_id text NOT NULL,
  device_id text NOT NULL,
  entity_type text NOT NULL CHECK (
    entity_type IN (
      'ingredient',
      'tool',
      'recipe',
      'recipeBook',
      'leftover',
      'location',
      'mealPlanEntry',
      'mealPlanCandidate'
    )
  ),
  entity_id text NOT NULL,
  client_sequence bigint NOT NULL CHECK (client_sequence >= 1),
  mutation_fingerprint text NOT NULL,
  server_version bigint NOT NULL CHECK (server_version >= 1),
  accepted_at timestamptz NOT NULL,
  PRIMARY KEY (account_id, mutation_id),
  CONSTRAINT mutation_receipts_device_fk FOREIGN KEY (account_id, device_id)
    REFERENCES devices(account_id, device_id) ON DELETE CASCADE
);

CREATE INDEX mutation_receipts_server_version_idx ON mutation_receipts (account_id, server_version);

CREATE TABLE account_imports (
  account_id uuid NOT NULL REFERENCES accounts(account_id) ON DELETE CASCADE,
  import_id text NOT NULL,
  device_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending-confirmation', 'complete', 'cancelled')),
  local_counts jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  confirmed_at timestamptz NULL,
  completed_at timestamptz NULL,
  PRIMARY KEY (account_id, import_id),
  CONSTRAINT account_imports_device_fk FOREIGN KEY (account_id, device_id)
    REFERENCES devices(account_id, device_id) ON DELETE CASCADE
);

CREATE INDEX account_imports_device_idx ON account_imports (account_id, device_id);
