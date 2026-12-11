import {createMediaPreloader} from './media-preload.js';
import {createLibraryDemo} from './library-demo.js';
import {createApplicationContexts} from './application-contexts.js';
import {createTargetHeatmapLink} from './target-heatmap-link.js';
import {buildCollisionDemo} from './collision-demo.js';
import {buildRotationDemo} from './rotation-demo.js';
import {createMetricDemoView} from './metric-demo-view.js';
import {createNativeFraming} from './native-framing.js';
import {createTransitionTicker} from './transition-ticker.js';
import {createPhoneMotion} from './shared-motion.js';
import {createResearchOverview} from './research-overview.js';
import {createComponentBars} from './component-bars.js';
import {createStoryMotion} from './story-motion.js';
import {createStoryAutoplay} from './story-autoplay.js';
import {createNativeMedia} from './native-media.js';
import {createFloorPlan,NATIVE_PLAN_REGISTRATION} from './floor-plan.js';
import {createPlanExtraction} from './plan-extraction.js';
import {createFurnitureResults} from './furniture-results.js';
import {buildWalkthrough} from './walkthrough.js';
import {createFlowerView} from './flower-view.js';
import {score,normalizeFurnitureTransforms,transformedObstacles} from './simulation.js';
import {sampleFurnitureDemo,settleFurnitureTransforms,FURNITURE_CONTROLS} from './furniture-demo.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const read=async p=>{const r=await fetch(p);if(!r.ok)throw Error(`${p}: ${r.status}`);return r.json();};
let autoplay=null,autoplayFrame=null,demoBaseline=null;
// Observe exploration before the story controller consumes wheel propagation.
addEventListener('wheel',()=>autoplay?.activity(),{capture:true,passive:true});
let room=null,roomState='loading',story=null,scene='home',reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,animation=null,raf=null,animationPausedAt=null,operation=0,shift=0,baseline=null;
const transitionTicker=createTransitionTicker({reduced});
const overview=createResearchOverview({host:$('#research-overview'),reduced});
const componentBands=createComponentBars({host:$('#component-bands'),reduced});
createApplicationContexts({host:$('#application-contexts')});
const libraryDemo=createLibraryDemo({host:$('#library-demo'),reduced});
const slots=JSON.parse($('#native-media-slots').textContent);
const mediaPreloader=createMediaPreloader({slots});
mediaPreloader.keep(['scan']);
const spec=await read('model/room-spec.json');
const walkthrough=buildWalkthrough(spec);
const collisionDemo=buildCollisionDemo(spec),rotationDemo=buildRotationDemo(spec);
const metricDemo=createMetricDemoView({host:$('#metric-demo-overlay'),getRoom:()=>room,spec});
const metricFocusFor=id=>({'metric-o':'collision','metric-c':'coverage','metric-t':'rotation','metric-e':'collision'}[id]||null);
let furnitureTransforms=normalizeFurnitureTransforms(spec),furnitureUserControlled=false,furnitureDemoTime=0;
let lastFurniturePose='',lastCalculatedPose='';
const furnitureResults=createFurnitureResults({host:$('#furniture-results')});
const plan=createFloorPlan($('#floor-plan'),spec);
const allPlans=[plan];
let visibleSegments=[],coveragePoses=[],lastTraceAt=0,lastCoverageAt=0,paintedPose=null,restartSnapshot=null;
function pose(p,alpha=1){paintedPose=p?{...p,alpha}:null;room?.setPose(p,alpha);for(const view of allPlans)view.setPose(p,alpha);}
function traces(segments){room?.setTrace(segments);for(const view of allPlans)view.setTrace(segments);}
function coverage(poses){room?.setCoverage(poses);for(const view of allPlans)view.setCoverage(poses);}
function resetViews(){room?.clear();for(const view of allPlans)view.clear();visibleSegments=[];coveragePoses=[];paintedPose=null;}
function seedWalkComplete(){const points=[walkthrough.start,...walkthrough.walkEvents.map(e=>e.to)].filter(Boolean);visibleSegments=[points];coveragePoses=points.map(p=>({...p}));traces(visibleSegments);coverage(coveragePoses);pose(points.at(-1));}
const smooth=t=>t*t*(3-2*t);
function stopAnimation(){if(raf!==null)cancelAnimationFrame(raf);raf=null;animation=null;animationPausedAt=null;}
function pausePlayback(){if(animation&&animationPausedAt===null)animationPausedAt=performance.now();if(raf!==null)cancelAnimationFrame(raf);raf=null;}
function resumePlayback(){if(document.hidden)return;if(animation&&animationPausedAt!==null&&animation.start!==null)animation.start+=performance.now()-animationPausedAt;animationPausedAt=null;if(animation&&raf===null)raf=requestAnimationFrame(tick);}
function finishEvent(event){
 if(event.kind==='restart')visibleSegments.push([{...event.to}]);
 else{if(!visibleSegments.length)visibleSegments.push([{...event.from}]);visibleSegments.at(-1).push({...event.to});}
 coveragePoses.push({...event.to});pose(event.to);traces(visibleSegments);coverage(coveragePoses);
}
function eventPose(event,t){
 const k=smooth(t);
 if(event.kind==='restart'){const first=t<.5;return{p:first?event.from:event.to,alpha:first?1-smooth(t*2):smooth((t-.5)*2)};}
 if(event.kind==='trial-start')return{p:event.to,alpha:1};
 if(event.from.heading!==event.to.heading){
  // Explain the app's endpoint-tested heading change continuously. Intermediate
  // headings are display interpolation, never swept-turn validation or coverage.
  const delta=event.rotation?.deltaDegrees??((event.to.heading-event.from.heading+540)%360-180);
  return{p:{x:event.from.x+(event.to.x-event.from.x)*k,z:event.from.z+(event.to.z-event.from.z)*k,heading:t===1?event.to.heading:event.from.heading+delta*k},alpha:1};
 }
 return{p:{x:event.from.x+(event.to.x-event.from.x)*k,z:event.from.z+(event.to.z-event.from.z)*k,heading:event.to.heading},alpha:1};
}
function tick(now){
 raf=null;if(!animation||document.hidden)return;
 const a=animation,event=a.events[a.index];if(!event){animation=null;a.done?.();return;}
 if(a.start===null)a.start=now;
 const t=Math.min(1,(now-a.start)/(event.duration||1000)),state=eventPose(event,t);pose(state.p,state.alpha);
 if(a.status==='#walk-status'&&a.events.slice(a.index+1).reduce((sum,e)=>sum+e.duration,0)+(1-t)*event.duration<=1000)$('#walk-budget').hidden=false;
 const out=$(a.status);if(out&&event.caption)out.textContent=event.caption;if(event.illustrative)metricDemo.setEvent({...event,progress:t,...(event.visualSweep?{displayPose:state.p}:{})});
 if(event.kind!=='restart'&&event.kind!=='turn'&&state.alpha>.98){
  if(now-lastTraceAt>75){const copy=visibleSegments.map(s=>s.slice());if(!copy.length)copy.push([event.from]);copy.at(-1).push(state.p);traces(copy);lastTraceAt=now;}
  if(now-lastCoverageAt>200){coveragePoses.push({...state.p});coverage(coveragePoses);lastCoverageAt=now;}
 }
 if(t===1){finishEvent(event);a.index++;a.start=null;}
 raf=requestAnimationFrame(tick);
}
function play(events,status,done){
 stopAnimation();if(!events?.length||roomState!=='ready')return;
 if(reduced){for(const event of events)finishEvent(event);if(events.at(-1)?.illustrative)metricDemo.setEvent(events.at(-1));const out=$(status);if(out)out.textContent='Static movement example · motion reduced.';done?.();return;}
 animation={events,index:0,start:null,status,done};raf=requestAnimationFrame(tick);
}
function startWalk(){$('#walk-budget').hidden=true;resetViews();pose(walkthrough.start);play(walkthrough.walkEvents,'#walk-status',()=>{$('#walk-status').textContent='This excerpt shows only the first few proposals.';$('#walk-budget').hidden=false;});}
function startRestart(){
 resetViews();
 if(restartSnapshot){visibleSegments=structuredClone(restartSnapshot.segments);coveragePoses=structuredClone(restartSnapshot.coverage);if(visibleSegments.length)visibleSegments.at(-1).push({...restartSnapshot.pose});traces(visibleSegments);coverage(coveragePoses);pose(restartSnapshot.pose);}
 else seedWalkComplete();
 const events=walkthrough.restartEvents.map((e,i)=>i===0?{...e,from:{...paintedPose}}:e);
 play(events,'#restart-status',()=>{$('#restart-status').textContent='This separate trace explores the new region without establishing a route from the door.';});
}
function showEntrance(){
 resetViews();const result=walkthrough.entranceResult;
 const candidates=result.trials.filter(t=>t.reached&&t.events.length>1).sort((a,b)=>a.events.length-b.events.length);
 const trial=candidates[0]||result.trials.find(t=>t.reached);
 if(!trial){$('#entrance-status').textContent='No target was reached within this trial budget. Further trials may produce different results.';return;}
 const targetResult={reached:[trial.target],unreached:[]};
 pose(trial.trace[0]);visibleSegments=[[trial.trace[0]]];
 const events=[{kind:'trial-start',from:trial.trace[0],to:trial.trace[0],duration:800},...trial.events.map(e=>({...e,duration:720,caption:'An independent doorway trial tests this target.'}))];
 play(events,'#entrance-status',()=>{room?.setTargets(targetResult);plan.setTargets(targetResult);$('#entrance-status').textContent=`Target reached · ${result.reached.length} of ${result.trials.length} reached in this finite example.`;});
}
// Bundled native media manifest: no network-dependent fallback to generated app UI.

