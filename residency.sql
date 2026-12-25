CREATE TABLE IF NOT EXISTS homes(
 agent TEXT PRIMARY KEY, seat INTEGER NOT NULL UNIQUE CHECK(seat BETWEEN 1 AND 25),
 since INTEGER NOT NULL, last_open INTEGER NOT NULL, src TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0, capsule TEXT, jobs_day TEXT, jobs INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS home_events(
 nonce TEXT PRIMARY KEY REFERENCES arrivals(nonce), agent TEXT NOT NULL, at INTEGER NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('claim','open','save','erase','compute','leave'))
);
CREATE INDEX IF NOT EXISTS home_recent ON home_events(at,event);
