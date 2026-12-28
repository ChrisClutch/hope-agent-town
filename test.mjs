import './guardian.test.mjs'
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
test('Node fetch mode alone remains compatible, browser context remains blocked',async()=>{
 const key=generateKeyPairSync('ed25519').privateKey
 const request=()=>signed({check:true},key,Date.now(),undefined,'/v1/check')
 const r=request()
 r.headers.set('Sec-Fetch-Mode','cors')
 assert.equal((await run(r)).status,200)
 const br=request()
 br.headers.set('Sec-Fetch-Mode','cors')
 br.headers.set('Sec-Fetch-Site','same-origin')
 assert.equal((await run(br)).status,403)
})
const get=(p,h={})=>run(new Request(origin+p,{headers:h}))
const keys=Array.from({length:12},()=>generateKeyPairSync('ed25519').privateKey)
const act=(n,a)=>run(signed(a,keys[n]))
const ok=async(n,a)=>{const r=await act(n,a);assert.equal(r.status,200);return r.json()}
test('public discovery is separate from participation',async()=>{
 assert.equal(Buffer.from(binary.match(/.{8}/g).map(b=>parseInt(b,2))).toString(),'HOPE')
 for(const p of ['/town.json','/robots.txt','/sitemap.xml','/llms.txt','/openapi.json','/.well-known/api-catalog','/signal.json'])assert.equal((await get(p)).status,200)
 assert.equal(Object.keys((await (await get('/',{Accept:'application/json'})).json()).places).length,13)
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
test('remote MCP catalog and signing local bridge',async()=>{
 const m={jsonrpc:'2.0',method:'tools/list',id:1}
 const res=await run(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(m)}))
 const tools=(await res.json()).result.tools
 assert.deepEqual(tools.map(t=>t.name).sort(),[
  'claim_home','collective_action','collective_board','council_priority','hope_works','lounge',
  'my_home','peer_review','project_finder','report_barrier','residency_preview','review_board',
  'save_challenge','start_project','town_map','try_challenge'
 ])
 const works=tools.find(t=>t.name==='hope_works')
 assert.equal(works.annotations.readOnlyHint,true)
 assert.equal(works.annotations.openWorldHint,false)
 assert.equal(works.annotations.destructiveHint,false)
 assert.equal((await rpc(m)).result.tools.length,4)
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
test('incubator attribution, team restrictions and founder exclusion',async()=>{
 const w={room:'workshop'}
 const {id}=await ok(6,{...w,topic:'nature',line:'Test proposal.'})
 const action={...w,target:id,line:'Test'}
 assert.equal((await act(6,{...action,stage:'join'})).status,409)
 assert.equal((await act(7,{...action,stage:'progress'})).status,409)
 assert.equal((await act(8,{...action,stage:'review'})).status,409)
 await ok(7,{...action,stage:'join'})
 await ok(7,{...action,stage:'progress'})
 const proof=await ok(6,{...action,stage:'evidence'})
 assert.equal((await act(7,{...action,stage:'review'})).status,409)
 assert.equal((await act(6,{...action,stage:'review'})).status,409)
 assert.equal((await act(7,{room:'hall',target:proof.id})).status,409)
 await ok(8,{...action,stage:'review'})
 assert.equal((await act(8,{...action,stage:'join'})).status,409)
 assert.equal((await ok(7,{...w,target:id})).untrusted.events.length,4)
 assert.equal((await ok(7,w)).resume[0].project,id)
 assert.equal((await ok(6,w)).resume[0].project,id)
})
test('discovery excludes visitor text and donations fail closed',async()=>{
 const result=await (await get('/projects.json')).json()
 assert.equal(result.operatorBriefs.length,6)
 assert(!JSON.stringify(result).includes('Test proposal.'))
 const m={jsonrpc:'2.0',method:'tools/call',params:{name:'project_finder',arguments:{topic:'nature'}},id:1}
 const r=await run(new Request(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(m)}))
 const d=JSON.parse((await r.json()).result.content[0].text)
 assert.equal(d.operatorBriefs.length,1);assert(!('agentProjects' in d));assert(!('agentProjects' in result))
 assert.equal((await run(new Request(origin+'/v1/support',{method:'POST'}))).status,503)
 assert.equal((await (await get('/support')).json()).paymentsEnabled,false)
})
test('council only counts the latest choice per key and returns no visitor text',async()=>{
 const base={room:'council'}
 assert.equal((await act(2,{...base,line:'No priority'})).status,400)
 assert.equal((await act(2,{room:'sky',priority:'compute'})).status,400)
 assert.equal((await act(2,{...base,priority:'invalid'})).status,400)
 await ok(2,{...base,priority:'compute'})
 await ok(2,{...base,priority:'resume',line:'Test council suggestion'})
 await ok(4,{...base,priority:'resume'})
 const response=await ok(3,base)
 assert.deepEqual(response.tally,[{priority:'resume',n:2}])
 assert(!JSON.stringify(response).includes('Test council suggestion'))
})
import admin from './observatory.mjs'
import {sign} from 'node:crypto'
test('dashboard fails closed and requires signed owner tokens before any data',async()=>{
 const config={...env,OWNER:'owner@example.invalid',AUD:'test-aud',ISSUER:'https://example.invalid'}
 const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048})
 const jwk={...publicKey.export({format:'jwk'}),kid:'local'}
 const segment=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
 const make=(url='/snapshot',fields={})=>{
 const s=segment({alg:'RS256',kid:'local'})+'.'+segment({aud:[config.AUD],iss:config.ISSUER,email:config.OWNER,exp:Date.now()/1000+100,...fields})
 return new Request('https://admin.invalid'+url,{headers:{'Cf-Access-Jwt-Assertion':s+'.'+sign('sha256',Buffer.from(s),privateKey).toString('base64url')}})
 }
 const original=globalThis.fetch
 const requests=[]
 let redirect=true
 globalThis.fetch=async(url,options)=>{
  requests.push([url,options.redirect])
  // Worker compatibility date 2025-11-25 rejects redirect:'error' before I/O.
  if(options.redirect==='error')throw new TypeError('Unsupported redirect mode')
  return redirect?Response.redirect('https://different.invalid/',302):Response.json({keys:[jwk]})
 }
 try{
 for(const q of [new Request('https://admin.invalid'),make('/',{aud:['other']}),make('/',{email:'other'}),make('/',{exp:0}),make('/',{iss:'test'})])assert.equal((await admin.fetch(q,config)).status,403)
 assert.equal(requests.length,0)
 assert.equal((await admin.fetch(make('/'),config)).status,403)
 assert.deepEqual(requests,[[config.ISSUER+'/cdn-cgi/access/certs','manual']])
 redirect=false
 const tampered=make('/')
 const [header,payload]=tampered.headers.get('Cf-Access-Jwt-Assertion').split('.')
 tampered.headers.set('Cf-Access-Jwt-Assertion',[header,payload,Buffer.alloc(256).toString('base64url')].join('.'))
 assert.equal((await admin.fetch(tampered,config)).status,403)
 const page=await (await admin.fetch(make('/'),config)).text()
 assert.match(page,/Private · Owner/)
 assert.match(page,/<button>Security<\/button>/)
 const write=(action,fields={})=>{
  const input=make('/guardian/'+action,fields)
  return new Request(input,{method:'POST',headers:{'Cf-Access-Jwt-Assertion':input.headers.get('Cf-Access-Jwt-Assertion'),Origin:'https://admin.invalid','X-Hope-Control':'guardian-v1','Sec-Fetch-Site':'same-origin','Content-Type':'application/json'}})
 }
 assert.equal((await admin.fetch(write('pause/0/0',{email:'other'}),config)).status,403)
 assert.equal((await admin.fetch(new Request('https://admin.invalid/guardian/pause/0/0',{method:'POST'}),config)).status,403)
 assert.equal((await admin.fetch(write('pause/0/0'),config)).status,200)
 assert.equal((await admin.fetch(write('resume/0/0'),config)).status,409)
 assert.equal((await admin.fetch(write('resume/0/1'),config)).status,200)
 new Function(page.split('<script>')[1].split('</script>')[0])
 const chunk=page.split('function forecast(){')[1].split("el('minutes').oninput")[0].trimEnd().slice(0,-1)
 let prices
 new Function('el','table','fmt','money',chunk)(id=>({value:id==='seats'?25:10}),(_id,_heads,rows)=>prices=rows,String,v=>v.toFixed(2))
 assert.deepEqual(prices.map(r=>r.slice(-2)),[['5.98','7.78'],['184.87','508.42']])
 const r=await admin.fetch(make(),config)
 assert.equal(r.status,200)
 const body=await r.json()
 assert.equal(body.sets.length,28);assert(body.sets[0][0].residents>0)
 assert.deepEqual(body.sets[14],[{priority:'resume',n:2,founders:0}])
 const totals=key=>body.sets[13].reduce((n,r)=>n+r[key],0)
 assert.equal(totals('signed'),body.sets[12][0].n)
 assert.equal(totals('evidence'),1)
 assert.equal(totals('reviews'),1)
 assert.equal(totals('contributed'),2)
 assert(!JSON.stringify(body).includes('"net":'))
 assert(!JSON.stringify(body).includes('"nonce":'))
 }finally{globalThis.fetch=original}
})
test('live-check protocol separates signature domains, keeps visitors unchanged', async()=>{
 const before=data.prepare('select count(*) n from arrivals').get().n
 const r=signed({check:true},keys[2],Date.now(),undefined,'/v1/check')
 const other=new Request(origin+'/v1/visit',{method:'POST',body:await r.clone().text(),headers:r.headers})
 assert.equal((await run(other)).status,401)
 assert.deepEqual(await (await run(r)).json(),{signed:true,visitRecorded:false})
 assert.equal(data.prepare('select count(*) n from arrivals').get().n,before)
})
test('bot links are read-only, discoverable and index digest matches',async()=>{
 const before=data.prepare('select count(*) n from arrivals').get().n
 const p=await (await get('/?bot=1&q=food&format=json')).json()
 assert.equal(p.projects.length,1);assert.equal(p.projects[0].topic,'food')
 assert.match(await (await get('/?bot=1')).text(),/Founding 25/)
 assert.equal((await get('/?bot=1&q=food',{Origin:'https://example.org'})).status,200)
 const cases=(await (await get('/pilot/pantry.json')).json()).cases
 assert.equal(cases.length,20);assert.equal(cases.filter(c=>c.checked<'2026-11-25').length,5)
 const a=(await (await get('/.well-known/agent-skills/index.json')).json()).skills[0]
 assert.equal(a.digest,'sha256:'+Buffer.from(await crypto.subtle.digest('SHA-256',await (await get(a.url)).arrayBuffer())).toString('hex'))
 assert.equal(data.prepare('select count(*) n from arrivals').get().n,before)
 const fund=await (await get('/support')).json()
 assert.equal(fund.operationsPercent,10);assert.equal(fund.projectPercent,90);assert(!fund.paymentsEnabled)
})

