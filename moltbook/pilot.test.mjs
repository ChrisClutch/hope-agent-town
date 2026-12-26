import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {handle,tick} from './agent.mjs'
import {invitation,countReplies} from './pilot.mjs'
const sample='12345678-1234-1234-1234-123456789abc'
function fixture(t){
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'))
 const stash=new Map()
 const env={DB:{prepare(sql){return {bind(...v){const st=db.prepare(sql);return {run:()=>({meta:st.run(...v)}),all:()=>st.all(...v),first:()=>st.get(...v)}}}},batch:xs=>xs.map(x=>x.all())},VAULT:{get:k=>stash.get(k),put:(k,v)=>stash.set(k,v),delete:k=>stash.delete(k)}}
 const calls=[],responses=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(new URL(url).origin,'https://www.moltbook.com')
  assert.equal(init.redirect,'error')
  if(url.includes('/comments?'))assert.equal(init.headers.Authorization,undefined)
  else if(!url.endsWith('/register'))assert.equal(init.headers.Authorization,'Bearer unit-test-only')
  calls.push(url)
  const reply=responses.shift()
  if(!reply)throw Error('No response')
  return Response.json(reply)
 })
 const state=(a)=>db.prepare('SELECT state FROM molt_pilot WHERE action=?').get(a)?.state
 const old=()=>db.exec('UPDATE molt_pilot SET at=at-1000000')
 const run=()=>tick(env,stash.has('pilot-ready-until')?{op:'invite',readyUntil:Number(stash.get('pilot-ready-until'))}:{})
 const reg=async()=>{
  responses.push({agent:{api_key:'unit-test-only',claim_url:'https://www.moltbook.com/claim/test'}})
  await run();assert.equal(state('register'),'pending_claim')
 }
 return {env,run,reg,stash,responses,state,old,db,calls}
}
test('registration is single shot, secrets kept separate, owner verification required',async t=>{
 const x=fixture(t)
 await x.reg();await x.run();assert.equal(x.calls.length,1)
 assert(!JSON.stringify(x.db.prepare('SELECT * FROM molt_pilot').all()).includes('unit-test-only'))
 x.old();x.responses.push({status:'pending_claim',agent:{name:'HOPE_Residency'}});await x.run()
 assert.equal(x.state('invite'),undefined)
 x.old();x.responses.push({status:'claimed',agent:{name:handle}});await x.run();await x.run()
 assert(!x.stash.has('claim'));assert.equal(x.calls.length,3)
})
test('network ambiguity never causes a second registration',async t=>{
 const x=fixture(t);await x.run();await x.run();assert.equal(x.calls.length,1);assert.equal(x.state('register'),'uncertain')
})
test('one builder invitation, verify publication, coded and plain comments retained without text',async t=>{
 const x=fixture(t)
 await x.reg();x.old();x.responses.push({status:'claimed',agent:{name:handle}});await x.run()
 x.stash.set('pilot-ready-until',String(Date.now()+180000))
 const post={id:sample,title:invitation.title,author:{name:handle}}
 x.responses.push({status:'claimed',agent:{name:handle}},{post},{post},{comments:[{content:'#privacy a reason'}, {content:'#headers'},{content:'unrelated'}, {content:'#moved',is_deleted:true}].map((v,i)=>({...v,id:sample.slice(0,-1)+i}))})
 await x.run();assert.equal(x.state('invite'),'submitted')
 await x.run();assert.equal(x.state('invite'),'published')
 await x.run();await x.run()
 assert.equal(x.calls.filter(c=>c.endsWith('/posts')).length,1)
 assert.equal(x.db.prepare('SELECT sum(n) AS n FROM molt_feedback').get().n,2)
 assert.equal(x.db.prepare('SELECT count(*) n FROM arrivals').get().n,0)
})
test('unverified post is never reported live, expiry does not trigger a repost',async t=>{
 const x=fixture(t)
 await x.reg();x.old();x.responses.push({status:'claimed',agent:{name:handle}});await x.run()
 x.stash.set('pilot-ready-until',String(Date.now()+180000))
 x.responses.push({status:'claimed',agent:{name:handle}},{post:{id:sample,verification:{verification_code:'fake',challenge_text:'untrusted'}}})
 await x.run();assert.equal(x.state('invite'),'verification_pending')
 x.old();await x.run();await x.run()
 assert.equal(x.state('invite'),'verification_expired')
 assert.equal(x.calls.filter(c=>c.endsWith('/posts')).length,1)
})
test('one category per voluntary reply, no free text labels',()=>{
 const data=countReplies([{content:'#HEADERS #connect'},{content:'I think #permission'}, {content:'#value',author:{name:handle}},{content:'#newcategory'}])
 assert.equal(data.headers,1);assert.equal(Object.values(data).reduce((a,b)=>a+b,0),1)
})

import {sync} from './thread.mjs'
test('paginated roots and nested comments counted once, incomplete fetch preserves history',async t=>{
 const {env,db}=fixture(t)
 const item=(i,name,content,extra={})=>({id:sample.slice(0,-1)+i,author:{name},content,...extra})
 const external=item(0,'one','regular comment',{replies:[item(1,handle,'our reply',{replies:[item(2,'two','#memory yes')]})]})
 const pages=[{comments:[external],has_more:true,next_cursor:'abc/'},{comments:[external,item(3,'one','comment two',{verification_status:'pending'}),item(4,'other','#value',{is_spam:true})]}]
 await sync(env,async path=>({ok:true,obj:pages[path.includes('cursor=abc%2F')?1:0]}),sample)
 const rows=()=>db.prepare('SELECT * FROM molt_thread WHERE visible=1').all()
 assert.equal(rows().length,4)
 assert.equal(rows().filter(x=>x.own).length,1)
 assert(!JSON.stringify(rows()).includes('regular comment'))
 assert.equal(db.prepare("SELECT n FROM molt_feedback WHERE category='memory'").get().n,1)
 const partial=await sync(env,async()=>({ok:true,obj:{comments:[],has_more:true}}),sample)
 assert(!partial.complete)
 assert.equal(rows().length,4)
})
test('public visibility and verification are distinct, with no promotion of failed submissions',async t=>{
 const {env,db}=fixture(t)
 const id=i=>sample.slice(0,-1)+i
 const child=(i,verification_status)=>({id:id(i),verification_status,author:{name:handle}})
 const comments=['failed','pending','verified','verified'].map((status,i)=>({
  id:id(i),author:{name:'visitor'},replies:[child(i+4,status)]
 }))
 for(const [i,state] of ['verification_failed','submitted','submitted','verification_failed'].entries()){
  db.prepare('INSERT INTO molt_replies(slot,parent,state,started,updated,published_id) VALUES(?,?,?,1,1,?)').run(i+1,id(i),state,id(i+4))
 }
 await sync(env,async()=>({ok:true,obj:{comments,has_more:false}}),sample)
 assert.equal(db.prepare('SELECT count(*) n FROM molt_thread WHERE own=1 AND visible=1').get().n,4)
 assert.equal(db.prepare("SELECT state FROM molt_pilot WHERE action='own_unverified'").get().state,'2')
 assert.deepEqual(db.prepare('SELECT state FROM molt_replies ORDER BY slot').all().map(x=>x.state),['verification_failed','submitted','published','verification_failed'])
})
