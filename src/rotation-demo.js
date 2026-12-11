import { collides, footprint } from './simulation.js';
const copy=p=>({x:p.x,z:p.z,heading:p.heading});
/**
 * Authored visual explanation of a rejected final orientation. The real model's
 * collides() predicate classifies the intended endpoint. A separate sampled
 * angular sweep makes the geometric obstruction visible; it is NOT a new engine
 * rule, stochastic trial, or score result. The chair never translates.
 */
export function buildRotationDemo(spec){
 const start={x:1.18,z:3.18,heading:180},intended={...start,heading:145};
 if(collides(spec,start))throw new RangeError('Rotation demonstration start no longer fits this room.');
 if(!collides(spec,intended))throw new RangeError('Room geometry no longer supports the selected rejected-turn example.');
 const stepDegrees=.02;let low=0,high=null;
 for(let angle=stepDegrees;angle<=35+1e-8;angle+=stepDegrees){
  if(collides(spec,{...start,heading:start.heading-angle})){high=angle;break;}low=angle;
 }
 if(high===null)throw new RangeError('The selected angular path has no obstruction.');
 for(let i=0;i<20;i++){
  const middle=(low+high)/2;
  if(collides(spec,{...start,heading:start.heading-middle}))high=middle;else low=middle;
 }
 const contact={...start,heading:start.heading-low},rejectedFootprint=footprint(intended);
 const intendedDegrees=Math.abs(intended.heading-start.heading),contactDegrees=Math.abs(contact.heading-start.heading);
 const intendedLabel=`Intended turn: ${intendedDegrees.toFixed(0)}°`,contactLabel=`Contact after ${contactDegrees.toFixed(1)}°`;
 const event=(from,to,duration,caption,extra={})=>({kind:'turn',from:copy(from),to:copy(to),duration,caption,distance:0,illustrative:true,
  source:'simulation.collides',visualSweep:true,showFootprint:true,failedTurnCount:0,...extra});
 const events=[
  event(start,start,300,intendedLabel,{hold:true,annotation:intendedLabel}),
  event(start,contact,1650,intendedLabel,{annotation:intendedLabel,rotation:{deltaDegrees:contact.heading-start.heading,mode:'illustrative-contact'}}),
  event(contact,contact,1200,contactLabel,{hold:true,annotation:contactLabel,failedTurnCount:1}),
  event(contact,contact,2200,'Failed turn +1',{hold:true,annotation:'Failed turn +1',annotationDetail:`${intendedDegrees.toFixed(0)}° intended · ${contactDegrees.toFixed(1)}° completed`,failedTurnCount:1,
   showIntended:true,intendedPose:copy(intended),rejectedFootprint,endpointOnly:true,turnSucceeded:false}),
 ];
 return{events,start:copy(start),contact:copy(contact),intended:copy(intended),currentFootprint:footprint(contact),rejectedFootprint,
  intendedHeading:intended.heading,headingChange:intended.heading-start.heading,visibleHeadingChange:contact.heading-start.heading,
  duration:events.reduce((sum,e)=>sum+e.duration,0),failedTurnDelta:1,turnAttemptDelta:1,successfulTurnDelta:0,
  illustrative:true,endpointOnly:true,visualSweep:true,sweepSampleDegrees:stepDegrees,annotation:'Failed turn +1',
  explanation:'The intended final footprint overlaps storage. This illustration turns only to geometric contact; the scoring model tests final orientations, not a swept rotation. No score is changed.'};
}