const video=$('#phone-video'),still=$('#phone-image');
const targetHeatmapLink=createTargetHeatmapLink({host:$('#target-heatmap-link'),copy:$('.doorway-results-copy'),video,still});
const nativeFraming=createNativeFraming({still,video,isSettled:phoneSettled,screen:$('#phone-screen'),overlay:$('#heatmap-leaders'),notes:$('.heatmap-notes'),getScene:()=>scene});
const phoneMotion=createPhoneMotion($('#phone-wrap'));
addEventListener('resize',()=>phoneMotion.cancel());
document.addEventListener('visibilitychange',()=>{if(document.hidden)phoneMotion.cancel();});
function phoneSettled(){
 const phone=$('#phone-wrap');
 return phoneMotion.settled()&&!phone.getAnimations().some(animation=>animation.playState==='running');
}
function nativePhoneVisible(){return Number(getComputedStyle($('#phone-wrap')).opacity)>=.99;}
const nativeMedia=createNativeMedia({
 video,still,caption:$('#phone-caption'),slots,onTime:syncRecordedFurniture,
 onState:state=>{targetHeatmapLink.setMediaState(state);nativeFraming.setMediaState(state);document.body.dataset.nativePhase=state.phase;},
 canPlay:()=>!reduced&&!document.hidden&&nativeMedia.getState().key===state[scene]?.screen&&
  (['capture','floorplan','doorway-results'].includes(scene)
   ? phoneMotion.progress()>=(scene==='floorplan'?.78:.94)&&Number(getComputedStyle($('#phone-wrap')).opacity)>=.97
   : !document.body.classList.contains('scene-transitioning')&&nativePhoneVisible()&&phoneSettled()&&
     transitionTicker.isSettled()&&overview.isSettled()&&componentBands.isSettled())
});
const planExtraction=createPlanExtraction({panel:$('#plan-panel'),map:$('#floor-plan'),caption:$('#plan-caption'),video,still,phoneProgress:()=>phoneMotion.progress(),getMedia:()=>nativeMedia.getState(),registration:NATIVE_PLAN_REGISTRATION,onComplete:()=>{if(scene==='plan-copy')story?.go('space',{source:'sequence'});}});
function setScreen(key){
 $('#phone-screen').dataset.screen=key;nativeMedia.setScreen(key);
}

