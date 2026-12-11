import {footprint} from './simulation.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function nearestOnSegment(p,a,b){
 const dx=b.x-a.x,dz=b.z-a.z,length2=dx*dx+dz*dz;
 const t=length2?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/length2)):0;
 return{x:a.x+t*dx,z:a.z+t*dz};
}
// Nearest boundary pair of the simulation footprint and oriented furniture.
// This annotates the model's contact, not a measured physical collision.
export function footprintContact(spec,pose,tolerance=.0025){
 if(!pose||![pose.x,pose.z,pose.heading].every(Number.isFinite))return null;
 const chair=footprint(pose);let best=null;
 for(const obstacle of spec?.obstacles??[]){
  const angle=(obstacle.angle??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const box=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>({x:obstacle.x+x*obstacle.w/2*c-z*obstacle.d/2*s,z:obstacle.z+x*obstacle.w/2*s+z*obstacle.d/2*c}));
  const pairs=[];
  for(const [vertices,edges]of [[chair,box],[box,chair]])for(const p of vertices)for(let i=0;i<edges.length;i++){
   const q=nearestOnSegment(p,edges[i],edges[(i+1)%edges.length]);pairs.push({distance:distance(p,q),point:{x:(p.x+q.x)/2,z:(p.z+q.z)/2}});
  }
  const minimum=Math.min(...pairs.map(p=>p.distance));
  if(minimum>tolerance||best&&minimum>=best.distance)continue;
  const near=pairs.filter(p=>Math.abs(p.distance-minimum)<1e-7),count=near.length;
  best={x:near.reduce((sum,p)=>sum+p.point.x,0)/count,z:near.reduce((sum,p)=>sum+p.point.z,0)/count,distance:minimum,obstacleId:obstacle.id};
 }
 return best;
}
export function contactMarker(spec,event,kind){
 if(!['collision','rotation'].includes(kind))return null;
 const reached=kind==='collision'?event?.collision===true||(event?.contactAtEnd&&event.progress>=1):
  event?.failedTurnCount>0||(event?.visualSweep&&event.rotation?.mode==='illustrative-contact'&&event.progress>=1);
 if(!reached)return null;
 return footprintContact(spec,event.displayPose||event.to);
}
