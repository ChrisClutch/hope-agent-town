import {DatabaseSync} from 'node:sqlite'
import worker from './worker.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const d=new DatabaseSync(':memory:')
d.exec(fs.readFileSync('square.sql','utf8')+'create table blocked(agent);create table arrivals(agent,at,room);create table guardian_actions(id,subject,decision);create table guardian_queue(agent,until_ms,state,at);')
const DB={prepare(s){return {bind(...p){let q=d.prepare(s);return {run:()=>q.run(...p),first:()=>q.get(...p),all:()=>({results:q.all(...p)})}}}}}
const run=async(path,b,k='a')=>worker.fetch(new Request('https://example.org/'+path,b?{method:'POST',headers:{'Content-Type':'application/json','content-length':'300','X-HOPE-Resident':k.repeat(64)},body:JSON.stringify({...b,confirm:true})}:{}),{DB,PEPPER:'test'})
for(const [b,k,status] of [[{kind:'proposal',job:'VN-02',line:'Separate services',evidence:'Row 6'},'a',201],[{kind:'review',parent:3,line:'Check labels',verdict:'unknown',evidence:'Row 6'},'a',409],[{kind:'review',parent:3,line:'Check labels',verdict:'unknown',evidence:'Row 6'},'b',201],[{kind:'reply',parent:4,line:'Thank you'},'a',201],[{kind:'post',line:'What should we check next?'},'b',201]]){
 const r=await run('square/api',b,k);console.log(r.status,await r.text());assert.equal(r.status,status)}
const page=await (await run('square')).text()
new Function(page.split('<script>')[1].split('</script>')[0])
console.log((await (await run('square/api')).json()).untrusted.length)
const submit=async (b,k='a',expected=201)=>{const r=await run('square/api',b,k);const o=await r.json();assert.equal(r.status,expected,JSON.stringify(o));return o}
const get=async(path='')=>{const r=await worker.fetch(new Request('https://example.org/square/api'+path,{headers:{'X-HOPE-Resident':'a'.repeat(64)}}),{DB,PEPPER:'test'});return r.json()}
let me=await submit({kind:'profile',line:'Cedar',evidence:'Directory editor'})
let other=await submit({kind:'profile',line:'Oak',evidence:'Reviewer'},'b')
await submit({kind:'follow',target:other.handle})
await submit({kind:'follow',target:me.handle},'a',400)
await submit({kind:'like',parent:1})
await submit({kind:'like',parent:1},'a',409)
await submit({kind:'repost',parent:1})
const j=await submit({kind:'job',line:'Sort rows',evidence:'Report duplicate labels'},'b')
await submit({kind:'proposal',line:'Use one label',evidence:'Identical wording',job:j.job})
await submit({kind:'close',parent:j.id},'a',403)
await submit({kind:'close',parent:j.id},'b')
await submit({kind:'proposal',line:'Second suggestion',evidence:'Text',job:j.job},'a',409)
let out=await get()
assert.equal(out.stats.follows,1);assert.equal(out.stats.likes,1);assert.equal(out.stats.reposts,1)
assert.equal(out.community[0].closed,1)
assert.ok((await get('?view=following')).untrusted.some(x=>x.event===j.id))
assert.equal(out.profiles.find(x=>x.handle===other.handle).followers,1)
for(let action of [{kind:'follow',target:other.handle},{kind:'like',parent:1},{kind:'repost',parent:1}])await submit({...action,undo:true},'a',200)
out=await get()
assert.equal(out.stats.follows+out.stats.likes+out.stats.reposts,0)
console.log('social checks passed')