const state={
 overview:{layout:'overview',screen:'cover',mode:'home'},'overview-entry':{layout:'overview',screen:'plan',mode:'explore'},'overview-results':{layout:'overview',screen:'heatmap',mode:'capture'},
 components:{layout:'components',screen:'score',mode:'capture'},'components-total':{layout:'components',screen:'score',mode:'capture'},conclusion:{layout:'conclusion',screen:'cover',mode:'capture'},
 home:{layout:'home',screen:'cover',mode:'home'},capture:{layout:'scan',screen:'scan',mode:'home'},floorplan:{layout:'plan',screen:'plan',mode:'home'},'plan-copy':{layout:'plan',screen:'plan',mode:'home'},
 space:{layout:'walk',screen:'plan',mode:'explore'},walk:{layout:'walk',screen:'plan',mode:'explore'},blocked:{layout:'walk',screen:'plan',mode:'explore'},restart:{layout:'walk',screen:'plan',mode:'explore'},entrance:{layout:'walk',screen:'plan',mode:'entrance'},
 heatmap:{layout:'heatmap',screen:'heatmap',mode:'capture'},'doorway-results':{layout:'heatmap',screen:'doorway-results',mode:'capture'},score:{layout:'score',screen:'score',mode:'capture'},sensitivity:{layout:'sensitivity',screen:'score',mode:'capture'},
 rearrange:{layout:'edit',screen:'edit',mode:'rearrange'},'library-demo':{layout:'edit',screen:'edit',mode:'capture'},'application-contexts':{layout:'edit',screen:'edit',mode:'capture'},share:{layout:'share',screen:'map',mode:'capture'},community:{layout:'community',screen:'community',mode:'capture'}
};
for(const key of ['d','c','e','o','t'])state['metric-'+key]={layout:'metric',screen:'score',mode:'capture'};
function prepareUpcomingMedia(id){
 const ids=$$('.scene').map(node=>node.id),current=state[id]?.screen;
 const upcoming=ids.slice(ids.indexOf(id)+1).map(key=>state[key]?.screen).find(key=>key!==current&&slots[key]?.kind==='video');
 // Keep current warm during handoff; only one distinct upcoming clip is requested.
 mediaPreloader.keep([current,upcoming]);
}
function setScene(next){
 prepareUpcomingMedia(next);
 libraryDemo.setScene(next);
 targetHeatmapLink.setScene(next);
 autoplay?.begin(next);demoBaseline=next==='sensitivity'?{...values}:null;
 const continueWalk=next==='blocked'&&scene==='walk'&&animation;
 if(next==='restart')restartSnapshot=['walk','blocked'].includes(scene)&&paintedPose?{pose:{...paintedPose},segments:structuredClone(visibleSegments),coverage:structuredClone(coveragePoses)}:null;
 if(!continueWalk)stopAnimation();operation++;furnitureResults.invalidate();
 nativeMedia.prepareScreen(state[next].screen);
 const phoneBefore=phoneMotion.capture();
 const previous=scene;transitionTicker.setScene(next,previous);overview.setScene(next,previous);componentBands.setScene(next,previous);document.body.classList.remove('scene-active-'+scene);scene=next;document.body.classList.add('scene-active-'+scene);
 document.body.dataset.scene=scene;const config=state[scene];document.body.dataset.previousLayout=document.body.dataset.layout;document.body.dataset.layout=config.layout;
 setScreen(config.screen);phoneMotion.enter(phoneBefore,reduced);planExtraction.setScene(scene,previous,{reduce:reduced});$('#journey-hint').textContent=scene==='home'?'Scroll to explore':scene==='conclusion'?'Scroll back to revisit':'Scroll when you’re ready';
 furnitureUserControlled=false;furnitureDemoTime=0;lastFurniturePose='';applyFurniturePose({});
 furnitureResults.resetRecorded();lastCalculatedPose='';
 $('#furniture-demo-status').textContent='The reconstruction follows the recorded edits.';
 plan.setGeometryProgress(null);
 metricDemo.setKind(scene==='restart'?'teleportation':scene==='metric-d'?'entrance':metricFocusFor(scene));room?.setMetricFocus(metricFocusFor(scene));room?.setMode(config.mode);room?.setViewTilt(config.layout==='walk'||config.layout==='edit'?.28:null);room?.setRepresentation('model');room?.setWalkView(['walk','blocked','restart'].includes(scene));
 if(!(['walk','blocked','restart','entrance'].includes(scene)&&['walk','blocked','restart','entrance'].includes(previous)))resetViews();
 if(scene==='blocked'&&previous!=='walk'){resetViews();seedWalkComplete();}
 if(scene==='space'){resetViews();}
 
 $('#plan-caption').textContent=['space','floorplan'].includes(scene)?'The same room, viewed from above.':scene==='entrance'?'The same doorway trial, shown in plan.':'Each sampled footprint matches the 3D view.';
 room?.setPointerEnabled(scene==='home');
 const sceneIds=$$('.scene').map(s=>s.id),progress=100*sceneIds.indexOf(scene)/(sceneIds.length-1);
 if(!autoplay?.getState().started)paintReadingProgress(progress);
 window.__wheelify.scene=scene;
}

