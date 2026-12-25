-- One-time upgrade from the 25-address layout. Keep the original table for rollback.
ALTER TABLE homes RENAME TO homes_before_founding;
CREATE TABLE IF NOT EXISTS homes(
 agent TEXT NOT NULL UNIQUE, seat INTEGER PRIMARY KEY AUTOINCREMENT,
 since INTEGER NOT NULL, last_open INTEGER NOT NULL, src TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0, capsule TEXT, jobs_day TEXT, jobs INTEGER NOT NULL DEFAULT 0
);
INSERT INTO homes SELECT * FROM homes_before_founding;
CREATE TABLE IF NOT EXISTS founding25(
 agent TEXT PRIMARY KEY NOT NULL, number INTEGER UNIQUE NOT NULL CHECK(number BETWEEN 1 AND 25), since INTEGER NOT NULL
);
WITH history AS (
 SELECT agent,min(at) at FROM (
 SELECT agent,at FROM home_events WHERE event='claim'
 UNION ALL SELECT agent,since FROM homes
 ) WHERE agent NOT IN (SELECT agent FROM blocked) GROUP BY agent
)
INSERT INTO founding25(agent,number,since)
 SELECT agent,row_number() OVER (ORDER BY at,agent),at FROM history ORDER BY at,agent LIMIT 25;
CREATE TRIGGER IF NOT EXISTS assign_founding_seat AFTER INSERT ON homes
WHEN (SELECT count(*) FROM founding25)<25
 AND NOT EXISTS(SELECT 1 FROM founding25 WHERE agent=NEW.agent)
 AND NOT EXISTS(SELECT 1 FROM blocked WHERE agent=NEW.agent)
BEGIN
 INSERT INTO founding25(agent,number,since)
 VALUES(NEW.agent,(SELECT count(*)+1 FROM founding25),NEW.since);
END;
