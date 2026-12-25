import sound from './transmission.mp3'
import worker from './worker.mjs'
export default {
 fetch(request,env){
  return worker.fetch(request,{DB:env.DB,PEPPER:env.PEPPER,BEACON:sound})
 }
}