// Leaders refer only to pixels in the recorded native heatmap.
function alignHeatmap(){
 if(!nativeFraming.alignHeatmap())$('#heatmap-leaders').replaceChildren();
}
let annotationResize;addEventListener('resize',()=>{clearTimeout(annotationResize);annotationResize=setTimeout(alignHeatmap,1800);});

// Show a spatially distributed sample of real trials, retaining both outcomes.
function selectEntranceMetricTrials(trials){
 const reached=trials.filter(t=>t.reached),unreached=trials.filter(t=>!t.reached&&t.target.z>2.5),chosen=[];
 const distance=(a,b)=>(a.target.x-b.target.x)**2+(a.target.z-b.target.z)**2;
 // Seed with the widest reached pair so near-identical successful targets do not overlap.
 let widest=-1,pair=[];
 for(let i=0;i<reached.length;i++)for(let j=i+1;j<reached.length;j++){
  const d=distance(reached[i],reached[j]);if(d>widest){widest=d;pair=[reached[i],reached[j]];}
 }
 chosen.push(...(pair.length?pair:reached.slice(0,2)));
 for(let i=0;i<3;i++){
  const candidates=unreached.filter(t=>!chosen.includes(t));if(!candidates.length)break;
  let best=candidates[0],spread=-1;
  for(const candidate of candidates){const d=chosen.length?Math.min(...chosen.map(t=>distance(candidate,t))):0;if(d>spread){spread=d;best=candidate;}}
  chosen.push(best);
 }
 return chosen;
}
function revealed(id){libraryDemo.reveal(id);targetHeatmapLink.reveal(id);nativeFraming.reveal(id);overview.revealed(id);componentBands.revealed(id);autoplay?.reveal(id);if(id==='heatmap')alignHeatmap();if(id!==scene||document.hidden)return;if(scene==='space')room?.revealGeometry(p=>plan.setGeometryProgress(p));if(scene==='walk')startWalk();if(scene==='restart')startRestart();if(scene==='entrance')showEntrance();if(scene==='metric-o'){resetViews();pose(collisionDemo.start);play(collisionDemo.events,'#collision-status');}if(scene==='metric-t'){resetViews();pose(rotationDemo.start);play(rotationDemo.events, '#rotation-status');}if(scene==='metric-c'){resetViews();coverage([walkthrough.start,...walkthrough.walkEvents.map(e=>e.to),...walkthrough.restartEvents.map(e=>e.to)].filter(Boolean));}if(scene==='metric-d'){resetViews();const trials=walkthrough.entranceResult.trials;const chosen=selectEntranceMetricTrials(trials);metricDemo.setEvent({targets:chosen.map(t=>({...t.target,reached:t.reached})),caption:'Independent trials from the doorway'});}if(scene==='metric-e'){resetViews();pose(collisionDemo.start);const events=collisionDemo.events.map((e,i)=>({...e,annotation:undefined,caption:i===2?'Completed '+collisionDemo.acceptedDistance.toFixed(2)+' m of the intended 0.40 m':'Intended step: 0.40 m',distanceDemo:{start:collisionDemo.start,contact:collisionDemo.contact,proposed:collisionDemo.proposed}}));play(events,'#distance-status');}}
function replayCurrent(action){autoplay?.begin(scene);action();autoplay?.reveal(scene);}
$('#walk-replay').addEventListener('click',()=>replayCurrent(startWalk));$('#restart-replay').addEventListener('click',()=>replayCurrent(startRestart));
const defaults={d:.4,c:.55,e:.4,o:.65,t:.45},values={...defaults};
// CARED is the public vocabulary; legacy keys preserve the tested simulation contract.
const caredSymbol={o:'C',c:'A',t:'R',d:'E',e:'D'};
const metrics=[['o','Collision Avoidance',.10,.60],['c','Area Coverage',.20,.90],['t','Rotation Success',.10,.40],['d','Entrance Reachability',.45,1],['e','Distance Completion',.15,.50]];
$('#score-sliders').innerHTML=metrics.map(([key,name])=>`<div class="slider-row"><span class="slider-symbol">${caredSymbol[key]}</span><label for="parameter-${key}">${name}</label><output id="value-${key}" for="parameter-${key}"></output><input id="parameter-${key}" type="range" min="0" max="100" step="1" value="${values[key]*100}" data-parameter="${key}" aria-describedby="contribution-${key}"><span class="slider-contribution" id="contribution-${key}"></span></div>`).join('')+'<p class="sensitivity-formula"><strong>CARED combines five reference-scaled ratios.</strong><br>The equation uses raw ratios, before individual display caps; the total is capped at 10.</p>';
function updateScore(){for(const[key,,weight,normalizer]of metrics){$('#value-'+key).textContent=Math.round(values[key]*100)+'%';$('#parameter-'+key).value=Math.round(values[key]*100);$('#contribution-'+key).textContent=`${(10*weight*values[key]/normalizer).toFixed(2)} points before the total cap · ${weight*100}% weight${normalizer===1?'':` · reference ${normalizer.toFixed(2)}`}`;}$('#total-score').value=score(values).toFixed(1);}
$$('[data-parameter]').forEach(input=>input.addEventListener('input',()=>{values[input.dataset.parameter]=Number(input.value)/100;updateScore();}));$('#reset-score').addEventListener('click',()=>{Object.assign(values,defaults);updateScore();});updateScore();
const SVG=(inside)=>`<svg viewBox="0 0 450 95" aria-hidden="true">${inside}</svg>`;
const dots=Array.from({length:10},(_,i)=>`<circle cx="${25+i*40}" cy="40" r="10" fill="${i<6?'#6bab8b':'none'}" stroke="${i<6?'#6bab8b':'#b17f73'}"/>`).join('');
$('[data-example=d]').innerHTML=SVG(dots+'<text x="5" y="85" fill="#496357" font-size="14">Reached classifications / sampled destinations</text>');
$('[data-example=c]').innerHTML=SVG(Array.from({length:30},(_,i)=>`<rect x="${i%15*26}" y="${Math.floor(i/15)*26}" width="22" height="22" fill="${i<18?'#a6d2b7':'#e1e5da'}" stroke="#a8b9aa" stroke-width="1"/>`).join('')+'<text x="0" y="85" fill="#496357" font-size="14">Area Coverage counts sampled footprints against floor area.</text>');
$('[data-example=e]').innerHTML=SVG('<path d="M5 45H160M265 45H400" stroke="#267c65" stroke-width="3" fill="none"/><circle cx="160" cy="45" r="7" fill="#267c65"/><circle cx="265" cy="45" r="7" fill="#267c65"/><text x="180" y="30" font-size="12" fill="#496357">teleportation</text><text x="7" y="85" fill="#496357" font-size="14">Movement adds distance; teleportation adds none.</text>');
$('[data-example=o]').innerHTML=SVG('<path d="M10 40H200" stroke="#267c65" stroke-width="3"/><rect x="220" y="5" width="38" height="65" fill="#dfd6c6"/><path d="M200 25v30M190 40h20" stroke="#b27460" stroke-width="2"/><text x="5" y="90" fill="#496357" font-size="14">Count iterations with and without contact.</text>');
$('[data-example=t]').innerHTML=SVG('<rect x="30" y="15" width="65" height="40" rx="3" fill="#d5e5d8" stroke="#267c65"/><rect x="180" y="15" width="65" height="40" rx="3" fill="none" stroke="#267c65" transform="rotate(40 212 35)"/><text x="5" y="90" fill="#496357" font-size="14">Accepted final headings / attempted turns</text>');
let worker=null,requestId=0;const pending=new Map();try{worker=new Worker(new URL('./evaluation-worker.js',import.meta.url),{type:'module'});worker.onmessage=({data})=>{const task=pending.get(data.id);if(!task)return;pending.delete(data.id);data.error?task.reject(Error(data.error)):task.resolve(data.result);};worker.onerror=()=>{for(const t of pending.values())t.reject(Error('Calculation unavailable'));pending.clear();worker?.terminate();worker=null;};}catch{}
function calculate(config){return new Promise((resolve,reject)=>{if(!worker){reject(Error('Calculation unavailable'));return;}const id=++requestId;pending.set(id,{resolve,reject});worker.postMessage({id,kind:'compare',config});});}
function applyFurniturePose(poses){
 const next=normalizeFurnitureTransforms(spec,poses),signature=JSON.stringify(next);
 furnitureTransforms=next;shift=next['central-block'].dz;
 if(signature!==lastFurniturePose){room?.setFurnitureTransforms(next);plan.setFurnitureTransforms(next);lastFurniturePose=signature;}
 for(const c of FURNITURE_CONTROLS){
  const value=Math.round(next[c.item][c.field]/c.scale),input=$('#'+c.id),out=$('#'+c.output);
  if(Number(input.value)!==value)input.value=value;
  const label=String(value)+(c.unit==='°'?'°':' cm');if(out.textContent!==label)out.textContent=label;
 }
}
function syncRecordedFurniture({key,time}){
 if(key!=='edit'||scene!=='rearrange'||furnitureUserControlled)return;
 // Map the shortened native pause back to the original choreography clock.
 time=time<6?time:time+1.6;
 furnitureDemoTime=time;const sample=sampleFurnitureDemo(time,{reduced});applyFurniturePose(sample.transforms);
 if($('#furniture-demo-status').textContent!==sample.stage)$('#furniture-demo-status').textContent=sample.stage;
 furnitureResults.syncRecorded({time,resultVisible:sample.resultVisible});
}
function takeFurnitureControl(){furnitureUserControlled=true;nativeMedia.pause();operation++;furnitureResults.beginManual({before:baseline?.values.total});}
function settleFurnitureSelection(){applyFurniturePose(settleFurnitureTransforms(furnitureTransforms));}
function setFurnitureShift(value){
 operation++;applyFurniturePose({...furnitureTransforms,'central-block':{...furnitureTransforms['central-block'],dz:Math.min(.55,Math.max(0,value))}});
 room?.clear();
}
async function recalculateFurniture({valid=()=>true}={}){
 if(roomState!=='ready'||!valid()||scene!=='rearrange')return false;
 settleFurnitureSelection();
 const token=++operation,resultToken=furnitureResults.beginCalculation({before:baseline?.values.total});
 const config={...spec,seed:42,obstacles:transformedObstacles(spec,furnitureTransforms)};
 const current=()=>token===operation&&scene==='rearrange'&&valid();
 // A cancelled request may release only its own busy state, never a newer calculation.
 const discard=()=>{if(furnitureResults.getState().revision===resultToken)furnitureResults.invalidate();return false;};

 try{
  if(!baseline)baseline=await calculate({...spec,seed:42});
  if(!current())return discard();
  const result=await calculate(config);
  if(!current())return discard();
  furnitureResults.completeCalculation(resultToken,{before:baseline.values.total,after:result.values.total});
  room?.setTargets(result.door);plan.setTargets(result.door);return true;
 }catch{
  if(current())furnitureResults.failCalculation(resultToken);
  else discard();
  return false;
 }
}
for(const c of FURNITURE_CONTROLS){
 const input=$('#'+c.id);
 input.addEventListener('input',()=>{
  takeFurnitureControl();const poses=settleFurnitureTransforms(furnitureTransforms);
  poses[c.item]={...poses[c.item],[c.field]:Math.min(c.max,Math.max(0,Number(input.value)))*c.scale,lift:reduced?0:.025,selected:reduced?0:.7};
  applyFurniturePose(poses);room?.clear();plan.clear();
  $('#furniture-demo-status').textContent='Independent model exploration · recording paused.';
  
 });
 input.addEventListener('change',()=>{settleFurnitureSelection();const signature=JSON.stringify(furnitureTransforms);if(signature!==lastCalculatedPose){lastCalculatedPose=signature;recalculateFurniture();}});input.addEventListener('blur',settleFurnitureSelection);
}

