/**
 * Educational model in metres, not an exact port or replay of the iOS app.
 * Room bounds: [0,width] × [0,depth]. Obstacle x/z coordinates are centres.
 * Translation sweeps use <= 2.5 cm samples; rotations test the final pose.
 */
export const CHAIR = Object.freeze({ width: 0.65, length: 0.95 });
export const CONSTANTS = Object.freeze({ step: 0.4, restartProbability: 0.15, headingStep: 10, deadEndLimit: 20 });
const EPS = 1e-8;
const copy = p => ({ x: p.x, z: p.z, heading: p.heading });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const heading = rng => Math.floor(rng() * 36) * 10;
function seeded(seed) {
  let value = Number(seed) >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
/** Complete furniture snapshot; missing fields reset. Visual fields never alter collision. */
export function normalizeFurnitureTransforms(spec, transforms = {}) {
  if (!transforms || typeof transforms !== 'object' || Array.isArray(transforms)) throw new TypeError('Furniture transforms must be an ID map.');
  const ids = new Set((spec.obstacles ?? []).map(o => o.id));
  for (const id of Object.keys(transforms)) if (!ids.has(id)) throw new RangeError(`Unknown furniture ID: ${id}`);
  return Object.fromEntries((spec.obstacles ?? []).map(o => {
    const t = Object.hasOwn(transforms,o.id) ? transforms[o.id] : {};
    if (!t || typeof t !== 'object' || Array.isArray(t)) throw new TypeError('Invalid furniture transform.');
    const dx=t.dx??0,dz=t.dz??0,angle=t.angle??0,lift=t.lift??0;
    const selected=typeof t.selected==='boolean'?Number(t.selected):(t.selected??0);
    if (![dx,dz,angle,lift,selected].every(Number.isFinite) || lift<0 || selected<0 || selected>1) throw new TypeError('Furniture poses must be finite; lift >= 0 and selected in [0,1].');
    return [o.id,{dx,dz,angle:angle%360,lift,selected}];
  }));
}
/** SVG-style [a,b,c,d,e,f]: rotate about the spec centre, then translate. */
export function furnitureTransformMatrix(o, t = {}) {
  const angle=(t.angle??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  return [c,s,-s,c,(t.dx??0)+o.x*(1-c)+s*o.z,(t.dz??0)+o.z*(1-c)-s*o.x];
}
/** Copy original footprints with physical translation/orientation only. */
export function transformedObstacles(spec, transforms = {}) {
  const poses=normalizeFurnitureTransforms(spec,transforms);
  return (spec.obstacles??[]).map(o=>{
    const t=poses[o.id],result={...o,x:o.x+t.dx,z:o.z+t.dz},angle=((o.angle??0)+t.angle)%360;
    if (angle!==0 || o.angle!==undefined) result.angle=angle;
    return result;
  });
}
/** Strict interior, matching the original free-floor grid's edge convention. */
export function pointInObstacle(o, x, z) {
  const a=(o.angle??0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),dx=x-o.x,dz=z-o.z;
  return Math.abs(dx*c+dz*s)<o.w/2 && Math.abs(-dx*s+dz*c)<o.d/2;
}
function configOf(config) {
  if (!(Number.isFinite(config.width) && config.width > 0 && Number.isFinite(config.depth) && config.depth > 0)) {
    throw new TypeError('Room width and depth must be positive finite metres.');
  }
  const obstacles = (config.obstacles ?? []).map(o => {
    if (![o.x, o.z, o.w, o.d, o.angle??0].every(Number.isFinite) || o.w <= 0 || o.d <= 0) throw new TypeError('Invalid obstacle rectangle.');
    return { ...o };
  });
  if (config.entrance && ![config.entrance.x, config.entrance.z].every(Number.isFinite)) throw new TypeError('Invalid entrance.');
  return { width: config.width, depth: config.depth, obstacles, entrance: config.entrance ? { ...config.entrance } : undefined };
}
function axes(p) {
  const angle = p.heading * Math.PI / 180;
  return { fx: Math.cos(angle), fz: Math.sin(angle), rx: -Math.sin(angle), rz: Math.cos(angle) };
}
export function footprint(p) {
  const a = axes(p);
  return [[1,1],[1,-1],[-1,-1],[-1,1]].map(([f,r]) => ({
    x: p.x + f * a.fx * CHAIR.length / 2 + r * a.rx * CHAIR.width / 2,
    z: p.z + f * a.fz * CHAIR.length / 2 + r * a.rz * CHAIR.width / 2,
  }));
}
function contains(p, point) {
  const a = axes(p), dx = point.x - p.x, dz = point.z - p.z;
  return Math.abs(dx*a.fx + dz*a.fz) <= CHAIR.length/2 + EPS && Math.abs(dx*a.rx + dz*a.rz) <= CHAIR.width/2 + EPS;
}
/** Full rectangular footprint vs oriented furniture via all four separating axes. */
export function collides(config, p) {
  if (!p || ![p.x,p.z,p.heading].every(Number.isFinite)) return true;
  const corners = footprint(p);
  if (corners.some(v => v.x < -EPS || v.z < -EPS || v.x > config.width + EPS || v.z > config.depth + EPS)) return true;
  const a = axes(p);
  for (const o of config.obstacles ?? []) {
    const dx = o.x-p.x, dz = o.z-p.z, b=axes({heading:o.angle??0});
    const separated = [[b.fx,b.fz],[b.rx,b.rz],[a.fx,a.fz],[a.rx,a.rz]].some(([x,z]) => {
      const chairRadius = CHAIR.length/2*Math.abs(a.fx*x+a.fz*z) + CHAIR.width/2*Math.abs(a.rx*x+a.rz*z);
      const boxRadius = o.w/2*Math.abs(b.fx*x+b.fz*z) + o.d/2*Math.abs(b.rx*x+b.rz*z);
      return Math.abs(dx*x+dz*z) >= chairRadius+boxRadius-EPS;
    });
    if (!separated) return true;
  }
  return false;
}
function randomPlacement(config, rng) {
  for (let i=0; i<2000; i++) {
    const p = { x: rng()*config.width, z: rng()*config.depth, heading: heading(rng) };
    if (!collides(config,p)) return p;
  }
  return null;
}
function entrancePlacement(config) {
  if (!config.entrance) return null;
  // Deterministic local search permits an entrance on a boundary, but never
  // relocates a trial to an unrelated free region or teleports after starting.
  for (const radius of [0,0.2,0.4,0.6,0.8]) {
    for (let dir=0;dir<(radius ? 16 : 1);dir++) {
      const angle=dir*Math.PI/8;
      for (let h=0;h<360;h+=10) {
        const p={ x:config.entrance.x+radius*Math.cos(angle), z:config.entrance.z+radius*Math.sin(angle), heading:h };
        if (!collides(config,p)) return p;
      }
    }
  }
  return null;
}
function sweep(config, p) {
  const a = axes(p);
  let accepted = copy(p), previousT=0;
  for (let i=1;i<=16;i++) {
    const t=i/16;
    const next={ x:p.x+a.fx*CONSTANTS.step*t, z:p.z+a.fz*CONSTANTS.step*t, heading:p.heading };
    if (collides(config,next)) {
      let low=previousT,high=t;
      for(let j=0;j<10;j++) {
        const mid=(low+high)/2;
        const test={x:p.x+a.fx*CONSTANTS.step*mid,z:p.z+a.fz*CONSTANTS.step*mid,heading:p.heading};
        if(collides(config,test)) high=mid; else {low=mid;accepted=test;}
      }
      return {pose:accepted,blocked:true};
    }
    accepted=next;previousT=t;
  }
  return {pose:accepted,blocked:false};
}
function makeGrid(config) {
  const cellSize=Math.max(0.05,config.width/256,config.depth/256);
  const nx=Math.ceil(config.width/cellSize),nz=Math.ceil(config.depth/cellSize);
  const free=new Set();
  for(let z=0;z<nz;z++) for(let x=0;x<nx;x++) {
    const px=(x+.5)*cellSize,pz=(z+.5)*cellSize;
    if(px>config.width||pz>config.depth)continue;
    if(!config.obstacles.some(o=>pointInObstacle(o,px,pz)))free.add(z*nx+x);
  }
  return {cellSize,nx,nz,free,total:nx*nz};
}
function cover(state,p) {
  if(!p)return;
  const {cellSize,nx,nz,free}=state.grid,corners=footprint(p);
  const x0=Math.max(0,Math.floor(Math.min(...corners.map(v=>v.x))/cellSize));
  const x1=Math.min(nx-1,Math.floor(Math.max(...corners.map(v=>v.x))/cellSize));
  const z0=Math.max(0,Math.floor(Math.min(...corners.map(v=>v.z))/cellSize));
  const z1=Math.min(nz-1,Math.floor(Math.max(...corners.map(v=>v.z))/cellSize));
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const key=z*nx+x;
    if(free.has(key)&&contains(p,{x:(x+.5)*cellSize,z:(z+.5)*cellSize}))state.visited.add(key);
  }
}
export function createSimulation(input) {
  const config=configOf(input),random=seeded(input.seed??42);
  const chair=entrancePlacement(config)??randomPlacement(config,random);
  const state={config,random,chair,grid:makeGrid(config),visited:new Set(),segments:chair?[[copy(chair)]]:[],
    counters:{steps:0,collisions:0,turnAttempts:0,successfulTurns:0,restarts:0,distance:0,deadEnds:0},lastEvent:null,
    status:chair?'ready':'no-valid-placement',educational:true};
  cover(state,chair);
  return state;
}
function restart(state,reason) {
  const next=randomPlacement(state.config,state.random);
  if(!next)return null;
  const from=copy(state.chair);
  state.chair=next;state.segments.push([copy(next)]);cover(state,next);
  state.counters.restarts++;state.counters.deadEnds=0;
  return {kind:'restart',from,to:copy(next),distance:0,reason};
}
export function step(state) {
  if(!state.chair)return null;
  const c=state.counters;c.steps++;
  if(state.random()<CONSTANTS.restartProbability){
    const event=restart(state,'sampling');
    if(event){state.lastEvent=event;return event;}
  }
  const from=copy(state.chair),move=sweep(state.config,state.chair);
  const travelled=distance(from,move.pose);c.distance+=travelled;
  state.chair=move.pose;cover(state,move.pose);
  state.segments.at(-1).push(copy(move.pose));
  let kind='move',turnSucceeded=false;
  if(move.blocked){
    c.collisions++;c.turnAttempts++;kind='turn';
    const rotated={...state.chair,heading:heading(state.random)};
    if(!collides(state.config,rotated)){
      state.chair=rotated;c.successfulTurns++;c.deadEnds=0;turnSucceeded=true;
      state.segments.at(-1).push(copy(rotated));cover(state,rotated);
    }else c.deadEnds++;
    if(c.deadEnds>=CONSTANTS.deadEndLimit){
      const event=restart(state,'dead-end');
      if(event){
        // A tiny contact move may precede forced recovery; it stays in the old
        // segment and is explicitly separate from the zero-distance restart.
        event.precedingMove={from,to:copy(move.pose),distance:travelled};
        state.lastEvent=event;return event;
      }
    }
  }else c.deadEnds=0;
  const event={kind,from,to:copy(state.chair),distance:travelled,collision:move.blocked,turnSucceeded};
  state.lastEvent=event;return event;
}
export function run(state,count=1) {
  if(!Number.isInteger(count)||count<0)throw new TypeError('Step count must be a nonnegative integer.');
  for(let i=0;i<count;i++)step(state);
  return state;
}
const ratio=(a,b)=>b>0?a/b:0;
/** Raw ratios; component scaling follows the app's implemented formula. */
export function score(values) {
  const d=values.d??values.D??0,c=values.c??values.C??0,e=values.e??values.E??0,o=values.o??values.O??0,t=values.t??values.T??0;
  if(![d,c,e,o,t].every(v=>Number.isFinite(v)&&v>=0))throw new TypeError('Score components must be finite nonnegative ratios.');
  return Math.min(10,10*(.45*d+.20*(c/.9)+.15*(e/.5)+.10*(o/.6)+.10*(t/.4)));
}
export function metrics(state,doorRatio=0) {
  const n=state.counters;
  const values={d:doorRatio,c:.8*ratio(state.visited.size,state.grid.free.size)+.2*ratio(state.visited.size,state.grid.total),
    e:ratio(n.distance,n.steps*CONSTANTS.step),o:ratio(n.steps-n.collisions,n.steps),t:ratio(n.successfulTurns,n.turnAttempts)};
  return {...values,total:score(values),coveredCells:state.visited.size,freeCells:state.grid.free.size,...n,educational:true};
}
export function runEntranceTrials(input,{seed=42,targets,count=20,steps=400}={}) {
  if(!Number.isInteger(count)||count<0||!Number.isInteger(steps)||steps<0)throw new TypeError('Trial budgets must be nonnegative integers.');
  const config=configOf(input),rng=seeded(seed),start=entrancePlacement(config),grid=makeGrid(config);
  if(targets&&!targets.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)))throw new TypeError('Invalid target.');
  let selected=targets?.map(p=>({x:p.x,z:p.z}));
  if(!selected){
    const pool=[...grid.free];selected=[];
    for(let i=0;i<Math.min(count,pool.length);i++){
      const pick=i+Math.floor(rng()*(pool.length-i));[pool[i],pool[pick]]=[pool[pick],pool[i]];
      selected.push({x:(pool[i]%grid.nx+.5)*grid.cellSize,z:(Math.floor(pool[i]/grid.nx)+.5)*grid.cellSize});
    }
  }
  const reached=[],unreached=[],trials=[];
  for(const target of selected){
    let p=start?copy(start):null;
    const events=[],trace=p?[copy(p)]:[];
    let success=Boolean(p&&contains(p,target));
    for(let i=0;p&&!success&&i<steps;i++){
      const from=copy(p),candidate={...p,heading:heading(rng)};
      if(!collides(config,candidate))p=candidate;
      const move=sweep(config,p);p=move.pose;
      events.push({kind:move.blocked?'turn':'move',from,to:copy(p),distance:distance(from,p)});trace.push(copy(p));
      success=contains(p,target);
    }
    (success?reached:unreached).push(target);
    trials.push({target,reached:success,events,trace,reason:success?'sampled-path':start?'budget-exhausted':'no-valid-entrance'});
  }
  return {reached,unreached,trials,d:ratio(reached.length,reached.length+unreached.length),start,
    status:start?'complete':'no-valid-entrance',educational:true,postprocessed:false};
}
