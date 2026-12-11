// Annotation belongs to the website, never to the recorded app pixels.
// This native anchor is inside the open green/yellow corridor in doorway-end.png
// (1206 × 2622), above all recalculation controls and score-history rows.
export const TARGET_HEATMAP_ANCHOR={x:724/1206,y:944/2622};
// Runtime native media uses object-fit: contain; object-position: center top.
export function containedMediaRect(rect,width,height){
 if(!rect.width||!rect.height||!width||!height)return null;
 const scale=Math.min(rect.width/width,rect.height/height),w=width*scale,h=height*scale;
 return{left:rect.left+(rect.width-w)/2,top:rect.top,width:w,height:h};
}
export function createTargetHeatmapLink({host,copy,video,still,endPoster='media/native-r19/cared/doorway-end.png',doc=host.ownerDocument,win=doc.defaultView}={}){
 const svg=host.querySelector('svg'),path=host.querySelector('[data-link-path]'),head=host.querySelector('[data-link-head]'),label=host.querySelector('[data-link-label]');
 let scene=null,revealed=false,media={},disposed=false,visible=false,anchor=null;
 function hide(){visible=false;anchor=null;host.dataset.visible='false';host.setAttribute('aria-hidden','true');}
 function active(){
  if(media.reduced)return !still.hidden&&still.complete&&still.naturalWidth&&(still.currentSrc||still.src||'').endsWith(endPoster)?still:null;
  return media.phase==='held'&&!video.hidden&&video.readyState>=2?video:null;
 }
 function update(){
  if(disposed||doc.hidden||scene!=='doorway-results'||!revealed||media.key!=='doorway-results'||media.error){hide();return false;}
  const element=active();if(!element){hide();return false;}
  const rect=containedMediaRect(element.getBoundingClientRect(),element===video?video.videoWidth:still.naturalWidth,element===video?video.videoHeight:still.naturalHeight);
  if(!rect){hide();return false;}
  const bounds=host.getBoundingClientRect(),text=copy.getBoundingClientRect();
  label.style.left=`${text.left-bounds.left}px`;label.style.width=`${text.width}px`;
  label.style.top=`${text.bottom-bounds.top+42}px`;
  const note=label.getBoundingClientRect();
  anchor={x:rect.left+rect.width*TARGET_HEATMAP_ANCHOR.x-bounds.left,y:rect.top+rect.height*TARGET_HEATMAP_ANCHOR.y-bounds.top};
  const sx=note.left-bounds.left-18,sy=note.top-bounds.top+note.height/2,elbow=Math.max(anchor.x+36,(sx+anchor.x)/2);
  svg.setAttribute('viewBox',`0 0 ${bounds.width} ${bounds.height}`);
  path.setAttribute('d',`M${sx} ${sy}C${elbow} ${sy} ${anchor.x+48} ${anchor.y} ${anchor.x} ${anchor.y}`);
  head.setAttribute('d',`M${anchor.x+17} ${anchor.y-10}L${anchor.x} ${anchor.y}L${anchor.x+17} ${anchor.y+10}`);
  host.dataset.reduced=String(!!media.reduced);host.dataset.visible='true';host.setAttribute('aria-hidden','false');visible=true;return true;
 }
 const observer=new win.ResizeObserver(update);[copy,video,still].forEach(element=>observer.observe(element));
 win.addEventListener('resize',update);doc.addEventListener('visibilitychange',update);still.addEventListener('load',update);video.addEventListener('loadeddata',update);
 hide();
 return{
  setScene(value){scene=value;revealed=false;media={};hide();},
  reveal(value){if(value===scene){revealed=true;update();}},
  setMediaState(value){media={...value};update();},
  update,getState:()=>({visible,scene,revealed,anchor:anchor&&{...anchor}}),
  dispose(){disposed=true;observer.disconnect();win.removeEventListener('resize',update);doc.removeEventListener('visibilitychange',update);still.removeEventListener('load',update);video.removeEventListener('loadeddata',update);hide();}
 };
}
