// One duration/curve for the persistent phone, room viewport and entering copy.
// A cubic with equally spaced x controls is smoothstep in elapsed time.
export const SHARED_DURATION = 1900 / 1.3;
export const sharedDuration = () => globalThis.document?.body?.dataset?.posterTransition === 'true' ? 1900 : SHARED_DURATION;
export const SHARED_EASING = 'cubic-bezier(.333333,0,.666667,1)';
export const sharedEase = t => t * t * (3 - 2 * t);

export function createPhoneMotion(element) {
 let animation = null;
 const cancel = () => { const previous = animation; animation = null; previous?.cancel(); };
 return {
  capture() {
   const rect = element.getBoundingClientRect();
   const opacity = getComputedStyle(element).opacity;
   cancel();
   return {rect, opacity};
  },
  enter(before, reduced = false) {
   const after = element.getBoundingClientRect(), opacity = getComputedStyle(element).opacity;
   if (reduced || document.hidden || !before.rect.width || !after.width) return;
   const dx = before.rect.left - after.left, dy = before.rect.top - after.top, scale = before.rect.width / after.width;
   if (Math.abs(dx)<.1 && Math.abs(dy)<.1 && Math.abs(scale-1)<.001 && before.opacity===opacity) return;
   const current = element.animate([
    {transform:`translate3d(${dx}px,${dy}px,0) scale(${scale})`,opacity:before.opacity},
    {transform:'translate3d(0,0,0) scale(1)',opacity}
   ], {duration:sharedDuration(),easing:SHARED_EASING});
   animation = current;
   current.finished.then(()=>{if(animation===current)animation=null;},()=>{if(animation===current)animation=null;});
  },
  fadeOut(reduced = false, duration = 440 / 1.3) {
   cancel();if(reduced||document.hidden)return 0;
   const current=element.animate([{opacity:getComputedStyle(element).opacity},{opacity:0}],{duration,easing:SHARED_EASING,fill:'forwards'});
   animation=current;
   // Retain zero opacity until capture() transfers it to the entering fade.
   return duration;
  },
  cancel,
  progress: () => !animation ? 1 : Math.max(0,Math.min(1,Number(animation.currentTime||0)/sharedDuration())),
  settled: () => !animation || animation.playState === 'finished'
 };
}