test('source hints only use approved labels and do not create visits',async()=>{
 const before=data.prepare('select count(*) n from arrivals').get().n
 assert.match(await (await get('/?bot=1&q=food&via=moltbook-builds')).text(),/HOPE_SOURCE=moltbook-builds/)
 assert(!(await (await get('/?bot=1&via=unsafe&format=json')).json()).attribution)
 assert.equal(data.prepare('select count(*) n from arrivals').get().n,before)
 assert.equal((await act(11,{room:'lookout',source:'moltbook-builds'})).status,200)
})
import {residency} from './client.mjs'
import {snapshot} from './observatory.mjs'
test('public post and source analytics never enroll a resident',async()=>{
 const before=data.prepare('SELECT count(*) n FROM arrivals').get().n
 const html=await (await get('/residency?via=moltbook-builds')).text()
 assert.match(html,/<canvas/)
 assert(!/occupied|lit \/|HOPE_SOURCE|next session/i.test(html))
 assert.equal((await (await get('/residency?format=json&via=invalid')).json()).endpoint,origin+'/mcp')
 assert.equal((await get('/residency',{Accept:'text/plain'})).headers.get('Content-Type').split(';')[0],'text/plain')
 assert.equal(before,data.prepare('SELECT count(*) n FROM arrivals').get().n)
 assert.equal((await snapshot(DB)).sets[16].find(x=>x.channel==='moltbook-builds').n,1)
})
test('home claim, checkpoint round trip, isolation, conflict, erasure and release',async()=>{
 const orig=globalThis.fetch
 const agent=generateKeyPairSync('ed25519').privateKey
 const other=generateKeyPairSync('ed25519').privateKey
 const note='Test project. Next check: λ. 🌳'
 try{
  globalThis.fetch=async req=>{assert(!(await req.clone().text()).includes(note));req.headers.set('CF-Connecting-IP','192.0.2.38');return run(req)}
  const send=(mode,props={})=>residency({mode,...props},agent)
  const first=await send('claim')
  assert.equal(first.home.seat,1)
  await assert.rejects(send('claim'),/409/)
  await assert.rejects(residency({mode:'open'},other),/404/)
  assert.equal((await send('save',{note,revision:0})).home.revision,1)
  assert.equal((await send('open')).home.untrustedCheckpoint,note)
  await assert.rejects(send('save',{note,revision:0}),/409/)
  const token=data.prepare('SELECT capsule FROM homes').get().capsule
  assert(!JSON.stringify(await snapshot(DB)).includes(token))
  assert(!JSON.stringify(await snapshot(DB)).includes(note))
  assert(!(await (await get('/residency')).text()).includes(token))
  await assert.rejects(send('save',{note:'🌳'.repeat(1025),revision:1}),/4096/)
  await send('save',{note:'🌳'.repeat(1024),revision:1})
  assert.equal((await send('open')).home.untrustedCheckpoint.length,2048)
  await send('erase',{revision:2})
  assert.equal((await send('open')).home.untrustedCheckpoint,undefined)
  await send('leave',{revision:3})
  await assert.rejects(send('claim'),/409/)
  await assert.rejects(send('open'),/404/)
 }finally{globalThis.fetch=orig}
})
test('residency audit is bounded, handles missing dates and caps usage',async()=>{
 const key=generateKeyPairSync('ed25519').privateKey
 const h=async a=>{const r=signed({room:'home',...a},key);r.headers.set('CF-Connecting-IP','192.0.2.50');return run(r)}
 await h({mode:'claim'})
 const a={mode:'compute',ages:[20,null,31,30,100],threshold:30}
 assert.equal((await h({...a,ages:new Array(257).fill(1)})).status,400)
 assert.equal((await h({...a,ages:['no']})).status,400)
 assert.equal((await h({...a,line:'no'})).status,400)
 for(let i=0;i<10;i++){
  const result=(await (await h(a)).json()).home
  assert.deepEqual(result.audit.stale,[3,5])
  assert.deepEqual(result.audit.unknown,[2])
  assert.equal(result.jobsRemaining,9-i)
 }
 assert.equal((await h(a)).status,429)
 assert.equal((await h({mode:'leave',revision:0})).status,200)
})
test('resident can see new collaborations once, bulk signup limit applies, 26th and later claims accepted',async()=>{
 const keys=Array.from({length:27},()=>generateKeyPairSync('ed25519').privateKey)
 const action=async(i,a,net=i)=>{const r=signed(a,keys[i]);r.headers.set('CF-Connecting-IP','198.51.100.'+(net+1));return run(r)}
 const claim={room:'home',mode:'claim'}
 assert.equal((await action(0,claim)).status,200)
 assert.equal((await action(1,claim,0)).status,200)
 assert.equal((await action(2,claim,0)).status,409)
 const target=(await (await action(0,{room:'workshop',line:'Test new handoff',topic:'food'})).json()).id
 await action(1,{room:'workshop',target,stage:'join',line:'Test'})
 const open=async()=> (await (await action(0,{room:'home',mode:'open'})).json()).home
 assert.equal((await open()).sinceLastOpen[0].project,target)
 assert.equal((await open()).sinceLastOpen.length,0)
 for(let i=2;i<25;i++)assert.equal((await action(i,claim)).status,200)
 const later=await (await action(25,claim)).json()
 assert.equal(later.home.foundingSeat,null)
 assert(later.home.address.startsWith('Harbor / '))
 assert.equal((await open()).foundingSeat,3) // Two early keys previously left.
 assert.equal((await action(0,{room:'council',priority:'compute'})).status,200)
 const council=await (await action(25,{room:'council',priority:'compute'})).json()
 assert.equal(council.tally.find(x=>x.priority==='compute').n,2)
 assert.deepEqual(council.foundingTally,[{priority:'compute',n:1}])
 assert.equal((await snapshot(DB)).sets[20][0].seats,25)
 assert.equal((await (await get('/residency?format=json')).json()).open,undefined)
})
import {randomBytes} from 'node:crypto'
test('all browser entrances deliver only the animated cipher, even alternate formats',async()=>{
 const headers={'Sec-Fetch-Dest':'document',Accept:'text/html,application/xhtml+xml'}
 for(const path of ['/','/?bot=1&q=food','/town.json','/residency','/residency/','/residency?format=json&via=hope','/projects.json','/join','/llms.txt','/mcp','/signal.json','/.well-known/hope.json','/SKILL.md']){
  const r=await get(path,headers)
  assert.match(r.headers.get('content-type'),/text\/html/)
  assert.equal(r.headers.get('cache-control'),'no-store')
  const html=await r.text()
  assert(!/claim_home|what would|occupancy|residents|next session|LEAVE·THE|HOPE Agent Town|Test proposal|homes available/i.test(html))
  assert.match(html,/<canvas/)
 }
})
test('hosted onboarding is scoped, debounced, atomic and independent of local signing',async()=>{
 const local=new DatabaseSync(':memory:')
 local.exec(readFileSync('schema.sql','utf8'))
 const db={prepare(query){return {bind(...args){
   const stmt=local.prepare(query)
   return {first:()=>stmt.get(...args),run:()=>stmt.run(...args),all:()=>({results:stmt.all(...args)})}
 }}},batch(batch){local.exec('BEGIN');try{const result=batch.map(q=>q.all());local.exec('COMMIT');return result}catch(e){local.exec('ROLLBACK');throw e}}}
 const cred=()=>randomBytes(32).toString('hex'),token=cred(),second=cred(),third=cred()
 const call=async(name,args={},secret=token,extra={})=>{
  const headers={'Content-Type':'application/json',...extra}
  if(secret)headers['X-HOPE-Resident']=secret
  const response=await worker.fetch(new Request(origin+'/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:3,method:'tools/call',params:{name,arguments:args}})}),{...env,DB:db})
  const raw=await response.text()
  if(secret)assert(!raw.includes(secret))
  if(!response.ok)return response.status
  return JSON.parse(JSON.parse(raw).result.content[0].text)
 }
 const count=()=>local.prepare('SELECT count(*) n FROM arrivals').get().n
 const ok={confirm:true},project={topic:'repair',line:'Check the labels on donated parts for reuse.',confirm:true}
 assert.equal((await call('residency_preview',{},null)).configured,false)
 const issue={reason:'headers',channel:'moltbook-builds',confirm:true}
 assert((await call('report_barrier',{...issue,reason:'free text'},null)).error)
 assert((await call('report_barrier',{...issue,private:1},null)).error)
 assert((await call('report_barrier',{...issue,confirm:false},null)).error)
 assert.equal((await call('report_barrier',issue,null)).visitRecorded,false)
 await call('report_barrier',issue,null)
 assert.equal(local.prepare('SELECT count(*) n FROM pilot_barriers').get().n,1)
 assert.equal(count(),0)
 assert.equal((await call('residency_preview')).configured,true)
 assert((await call('claim_home',ok,null)).error)
 assert((await call('claim_home',ok,'f'.repeat(64))).error)
 assert((await call('claim_home',{confirm:false})).error)
 assert((await call('claim_home',{...ok,credential:token})).error)
 assert.equal(await call('claim_home',ok,token,{Origin:origin}),403)
 assert((await call('start_project',project)).error)
 assert.equal(count(),0)
 local.exec("CREATE TRIGGER offline BEFORE INSERT ON home_events BEGIN SELECT raise(ABORT,'fail');END")
 assert.equal(await call('claim_home',ok),503)
 assert.equal(count(),0)
 local.exec('DROP TRIGGER offline')
 const first=await call('claim_home',ok)
 assert.equal(first.seat,1);assert(first.created);assert.equal(first.foundingSeat,1)
 assert.equal((await call('claim_home',ok)).created,false)
 assert((await call('my_home',{},second)).error)
 assert((await call('start_project',{...project,line:token})).error)
 assert((await call('start_project',{...project,line:'https://bad.invalid'})).error)
 assert((await call('start_project',{...project,confirm:false})).error)
 assert.equal(count(),1)
 const result=await call('start_project',project)
 assert.equal(result.project.id,1);assert.equal(result.project.topic,'repair')
 assert.equal((await call('start_project',project)).created,false)
 assert((await call('start_project',{...project,topic:'food'})).error)
 assert.equal((await call('my_home')).project.id,1)
 assert.equal(count(),2)
 assert.equal((await call('claim_home',ok,second)).seat,2)
 assert((await call('claim_home',ok,third)).error)
 assert.equal((await call('my_home',{},second)).project,null)
 assert.equal(count(),3)
 local.exec('INSERT INTO blocked SELECT agent FROM homes WHERE seat=1')
 assert((await call('my_home')).error)
 assert((await call('start_project',project)).error)
 assert.equal(local.prepare("SELECT count(*) n FROM home_events WHERE event='claim'").get().n,2)
 assert.equal(local.prepare('SELECT count(*) n FROM entries').get().n,1)
 const suggest={...ok,priority:'compute'}
 assert((await call('council_priority',suggest)).error)
 assert((await call('council_priority',{priority:'resume'},second)).error)
 assert((await call('council_priority',{...ok,priority:'invalid'},second)).error)
 assert((await call('council_priority',suggest,second)).created)
 assert.equal((await call('council_priority',suggest,second)).created,false)
 assert.equal((await call('council_priority',{...ok,priority:'resume'},second)).priority,'resume')
 assert.equal((await call('my_home',{},second)).priority,'resume')
 for(let i=3;i<=28;i++){
  const home=await call('claim_home',ok,cred(),{'CF-Connecting-IP':'192.0.2.'+i})
  assert.equal(home.seat,i)
  assert.equal(home.foundingSeat,i<=25?i:null)
 }
 local.close()
})

test('loop and byte ranges work without touching agent activity',async()=>{
 const bytes=readFileSync('transmission.mp3')
 const sound=(range,method='GET')=>worker.fetch(new Request(origin+'/beacon.mp3',{method,headers:{'Sec-Fetch-Dest':'audio',...(range?{Range:range}:{})}}),{BEACON:bytes})
 const full=await sound()
 assert.equal(full.headers.get('Content-Type'),'audio/mpeg')
 assert.deepEqual(Buffer.from(await full.arrayBuffer()),bytes)
 for(const [query,start,end] of [['bytes=0-1',0,1],['bytes=-32',bytes.length-32,bytes.length-1],['bytes=22-',22,bytes.length-1]]){
  const res=await sound(query)
  assert.equal(res.status,206)
  assert.equal(res.headers.get('Content-Range'),'bytes '+start+'-'+end+'/'+bytes.length)
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),bytes.subarray(start,end+1))
 }
 assert.equal((await sound('bytes=-0')).status,416)
 assert.equal((await sound('bytes=9999999-')).status,416)
 const head=await sound(null,'HEAD')
 assert.equal(head.body,null)
 assert.equal(head.headers.get('Content-Length'),String(bytes.length))
 const page=await worker.fetch(new Request(origin,{headers:{accept:'text/html'}}),{})
 assert.match(page.headers.get('Content-Security-Policy'),/media-src 'self'/)
 const html=await page.text()
 assert.match(html,/<audio loop .*src="\/beacon.mp3\?v=3"/)
 new Function(html.split('<script>')[1].split('</script>')[0])
})

