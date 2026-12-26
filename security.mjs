// Private Observatory only. Subject 0 is the town, positive IDs are cases,
// negative IDs are Collective records. Only the Access-authenticated owner acts.
export const securityQueries=[
 `SELECT coalesce((SELECT decision FROM guardian_actions WHERE subject=0 ORDER BY id DESC LIMIT 1),'resume') mode,
 coalesce((SELECT max(id) FROM guardian_actions WHERE subject=0),0) revision,
 (SELECT count(*) FROM guardian_queue WHERE state='open' AND at>(unixepoch()-2592000)*1000) pending,
 (SELECT count(*) FROM guardian_cases WHERE at>(unixepoch()-86400)*1000) held,
 (SELECT count(DISTINCT agent) FROM guardian_queue WHERE until_ms>unixepoch()*1000) restricted,
 (SELECT count(*) FROM guardian_credit) credits,
 (SELECT count(*) FROM (SELECT agent FROM guardian_queue WHERE state='open' AND at>(unixepoch()-3600)*1000 GROUP BY agent HAVING count(*)>=3)) cooling`,
 `SELECT id,at,channel,reason,revision,state,until_ms,
 (SELECT count(*) FROM guardian_cases x WHERE x.agent=q.agent AND x.at>=(unixepoch()-86400)*1000) recent
 FROM guardian_queue q WHERE (state='open' AND at>(unixepoch()-2592000)*1000) OR until_ms>unixepoch()*1000
 ORDER BY until_ms DESC,at DESC,id DESC LIMIT 50`,
 'SELECT id,at,subject,decision FROM guardian_actions ORDER BY id DESC LIMIT 30',
 `SELECT x.id,t.topic,c.opened,coalesce(a.id,0) revision,coalesce(a.decision,'none') state
 FROM collective_results x JOIN collective_claims c ON c.id=x.id JOIN collective_teams t ON t.id=c.team
 LEFT JOIN guardian_actions a ON a.id=(SELECT max(id) FROM guardian_actions WHERE subject=-x.id)
 WHERE x.status='peer-supported' ORDER BY x.id DESC LIMIT 50`,
 `SELECT (at/600000)*600000 window_start,count(DISTINCT agent) identities,count(*) events
 FROM arrivals WHERE at>(unixepoch()-86400)*1000 GROUP BY at/600000 HAVING count(DISTINCT agent)>=8 OR count(*)>=50
 ORDER BY window_start DESC LIMIT 12`
]
export async function control(req,db){
 const url=new URL(req.url)
 if(req.method!=='POST'||url.protocol!=='https:'||req.headers.get('Origin')!==url.origin||
    req.headers.get('Sec-Fetch-Site')!=='same-origin'||req.headers.get('X-Hope-Control')!=='guardian-v1'||
    req.headers.get('Content-Type')!=='application/json'||url.search)return 403
 const path=/^\/guardian\/(pause|resume|dismiss|restrict|lift|recognize|revoke)\/(0|-?[1-9]\d{0,14})\/(0|[1-9]\d{0,14})$/.exec(url.pathname)
 if(!path)return 400
 const [,action,id,rev]=path,subject=Number(id),t=Date.now()
 let allowed
 if(subject===0&&['pause','resume'].includes(action)){
  allowed=action==='pause'?"coalesce(last,'resume')='resume'":"last='pause'"
 }else if(subject>0&&['dismiss','restrict','lift'].includes(action)){
  allowed=action==='lift'?'EXISTS(SELECT 1 FROM guardian_queue WHERE id=subject_id AND until_ms>now_ms)':
   "EXISTS(SELECT 1 FROM guardian_queue WHERE id=subject_id AND state='open' AND at>now_ms-2592000000)"
 }else if(subject<0&&['recognize','revoke'].includes(action)){
  allowed=action==='recognize'?"coalesce(last,'none')<>'recognize' AND EXISTS(SELECT 1 FROM collective_results WHERE id=-subject_id AND status='peer-supported')":"last='recognize'"
 }else return 400
 // A stale view cannot overwrite another decision. The change is its own audit entry.
 const change=await db.prepare(`INSERT INTO guardian_actions(at,subject,decision)
 SELECT now_ms,subject_id,? FROM (SELECT ? AS now_ms,? AS subject_id,
 (SELECT decision FROM guardian_actions WHERE subject=? ORDER BY id DESC LIMIT 1) AS last,
 coalesce((SELECT max(id) FROM guardian_actions WHERE subject=?),0) AS rev)
 WHERE rev=? AND ${allowed} RETURNING id`).bind(action,t,subject,subject,subject,Number(rev)).first()
 return change?200:409
}
