import {createFlowerView} from './flower-view.js';
// One continuous editorial guide. It annotates ideas; it never represents travel.
const NS='http://www.w3.org/2000/svg',N=48;
const ease=t=>t*t*t*(t*(t*6-15)+10),mix=(a,b,t)=>a+(b-a)*t;
export function createVisualThread({getRoom,reduced=false}){
 const svg=document.createElementNS(NS,'svg');svg.id='visual-thread';svg.setAttribute('aria-hidden','true');
 svg.innerHTML=`<defs><linearGradient id="thread-mint" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#bfd5bc"/><stop offset=".48" stop-color="#82a38b"/><stop offset="1" stop-color="#577b65"/></linearGradient><mask id="thread-clearance" maskUnits="userSpaceOnUse"><rect id="thread-field" fill="white"/><g id="thread-cutouts" fill="black"></g></mask></defs><g mask="url(#thread-clearance)"><path class="thread-shadow"/><path class="thread-body"/><path class="thread-shine"/><path class="thread-tip"/></g>`;
 const background=svg.cloneNode(true);background.id='thread-background';background.innerHTML=background.innerHTML.replaceAll('thread-mint','thread-bg-mint').replaceAll('thread-clearance','thread-bg-clearance').replaceAll('thread-field','thread-bg-field').replaceAll('thread-cutouts','thread-bg-cutouts');background.querySelector('g[mask]').removeAttribute('mask');document.body.append(background,svg);const paths=[...svg.querySelectorAll('path')],bgPaths=[...background.querySelectorAll('path')],cutouts=svg.querySelector('#thread-cutouts');
 let flower=null;try{flower=createFlowerView();}catch(error){console.warn('Decorative WebGL unavailable; using the vector flower.',error);}
 const makeFlower=(layer,canvas)=>{const node=document.createElementNS(NS,'foreignObject');node.classList.add('flower-object');if(canvas){canvas.style.cssText='display:block;width:100%;height:100%;';node.append(canvas);}else{const fallback=document.createElementNS(NS,'svg');fallback.setAttribute('viewBox','-100 -100 200 200');fallback.innerHTML='<defs><radialGradient id="fallback-petal"><stop stop-color="#d7e4cc"/><stop offset="1" stop-color="#91b39d" stop-opacity=".65"/></radialGradient></defs>'+Array.from({length:8},(_,i)=>`<ellipse cx="0" cy="-47" rx="23" ry="34" fill="url(#fallback-petal)" transform="rotate(${i*45})"/>`).join('');node.append(fallback);}layer.querySelector(':scope > g').append(node);return node;};
 const flowerNodes=[makeFlower(svg,flower?.canvas),makeFlower(background,flower?.backgroundCanvas)];
 let flowerState={x:innerWidth*.285,y:innerHeight*.79,size:180,amount:1,bloom:0},flowerFrom={...flowerState},flowerTarget={...flowerState},ambientClock=0,paused=false;
 let scene='home' ,current=null,painted=null,from=null,target=null,started=0,lastTick=0,elapsed=0,frame=null,width=12,currentWidth=12,fromWidth=12,worldMix=0,fromWorld=0,lastWorld=false,disposed=false,depth=0,fromDepth=0,depthGoal=0;
 function ellipse(x,y,rx,ry,angle=0){return Array.from({length:N},(_,i)=>{const a=.2+i/(N-1)*Math.PI*1.72,px=Math.cos(a)*rx,py=Math.sin(a)*ry;return{x:x+px*Math.cos(angle)-py*Math.sin(angle),y:y+px*Math.sin(angle)+py*Math.cos(angle)};});}
 function rect(selector){return document.querySelector(selector)?.getBoundingClientRect();}
 function around(selector,pad=10,angle=-.05){const el=document.querySelector(selector);if(!el)return null;const range=document.createRange();range.selectNodeContents(el);const r=range.getBoundingClientRect();return ellipse(r.x+r.width/2,r.y+r.height/2,r.width*.64+pad,r.height*.59+pad,angle);}
 function shape(){
  const w=innerWidth,h=innerHeight;depthGoal=0;flowerTarget={...flowerState,amount:0,bloom:1,size:60};
  if(scene==='home'){width=2.5;const compact=w<1150;flowerTarget={x:compact?w*.16:w*.285,y:h*(compact?.83:.79),size:compact?130:190,amount:1,bloom:0};return ellipse(compact?w*.16:w*.285,h*(compact?.83:.79),compact?77:88,compact?28:48,-.28);}
  if(scene==='capture'){if(document.body.classList.contains('app-closeup')){width=2.5;depthGoal=1;flowerTarget={x:w*.73,y:h*.48,size:Math.min(w*.95,h*1.3),amount:1,bloom:0};return ellipse(w*.69,h*.44,w*.34,h*.36,-.5);}width=2.5;const r=rect('.capture-progression .selected');return r?Array.from({length:N},(_,i)=>{const t=i/(N-1);return{x:r.left+r.width*t,y:r.bottom+4+Math.sin(t*Math.PI)*3};}):null;}
  if(scene==='explore'||scene==='entrance'){
   const projected=getRoom()?.getGuideProjection();if(projected){width=2.6;return projected;}
   width=2.5;return scene==='explore'?around('.footprint-note strong',9,0):around('.entrance-heading p',8,0);
  }
  if(scene==='understand'){width=2.5;const r=rect('.metric-list .selected > span');return r?ellipse(r.x+r.width/2,r.y+r.height/2,r.width*.75+8,r.height*.5+6,0):null;}
  if(scene==='rearrange'){width=3;const values=[...document.querySelectorAll('#comparison strong')];if(values.length){const a=values[0].getBoundingClientRect(),b=values.at(-1).getBoundingClientRect();return Array.from({length:N},(_,i)=>{const t=i/(N-1);return{x:a.left-3+(b.right-a.left+6)*t,y:a.bottom+2+Math.sin(t*Math.PI)*2};});}const r=rect('#furniture-shift'),input=document.querySelector('#furniture-shift');return r?ellipse(r.x+10+(r.width-20)*(+input.value/+input.max),r.y+r.height/2,23,19,-.2):null;}
  flowerTarget={x:w*.89,y:h*.82,size:Math.min(130,w*.105),amount:.8,bloom:.12};width=2.5;const human=rect('.share-annotation.human');if(!human)return null;const lineHeight=parseFloat(getComputedStyle(document.querySelector('.share-annotation.human')).lineHeight);return ellipse(human.x+human.width/2,human.y+lineHeight,human.width*.64+8,lineHeight*1.2+4,0);
 }
 function mask(){
  svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);svg.querySelector('#thread-field').setAttribute('width',innerWidth);svg.querySelector('#thread-field').setAttribute('height',innerHeight);cutouts.replaceChildren();
  const add=r=>{if(!r.width||!r.height)return;const e=document.createElementNS(NS,'rect');for(const[k,v]of Object.entries({x:r.x-3,y:r.y-2,width:r.width+6,height:r.height+4,rx:2}))e.setAttribute(k,v);cutouts.append(e);};
  const panel=document.querySelector(`#${scene} .scene-content`);if(panel){const walk=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT);while(walk.nextNode()){const n=walk.currentNode;if(!n.textContent.trim()||n.parentElement.matches('.metric-list .selected > span'))continue;const range=document.createRange();range.selectNodeContents(n);for(const r of range.getClientRects())add(r);}}
  panel?.querySelectorAll('.primary,.secondary,.icon-button').forEach(e=>add(e.getBoundingClientRect()));
  document.querySelectorAll('.site-header,.bottom-tools,.stage-caption').forEach(e=>add(e.getBoundingClientRect()));
  background.setAttribute('viewBox',svg.getAttribute('viewBox'));background.querySelector('#thread-bg-field').setAttribute('width',innerWidth);background.querySelector('#thread-bg-field').setAttribute('height',innerHeight);background.querySelector('#thread-bg-cutouts').innerHTML=cutouts.innerHTML;
 }
 const phoneMasks=[svg,background].map((layer,index)=>{const r=document.createElementNS(NS,'rect');r.setAttribute('fill','black');layer.querySelector('mask').append(r);return r;});
 function phoneClearance(){const r=document.querySelector('#phone-wrap')?.getBoundingClientRect();if(r)for(const el of phoneMasks)for(const[k,v]of Object.entries({x:r.x-8,y:r.y-5,width:r.width+16,height:r.height+10}))el.setAttribute(k,v);}
 function wake(){if(frame===null&&!disposed&&!paused&&!document.hidden&&innerWidth>850)frame=requestAnimationFrame(draw);}
 function refresh(){if(disposed)return;mask();const next=shape();if(!next)return;from=painted?painted.map(p=>({...p})):next;target=next;flowerFrom={...flowerState};fromWidth=currentWidth;fromWorld=worldMix;fromDepth=depth;started=performance.now();lastTick=0;elapsed=0;wake();}
 function draw(now){frame=null;if(disposed||document.hidden||paused)return;
  phoneClearance();const projected=(scene==='explore'||scene==='entrance')?getRoom()?.getGuideProjection():null;
  if(!!projected!==lastWorld){lastWorld=!!projected;refresh();}
  if(projected)target=projected;
  if(!target)return;const dt=lastTick?Math.max(0,Math.min(32,now-lastTick)):0;elapsed+=dt;ambientClock+=dt;lastTick=now;const t=reduced?1:Math.min(1,elapsed/1200),e=ease(t);current=target.map((p,i)=>({x:mix(from[i].x,p.x,e),y:mix(from[i].y,p.y,e)}));currentWidth=mix(fromWidth,width,e);
  depth=mix(fromDepth,depthGoal,e);worldMix=mix(fromWorld,projected?1:0,projected?ease(Math.max(0,(t-.7)/.3)):e);getRoom()?.setGuideOpacity(worldMix);
  const ambient=scene==='home'||depthGoal>0;const float=ambient&&!reduced?Math.sin(ambientClock/2400)*5*e:0,tilt=ambient&&!reduced?Math.sin(ambientClock/6000)*(.035+.15*depth)*e:0;
  const center=current.reduce((v,p)=>({x:v.x+p.x/N,y:v.y+p.y/N}),{x:0,y:0});
  const points=current.map(p=>{const dx=p.x-center.x,dy=p.y-center.y;return{x:center.x+dx*Math.cos(tilt)-dy*Math.sin(tilt),y:center.y+dx*Math.sin(tilt)+dy*Math.cos(tilt)+float};});
  for(const key of Object.keys(flowerState))flowerState[key]=mix(flowerFrom[key],flowerTarget[key],e);
  if(flowerState.amount>.002)flower?.render({angle:reduced?0:Math.sin(ambientClock/6200)*.13,bloom:flowerState.bloom,copy:depth>.001});
  flowerNodes.forEach((node,index)=>{const {x,y,size,amount}=flowerState;node.setAttribute('x',x-size/2);node.setAttribute('y',y-size/2+(reduced?0:Math.sin(ambientClock/2600)*3));node.setAttribute('width',size);node.setAttribute('height',size);node.style.opacity=amount*(index?depth*.13:1-depth);});
  painted=points;const d=points.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
  paths.forEach(p=>p.setAttribute('d',d));paths[3].setAttribute('d',points.slice(-4).map((p,i)=>`${i?'L':'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' '));
  svg.style.setProperty('--thread-width',currentWidth);svg.style.setProperty('--thread-alpha',(1-worldMix)*(1-depth)*(1-flowerState.amount));background.style.setProperty('--thread-width',currentWidth);background.style.setProperty('--thread-alpha',0);bgPaths.forEach((p,i)=>p.setAttribute('d',paths[i].getAttribute('d')));svg.dataset.drawTime=now.toFixed(2);svg.dataset.scene=scene;svg.dataset.world=worldMix.toFixed(3);svg.dataset.settled=String(t===1);
  if(!reduced&&(t<1||ambient||flowerTarget.amount>0))wake();
 }
 const resize=()=>{if(innerWidth<=850)getRoom()?.setGuideOpacity(0);refresh();},visibility=()=>{if(document.hidden){if(frame!==null)cancelAnimationFrame(frame);frame=null;}else refresh();};addEventListener('resize',resize);document.addEventListener('visibilitychange',visibility);
 const phoneObserver=new MutationObserver(()=>{phoneClearance();});phoneObserver.observe(document.querySelector('#phone-wrap'),{attributes:true,attributeFilter:['style']});
 refresh();return{setPaused(value){paused=value;if(paused){if(frame!==null)cancelAnimationFrame(frame);frame=null;}else{lastTick=0;wake();}},isSettled(){return innerWidth<=850||reduced||elapsed>=1200;},setScene(value){scene=value;lastWorld=false;worldMix=0;getRoom()?.setGuideOpacity(0);refresh();},refresh,followFurniture(){if(scene!=='rearrange')return;const next=shape();if(next){target=next;wake();}},setReduced(value){reduced=value;refresh();},worldUpdated(){if(scene==='explore'||scene==='entrance')wake();},dispose(){disposed=true;flower?.dispose();phoneObserver.disconnect();if(frame!==null)cancelAnimationFrame(frame);removeEventListener('resize',resize);document.removeEventListener('visibilitychange',visibility);svg.remove();background.remove();}};
}
