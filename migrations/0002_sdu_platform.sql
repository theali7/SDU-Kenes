-- Only adds tables. Existing users, Moodle links and unfinished Moodle attempts are not touched.
-- Every *_enc value is encrypted with SDU_PLATFORM_TOKEN_KEY, which is not stored in D1.
CREATE TABLE sdu_connections (
  telegram_id INTEGER PRIMARY KEY,
  token_enc TEXT NOT NULL,
  scopes TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  connected_at INTEGER NOT NULL
);

-- One unfinished attempt per Telegram user. The browser callback marks it used, then adds
-- the token and a one-time code that the same user must confirm in Telegram.
CREATE TABLE sdu_attempts (
  telegram_id INTEGER PRIMARY KEY,
  state_hash TEXT NOT NULL UNIQUE,
  used INTEGER NOT NULL DEFAULT 0,
  verifier_enc TEXT NOT NULL,
  code_hash TEXT UNIQUE,
  identity_enc TEXT,
  token_enc TEXT,
  scopes TEXT,
  token_expires_at INTEGER,
  expires_at INTEGER NOT NULL
);

-- Tokens that are no longer used here but still have to be revoked at the provider.
CREATE TABLE sdu_revocations (
  id INTEGER PRIMARY KEY,
  telegram_id INTEGER NOT NULL,
  token_enc TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
