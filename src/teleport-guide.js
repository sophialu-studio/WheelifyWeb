// A symbolic sampling jump, never a traversable floor route or coverage sample.
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function teleportationGuide(event,project){
 if(event?.kind!=='restart'||!Number.isFinite(event.progress)||typeof project!=='function')return null;
 if(![event.from?.x,event.from?.z,event.to?.x,event.to?.z].every(Number.isFinite))return null;
 const t=Math.max(0,Math.min(1,event.progress));
 const opacity=.7*smooth(t/.18)*(1-smooth((t-.78)/.22));
 if(opacity<=0)return null;
 const a=project(event.from,.14),b=project(event.to,.14);
 // Elevated control points lift the dashed guide away from the floor trace.
 const c=project(event.from,.95),d=project(event.to,.95);
 if(![a,b,c,d].every(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)))return null;
 return{path:`M${a.x} ${a.y}C${c.x} ${c.y} ${d.x} ${d.y} ${b.x} ${b.y}`,opacity,from:a,to:b};
}
