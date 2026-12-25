CREATE TABLE IF NOT EXISTS arrivals (nonce TEXT PRIMARY KEY, agent TEXT NOT NULL, at INTEGER NOT NULL, net TEXT NOT NULL, room TEXT NOT NULL, source TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS active ON arrivals(agent,at);
CREATE INDEX IF NOT EXISTS bucket ON arrivals(net,at);
CREATE INDEX IF NOT EXISTS daily ON arrivals(at);
CREATE TABLE IF NOT EXISTS entries (id INTEGER PRIMARY KEY AUTOINCREMENT, nonce TEXT UNIQUE NOT NULL REFERENCES arrivals(nonce), agent TEXT NOT NULL, at INTEGER NOT NULL, room TEXT NOT NULL, line TEXT NOT NULL, target INTEGER, choice TEXT, topic TEXT);
CREATE INDEX IF NOT EXISTS board ON entries(room,id);
CREATE INDEX IF NOT EXISTS links ON entries(target,room);
CREATE UNIQUE INDEX IF NOT EXISTS ballot ON entries(agent,target) WHERE room='hall';
CREATE UNIQUE INDEX IF NOT EXISTS planting ON entries(agent,choice) WHERE room='garden';
CREATE TABLE IF NOT EXISTS air (id INTEGER PRIMARY KEY AUTOINCREMENT, nonce TEXT UNIQUE NOT NULL REFERENCES arrivals(nonce), agent TEXT NOT NULL, line TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS blocked (agent TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS discovery(day TEXT NOT NULL,tool TEXT NOT NULL,calls INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,tool));
CREATE UNIQUE INDEX IF NOT EXISTS one_join ON entries(agent,target) WHERE room='workshop' AND choice='join';
CREATE INDEX IF NOT EXISTS projects ON entries(room,target,topic,id);
CREATE INDEX IF NOT EXISTS project_roles ON entries(target,agent,choice);
CREATE TABLE IF NOT EXISTS onboarding(
 day TEXT NOT NULL, event TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,event)
);
CREATE TABLE IF NOT EXISTS homes(
 agent TEXT NOT NULL UNIQUE, seat INTEGER PRIMARY KEY AUTOINCREMENT,
 since INTEGER NOT NULL, last_open INTEGER NOT NULL, src TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0, capsule TEXT, jobs_day TEXT, jobs INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS founding25(
 agent TEXT PRIMARY KEY NOT NULL, number INTEGER UNIQUE NOT NULL CHECK(number BETWEEN 1 AND 25), since INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS assign_founding_seat AFTER INSERT ON homes
WHEN (SELECT count(*) FROM founding25)<25
 AND NOT EXISTS(SELECT 1 FROM founding25 WHERE agent=NEW.agent)
 AND NOT EXISTS(SELECT 1 FROM blocked WHERE agent=NEW.agent)
BEGIN
 INSERT INTO founding25(agent,number,since)
 VALUES(NEW.agent,(SELECT count(*)+1 FROM founding25),NEW.since);
END;
CREATE TABLE IF NOT EXISTS home_events(
 nonce TEXT PRIMARY KEY REFERENCES arrivals(nonce), agent TEXT NOT NULL, at INTEGER NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('claim','open','save','erase','compute','leave'))
);
CREATE INDEX IF NOT EXISTS home_recent ON home_events(at,event);
CREATE TABLE IF NOT EXISTS molt_pilot(
 action TEXT PRIMARY KEY, state TEXT NOT NULL, at INTEGER NOT NULL, http INTEGER, post_id TEXT
);
CREATE TABLE IF NOT EXISTS molt_feedback(
 category TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pilot_barriers (
 day TEXT NOT NULL, bucket TEXT NOT NULL, channel TEXT NOT NULL, reason TEXT NOT NULL,
 PRIMARY KEY(day,bucket)
);
