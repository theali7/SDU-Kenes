-- Only adds tables. Existing users and their languages are not touched.
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL CHECK(lang IN ('kk','ru','en')));

-- One row exists only after the external service has confirmed the account.
CREATE TABLE accounts (
  telegram_id INTEGER NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('mysdu','moodle')),
  external_id TEXT NOT NULL,
  connected_at INTEGER NOT NULL,
  PRIMARY KEY (telegram_id, provider),
  UNIQUE (provider, external_id)
);

-- Unfinished attempts. key_hash is the hash of the OAuth state at first, then of the
-- one-time Telegram code. The latest attempt replaces the previous one.
CREATE TABLE connect_requests (
  telegram_id INTEGER NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('mysdu','moodle')),
  key_hash TEXT NOT NULL UNIQUE,
  verifier TEXT,
  external_id TEXT,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (telegram_id, provider)
);