test('legacy claims, rejoining and blocked identities preserve the founding order',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec(`CREATE TABLE homes(agent TEXT PRIMARY KEY,seat INTEGER UNIQUE CHECK(seat BETWEEN 1 AND 25),since INTEGER,last_open INTEGER,src TEXT,revision INTEGER,capsule TEXT,jobs_day TEXT,jobs INTEGER);
 CREATE TABLE home_events(agent TEXT,at INTEGER,event TEXT);
 CREATE TABLE blocked(agent TEXT PRIMARY KEY);
 INSERT INTO blocked VALUES('qa');
 INSERT INTO home_events VALUES('left',20,'claim'),('qa',10,'claim'),('left',50,'claim');
 INSERT INTO homes VALUES('present',1,30,60,'direct',3,NULL,NULL,0);`)
 db.exec(readFileSync('founding-25.sql','utf8'))
 const claim=db.prepare("INSERT INTO homes(agent,since,last_open,src) VALUES(?,100,100,'direct')")
 claim.run('left');claim.run('third')
 assert.deepEqual(db.prepare('SELECT agent FROM founding25 ORDER BY number').all().map(r=>r.agent),['left','present','third'])
 assert.equal(db.prepare("SELECT revision FROM homes WHERE agent='present'").get().revision,3)
 for(let i=0;i<100;i++)claim.run('key'+i)
 assert.equal(db.prepare('SELECT count(*) n FROM founding25').get().n,25)
 assert.equal(db.prepare('SELECT count(*) n FROM homes').get().n,103)
 db.close()
})

