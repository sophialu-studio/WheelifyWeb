import {CHAIR, CONSTANTS, collides, createSimulation, step, runEntranceTrials} from './simulation.js';

// A selected, reproducible educational excerpt. The initial pose, opening
// pose-change, and explicit restart location are authored for clarity. Between
// those boundaries, every proposal/contact/heading comes from simulation.step.
// This is neither native footage nor a claim about a randomly chosen outcome.
const copy=p=>({x:p.x,z:p.z,heading:p.heading});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// Slightly livelier walking; keep entrance, teleportation and explanatory holds.
const WALK_RATE=1.15;
function beat(kind,from,to,duration,caption,extra={}){
 if((kind==='move'||kind==='turn')&&!extra.hold)duration=Math.round(duration/WALK_RATE);
 if(kind==='move'&&!extra.hold&&distance(from,to)>0)duration=Math.round(duration/1.3);
 return {kind,from:copy(from),to:copy(to),duration,caption,
  distance:kind==='restart'?0:distance(from,to),illustrative:true,...extra};
}
function sampledExcerpt(spec,start,seed,count){
 if(collides(spec,start))return null;
 const state=createSimulation({...spec,seed});
 state.chair=copy(start);state.segments=[[copy(start)]];state.visited.clear();
 const events=[];
 for(let i=0;i<count;i++){
  const event=step(state);
  // The chosen excerpt must contain no undisclosed random relocation.
  if(!event||event.kind==='restart')return null;
  events.push(event);
 }
 return events;
}
function drawableEvents(source,{stage,moveMs,turnMs,rejectedMs}){
 const events=[];
 source.forEach((raw,index)=>{
  const contact={x:raw.to.x,z:raw.to.z,heading:raw.from.heading};
  const common={sourceStage:stage,sourceStep:index+1,proposedDistance:CONSTANTS.step,collision:Boolean(raw.collision)};
  // Simulator1 first moves towards contact, then samples a heading. Separate
  // those operations: a renderer must never turn first and sweep a new diagonal.
  if(raw.distance>1e-8){
   events.push(beat('move',raw.from,contact,moveMs,
    raw.collision?'The 0.4 m proposal advances only as far as contact allows.':'Advance 0.4 m along the current heading.',
    {...common,acceptedDistance:raw.distance}));
  }
  if(raw.collision){
   const accepted=raw.from.heading!==raw.to.heading;
   events.push(beat('turn',contact,raw.to,accepted?turnMs:rejectedMs,
    accepted?`At contact, the sampled ${raw.to.heading}° heading passes the final-pose check.`:'This heading does not fit. Sample another from the same position.',
    {...common,attemptedTurn:true,turnSucceeded:Boolean(raw.turnSucceeded),endpointTested:true,blocked:!raw.turnSucceeded}));
  }
 });
 return events;
}
// Endpoint-valid poses need not admit a physical rotation between them. Audit
// both angular directions at 0.1-degree resolution; never label samples a proof.
function auditRotation(spec,event){
 if(event.kind!=='turn'||event.from.heading===event.to.heading)return;
 const positive=(event.to.heading-event.from.heading+360)%360;
 const directions=[positive,positive-360].map(deltaDegrees=>{
  const intervals=Math.ceil(Math.abs(deltaDegrees)/.1);
  let collisions=0,firstCollisionHeading=null;
  for(let i=0;i<=intervals;i++){
   const heading=event.from.heading+deltaDegrees*i/intervals;
   if(collides(spec,{...event.from,heading})){
    collisions++;firstCollisionHeading??=heading;
   }
  }
  return {deltaDegrees,samples:intervals+1,collisions,firstCollisionHeading};
 });
 const clear=directions.filter(d=>d.collisions===0).sort((a,b)=>Math.abs(a.deltaDegrees)-Math.abs(b.deltaDegrees))[0];
 event.rotation={mode:clear?'sampled-clear':'endpoint-only',sampleDegrees:.1,
  deltaDegrees:clear?.deltaDegrees??null,directions};
}
function passageInfo(spec){
 const bed=spec.obstacles.find(o=>o.id==='central-block');
 const shelf=spec.obstacles.find(o=>o.id==='right-upper');
 const desk=spec.obstacles.find(o=>o.id==='right-lower');
 const gap=o=>bed&&o?o.x-o.w/2-(bed.x+bed.w/2):null;
 return {approachWidth:gap(shelf),forwardGap:gap(desk),chairWidth:CHAIR.width,
  spanAt10Degrees:CHAIR.width*Math.cos(Math.PI/18)+CHAIR.length*Math.sin(Math.PI/18),
  meaning:'The final forward proposal meets the right-side desk where the gap beside the bed narrows; this is a local geometric observation, not a global inaccessibility proof.'};
}
export function buildWalkthrough(spec){
 const entranceResult=runEntranceTrials(spec,{seed:31,count:24,steps:400});
 const notes={
  educational:true,status:'ready',
  provenance:'Selected seeded browser-simulation excerpts from authored valid placements, with an authored opening pose-change and staged sampling restart; not native app trajectories.',
  sampling:'85% forward proposal; 15% random valid-placement restart. Twenty consecutive collision-and-failed-turn steps can separately force a restart.',
  restart:'This staged restart illustrates a new sample. Its timing/location are chosen for explanation; no physical connecting route or travel distance is added.',
  heatmap:'Separate independent entrance trials supply this educational field; general visited-floor coverage is not the native heatmap.',
  walkSeed:3363,walkIterations:7,lowerSeed:8,lowerIterations:4,
  narrowPassage:passageInfo(spec),
  limitations:['The first large pose-change and the restart boundary are authored, not outputs of the selected random stream.','Most accepted headings have no collision-free sampled in-place rotation in either direction. Keep the visual present, but distinguish discrete algorithmic heading changes from physical chair turns; only sampled-clear rotations have an interpolated angular path.','A blocked proposal or finite failed trials do not prove global physical inaccessibility.','Video-derived reconstruction and browser collision checks approximate the original scan/app.']
 };
 if(!spec.entrance){notes.status='no-valid-doorway-sequence';return{start:null,walkEvents:[],restartEvents:[],entranceResult,notes};}
 // Just inside the doorway. The earlier z=.48 entrance strip could not support
 // the requested varied route under collision-only turns. At z=.70 the same
 // unchanged room admits the selected sequence and its large bedward pose change.
 const start={x:spec.entrance.x-.12,z:Math.max(spec.entrance.z+.45,CHAIR.length/2+.005),heading:0};
 const bedward={...start,heading:180};
 const source=sampledExcerpt(spec,bedward,notes.walkSeed,notes.walkIterations);
 if(collides(spec,start)||!source||distance(start,spec.entrance)>.8){
  notes.status='no-valid-doorway-sequence';return{start:null,walkEvents:[],restartEvents:[],entranceResult,notes};
 }
 const walkEvents=[
  beat('trial-start',start,start,620,'Begin just inside the doorway.'),
  beat('turn',start,bedward,1090,'The demonstration begins with a heading towards the bed.',{endpointTested:true,authoredPoseChange:true}),
  ...drawableEvents(source,{stage:'doorway-excerpt',moveMs:1240,turnMs:990,rejectedMs:540})
 ];
 const end=copy(walkEvents.at(-1).to);
 walkEvents.push(beat('move',end,end,1050,'At this narrowing, the chair remains at its last valid position.',{hold:true,blocked:true}));
 // The lower-room anchor is an intentionally chosen valid sampling placement.
 // It is not a trajectory connecting the two regions or a forced random draw.
 const lower={x:Math.min(1.25,spec.width*.4),z:spec.depth-.71,heading:0};
 const lowerSource=sampledExcerpt(spec,lower,notes.lowerSeed,notes.lowerIterations);
 const restartEvents=[];
 if(lowerSource&&lower.z>end.z+.5){
  restartEvents.push(beat('restart',end,lower,1120,'Teleportation selects a new valid position in another region.',{reason:'illustrative-sampling',disconnected:true}));
  restartEvents.push(...drawableEvents(lowerSource,{stage:'lower-excerpt',moveMs:840,turnMs:790,rejectedMs:450}));
  const finish=copy(restartEvents.at(-1).to);
  restartEvents.push(beat('move',finish,finish,930,'The new trace explores this region without a connecting route from the doorway.',{hold:true}));
 }else{
  notes.status='no-valid-lower-restart';notes.limitations.push('The selected lower sequence no longer fits this geometry; do not substitute a fabricated route.');
 }
 const headingEvents=[...walkEvents,...restartEvents].filter(e=>e.kind==='turn'&&e.from.heading!==e.to.heading);
 headingEvents.forEach(e=>auditRotation(spec,e));
 notes.rotationAudit={sampleDegrees:.1,acceptedHeadingChanges:headingEvents.length,
  sampledClear:headingEvents.filter(e=>e.rotation.mode==='sampled-clear').length,
  endpointOnly:headingEvents.filter(e=>e.rotation.mode==='endpoint-only').length,
  guidance:'Keep the chair visible for ordinary moves and heading decisions. Interpolate only a sampled-clear angular path; endpoint-only decisions need a discrete/symbolic heading representation, not a purported collision-free physical rotation. Reserve disappearance/relocation for the explicitly nonphysical restart.'};
 notes.corridorDistance=walkEvents.reduce((n,e)=>n+e.distance,0);
 notes.restartDistance=restartEvents.reduce((n,e)=>n+e.distance,0);
 notes.walkDuration=walkEvents.reduce((n,e)=>n+e.duration,0);
 notes.restartDuration=restartEvents.reduce((n,e)=>n+e.duration,0);
 notes.stages=['doorway','bedward pose','contact and new heading','narrow passage','held obstruction','separate sampling restart','lower-region exploration'];
 return {start,walkEvents,restartEvents,entranceResult,notes};
}