// R14 paper-cut thread replaces the competing procedural flower.
let flower=null,flowerFrame=null,flowerTime=0,lastFlower=0;$('#flower-stage').hidden=true;
function flowerTick(now){flowerFrame=null;if(!flower||document.hidden)return;if(!lastFlower||now-lastFlower>32){flowerTime+=lastFlower?Math.min(now-lastFlower,40):0;lastFlower=now;flower.render({angle:reduced?0:Math.sin(flowerTime/11000)*.12,bloom:0});}if(!reduced)flowerFrame=requestAnimationFrame(flowerTick);}
function resumeFlower(){if(flowerFrame===null)flowerFrame=requestAnimationFrame(flowerTick);}
function pauseFlower(){if(flowerFrame!==null)cancelAnimationFrame(flowerFrame);flowerFrame=null;lastFlower=0;}
function setMotion(value){reduced=value;libraryDemo.setReduced(value);if(value){phoneMotion.cancel();planExtraction.settle();}transitionTicker.setReduced(value);overview.setReduced(value);componentBands.setReduced(value);autoplay?.reduce(value);document.body.classList.toggle('reduced',value);$('#motion-toggle').textContent=value?'Motion reduced':'Motion on';$('#motion-toggle').setAttribute('aria-pressed',String(value));room?.setReduced(value);story?.setReduced(value);pauseFlower();resumeFlower();if(animation&&value){const a=animation;stopAnimation();for(const e of a.events.slice(a.index))finishEvent(e);a.done?.();}nativeMedia.setReduced(value);}
$('#motion-toggle').addEventListener('click',()=>setMotion(!reduced));matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',e=>setMotion(e.matches));
document.addEventListener('visibilitychange',()=>{if(document.hidden){pausePlayback();pauseFlower();}else{resumePlayback();resumeFlower();}});
window.__wheelify={scene,roomState,ready:false,getPose:()=>paintedPose,getRoomPose:()=>room?.getPose(),getTrace:()=>visibleSegments,getCoverage:()=>coveragePoses,score:()=>({...values,total:score(values)}),walkthrough};
setMotion(reduced);setScreen('cover');document.body.dataset.layout='home';document.body.classList.add('scene-active-home');
story=createStoryMotion({sections:$$('.scene'),onScene:setScene,onBeforeScene:(from,to)=>{const fixedPhoneHandoff=(from==='heatmap'&&to==='doorway-results')||(from==='doorway-results'&&to==='heatmap')||(from==='share'&&to==='community')||(from==='community'&&to==='share');const durations=[transitionTicker.beforeScene(from,to),overview.beforeScene(from,to),componentBands.beforeScene(from,to),fixedPhoneHandoff?phoneMotion.fadeOut(reduced):null].filter(Number.isFinite);return durations.length?Math.max(...durations):null;},onReveal:revealed,onSettleTimeout:()=>{phoneMotion.cancel();planExtraction.settle();},onNavigate:(id,source)=>{if(source!=='auto')autoplay?.activity();},isSettled:()=>planExtraction.isSettled()&&transitionTicker.isSettled()&&phoneSettled()&&overview.isSettled()&&componentBands.isSettled()&&(!room||room.isSettled()),reduced});
$$('[data-go]').forEach(b=>b.addEventListener('click',()=>story.go(b.dataset.go)));window.__wheelify.go=id=>story.go(id);window.__wheelify.getPacingState=()=>story.getPacingState();window.__wheelify.getAnimation=()=>animation?{index:animation.index,count:animation.events.length}:null;
try{const {createRoomView}=await import('./room-view.js');room=await createRoomView($('#room-canvas'),spec);roomState='ready';room.setReduced(reduced);room.setMetricFocus(metricFocusFor(scene));room.setPointerEnabled(scene==='home');room.setMode(state[scene].mode);room.setViewTilt(state[scene].layout==='walk'?.28:null);room.setRepresentation('model');room.setWalkView(['walk','blocked','restart'].includes(scene));if(scene==='blocked')seedWalkComplete();if(!document.body.classList.contains('scene-transitioning'))revealed(scene);}catch(error){roomState='failed';$('.stage').classList.add('failed');$('#room-caption').textContent='Saved reconstruction · 3D could not load';console.error(error);}
for(const c of FURNITURE_CONTROLS)$('#'+c.id).disabled=roomState!=='ready';$('#walk-replay').disabled=roomState!=='ready';$('#restart-replay').disabled=roomState!=='ready';window.__wheelify.roomState=roomState;resumeFlower();

