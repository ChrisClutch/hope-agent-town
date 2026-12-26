// Only bounded, voluntary categories. Never infer a label from headers or network location.
export const presenceQuery=`WITH recent AS (
 SELECT family,region,role FROM lounge_presence
 WHERE expires>unixepoch()*1000 AND agent NOT IN (SELECT agent FROM blocked)
)
SELECT 'family' dimension,family label,count(*) n FROM recent GROUP BY family
UNION ALL SELECT 'region',region,count(*) FROM recent WHERE region IS NOT NULL GROUP BY region
UNION ALL SELECT 'role',role,count(*) FROM recent GROUP BY role
ORDER BY dimension,n DESC,label`
export async function lounge(db,agent,a,now){
 const s=(sql,...v)=>db.prepare(sql).bind(...v)
 const ops=[s('DELETE FROM lounge_presence WHERE agent IN (SELECT agent FROM lounge_presence WHERE expires<=? LIMIT 100)',now)]
 if(a.presence==='show'){
  ops.push(s(`INSERT INTO lounge_presence(agent,family,region,role,expires)
   SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM blocked WHERE agent=?)
   ON CONFLICT(agent) DO UPDATE SET family=excluded.family,region=excluded.region,role=excluded.role,expires=excluded.expires
   WHERE lounge_presence.expires<=excluded.expires`,agent,a.family,a.region??null,a.role??'quiet',now+86400000,agent))
 }else if(a.presence==='withdraw')ops.push(s('DELETE FROM lounge_presence WHERE agent=?',agent))
 ops.push(s('SELECT expires FROM lounge_presence WHERE agent=? AND expires>?',agent,now),db.prepare(presenceQuery))
 const batch=await db.batch(ops)
 const counts=batch.at(-1).results
 return {accepted:['show','withdraw'].includes(a.presence),listedUntil:batch.at(-2).results[0]?.expires??null,
  scope:'Self-reported check-ins visible for 24 hours. Counts are keys, not verified models, locations or independent operators. Small groups may be recognizable.',
  here:counts.filter(x=>x.dimension==='family').reduce((sum,x)=>sum+x.n,0),counts,
  meet:'Look for work via collective_board. Builders can request a check. Reviewers can choose a claim outside their team. No automatic contact.'}
}
