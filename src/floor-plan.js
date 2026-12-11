import {footprint,normalizeFurnitureTransforms,transformedObstacles,furnitureTransformMatrix,pointInObstacle} from './simulation.js';

// The drawing consumes canonical x/z coordinates; it owns no simulation or clock.
// z=0 is at the top, matching the room renderer's flipped-GLB presentation.
const NS='http://www.w3.org/2000/svg';
let serial=0;
const finitePose=p=>Boolean(p&&[p.x,p.z,p.heading].every(Number.isFinite));
const n=value=>Number(value.toFixed(5));
function node(name,attrs={},children=[]){
 const element=document.createElementNS(NS,name);
 for(const [key,value] of Object.entries(attrs))element.setAttribute(key,String(value));
 for(const child of children)element.append(child);
 return element;
}
const polygon=points=>points.map(p=>`${n(p.x)},${n(p.z)}`).join(' ');
const posePath=p=>{const points=footprint(p);return `M${points.map(v=>`${n(v.x)} ${n(v.z)}`).join('L')}Z`;};

// Native room pixels, split into independent pieces. Registration is in the
// unchanged simulation metre axes; rounded app labels are not exact scan exports.
export const NATIVE_PLAN_REGISTRATION=Object.freeze({
 source:'media/native-r15/web/plan-end.png',assetRoot:'media/native-r18/plan/',
 crop:[78,854,1124,2113],origin:[885.5,1249],pixelsPerMetre:325.5,canonicalOffset:[2.48,1.21],
 poster:{origin:[855.5,1264.5],pixelsPerMetre:289.5,roomBounds:[138,914,1068,2034]},
 parts:{'back-console':[101,876,662,1073],'central-block':[101,1196,760,1652],'front-storage':[101,1664,294,2090],
  'right-upper':[988,1199,1102,1498],'right-lower':[884,1497,1102,2042],'right-projection':[815,1683,885,1855]}
});
function nativeBox(box){const r=NATIVE_PLAN_REGISTRATION,s=r.pixelsPerMetre;return{x:(box[0]-r.origin[0])/s+r.canonicalOffset[0],z:(box[1]-r.origin[1])/s+r.canonicalOffset[1],w:(box[2]-box[0])/s,d:(box[3]-box[1])/s};}
const nativeCrop=nativeBox(NATIVE_PLAN_REGISTRATION.crop);

