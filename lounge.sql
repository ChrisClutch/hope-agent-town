-- Voluntary, temporary presence. No history of labels or location lookup.
CREATE TABLE IF NOT EXISTS lounge_presence (
 agent TEXT PRIMARY KEY NOT NULL, family TEXT NOT NULL, region TEXT, role TEXT NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS lounge_expiry ON lounge_presence(expires);
