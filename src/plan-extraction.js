import {SHARED_EASING} from './shared-motion.js';

// Move the external copy, never the phone's original recording. Source and
// destination use viewport coordinates; one transform drives travel and scale.
export function extractionTransform(source,destination){
 if(![source.left,source.top,destination.left,destination.top].every(Number.isFinite)||![source.width,source.height,destination.width,destination.height].every(v=>Number.isFinite(v)&&v>0))return null;
 return `translate3d(${source.left-destination.left}px,${source.top-destination.top}px,0) scale(${source.width/destination.width},${source.height/destination.height})`;
}
export function createPlanExtraction({panel,map,caption,video,still,phoneProgress,getMedia,registration,onComplete=()=>{}}){
 let frame=null,motion=null,epoch=0,scene='',pending=false,reduced=false,disposed=false;
 let waitMs=0,lastTick=null,completionQueued=false,completionSent=false,phase='idle';
 const originalOrigin=map.style.transformOrigin;
 const cancelFrame=()=>{if(frame!==null)cancelAnimationFrame(frame);frame=null;lastTick=null;};
 function clean(){cancelFrame();const old=motion;motion=null;old?.cancel();panel.removeAttribute('data-extracting');map.style.opacity='';map.style.transformOrigin=originalOrigin;caption.style.opacity='';}
 function deliver(){
  if(disposed||scene!=='plan-copy'||document.hidden||!completionQueued||completionSent)return;
  const token=epoch;
  queueMicrotask(()=>{
   if(disposed||token!==epoch||scene!=='plan-copy'||document.hidden||!completionQueued||completionSent)return;
   completionSent=true;completionQueued=false;onComplete();
  });
 }
 function complete(reason='complete'){
  if(disposed||scene!=='plan-copy'||completionSent)return;
  pending=false;phase=reason;clean();completionQueued=true;deliver();
 }
 function sourceRect(){
  const media=!video.hidden&&video.readyState>=2?video:!still.hidden?still:null;
  if(!media)return null;
  const box=media.getBoundingClientRect();
  const width=media===video?video.videoWidth:still.naturalWidth,height=media===video?video.videoHeight:still.naturalHeight;
  if(!width||!height||!box.width||!box.height)return null;
  const crop=registration?.crop;
  if(!Array.isArray(crop)||crop.length!==4||!crop.every(Number.isFinite)||crop[2]<=crop[0]||crop[3]<=crop[1])return null;
  const scale=Math.min(box.width/width,box.height/height),left=box.left+(box.width-width*scale)/2;
  // Registration is measured only against the held end pose. Native media is
  // top-aligned; its changing pinch/drag poses must never supply these bounds.
  return{left:left+crop[0]*scale,top:box.top+crop[1]*scale,width:(crop[2]-crop[0])*scale,height:(crop[3]-crop[1])*scale};
 }
 function schedule(){if(!disposed&&pending&&!motion&&!document.hidden&&frame===null)frame=requestAnimationFrame(attempt);}
 function attempt(now){
  frame=null;if(disposed||!pending||document.hidden)return;
  if(lastTick!==null)waitMs+=Math.min(250,Math.max(0,now-lastTick));lastTick=now;
  const native=getMedia();
  if(waitMs>=15000||native.error){complete(native.error?'media-error':'timeout');return;}
  // Waiting must not block story settlement: that gate releases native video
  // playback. Only the actual extraction animation is an unsettled layout.
  const endPose=native.held||native.phase==='held'||(native.reduced&&!still.hidden&&still.naturalWidth>0);
  if(phoneProgress()<.999||native.key!=='plan'||!endPose){schedule();return;}
  const source=sourceRect(),svg=map.querySelector('svg');
  if(!source||!svg){schedule();return;}
  const box=map.getBoundingClientRect(),vb=svg.viewBox.baseVal;
  if(!box.width||!box.height||!vb.width||!vb.height){schedule();return;}
  const s=Math.min(box.width/vb.width,box.height/vb.height);
  const target={left:box.left+(box.width-vb.width*s)/2,top:box.top+(box.height-vb.height*s)/2,width:vb.width*s,height:vb.height*s};
  const transform=extractionTransform(source,target);
  if(!transform){complete('invalid-geometry');return;}
  const token=epoch;
  map.style.transformOrigin=`${target.left-box.left}px ${target.top-box.top}px`;
  map.style.opacity='1';panel.dataset.extracting='moving';phase='moving';lastTick=null;
  try{
   const current=map.animate([{transform,opacity:.93},{transform:'translate3d(0,0,0) scale(1)',opacity:1}],{duration:1450 / 1.3,easing:SHARED_EASING,fill:'both'});
   motion=current;
   current.finished.then(()=>{if(!disposed&&token===epoch&&motion===current)complete();},()=>{if(!disposed&&token===epoch&&motion===current)complete('cancelled');});
  }catch{complete('animation-unavailable');}
 }
 function setScene(next,previous,{reduce=false}={}){
  if(disposed)return;
  ++epoch;pending=false;completionQueued=false;completionSent=false;clean();scene=next;reduced=reduce;phase='idle';waitMs=0;
  if(next!=='plan-copy')return;
  pending=true;
  if(reduced){complete('reduced');return;}
  phase='waiting';panel.dataset.extracting='waiting';map.style.opacity='0';caption.style.opacity='0';schedule();
 }
 // Public settlement is recovery, not a silent cancellation: the empty
 // sequencing scene always reaches space while it remains the active scene.
 function settle(){if(disposed)return;++epoch;if(scene==='plan-copy')complete('settled');else{pending=false;clean();}}
 function visibility(){
  if(disposed)return;
  if(document.hidden){
   cancelFrame();
   if(motion){++epoch;complete('interrupted');}
  }else if(completionQueued)deliver();else schedule();
 }
 addEventListener('resize',settle);document.addEventListener('visibilitychange',visibility);
 return{setScene,settle,isSettled:()=>!motion,getState:()=>({scene,pending,moving:!!motion,phase,completionQueued}),dispose(){if(disposed)return;disposed=true;++epoch;pending=false;completionQueued=false;clean();removeEventListener('resize',settle);document.removeEventListener('visibilitychange',visibility);}};
}