// Optional guided playback is interrupted by genuine exploration, then resumes
// after an idle/read interval. It never requires a second Play click after a drag.
const tourControl=$('#autoplay-toggle'),tourStatus=$('#autoplay-status');
let lastTourLabel='';
function paintReadingProgress(progress){
 const value=Math.max(0,Math.min(100,progress));
 $('#reading-progress').value=value;
 $('#reading-progress').setAttribute('aria-valuetext',`${Math.round(value)}% of the portfolio`);
 $('#pencil-fill').style.transform=`scaleX(${value/100})`;
}
function tourUI(s){
 $('#scene-previous').disabled=scene==='home';
 $('#scene-next').disabled=scene==='conclusion'||document.body.classList.contains('scene-transitioning');
 if(s.started)paintReadingProgress(s.progress*100);
 const label=s.reduced?'Motion reduced':!s.enabled?(s.ended?'Tour complete':'Manual exploration'):s.waiting?'Explore · resumes shortly':'Guided tour';
 if(label!==lastTourLabel){tourStatus.textContent=label;lastTourLabel=label;}
 tourControl.textContent=s.enabled?'Pause':s.ended?'Replay':'Play';
 tourControl.setAttribute('aria-label',s.enabled?'Pause autoplay':s.ended?'Replay autoplay':'Resume autoplay');
 tourControl.title=tourControl.getAttribute('aria-label');
}
function demonstrateScore(t){
 if(!demoBaseline)demoBaseline={...values};
 const phase=t<.5?t*2:(t-.5)*2,key=t<.5?'d':'c';
 // One small change at a time, ease out and back to its starting value.
 const pulse=Math.sin(Math.PI*phase)**2;
 Object.assign(values,demoBaseline);
 values[key]=Math.min(1,demoBaseline[key]+(key==='d'?.08:.06)*pulse);
 updateScore();
}
function demonstrateFurniture(t,valid){
 if(!valid()||roomState!=='ready')return false;
 setFurnitureShift(.10*smooth(t));
 // Leave the demonstrated arrangement in place. User edits are never restored.
 return t===1?recalculateFurniture({valid}):undefined;
}
const STORY_DWELL={home:8820,overview:15280,capture:9560,floorplan:7800,'plan-copy':Infinity,space:2000,walk:16100,blocked:5200,restart:9390,'overview-entry':1660,entrance:3330,heatmap:7230,'doorway-results':14281,'overview-results':2980,components:360,'metric-o':7680,'metric-c':4710,'metric-t':7200,'metric-d':5040,'metric-e':7040,'components-total':3720,score:4300,sensitivity:6890,rearrange:21730,'library-demo':7840,'application-contexts':4150,share:8060,community:7080,conclusion:6200};
autoplay=createStoryAutoplay({clickOnly:true,completionHold:{overview:{delay:800,complete:()=>overview.isSettled()},space:{delay:2000,complete:()=>true},capture:{delay:0,complete:()=>{const media=nativeMedia.getState();return media.key==='scan'&&(media.held||media.ended||!!media.error);}},components:{delay:1000,complete:()=>componentBands.isSettled()},floorplan:{delay:2000,complete:()=>{
 const media=nativeMedia.getState();
 // The prepared plan clip ends with a one-second still hold. Start the
 // two-second reading interval when motion ends, not when that hold ends.
 return media.key==='plan'&&!media.busy&&media.held || media.key==='plan'&&media.duration>0&&media.time>=media.duration-1&&!nativeFraming.getState().focusing;
}}},manualActive:()=>!!animation||nativeFraming.getState().focusing||libraryDemo.getState().running||(nativePhoneVisible()&&nativeMedia.getState().key===state[scene]?.screen&&nativeMedia.getState().playing),ids:$$('.scene').map(s=>s.id),advance:id=>story.go(id,{source:'auto'}),demo:demonstrateScore,
 pauseClock:()=>scene==='plan-copy'||document.body.classList.contains('scene-transitioning'),
 // A click can wait for native evidence; it never pauses or alters that evidence.
 busy:()=>nativePhoneVisible()&&nativeMedia.getState().key===state[scene]?.screen&&
  (nativeMedia.getState().busy||nativeMedia.getState().blocked||nativeFraming.getState().focusing),onState:tourUI,
 // User stopwatch laps, in scene order; plan-copy advances itself on completion.
 dwell:STORY_DWELL});
