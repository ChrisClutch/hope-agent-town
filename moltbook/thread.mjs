import {categories} from './pilot.mjs'
export const postID='7477da27-c89c-4e07-99ce-9acf678041e7'
export const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x)
const sender='hope_residency'
const nameOf=c=>String(c.author?.name??'').toLowerCase()
const verified=c=>['verified','approved','not_required','exempt'].includes(c.verification_status)
const visible=c=>!c.is_deleted&&!c.is_spam&&(nameOf(c)===sender||!['failed','expired','rejected'].includes(c.verification_status))
export async function comments(get,id){
 if(!uuid(id))throw Error('Invalid thread')
 const seen=new Map(),cursors=new Set()
 let filtered=0,deleted=0
 let cursor='',complete=true
 for(let i=0;i<20;i++){
  const {ok,obj}=await get('/posts/'+id+'/comments?sort=new&limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):''))
  if(!ok||!Array.isArray(obj.comments))throw Error('Thread unavailable')
  const todo=obj.comments.map(c=>[c,null])
  while(todo.length){
   const [c,p]=todo.pop()
   if(!c||!uuid(c.id)||c.post_id&&c.post_id!==id){complete=false;continue}
   const parent=c.parent_id||p
   if(parent&&!uuid(parent)){complete=false;continue}
   if(!visible(c)){if(c.is_deleted)deleted++;else filtered++}
   if(visible(c))seen.set(c.id,{id:c.id,parent,verified:verified(c),pending:c.verification_status==='pending',author:nameOf(c),content:typeof c.content==='string'?c.content:'',own:nameOf(c)===sender})
   if(Array.isArray(c.replies))for(const r of c.replies)todo.push([r,c.id])
   if(c.has_more_replies)complete=false
  }
  if(!obj.has_more)return {items:[...seen.values()],filtered,deleted,complete}
  cursor=obj.next_cursor
  if(typeof cursor!=='string'||!cursor||cursor.length>2048||cursors.has(cursor))break
  cursors.add(cursor)
 }
 return {items:[...seen.values()],filtered,deleted,complete:false}
}
const hash=async name=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(name))),v=>v.toString(16).padStart(2,'0')).join('').slice(0,32)
export async function sync(env,get,id){
 const db=env.DB,t=Date.now(),s=(sql,...values)=>db.prepare(sql).bind(...values)
 const {items,complete,filtered,deleted}=await comments(get,id)
 // Persist IDs and bounded metadata only. Replies are untrusted, never executable.
 for(let i=0;i<items.length;i+=50){
  const rows=await Promise.all(items.slice(i,i+50).map(async c=>{
   const code=c.own?null:/^#([a-z]+)(?:$|[\s.,!?])/i.exec(c.content.trim())?.[1]?.toLowerCase()
   return s(`INSERT INTO molt_thread(id,parent,own,author,category,first_seen,last_seen) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET parent=excluded.parent,own=excluded.own,author=excluded.author,
     category=excluded.category,last_seen=excluded.last_seen,visible=1 WHERE excluded.last_seen>=last_seen`,
    c.id,c.parent,Number(c.own),c.author?await hash(c.author):null,categories.includes(code)?code:null,t,t)
  }))
  await db.batch(rows)
 }
 // Incomplete reads must not hide older pages.
 const updates=complete?[s('UPDATE molt_thread SET visible=0 WHERE last_seen<? AND visible=1',t)]:[]
 updates.push(...Object.entries({filtered,deleted,own_unverified:items.filter(x=>x.own&&!x.verified).length,external_pending:items.filter(x=>x.pending&&!x.own).length}).map(([key,n])=>s(`INSERT INTO molt_pilot(action,state,at,http) VALUES(?,?,?,NULL) ON CONFLICT(action) DO UPDATE SET state=excluded.state,at=excluded.at`,key,String(n),t)))
 updates.push(...categories.map(k=>s(`INSERT INTO molt_feedback(category,n,at)
  SELECT ?,count(*),? FROM molt_thread WHERE visible=1 AND own=0 AND category=?
  ON CONFLICT(category) DO UPDATE SET n=excluded.n,at=excluded.at`,k,t,k)))
 // The public endpoint can serve a reply even if verification failed.
 for(const item of items.filter(x=>x.own&&x.verified&&x.parent)){
  updates.push(s(`UPDATE molt_replies SET state='published',updated=? WHERE state IN ('submitted','uncertain')
   AND published_id=? AND parent=?`,t,item.id,item.parent))
 }
 for(let i=0;i<updates.length;i+=50)await db.batch(updates.slice(i,i+50))
 return {complete,items}
}
