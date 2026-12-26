CREATE TABLE IF NOT EXISTS molt_thread(
 id TEXT PRIMARY KEY, parent TEXT, own INTEGER NOT NULL, author TEXT, category TEXT,
 first_seen INTEGER NOT NULL,last_seen INTEGER NOT NULL, visible INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS thread_parent ON molt_thread(parent,own);
CREATE TABLE IF NOT EXISTS molt_replies(
 slot INTEGER PRIMARY KEY CHECK(slot BETWEEN 1 AND 12), parent TEXT NOT NULL UNIQUE,
 state TEXT NOT NULL, started INTEGER NOT NULL, updated INTEGER NOT NULL, http INTEGER, published_id TEXT
);