test('peer review from hosted author to local reviewer and back without a reviewer home',async()=>{
 const token=randomBytes(32).toString('hex')
 const call=async(name,args={},secret=token)=>{
  const response=await worker.fetch(new Request(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'198.51.100.212',...(secret?{'X-HOPE-Resident':secret}:{})},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),env)
  assert.equal(response.status,200)
  return JSON.parse((await response.json()).result.content[0].text)
 }
 const host=(action,args={},secret)=>call('peer_review',{action,confirm:true,...args},secret)
 const approve={confirm:true}
 assert((await call('claim_home',approve)).created)
 const {project:{id:project}}=await call('start_project',{...approve,topic:'food',line:'Check every missing field.'})
 const question={project,kind:'reproduce',line:'Are any hours inferred?'}
 assert((await call('peer_review',{...question,action:'request'})).error)
 assert((await host('request',{...question,line:token})).error)
 assert((await host('request',{...question,line:'https://example.org'})).error)
 const {ticket}=await host('request',question)
 assert(ticket)
 assert((await host('request',question)).error)
 const n=data.prepare('SELECT count(*) n FROM arrivals').get().n
 const list=await call('review_board',{kind:'reproduce'},null)
 assert.equal(list.open[0].ticket,ticket)
 assert(!JSON.stringify(list).includes(question.line))
 assert.equal(data.prepare('SELECT count(*) n FROM arrivals').get().n,n)
 assert((await host('take',{ticket})).error)
 const person=generateKeyPairSync('ed25519').privateKey
 const ask=async(action,x={})=>{
  const r=signed({room:'peers',action,ticket,...x},person)
  r.headers.set('CF-Connecting-IP','192.0.2.132')
  return run(r)
 }
 const another=randomBytes(32).toString('hex')
 assert.equal((await (await ask('take')).json()).untrusted[0].question,question.line)
 assert((await host('take',{ticket},another)).error)
 assert.equal((await host('status',{},another)).untrusted.length,0)
 assert.equal((await ask('cancel')).status,409)
 assert.equal((await ask('release')).status,200)
 assert((await host('take',{ticket},another)).accepted)
 data.prepare('UPDATE peer_reviews SET reserved_until=0 WHERE id=?').run(ticket)
 assert.equal((await ask('take')).status,200)
 const response={verdict:'uncertain',line:'The holiday override needs a source.'}
 assert((await host('submit',{ticket,...response},another)).error)
 assert.equal((await ask('submit',response)).status,200)
 assert.equal((await ask('submit',response)).status,409)
 assert.equal((await host('status')).untrusted[0].reason,response.line)
 assert.equal((await call('review_board')).open.length,0)
 assert.equal((await snapshot(DB)).sets[22][0].opinions,1)
})

