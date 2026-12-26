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