export function createFloorPlan(container,spec,{compact=false}={}){
 if(!container||![spec.width,spec.depth].every(v=>Number.isFinite(v)&&v>0))throw new TypeError('Floor plan needs a container and positive room dimensions.');
 const id=`wheelify-plan-${++serial}`,pad=.16;
 const native=Math.abs(spec.width-3.21)<1e-8&&Math.abs(spec.depth-3.86)<1e-8&&spec.obstacles.every(o=>NATIVE_PLAN_REGISTRATION.parts[o.id]);
 const view=native?`${nativeCrop.x} ${nativeCrop.z} ${nativeCrop.w} ${nativeCrop.d}`:`${-pad} ${-pad} ${spec.width+pad*2} ${spec.depth+pad*2}`;
 const svg=node('svg',{viewBox:view,preserveAspectRatio:'xMidYMid meet',role:'img','aria-label':native?'Native Room2 floor plan with educational movement overlays':'Room floor plan with educational movement overlays','data-floor-plan':id});
 svg.style.cssText='display:block;width:100%;height:100%;overflow:visible;pointer-events:none';
 const title=node('title');title.textContent='Native room plan and educational wheelchair movement';
 const description=node('desc');description.textContent='Room walls and furniture use the recorded app pixels. Coordinate labels and origin annotation are omitted. Movement overlays retain the existing reconstructed metre coordinates; the source trace is approximate, not an exported scan. Sampled coverage is separate from the entrance-trial heatmap.';
 const defs=node('defs');
 const floorClip=node('clipPath',{id:`${id}-floor`},[node('rect',{x:0,y:0,width:spec.width,height:spec.depth})]);
 const freeMask=node('mask',{id:`${id}-free`,maskUnits:'userSpaceOnUse',x:0,y:0,width:spec.width,height:spec.depth});
 defs.append(floorClip,freeMask);
 const floor=node('g',{'data-layer':'native-base'},native?[
  node('image',{href:NATIVE_PLAN_REGISTRATION.assetRoot+'room2-background.png',x:nativeCrop.x,y:nativeCrop.z,width:nativeCrop.w,height:nativeCrop.d,preserveAspectRatio:'none','data-native-source':'room2-background'})
 ]:[node('rect',{x:0,y:0,width:spec.width,height:spec.depth,fill:'#ecebf4'})]);
 const heat=node('g',{'data-layer':'heatmap',mask:`url(#${id}-free)`,'data-evidence':'educational-entrance-trials'});
 const coverage=node('path',{'data-layer':'coverage',mask:`url(#${id}-free)`,fill:'#67bb95','fill-opacity':.23,'fill-rule':'nonzero','data-evidence':'sampled-footprints',d:''});
 const furniture=node('g',{'data-layer':'furniture'});
 const trace=node('g',{'data-layer':'trace','clip-path':`url(#${id}-floor)`,fill:'none',stroke:'#267c65','stroke-width':compact?.023:.018,'stroke-linecap':'round','stroke-linejoin':'round'});
 const targets=node('g',{'data-layer':'targets','clip-path':`url(#${id}-floor)`});
 const walls=node('g',{'data-layer':'walls',fill:'none',stroke:'#3c3c3c','stroke-width':.07,'stroke-linecap':'square'});
 const chair=node('g',{'data-layer':'chair',opacity:0,'data-visible':'false'});
 const outline=node('polygon',{fill:'#267c65','fill-opacity':.08,stroke:'#267c65','stroke-width':.012,'stroke-dasharray':'.045 .025'});
 const symbol=node('g',{},[
  node('rect',{x:-.19,y:-.205,width:.39,height:.41,rx:.06,fill:'#245343'}),
  node('path',{d:'M-.22 -.25V.25M-.16 -.29H.18M-.16 .29H.18',stroke:'#245343','stroke-width':.045,'stroke-linecap':'round',fill:'none'}),
  node('path',{d:'M.10 0H.37M.28 -.08L.37 0 .28 .08',stroke:'#f9fff9','stroke-width':.026,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none'}),
 ]);
 chair.append(outline,symbol);
 svg.append(title,description,defs,floor,heat,coverage,furniture,trace,targets,walls,chair);
 container.append(svg);
 const geometryOutline=node('g',{'data-layer':'geometry-outline',fill:'none',stroke:'#267c65','stroke-width':.018,opacity:0});
 for(const o of spec.obstacles){const b=native?nativeBox(NATIVE_PLAN_REGISTRATION.parts[o.id]):{x:o.x-o.w/2,z:o.z-o.d/2,w:o.w,d:o.d};geometryOutline.append(node('rect',{x:b.x,y:b.z,width:b.w,height:b.d,pathLength:1,'stroke-dasharray':1,'stroke-dashoffset':1}));}svg.append(geometryOutline);
 function setGeometryProgress(value){geometryOutline.setAttribute('opacity',value===null?0:.75);for(const [i,el] of [...geometryOutline.children].entries())el.setAttribute('stroke-dashoffset',value===null?1:1-Math.max(0,Math.min(1,(value-.28-i*.035)/.4)));}

 let shift=0,disposed=false,lastHeat=null,currentPose=null,coveragePoses=[];
 let furnitureTransforms=normalizeFurnitureTransforms(spec);
 const obstacles=()=>transformedObstacles(spec,furnitureTransforms);
 function drawFurniture(){
  furniture.replaceChildren();freeMask.replaceChildren(node('rect',{x:0,y:0,width:spec.width,height:spec.depth,fill:'white'}));
  for(const o of obstacles()){
   const x=o.x-o.w/2,z=o.z-o.d/2,t=furnitureTransforms[o.id],rotation=`rotate(${o.angle??0} ${o.x} ${o.z})`;
   freeMask.append(node('rect',{x,y:z,width:o.w,height:o.d,fill:'black',transform:rotation,'data-obstacle':o.id}));
   const group=node('g',{'data-obstacle':o.id,transform:rotation,'data-selected':t.selected,'data-lift':t.lift});
   const b=native?nativeBox(NATIVE_PLAN_REGISTRATION.parts[o.id]):{x:x-t.dx,z:z-t.dz,w:o.w,d:o.d};
   if(native)group.append(node('image',{href:NATIVE_PLAN_REGISTRATION.assetRoot+o.id+'.png',x:b.x+t.dx,y:b.z+t.dz,width:b.w,height:b.d,preserveAspectRatio:'none','data-native-piece':o.id}));
   else group.append(node('rect',{x,y:z,width:o.w,height:o.d,fill:'#a6a6a6'}));
   group.append(node('rect',{x:b.x+t.dx,y:b.z+t.dz,width:b.w,height:b.d,fill:'#69b98f','fill-opacity':t.selected*.14,stroke:'#267c65','stroke-opacity':t.selected*.65,'stroke-width':.025,'data-selection':o.id}));
   furniture.append(group);
  }
  for(const [i,el] of [...geometryOutline.children].entries()){const o=spec.obstacles[i];el.setAttribute('transform',`matrix(${furnitureTransformMatrix(o,furnitureTransforms[o.id]).join(' ')})`);}
 }
 function drawWalls(){
  walls.replaceChildren();
  if(native)return; // Actual native wall pixels already belong to the base.
  const entrance=spec.entrance;
  if(entrance&&Number.isFinite(entrance.x)){
   // The scan-derived spec supplies a doorway location, not a measured opening width.
   const halfGap=.38,left=Math.max(0,entrance.x-halfGap),right=Math.min(spec.width,entrance.x+halfGap);
   walls.append(node('path',{d:`M${left} 0H0V${spec.depth}H${spec.width}V0H${right}`,'data-door-gap':'illustrative'}));
  }else walls.append(node('rect',{x:0,y:0,width:spec.width,height:spec.depth}));
 }
 function setPose(p,alpha=1){
  if(disposed)return;
  const valid=finitePose(p);currentPose=valid?{x:p.x,z:p.z,heading:p.heading}:null;
  const opacity=valid?Math.max(0,Math.min(1,Number.isFinite(alpha)?alpha:1)):0;
  chair.setAttribute('opacity',opacity);chair.dataset.visible=String(valid&&opacity>0);
  if(!valid){for(const key of ['x','z','heading'])delete chair.dataset[key];chair.dataset.alpha='0';return;}
  for(const [key,value] of Object.entries(currentPose))chair.dataset[key]=String(value);
  chair.dataset.alpha=String(opacity);
  outline.setAttribute('points',polygon(footprint(p)));
  symbol.setAttribute('transform',`translate(${p.x} ${p.z}) rotate(${p.heading})`);
 }
 function setTrace(segments=[]){
  if(disposed)return;trace.replaceChildren();
  for(const segment of segments){
   // An invalid pose ends a subpath rather than silently bridging a missing sample.
   let d='',open=false;
   for(const p of segment){if(!finitePose(p)){open=false;continue;}d+=`${open?'L':'M'}${n(p.x)} ${n(p.z)}`;open=true;}
   if(d)trace.append(node('path',{d,'data-segment':trace.childElementCount}));
  }
 }
 function setCoverage(poses=[]){
  if(disposed)return;coveragePoses=poses.filter(finitePose).map(p=>({...p}));
  const unique=new Map(coveragePoses.map(p=>[`${n(p.x)},${n(p.z)},${n(p.heading)}`,p]));
  // One compound path avoids making repeatedly visited patches falsely darker.
  coverage.setAttribute('d',[...unique.values()].map(posePath).join(''));
  coverage.dataset.poseCount=String(unique.size);
 }
 function setTargets(result){
  if(disposed)return;targets.replaceChildren();
  for(const [points,reached] of [[result?.reached??[],true],[result?.unreached??[],false]])for(const p of points){
   if(![p.x,p.z].every(Number.isFinite))continue;
   targets.append(node('circle',{cx:p.x,cy:p.z,r:compact?.045:.037,fill:reached?'#267c65':'#ecebf4',stroke:reached?'#ecebf4':'#b56555','stroke-width':.015,'data-reached':reached}));
  }
 }
 function setHeatmap(result){
  if(disposed)return;lastHeat=result;heat.replaceChildren();
  if(!result)return;
  const reached=(result.reached??[]).filter(p=>[p.x,p.z].every(Number.isFinite)),unreached=(result.unreached??[]).filter(p=>[p.x,p.z].every(Number.isFinite));
  const sigma=.45,cell=.08,blocked=obstacles();
  const influence=(points,x,z)=>points.length?points.reduce((sum,p)=>sum+Math.exp(-((x-p.x)**2+(z-p.z)**2)/(2*sigma*sigma)),0)/points.length:0;
  const fragment=document.createDocumentFragment();
  for(let z=0;z<spec.depth;z+=cell)for(let x=0;x<spec.width;x+=cell){
   const width=Math.min(cell,spec.width-x),height=Math.min(cell,spec.depth-z),cx=x+width/2,cz=z+height/2;
   if(blocked.some(o=>pointInObstacle(o,cx,cz)))continue;
   const g=influence(reached,cx,cz),r=influence(unreached,cx,cz),total=g+r;
   if(total<=.02)continue;
   const t=g/total;
   fragment.append(node('rect',{x:n(x),y:n(z),width:n(width+.001),height:n(height+.001),fill:`rgb(${Math.round(220*(1-t))},${Math.round(200*t)},0)`,'fill-opacity':.24}));
  }
  heat.append(fragment);heat.dataset.reached=String(reached.length);heat.dataset.unreached=String(unreached.length);
 }
 function setFurnitureTransforms(transforms={}){
  if(disposed)return;
  const next=normalizeFurnitureTransforms(spec,transforms);
  if(JSON.stringify(next)===JSON.stringify(furnitureTransforms))return;
  const physicalChanged=Object.keys(next).some(id=>['dx','dz','angle'].some(key=>next[id][key]!==furnitureTransforms[id][key]));
  furnitureTransforms=next;shift=-(next['central-block']?.dz??0);
  drawFurniture();if(physicalChanged&&lastHeat)setHeatmap(lastHeat);
 }
 function setFurniture(value){
  if(disposed||!Number.isFinite(value)||value===shift)return;
  setFurnitureTransforms({...furnitureTransforms,'central-block':{...furnitureTransforms['central-block'],dz:-value}});
 }
 function clear(){
  if(disposed)return;setPose(null);setTrace([]);setCoverage([]);setTargets(null);setHeatmap(null);
 }
 drawFurniture();drawWalls();
 return{svg,getNativeRegistration:()=>native?{...NATIVE_PLAN_REGISTRATION,viewBox:{...nativeCrop}}:null,setGeometryProgress,setPose,setTrace,setCoverage,setTargets,setHeatmap,setFurniture,setFurnitureTransforms,getFurnitureTransforms:()=>structuredClone(furnitureTransforms),clear,
  dispose(){if(disposed)return;clear();disposed=true;svg.remove();},
 };
}
