// A finite interstitial, informed by RED's solid/outline ticker mechanism.
// This module owns only its decorative DOM and animations, never navigation.
const ENTER_DURATION = 800;
const READ_DURATION = 1700;
const EXIT_DURATION = 800;
const COMMIT = ENTER_DURATION + READ_DURATION;
const DURATION = COMMIT + EXIT_DURATION;
const TRACK_SPEED = 50; // px/s: visible movement without racing the words.
const ENTRY = 'cubic-bezier(.4,0,.25,1)';
const EXIT = 'cubic-bezier(.45,0,.65,1)';
const ROUTES = [
  {from:'home',to:'overview',solid:'ROOM GEOMETRY',outline:'ACCESS ESTIMATES'},
  {from:'community',to:'conclusion',solid:'ACCESSIBILITY MAPS',outline:'ROOM ASSESSMENT'},
];

export function createTransitionTicker({host = document.body, reduced = false} = {}) {
  if (!host) throw new Error('Transition ticker requires a host.');
  let disposed=false, epoch=0, active=null, scene=null;
  let trackMotion=null, fit=null;
  const animations=new Set();
  const root=document.createElement('div');
  root.className='transition-ticker';
  root.hidden=true;
  root.setAttribute('aria-hidden','true');
  root.innerHTML='<div class="tt-band"><div class="tt-track"></div></div>';
  host.append(root);
  const band=root.querySelector('.tt-band');
  const track=root.querySelector('.tt-track');

  function cancel() {
    epoch++;
    for (const animation of animations) animation.cancel();
    animations.clear();
    trackMotion=null;
    fit=null;
    active=null;
    root.hidden=true;
  }
  function animate(node, frames, options, done) {
    const token=epoch;
    const animation=node.animate(frames,{duration:DURATION,fill:'both',...options});
    animations.add(animation);
    if (document.hidden) animation.pause();
    animation.finished.then(()=>{
      animations.delete(animation);
      if (!disposed && token===epoch) done?.();
      animation.cancel();
    },()=>animations.delete(animation));
    return animation;
  }
  function group(route) {
    return `<div class="tt-group"><span class="tt-solid">${route.solid}</span>
      <span class="tt-sticker"><img src="public/illustrations/r14/compass-thread.png" alt="" decoding="async"></span>
      <span class="tt-outline">${route.outline}</span>
      <svg class="tt-route" viewBox="0 0 96 64" fill="none" aria-hidden="true"><path d="M8 52H34V13H83"/><circle cx="8" cy="52" r="5"/><path d="m72 3 12 10-12 10"/></svg></div>`;
  }
  function fitTrack(forward) {
    // Fit the whole pair plus its entire drift budget, not an estimated glyph
    // count. Both phrases inherit one measured font size and remain readable.
    track.style.fontSize='';
    const pair=track.querySelector('.tt-group');
    const viewport=window.innerWidth;
    const edge=Math.max(32,Math.min(64,viewport*.045));
    const drift=TRACK_SPEED*DURATION/1000;
    const available=Math.max(1,viewport-2*edge-drift);
    const baseSize=parseFloat(getComputedStyle(track).fontSize);
    const measured=pair.getBoundingClientRect().width;
    if (measured>available && baseSize>0) {
      track.style.fontSize=`${baseSize*available/measured*.995}px`;
    }
    const width=pair.getBoundingClientRect().width;
    const bandLeft=band.getBoundingClientRect().left;
    const center=(viewport-width)/2-bandLeft;
    const start=center+drift/2, end=center-drift/2;
    fit={viewport,groupWidth:width,edge,drift,fontSize:parseFloat(getComputedStyle(track).fontSize),leftMin:bandLeft+end,rightMax:bandLeft+start+width};
    return [{transform:`translateX(${forward?start:end}px)`},{transform:`translateX(${forward?end:start}px)`}];
  }
  function beforeScene(from,to) {
    if (disposed) return null;
    cancel();
    const route=ROUTES.find(item=>(item.from===from&&item.to===to)||(item.to===from&&item.from===to));
    if (!route) return null;
    if (reduced || typeof band.animate!=='function') return 0;
    const forward=route.from===from;
    active={from,to,forward,committed:false};
    root.dataset.direction=forward?'forward':'backward';
    // A single complete pair has priority over clipped duplicate fragments in
    // this short interstitial; it still travels continuously like the reference.
    track.innerHTML=group(route);
    root.hidden=false;
    // Measure once, then use compositor transforms. The band starts/ends fully
    // beyond the viewport and owns no space in either scene's reading layout.
    const height=band.getBoundingClientRect().height;
    const middle=(window.innerHeight-height)/2;
    const lower=window.innerHeight+8, upper=-height-8;
    const fromY=forward?lower:upper, toY=forward?upper:lower;
    trackMotion=animate(track,fitTrack(forward),{easing:'linear'});
    // Easing is per segment: the offsets remain real wall-clock proportions.
    animate(band,[
      {transform:`translateY(${fromY}px)`,offset:0,easing:ENTRY},
      {transform:`translateY(${middle}px)`,offset:ENTER_DURATION/DURATION,easing:'linear'},
      {transform:`translateY(${middle}px)`,offset:COMMIT/DURATION,easing:EXIT},
      {transform:`translateY(${toY}px)`,offset:1},
    ],{easing:'linear'},()=>{
      root.hidden=true;
      active=null;
    });
    return COMMIT;
  }
  function setScene(id,previous=scene) {
    if (disposed) return;
    scene=id;
    if (active && active.to===id && active.from===previous) {
      active.committed=true;
      return;
    }
    cancel();
  }
  function onVisibility() {
    for (const animation of animations) {
      if (document.hidden) animation.pause();
      else if (animation.playState==='paused') animation.play();
    }
  }
  function onResize() {if (active) cancel();}
  function onFontsLoaded() {
    // A late font must not invalidate measured width. Keep the existing clock
    // while replacing only its geometric endpoints, without replaying the band.
    if (active && trackMotion?.effect?.setKeyframes) trackMotion.effect.setKeyframes(fitTrack(active.forward));
  }
  window.addEventListener('resize',onResize,{passive:true});
  document.addEventListener('visibilitychange',onVisibility);
  document.fonts?.addEventListener?.('loadingdone',onFontsLoaded);
  return {
    beforeScene,setScene,
    setReduced(value) {reduced=Boolean(value);if(reduced)cancel();},
    isSettled:()=>animations.size===0,
    getState:()=>({scene,visible:!root.hidden,reduced,settled:animations.size===0,animations:animations.size,transition:active?{...active}:null,fit:fit?{...fit}:null}),
    dispose() {if(disposed)return;cancel();disposed=true;window.removeEventListener('resize',onResize);document.removeEventListener('visibilitychange',onVisibility);document.fonts?.removeEventListener?.('loadingdone',onFontsLoaded);root.remove();},
  };
}
