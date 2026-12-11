// Runs before the app module; loading feedback survives even a failed module import.
(() => {
 const overlay=document.getElementById('startup-loading');
 const status=document.getElementById('startup-status');
 const detail=document.getElementById('startup-detail');
 const retry=document.getElementById('startup-retry');
 let pending=true,failed=false;
 const inputs=['wheel','touchmove','keydown','click'];
 function guard(event){
  if(!pending||overlay.contains(event.target))return;
  if(event.type==='keydown'&&![' ','Enter','Tab','ArrowDown','ArrowUp','PageDown','PageUp','Home','End'].includes(event.key))return;
  if(event.cancelable)event.preventDefault();event.stopImmediatePropagation();
 }
 inputs.forEach(type=>addEventListener(type,guard,{capture:true,passive:false}));
 retry.addEventListener('click',()=>location.reload());
 const slow=setTimeout(()=>{if(pending&&!failed){detail.textContent='Still preparing the room. You can refresh if loading does not finish.';retry.hidden=false;}},25000);
 function fail(error){
  if(!pending||failed)return;failed=true;clearTimeout(slow);
  status.textContent='Unable to finish loading';detail.textContent='Please check your connection and refresh to try again.';
  overlay.classList.add('has-error');retry.hidden=false;
  console.error('Wheelify opening preparation:',error);
 }
 addEventListener('error',event=>{if(event.error)fail(event.error);else if(event.target?.matches?.('script,link[rel=stylesheet]'))fail(new Error('A website resource could not load'));},true);
 addEventListener('unhandledrejection',event=>fail(event.reason));
 const pageLoaded=new Promise(resolve=>{if(document.readyState==='complete')resolve();else addEventListener('load',resolve,{once:true});});
 const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 window.__wheelifyLoading={
  fail,
  async complete({renderReady,isSettled,onReady}){
   try{
    await Promise.all([pageLoaded,document.fonts.ready,renderReady,
     ...[...document.querySelectorAll('#phone-image,.paper-thread img')].map(img=>img.decode())]);
    if(failed)return;
    while(!isSettled()||document.hidden){await frame();if(failed)return;}
    await frame();await frame();if(failed)return;
    clearTimeout(slow);onReady();status.textContent='Ready';
    overlay.classList.add('is-ready');
    const finish=()=>{if(!pending)return;pending=false;overlay.hidden=true;document.body.removeAttribute('aria-busy');inputs.forEach(type=>removeEventListener(type,guard,true));};
    overlay.addEventListener('transitionend',event=>{if(event.target===overlay)finish();},{once:true});
    setTimeout(finish,matchMedia('(prefers-reduced-motion: reduce)').matches?0:450);
   }catch(error){fail(error);}
  }
 };
})();