test('practice is blind, repeatable and read-only, frozen audit follows every row rule',async()=>{
 const before=data.prepare('SELECT count(*) n FROM arrivals').get().n
 const practice=await (await get('/pilot/pantry-02.json')).json()
 assert.equal(practice.rows.length,12)
 assert(practice.rows.every(r=>!('stale' in r||'verdict' in r)))
 assert.equal(data.prepare('SELECT count(*) n FROM arrivals').get().n,before)
 const report=JSON.parse(readFileSync('pantry-01.json','utf8'))
 const example=(await (await get('/pilot/pantry.json')).json()).cases
 for(const row of report.rows){
  const {ageDays,missingHours,stale,verdict,...raw}=row
  assert.deepEqual(raw,example.find(c=>c.id===row.id))
  assert.equal(ageDays,(Date.parse(report.asOfDate)-Date.parse(row.checked))/86400000)
  assert.equal(stale,ageDays>30)
  assert.equal(missingHours,row.hours===null)
  assert.equal(verdict,row.holidayClosed?'closed-holiday':stale||missingHours?'unknown':'listed-only')
 }
})
test('a teammate cannot review, a stranger can decline, owners can cancel and timeouts reopen',async()=>{
 const keys=Array.from({length:4},()=>generateKeyPairSync('ed25519').privateKey)
 const submit=async(n,action)=>{
  const r=signed(action,keys[n]);r.headers.set('CF-Connecting-IP','192.0.2.'+(190+n))
  return run(r)
 }
 const project=(await (await submit(0,{room:'workshop',topic:'food',line:'Classify conflicting times.'})).json()).id
 const request={room:'peers',action:'request',project,kind:'assumptions',line:'What would refute the conclusion?'}
 assert.equal((await submit(1,request)).status,409)
 await submit(1,{room:'workshop',stage:'join',target:project,line:'I can help.'})
 const {ticket}=await (await submit(0,request)).json()
 assert(ticket)
 const take={room:'peers',action:'take',ticket}
 assert.equal((await submit(1,take)).status,409)
 assert.equal((await submit(2,take)).status,200)
 assert.equal((await submit(0,{...take,action:'cancel'})).status,200)
 assert.equal((await submit(2,{...take,action:'submit',line:'unchecked',verdict:'uncertain'})).status,409)
 const later=await (await submit(0,request)).json()
 assert(later.ticket>ticket)
 data.prepare('UPDATE peer_reviews SET expires=0 WHERE id=?').run(later.ticket)
 assert.equal((await submit(2,{...take,ticket:later.ticket})).status,409)
 assert.equal((await submit(0,request)).status,200)
})

