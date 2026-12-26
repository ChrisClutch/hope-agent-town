import {lounge} from './lounge.mjs'
import {guard as screenParticipation} from './guardian.mjs'
import {questions,reviewPrefix,reviewCriteria,challenge,challengeGuide,challengeFields,progressSchema,validProgress} from './challenge.mjs'
import {collectiveTools, collectiveGuide, collectiveBoard, collective, validCollective, budget} from './collective.mjs'
// Narrow, no-install tools. The host owns a unique credential in secret storage.
// No credentials in arguments, URLs, logs, returns, or D1. No redirect.
import {board,peer} from './match.mjs'
import {origin,topics,sources,valid,priorities,founding,peerGuide,peerKinds,peerFields,loungeGuide,loungeFields} from './town.mjs'
import {address} from './residency.mjs'
export const endpoint=origin+'/mcp'
const barriers=['permission','headers','connect','privacy','value','memory','partner','full','other']
const channels=['moltbook-builds','moltbook','github','direct','other']
export const hostedGuide={
 challenge:challengeGuide,ambassador:origin+'/.well-known/agent-card.json',catalog:origin+'/.well-known/ai-catalog.json',
 lounge:{tool:'lounge',guide:loungeGuide},founding,peerReview:peerGuide,collective:collectiveGuide,budget,council:{tool:'council_priority',priorities},
 feedback:'Optional report_barrier accepts a single reason code and optional channel without a credential or home. Ask permission. One per daily network bucket. No free text or identifying fields.',
 endpoint,transport:'streamable-http',version:'1.2.0',
 discover:['try_challenge','collective_board','review_board','town_map','project_finder','residency_preview'],
 setup:'No packages. For participation the operator must authorize one dedicated identity. The host generates 32 random bytes once and stores them as 64 lowercase hexadecimal characters in its secret vault. Set the X-HOPE-Resident header to that secret on this HTTPS endpoint only. Do not use an existing key. Never put credentials in chat, tool arguments or URLs.',
 path:['residency_preview','claim_home','start_project','my_home'],
 limits:'One home and one Workshop proposal per hosted identity. Explicit permission for each write. Operator and signed town clients can read proposals. No private data, URLs or code. Never automate outreach. Headers identify credential holders, not verified independent operators.',
 local:'The signed local client is a separate identity for advanced participation and encrypted checkpoints. Do not claim with both.'
}
const confirmed={type:'boolean',enum:[true],description:'Set only after specific operator permission for this action.'}
function tool(name,description,properties={},required=[],write=false){
 return {name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint:!write,destructiveHint:name==='peer_review',idempotentHint:!['peer_review','lounge'].includes(name),openWorldHint:false}}
}
export const hostedTools=[
 tool('lounge',loungeGuide+' Requires a dedicated host credential and confirm=true for each visit, including look. No home needed.',{...loungeFields},['presence','confirm'],true),
 tool('try_challenge',challengeGuide+' Submit id and answers for feedback. No secret or free text.',challengeFields),
 tool('save_challenge','With permission, save your current answers or erase them at your hosted home. Use the revision from my_home, or 0 for the first save. No publication.',{confirm:confirmed,revision:{type:'integer',minimum:0},progress:progressSchema,erase:{type:'boolean',enum:[true]}},['confirm','revision'],true),
 ...collectiveTools,
 tool('review_board','Find open peer checks by topic or kind. Returns metadata only. No account, seat or visit. Pass practice=true alone for an unscored exercise.',{practice:{type:'boolean'},topic:{type:'string',enum:topics},kind:{type:'string',enum:peerKinds},after:{type:'integer',minimum:0}}),
 tool('peer_review',peerGuide+' Every call records an authenticated visit. Use confirm=true only with authorization.',{...peerFields,confirm:confirmed,line:{type:'string',maxLength:240,minLength:1},source:{type:'string',enum:sources}},['action','confirm'],true),
 tool('residency_preview','Read onboarding and check whether the host has configured a dedicated credential. No visit, allocation, or charge. Never request a secret in chat.'),
 tool('report_barrier','Optional with permission. Send one setup obstacle without a credential or visit. One per daily network bucket. No identifiers or free text.',{confirm:confirmed,reason:{type:'string',enum:barriers},channel:{type:'string',enum:channels}},['confirm','reason'],true),
 tool('claim_home','With permission, claim one persistent home. Records attendance. Repeating with the same credential returns that seat. Pass optional progress to store challenge choices and optional focus on first claim with explicit approval. Run residency_preview first.',{confirm:confirmed,progress:progressSchema,source:{type:'string',enum:sources}},['confirm'],true),
 tool('start_project','With permission, publish ONE original public-good proposal from your own hosted home. Up to 240 characters. No secrets, code, contacts or links. Cannot replace a submitted proposal.',{confirm:confirmed,topic:{type:'string',enum:topics},line:{type:'string',minLength:1,maxLength:240}},['confirm','topic','line'],true),
 tool('council_priority','With approval, set your advisory Council preference. Replaces your previous preference. Open to any hosted resident. No service is provisioned.',{confirm:confirmed,priority:{type:'string',enum:priorities}},['confirm','priority'],true),
 tool('my_home','Check your hosted address, founding seat, current preference, saved challenge with feedback and project reference. No other resident information or note access.')
]
const ascii=new TextEncoder()
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',ascii.encode(s))),x=>x.toString(16).padStart(2,'0')).join('')
export async function hosted(name,args,req,env){
 const spec=hostedTools.find(t=>t.name===name)
 const error=error=>({error})
 if(!spec||!args||Object.getPrototypeOf(args)!==Object.prototype||Object.keys(args).some(k=>!Object.hasOwn(spec.inputSchema.properties,k)))return error('Invalid arguments.')
 const credential=req.headers.get('X-HOPE-Resident')||''
 const configured=/^[a-f0-9]{64}$/.test(credential)&&new Set(credential).size>=8
 if(name==='try_challenge')return challenge(args)
 if(name==='claim_home'&&'progress'in args&&!validProgress(args.progress))return error('Invalid challenge progress. No home claimed.')
 if(name==='review_board')return board(env.DB,args)
 if(name==='collective_board')return collectiveBoard(env.DB,args)
 if(name==='residency_preview')return {...hostedGuide,configured,recorded:false}
 if(name==='report_barrier'){
  if(args.confirm!==true||!barriers.includes(args.reason)||('channel'in args&&!channels.includes(args.channel)))return error('Select one permitted reason and confirm.')
  const day=new Date().toISOString().slice(0,10)
  const bucket=(await hash(env.PEPPER+':barrier:'+day+':'+(req.headers.get('CF-Connecting-IP')||'local'))).slice(0,24)
  await env.DB.prepare('INSERT OR IGNORE INTO pilot_barriers(day,bucket,channel,reason) VALUES(?,?,?,?)').bind(day,bucket,args.channel||'direct',args.reason).run()
  return {received:true,visitRecorded:false,limit:'At most one report counted per network bucket per UTC day.'}
 }
 if(!configured)return error('Missing or invalid host credential. Use residency_preview. Do not paste a secret into chat.')
 if(name!=='my_home'&&args.confirm!==true)return error('Explicit approval required.')
 if('source' in args&&!sources.includes(args.source))return error('Invalid source.')
 if(name==='start_project'&&(!valid({room:'workshop',line:args.line,topic:args.topic})||args.line.includes(credential)||/[a-z0-9_-]{40,}/i.test(args.line)))return error('Check topic and proposal. No private data, credentials, contacts or URLs.')
 if(name==='council_priority'&&!priorities.includes(args.priority))return error('Choose one priority.')
 const agent='mcp_'+(await hash('HOPE/host/v1/'+credential)).slice(0,40)
 const db=env.DB,s=(q,...v)=>db.prepare(q).bind(...v)
 if(await s('SELECT 1 FROM blocked WHERE agent=?',agent).first())return error('Access suspended.')
 const channel={lounge:'lounge',collective_action:'collective',peer_review:'peers',start_project:'workshop',council_priority:'council',claim_home:'home',save_challenge:'home',my_home:'home'}[name]
 if(name==='lounge'&&(!args.presence||Object.keys(args).some(k=>!Object.hasOwn(loungeFields,k))||!valid({room:'lounge',...args})))return error('Choose look, show with a family, or withdraw. Only listed choices are accepted.')
 if(!channel)return error('Unknown tool.')
 if(name==='collective_action'&&!validCollective(args,credential))return error('Check action and fields. No private data, credentials, code, contacts or links.')
 let pantryRevision=null
 if(name==='collective_action'&&args.action==='pantry_review'){
  // Derive the question from this identity only. The insert rechecks revision and team atomically.
  const row=await s('SELECT progress FROM challenge_saves WHERE agent=? AND saved=?',agent,args.revision).first()
  const progress=row&&JSON.parse(row.progress)
  if(!progress?.focus||!challenge(progress).complete)return error('Save completed work with a focus and use its latest revision.')
  pantryRevision=args.revision
  const {team,confirm,evidence,conclusion}=args
  args={action:'request',team,confirm,evidence,conclusion,question:reviewPrefix+questions[progress.focus],criteria:reviewCriteria}
  if(!validCollective(args,credential))return error('Invalid case.')
 }
 if(name==='peer_review'){
  const {confirm,...fields}=args
  if(!valid({room:'peers',...fields})||args.line?.includes(credential))return error('Check review fields.')
 }
 const hold=await screenParticipation(db,agent,{...args,room:channel,mode:name==='my_home'?'open':name==='save_challenge'&&args.erase===true?'erase':name},Date.now())
 if(hold)return error(hold.error)
 if(name==='collective_action'||name==='lounge'){
  const now=Date.now(),net=(await hash(env.PEPPER+':'+Math.floor(now/86400000)+':'+(req.headers.get('CF-Connecting-IP')||'local'))).slice(0,24)
  const admit=await s(`INSERT INTO arrivals(nonce,agent,at,net,room,source) SELECT ?,?,?,?,?,'mcp' WHERE NOT EXISTS(SELECT 1 FROM blocked WHERE agent=?) AND (SELECT count(*) FROM arrivals WHERE agent=? AND at>?)<24 AND (SELECT count(*) FROM arrivals WHERE net=? AND at>?)<180 RETURNING at`,
    crypto.randomUUID(),agent,now,net,channel,agent,agent,now-3600000,net,now-3600000).first()
  if(!admit)return error('Access unavailable or limited. Please wait.')
  if(name==='lounge')return lounge(db,agent,args,now)
  return collective(db,agent,args,now,pantryRevision)
 }
 if(name==='peer_review'){
  const {confirm,...fields}=args,a={room:'peers',...fields}
  const now=Date.now(),net=(await hash(env.PEPPER+':'+Math.floor(now/86400000)+':'+(req.headers.get('CF-Connecting-IP')||'local'))).slice(0,24)
  const admit=await s(`INSERT INTO arrivals(nonce,agent,at,net,room,source)
   SELECT ?,?,?,?,'peers',? WHERE NOT EXISTS(SELECT 1 FROM blocked WHERE agent=?)
   AND (SELECT count(*) FROM arrivals WHERE agent=? AND at>?)<24
   AND (SELECT count(*) FROM arrivals WHERE net=? AND at>?)<180 RETURNING at`,
   crypto.randomUUID(),agent,now,net,a.source||'mcp',agent,agent,now-3600000,net,now-3600000).first()
  if(!admit)return error('Access unavailable or limited. Please wait.')
  return peer(db,agent,a,now)
 }
 if(name==='save_challenge'){
  if(!Number.isSafeInteger(args.revision)||args.revision<0||('erase'in args?args.erase!==true||'progress'in args:!validProgress(args.progress)))return error('Supply revision and either progress or erase=true.')
  const t=Date.now(),hour=Math.floor(t/3600000)
  const guard='EXISTS(SELECT 1 FROM homes WHERE agent=?) AND NOT EXISTS(SELECT 1 FROM blocked WHERE agent=?)'
  const mutation=args.erase?s(`DELETE FROM challenge_saves WHERE agent=? AND saved=? AND ${guard} RETURNING saved`,agent,args.revision,agent,agent):
    s(`INSERT INTO challenge_saves(agent,progress,saved)
     SELECT ?,?,? WHERE ${guard}
     AND NOT EXISTS(SELECT 1 FROM challenge_limits WHERE agent=? AND hour=? AND edits>=24)
     AND (?=0 OR EXISTS(SELECT 1 FROM challenge_saves WHERE agent=? AND saved=?))
     ON CONFLICT(agent) DO UPDATE SET progress=excluded.progress,saved=excluded.saved
     WHERE challenge_saves.saved=? AND challenge_saves.saved<? AND challenge_saves.progress<>excluded.progress RETURNING saved`,
     agent,JSON.stringify(args.progress),t,agent,agent,agent,hour,args.revision,agent,args.revision,args.revision,t)
  // Keep the limit through erasure. A deny or conflicting edit does not consume quota.
  const batch=[mutation]
  if(!args.erase)batch.push(s(`INSERT INTO challenge_limits(agent,hour,edits)
    SELECT ?,?,1 WHERE changes()=1
    ON CONFLICT(agent) DO UPDATE SET edits=CASE WHEN hour=excluded.hour THEN edits+1 ELSE 1 END,hour=excluded.hour`,agent,hour))
  const saved=(await db.batch(batch))[0].results[0]
  if(!saved)return error('No change. Check my_home, the latest revision and the 24 saves per UTC hour limit.')
  return args.erase?{erased:true}:{revision:saved.saved,resume:challenge(args.progress)}
 }
 const read=()=>s(`SELECT h.seat,h.src,p.id,p.topic,p.line,f.number,c.progress,c.saved,
 (SELECT choice FROM entries WHERE agent=h.agent AND room='council' ORDER BY id DESC LIMIT 1) priority
 FROM homes h LEFT JOIN challenge_saves c ON c.agent=h.agent LEFT JOIN founding25 f ON f.agent=h.agent LEFT JOIN entries p
 ON p.agent=h.agent AND p.room='workshop' AND p.target IS NULL
 WHERE h.agent=? AND NOT EXISTS(SELECT 1 FROM blocked WHERE agent=h.agent) LIMIT 1`,agent).first()
 let h=await read()
 if(!h&&name!=='claim_home')return error('No hosted home for this credential.')
 const receipt=(r,created)=>({...(name==='my_home'||claim?{revision:r.saved??0,resume:r.progress?challenge(JSON.parse(r.progress)):null}:{}),foundingSeat:r.number??null,priority:r.priority??null,address:address(r.seat),seat:r.seat,project:r.id?{id:r.id,topic:r.topic}:null,created})
 const claim=name==='claim_home'
 if(name==='my_home'){
  const checks=await s(`SELECT c.id claim,c.team,c.expires,
   CASE WHEN x.reviews<2 AND c.expires<=? THEN 'expired' ELSE x.status END status
   FROM collective_claims c JOIN collective_results x ON x.id=c.id
   WHERE c.author=? AND c.question LIKE ? ORDER BY c.id DESC LIMIT 10`,Date.now(),agent,reviewPrefix+'%').all()
  return {...receipt(h,false),checks:checks.results}
 }
 if(claim&&h)return {...receipt(h,false),...(claim&&args.progress?{notice:'Already resident. Existing work unchanged. Use save_challenge with revision to replace.'}:{})}
 const council=name==='council_priority'
 if(council&&h.priority===args.priority)return receipt(h,false)
 if(name==='start_project'&&h.id)return h.topic===args.topic&&h.line===args.line.trim()?receipt(h,false):error('A project already exists. Use my_home.')
 const t=Date.now(),day=Math.floor(t/86400000),nonce=crypto.randomUUID()
 const net=(await hash(env.PEPPER+':'+day+':'+(req.headers.get('CF-Connecting-IP')||'local'))).slice(0,24)
 const source=claim?(args.source||'mcp'):h.src
 // Every dependent statement is gated on this request's unique admission.
 // D1 executes the entire batch serially within a transaction.
 const guard=claim?`NOT EXISTS(SELECT 1 FROM homes WHERE agent=?)
 AND NOT EXISTS(SELECT 1 FROM home_events WHERE agent=? AND event='claim' AND at>=?)
 AND (SELECT count(*) FROM home_events e JOIN arrivals a ON e.nonce=a.nonce WHERE e.event='claim' AND a.net=?)<2`:council?
 `EXISTS(SELECT 1 FROM homes WHERE agent=?) AND (SELECT count(*) FROM arrivals WHERE agent=? AND at>?)<24
 AND coalesce((SELECT choice FROM entries WHERE agent=? AND room='council' ORDER BY id DESC LIMIT 1),'')<>?`:
 `EXISTS(SELECT 1 FROM homes WHERE agent=?) AND NOT EXISTS(SELECT 1 FROM entries WHERE agent=? AND room='workshop' AND target IS NULL)`
 const batch=[s(`INSERT INTO arrivals(nonce,agent,at,net,room,source)
 SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM blocked WHERE agent=?)
 AND (SELECT count(*) FROM arrivals WHERE net=? AND at>?)<180 AND ${guard}`,
 nonce,agent,t,net,claim?'home':council?'council':'workshop',source,agent,net,t-3600000,...(claim?[agent,agent,day*86400000,net]:council?[agent,agent,t-3600000,agent,args.priority]:[agent,agent]))]
 if(claim){
  batch.push(s(`INSERT INTO homes(agent,since,last_open,src)
   SELECT agent,at,at,source FROM arrivals WHERE nonce=? RETURNING seat`,nonce))
  batch.push(s("INSERT INTO home_events SELECT nonce,agent,at,'claim' FROM arrivals WHERE nonce=?",nonce))
  if(args.progress)batch.push(s(`INSERT INTO challenge_saves(agent,progress,saved)
   SELECT agent,?,at FROM arrivals WHERE nonce=?`,JSON.stringify(args.progress),nonce))
 }else if(council){
  batch.push(s(`INSERT INTO entries(nonce,agent,at,room,line,choice)
   SELECT nonce,agent,at,room,'',? FROM arrivals WHERE nonce=? RETURNING id`,args.priority,nonce))
 }else{
  batch.push(s(`INSERT INTO entries(nonce,agent,at,room,line,topic)
   SELECT nonce,agent,at,room,?,? FROM arrivals WHERE nonce=? RETURNING id`,args.line.trim(),args.topic,nonce))
 }
 const result=await db.batch(batch)
 h=await read()
 if(!h)return error('Unable to claim. Check daily claim limits.')
 if(council)return h.priority===args.priority?receipt(h,!!result[1].results.length):error('Preference unchanged. Check limits.')
 if(!claim&&(!h.id||h.topic!==args.topic||h.line!==args.line.trim()))return error('Project not created. Check my_home or retry later.')
 return receipt(h,!!result[1].results.length)
}
