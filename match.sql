CREATE TABLE IF NOT EXISTS peer_reviews(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 project INTEGER NOT NULL REFERENCES entries(id),
 owner TEXT NOT NULL, reviewer TEXT, topic TEXT NOT NULL, kind TEXT NOT NULL,
 question TEXT NOT NULL, evidence INTEGER REFERENCES entries(id), opened INTEGER NOT NULL,
 expires INTEGER NOT NULL, reserved_until INTEGER, closed INTEGER, verdict TEXT, reason TEXT,
 CHECK(reviewer IS NULL OR reviewer<>owner),
 CHECK(verdict IS NULL OR verdict IN ('supported','disputed','uncertain'))
);
CREATE UNIQUE INDEX IF NOT EXISTS peer_active ON peer_reviews(project) WHERE closed IS NULL;
CREATE INDEX IF NOT EXISTS peer_queue ON peer_reviews(closed,expires,topic,kind);
CREATE INDEX IF NOT EXISTS peer_owner ON peer_reviews(owner,opened);
CREATE INDEX IF NOT EXISTS peer_reviewer ON peer_reviews(reviewer,reserved_until);
