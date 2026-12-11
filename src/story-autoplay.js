// Time-weighted progress follows the same clock as automatic navigation.
export function timedTourProgress(ids,dwell,id,elapsed,ended=false){
 const steps=ids.filter(key=>key!=='home');
 const duration=key=>Number.isFinite(dwell[key])?Math.max(0,dwell[key]):key==='plan-copy'?1450:8500;
 const total=steps.reduce((sum,key)=>sum+duration(key),0),index=steps.indexOf(id);
 if(ended)return 1;
 if(index<0||!total)return 0;
 const before=steps.slice(0,index).reduce((sum,key)=>sum+duration(key),0);
 return Math.min(.99999,(before+Math.min(duration(id),Math.max(0,elapsed)))/total);
}
// Guided playback has one clock. Read time starts only after content is revealed.
// Interaction, background tabs and held controls never consume that time.
// A paused/ended/failed or off-scene recording must not lock the tour. An active
// recording also remains busy while buffering (paused=false, readyState may drop).
export function isAutoplayMediaBusy({relevant=false,visible=false,source='',paused=true,ended=false,error=null}={}){
 return relevant&&visible&&!!source&&!paused&&!ended&&!error;
}
export function createStoryAutoplay({ids,now=()=>performance.now(),advance,demo=()=>{},furnitureDemo=null,pauseClock=()=>false,busy=()=>false,onState=()=>{},dwell={},idleMs=8000,clickOnly=false,manualActive=()=>false,completionHold={}}){
 let started=false,enabled=false,reduced=false,hidden=false,ready=false,id=ids[0],elapsed=0,last=now(),idleUntil=0,touched=false,demoDone=false,ended=false;
 let completionElapsed=0;
 let demoVersion=0,furniturePending=false,resultReadRemaining=0,busyWasActive=false,postBusyReadRemaining=0;
 const holds=new Set();
 const duration=()=>dwell[id]??8500;
 const state=()=>({started,progress:timedTourProgress(ids,dwell,id,elapsed,ended),enabled,reduced,hidden,ready,id,elapsed,remaining:Math.max(0,duration()-elapsed),waiting:holds.size>0||now()<idleUntil,held:holds.size,touched,demoDone,ended,furniturePending,resultReadRemaining,postBusyReadRemaining});
 const notify=()=>onState(state());
 function activity(){touched=true;demoVersion++;furniturePending=false;idleUntil=now()+idleMs;if(!clickOnly)elapsed=Math.min(elapsed,Math.max(0,duration()-3500));last=now();notify();}
 return{
  begin(next){idleUntil=0;holds.clear();completionElapsed=0;if(clickOnly&&next!=='home')started=true;demoVersion++;furniturePending=false;resultReadRemaining=0;busyWasActive=false;postBusyReadRemaining=0;id=next;ready=false;elapsed=0;touched=false;demoDone=false;ended=false;last=now();notify();},
  reveal(next){if(next!==id)return;ready=true;last=now();notify();},
  enable(value){
   const restart=!!value&&ended;
   enabled=!!value;if(enabled)started=true;last=now();
   if(enabled){
    ended=false;idleUntil=now()+(clickOnly?0:1500);
    if(restart){demoVersion++;furniturePending=false;resultReadRemaining=0;busyWasActive=false;postBusyReadRemaining=0;id=ids[0];ready=false;elapsed=0;touched=false;demoDone=false;advance(id);}
    else if(!clickOnly)elapsed=Math.min(elapsed,Math.max(0,duration()-3500));
   }
   notify();
  },
  reduce(value){reduced=!!value;last=now();notify();},
  hide(value){hidden=!!value;last=now();if(!hidden)idleUntil=Math.max(idleUntil,now()+1500);notify();},
  activity,
  hold(key){holds.add(key);activity();},
  release(key){if(holds.delete(key))activity();},
  releaseAll(){if(holds.size){holds.clear();activity();}},
  getState:state,
  tick(){
   const time=now(),dt=Math.max(0,Math.min(100,time-last));last=time;
   if(reduced||hidden)return;
   if(clickOnly&&!enabled){
    // Manual navigation never advances itself. Existing in-scene action may
    // advance the same progress clock, then naturally stop on its held frame.
    if(started&&ready&&manualActive())elapsed+=dt;
    return;
   }
   if(!enabled||holds.size||time<idleUntil)return;
   if(clickOnly){
    // Stopwatch intervals include entrance motion. Only navigation is automated;
    // no slider demonstrations, playback changes or additional result holds.
    elapsed+=dt;
    if(!ready||pauseClock())return;
    const completion=completionHold[id];
    if(completion){
     if(!completion.complete()){completionElapsed=0;return;}
     completionElapsed+=dt;
     if(completionElapsed<completion.delay)return;
    }else if(elapsed<duration()||busy())return;
    const index=ids.indexOf(id);
    if(index===ids.length-1){enabled=false;ended=true;notify();return;}
    ready=false;advance(ids[index+1]);notify();return;
   }
   if(!ready)return;
   const busyNow=!!busy(),busyFinished=busyWasActive&&!busyNow;
   busyWasActive=busyNow;
   // Let a completed walk/recording remain readable. This overlaps normal
   // dwell and the longer furniture result hold; it is not a blanket delay.
   if(busyFinished)postBusyReadRemaining=Math.max(postBusyReadRemaining,3000);
   // Calculation time is not reading time. Hidden/reduced/paused time also
   // cannot consume the guaranteed result hold below.
   if(furniturePending||pauseClock())return;
   elapsed+=dt;
   resultReadRemaining=Math.max(0,resultReadRemaining-dt);
   if(!busyNow&&!busyFinished)postBusyReadRemaining=Math.max(0,postBusyReadRemaining-dt);
   // Two restrained, reversible examples. User input cancels the demonstration
   // for this visit; no restoration overwrites the viewer's chosen values.
   if(id==='sensitivity'&&!touched&&!demoDone&&elapsed>=3000){
    const t=Math.min(1,(elapsed-3000)/7000);demo(t);if(t===1)demoDone=true;
   }
   if(id==='rearrange'&&furnitureDemo&&!touched&&!demoDone&&elapsed>=3000){
    const t=Math.min(1,(elapsed-3000)/2000),version=demoVersion;
    const valid=()=>version===demoVersion&&id==='rearrange'&&!touched;
    if(t===1){
     demoDone=true;furniturePending=true;
     // The callback uses the same guarded calculation as the manual control.
     // Catch synchronous/async failures so a demo cannot deadlock the tour.
     Promise.resolve().then(()=>valid()?furnitureDemo(t,valid):false).then(shown=>{
      if(!valid())return;furniturePending=false;
      if(shown!==false)resultReadRemaining=Math.max(resultReadRemaining,7000);
      last=now();notify();
     },()=>{if(valid()){furniturePending=false;last=now();notify();}});
    }else furnitureDemo(t,valid);
   }
   if(furniturePending||resultReadRemaining>0||postBusyReadRemaining>0||elapsed<duration()||busyNow)return;
   const index=ids.indexOf(id);if(index===ids.length-1){enabled=false;ended=true;notify();return;}
   ready=false;advance(ids[index+1]);notify();
  }
 };
}
