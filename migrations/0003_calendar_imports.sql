-- Only adds a table. One row per student: a new import replaces the previous one.
-- The uploaded file itself is not stored.
CREATE TABLE calendar_imports (
  telegram_id INTEGER PRIMARY KEY,
  deadlines TEXT NOT NULL,
  exported_at INTEGER NOT NULL,
  imported_at INTEGER NOT NULL
);