autoplay.begin(scene);autoplay.reduce(reduced);autoplay.hide(document.hidden);
if(!document.body.classList.contains('scene-transitioning'))autoplay.reveal(scene);
autoplay.enable(false);
function autoTick(){autoplayFrame=null;if(document.hidden)return;autoplay.tick();tourUI(autoplay.getState());autoplayFrame=requestAnimationFrame(autoTick);}
function startAutoClock(){if(autoplayFrame===null&&!document.hidden)autoplayFrame=requestAnimationFrame(autoTick);}
function toggleTour(){
 const enable=!autoplay.getState().enabled;
 // Play is an explicit opt-in to motion. Pause must preserve reduced motion.
 if(enable&&reduced)setMotion(false);
 if(enable)nativeMedia.authorizePlayback();
 autoplay.enable(enable);
}
const sceneNavigationIds=$$('.scene').map(node=>node.id);
function moveScene(direction){
 const index=sceneNavigationIds.indexOf(scene),next=index+direction;
 if(next<0||next>=sceneNavigationIds.length)return;
 if(direction>0&&document.body.classList.contains('scene-transitioning'))return;
 nativeMedia.authorizePlayback();story.go(sceneNavigationIds[next],{source:'button'});
}
$('#scene-previous').addEventListener('click',()=>moveScene(-1));
$('#scene-next').addEventListener('click',()=>moveScene(1));
tourControl.addEventListener('click',()=>{if(scene==='home'&&!autoplay.getState().enabled)startTour();else toggleTour();});
function startTour(){
 if(reduced)setMotion(false);
 nativeMedia.authorizePlayback();
 autoplay.enable(true);
 story.go('overview',{source:'auto'});
}
$('#hero-autoplay').addEventListener('click',startTour);
const interactive=e=>e.target?.closest?.('input,button,select,textarea,[contenteditable]');
const tourAction=e=>e.target?.closest?.('#hero-autoplay,#autoplay-toggle,#scene-previous,#scene-next');
addEventListener('pointerdown',e=>{if(tourAction(e))return;if(interactive(e))autoplay.hold('pointer-'+e.pointerId);else autoplay.activity();},{passive:true});
addEventListener('pointerup',e=>autoplay.release('pointer-'+e.pointerId),{passive:true});
addEventListener('pointercancel',e=>autoplay.release('pointer-'+e.pointerId),{passive:true});
addEventListener('keydown',e=>{if(tourAction(e))return;if(e.key==='Escape'){autoplay.enable(false);return;}if(interactive(e))autoplay.hold('key-'+e.code);else autoplay.activity();});
addEventListener('keyup',e=>autoplay.release('key-'+e.code));
addEventListener('input',e=>{if(interactive(e))autoplay.activity();});
addEventListener('blur',()=>autoplay.releaseAll());
document.addEventListener('visibilitychange',()=>{autoplay.hide(document.hidden);if(document.hidden){if(autoplayFrame!==null)cancelAnimationFrame(autoplayFrame);autoplayFrame=null;autoplay.releaseAll();}else startAutoClock();});
window.__wheelify.getAutoplay=()=>autoplay.getState();
window.__wheelify.setAutoplay=value=>autoplay.enable(value);
window.__wheelify.getFurnitureState=(id)=>room?.getFurnitureState(id);
window.__wheelify.getFurnitureDemo=()=>({time:furnitureDemoTime,userControlled:furnitureUserControlled,transforms:structuredClone(furnitureTransforms)});
window.__wheelify.previewLook=options=>room?.previewLook(options);
startAutoClock();

