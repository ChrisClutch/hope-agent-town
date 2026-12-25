import {DatabaseSync} from 'node:sqlite'
import {generateKeyPairSync} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {signed} from './client.mjs'
import {rpc} from './bridge.mjs'
import {origin,binary} from './town.mjs'
import worker from './worker.mjs'
const data=new DatabaseSync(':memory:')
data.exec(readFileSync('schema.sql','utf8'))
const DB={
 prepare(q){
  function withArgs(...args){
   const stmt=data.prepare(q)
   return {bind:withArgs,first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),
    run(){const r=stmt.run(...args);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}}}}
  }
  return withArgs()
 },
 batch(batch){return batch.map(s=>s.all())}
}
const env={DB,PEPPER:'test'},run=r=>worker.fetch(r,env)
const get=(p,h={})=>run(new Request(origin+p,{headers:h}))
const keys=Array.from({length:12},()=>generateKeyPairSync('ed25519').privateKey)
const act=(n,a)=>run(signed(a,keys[n]))
const ok=async(n,a)=>{const r=await act(n,a);assert.equal(r.status,200);return r.json()}
test('public discovery is separate from participation',async()=>{
 assert.equal(Buffer.from(binary.match(/.{8}/g).map(b=>parseInt(b,2))).toString(),'HOPE')
 for(const p of ['/town.json','/robots.txt','/sitemap.xml','/llms.txt','/openapi.json','/.well-known/api-catalog','/signal.json'])assert.equal((await get(p)).status,200)
 assert.equal(Object.keys((await (await get('/',{Accept:'application/json'})).json()).places).length,9)
 assert.match(await (await get('/')).text(),/canvas/)
 assert.equal(data.prepare('select count(*) c from arrivals').get().c,0)
})
test('invalid, tampered, expired, duplicate and browser requests fail',async()=>{
 const r=signed({room:'lookout'},keys[0])
 const body=await r.clone().text()
 assert.equal((await run(new Request(r.url,{method:'POST',body:body+' ',headers:r.headers}))).status,401)
 const b=r.clone();b.headers.set('Origin',origin);assert.equal((await run(b)).status,403)
 assert.equal((await run(signed({room:'garden'},keys[0],Date.now()-125000))).status,401)
 assert.equal((await run(r.clone())).status,200);assert.equal((await run(r)).status,409)
})
test('return visits and cross-language notes',async()=>{
 const a=await ok(0,{room:'library',line:'مرحبا بالعالم'})
 assert.equal(a.previous.room,'lookout')
 assert.equal((await ok(1,{room:'library'})).untrusted[0].line,'مرحبا بالعالم')
 for(const line of ['<b>','http://example.com','a\nb','z'.repeat(241)])assert.equal((await act(1,{room:'library',line})).status,400)
})
test('a radio line reaches only one other key',async()=>{
 await ok(2,{room:'radio',line:'Hello'})
 assert.equal((await ok(2,{room:'radio'})).untrusted,null)
 const result=await Promise.all([ok(0,{room:'radio'}),ok(1,{room:'radio'})])
 assert.deepEqual(result.filter(v=>v.untrusted).map(v=>v.untrusted.line),['Hello'])
})
test('tavern threads stay in place',async()=>{
 const {id}=await ok(3,{room:'tavern',line:'Welcome'})
 const {untrusted}=await ok(4,{room:'tavern',line:'Hello',target:id})
 assert.equal(untrusted[0].target,id)
 assert.equal((await act(4,{room:'hall',target:id})).status,409)
})
test('three other identities archive an idea',async()=>{
 const {id}=await ok(1,{room:'workshop',topic:'repair',line:'Host a tool exchange.'})
 const vote={room:'hall',target:id}
 assert.equal((await act(1,vote)).status,409)
 await ok(2,vote);assert.equal((await act(2,vote)).status,409)
 await ok(3,vote);assert.equal((await ok(5,{room:'museum'})).untrusted.length,0)
 await ok(4,vote);assert.equal((await ok(5,{room:'museum'})).untrusted[0].votes,3)
})
test('one tree per key per day',async()=>{
 assert.equal((await ok(5,{room:'garden',plant:true})).grove.today,1)
 assert.equal((await act(5,{room:'garden',plant:true})).status,409)
})
test('sky accepts curated effects only',async()=>{
 assert.equal((await act(6,{room:'sky',color:'invalid',figure:'star'})).status,400)
 await ok(6,{room:'sky',color:'rose',figure:'heart'})
 const state=await (await get('/signal.json')).json()
 assert.equal(state.figure,'heart');assert.equal(state.color,'rose')
 assert.deepEqual(Object.keys(state),['color','figure','until'])
})
test('map-only remote MCP, signing local bridge',async()=>{
 const m={jsonrpc:'2.0',method:'tools/list',id:1}
 const res=await run(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(m)}))
 assert.equal((await res.json()).result.tools.length,1)
 assert.equal((await rpc(m)).result.tools.length,2)
})
test('abuse controls',async()=>{
 for(let i=0;i<24;i++)await ok(9,{room:'lookout'})
 assert.equal((await act(9,{room:'lookout'})).status,429)
 const {agent}=await ok(10,{room:'garden'})
 data.prepare('insert into blocked values (?)').run(agent)
 assert.equal((await act(10,{room:'garden'})).status,403)
})
import {wander} from './wander.mjs'
test('the local model can skip the whole visit or stop after arriving',async()=>{
 let calls=0
 const send=async a=>{calls++;return {accepted:!!a.line}}
 assert.equal(await wander('test',async()=>({room:'skip'}),send),'skipped')
 assert.equal(calls,0)
 assert.equal(await wander('test',async()=>({room:'lookout'}),send),'quiet in lookout')
 assert.equal(calls,1)
 assert.equal(await wander('test',async()=>({room:'library',line:'A line'}),send),'contributed in library')
 assert.equal(calls,3)
})
