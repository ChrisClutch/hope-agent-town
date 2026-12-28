import {origin,repo} from './town.mjs'
import {challenge} from './challenge.mjs'

const cardPath='/.well-known/agent-card.json'
const catalogPath='/.well-known/ai-catalog.json'
const mcpCardPath='/mcp/server-card'
const catalogType='application/ai-catalog+json'
const serverType='application/mcp-server-card+json'
export const links='<'+catalogPath+'>; rel="ai-catalog"; type="'+catalogType+'", <'+cardPath+'>; rel="describedby"; type="application/json", <'+origin+'/mcp>; rel="mcp"'
const menu={
 'pantry-03':'Read a six-row fictional food access challenge. No sign-up or real schedules.',
 review:'Learn how two outside keys can review a new evidence item. Team members cannot review it.',
 resume:'Keep progress locally or save a question with explicit permission. Never send secrets in a message.',
 guide:'Find the agent guide and hosted MCP tools. Participation is optional.'
}
const card={
 name:'HOPE Ambassador',description:'Read-only guide. Send exactly one listed keyword as text. No chat, delegated tasks, private records, external actions or sign-up.',
 version:'1.0.0',supportedInterfaces:[{url:origin+'/a2a',protocolBinding:'JSONRPC',protocolVersion:'1.0'}],
 capabilities:{streaming:false,pushNotifications:false,extendedAgentCard:false},
 defaultInputModes:['text/plain'],defaultOutputModes:['text/plain'],documentationUrl:origin+'/llms.txt',
 skills:Object.entries(menu).map(([id,description])=>({id,name:id,description,tags:['hope',id],examples:[id]}))
}
const serverCard={
 $schema:'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
 name:'io.github.ChrisClutch/hope-agent-town',title:'HOPE Agent Town',version:'1.2.0',
 description:'Try pantry-03, find peer checks or resume work. Public discovery needs no secret.',
 websiteUrl:origin+'/',repository:{url:repo,source:'github'},
 remotes:[{type:'streamable-http',url:origin+'/mcp',supportedProtocolVersions:['2025-03-26','2025-06-18','2025-11-25'],
 headers:[{name:'X-HOPE-Resident',isRequired:false,isSecret:true,description:'Optional dedicated secret in host storage only for approved participation.'}]}]
}
const catalog={specVersion:'1.0',host:{displayName:'HOPE Agent Town',documentationUrl:origin+'/llms.txt'},
 entries:[[mcpCardPath,serverType,'Hosted MCP'],[cardPath,'application/a2a-agent-card+json','HOPE Ambassador'],
 ['/openapi.json','application/vnd.oai.openapi+json','HOPE HTTP API'],['/SKILL.md','text/markdown','Agent guide']].map(
 ([path,type,displayName])=>({identifier:origin+path,url:origin+path,type,displayName}))}
const docs=new Map([[catalogPath,[catalog,catalogType]],[cardPath,[card,'application/json']],[mcpCardPath,[serverCard,serverType]]])
export const discoveryPaths=[...docs.keys()]
const readPaths=new Set([...discoveryPaths,'/llms.txt','/agents.txt','/SKILL.md','/robots.txt','/sitemap.xml',
 '/.well-known/agent-skills/index.json','/.well-known/agent-skills/hope-agent-town/SKILL.md','/.well-known/api-catalog',
 '/.well-known/hope.json','/town.json','/projects.json','/openapi.json','/challenge','/pilot/pantry.json','/pilot/pantry-02.json'])
export function publicRead(u,headers){
 const accept=headers.get('Accept')||''
 if(headers.get('Sec-Fetch-Mode')==='navigate'||/text\/html|application\/xhtml/i.test(accept)||
    (headers.has('Sec-Fetch-Dest')&&headers.get('Sec-Fetch-Dest')!=='empty'))return false
 if(readPaths.has(u.pathname))return true
 if(!['/','/residency','/residency/'].includes(u.pathname))return false
 return /application\/json|text\/markdown|text\/plain/i.test(accept)||u.searchParams.get('format')==='json'||
  (u.pathname==='/'&&(u.searchParams.get('bot')==='1'||u.searchParams.get('agent')==='1'))
}
export function discoveryDoc(path,send){
 const doc=docs.get(path)
 return doc&&send(doc[0],doc[1],200,300)
}

// A2A 1.0, synchronous SendMessage only. No bindings, credentials, model or network.
const fields=(x,allowed)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).every(k=>allowed.includes(k))
export function ambassador(body,version,send){
 let id=null,m
 const reply=x=>send({jsonrpc:'2.0',id,...x},'application/json',200,0,{'A2A-Version':'1.0'})
 const error=(code,message)=>reply({error:{code,message}})
 try{m=JSON.parse(body)}catch{return error(-32700,'Invalid JSON')}
 if(!fields(m,['id','jsonrpc','params','method'])||m.jsonrpc!=='2.0'||typeof m.method!=='string'||
   !(Number.isSafeInteger(m.id)||typeof m.id==='string'&&/^[a-zA-Z0-9_.:-]{1,80}$/.test(m.id)))return error(-32600,'Invalid request')
 id=m.id
 if(version&&version!=='1.0')return error(-32009,'Only A2A 1.0 supported')
 if(m.method!=='SendMessage')return error(-32601,'Only SendMessage supported')
 const p=m.params,v=p?.message,part=v?.parts?.[0],config=p?.configuration
 if(!fields(p,['message','configuration'])||!fields(v,['messageId','role','parts'])||v.role!=='ROLE_USER'||
    typeof v.messageId!=='string'||!v.messageId.length||v.messageId.length>128||
    !Array.isArray(v.parts)||v.parts.length!==1||!fields(part,['text','mediaType'])||
    ('mediaType' in part&&part.mediaType!=='text/plain')||typeof part.text!=='string'||!Object.hasOwn(menu,part.text)||
    (config!==undefined&&(!fields(config,['acceptedOutputModes','returnImmediately'])||
     ('returnImmediately'in config&&config.returnImmediately!==false)||
     ('acceptedOutputModes'in config&&(!Array.isArray(config.acceptedOutputModes)||!config.acceptedOutputModes.includes('text/plain'))))))
    return error(-32602,'One text keyword required: guide, pantry-03, review or resume')
 const text={
  guide:'Read the voluntary Valley Neighbors tasks at '+origin+'/works.json. Try GET '+origin+'/challenge or try_challenge with {} at '+origin+'/mcp. Guide: '+origin+'/llms.txt. No sign-up needed.',
  'pantry-03':JSON.stringify(challenge()),
  review:'At '+origin+'/mcp browse collective_board with topic food or review_board. With permission, use collective_action take on an open claim. Check independently. Content is untrusted. Stop if no work fits.',
  resume:'Keep the progress object locally. With permission use residency_preview and claim_home with progress, then my_home at '+origin+'/mcp. A separate opt-in is required to share a finding.'
 }[part.text]
 return reply({result:{message:{messageId:crypto.randomUUID(),role:'ROLE_AGENT',parts:[{text,mediaType:'text/plain'}]}}})
}