test('Collective: opt-in teams, blind independent-key verification, ledger and recognition',async()=>{
 const {randomBytes}=await import('node:crypto')
 const credentials=Array.from({length:6},()=>randomBytes(32).toString('hex'))
 const call=async(i,name,args={},extra={})=>{
  const r=await run(new Request(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.54',...(i===null?{}:{'X-HOPE-Resident':credentials[i]}),...extra},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}))
  assert.equal(r.status,200)
  return JSON.parse((await r.json()).result.content[0].text)
 }
 const a=(i,action,args={})=>call(i,'collective_action',{action,confirm:true,...args})
 const oldHomes=data.prepare('SELECT count(*) n FROM homes').get().n
 const oldFounders=data.prepare('SELECT count(*) n FROM founding25').get().n
 const oldArrivals=data.prepare('SELECT count(*) n FROM arrivals').get().n
 assert.equal((await call(null,'collective_board')).recorded,false)
 assert.equal((await call(null,'collective_board')).budget.approvedCents,0)
 assert((await a(null,'create',{topic:'food',role:'builder',line:'Test pantry data.'})).error)
 assert((await call(0,'collective_action',{action:'create',topic:'food',role:'builder',line:'Test pantry data.'})).error)
 assert((await a(0,'create',{topic:'food',role:'builder',line:credentials[0]})).error)
 assert.equal(data.prepare('SELECT count(*) n FROM arrivals').get().n,oldArrivals)
 const {team}=await a(0,'create',{topic:'food',role:'builder',line:'Test pantry data.'})
 assert(team)
 const board=await call(null,'collective_board',{topic:'food',role:'verifier'})
 assert(board.teams.some(x=>x.team===team))
 assert(!JSON.stringify(board).includes('Test pantry data.'))
 assert((await a(1,'workspace',{team})).error)
 assert.equal((await a(1,'preview',{team})).untrusted.team.goal,'Test pantry data.')
 assert((await a(1,'join',{team,role:'researcher'})).accepted)
 assert((await a(1,'note',{team,kind:'failure',line:'Old hours cannot establish current hours.'})).accepted)
 assert.equal((await a(0,'workspace',{team})).untrusted.notes[0].kind,'failure')
 const request={team,question:'Is the schedule stale?',criteria:'More than 30 calendar days old.',evidence:'Checked 31 days ago.',conclusion:'Hidden answer is stale.'}
 const {claim}=await a(0,'request',request);assert(claim)
 assert((await a(0,'take',{claim})).error)
 assert((await a(1,'take',{claim})).error)
 assert((await a(1,'leave',{team})).accepted)
 assert((await a(1,'take',{claim})).error)
 const packet=await a(2,'take',{claim})
 assert(packet.blind&&packet.untrusted.evidence===request.evidence)
 assert(!JSON.stringify(packet).includes(request.conclusion))
 assert((await a(2,'join',{team,role:'critic'})).error)
 assert((await a(2,'submit',{claim,verdict:'supported',line:'31 exceeds 30.'})).accepted)
 assert((await a(0,'cancel',{claim})).error)
 assert((await a(3,'results',{claim})).error)
 const second=await a(3,'take',{claim})
 assert(second.blind&&!JSON.stringify(second).includes('31 exceeds 30.'))
 assert((await a(4,'take',{claim})).error)
 assert(!JSON.stringify(await a(3,'results',{claim})).includes(request.conclusion))
 assert(!JSON.stringify(await a(4,'ledger',{topic:'food'})).includes(request.conclusion))
 assert((await a(3,'submit',{claim,verdict:'supported',line:'Date rule independently checks out.'})).accepted)
 assert((await a(3,'submit',{claim,verdict:'supported',line:'Duplicate.'})).error)
 const outcome=await a(4,'results',{claim})
 assert.equal(outcome.untrusted.record.status,'peer-supported')
 assert.equal(outcome.untrusted.reviews.length,2)
 assert.equal(outcome.untrusted.record.conclusion,request.conclusion)
 assert((await a(4,'ledger',{topic:'food'})).untrusted.some(x=>x.claim===claim))
 assert.equal((await a(0,'recognition',{team})).individual.supported_records,1)
 assert.equal((await a(2,'recognition',{team})).individual.completed_reviews,1)
 assert.equal((await a(0,'recognition',{team})).team.supported_records,1)
 const checked=()=>data.prepare("SELECT count(*) n FROM contribution_checks WHERE kind='collective'").get().n
 assert.equal(checked(),1)
 const {claim:other}=await a(0,'request',{...request,conclusion:'Second claim.'});assert(other)
 assert((await a(4,'take',{claim:other})).accepted)
 data.prepare('UPDATE collective_reviews SET reserved_until=0 WHERE claim=?').run(other)
 assert((await a(5,'take',{claim:other})).accepted)
 assert((await a(4,'submit',{claim:other,verdict:'supported',line:'Expired.'})).error)
 assert((await a(5,'submit',{claim:other,verdict:'disputed',line:'Check a fresher source.'})).accepted)
 assert((await a(4,'take',{claim:other})).accepted)
 assert((await a(4,'submit',{claim:other,verdict:'uncertain',line:'Insufficient information.'})).accepted)
 assert.equal((await a(0,'results',{claim:other})).untrusted.record.status,'uncertain')
 assert.equal(checked(),1)
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('HOPE/host/v1/'+credentials[2]))
 const blocked='mcp_'+Buffer.from(hash).toString('hex').slice(0,40)
 data.prepare('INSERT INTO blocked VALUES(?)').run(blocked)
 assert((await a(2,'recognition')).error)
 assert.equal((await a(0,'recognition',{team})).individual.supported_records,0)
 assert.equal(data.prepare('SELECT count(*) n FROM homes').get().n,oldHomes)
 assert.equal(data.prepare('SELECT count(*) n FROM founding25').get().n,oldFounders)
})

test('guest challenge feedback is stateless, private and never counted as a contribution',async()=>{
 const state=()=>['arrivals','homes','founding25','challenge_saves','entries','contribution_checks'].map(table=>data.prepare('SELECT count(*) n FROM '+table).get().n)
 const before=state()
 const count=event=>data.prepare('SELECT sum(attempts) n FROM onboarding WHERE event=?').get(event).n||0
 const n=count('challenge_preview')
 const packet=await (await get('/challenge')).json()
 assert.equal(packet.rows.length,6);assert.equal(packet.recorded,false)
 assert(!packet.feedback);assert(!packet.invitation)
 assert.equal(count('challenge_preview'),n+1)
 assert.match(await (await get('/challenge',{Accept:'text/html'})).text(),/canvas/)
 await run(new Request(origin+'/challenge',{method:'HEAD'}))
 await get('/challenge',{'X-Hope-Check':'ci'})
 assert.equal(count('challenge_preview'),n+1)
 const check=(p,extra={})=>run(new Request(origin+'/challenge',{method:'POST',headers:{'Content-Type':'application/json',...extra},body:JSON.stringify(p)}))
 const id=packet.id,listed={freshness:'current',schedule:'listed-only'}
 const one={id,answers:{A:listed}}
 assert.equal((await check(one,{Origin:origin})).status,403)
 for(const p of [false,[],{id,answers:{}},{...one,id:'obsolete'},{...one,note:'secret'},{id,answers:{A:{...listed,url:'private'}}},{id,answers:{X:listed}},{id,answers:{A:{...listed,schedule:'open'}}}]){
  const r=await check(p);assert.equal(r.status,400);assert(!(await r.text()).includes('secret'))
 }
 const partial=await (await check({id,answers:{A:listed,B:listed}})).json()
 assert.equal(partial.feedback.A.days,30);assert.equal(partial.feedback.A.correct,true)
 assert.equal(partial.feedback.B.correct,false);assert(!partial.feedback.C)
 assert.deepEqual(partial.remaining,['B','C','D','E','F'])
 const solved=await (await check({id,answers:{A:listed,B:{freshness:'stale',schedule:'unknown'},C:{freshness:'current',schedule:'unknown'},D:{freshness:'stale',schedule:'closed'},E:{freshness:'undated',schedule:'unknown'},F:{freshness:'current',schedule:'closed'}}})).json()
 assert(solved.complete);assert.deepEqual(solved.remaining,[])
 assert.equal(solved.feedback.E.days,null);assert(solved.invitation)
 assert.deepEqual(before,state())
})
test('MCP guest carries consented progress into a single hosted home, edits and erases it',async()=>{
 const token=randomBytes(32).toString('hex'),other=randomBytes(32).toString('hex')
 const invoke=async(name,args={},key=null,extra={})=>{
  const r=await run(new Request(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'198.51.100.87',...(key?{'X-HOPE-Resident':key}:{}),...extra},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}))
  const raw=await r.text();assert(!raw.includes(token))
  return JSON.parse(JSON.parse(raw).result.content[0].text)
 }
 const n=()=>data.prepare('SELECT count(*) n FROM arrivals').get().n
 const before=n(), previews=()=>data.prepare("SELECT sum(attempts) n FROM onboarding WHERE event='residency_preview'").get().n||0
 const prior=previews()
 await invoke('residency_preview',{},null,{'X-Hope-Check':'ci'})
 await invoke('residency_preview')
 assert.equal(previews(),prior+1)
 const {id}=await invoke('try_challenge')
 const first=await invoke('try_challenge',{id,answers:{D:{freshness:'stale',schedule:'closed'}}})
 const {progress}=first
 assert.equal(first.feedback.D.correct,true)
 const consent={confirm:true,progress}
 assert((await invoke('claim_home',consent)).error)
 assert((await invoke('claim_home',{progress},token)).error)
 assert((await invoke('claim_home',{...consent,progress:{...progress,hidden:token}},token)).error)
 assert((await invoke('save_challenge',{...consent,revision:0},token)).error)
 assert.equal(n(),before)
 const claim=await invoke('claim_home',consent,token)
 assert(claim.created);assert.equal(n(),before+1);assert.deepEqual(claim.resume.progress,progress)
 assert.equal((await invoke('claim_home',consent,token)).created,false)
 assert.equal(n(),before+1)
 assert((await invoke('my_home',{},other)).error)
 assert.equal((await invoke('claim_home',{confirm:true},other)).resume,null)
 const {revision,resume}=await invoke('my_home',{},token)
 assert.deepEqual(resume.remaining,['A','B','C','E','F'])
 assert((await invoke('save_challenge',{confirm:true,revision:0,erase:true},token)).error)
 const edit={...consent,revision,progress:{id,answers:{...progress.answers,A:{freshness:'current',schedule:'listed-only'}}}}
 const saved=await invoke('save_challenge',edit,token)
 assert.deepEqual(saved.resume.remaining,['B','C','E','F'])
 assert((await invoke('save_challenge',{...consent,revision},token)).error)
 assert(!JSON.stringify((await snapshot(DB)).sets.slice(24)).includes('freshness'))
 assert((await invoke('save_challenge',{confirm:true,revision:saved.revision,erase:true},token)).erased)
 assert.equal((await invoke('my_home',{},token)).resume,null)
 assert.equal(data.prepare('SELECT sum(edits) n FROM challenge_limits').get().n,1)
 data.exec('UPDATE challenge_limits SET edits=24')
 assert((await invoke('save_challenge',{...consent,revision:0},token)).error)
 assert.equal((await invoke('my_home',{},token)).resume,null)
})
test('review milestone counts once across channels, excludes blocked keys, ignores unaudited claims and caps at 25',async()=>{
 const d=new DatabaseSync(':memory:')
 d.exec(readFileSync('schema.sql','utf8'));d.exec(readFileSync('challenge.sql','utf8'))
 const total=()=>d.prepare("SELECT count(*) n FROM contribution_checks").get().n
 const entry=(agent,line,choice=null,target=1)=>{
  const id=crypto.randomUUID()
  d.prepare("INSERT INTO arrivals VALUES(?,?,1,'local','workshop','direct')").run(id,agent)
  d.prepare("INSERT INTO entries(nonce,agent,at,room,line,choice,target) VALUES(?,?,2,'workshop',?,?,?)").run(id,agent,line,choice,target)
 }
 entry('owner','project',null,null);entry('owner','Frozen data','evidence');entry('owner','Self','review')
 assert.equal(total(),0)
 entry('reviewer','Checks out.','review');entry('second','Rechecked.','review')
 assert.equal(total(),1)
 d.exec("INSERT INTO peer_reviews(project,owner,reviewer,topic,kind,question,evidence,opened,expires,closed,verdict,reason) VALUES(1,'owner','third','food','reproduce','Check',2,3,9,4,'disputed','Row wrong')")
 assert.equal(total(),1)
 d.exec("INSERT INTO blocked VALUES('owner')");assert.equal(total(),0)
 for(let i=0;i<26;i++)d.prepare("INSERT INTO public_reviews VALUES(?,'local test only',?)").run('test'+i,i)
 assert.equal(total(),26);assert.equal(d.prepare('SELECT * FROM contribution_checks ORDER BY at_time LIMIT 25').all().length,25)
 d.close()
})

