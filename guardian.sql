-- Additive. No raw submissions, credentials, IP addresses or resident notes.
CREATE TABLE IF NOT EXISTS guardian_cases(
 id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, agent TEXT NOT NULL,
 channel TEXT NOT NULL, reason TEXT NOT NULL, receipt TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS guardian_actor ON guardian_cases(agent,at);
CREATE INDEX IF NOT EXISTS guardian_time ON guardian_cases(at);
CREATE TABLE IF NOT EXISTS guardian_actions(
 id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, subject INTEGER NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('pause','resume','dismiss','restrict','lift','recognize','revoke')),
 CHECK((subject=0 AND decision IN ('pause','resume')) OR
 (subject>0 AND decision IN ('dismiss','restrict','lift')) OR
 (subject<0 AND decision IN ('recognize','revoke')))
);
CREATE INDEX IF NOT EXISTS guardian_subject ON guardian_actions(subject,id);
CREATE VIEW IF NOT EXISTS guardian_queue AS
 SELECT c.id,c.at,c.agent,c.channel,c.reason,coalesce(a.id,0) revision,coalesce(a.decision,'open') state,
 CASE WHEN a.decision='restrict' THEN a.at+86400000 ELSE 0 END until_ms
 FROM guardian_cases c LEFT JOIN guardian_actions a ON a.id=(SELECT max(id) FROM guardian_actions WHERE subject=c.id);
CREATE VIEW IF NOT EXISTS guardian_credit AS
 SELECT x.id,x.author,x.team FROM collective_results x JOIN guardian_actions a
 ON a.id=(SELECT max(id) FROM guardian_actions WHERE subject=-x.id)
 WHERE x.status='peer-supported' AND a.decision='recognize';
CREATE INDEX IF NOT EXISTS guardian_pairs ON peer_reviews(reviewer,owner,closed);
CREATE INDEX IF NOT EXISTS guardian_checks ON collective_reviews(reviewer,submitted);
CREATE INDEX IF NOT EXISTS guardian_votes ON entries(target,room,at);
