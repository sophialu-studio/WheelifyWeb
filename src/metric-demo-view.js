import {footprint} from './simulation.js';
import {teleportationGuide} from './teleport-guide.js';
import {contactMarker} from './contact-marker.js';
// Labels and endpoint outlines share the room camera projection; no fake score UI.
export function createMetricDemoView({host,getRoom,spec}){
 let frame=null,event=null,kind=null;
 host.innerHTML='<svg class="metric-projection" aria-hidden="true"><polygon class="intended-footprint"/><g class="metric-targets"></g><g class="metric-distances"></g><g class="coverage-leaders"></g><path class="teleport-jump-guide" fill="none" stroke="#7c8782" stroke-width="2.5" stroke-dasharray="7 7" stroke-linecap="round" opacity="0" data-evidence="symbolic sampling jump; not a physical route"/><circle class="metric-contact-point" r="13" fill="none" stroke="#a95437" stroke-width="2.5" opacity="0" data-evidence="simulation footprint contact"/></svg><div class="metric-motion-label" aria-live="polite"></div><div class="coverage-map-label covered" hidden>Covered free area</div><div class="coverage-map-label free" hidden>Total free area</div>';
 const teleport=host.querySelector('.teleport-jump-guide');
 const contactCircle=host.querySelector('.metric-contact-point');
 const coverageLeaders=host.querySelector('.coverage-leaders');
 const coverageLabels=[host.querySelector('.covered'),host.querySelector('.free')];
 const targets=host.querySelector('.metric-targets'),distances=host.querySelector('.metric-distances');
 const svg=host.querySelector('svg'),poly=host.querySelector('polygon'),label=host.querySelector('.metric-motion-label');
 function draw(){
  frame=null;if(!kind||document.hidden)return;
  const room=getRoom();svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);
  const jump=room&&kind==='teleportation'?teleportationGuide(event,(p,h)=>room.projectPlanPoint(p,h)):null;
  teleport.setAttribute('opacity',jump?.opacity??0);if(jump)teleport.setAttribute('d',jump.path);
  const contact=room?contactMarker(spec,event,kind):null;
  contactCircle.setAttribute('opacity',contact ? .85 : 0);
  if(contact){const q=room.projectPlanPoint(contact,.145);contactCircle.setAttribute('cx',q.x);contactCircle.setAttribute('cy',q.y);contactCircle.setAttribute('data-obstacle',contact.obstacleId);}
  if(room&&(event?.showFootprint||event?.showIntended)){const outline=event.showFootprint?footprint(event.displayPose||event.to):event.rejectedFootprint;poly.setAttribute('points',outline.map(p=>{const q=room.projectPlanPoint(p,.08);return `${q.x},${q.y}`;}).join(' '));poly.style.opacity='1';}else poly.style.opacity='0';
  if(room&&event?.targets)targets.innerHTML=event.targets.map(p=>{const q=room.projectPlanPoint(p,.06);return `<circle cx="${q.x}" cy="${q.y}" r="8" fill="${p.reached?'#168263':'#bf594b'}" stroke="white" stroke-width="2"/>`;}).join('');else targets.replaceChildren();
  if(room&&event?.distanceDemo){const d=event.distanceDemo,a=room.projectPlanPoint(d.start,.13),b=room.projectPlanPoint(d.contact,.13),c=room.projectPlanPoint(d.proposed,.13);distances.innerHTML=`<path d="M${a.x},${a.y}L${c.x},${c.y}" stroke="#b45b40" stroke-width="4" stroke-dasharray="5 5" fill="none"/><path d="M${a.x},${a.y}L${b.x},${b.y}" stroke="#168263" stroke-width="5" fill="none"/>`;}else distances.replaceChildren();
  if(room&&kind==='coverage'){const anchors=[{x:2.55,z:.7},{x:1.55,z:3.85}];let leaders='';coverageLabels.forEach((el,i)=>{const q=room.projectPlanPoint(anchors[i],.08),dy=i===0?-38:38;el.hidden=false;el.style.left=q.x+'px';el.style.top=(q.y+dy)+'px';leaders+=`<path d="M${q.x},${q.y}v${dy*.65}" stroke="#286c55" stroke-width="1.5"/><circle cx="${q.x}" cy="${q.y}" r="3" fill="#286c55"/>`;});coverageLeaders.innerHTML=leaders;}else{coverageLabels.forEach(el=>el.hidden=true);coverageLeaders.replaceChildren();}
  frame=requestAnimationFrame(draw);
 }
 function setKind(next){coverageLabels.forEach(el=>el.hidden=true);kind=next;event=null;host.hidden=!kind;label.textContent='';poly.style.opacity='0';teleport.setAttribute('opacity',0);contactCircle.setAttribute('opacity',0);if(frame!==null)cancelAnimationFrame(frame);frame=null;if(kind&&!document.hidden)draw();}
 function setEvent(next){event=next;label.textContent=kind==='teleportation'?'':next?.annotation||next?.caption||'';if(next?.annotationDetail){const detail=host.ownerDocument.createElement('span');detail.className='metric-annotation-detail';detail.textContent=next.annotationDetail;label.append(detail);}label.classList.toggle('is-count',!!next?.annotation);}
 const visibility=()=>{if(document.hidden){if(frame!==null)cancelAnimationFrame(frame);frame=null;}else if(kind&&frame===null)draw();};
 document.addEventListener('visibilitychange',visibility);
 return{setKind,setEvent,dispose(){setKind(null);document.removeEventListener('visibilitychange',visibility);}};
}