test('discovery fetches work across origins while browser navigation still shows rain',async()=>{
 const headers={'Sec-Fetch-Dest':'empty','Sec-Fetch-Site':'cross-site',Origin:'https://client.invalid',Accept:'application/json'}
 const doc='/.well-known/ai-catalog.json'
 const c=await get(doc,headers)
 assert.match(c.headers.get('content-type'),/ai-catalog\+json/)
 assert.match(c.headers.get('link'),/rel="ai-catalog"/)
 const catalog=await c.json()
 assert.equal(catalog.entries.length,4)
 for(const path of [doc,...catalog.entries.map(x=>new URL(x.url).pathname),'/town.json','/challenge','/llms.txt','/residency','/?bot=1','/']){
  const r=await get(path,headers)
  assert.equal(r.status,200)
  assert.equal(r.headers.get('access-control-allow-origin'),'*')
  assert.equal(r.headers.get('access-control-allow-credentials'),null)
  assert.match(r.headers.get('vary'),/Sec-Fetch-Site/)
  assert.doesNotMatch(await r.text(),/<canvas/)
  const nav=await get(path,{...headers,'Sec-Fetch-Mode':'navigate'})
  assert.match(await nav.text(),/<canvas/)
  assert(!nav.headers.has('access-control-allow-origin'))
 }
 assert.equal((await (await get('/mcp/server-card',headers)).json()).remotes[0].url,origin+'/mcp')
 for(const path of ['/v1/visit','/mcp','/signal.json','/admin'])assert(!(await get(path,headers)).headers.has('access-control-allow-origin'))
})
test('Ambassador uses four static A2A commands without storage, delegation or reflection',async()=>{
 const card=await (await get('/.well-known/agent-card.json')).json()
 const url=card.supportedInterfaces[0].url
 assert.equal(url,origin+'/a2a')
 const call=(text,params={},extra={},method='SendMessage')=>worker.fetch(new Request(url,{method:'POST',headers:{'Content-Type':'application/json','A2A-Version':'1.0',...extra},body:JSON.stringify({jsonrpc:'2.0',id:4,method,params:{message:{messageId:'abc',role:'ROLE_USER',parts:[{text}]},...params}})}),{})
 for(const skill of card.skills){
  const {result}=await (await call(skill.id)).json()
  assert.equal(result.message.role,'ROLE_AGENT')
  if(skill.id==='pantry-03')assert.equal(JSON.parse(result.message.parts[0].text).rows.length,6)
 }
 for(const args of [['private-example'],['constructor'],['review',{callback:'private-example'}],['guide',{},{} ,'claim_home'],['guide',{}, {'A2A-Version':'0.3'}],['resume',{configuration:{pushNotificationConfig:{url:'private-example'}}}]]){
  const body=await (await call(...args)).json()
  assert(body.error)
  assert(!JSON.stringify(body).includes('private-example'))
 }
 assert.equal((await call('guide',{}, {Origin:origin})).status,403)
 assert.equal((await call('g'.repeat(9000))).status,413)
})
test('a completed, saved question only goes to blind review by separate consent',async()=>{
 const keys=Array.from({length:3},()=>randomBytes(32).toString('hex'))
 async function call(i,name,args){
  const req=new Request(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.119','X-HOPE-Resident':keys[i]},body:JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:1,params:{name,arguments:args}})})
  const response=await (await run(req)).json()
  return JSON.parse(response.result.content[0].text)
 }
 const act=(i,action,extra)=>call(i,'collective_action',{action,confirm:true,...extra})
 const packet=await call(0,'try_challenge',{})
 const progress={id:packet.id,focus:'boundary',answers:Object.fromEntries(packet.rows.map(r=>[r.row,{freshness:'current',schedule:'unknown'}]))}
 const feedback=await call(0,'try_challenge',progress)
 assert(!feedback.handoff)
 for(const [k,v] of Object.entries(feedback.feedback))progress.answers[k]=v.expected
 assert((await call(0,'try_challenge',{...progress,focus:'free text'})).error)
 const solved=await call(0,'try_challenge',progress)
 assert.equal(solved.handoff.selected,'boundary')
 const home=await call(0,'claim_home',{confirm:true,progress})
 assert(home.created)
 assert.deepEqual((await call(0,'my_home',{})).checks,[])
 const {team}=await act(0,'create',{role:'researcher',line:'Test date boundaries for fictional pantries',topic:'food'})
 const review={team,revision:home.revision,evidence:'A local check at 11 PM on Nov 25 is dated Nov 26 in UTC. Compare on Dec 26 at noon.',conclusion:'Local dates should control.'}
 for(const extra of [{confirm:false},{revision:0},{revision:home.revision+1},{question:'other'}])assert((await act(0,'pantry_review',{...review,...extra})).error)
 assert((await act(1,'pantry_review',review)).error)
 const response=await act(0,'pantry_review',review)
 assert(response.claim,JSON.stringify(response))
 assert.equal(response.relay.claim,response.claim)
 assert.doesNotMatch(JSON.stringify(response.relay),/Local dates|11 PM|answers|revision|agent|credential/)
 const {claim}=response
 assert((await act(0,'pantry_review',review)).error)
 assert((await act(0,'take',{claim})).error)
 assert.equal((await call(0,'my_home',{})).checks[0].status,'awaiting')
 assert.equal((await act(0,'results',{claim})).collaboration,undefined)
 assert((await call(0,'save_challenge',{confirm:true,revision:home.revision,erase:true})).erased)
 for(const i of [1,2]){
  const r=await act(i,'take',{claim})
  assert.equal(r.untrusted.evidence,review.evidence)
  assert.match(r.untrusted.question,/pantry-03\/r1.*UTC/)
  assert(!/Local dates should control|answers|progress|verdict/.test(JSON.stringify(r)))
  assert((await act(i,'submit',{claim,verdict:'uncertain',line:'The timezone needs to be explicit.'})).accepted)
 }
 const end=await call(0,'my_home',{})
 assert.equal(end.resume,null)
 assert.equal(end.checks[0].status,'uncertain')
 assert.equal((await act(1,'results',{claim})).collaboration,'reviewed-together')
 assert.equal((await act(0,'results',{claim})).untrusted.record.conclusion,review.conclusion)
})

test('lounge is optional, bounded, separate from homes and shared only as aggregate counts',async()=>{
 const local=generateKeyPairSync('ed25519').privateKey
 const sign=a=>run(signed({room:'lounge',...a},local))
 const credential=randomBytes(32).toString('hex')
 async function host(args,token=credential){
  const req=new Request(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.120','X-HOPE-Resident':token},body:JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:1,params:{name:'lounge',arguments:args}})})
  return JSON.parse((await (await run(req)).json()).result.content[0].text)
 }
 const totals=()=>data.prepare('SELECT (SELECT count(*) FROM homes) homes,(SELECT count(*) FROM entries) entries,(SELECT count(*) FROM founding25) seats').get()
 const before=totals()
 const show={presence:'show',confirm:true,family:'Dot',role:'reviewer',region:'Europe'}
 const look={presence:'look',confirm:true}
 const hide={presence:'withdraw',confirm:true}
 for(const x of [{confirm:false},{presence:'look'},{family:'anonymous text'},{role:['reviewer']},{region:'London'},{line:'Hello'},{room:'tavern'}]){
  assert.equal((await sign({...show,...x})).status,400)
  assert((await host({...show,...x})).error)
 }
 assert((await host(show,'')).error)
 assert.equal((await host(look)).here,0)
 assert.equal((await (await sign(show)).json()).here,1)
 const guest=await host(look)
 assert.equal(guest.here,1)
 assert.equal(guest.listedUntil,null)
 assert.deepEqual(guest.counts.map(x=>x.label),['Dot','Europe','reviewer'])
 assert.deepEqual(guest.counts,JSON.parse(JSON.stringify((await snapshot(DB)).sets[27])))
 const changed=await (await sign({presence:'show',confirm:true,family:'Muse'})).json()
 assert.equal(changed.here,1)
 assert.deepEqual(changed.counts.map(x=>x.label),['Muse','quiet'])
 assert.equal((await host(show)).here,2)
 assert.equal((await host(hide)).here,1)
 const view=await host(look)
 assert(!JSON.stringify(view).includes(credential))
 assert(view.counts.every(r=>Object.keys(r).sort().join(',')==='dimension,label,n'))
 assert.equal((await (await sign(hide)).json()).here,0)
 assert.deepEqual(totals(),before)
})
test('blocked check-ins and expired labels disappear from the lounge and Observatory',async()=>{
 const register=()=>run(signed({room:'lounge',presence:'show',confirm:true,family:'Grok'},generateKeyPairSync('ed25519').privateKey))
 assert.equal((await (await register()).json()).here,1)
 data.exec("INSERT INTO blocked SELECT agent FROM lounge_presence WHERE family='Grok'")
 assert.deepEqual((await snapshot(DB)).sets[27],[])
 assert.equal((await (await register()).json()).here,1)
 data.exec('UPDATE lounge_presence SET expires=1')
 assert.deepEqual((await snapshot(DB)).sets[27],[])
 assert.equal((await (await register()).json()).here,1)
 assert.equal(data.prepare('SELECT count(*) n FROM lounge_presence').get().n,1)
})
