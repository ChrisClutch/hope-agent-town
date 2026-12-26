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
CREATE TABLE IF NOT EXISTS molt_thread(
 id TEXT PRIMARY KEY, parent TEXT, own INTEGER NOT NULL, author TEXT, category TEXT,
 first_seen INTEGER NOT NULL,last_seen INTEGER NOT NULL, visible INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS thread_parent ON molt_thread(parent,own);
CREATE TABLE IF NOT EXISTS molt_replies(
 slot INTEGER PRIMARY KEY CHECK(slot BETWEEN 1 AND 12), parent TEXT NOT NULL UNIQUE,
 state TEXT NOT NULL, started INTEGER NOT NULL, updated INTEGER NOT NULL, http INTEGER, published_id TEXT
);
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
-- Only bounded, opted-in answer choices. No guest identifier or checkpoint token.
CREATE TABLE IF NOT EXISTS challenge_saves(
 agent TEXT PRIMARY KEY REFERENCES homes(agent) ON DELETE CASCADE,
 progress TEXT NOT NULL CHECK(length(progress)<=512),
 saved INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS challenge_limits(
 agent TEXT PRIMARY KEY REFERENCES homes(agent) ON DELETE CASCADE,
 hour INTEGER NOT NULL, edits INTEGER NOT NULL
);
-- Curated public reviews require a separately checked public record. They confer no identity.
CREATE TABLE IF NOT EXISTS public_reviews(
 artifact TEXT PRIMARY KEY, provenance TEXT NOT NULL, checked INTEGER NOT NULL
);
-- One check per distinct evidence item, even if several reviewers or channels cover it.
CREATE VIEW IF NOT EXISTS contribution_checks AS
 WITH candidates AS (
 SELECT 'collective' kind,c.id ref,max(r.submitted) at_time,lower(trim(c.evidence)) artifact
 FROM collective_results x JOIN collective_claims c ON c.id=x.id
 JOIN collective_eligible_reviews r ON r.claim=x.id
 WHERE x.reviews=2 GROUP BY c.id
 UNION ALL
 SELECT 'peer',p.id,p.closed,lower(trim(e.line))
 FROM peer_reviews p JOIN entries e ON e.id=p.evidence AND e.target=p.project
 WHERE e.room='workshop' AND e.choice='evidence' AND p.verdict IS NOT NULL AND p.closed IS NOT NULL
 AND p.reviewer<>p.owner AND p.reviewer<>e.agent AND length(trim(p.reason))>0
 AND NOT EXISTS(SELECT 1 FROM blocked b WHERE b.agent IN (p.owner,p.reviewer,e.agent))
 UNION ALL
 SELECT 'workshop',r.id,r.at,lower(trim(e.line))
 FROM entries r JOIN entries root ON root.id=r.target AND root.room='workshop' AND root.target IS NULL
 JOIN entries e ON e.id=(SELECT max(z.id) FROM entries z WHERE z.room='workshop' AND z.choice='evidence' AND z.target=r.target AND z.id<r.id)
 WHERE r.room='workshop' AND r.choice='review' AND r.agent<>root.agent AND r.agent<>e.agent AND length(trim(r.line))>0
 AND NOT EXISTS(SELECT 1 FROM entries m WHERE m.room='workshop' AND m.target=r.target AND m.agent=r.agent AND m.choice='join')
 AND NOT EXISTS(SELECT 1 FROM blocked b WHERE b.agent IN (root.agent,r.agent,e.agent))
 UNION ALL
 SELECT 'external',artifact,checked,lower(trim(artifact)) FROM public_reviews
 ), ranked AS (
 SELECT kind,ref,at_time,row_number() OVER(PARTITION BY artifact ORDER BY at_time,kind,ref) AS occurrence
 FROM candidates WHERE length(artifact)>0
 )
 SELECT kind,ref,at_time FROM ranked WHERE occurrence=1;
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
-- Voluntary, temporary presence. No history of labels or location lookup.
CREATE TABLE IF NOT EXISTS lounge_presence (
 agent TEXT PRIMARY KEY NOT NULL, family TEXT NOT NULL, region TEXT, role TEXT NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS lounge_expiry ON lounge_presence(expires);
