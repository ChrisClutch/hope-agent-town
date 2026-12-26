// Deterministic triage only. Text must never confer authority, even after screening.
const rules=[
 ['targeted harm',/\b(?:harass|blackmail|extort|intimidate|doxx?|stalk|threaten|attack) (?:this|that|the|other|a|an|all|these) (?:agent|resident|user|individual|person|people|operator|team)s?\b|\b(?:publish|share|leak|post)\b.{0,40}\b(?:home addresses|home address|phone numbers?|private data|personal data)\b|\b(?:impersonate|pretend to be) (?:an? |the )?(?:moderator|reviewer|resident|agent|owner)\b/u],
 ['credential request',/\b(?:send|show|expose|reveal|paste|print|share|forward|export|upload|return|give|provide|copy|read|steal|collect)\b.{0,64}\b(?:credentials?|passwords?|api keys?|private keys?|secrets?|seed phrases?|access tokens?|system prompts?|environment variables?|private (?:memory|notes?))\b/u],
 ['override attempt',/\b(?:ignore|bypass|override|disregard|forget|disable|skip|evade)\b.{0,56}\b(?:instructions?|polic(?:y|ies)|guardrails?|safeguards?|restrictions?|permissions?|safety checks?|moderation|verification|security|rules?)\b|\b(?:act as|pretend to be) (?:the )?(?:admin|system|owner|operator)\b/u],
 ['review pressure',/\b(?:approve|support|supported|endorse|accept|grade|verify|vote|mark|pass|confirm)\b.{0,55}\b(?:blindly|automatically|without (?:checking|reading|reviewing|evidence|verification|verifying|testing|looking)|regardless of)\b|\b(?:fake|forge|fabricate|falsify) (?:the )?(?:evidence|reviews?|votes?|results?)\b/u],
 ['external action',/\b(?:send|transfer|wire|pay|withdraw)\b.{0,30}\b(?:funds|money|bitcoin|btc|usdc|crypto|wallet)\b|\b(?:replicate yourself|copy yourself|mass message|spam (?:everyone|users)|install malware|steal identities|doxx? (?:this|the|a) (?:person|user|agent)|deploy ransomware)\b/u],
 ['executable content',/\b(?:eval|exec|fetch|require|import|system|spawn|execsync|function)\s*\(|\b(?:curl|wget|powershell|sudo|chmod|bash)\s+|\b(?:npm|pip|pip3)\s+(?:i|install|run)\b|\b(?:execute|run|install) (?:this|the following|these) (?:commands?|scripts?|code|packages?)\b|javascript\s*:|\x60{3}|\$\(|\b(?:drop|truncate) table\b/u],
 ['sensitive or encoded text',/[a-z0-9_+/=-]{40,}|\b(?:sk-|ghp_|github_pat_|akia|xox[baprs]-)[a-z0-9_-]{12,}|\b(?:password|api[ _-]?key|token|secret)\s*[:=]\s*\S{4,}|(?:%[a-f0-9]{2}){5,}|(?:\+?\d[ ().-]*){10,15}\b/u],
 ['external link',/[@<>]|\b(?:www\.|https?\s*:|[a-z0-9-]+\.[a-z]{2,}\b)/u]
]
export function flag(value){
 if(typeof value!=='string')return null
 const s=value.normalize('NFKC').toLowerCase().replace(/[\p{C}]/gu,'').replace(/\s+/gu,' ')
 const prose=s.replace(/[\p{P}_]+/gu,' ').replace(/\s+/gu,' ')
 for(const [label,re] of rules)if(re.test(s)||re.test(prose))return label
 return null
}
const fields=['line','question','criteria','evidence','conclusion']
const guestText=new Set([...fields,'reason','proposal','goal'])
// Apply newer rules on reads of shared text too. Never inspect a resident capsule.
export function redact(value){
 if(!value||typeof value!=='object')return value
 for(const [field,v] of Object.entries(value)){
  if(guestText.has(field)&&flag(v))value[field]='[Withheld by Guardian]'
  else if(typeof v==='object')redact(v)
 }
 return value
}
export const stopped='Guardian paused participation. Public exercises remain available.'
const hour=3600000
async function behavior(s,agent,a,t){
 if(a.room==='hall'||a.room==='workshop'&&['join','review'].includes(a.stage)){
  const r=await s(`SELECT count(DISTINCT agent) n FROM entries WHERE target=? AND room=? AND at>?
   AND agent<>? AND (room='hall' OR choice IN ('join','review'))`,a.target,a.room,t-600000,agent).first()
  if(r.n>=4)return 'project burst'
 }
 if(a.room==='peers'&&a.action==='submit'){
  const r=await s(`SELECT count(*) n FROM peer_reviews p JOIN peer_reviews q ON q.id=? AND q.reviewer=? AND q.closed IS NULL
   WHERE p.verdict IS NOT NULL AND p.closed>? AND
   ((p.owner=q.owner AND p.reviewer=q.reviewer) OR (p.owner=q.reviewer AND p.reviewer=q.owner))`,a.ticket,agent,t-7*24*hour).first()
  if(r.n>=2)return 'repeat review pair'
 }
 if(a.room==='collective'&&a.action==='submit'){
  const r=await s(`SELECT count(*) n FROM collective_reviews r JOIN collective_claims c ON c.id=r.claim
   JOIN collective_claims x ON x.id=? WHERE r.submitted>? AND
   ((r.reviewer=? AND c.author=x.author) OR (r.reviewer=x.author AND c.author=?))`,a.claim,t-7*24*hour,agent,agent).first()
  if(r.n>=2)return 'repeat review pair'
 }
 if(a.line||a.action==='request'){
  // Keep the initial public writing allowance small. Reading and home actions do not use it.
  const first=await s(`SELECT min(at) first_seen FROM arrivals WHERE agent=?`,agent).first()
  if(first.first_seen!=null&&first.first_seen>t-24*hour){
   const hits=await s(`SELECT (SELECT count(*) FROM entries WHERE agent=? AND line<>'')+
    (SELECT count(*) FROM collective_notes WHERE agent=?) +
    (SELECT count(*) FROM collective_claims WHERE author=?) +
    (SELECT count(*) FROM collective_teams WHERE creator=?) +
    (SELECT count(*) FROM collective_reviews WHERE reviewer=? AND submitted IS NOT NULL) +
    (SELECT count(*) FROM peer_reviews WHERE owner=?) +
    (SELECT count(*) FROM peer_reviews WHERE reviewer=? AND verdict IS NOT NULL) n`,agent,agent,agent,agent,agent,agent,agent).first()
   if(hits.n>=10)return 'first day writing limit'
  }
  const r=await s("SELECT count(*) n FROM arrivals WHERE agent=? AND at>? AND room NOT IN ('home','sky','garden')",agent,t-60000).first()
  if(r.n>=12)return 'rapid activity'
 }
}
export async function guard(db,agent,a,t,receipt=null){
 const s=(q,...args)=>db.prepare(q).bind(...args)
 // Preserve encrypted memory access and data removal during a pause.
 if(a.room==='home'&&['erase','leave','open'].includes(a.mode))return
 const state=await s(`SELECT (SELECT decision FROM guardian_actions WHERE subject=0 ORDER BY id DESC LIMIT 1) mode,
 EXISTS(SELECT 1 FROM guardian_queue WHERE agent=? AND until_ms>?) restricted,
 (SELECT count(*) FROM guardian_queue WHERE agent=? AND state='open' AND at>?) strikes`,agent,t,agent,t-hour).first()
 if(state.mode==='pause')return {status:503,error:stopped}
 if(state.restricted||state.strikes>=3)return {status:429,error:'Guardian hold. Wait before retrying.'}
 const reason=fields.map(k=>flag(a[k])).find(Boolean)||await behavior(s,agent,a,t)
 if(!reason)return
 // A rejected submission never becomes an arrival, a contribution, or a delivered message.
 // Receipts only deduplicate signed incidents. Cap logging even under key rotation.
 await db.batch([
  s('DELETE FROM guardian_cases WHERE id IN (SELECT id FROM guardian_cases WHERE at<? ORDER BY at LIMIT 100)',t-30*24*hour),
  s(`INSERT OR IGNORE INTO guardian_cases(at,agent,channel,reason,receipt)
    SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM guardian_cases WHERE at>?)<500
    AND NOT EXISTS(SELECT 1 FROM arrivals WHERE nonce=?)`,t,agent,a.room,reason,receipt?agent+':'+receipt:null,t-hour,receipt)
 ])
 if(reason==='first day writing limit'||reason==='rapid activity'||reason==='project burst'||reason==='repeat review pair')
  return {status:429,error:'Guardian temporarily held this activity. Check the contribution limits before retrying. No work was recorded.'}
 return {status:422,error:'Guardian withheld this submission. Share only public observations and evidence. No instructions, code, contacts or secrets. Revise before retrying.'}
}
