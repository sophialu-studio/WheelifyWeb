import {createSimulation,run,metrics,runEntranceTrials} from './simulation.js';
self.onmessage=({data:{id,kind,config,options}})=>{
 try{
  if(kind==='entrance'){self.postMessage({id,result:runEntranceTrials(config,options)});return;}
  const sim=createSimulation(config);run(sim,1200);const door=runEntranceTrials(config,{seed:31,count:25,steps:450});
  self.postMessage({id,result:{sim:{segments:sim.segments},door,values:metrics(sim,door.d)}});
 }catch(error){self.postMessage({id,error:String(error)});}
};