window.__wheelify.getRenderState=()=>room?.getRenderState();

window.__wheelify.getMaterialState=()=>room?.getMaterialState();

window.__wheelify.getOverview=()=>overview.getState();
window.__wheelify.getComponentBands=()=>componentBands.getState();

window.__wheelify.getTransitionTicker=()=>transitionTicker.getState();

// Media diagnostics expose actual preparation, held and failure states.
window.__wheelify.getNativeMedia=()=>nativeMedia.getState();
addEventListener('pagehide',event=>{if(!event.persisted){nativeMedia.dispose();mediaPreloader.dispose();}});

window.__wheelify.getNativeFraming=()=>nativeFraming.getState();

window.__wheelify.getPlanExtraction=()=>planExtraction.getState();

addEventListener('click',e=>{if(scene==='floorplan'&&!document.body.classList.contains('scene-transitioning')&&!e.target.closest('button,input,a'))story.go('plan-copy');});

window.__wheelify.getPreloadedMedia=()=>mediaPreloader.getState();

// Recover a browser-denied recording on a real gesture, never on a timer.
addEventListener('click',()=>{if(nativeMedia.getState().blocked)nativeMedia.authorizePlayback();},{capture:true});
addEventListener('keydown',e=>{if(!e.repeat&&(e.key===' '||e.key==='Enter')&&nativeMedia.getState().blocked)nativeMedia.authorizePlayback();},{capture:true});

// Release the opening cover only after real assets and the title layout are ready.
if(roomState!=='ready')window.__wheelifyLoading.fail(new Error('Room reconstruction unavailable'));
else window.__wheelifyLoading.complete({renderReady:room.firstFrame,isSettled:()=>!!document.querySelector('#home .scene-content.is-current')&&!document.body.classList.contains('scene-transitioning')&&room.isSettled(),onReady:()=>{window.__wheelify.ready=true;}});
