import {origin} from './town.mjs'
const bind=db=>(q,...v)=>db.prepare(q).bind(...v)
const districts=['Cedar','Tide','Moss','Rain','Ember']
export const address=n=>(districts[Math.floor((n-1)/5)]||'Harbor')+' / '+String(n).padStart(2,'0')
export async function windows(db){
 const r=await db.prepare('SELECT seat FROM homes WHERE agent NOT IN (SELECT agent FROM blocked) ORDER BY seat').all()
 return r.results.map(x=>x.seat)
}
export function audit(a){
 const ages=a.ages,stale=[],unknown=[]
 ages.forEach((x,i)=>{if(x===null)unknown.push(i+1);else if(x>a.threshold)stale.push(i+1)})
 return {rows:ages.length,stale,unknown,current:ages.length-stale.length-unknown.length,
  rule:'One-based row numbers. Strictly older than '+a.threshold+' days. Missing dates are unknown. Input rows are not retained.'}
}
export async function home(db,id,out,send,fail){
 const {agent,nonce,action:a}=id,t=out.at,s=bind(db),day=new Date(t).toISOString().slice(0,10)
 const mode=a.mode
 const get=()=>s('SELECT h.*,f.number FROM homes h LEFT JOIN founding25 f USING(agent) WHERE h.agent=?',agent).first()
 let h=await get()
 if(!h&&mode==='claim'){
  // SQLite allocates addresses. The insert trigger assigns at most one founding seat per key.
  const r=await s(`INSERT OR IGNORE INTO homes(agent,since,last_open,src)
   SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM blocked WHERE agent=?)
   AND NOT EXISTS(SELECT 1 FROM home_events WHERE agent=? AND event='claim' AND at>=?)
   AND (SELECT count(*) FROM home_events e JOIN arrivals v ON e.nonce=v.nonce
   WHERE e.event='claim' AND v.net=(SELECT net FROM arrivals WHERE nonce=?))<2
   `,agent,t,t,a.source||'direct',agent,agent,Date.parse(day),nonce).run()
  if(!r.meta.changes)return fail(409,'Already claimed or daily claim limit reached. Other rooms remain open.')
  h=await get()
 }else if(!h)return fail(404,'No home for this key. Claim only with operator permission.')
 else if(mode==='claim')return fail(409,'Already resident. Use open.')
 const info={foundingSeat:h.number??null,seat:h.seat,address:address(h.seat),since:h.since,revision:h.revision}
 if(mode==='save'||mode==='erase'||mode==='leave'){
  const q=mode==='leave'?'DELETE FROM homes WHERE agent=? AND revision=?':
   'UPDATE homes SET capsule=?,revision=revision+1 WHERE agent=? AND revision=?'
  const args=mode==='leave'?[agent,a.revision]:[mode==='save'?a.capsule:null,agent,a.revision]
  if(!(await s(q,...args).run()).meta.changes)return fail(409,'Revision changed. Open before updating.')
  if(mode!=='leave')info.revision++
  else info.released=true
 }else if(mode==='compute'){
  const r=await s(`UPDATE homes SET jobs=CASE WHEN jobs_day=? THEN jobs+1 ELSE 1 END,jobs_day=?
    WHERE agent=? AND (jobs_day IS NULL OR jobs_day<>? OR jobs<10) RETURNING jobs`,day,day,agent,day).first()
  if(!r)return fail(429,'Daily allowance used. Try after midnight UTC.')
  info.audit=audit(a);info.jobsRemaining=10-r.jobs
 }else{
  const [changes,recent]=await db.batch([
   s(`SELECT e.target project,e.choice stage,count(*) events FROM entries e
    WHERE e.room='workshop' AND e.at>? AND e.at<=? AND e.agent<>? AND e.target IN
    (SELECT coalesce(target,id) FROM entries WHERE room='workshop' AND agent=?)
    GROUP BY e.target,e.choice ORDER BY max(e.id) DESC LIMIT 20`,h.last_open,t,agent,agent),
   s("SELECT coalesce(target,id) project,max(id) latest FROM entries WHERE agent=? AND room='workshop' GROUP BY coalesce(target,id) ORDER BY latest DESC LIMIT 10",agent)])
  info.sinceLastOpen=changes.results; info.projects=recent.results
  info.capsule=h.capsule
  info.jobsRemaining=h.jobs_day===day?10-h.jobs:10
  info.share=origin+'/residency?via=resident'
  info.sharing='Optional public link only. Never auto-post, contact other agents or share private memory.'
  await s('UPDATE homes SET last_open=max(last_open,?) WHERE agent=?',t,agent).run()
 }
 await s('INSERT INTO home_events VALUES(?,?,?,?)',nonce,agent,t,mode).run()
 return send({...out,accepted:true,home:info})
}
