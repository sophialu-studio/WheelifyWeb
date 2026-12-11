// Viewport framing only: native pixels, icons and recorded values stay unchanged.
// These anchors describe the held Room2 result frame (1206 × 2622), not the
// changing UI while a native recording plays or the browser simulation.
const HEAT_ANCHORS=[['green',770/1206,875/2622,'#267947'],['yellow',724/1206,1080/2622,'#826c11'],['red',550/1206,1240/2622,'#a24534']];
const FOCUS_MS=1100 / 1.3;
const ease=t=>t*t*(3-2*t);
export function createNativeFraming({still,screen,video=screen?.querySelector('video'),overlay,notes,getScene=()=>document.body.dataset.scene,isSettled=()=>true}={}){
 let disposed=false,frame=null,until=0,last=null,activeKey=null,revealedScene=null;
 let media={key:null,phase:'loading',reduced:false},focusStarted=false,focusStart=null,focusProgress=0,hiddenAt=null;
 const elements=[still,video].filter(Boolean);
 const saved=new Map(elements.map(element=>[element,{height:element.style.height,inset:element.style.inset,top:element.style.top,bottom:element.style.bottom,transform:element.style.transform}]));
 function mode(){const key=screen.dataset.screen;return key==='heatmap'||key==='score'?key:null;}
 function active(){return video&&!video.hidden&&video.readyState>=2?video:!still.hidden&&still.naturalWidth?still:null;}
 function restore(element){for(const [k,v]of Object.entries(saved.get(element)))element.style[k]=v;element.classList.remove('native-focused');}
 function reset(){elements.forEach(restore);last=null;focusStarted=false;focusStart=null;focusProgress=0;overlay?.replaceChildren();if(notes?.dataset)notes.dataset.nativeReady='false';}
 function syncKey(){const key=screen.dataset.screen;if(key!==activeKey){reset();activeKey=key;}}
 function canFocus(element){
  if(!element||media.key!==activeKey||!isSettled())return false;
  if(!focusStarted&&revealedScene!==getScene())return false;
  // Native actions remain fully framed. Pan only after the actual clip holds,
  // or when an authentic still is intentionally used for reduced/error mode.
  return element===video?(mode()==='heatmap'&&video.currentTime>=Math.max(0,(video.duration||Infinity)-1.65))||media.phase==='held'||media.held===true:
   media.phase==='image'||media.reduced||media.phase==='error'||media.phase==='held';
 }
 function drawLeaders(){
  const element=active();
  if(!overlay||!notes||getScene()!=='heatmap'||mode()!=='heatmap'||!element||!focusStarted){overlay?.replaceChildren();return false;}
  const r=element.getBoundingClientRect(),box=notes.getBoundingClientRect(),ns='http://www.w3.org/2000/svg';
  overlay.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);overlay.replaceChildren();
  const heading=notes.querySelector('.small-lead'),paragraph=notes.querySelector('.subtle');
  const rows=HEAT_ANCHORS.map(([key,nx,ny,color])=>{
   const label=notes.querySelector('.heat-callout.'+key);if(!label)return null;
   return{label,color,order:HEAT_ANCHORS.findIndex(entry=>entry[0]===key),point:{x:r.left+nx*r.width,y:r.top+ny*r.height},rect:label.getBoundingClientRect()};
  }).filter(Boolean);
  // Source anchors stay on native pixels. Labels have their own readable rhythm
  // instead of inheriting the much tighter spacing inside the phone heatmap.
  const gap=22,paragraphGap=26,minimumTop=Math.max(box.top,(heading?.getBoundingClientRect().bottom??box.top)+20);
  let bottom=minimumTop-gap;
  for(const row of rows){row.top=Math.max(row.point.y-row.rect.height/2,bottom+gap);bottom=row.top+row.rect.height;}
  const paragraphHeight=paragraph?.getBoundingClientRect().height??0;
  const overflow=Math.max(0,bottom+paragraphGap+paragraphHeight-(innerHeight-24));
  const shift=Math.min(overflow,Math.max(0,(rows[0]?.top??minimumTop)-minimumTop));
  for(const {label,color,order,point,rect,top}of rows){
   const labelTop=top-shift,start=rect.left-16,startY=labelTop+rect.height/2,end=point.x;
   label.style.top=`${labelTop-box.top}px`;
   const bend=(start+end)/2,path=document.createElementNS(ns,'path');
   path.setAttribute('d',`M${start} ${startY}C${bend} ${startY} ${end+26} ${point.y} ${end} ${point.y}M${end+13} ${point.y-7}L${end} ${point.y}L${end+13} ${point.y+7}`);
   const reveal=media.reduced?1:ease(Math.max(0,Math.min(1,(performance.now()-focusStart-order*300)/462)));
   path.setAttribute('opacity',String(reveal));
   path.setAttribute('stroke',color);path.setAttribute('fill','none');path.setAttribute('stroke-width','2.5');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');overlay.append(path);
  }
  if(paragraph)paragraph.style.top=`${bottom-shift+paragraphGap-box.top}px`;
  return true;
 }
 function update(now=performance.now()){
  syncKey();const kind=mode(),element=active();
  if(!kind||!element){if(!kind)reset();return false;}
  for(const other of elements)if(other!==element)restore(other);
  const width=element===video?video.videoWidth:still.naturalWidth,height=element===video?video.videoHeight:still.naturalHeight;
  if(!width||!height)return false;
  // Preserve actual source aspect, including the native status/recording area.
  // Playback stays at the unpanned top; no synthetic status strip is layered.
  element.classList.add('native-focused');element.style.height='auto';element.style.inset='0 0 auto';
  const box=screen.getBoundingClientRect(),localWidth=screen.clientWidth,localHeight=screen.clientHeight,scaleY=localHeight?box.height/localHeight:1;
  const imageHeight=localWidth*height/width;
  const visibleHeight=Math.max(0,Math.min(localHeight,(innerHeight-box.top)/Math.max(.001,scaleY)));
  // Heatmap keeps the complete original screen, including its island and
  // recalculation control. Only the score/metric sequence pans internally.
  const desired=kind==='heatmap'?0:imageHeight*(1415/2622)-64;
  const target=Math.max(0,Math.min(desired,imageHeight-visibleHeight));
  if(!focusStarted&&canFocus(element)){focusStarted=true;focusStart=now;if(notes?.dataset)notes.dataset.nativeReady='true';}
  if(focusStarted){
   if(media.reduced)focusProgress=1;
   else if(!document.hidden)focusProgress=Math.min(1,Math.max(focusProgress,(now-focusStart)/FOCUS_MS));
  }
  const offset=target*ease(focusProgress),next=offset.toFixed(3);
  if(next!==last||element.style.transform!==`translateY(-${next}px)`)element.style.transform=`translateY(-${next}px)`;
  last=next;
  if(kind==='heatmap')drawLeaders();
  return true;
 }
 function tick(now){frame=null;if(disposed||document.hidden)return;update(now);if(now<until||(focusStarted&&focusProgress<1))frame=requestAnimationFrame(tick);}
 function refresh(){if(disposed)return;until=performance.now()+2400;if(frame===null&&!document.hidden)frame=requestAnimationFrame(tick);}
 function setMediaState(state){
  const resumingVideo=media.reduced&&!state.reduced&&state.phase!=='held'&&!state.held;
  media={...state};syncKey();
  // Leaving the final reduced-motion still may resume an earlier live frame.
  // Restore full framing until that recording genuinely finishes again.
  if(resumingVideo)reset();
  update();refresh();
 }
 function reveal(scene){revealedScene=scene;update();refresh();}
 const observer=new ResizeObserver(refresh);observer.observe(screen);
 if(notes){observer.observe(notes);for(const selector of ['.small-lead','.subtle',...HEAT_ANCHORS.map(([key])=>'.heat-callout.'+key)]){const element=notes.querySelector(selector);if(element)observer.observe(element);}}
 const mutations=new MutationObserver(refresh);mutations.observe(screen,{attributes:true,attributeFilter:['data-screen']});
 for(const element of elements)mutations.observe(element,{attributes:true,attributeFilter:['src','hidden']});
 mutations.observe(document.body,{attributes:true,attributeFilter:['data-scene','data-layout']});
 const visibility=()=>{
  if(document.hidden){hiddenAt=performance.now();if(frame!==null)cancelAnimationFrame(frame);frame=null;}
  else{if(hiddenAt!==null&&focusStart!==null)focusStart+=performance.now()-hiddenAt;hiddenAt=null;refresh();}
 };
 // Media time is independent of the short layout-settling RAF window. A
 // timeupdate/seeked event must wake framing when the heatmap reaches its
 // final readable beat, even after the initial 2400 ms refresh has expired.
 const mediaTimingEvents=['loadeddata','durationchange','timeupdate','seeked'];
 still.addEventListener('load',refresh);
 for(const event of mediaTimingEvents)video?.addEventListener(event,refresh);
 addEventListener('resize',refresh);document.addEventListener('visibilitychange',visibility);refresh();
 return{setMediaState,reveal,refresh,update,alignHeatmap:drawLeaders,
  getState:()=>({mode:mode(),offset:last===null?0:Number(last),progress:focusProgress,focusing:focusStarted&&focusProgress<1,source:active()===video?'video':'image'}),
  dispose(){disposed=true;if(frame!==null)cancelAnimationFrame(frame);observer.disconnect();mutations.disconnect();still.removeEventListener('load',refresh);for(const event of mediaTimingEvents)video?.removeEventListener(event,refresh);removeEventListener('resize',refresh);document.removeEventListener('visibilitychange',visibility);reset();}};
}
