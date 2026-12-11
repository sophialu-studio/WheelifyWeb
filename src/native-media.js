// Native evidence stays separate from the website's illustrative simulation.
// One owned animation-frame loop gates preparation/playback and is cancelled
// on hidden, held, reduced, failed, switched and disposed states.
export function createNativeMedia({video,still,caption,slots,canPlay=()=>true,onTime=()=>{},onState=()=>{}}){
 const doc=video.ownerDocument||document;
 const win=doc.defaultView||globalThis;
 let key=null,slot=null,token=0,raf=0,disposed=false,reduced=false,hidden=!!doc.hidden;
 let permissionBlocked=false,gesturePrimed=false,priming=false,lastPlayError=null;
 let phase='empty',error=null,ready=false,posterReady=false,wantPlay=false,userPaused=false;
 let metadata=false,seeking=false,playPending=false,attempt=0,target=0,waitMs=0,lastTick=null,lastTime=0;
 let cleanup=[],imageToken=0,posterSource=null;
 let handoff=null,handoffAnimation=null,handoffHasFrame=false;
 const screen=video.parentElement;
 function clearHandoff(){handoffAnimation?.cancel();handoffAnimation=null;handoff?.remove();handoff=null;handoffHasFrame=false;}
 function prepareHandoff(){
  // Retain a previously captured frame across rapid switches. Never clear it
  // while neither incoming native element has decoded pixels yet.
  handoffAnimation?.cancel();handoffAnimation=null;
  if(handoff){handoff.style.opacity='1';return;}
  if(!screen||!doc.createElement)return;
  handoff=doc.createElement('div');handoff.dataset.nativeHandoff='true';
  Object.assign(handoff.style,{position:'absolute',inset:'0',zIndex:'11',background:'#f7f8f6',overflow:'hidden',pointerEvents:'none',opacity:'1'});
  handoff.setAttribute('aria-hidden','true');
  const source=!video.hidden&&video.readyState>=2?video:!still.hidden&&still.naturalWidth?still:null;
  if(source){
   try{
    const canvas=doc.createElement('canvas'),css=win.getComputedStyle(source);
    canvas.width=source===video?video.videoWidth:still.naturalWidth;
    canvas.height=source===video?video.videoHeight:still.naturalHeight;
    if(!canvas.width||!canvas.height)throw Error('Frame not decoded');
    canvas.getContext('2d').drawImage(source,0,0);
    Object.assign(canvas.style,{position:'absolute',inset:'0 0 auto',width:'100%',height:source.classList?.contains('native-focused')?'auto':'100%',objectFit:css.objectFit,objectPosition:css.objectPosition,transformOrigin:css.transformOrigin});
    // Convert translated native crops to proportions so the held frame grows
    // with the phone instead of retaining the outgoing pixel width/offset.
    const matrix=/^matrix\(([^)]+)\)$/.exec(css.transform||'');
    if(matrix){const n=matrix[1].split(',').map(Number),w=parseFloat(css.width),h=parseFloat(css.height);
     canvas.style.transform=w&&h?`translate(${100*n[4]/w}%,${100*n[5]/h}%)`:css.transform;
    }else canvas.style.transform=css.transform;
    handoff.append(canvas);handoffHasFrame=true;
   }catch{handoffHasFrame=false;}
  }
  if(!handoffHasFrame){handoff.textContent='Loading app recording…';Object.assign(handoff.style,{display:'grid',placeItems:'center',font:'14px Arial,sans-serif',color:'#456456'});}
  screen.append(handoff);
 }
 function revealNative(){
  if(!handoff)return;
  if(reduced||!handoff.animate){clearHandoff();return;}
  // The actual incoming frame is visible underneath before this dissolve.
  // Its opaque background keeps the device covered throughout the fade.
  handoffAnimation?.cancel();
  const current=handoff,animation=handoff.animate([{opacity:1},{opacity:0}],{duration:280 / 1.3,easing:'ease-out',fill:'forwards'});
  handoffAnimation=animation;
  animation.finished.then(()=>{if(handoff===current&&handoffAnimation===animation)clearHandoff();},()=>{});
 }
 function unavailable(message){if(handoff&&!handoffHasFrame)handoff.textContent=message;}

 const WAIT_LIMIT=15000;
 const imageSlot=()=>slot&&(slot.kind==='image'||/\.(png|jpe?g|webp|avif)(?:[?#]|$)/i.test(slot.src||''));
 const active=()=>!disposed&&!hidden&&!reduced&&!userPaused;
 const valid=t=>!disposed&&t===token;
 const getState=()=>({key,phase,blocked:permissionBlocked,gesturePrimed,lastPlayError,relevant:!!slot?.src,ready,playing:phase==='playing'&&!video.paused,
  pending:active()&&!error&&['loading','ready','starting'].includes(phase)&&wantPlay,
  busy:active()&&!error&&wantPlay&&['loading','ready','starting','playing'].includes(phase),
  held:phase==='held',ended:phase==='held'||!!video.ended,error,reduced,time:video.currentTime||0,duration:video.duration});
 function notify(){onState(getState());}
 function text(value){if(caption)caption.textContent=value;}
 function cancelLoop(){if(raf)win.cancelAnimationFrame(raf);raf=0;lastTick=null;}
 function emitTime(){onTime({key,time:video.currentTime||0,duration:video.duration,ended:phase==='held'||!!video.ended});}
 function fallback(){
  if(posterReady){still.hidden=false;video.hidden=true;}
  else{still.hidden=true;video.hidden=!ready;}
 }
 function fail(message){
  if(disposed)return;
  error=message;phase='error';wantPlay=false;playPending=false;attempt++;video.pause();cancelLoop();fallback();
  text(posterReady?'Recorded app frame · playback unavailable':ready?'Recorded app frame · playback unavailable':'Recording unavailable');unavailable('Recording unavailable');notify();
 }
 function loadStill(src,t,primary=false){
  const imageId=++imageToken;
  still.onload=()=>{
   if(!valid(t)||imageId!==imageToken)return;
   posterReady=true;
   if(primary){ready=true;phase='image';text(slot.caption||'Captured in Wheelify');}
   if(primary||reduced||!ready||error){still.hidden=false;if(primary||reduced||error)video.hidden=true;revealNative();}
   if(error&&!primary)text('Recorded app frame · playback unavailable');
   notify();
  };
  still.onerror=()=>{
   if(!valid(t)||imageId!==imageToken)return;
   posterReady=false;still.hidden=true;
   if(primary){error='Screenshot unavailable';phase='error';text('Screenshot unavailable');unavailable('Screenshot unavailable');notify();}
   else if(reduced){video.hidden=!ready;text(ready?'Recorded app frame':'Recording unavailable');if(ready)revealNative();notify();}
  };
  still.src=src;
 }
 function loadPoster(preserve=false){
  const src=reduced?(slot?.reducedPoster||slot?.poster):slot?.poster;
  if(!src||src===posterSource)return;
  if(preserve)prepareHandoff();
  posterSource=src;posterReady=false;still.hidden=true;loadStill(src,token);
 }
 function hold(){
  wantPlay=false;playPending=false;attempt++;phase='held';video.pause();cancelLoop();
  if(Number.isFinite(slot.holdAt)&&video.currentTime>slot.holdAt){video.currentTime=slot.holdAt;}
  emitTime();notify();
 }
 function updateTime(){
  if(!slot||imageSlot()||!ready)return;
  if(phase!=='held'&&Number.isFinite(slot.holdAt)&&video.currentTime>=slot.holdAt){hold();return;}
  emitTime();
 }
 function makeReady(){
  if(!metadata||seeking||video.seeking||video.readyState<2||Math.abs(video.currentTime-target)>.15||ready)return;
  ready=true;waitMs=0;
  if(!error)phase='ready';
  if(!reduced&&!error){video.hidden=false;still.hidden=true;revealNative();}
  else fallback();
  text(slot.caption||'Recorded in Wheelify');emitTime();notify();schedule();
 }
 function playbackError(e){
  lastPlayError={name:e?.name||'Error',message:e?.message||String(e)};
  if(e?.name==='NotAllowedError'||e?.message==='NotAllowedError'){
   permissionBlocked=true;playPending=false;phase='blocked';video.pause();cancelLoop();fallback();
   text('Click to play the app recording');notify();return;
  }
  fail(e?.message||'Playback unavailable');
 }
 function beginPlay(){
  if(playPending||!wantPlay||!active()||!canPlay()||!ready||error)return;
  const t=token,a=++attempt;playPending=true;phase='starting';notify();
  let promise;
  try{promise=video.play();}catch(e){playbackError(e);return;}
  Promise.resolve(promise).then(()=>{
   // A previous source must never pause a newer source when its promise settles.
   if(!valid(t)||a!==attempt)return;
   playPending=false;
   if(!active()||!wantPlay||!canPlay()){video.pause();phase=userPaused?'paused':'ready';notify();schedule();return;}
   permissionBlocked=false;lastPlayError=null;video.hidden=false;still.hidden=true;revealNative();
   phase='playing';waitMs=0;lastTime=video.currentTime;notify();schedule();
  },e=>{if(valid(t)&&a===attempt)playbackError(e);});
 }
 function tick(now){
  raf=0;if(!active()||!slot||error||!wantPlay)return;
  const dt=lastTick===null?0:Math.min(250,Math.max(0,now-lastTick));lastTick=now;
  makeReady();
  if(!canPlay()){
   if(!video.paused){video.pause();phase='ready';notify();}
   // Decoded media may legitimately wait behind a hidden phone or overview.
   // Only missing preparation is a timeout; presentation gating is not failure.
   if(ready)waitMs=0;else waitMs+=dt;
  }else if(ready){
   if(!playPending&&video.paused)beginPlay();
   if(phase==='playing'&&video.currentTime!==lastTime){lastTime=video.currentTime;waitMs=0;}
   else waitMs+=dt;
   updateTime();
  }else waitMs+=dt;
  if(wantPlay&&waitMs>=WAIT_LIMIT){fail('Recording readiness or playback timed out');return;}
  schedule();
 }
 function schedule(){if(!raf&&active()&&wantPlay&&!permissionBlocked&&!error&&!disposed)raf=win.requestAnimationFrame(tick);}
 function listen(name,fn,t){const guarded=()=>{if(valid(t))fn();};video.addEventListener(name,guarded);cleanup.push(()=>video.removeEventListener(name,guarded));}
 function reset(){
  cancelLoop();cleanup.forEach(fn=>fn());cleanup=[];imageToken++;still.onload=null;still.onerror=null;
  attempt++;video.pause();video.hidden=true;still.hidden=true;
  video.removeAttribute('src');video.removeAttribute('poster');video.load();still.removeAttribute('src');
 }
 function prepareScreen(next){if(!disposed&&next!==key)prepareHandoff();}
 function setScreen(next){
  if(disposed||next===key)return;
  const nextSlot=slots[next]||null;
  prepareHandoff();
  const initialStill=key===null&&nextSlot?.kind==='image'&&still.getAttribute?.('src')===nextSlot.src;
  token++;if(!initialStill)reset();key=next;slot=nextSlot;
  phase='empty';permissionBlocked=false;lastPlayError=null;priming=false;error=null;ready=false;posterReady=false;posterSource=null;wantPlay=false;userPaused=false;
  metadata=false;seeking=false;playPending=false;waitMs=0;lastTime=0;target=0;
  if(!slot?.src){phase='unavailable';text('Recording unavailable');unavailable('Recording unavailable');notify();return;}
  const t=token;phase='loading';text(slot.caption||'Loading app recording…');
  if(imageSlot()){loadStill(slot.src,t,true);notify();return;}
  wantPlay=!!slot.playOnce;
  loadPoster();
  video.preload='auto';video.muted=true;video.defaultMuted=true;video.playsInline=true;video.loop=false;video.autoplay=false;
  video.playbackRate=Number.isFinite(slot.playbackRate)?Math.min(1.25,Math.max(.75,slot.playbackRate)):1;
  text(slot.caption||'Recorded in Wheelify');
  listen('loadedmetadata',()=>{
   metadata=true;target=Math.max(0,Number(slot.start)||0);
   if(Number.isFinite(video.duration))target=Math.min(target,Math.max(0,video.duration-.01));
   if(Math.abs(video.currentTime-target)>.01){seeking=true;video.currentTime=target;}
   makeReady();
  },t);
  listen('seeked',()=>{seeking=false;makeReady();updateTime();},t);
  listen('loadeddata',makeReady,t);listen('canplay',makeReady,t);
  listen('timeupdate',updateTime,t);
  listen('ended',hold,t);
  listen('error',()=>fail('Recording unavailable'),t);
  video.src=slot.src;video.load();notify();schedule();
 }
 // Invoke synchronously inside a real click/keyboard handler. Reuse this exact
 // player: WebKit grants playback permission per element, not per preload node.
 function authorizePlayback(preloadKey='scan'){
  if(!active()||disposed)return;
  video.muted=true;video.defaultMuted=true;video.playsInline=true;
  if(permissionBlocked){
   if(!ready||!canPlay())return;
   permissionBlocked=false;error=null;wantPlay=true;phase='ready';
   beginPlay();return;
  }
  if(!imageSlot()||gesturePrimed||priming||!slots[preloadKey]?.src)return;
  const t=token;priming=true;
  video.hidden=true;video.preload='auto';video.src=slots[preloadKey].src;video.load();
  let promise;
  try{promise=video.play();}catch(e){priming=false;lastPlayError={name:e?.name||'Error',message:e?.message||String(e)};return;}
  Promise.resolve(promise).then(()=>{
   if(!valid(t))return;
   priming=false;gesturePrimed=true;
   // Cover remains visible; the real scan later starts at its configured time.
   video.pause();video.currentTime=0;notify();
  },e=>{if(valid(t)){priming=false;lastPlayError={name:e?.name||'Error',message:e?.message||String(e)};notify();}});
 }
 function pause(){
  userPaused=true;wantPlay=false;playPending=false;attempt++;video.pause();cancelLoop();
  if(slot?.src&&!imageSlot()&&phase!=='held'&&!error)phase='paused';notify();
 }
 function pauseForVisibility(){
  hidden=true;cancelLoop();attempt++;playPending=false;video.pause();
  if(phase==='playing'||phase==='starting')phase='ready';notify();
 }
 function resumeAfterVisibility(){hidden=!!doc.hidden;if(!hidden){waitMs=0;schedule();notify();}}
 function setReduced(value){
  if(reduced===!!value)return;reduced=!!value;
  if(reduced){
   cancelLoop();attempt++;playPending=false;video.pause();if(phase==='playing'||phase==='starting')phase='ready';
   if(slot&&!imageSlot())loadPoster(true);fallback();
  }else{
   if(slot&&!imageSlot())loadPoster(true);
   if(ready&&!imageSlot()&&!error){video.hidden=false;still.hidden=true;revealNative();}
   waitMs=0;schedule();
  }
  notify();
 }
 const visibility=()=>doc.hidden?pauseForVisibility():resumeAfterVisibility();
 doc.addEventListener('visibilitychange',visibility);
 function dispose(){if(disposed)return;disposed=true;token++;reset();clearHandoff();doc.removeEventListener('visibilitychange',visibility);wantPlay=false;phase='disposed';}
 return {authorizePlayback,prepareScreen,setScreen,setReduced,pauseForVisibility,resumeAfterVisibility,pause,getState,dispose};
}
