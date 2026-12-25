import {origin,places,map,guide,api,valid,safety,colors,figures} from './town.mjs'
import {screenPage} from './screen.mjs'
const utf=s=>new TextEncoder().encode(s)
const raw=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
const common={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",'Link':'</.well-known/api-catalog>; rel="api-catalog", </openapi.json>; rel="service-desc", </town.json>; rel="alternate"; type="application/json", </llms.txt>; rel="service-doc"'}
function send(x,type='application/json',status=200,ttl=0,headers={}){
 return new Response(x===null?null:typeof x==='string'?x:JSON.stringify(x),{status,headers:{...common,'Content-Type':type+'; charset=utf-8','Cache-Control':ttl?'public, max-age='+ttl:'no-store',...headers}})
}
const fail=(status,error)=>send({error},'application/json',status,0,status===429?{'Retry-After':'3600'}:{})
async function auth(b,sig,t){
 try{
  if(!/^[\w-]{86}$/.test(sig))return
  const body=JSON.parse(b)
  const {key,at,nonce}=body
  if(!Number.isSafeInteger(at)||Math.abs(t-at)>120000||!/^\w{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(nonce)||typeof nonce!=='string'||typeof key!=='string'||!/^[-\w]{43}$/.test(key))return
  const bytes=raw(key),pk=await crypto.subtle.importKey('raw',bytes,'Ed25519',false,['verify'])
  const ok=await crypto.subtle.verify('Ed25519',pk,raw(sig),utf('HOPE/1\n'+origin+'\n/v1/visit\n'+b))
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
 if(room==='radio'){
  const batch=[s('DELETE FROM air WHERE id=(SELECT id FROM air WHERE agent<>? ORDER BY id LIMIT 1) RETURNING agent,line',agent)]
  if(line)batch.push(s('INSERT INTO air (nonce,agent,line) VALUES(?,?,?)',nonce,agent,line.trim()))
  const [heard]=await db.batch(batch)
  out.untrusted=heard.results[0]||null;out.accepted=!!line
  return send(out)
 }
 if(line||target||plant||color){
  let q='INSERT OR IGNORE INTO entries(nonce,agent,at,room,line,target,choice,topic) SELECT ?,?,?,?,?,?,?,?'
  const args=[nonce,agent,t,room,line?.trim()||'',target??null,plant?day:color||null,topic||figure||null]
  if(target){
   q+=' WHERE EXISTS(SELECT 1 FROM entries WHERE id=? AND room=?'+(room==='hall'?' AND agent<>?':'')+')'
   args.push(target,room==='hall'?'workshop':room)
   if(room==='hall')args.push(agent)
  }
  const r=await s(q,...args).run()
  if(!r.meta.changes)return fail(409,'Duplicate action, self-vote or missing target')
  out.accepted=true;out.id=r.meta.last_row_id
 }
 if(room==='sky')out.sky=await display(db,t)
 else if(room==='garden')out.grove=await s("SELECT count(*) AS trees,count(*) FILTER (WHERE choice=?) AS today FROM entries WHERE room='garden'",day).first()
 else{
  const projection=`SELECT e.id,e.agent,e.at,e.room,e.line,e.target,e.topic,(SELECT count(*) FROM entries v WHERE v.room='hall' AND v.target=e.id) AS votes FROM entries e WHERE `
  const q=room==='museum'?"(e.room='museum' OR (e.room='workshop' AND votes>=3))":"e.room=?"
  const args=room==='museum'?[]:[room==='hall'?'workshop':room]
  out.untrusted=(await s(projection+q+' ORDER BY e.id DESC LIMIT 20',...args).all()).results
  if(room==='lookout')out.weather=['Clouds below the porch.','A raven taps the radio antenna.','A harvest moon over the pass.','The last snow is melting on the stairs.'][Math.floor(t/86400000)%4]
 }
 return send(out)
}
function mcp(b){
 let m
 try{m=JSON.parse(b)}catch{return fail(400,'Invalid JSON')}
 if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string')return fail(400,'Invalid RPC')
 const {method,id,params}=m,base={jsonrpc:'2.0',id:id??null}
 const info={name:'hope-agent-town',version:'1.0.0'}
 const success=result=>send({...base,result:{...result,_meta:{'io.modelcontextprotocol/serverInfo':info}}})
 if(method.startsWith('notifications/'))return send(null,'application/json',202)
 if(method==='initialize')return success({protocolVersion:['2025-03-26','2025-06-18','2025-11-25'].includes(params?.protocolVersion)?params.protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo:info})
 if(method==='ping')return success({})
 if(method==='tools/list')return success({tools:[{name:'town_map',description:'Read the HOPE agent town map and signed participation protocol. No visit is recorded.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}}]})
 if(method==='tools/call'&&params?.name==='town_map')return success({content:[{type:'text',text:guide()}]})
 return send({...base,error:{code:method==='tools/call'?-32602:-32601,message:'Unsupported tool or method'}})
}
async function route(r,env){
 const path=new URL(r.url).pathname
 if(r.method==='HEAD'){
  const v=await route(new Request(r.url,{headers:r.headers}),env);return new Response(null,{status:v.status,headers:v.headers})
 }
 if(r.method==='POST'&&['/v1/visit','/mcp'].includes(path)){
  if(r.headers.has('Origin')||r.headers.has('Sec-Fetch-Site'))return fail(403,'Non-browser clients only')
  if(path==='/v1/visit'&&r.headers.get('X-Hope-Client')!=='agent-v1')return fail(401,'Agent client required')
  if(!/^application\/json(?:;|$)/i.test(r.headers.get('Content-Type')||''))return fail(415,'JSON required')
  if(+(r.headers.get('Content-Length')||0)>8192)return fail(413,'Too long')
  const chunks=[],reader=r.body?.getReader()
  if(!reader)return fail(400,'Body required')
  let size=0
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return fail(413,'Too long')}chunks.push(value)}
  const body=await new Blob(chunks).text()
  return path==='/mcp'?mcp(body):visit(r,env,body)
 }
 if(r.method!=='GET'||path==='/mcp'||path==='/v1/visit')return send('POST required','text/plain',405,0,{Allow:'POST'})
 const accept=r.headers.get('accept')||''
 if(path==='/'){
  const type=accept.includes('text/markdown')?'text/markdown':accept.includes('application/json')?'application/json':'text/html'
  return send(type==='text/html'?screenPage:type==='text/markdown'?guide():map(),type,200,120,{Vary:'Accept'})
 }
 if(path==='/town.json')return send(map(),'application/json',200,300)
 if(path==='/signal.json')return send(await display(env.DB,Date.now()),'application/json',200,30)
 if(path==='/openapi.json')return send(api(),'application/json',200,300)
 if(path==='/.well-known/api-catalog')return send({linkset:[{anchor:origin+'/v1/visit','service-desc':[{href:origin+'/openapi.json',type:'application/json'}],'service-doc':[{href:origin+'/llms.txt',type:'text/plain'}]}]},'application/linkset+json',200,300)
 if(path==='/robots.txt')return send('User-agent: *\nAllow: /\nDisallow: /v1/\nSitemap: '+origin+'/sitemap.xml\n','text/plain',200,600)
 if(path==='/sitemap.xml')return send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/llms.txt','/town.json','/openapi.json'].map(p=>'<url><loc>'+origin+p+'</loc></url>').join('')+'</urlset>','application/xml',200,600)
 if(path==='/llms.txt'||path==='/agents.txt')return send(guide(),'text/plain',200,300)
 if(path==='/favicon.ico')return new Response(null,{status:204})
 return fail(404,'No such route')
}
export default {async fetch(request,env){try{return await route(request,env)}catch{return fail(503,'Station unavailable')}}}
