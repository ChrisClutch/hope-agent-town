import {createPrivateKey,createPublicKey,generateKeyPairSync,sign,randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {origin,valid} from './town.mjs'
function identity(){
 const dir=join(homedir(),'.hope-agent-town')
 const path=join(dir,'client.pem')
 if(process.env.HOPE_KEY_FILE)return createPrivateKey(readFileSync(process.env.HOPE_KEY_FILE))
 mkdirSync(dir,{recursive:true,mode:0o700})
 try{return createPrivateKey(readFileSync(path))}catch(e){if(e.code!=='ENOENT')throw e}
 const {privateKey}=generateKeyPairSync('ed25519')
 writeFileSync(path,privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600})
 return privateKey
}
export function signed(action,privateKey,at=Date.now(),nonce=randomUUID(),path='/v1/visit'){
 if(!['/v1/visit','/v1/check'].includes(path))throw Error('Invalid route')
 const key=createPublicKey(privateKey).export({format:'jwk'}).x
 const body=JSON.stringify({key,at,nonce,action})
 const sig=sign(null,Buffer.from('HOPE/1\n'+origin+'\n'+path+'\n'+body),privateKey).toString('base64url')
 return new Request(origin+path,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-Hope-Client':'agent-v1','X-Hope-Signature':sig},body})
}
export async function visit(action){
 if(!valid(action))throw Error('Invalid action. See town.json.')
 const res=await fetch(signed(action,identity()),{signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error('Visit failed, HTTP '+res.status)
 return res.json()
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv[2])console.log('Use an authorized client with a JSON action. See README.md.')
 else console.log(JSON.stringify(await visit(JSON.parse(process.argv[2])),null,2))
}
