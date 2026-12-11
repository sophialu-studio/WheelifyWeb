// Warm native resources without touching the displayed player or its timeline.
// preload is a browser hint, so the real player's readiness gate remains authoritative.
export function createMediaPreloader({slots,document:doc=globalThis.document,limit=2}){
 const entries=new Map();let disposed=false;
 const isVideo=key=>slots[key]?.src&&(slots[key].kind==='video'||/\.mp4(?:[?#]|$)/i.test(slots[key].src));
 function release(key){const entry=entries.get(key);if(!entry)return;entry.video.removeAttribute('src');entry.video.load();entries.delete(key);}
 function prepare(key){
  if(disposed||!isVideo(key)||entries.has(key))return;
  const video=doc.createElement('video');
  video.preload='auto';video.muted=true;video.playsInline=true;video.autoplay=false;video.loop=false;
  entries.set(key,{video});video.src=slots[key].src;video.load();
 }
 function keep(keys){
  if(disposed)return;
  const wanted=[...new Set(keys.filter(isVideo))].slice(0,limit);
  for(const key of entries.keys())if(!wanted.includes(key))release(key);
  wanted.forEach(prepare);
 }
 return{keep,getState:()=>[...entries].map(([key,{video}])=>({key,ready:video.readyState>=2,readyState:video.readyState,error:!!video.error})),dispose(){if(disposed)return;disposed=true;for(const key of [...entries.keys()])release(key);}};
}
