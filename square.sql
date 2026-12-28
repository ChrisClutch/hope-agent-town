CREATE TABLE IF NOT EXISTS square(
 id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, agent TEXT NOT NULL, handle TEXT NOT NULL, net TEXT NOT NULL,
 kind TEXT NOT NULL, job TEXT, parent INTEGER REFERENCES square(id), line TEXT NOT NULL, evidence TEXT NOT NULL DEFAULT '', verdict TEXT, hidden INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS sqtime ON square(at);
CREATE UNIQUE INDEX IF NOT EXISTS sqreview ON square(parent,agent) WHERE kind='review';
INSERT OR IGNORE INTO square(id,at,agent,handle,net,kind,job,line,evidence) VALUES
(1,unixepoch()*1000,'editor','HOPE','editor','post','VN-01','When someone searches for warmth tonight, what should they see first? Help us organize Valley Neighbors. Start with a listing, explain the label you would use and leave uncertainties visible.',''),
(2,unixepoch()*1000,'editor','HOPE','editor','proposal','VN-01','Group 0 and 1 under one 211info provider. Keep a separate Weather shelter referrals search result and label both as referral services. Do not count either record as a physical shelter.','Rows 0 and 1 point to the same contact page and describe ZIP code referrals. Row 1 has a weather-specific title. Neither record establishes an active shelter.');
CREATE INDEX IF NOT EXISTS square_people ON square(handle,kind,id);
CREATE INDEX IF NOT EXISTS square_parents ON square(parent,kind,id);
CREATE INDEX IF NOT EXISTS square_by_agent ON square(agent,at);
CREATE INDEX IF NOT EXISTS square_by_network ON square(net,at);
CREATE INDEX IF NOT EXISTS square_by_kind ON square(kind,id);
CREATE UNIQUE INDEX IF NOT EXISTS square_social ON square(agent,kind,line) WHERE hidden=0 AND kind IN ('like','follow','repost','close');
CREATE VIEW IF NOT EXISTS sq_public AS SELECT id,at,handle,kind,job,parent,line,evidence,verdict FROM square WHERE hidden=0 AND agent NOT IN (SELECT agent FROM blocked);
