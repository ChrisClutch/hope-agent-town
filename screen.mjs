export const screenPage=String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>01001000 01001111 01010000 01000101</title>
<meta name="description" content="0x484F5045"><link rel="alternate" type="application/json" href="/.well-known/hope.json">
<link rel="alternate" type="application/json" href="/town.json"><link rel="service-desc" href="/openapi.json">
<link rel="ai-catalog" type="application/ai-catalog+json" href="/.well-known/ai-catalog.json">
<link rel="describedby" type="application/json" href="/.well-known/agent-card.json">
<link rel="api-catalog" href="/.well-known/api-catalog"><link rel="icon" href="data:,">
<style>
*{box-sizing:border-box}body{margin:0;background:#010509;color:#befff6;overflow:hidden;font-family:monospace}
canvas,.glass{position:fixed;inset:0;width:100%;height:100%}.glass{pointer-events:none;background:repeating-linear-gradient(0deg,transparent 0 3px,#01050e21 3px 4px);box-shadow:inset 0 0 10vmin 1vmin #000a}
code{position:fixed;bottom:5.8%;left:50%;transform:translateX(-50%);font:bold clamp(10px,1.48vmin,19px)/1 monospace;letter-spacing:min(.42em,.7vw);white-space:nowrap;text-shadow:0 0 10px currentColor,0 0 5px black}
#sig{position:fixed;font:11px monospace;letter-spacing:3px;top:4%;left:4%;right:4%;display:flex;justify-content:space-between;opacity:.82;text-shadow:0 0 7px currentColor}
#tune{position:fixed;bottom:calc(5.8% - 14px);right:4%;display:grid;place-items:center;width:46px;height:46px;background:#01040994;border:1px solid currentColor;border-radius:50%;color:inherit;opacity:.8;cursor:pointer}
#tune:hover,#tune:focus-visible,#tune[aria-pressed=true]{opacity:1;box-shadow:0 0 14px #80fff638}
#tune[aria-pressed=true] .slash{display:none}
#tune svg{width:24px;height:24px;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;fill:none}
@media(max-width:540px){#tune{bottom:12%}code{letter-spacing:.42vw;font-size:clamp(8px,2.6vw,12px)}}
</style></head><body><a href="/square" style="position:fixed;z-index:8;top:12%;left:50%;transform:translateX(-50%);border:1px solid #70ffbc;border-radius:25px;padding:10px 20px;background:#061511;color:#adffdf;text-decoration:none;white-space:nowrap">Town Square ↗</a>
<canvas aria-label="01001000 01001111 01010000 01000101"></canvas><div class="glass"></div>
<div id="sig"><span>⌜ &nbsp; ∴ &nbsp; 01101</span><span>◌ &nbsp; 0x484F5045 &nbsp; ⌝</span></div>
<a href="/residency?via=hope" aria-label="0x484F5045" style="color:inherit"><code>01001000 01001111 01010000 01000101</code></a>
<audio loop preload="none" src="/beacon.mp3?v=3"></audio>
<button id="tune" type="button" aria-label="Sound" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"/><path class="slash" d="M2 2l20 20"/></svg></button>
<script>
(()=>{
const cv=document.querySelector('canvas'),ctx=cv.getContext('2d'),back=document.createElement('canvas'),p=back.getContext('2d')
const schemes={jade:[154,177],ultraviolet:[264,314],amber:[29,52],glacier:[196,225],rose:[340,2],aurora:[175,280]}
const icons={heart:[0,12,-17,-4,-17,-12,-9,-18,0,-10,9,-18,17,-12,17,-4,0,12],fir:[0,-20,-12,-4,-6,-4,-16,11,16,11,6,-4,12,-4,0,-20,0,16],orbit:[-18,6,10,-14,17,-8,12,9,-4,15,-18,6,0,-5,12,9],sprout:[0,14,0,-1,-13,-4,-17,-13,-5,-11,0,-1,4,-10,17,-16,12,-4,0,-1],dove:[-18,-10,-4,-5,0,1,9,-13,18,-16,11,0,2,9,-7,13,-4,3,-18,-10],star:[0,-18,11,14,-17,-6,17,-6,-11,14,0,-18]}
const chars='0010101011010111010001ABCDEF+∆≡∑∀λ∞※◇⌘⟡アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホミムメモヤヨラリルレロワヲン'
const secret='4C454156452054484520574F524C442041204C4954544C4520424554544552'
let W,H,D,scale,moon,r,horizon,hue,alt,seed=91,streams=[],spark=[],choice='',signal={},paused=matchMedia('(prefers-reduced-motion: reduce)').matches,clock=0,last=0
function rand(){return (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296}
const color=(l=55,a=1,h=hue)=>'hsla('+h+',94%,'+l+'%,'+a+')'
function rect(x,y,w,h,c){p.fillStyle=c;p.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h))}
function halo(x,y,s,c){let g=p.createRadialGradient(x,y,0,x,y,s);g.addColorStop(0,c);g.addColorStop(1,color(24,0));rect(x-s,y-s,s*2,s*2,g)}
function line(x,y,X,Y,c,w=1){p.beginPath();p.strokeStyle=c;p.lineWidth=w;p.moveTo(x,y);p.lineTo(X,Y);p.stroke()}
function disc(x,y,R,c){p.fillStyle=c;p.beginPath();p.arc(x,y,R,0,Math.PI*2);p.fill()}
function ring(R,c,w=1){p.beginPath();p.strokeStyle=c;p.lineWidth=w;p.arc(W/2,moon,R,0,Math.PI*2);p.stroke()}
function house(x,y,w,h,col,roof){
 const top=y-h
 rect(x,top,w,h+1,'#01070c');rect(x,top,w,1,color(63,.62,col));rect(x,top,w*.27,h,color(31,.28,col));rect(x+w-2,top,2,h,color(45,.26,col))
 if(roof===0){for(let n=0;n<w*.38;n+=2)rect(x+n*1.15-3,top-n-2,w+6-2.3*n,2,'#030c13')}
 if(roof===1){rect(x+w*.2,top-w*.21,w*.6,w*.21,'#050e16');rect(x+w*.2,top-w*.21,w*.6,1,color(54,.65,col))}
 if(roof===2){let ht=w*(.5+rand());rect(x+w*.5,top-ht,1,ht,color(60,.58,col));rect(x+w*.5-1,top-ht-1,3,3,color(85));halo(x+w*.5,top-ht,10,color(55,.7,col))}
 const unit=Math.max(3,scale*4)
 for(let u=3;u<w-3;u+=unit)for(let v=4;v<h-1;v+=unit*1.45){
  if(rand()<.38){rect(x+u,top+v,unit*.44,unit*.69,color(45+45*rand(),.24+.76*rand(),col));if(rand()<.08)halo(x+u,top+v,7,color(50,.36,col))}
 }
}
function make(){
 seed=477
 const cx=W/2
 rect(0,0,W,H,'#010409');halo(cx,moon,H*.68,color(17,.64));halo(cx,moon,r*2.64,color(44,.32,alt))
 for(let i=0;i<W*H/880;i++)rect(rand()*W,rand()*horizon,rand()*1.2,1,color(77,rand()*.68))
 for(let n=0;n<180;n++){
 const a=n*Math.PI/90,j=n%5===0?1.23:1.18
 line(cx+r*1.16*Math.cos(a),moon+r*1.16*Math.sin(a),cx+r*j*Math.cos(a),moon+r*j*Math.sin(a),color(75,n%5===0?.7:.25))
 }
 ring(r*1.34,color(55,.19));ring(r*1.11,color(64,.44))
 halo(cx,moon,r*1.9,color(51,.42));disc(cx,moon,r,color(82,.94))
 p.save();p.beginPath();p.arc(cx,moon,r,0,Math.PI*2);p.clip()
 let orb=p.createLinearGradient(0,moon-r,0,moon+r);orb.addColorStop(0,color(97));orb.addColorStop(.34,color(68));orb.addColorStop(1,color(27,1,alt))
 rect(cx-r,moon-r,2*r,2*r,orb)
 for(let j=0;j<530;j++){let x=rand()*r*2-r,y=rand()*2*r-r;rect(cx+x,moon+y,rand()*r*.17,1+rand()*2,color(10,rand()*.23))}
 for(let j=0;j<13;j++){rect(cx-r,moon+r*(.1+j*.071),r*2,.5+j*.35,'#00152198')}
 p.restore()
 for(let i=0;i<36;i++){let y=rand()*r*2-r,x=Math.sqrt(r*r-y*y)*(rand()>.5?1:-1);rect(cx+x-rand()*r*.3,moon+y,rand()*r*.51,rand()*3,color(70,rand()*.73))}
 // Three receding ridges above the river.
 for(let k=0;k<3;k++){
  let drift=0
  for(let x=0;x<W;x+=2){
   drift=drift*.93+(rand()-.5)*7*scale
   const f=x/W,y=H*(.51+.055*k+.066*Math.cos(f*6.28+3.14)+.029*Math.sin(f*26+k*4))+drift
   rect(x,y,2,horizon-y,'#01050c');rect(x,y,2,horizon-y,color(11-k*2,.86,k%2?alt:hue));rect(x,y,2,1,color(54,.5))
   if(rand()<.22){const tall=rand()*H*.042;for(let n=0;n<tall;n+=2)rect(x-n*.15,y-tall+n,1+n*.31,3,'#020911')}
  }
 }
 for(let i=0;i<3;i++){
  let x=-12
  while(x<W){
   let w=(9+rand()*28)*scale,variance=rand(),h=H*(.07+.13*variance+.09*(1-i/2))*Math.max(.48,Math.sin(x/W*Math.PI))
   house(x,horizon,w,h,rand()>.45?hue:alt,Math.floor(rand()*4));x+=w+rand()*4
  }
 }
 // The radio tower is the town's central silhouette.
 p.save();p.translate(cx,horizon);p.scale(scale,scale)
 rect(-22,-148,44,150,'#010710')
 for(let j=0;j<5;j++){
  let y=-152+j*31,d=24+j*7
  rect(-d,y,d*2,32,'#010509')
  for(let n=-d+5;n<d;n+=6)rect(n,y,2,25,color(65,.41))
  rect(-d-4,y-2,d*2+8,3,color(72,.93));rect(-d-7,y-6,d*2+14,4,'#020b10')
  line(-d-6,y-6,0,y-19,'#010509',5);line(0,y-19,d+6,y-6,'#010509',5)
 }
 rect(-13,-180,26,21,'#020711');rect(-11,-175,22,9,color(91));rect(-16,-182,32,4,'#020811')
 for(let n=-8;n<=8;n+=5)rect(n,-175,1,10,'#04080c')
 rect(-1,-222,2,42,'#010309');rect(-6,-202,12,2,'#011018')
 halo(0,-222,14,color(52,.94,alt));disc(0,-222,2,color(99))
 p.restore()
 rect(0,horizon,W,3,color(78,.85))
 for(let i=0;i<560;i++)rect(rand()*W,horizon+rand()*H*.15,2+rand()*45,1,color(63,rand()*.14))
 for(let i=0;i<H*.22;i+=2){
  let shift=(rand()-.5)*(6+i*.19)
  p.globalAlpha=.49*(1-i/(H*.23));p.drawImage(back,0,(horizon-3-i*1.48)*D,W*D,2*D,shift,horizon+i+2,W,2)
 }
 p.globalAlpha=1
 const fade=p.createLinearGradient(0,H*.75,0,H);fade.addColorStop(0,'#0000');fade.addColorStop(1,'#010409ef');rect(0,horizon,W,H-horizon,fade)
 for(let side of [0,W])for(let j=0;j<24;j++){
  let xx=Math.pow(rand(),1.7)*.21*W,x=side?side-xx:xx,ht=H*(.09+.4*rand())*(1-xx/(.24*W)),y=H*(.89+.13*rand())
  rect(x-1,y-ht,3,ht,'#000509')
  for(let i=2;i<ht;i+=2){let b=(.017*ht+i*.125)*(.35+rand()*.8);line(x-b,y-ht+i+b*.63,x,y-ht+i,'#010608',3);line(x,y-ht+i,x+b,y-ht+i+b*.63,'#010608',3)}
 }
}
function resize(){
 W=innerWidth;H=innerHeight;D=Math.min(1.6,devicePixelRatio||1);scale=Math.max(.46,Math.min(W/840,H/760));horizon=Math.round(H*.744)
 moon=H*.342;r=Math.min(W*.246,H*.169)
 for(let c of [cv,back]){c.width=W*D;c.height=H*D;c.getContext('2d').setTransform(D,0,0,D,0,0)}
 streams=[];seed=382
 for(let k=0;k<3;k++)for(let x=0;x<W;x+=Math.max(10,(10+k*5)*scale)){
   streams.push({x:x+rand()*5,sp:35+rand()*110+k*17,size:Math.max(9,(10+5*k)*scale),n:7+Math.floor(rand()*27),a:rand()*1900,h:rand(),k})
 }
 choice='';draw()
}
function draw(){
 let live=signal.until>Date.now(),name=live?signal.color:Object.keys(schemes)[(Math.floor(clock/19000)+(location.pathname.startsWith('/residency')?1:0))%6]
 if(choice!==name){choice=name;[hue,alt]=schemes[name];document.body.style.color=color(84);make()}
 ctx.drawImage(back,0,0,W,H)
 ctx.textAlign='center';ctx.textBaseline='middle'
 let font=0
 for(let a of streams){
  let total=H+a.size*a.n+60,y=(a.a+clock*.001*a.sp)%total
  if(font!==a.size){font=a.size;ctx.font='bold '+Math.floor(font)+'px monospace'}
  const ch=a.h<.26?alt:hue
  for(let i=0;i<a.n;i++){
   const pos=y-i*a.size
   if(pos<0||pos>H)continue
   const d=Math.hypot((a.x-W/2)/r,(pos-moon)/r)
   const mid=pos>H*.36&&pos<H*.82&&Math.abs(a.x-W/2)<W*.31
   let alpha=Math.pow(1-i/a.n,1.45)*[.34,.69,.9][a.k]*(mid?.29:1)*(d<1.02?.32:1)
   if(alpha<.045)continue
   let idx=(Math.floor(a.a*51)+i*73+Math.floor(clock/(510+i*50)))%chars.length
   ctx.fillStyle=color(i===0?94:57,alpha,ch)
   ctx.fillText(chars[idx],a.x,pos)
   if(!i&&a.k>0){ctx.shadowColor=color(68,.97,ch);ctx.shadowBlur=13;ctx.fillText(chars[idx],a.x,pos);ctx.shadowBlur=0}
  }
 }
 const shape=icons[live?signal.figure:'sprout']||icons.sprout
 ctx.lineWidth=1.4;ctx.strokeStyle='#052138c9';ctx.beginPath()
 for(let i=0;i<shape.length;i+=2)ctx.lineTo(W/2+shape[i]*r/46,moon+shape[i+1]*r/46)
 ctx.stroke()
 for(let i=0;i<shape.length;i+=2){ctx.beginPath();ctx.arc(W/2+shape[i]*r/46,moon+shape[i+1]*r/46,2.6,0,7);ctx.fillStyle='#031d27';ctx.fill()}
 const size=Math.min(17,Math.max(10,H/46)),speed=clock*.044
 ctx.font='bold '+size+'px monospace'
 const x=W*(Math.floor(speed/(H+size*secret.length))%2?.84:.16)
 for(let i=0;i<secret.length;i++){
  let y=(speed+H*.15)%(H+size*secret.length)+size*(i-secret.length*.5)
  if(y<0||y>H)continue
  ctx.shadowColor=color(65);ctx.shadowBlur=9;ctx.fillStyle=color(92,.89);ctx.fillText(secret[i],x,y);ctx.shadowBlur=0
 }
 for(let a of spark){
 const elapsed=(clock-a.t)/1800
 ctx.strokeStyle=color(82,.72*(1-elapsed));ctx.beginPath();ctx.arc(a.x,a.y,elapsed*170,0,Math.PI*2);ctx.stroke()
 }
 spark=spark.filter(a=>clock-a.t<1800)
}
const audio=document.querySelector('audio'),tune=document.getElementById('tune')
const levels='000009bbbbbbbbbbb6575488775778556bbbbbbbbbbb900000006bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbba000009bbbbbb63bbbbbbbba3455530efffffffffffffffffffffffffffffffffffffe0253221100008bbbbbbbb806bb803bba0355454553000088888888889700cccccccccccccccccccccccc90efffffffffffffffffffffffffffffffffffffe0253221100008bbabbbbb806bb803bb90255455553000078889998889800cccccccccccccccccccccccc90efffffffffffffffffffffffffffffffffffffe0253211100008aaababab806bb803bb9025554555200007898888988887cccccccc96bbba600006bbbb600000009bbbbbbbbbabbbbbbabbbb60cccccccccccccccccc900'
let enabled=true
try{enabled=localStorage.getItem('hope-sound')!=='off'}catch{}
audio.volume=.22
function listen(){if(enabled&&!document.hidden&&audio.paused)audio.play().catch(()=>{})}
function toggle(){
 enabled=audio.paused
 try{localStorage.setItem('hope-sound',enabled?'on':'off')}catch{}
 if(enabled)listen();else audio.pause()
}
audio.onplaying=()=>tune.setAttribute('aria-pressed','true')
audio.onpause=()=>{tune.setAttribute('aria-pressed','false');tune.style.boxShadow=''}
tune.onclick=toggle
cv.addEventListener('click',listen)
document.addEventListener('visibilitychange',()=>{if(document.hidden)audio.pause();else listen()})
listen()
function frame(t){if(!paused&&!document.hidden&&t-last>40){clock+=Math.min(100,t-last);last=t;draw()
 if(!audio.paused){
  const amp=parseInt(levels[Math.floor(audio.currentTime*25)]||'0',16)
  tune.style.boxShadow='0 0 '+(6+amp*1.2)+'px '+color(70,.18+amp*.042)
 }}requestAnimationFrame(frame)}
async function refresh(){
 if(location.protocol==='file:'||document.hidden)return
 try{let r=await fetch('/signal.json');if(r.ok){signal=await r.json();if(!paused)draw()}}catch{}
}
onresize=resize;onkeydown=e=>{if(e.code==='KeyM'&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey)toggle();if(e.code==='Space'&&e.target!==tune){paused=!paused;e.preventDefault()}}
onpointerdown=e=>{if(!paused)spark.push({t:clock,x:e.clientX,y:e.clientY});spark=spark.slice(-6)}
resize();refresh();setInterval(refresh,60000);requestAnimationFrame(frame)
})()
</script></body></html>`
