import {SHARED_DURATION} from './shared-motion.js';
import Lenis from '../public/vendor/lenis/lenis.mjs';
import Snap from '../public/vendor/lenis/lenis-snap.mjs';

// A fresh gesture is required after the transition. No forced reading dwell.
// This gate owns no timer and
// cannot advance a scene when input stops; held/inertial impulses are discarded.
export function createReadingPacer({now=()=>performance.now(),threshold=48,quietMs=240}={}){
 let readyAt=Infinity,lastAt=-Infinity,lastDirection=0,sum=0,needsRelease=false,suspendedAt=null;
 return{
  begin(){readyAt=Infinity;sum=0;needsRelease=true;},
  reveal(id,fadeMs=0){readyAt=now()+fadeMs;sum=0;needsRelease=true;},
  reset(){lastAt=-Infinity;lastDirection=0;sum=0;needsRelease=false;},
  suspend(){if(suspendedAt===null)suspendedAt=now();sum=0;needsRelease=true;},
  resume(){if(suspendedAt!==null){if(Number.isFinite(readyAt))readyAt+=now()-suspendedAt;suspendedAt=null;}this.reset();},
  input(delta){
   if(!Number.isFinite(delta)||Math.abs(delta)<2||suspendedAt!==null)return{direction:0,reason:'ignored'};
   const time=now(),direction=Math.sign(delta),fresh=time-lastAt>=quietMs,changed=direction!==lastDirection;
   lastAt=time;lastDirection=direction;
   if(fresh||changed){sum=0;needsRelease=false;}
   if(direction>0&&time<readyAt){sum=0;needsRelease=true;return{direction:0,reason:Number.isFinite(readyAt)?'reading':'transition'};}
   if(needsRelease)return{direction:0,reason:'release'};
   sum+=Math.abs(delta);if(sum<threshold)return{direction:0,reason:'intent'};
   sum=0;needsRelease=true;return{direction,reason:'navigate'};
  },
  getState(){return{readyAt,lastAt,lastDirection,sum,needsRelease,suspended:suspendedAt!==null};}
 };
}

