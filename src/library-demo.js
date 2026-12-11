// Original screenshots remain unchanged. CSS clips app score rows with legacy letters.
export const LIBRARY_SHOTS = Object.freeze([
 {file:'IMG_0737.PNG',caption:'3D room model',height:622},
 {file:'IMG_0738.PNG',caption:'Rearrangement 2',height:1051},
 {file:'IMG_0739.PNG',caption:'Rearrangement 3',height:1051}
]);
export const LIBRARY_DEMO_MARKUP = `
 <div class="library-demo-layout">
  <header class="library-demo-copy">
   <h2>Bedroom demonstration.<br><em>Larger-room application.</em></h2>
   <p>The bedroom makes the workflow easy to follow. The same workflow is also demonstrated in a larger library room.</p>
   <p class="library-demo-area"><strong>54.4 <span>m²</span></strong><span>Recorded floor area</span></p>
  </header>
  <div class="library-demo-stack" aria-label="Library room screenshots">
   ${LIBRARY_SHOTS.map((shot,i)=>`<figure class="library-demo-card" data-shot="${i}">
    <div class="library-demo-window"><div class="library-demo-crop" style="aspect-ratio:1206/${shot.height}"><img src="media/native-r20/library/${shot.file}" alt="Library room: ${shot.caption}" width="1206" height="2622" decoding="async"></div></div>
    <figcaption><span>${shot.caption}</span><span>${i+1} / 3</span></figcaption>
   </figure>`).join('')}
  </div>
 </div>`;

// The shared story controller owns navigation. This controller only swaps evidence
// after reveal; timestamps exclude hidden-tab time and stop on the final still.
export function createLibraryDemo({host,reduced=false,doc=host?.ownerDocument,win=doc?.defaultView}={}){
 if(!host)return;
 host.innerHTML=LIBRARY_DEMO_MARKUP;
 const cards=[...host.querySelectorAll('[data-shot]')];
 const ready=cards.map(()=>false);
 let active=false,revealed=false,disposed=false,index=0,elapsed=0,last=null,frame=null;
 const HOLDS=[1500,1800],TRANSITION=650 / 1.3;
 function paint(){
  host.classList.toggle('library-demo-reduced',reduced);
  cards.forEach((card,i)=>{
   const depth=(i-index+cards.length)%cards.length;
   card.dataset.depth=String(depth);
   card.setAttribute('aria-hidden',String(depth!==0));
  });
 }
 const canRun=()=>active&&revealed&&!disposed&&!reduced&&!doc.hidden&&index<cards.length-1&&ready[index];
 function stop(){if(frame!==null)win.cancelAnimationFrame(frame);frame=null;last=null;}
 function schedule(){if(canRun()&&frame===null)frame=win.requestAnimationFrame(tick);}
 function tick(now){
  frame=null;
  if(!canRun()){last=null;return;}
  if(last!==null)elapsed+=Math.max(0,now-last);
  last=now;
  if(elapsed>=HOLDS[index]+(index?TRANSITION:0)&&ready[index+1]){index++;elapsed=0;paint();}
  schedule();
 }
 function visibility(){stop();schedule();}
 doc.addEventListener('visibilitychange',visibility);
 cards.forEach((card,i)=>{
  const img=card.querySelector('img');
  const done=()=>{if(disposed)return;ready[i]=true;schedule();};
  if(img.decode)img.decode().then(done).catch(()=>{});
  else if(img.complete&&img.naturalWidth)done();
  else img.addEventListener('load',done,{once:true});
 });
 paint();
 return {
  setScene(id){const next=id==='library-demo';if(next===active)return;stop();active=next;revealed=false;index=0;elapsed=0;paint();},
  reveal(id){if(id!=='library-demo'||!active||disposed)return;revealed=true;schedule();},
  setReduced(value){reduced=!!value;stop();paint();schedule();},
  getState(){return {active,revealed,index,reduced,disposed,running:frame!==null};},
  dispose(){disposed=true;stop();doc.removeEventListener('visibilitychange',visibility);}
 };
}
