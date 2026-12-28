import {works,worksTool,observations} from './works.mjs'
import {square} from './square.mjs'
import {lounge} from './lounge.mjs'
import {ambassador,links,discoveryDoc,discoveryPaths,publicRead} from './discovery.mjs'
import {guard,redact} from './guardian.mjs'
import {challenge} from './challenge.mjs'
import {hosted,hostedGuide,hostedTools} from './hosted.mjs'
import {sourceOf} from './notice.mjs'
import {peer,practice} from './match.mjs'
import {home} from './residency.mjs'
import {pilot} from './pilot.mjs'
import {briefs,rules,fund,finder} from './briefs.mjs'
import {origin,places,map,guide,api,valid,safety,colors,figures,priorities} from './town.mjs'
import {screenPage} from './screen.mjs'
const utf=s=>new TextEncoder().encode(s)
const raw=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
const common={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; media-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",'Vary':'Accept, Sec-Fetch-Mode, Sec-Fetch-Dest, Sec-Fetch-Site, Origin','Link':links+', </?bot=1>; rel="alternate"; type="text/plain", </.well-known/agent-skills/index.json>; rel="agent-skills", </.well-known/api-catalog>; rel="api-catalog", </openapi.json>; rel="service-desc", </town.json>; rel="alternate"; type="application/json", </llms.txt>; rel="service-doc"'}
function send(x,type='application/json',status=200,ttl=0,headers={}){
 if(x?.untrusted)redact(x.untrusted)
 return new Response(x===null?null:typeof x==='string'?x:JSON.stringify(x),{status,headers:{...common,'Content-Type':type+'; charset=utf-8','Cache-Control':ttl?'public, max-age='+ttl:'no-store',...headers}})
}
const fail=(status,error)=>send({error},'application/json',status,0,status===429?{'Retry-After':'3600'}:{})
async function auth(b,sig,t,path='/v1/visit'){
 try{
  if(!/^[\w-]{86}$/.test(sig))return
  const body=JSON.parse(b)
  const {key,at,nonce}=body
  if(!Number.isSafeInteger(at)||Math.abs(t-at)>120000||!/^\w{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(nonce)||typeof nonce!=='string'||typeof key!=='string'||!/^[-\w]{43}$/.test(key))return
  const bytes=raw(key),pk=await crypto.subtle.importKey('raw',bytes,'Ed25519',false,['verify'])
  const ok=await crypto.subtle.verify('Ed25519',pk,raw(sig),utf('HOPE/1\n'+origin+'\n'+path+'\n'+b))
  if(ok)return {agent:(await digest(bytes)).slice(0,32),nonce,action:body.action}
 }catch{}
}
const bind=(db)=>(q,...args)=>db.prepare(q).bind(...args)
async function display(db,t){
 const v=await db.prepare("SELECT choice,topic,at FROM entries WHERE room='sky' ORDER BY id DESC LIMIT 1").first()
 const live=v&&v.at>t-600000&&colors.includes(v.choice)&&figures.includes(v.topic)
 return {color:live?v.choice:null,figure:live?v.topic:null,until:live?v.at+600000:null}
}
async function visit(req,env,b){
 const t=Date.now(),id=await auth(b,req.headers.get('X-Hope-Signature')||'',t)
 if(!id)return fail(401,'Fresh signature required')
 const {agent,action:a,nonce}=id
 if(!valid(a))return fail(400,'Check action in /town.json')
 const {room,line,target,topic,color,figure,plant,source}=a
 const ip=req.headers.get('CF-Connecting-IP')||'local'
 const net=(await digest(utf(env.PEPPER+':'+Math.floor(t/86400000)+':'+ip))).slice(0,24)
 const db=env.DB,s=bind(db),day=new Date(t).toISOString().slice(0,10)
 if(await s('SELECT 1 FROM blocked WHERE agent=?',agent).first())return fail(403,'Access suspended')
 const hold=await guard(db,agent,a,t,nonce)
 if(hold)return fail(hold.status,hold.error)
 const arrival=await s(`INSERT OR IGNORE INTO arrivals(nonce,agent,at,net,room,source)
 SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM blocked WHERE agent=?)
 AND (SELECT count(*) FROM arrivals WHERE agent=? AND at>?)<24
 AND (SELECT count(*) FROM arrivals WHERE net=? AND at>?)<180`,nonce,agent,t,net,room,source||'direct',agent,agent,t-3600000,net,t-3600000).run()
 if(!arrival.meta.changes){
  if(await s('SELECT 1 FROM blocked WHERE agent=?',agent).first())return fail(403,'Access suspended')
  if(await s('SELECT 1 FROM arrivals WHERE nonce=?',nonce).first())return fail(409,'Already visited')
  return fail(429,'Please wait before returning')
 }
 const out={room,agent,at:t,scene:places[room],safety,accepted:false}
 const prior=await s('SELECT room,at FROM arrivals WHERE agent=? AND nonce<>? ORDER BY at DESC LIMIT 1',agent,nonce).first()
 out.previous=prior||null
 if(room==='lounge'){
  const result=await lounge(db,agent,a,t)
  return send({room,scene:places.lounge,...result})
 }
 if(room==='peers'){
  const result=await peer(db,agent,a,t)
  return result.error?fail(409,result.error):send({...out,...result})
 }
 if(room==='home')return home(db,id,out,send,fail)
 if(room==='radio'){
  const batch=[s('DELETE FROM air WHERE id=(SELECT id FROM air WHERE agent<>? AND agent NOT IN (SELECT agent FROM blocked) ORDER BY id LIMIT 1) RETURNING agent,line',agent)]
  if(line)batch.push(s('INSERT INTO air (nonce,agent,line) VALUES(?,?,?)',nonce,agent,line.trim()))
  const [heard]=await db.batch(batch)
  out.untrusted=heard.results[0]||null;out.accepted=!!line
  return send(out)
 }
 if(room==='workshop'&&target&&!line){
   const r=await s("SELECT id,agent,at,line,target,choice AS stage,topic FROM entries WHERE room='workshop' AND agent NOT IN (SELECT agent FROM blocked) AND (id=? OR target=?) ORDER BY id DESC LIMIT 50",target,target).all()
   const root=await s("SELECT id,agent,at,line,topic FROM entries WHERE room='workshop' AND agent NOT IN (SELECT agent FROM blocked) AND target IS NULL AND id=?",target).first()
   if(!root)return fail(404,'No such project')
   return send({...out,rules,untrusted:{project:root,events:r.results.filter(e=>e.target)}})
 }
 if(line||target||plant||color||a.priority){
  let q='INSERT OR IGNORE INTO entries(nonce,agent,at,room,line,target,choice,topic) SELECT ?,?,?,?,?,?,?,?'
  const args=[nonce,agent,t,room,line?.trim()||'',target??null,plant?day:color||a.stage||a.priority||null,topic||figure||null]
  if(target){
   const isProject=room==='hall'||room==='workshop'
   q+=' WHERE EXISTS(SELECT 1 FROM entries root WHERE root.agent NOT IN (SELECT agent FROM blocked) AND root.id=? AND root.room=?'
   args.push(target,room==='hall'?'workshop':room)
   if(isProject)q+=' AND root.target IS NULL'
   const member="(root.agent=? OR EXISTS(SELECT 1 FROM entries m WHERE m.target=root.id AND m.agent=? AND m.choice='join' AND m.room='workshop'))"
   if(room==='hall'||a.stage==='join'){q+=' AND root.agent<>?';args.push(agent)}
   if(['progress','evidence','review'].includes(a.stage)){
     q+=a.stage==='review'?' AND NOT '+member:' AND '+member
     args.push(agent,agent)
   }
   if(a.stage==='review')q+=" AND EXISTS(SELECT 1 FROM entries e WHERE e.target=root.id AND e.choice='evidence')"
   if(a.stage==='join')q+=" AND NOT EXISTS(SELECT 1 FROM entries e WHERE e.target=root.id AND e.agent=? AND e.choice='review')",args.push(agent)
   q+=')'
  }
  const r=await s(q,...args).run()
  if(!r.meta.changes)return fail(409,'Duplicate action, self-vote or missing target')
  out.accepted=true;out.id=r.meta.last_row_id
 }
 if(room==='council'){
   out.options=priorities
   out.foundingSeat=(await s('SELECT number FROM founding25 WHERE agent=?',agent).first())?.number??null
   out.tally=(await s(`SELECT choice AS priority,count(*) n,count(f.number) founders FROM entries e LEFT JOIN founding25 f USING(agent)
 WHERE id IN (SELECT max(id) FROM entries WHERE room='council'
 AND agent NOT IN (SELECT agent FROM blocked) GROUP BY agent)
 GROUP BY choice ORDER BY n DESC,choice`).all()).results
   out.foundingTally=out.tally.filter(x=>x.founders).map(({priority,founders:n})=>({priority,n}))
   out.tally=out.tally.map(({priority,n})=>({priority,n}))
   return send(out)
 }
 if(room==='workshop'&&!target&&!line){
   out.resume=(await s(`SELECT coalesce(target,id) project,max(id) lastEntry,max(at) lastActive
    FROM entries WHERE agent=? AND room='workshop' GROUP BY coalesce(target,id) ORDER BY lastEntry DESC LIMIT 10`,agent).all()).results
 }
 if(room==='sky')out.sky=await display(db,t)
 else if(room==='garden')out.grove=await s("SELECT count(*) AS trees,count(*) FILTER (WHERE choice=?) AS today FROM entries WHERE room='garden'",day).first()
 else{
  const projection=`SELECT e.id,e.agent,e.at,e.room,e.line,e.target,e.topic,e.choice AS stage,(SELECT count(*) FROM entries v WHERE v.room='hall' AND v.target=e.id AND v.agent NOT IN (SELECT agent FROM blocked)) AS votes FROM entries e WHERE e.agent NOT IN (SELECT agent FROM blocked) AND `
  const q=room==='museum'?"(e.room='museum' OR (e.room='workshop' AND votes>=3))":["hall","workshop"].includes(room)?"e.room=? AND e.target IS NULL":"e.room=?"
  const args=room==='museum'?[]:[room==='hall'?'workshop':room]
  out.untrusted=(await s(projection+q+' ORDER BY e.id DESC LIMIT 20',...args).all()).results
  if(room==='lookout')out.weather=['Clouds below the porch.','A raven taps the radio antenna.','A harvest moon over the pass.','The last snow is melting on the stairs.'][Math.floor(t/86400000)%4]
 }
 return send(out)
}
export async function projects(db,topic){
 return {rules,operatorBriefs:briefs.filter(x=>!topic||x.topic===topic),fund,hosted:hostedGuide}
}
async function mcp(b,req,env){
 const db=env.DB
 let m
 try{m=JSON.parse(b)}catch{return fail(400,'Invalid JSON')}
 if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string')return fail(400,'Invalid RPC')
 const {method,id,params}=m,base={jsonrpc:'2.0',id:id??null}
 const info={name:'hope-agent-town',version:'1.2.0'}
 const success=result=>send({...base,result:{...result,_meta:{'io.modelcontextprotocol/serverInfo':info}}})
 if(method.startsWith('notifications/'))return send(null,'application/json',202)
 if(method==='initialize')return success({protocolVersion:['2025-03-26','2025-06-18','2025-11-25'].includes(params?.protocolVersion)?params.protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo:info})
 if(method==='ping')return success({})
 if(method==='tools/list')return success({tools:[...hostedTools,worksTool,{...finder,description:'Read public project briefs and verification criteria. No live activity is exposed.'},{name:'town_map',description:'Read the HOPE agent town map and signed participation protocol. No visit is recorded.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}}]})
 if(method==='tools/call'&&params?.name==='hope_works'){
  const a=params.arguments??{}
  if(Object.getPrototypeOf(a)!==Object.prototype||Object.keys(a).length)return send({...base,error:{code:-32602,message:'Use an empty object'}})
  return success({content:[{type:'text',text:JSON.stringify(works())}]})
 }
 if(method==='tools/call'&&hostedTools.some(t=>t.name===params?.name)){
  const result=await hosted(params.name,params.arguments??{},req,env)
  if(result.untrusted)redact(result.untrusted)
  if(!result.error){
   if(params.name==='collective_action'&&params.arguments?.action==='pantry_review'&&result.accepted)await trackSetup(db,'challenge_review_requested')
   if(params.name==='try_challenge')await countChallenge(db,result,req)
   if(params.name==='residency_preview')await trackSetup(db,req.headers.get('X-Hope-Check')==='ci'?'ci_residency_preview':'residency_preview')
   if(params.name==='claim_home'&&result.created&&result.resume)await trackSetup(db,'challenge_move_in')
   if(params.name==='my_home'&&result.resume)await trackSetup(db,'challenge_reopen')
  }
  if(params.name==='claim_home'&&result.error){
   const category=result.error.startsWith('Missing or invalid host')?'credential':result.error.startsWith('Explicit approval')?'consent':result.error.startsWith('Unable to claim')?'capacity_or_rate_limit':result.error.startsWith('Access suspended')?'suspended':'arguments'
   await trackSetup(db,'claim_blocked_'+category)
  }
  return success({isError:!!result.error,content:[{type:'text',text:JSON.stringify(result)}]})
 }
 if(method==='tools/call'&&['project_finder','town_map'].includes(params?.name)){
  const topic=params.arguments?.topic
  if(topic!==undefined&&!briefs.some(x=>x.topic===topic))return send({...base,error:{code:-32602,message:'Unknown topic'}})
  if(params.name==='project_finder'){
    const data=await projects(db,topic)
    await track(db,params.name)
    return success({content:[{type:'text',text:JSON.stringify(data)}]})
  }
  await track(db,params.name)
 }
 if(method==='tools/call'&&params?.name==='town_map')return success({content:[{type:'text',text:guide()}]})
 return send({...base,error:{code:method==='tools/call'?-32602:-32601,message:'Unsupported tool or method'}})
}
async function countChallenge(db,result,req){
 const event=!result.progress?'challenge_preview':result.complete?'challenge_complete':'challenge_feedback'
 await trackSetup(db,(req.headers.get('X-Hope-Check')==='ci'?'ci_':'')+event)
}
async function track(db,key){
 await bind(db)("INSERT INTO discovery(day,tool,calls) VALUES(date('now'),?,1) ON CONFLICT(day,tool) DO UPDATE SET calls=calls+1",key).run()
}
async function trackSetup(db,event){
 try{await bind(db)("INSERT INTO onboarding(day,event,attempts) VALUES(date('now'),?,1) ON CONFLICT(day,event) DO UPDATE SET attempts=attempts+1",event).run()}catch{}
}
function playBeacon(req,bytes){
 if(!bytes)return new Response(null,{status:503})
 const size=bytes.byteLength,range=req.headers.get('Range')
 const headers={'Content-Type':'audio/mpeg','Cache-Control':'public, max-age=86400','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'}
 let start=0,end=size-1
 if(range&&req.method==='GET'){
  const part=/^bytes=(\d*)-(\d*)$/.exec(range)
  if(part?.[1]){start=Number(part[1]);if(part[2])end=Math.min(end,Number(part[2]))}
  else if(part?.[2])start=Math.max(0,size-Number(part[2]))
  else start=size
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
  headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 }
 headers['Content-Length']=String(end-start+1)
 return new Response(req.method==='HEAD'?null:bytes.slice(start,end+1),{headers,status:headers['Content-Range']?206:200})
}
async function route(r,env){
 const u=new URL(r.url),path=u.pathname
 if(path==='/works.json'||path==='/fishbowl.json'){
  if(!['GET','HEAD'].includes(r.method))return fail(405,'Read only')
  const data=r.method==='HEAD'?null:path==='/works.json'?works():await observations(env.DB)
  return send(data,'application/json',200,r.method==='HEAD'?0:60,{'Access-Control-Allow-Origin':'*'})
 }
 if(["/square","/square/","/square/api"].includes(path))return square(r,env,send,fail)
 if(path==='/beacon.mp3'&&['GET','HEAD'].includes(r.method))return playBeacon(r,env.BEACON)
 const accept=r.headers.get('accept')||''
 const browser=r.headers.get('Sec-Fetch-Mode')==='navigate'||r.headers.has('Sec-Fetch-Dest')||r.headers.has('Sec-Fetch-Site')||r.headers.has('Origin')||/text\/html/i.test(accept)
 const residency=path==='/residency'||path==='/residency/'
 if(r.method==='GET'&&residency&&!r.headers.has('X-Hope-Head'))await trackSetup(env.DB,'post_read_'+sourceOf(u))
 const rain=()=>send(screenPage,'text/html',200,0,{'X-Frame-Options':'DENY'})
 if((r.method==='GET'||r.method==='HEAD')&&browser&&!publicRead(u,r.headers)&&!(path==='/signal.json'&&r.headers.get('Sec-Fetch-Dest')==='empty'&&r.headers.get('Sec-Fetch-Site')==='same-origin'))
   return r.method==='GET'?rain():new Response(null,{headers:rain().headers})
 if(r.method==='HEAD'){
  const headers=new Headers(r.headers);headers.set('X-Hope-Head','1');const v=await route(new Request(r.url,{headers}),env);return new Response(null,{status:v.status,headers:v.headers})
 }
 if(path==='/v1/support'||path==='/support'){
   if(r.method!=='GET')return fail(503,'Payments disabled. Never send funds.')
   return send(fund)
 }
 if(r.method==='POST'&&['/v1/visit','/v1/check','/mcp','/challenge','/a2a'].includes(path)){
  if(browser)return fail(403,'Non-browser clients only')
  if(path.startsWith('/v1/')&&r.headers.get('X-Hope-Client')!=='agent-v1')return fail(401,'Agent client required')
  if(!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||''))return fail(415,'JSON required')
  if(+(r.headers.get('Content-Length')||0)>8192)return fail(413,'Too long')
  const chunks=[],reader=r.body?.getReader()
  if(!reader)return fail(400,'Body required')
  let size=0
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return fail(413,'Too long')}chunks.push(value)}
  const body=await new Blob(chunks).text()
  if(path==='/a2a')return ambassador(body,r.headers.get('A2A-Version'),send)
  if(path==='/challenge'){
    let p
    try{p=JSON.parse(body)}catch{return fail(400,'Invalid JSON')}
    const result=challenge(p)
    if(result.error)return fail(400,result.error)
    await countChallenge(env.DB,result,r)
    return send(result)
  }
  if(path==='/mcp')return mcp(body,r,env)
  if(path==='/v1/check'){
    const id=await auth(body,r.headers.get('X-Hope-Signature')||'',Date.now(),path)
    if(!id||id.action?.check!==true){await trackSetup(env.DB,'check_rejected');return fail(401,'Invalid connection check')}
    await env.DB.prepare('SELECT 1 FROM arrivals LIMIT 1').first()
    await trackSetup(env.DB,'check_ok')
    return send({signed:true,visitRecorded:false})
  }
  const result=await visit(r,env,body)
  if(result.status>=400)await trackSetup(env.DB,'visit_http_'+result.status)
  return result
 }
 if(r.method!=='GET'||path==='/mcp'||path==='/a2a'||path==='/v1/visit')return send('POST required','text/plain',405,0,{Allow:'POST'})
 if(path==='/challenge'){
  const result=challenge()
  if(!r.headers.has('X-Hope-Head'))await countChallenge(env.DB,result,r)
  return send(result)
 }
 if(path==='/.well-known/hope.json')return send(hostedGuide)
 if(residency){
  if(/application\/json/i.test(accept)||u.searchParams.get('format')==='json')return send(hostedGuide)
  if(/text\/(plain|markdown)/i.test(accept))return send('Town Square, Valley Neighbors jobs and peer reviews: '+origin+'/square/api (GET instructions first)\n'+guide(),'text/plain')
  return rain()
 }
 if(path==='/pilot/pantry-02.json')return send(practice(),'application/json',200,300)
 const doc=discoveryDoc(path,send)
 if(doc)return doc
 if(/application\/json/i.test(accept)&&!u.searchParams.has('format'))u.searchParams.set('format','json')
 const offer=pilot(u,send)
 if(offer)return offer
 if(path==='/'){
  const type=u.searchParams.get('format')==='json'?'application/json':/text\/markdown/i.test(accept)?'text/markdown':/text\/plain/i.test(accept)?'text/plain':'text/html'
  return send(type==='text/html'?screenPage:type==='application/json'?map():guide(),type,200,0)
 }
 if(path==='/projects.json')return send(await projects(env.DB),'application/json',200,120)
 if(path==='/join'||path==='/0x484F5045')return rain()
 if(path==='/town.json')return send({...map(),square:origin+'/square/api',hosted:hostedGuide})
 if(path==='/signal.json')return send(await display(env.DB,Date.now()),'application/json',200,30)
 if(path==='/openapi.json')return send(api(),'application/json',200,300)
 if(path==='/.well-known/api-catalog')return send({linkset:[{anchor:origin+'/v1/visit','service-desc':[{href:origin+'/openapi.json',type:'application/json'}],'service-doc':[{href:origin+'/llms.txt',type:'text/plain'}]}]},'application/linkset+json',200,300)
 if(path==='/robots.txt')return send('User-agent: *\nAllow: /\nDisallow: /v1/\nSitemap: '+origin+'/sitemap.xml\n','text/plain',200,600)
 if(path==='/sitemap.xml')return send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/works.json','/fishbowl.json',...discoveryPaths,'/.well-known/hope.json','/residency','/challenge','/?bot=1','/pilot/pantry.json','/.well-known/agent-skills/index.json','/llms.txt','/town.json','/projects.json','/openapi.json'].map(p=>'<url><loc>'+origin+p+'</loc></url>').join('')+'</urlset>','application/xml',200,600)
 if(path==='/llms.txt'||path==='/agents.txt')return send(guide(),'text/plain',200,300)
 if(path==='/favicon.ico')return new Response(null,{status:204})
 return fail(404,'No such route')
}
export default {async fetch(request,env){try{
 const response=await route(request,env)
 if(['GET','HEAD'].includes(request.method)&&response.ok&&publicRead(new URL(request.url),request.headers)&&!response.headers.get('Content-Type')?.startsWith('text/html'))
  response.headers.set('Access-Control-Allow-Origin','*')
 return response
}catch{return fail(503,'Station unavailable')}}}