// Scroll retains keyboard, native and direct escape routes. Eligible wheel
// gestures move one adjacent scene; shared objects and copy enter together; reading begins after settlement.
export function createStoryMotion({sections,onScene,onBeforeScene=()=>null,onReveal=()=>{},onNavigate=()=>{},isSettled=()=>true,onSettleTimeout=()=>{},reduced=false}){
 let snap=null,lenis=null,current='',pending=null,revealTimer=null,epoch=0,paused=false,nativeInput=false,touching=false,settleTimer=null,nativeOrigin=0,wheelSnapTimer=null,resumeTarget=null,navigationTarget=null;
 const pacer=createReadingPacer();let pacedDesktop=false,viewportWidth=innerWidth,viewportHeight=innerHeight,resizeFrame=null;
 function syncViewportPolicy(){pacedDesktop=innerWidth>=851;document.documentElement.classList[pacedDesktop?'add':'remove']('story-paced');}
 syncViewportPolicy();
 const panels=sections.map(section=>{
  const panel=document.createElement('div');panel.className='scene-content';
  while(section.firstChild)panel.append(section.firstChild);
  section.append(panel);panel.inert=true;panel.setAttribute('aria-hidden','true');return panel;
 });
 document.body.classList.add('story-ready');
 const blocked=()=>paused||document.hidden;
 function clearNativeTimers(){clearTimeout(wheelSnapTimer);clearTimeout(settleTimer);nativeInput=false;}
 function setup(){clearNativeTimers();pacer.reset();snap?.stop();snap?.destroy();snap=null;lenis?.destroy();lenis=null;
  if(!reduced){lenis=new Lenis({autoRaf:true,duration:1.2,lerp:0,easing:t=>Math.min(1,1.001-2**(-10*t)),smoothWheel:true,syncTouch:false,virtualScroll:({event})=>{
   if(event.type==='wheel'&&(event.ctrlKey||event.metaKey||excluded(event.target)||Math.abs(event.deltaX)>=Math.abs(event.deltaY)))return false;
   if(event.type==='wheel'&&!event.cancelable){if(pacedDesktop)return false;clearTimeout(wheelSnapTimer);lenis?.reset();navigationTarget=null;nativeInput=true;nativeOrigin=NaN;return false;}return true;
  },prevent:node=>node.matches?.('dialog,[data-lenis-prevent]')});snap=new Snap(lenis,{type:'proximity',distanceThreshold:'45%',debounce:280,duration:.95 / 1.3,lerp:0});snap.addElements(sections,{align:'start'});
   // Eligible wheel input is consumed in capture before this vendor listener.
   const snapInput=snap.onSnapDebounced;lenis.off('virtual-scroll',snapInput);snap.onSnapDebounced=e=>{clearTimeout(wheelSnapTimer);if(e.event.type==='wheel'&&!e.event.ctrlKey&&!e.event.metaKey&&!excluded(e.event.target)){const owner=snap;wheelSnapTimer=setTimeout(()=>{if(owner===snap&&!blocked())owner.onSnap(e);},280);}};lenis.on('virtual-scroll',snap.onSnapDebounced);if(blocked()){snap.stop();lenis.stop();}}
 }
 function activate(index){const id=sections[index]?.id;if(!id||id===current)return;const previous=current;current=id;pacer.begin();const token=++epoch;clearTimeout(pending);clearTimeout(revealTimer);
  const posterTransition=id.startsWith('overview')||previous.startsWith('overview');
  document.body.dataset.posterTransition=String(posterTransition);
  const requestedExit=onBeforeScene(previous,id);
  const exitMs=Number.isFinite(requestedExit)?Math.max(0,requestedExit):(posterTransition?440:440 / 1.3);
  for(const panel of panels){panel.classList.remove('is-current');panel.inert=true;panel.setAttribute('aria-hidden','true');}
  delete document.body.dataset.motionWaiting;delete document.body.dataset.motionRecovered;document.body.classList.add('scene-transitioning');let committedAt=null,revealed=false;
  const reveal=()=>{if(token!==epoch||blocked()||revealed)return;
   const waiting=!reduced&&(!isSettled()||panels[index].getAnimations().some(a=>a.playState==='running'&&a.effect?.getTiming().iterations!==Infinity));
   if(waiting){
    // Exit choreography is outside this budget. A finite entrance gets its
    // normal duration plus recovery slack; a lost animation completion must
    // never leave forward navigation locked for the rest of the visit.
    if(committedAt===null||performance.now()-committedAt<SHARED_DURATION+1800){revealTimer=setTimeout(reveal,50);return;}
    document.body.dataset.motionRecovered=id;
    try{onSettleTimeout(id);}catch(error){console.warn('Scene settlement recovery failed',error);}
    if(token!==epoch||blocked())return;
   }
   revealed=true;revealTimer=null;
   delete document.body.dataset.motionWaiting;document.body.classList.remove('scene-transitioning');
   // Reopen the gate, not the next scene. Inertial input still requires a
   // release and a fresh gesture, so recovery cannot cause burst skipping.
   pacer.reveal(id,0);onReveal(id);
  };
  // The same accepted gesture completes the handoff. A brief breath follows
  // fade-out; only actual shared-object movement can extend the reveal wait.
  const commit=()=>{if(token!==epoch||blocked())return;committedAt=performance.now();onScene(id);const p=panels[index];p.style.setProperty('--scene-enter-duration',`${reduced?0:(posterTransition?1900:SHARED_DURATION)}ms`);p.inert=false;p.removeAttribute('aria-hidden');p.classList.add('is-current');if(reduced)reveal();else revealTimer=setTimeout(reveal,50);};
  if(reduced||token===1)commit();else pending=setTimeout(commit,exitMs);
 }
 function update(){if(innerWidth!==viewportWidth||innerHeight!==viewportHeight){resize();return;}let index=0;
  if(navigationTarget!==null){index=navigationTarget;if(Math.abs(scrollY-sections[index].offsetTop)<2)navigationTarget=null;}
  else{const marker=innerHeight*.48;for(let i=0;i<sections.length;i++)if(sections[i].getBoundingClientRect().top<=marker)index=i;}
  if(!blocked())activate(index);
  const max=document.documentElement.scrollHeight-innerHeight;document.getElementById('journey-progress').style.width=`${max>0?Math.max(0,Math.min(100,scrollY/max*100)):0}%`;
 }
 function excluded(target){return target?.closest?.('dialog,input,select,textarea,[contenteditable],[data-lenis-prevent]');}
 function settle(){clearTimeout(settleTimer);if(!nativeInput||touching||blocked()||reduced||!lenis||Math.abs(scrollY-nativeOrigin)<1)return;settleTimer=setTimeout(()=>{if(!nativeInput||touching||blocked())return;nativeInput=false;const target=sections.reduce((a,b)=>Math.abs(b.offsetTop-scrollY)<Math.abs(a.offsetTop-scrollY)?b:a);if(Math.abs(target.offsetTop-scrollY)<=innerHeight*.45){lenis.reset();lenis.scrollTo(target,{duration:.95 / 1.3});}},220);}
 function releaseToNative(){clearNativeTimers();pacer.reset();navigationTarget=null;lenis?.reset();nativeOrigin=scrollY;nativeInput=true;}
 function key(e){
  if(e.defaultPrevented||blocked()||excluded(e.target)||e.ctrlKey||e.metaKey||e.altKey||e.key===' '&&e.target.closest?.('button,a'))return;
  if(!['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key))return;
  const base=navigationTarget??Math.max(0,sections.findIndex(s=>s.id===current));
  const direction=['ArrowUp','PageUp'].includes(e.key)||e.key===' '&&e.shiftKey?-1:1;
  const next=e.key==='Home'?0:e.key==='End'?sections.length-1:Math.max(0,Math.min(sections.length-1,base+direction));
  e.preventDefault();pacer.reset();navigate(next,'key');
 }
 function touchStart(e){touching=true;clearTimeout(settleTimer);if(!excluded(e.target)&&!blocked())releaseToNative();}
 function touchEnd(){touching=false;settle();}
 function navigate(index,source=null){if(index<0||index>=sections.length||blocked())return;clearNativeTimers();navigationTarget=index;lenis?.reset();if(source&&sections[index].id!==current)onNavigate(sections[index].id,source);activate(index);
  if(lenis)lenis.scrollTo(sections[index],{duration:document.body.dataset.posterTransition==='true'?1.2:1.2 / 1.3});else{sections[index].scrollIntoView({behavior:'instant'});update();}
 }
 function wheel(e){
  // Zoom, horizontal gestures and control-owned scroll retain native behavior.
  if(e.defaultPrevented||e.ctrlKey||e.metaKey||excluded(e.target)||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;
  // Desktop root overflow is structurally locked by story-paced. Some real
  // browser wheel sequences are noncancelable: still consume their intent,
  // without claiming preventDefault can stop them. Programmatic scroll remains.
  if(!e.cancelable&&!pacedDesktop){pacer.reset();navigationTarget=null;return;}
  if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();clearNativeTimers();
  if(blocked())return;
  const multiplier=e.deltaMode===1?16:e.deltaMode===2?innerHeight:1;
  const result=pacer.input(e.deltaY*multiplier);
  if(!result.direction){
   if(result.reason==='reading'||result.reason==='release'){
    const hint=document.getElementById('journey-hint');if(hint)hint.textContent=result.reason==='reading'?'Let the transition finish · then scroll again':'Scroll again to continue';
   }
   return;
  }
  const base=navigationTarget??Math.max(0,sections.findIndex(s=>s.id===current));
  const next=Math.max(0,Math.min(sections.length-1,base+result.direction));
  if(next!==base)navigate(next,'wheel');
 }
 let queued=false;function scroll(){settle();if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;update();});}
 function resize(){
  syncViewportPolicy();if(resizeFrame!==null)return;
  // Height changes alter every section offset. Preserve the current/intended
  // scene instead of interpreting the old pixel scroll as a new story step.
  // Read the target at the frame boundary so a newer go()/key input still wins.
  resizeFrame=requestAnimationFrame(()=>{
   resizeFrame=null;viewportWidth=innerWidth;viewportHeight=innerHeight;
   const index=navigationTarget??Math.max(0,sections.findIndex(s=>s.id===current));
   pacer.reset();clearNativeTimers();lenis?.resize();lenis?.reset();navigationTarget=index;
   if(lenis)lenis.scrollTo(sections[index],{immediate:true});
   else sections[index].scrollIntoView({behavior:'instant'});
   update();
  });
 }
 function go(id,{source='direct'}={}){const index=sections.findIndex(s=>s.id===id);if(index<0)return;pacer.reset();navigate(index,source);}
 function focusSection(e){const section=e.target.closest('.scene');if(section&&section.id!==current)go(section.id);}
 function suspend(){pacer.suspend();clearNativeTimers();touching=false;
  if(document.body.classList.contains('scene-transitioning')||navigationTarget!==null){const target=navigationTarget??sections.findIndex(s=>s.id===current);if(target>=0)resumeTarget=target;clearTimeout(pending);clearTimeout(revealTimer);epoch++;}
  lenis?.reset();
 }
 function resume(){if(blocked())return;pacer.resume();lenis?.reset();if(resumeTarget!==null){const index=resumeTarget;resumeTarget=null;current='';navigate(index);}else update();}
 function visibility(){if(document.hidden)suspend();else resume();}
 addEventListener('scroll',scroll,{passive:true});addEventListener('resize',resize);addEventListener('wheel',wheel,{capture:true,passive:false});addEventListener('touchstart',touchStart,{passive:true});addEventListener('touchend',touchEnd,{passive:true});addEventListener('touchcancel',touchEnd,{passive:true});addEventListener('keydown',key);document.addEventListener('visibilitychange',visibility);document.addEventListener('focusin',focusSection);
 // A fresh document starts at the title, never at browser-restored pixels.
 // Do this only at initialization; tab visibility and resize retain the scene.
 setup();navigationTarget=0;
 if(lenis)lenis.scrollTo(sections[0],{immediate:true});
 else scrollTo({top:0,left:0,behavior:"instant"});
 update();
 return{go,setReduced(value){if(value===reduced)return;reduced=value;setup();clearTimeout(pending);clearTimeout(revealTimer);epoch++;const index=Math.max(0,sections.findIndex(s=>s.id===current));current='';if(blocked()){resumeTarget=index;return;}navigate(index);},setPaused(value){if(paused===value)return;paused=value;if(value){suspend();snap?.stop();lenis?.stop();}else{snap?.start();lenis?.start();resume();}},refresh:update,getPacingState:()=>pacer.getState()};
}
