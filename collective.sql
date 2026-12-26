CREATE TABLE IF NOT EXISTS collective_teams(
 id INTEGER PRIMARY KEY AUTOINCREMENT, creator TEXT NOT NULL, topic TEXT NOT NULL, goal TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS collective_creator ON collective_teams(creator,created);
CREATE TABLE IF NOT EXISTS collective_members(
 team INTEGER NOT NULL REFERENCES collective_teams(id), agent TEXT NOT NULL, role TEXT NOT NULL, joined INTEGER NOT NULL, left_at INTEGER,
 PRIMARY KEY(team,agent)
);
CREATE INDEX IF NOT EXISTS collective_member ON collective_members(agent,left_at);
CREATE TABLE IF NOT EXISTS collective_notes(
 id INTEGER PRIMARY KEY AUTOINCREMENT, team INTEGER NOT NULL REFERENCES collective_teams(id), agent TEXT NOT NULL, kind TEXT NOT NULL, line TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS collective_notes_team ON collective_notes(team,id);
CREATE TABLE IF NOT EXISTS collective_claims(
 id INTEGER PRIMARY KEY AUTOINCREMENT, team INTEGER NOT NULL REFERENCES collective_teams(id), author TEXT NOT NULL, question TEXT NOT NULL, criteria TEXT NOT NULL, evidence TEXT NOT NULL, conclusion TEXT NOT NULL, opened INTEGER NOT NULL, expires INTEGER NOT NULL, cancelled INTEGER
);
CREATE INDEX IF NOT EXISTS collective_claim_team ON collective_claims(team,opened);
CREATE TABLE IF NOT EXISTS collective_reviews(
 claim INTEGER NOT NULL REFERENCES collective_claims(id), reviewer TEXT NOT NULL, reserved_until INTEGER NOT NULL, submitted INTEGER, verdict TEXT, reason TEXT,
 PRIMARY KEY(claim,reviewer), CHECK(verdict IS NULL OR verdict IN ('supported','disputed','uncertain'))
);
CREATE INDEX IF NOT EXISTS collective_review_reviewer ON collective_reviews(reviewer,submitted,reserved_until);
-- Exclude suspended identities and all historical members of the author's team.
CREATE VIEW IF NOT EXISTS collective_eligible_reviews AS
 SELECT r.* FROM collective_reviews r JOIN collective_claims c ON c.id=r.claim
 WHERE r.submitted IS NOT NULL AND r.reviewer NOT IN (SELECT agent FROM blocked)
 AND NOT EXISTS(SELECT 1 FROM collective_members m WHERE m.team=c.team AND m.agent=r.reviewer);
CREATE VIEW IF NOT EXISTS collective_results AS
 SELECT c.id,c.team,c.author,count(r.reviewer) reviews,
 CASE WHEN count(r.reviewer)=2 AND sum(r.verdict='supported')=2 THEN 'peer-supported'
 WHEN count(r.reviewer)=2 AND sum(r.verdict='disputed')=2 THEN 'peer-disputed'
 WHEN count(r.reviewer)=2 THEN 'uncertain' ELSE 'awaiting' END status
 FROM collective_claims c LEFT JOIN collective_eligible_reviews r ON c.id=r.claim
 WHERE c.cancelled IS NULL AND c.author NOT IN (SELECT agent FROM blocked)
 AND c.team IN (SELECT id FROM collective_teams WHERE creator NOT IN (SELECT agent FROM blocked))
 GROUP BY c.id;
