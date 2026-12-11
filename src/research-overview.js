// Original implementation informed by the scoped sources in R14-REFERENCE.md.
// Navigation remains owned by the main story controller; this view owns no input.
const OVERVIEWS = new Set(['overview', 'overview-entry', 'overview-results']);
const ENTRY_EASE = 'cubic-bezier(.22,.61,.36,1)';
const ZOOM_EASE = 'cubic-bezier(.4,.14,.3,1)';
const FADE_EASE = 'cubic-bezier(.25,.1,.25,1)';
const ZOOM_DURATION = 1160;
const ZOOM_COMMIT = 900;
const HANDOFF_FADE = 600;
const METRICS = [
  ['C', 'Collision Avoidance', 'general'], ['A', 'Area Coverage', 'general'],
  ['R', 'Rotation Success', 'general'], ['E', 'Entrance Reachability', 'entrance'],
  ['D', 'Distance Completion', 'general'],
];

export function createResearchOverview({host, reduced = false}) {
  if (!host) throw new Error('Research overview requires a host element.');
  let scene = null, disposed = false, generation = 0, transition = null;
  let outgoing = null;
  const animations = new Set();
  const root = document.createElement('section');
  root.className = 'research-overview';
  root.setAttribute('aria-label', 'Wheelify CARED Scoring Algorithm');
  root.innerHTML = `
    <div class="ro-board">
      <header class="ro-heading">
        <h2>Wheelify<br><span class="ro-algorithm-title"><span aria-label="CARED">${[...'CARED'].map(letter=>`<span class="ro-title-letter" aria-hidden="true">${letter}</span>`).join('')}</span> Scoring Algorithm</span></h2>
        <p class="cared-subtitle"><span>Two complementary simulations</span><span>5 scoring components</span></p>
      </header>
      <div class="ro-components" aria-label="Components and their simulation sources">
        ${METRICS.map(([symbol,label,run]) => `<div class="ro-component" data-ro-run="${run}"><span class="ro-symbol">${symbol}</span><span class="ro-component-label">${label}</span><span class="ro-acquired" aria-hidden="true">✓</span></div>`).join('')}
      </div>
      <div class="ro-connectors" aria-hidden="true">
        <svg viewBox="0 0 1000 44" preserveAspectRatio="none"><path class="ro-general-connector" d="M 88 0 V 16 H 690 M 710 16 H 899 V 0 M 277 0 V 16 M 490 0 V 16 M 390 16 V 39 M 384 32 L 390 39 L 396 32"/><path class="ro-entrance-connector" d="M 700 0 V 39 M 694 32 L 700 39 L 706 32"/></svg>
      </div>
      <div class="ro-panels">
        <article class="ro-panel ro-panel-general">
          <div class="ro-panel-copy"><h3>Random-walk<br>exploration</h3><p>Sample free space.<br>Measure movement.</p></div>
          <img class="ro-art ro-art-general" src="public/illustrations/r14/exploration.png" alt="Illustrated compass, floor plan and measuring instruments" decoding="async">
          <span class="ro-output">C · A · R · D<span class="ro-output-state"></span></span>
        </article>
        <article class="ro-panel ro-panel-entrance">
          <div class="ro-panel-copy"><h3>Doorway<br>trials</h3><p>Test routes from<br>the doorway.</p></div>
          <img class="ro-art ro-art-entrance" src="public/illustrations/r14/entrance-v2.png" alt="Illustrated doorway and separate paths toward targets" decoding="async">
          <span class="ro-output">E<span class="ro-output-state"></span></span>
        </article>
      </div>
      <footer class="ro-footer"><span class="ro-next"></span></footer>
    </div>`;
  host.append(root);
  const board = root.querySelector('.ro-board');
  const general = root.querySelector('.ro-panel-general');
  const entrance = root.querySelector('.ro-panel-entrance');
  const next = root.querySelector('.ro-next');
  const heading = root.querySelector('.ro-heading');
  const components = root.querySelector('.ro-components');
  const connectors = root.querySelector('.ro-connectors');
  const footer = root.querySelector('.ro-footer');
  root.hidden = true;
  host.setAttribute('aria-hidden', 'true');

  function cancel() {
    generation++;
    for (const animation of animations) animation.cancel();
    animations.clear();
    root.querySelectorAll('.ro-zoom-plane').forEach(node => node.remove());
    board.style.opacity = '';
    board.style.visibility = '';
    root.classList.remove('is-zooming', 'is-handoff');
    outgoing = null;
    transition = null;
  }

  // Each finite animation relinquishes its effect after completion. The DOM's
  // unanimated state is always the readable settled composition.
  function animate(node, frames, duration, delay = 0, onFinish, easing = ENTRY_EASE) {
    if (disposed || reduced || typeof node.animate !== 'function') {
      onFinish?.();
      return;
    }
    const token = generation;
    const rate = 1; // All poster choreography retains original timing.
    const animation = node.animate(frames, {duration:duration/rate, delay:delay/rate, easing, fill:'both'});
    animations.add(animation);
    if (document.hidden) animation.pause();
    animation.finished.then(() => {
      animations.delete(animation);
      if (token === generation && !disposed) onFinish?.();
      animation.cancel();
    }, () => { animations.delete(animation); });
  }

  function show(visible) {
    root.hidden = !visible;
    host.setAttribute('aria-hidden', String(!visible));
    root.setAttribute('aria-hidden', String(!visible));
  }

  function paint(id) {
    root.dataset.overview = id;
    root.querySelectorAll('.ro-component').forEach(node=>{node.style.backgroundColor='';});
    root.querySelectorAll('.ro-title-letter').forEach(node=>{node.style.color='';});
    const generalDone = id !== 'overview';
    const entranceDone = id === 'overview-results';
    root.querySelectorAll('.ro-component').forEach(node => {
      node.classList.toggle('is-acquired', node.dataset.roRun === 'general' ? generalDone : entranceDone);
    });
    general.classList.toggle('is-acquired', generalDone);
    entrance.classList.toggle('is-acquired', entranceDone);
    general.querySelector('.ro-output-state').textContent = generalDone ? 'Exploration examined' : '';
    entrance.querySelector('.ro-output-state').textContent = entranceDone ? 'Entrance trials examined' : '';
    next.textContent = id === 'overview' ? 'Explore the first simulation →' : id === 'overview-entry' ? 'Now test the entrance →' : 'Examine the five components →';
  }

  function zoomPlane(panel) {
    const r = root.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    if (!r.width || !r.height || !p.width || !p.height) return null;
    const x = p.left-r.left, y = p.top-r.top;
    // Cover the viewport, including the space outside the inset poster host.
    const vw = window.innerWidth, vh = window.innerHeight;
    const scale = Math.max(vw/p.width, vh/p.height) + .002;
    const plane = document.createElement('div');
    plane.className = 'ro-zoom-plane';
    plane.setAttribute('aria-hidden', 'true');
    Object.assign(plane.style, {left:`${x}px`,top:`${y}px`,width:`${p.width}px`,height:`${p.height}px`});
    plane.append(panel.cloneNode(true));
    // Only the illustration carries the spatial handoff. Enlarged duplicate
    // labels must not compete with destination copy or the returning board.
    plane.querySelectorAll('.ro-panel-copy, .ro-output').forEach(label => {
      label.style.opacity='0';
    });
    root.append(plane);
    root.classList.add('is-zooming');
    // Uniform scale preserves all illustration and type proportions.
    const tx=(vw-p.width*scale)/2-p.left, ty=(vh-p.height*scale)/2-p.top;
    return {plane, expanded:`translate(${tx}px, ${ty}px) scale(${scale})`};
  }

  function outsideViewport(node, direction) {
    // Include protruding art, not just the panel border, in the starting bound.
    const rects = [node, ...node.querySelectorAll('.ro-art')].map(item => item.getBoundingClientRect());
    const left = Math.min(...rects.map(rect => rect.left));
    const right = Math.max(...rects.map(rect => rect.right));
    return direction < 0 ? -right - 24 : window.innerWidth - left + 24;
  }

  function beforeScene(from, to) {
    if (disposed) return null;
    cancel();
    if (!OVERVIEWS.has(from)) {show(false);return null;}
    if (!OVERVIEWS.has(to) && !reduced && typeof root.animate === 'function') {
      show(true);
      const selected = (from === 'overview' && to === 'capture') || (from === 'overview-entry' && to === 'restart') ? general : (from === 'overview-entry' && to === 'entrance') || (from === 'overview-results' && to === 'heatmap') ? entrance : null;
      const zoom = selected && zoomPlane(selected);
      transition = {from,to,kind:zoom?'expand':'exit'};
      if (zoom) {
        outgoing = {from, to, ...zoom};
        // Labels leave while the panel is still near its original size, well
        // before the real scene commits at900ms. Their underlying opacity0
        // survives finite-animation cleanup, so they cannot flash back in.
        zoom.plane.querySelectorAll('.ro-panel-copy, .ro-output').forEach(label => {
          animate(label,[{opacity:1},{opacity:0}],350,0,undefined,FADE_EASE);
        });
        animate(board,[{opacity:1},{opacity:0}],420,0,undefined,FADE_EASE);
        board.style.opacity='0';
        // Separate tracks keep easing from moving the fade's wall-clock offset.
        // The destination commits underneath at 900ms. Its matching setScene
        // preserves this plane and begins the crossfade rather than canceling it.
        zoom.plane.style.transform=zoom.expanded;
        animate(zoom.plane,[{transform:'none'},{transform:zoom.expanded}],ZOOM_DURATION,0,undefined,ZOOM_EASE);
        return ZOOM_COMMIT;
      }
      animate(board,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(-32px)'}],400);
      board.style.opacity='0';
      return 400;
    }
    return null;
  }

  function highlightComponents(startDelay) {
      const letters = root.querySelectorAll('.ro-title-letter');
      root.querySelectorAll('.ro-component').forEach((component,i)=>{
        const delay=startDelay+i*1800;
        // One active pair: 450ms highlight, 900ms hold, 300ms clear,
        // then 150ms of quiet before the next component.
        animate(component,[
          {backgroundColor:'#ffffff',offset:0},
          {backgroundColor:'#dceecf',offset:450/1650},
          {backgroundColor:'#dceecf',offset:1350/1650},
          {backgroundColor:'#ffffff',offset:1}
        ],1650,delay,undefined,'linear');
        animate(letters[i],[
          {color:'#111a17',transform:'scale(1)',textDecorationColor:'transparent',textShadow:'0 0 0 transparent',offset:0},
          {color:'#174c32',transform:'scale(1.14)',textDecorationColor:'#174c32',textShadow:'0 2px 5px rgba(23,76,50,.24)',offset:450/1650},
          {color:'#174c32',transform:'scale(1.14)',textDecorationColor:'#174c32',textShadow:'0 2px 5px rgba(23,76,50,.24)',offset:1350/1650},
          {color:'#111a17',transform:'scale(1)',textDecorationColor:'transparent',textShadow:'0 0 0 transparent',offset:1}
        ],1650,delay,undefined,'linear');
      });
  }

  function setScene(id, previous = scene) {
    if (disposed) return;
    if (outgoing && outgoing.to === id && outgoing.from === previous && !reduced) {
      scene=id;
      const plane=outgoing.plane;
      outgoing=null;
      // Keep the decorative layer mounted while the app reveals its real scene.
      board.style.visibility='hidden';
      root.classList.add('is-handoff');
      host.setAttribute('aria-hidden','true');
      root.setAttribute('aria-hidden','true');
      transition={from:previous,to:id,kind:'handoff'};
      animate(plane,[{opacity:1},{opacity:0}],HANDOFF_FADE,0,()=>{
        plane.remove();
        root.classList.remove('is-zooming','is-handoff');
        transition=null;
        show(false);
      },FADE_EASE);
      return;
    }
    cancel();
    scene = id;
    if (!OVERVIEWS.has(id)) {show(false);return;}
    show(true);paint(id);
    if (reduced) return;
    const returnPanel = (previous === 'restart' && id === 'overview-entry') || (previous === 'capture' && id === 'overview') ? general : (previous === 'heatmap' && id === 'overview-results') || (previous === 'entrance' && id === 'overview-entry') ? entrance : null;
    const zoom = returnPanel && zoomPlane(returnPanel);
    if (zoom) {
      transition = {from:previous,to:id,kind:'contract'};
      if(id === 'overview') highlightComponents(ZOOM_DURATION+150);
      animate(board,[{opacity:0},{opacity:1}],660,180,undefined,FADE_EASE);
      animate(zoom.plane,[{transform:zoom.expanded},{transform:'none'}],ZOOM_DURATION,0,undefined,ZOOM_EASE);
      animate(zoom.plane,[{opacity:1},{opacity:0}],280,ZOOM_DURATION-180,()=>{
        zoom.plane.remove();root.classList.remove('is-zooming');transition=null;
      },FADE_EASE);
      return;
    }
    transition = {from:previous,to:id,kind:'reveal'};
    // One coordinated entrance. Panels retain their spatial identities; the
    // measures travel as one readable strip, never five competing animations.
    // Return zooms above deliberately retain their separate inverse choreography.
    const stripX=outsideViewport(components,-1),greenX=outsideViewport(general,-1),purpleX=outsideViewport(entrance,1);
    if (id === 'overview') {
      // Upper section first. Native WAAPI backwards fill hides later layers
      // immediately, including during their scheduled delay; no flash of boxes.
      animate(heading,[{opacity:0,transform:`translateX(${stripX}px)`},{opacity:1,transform:'none'}],960,70,undefined,ENTRY_EASE);
      animate(components,[{opacity:0,transform:`translateX(${stripX}px)`},{opacity:1,transform:'none'}],960,70);
      highlightComponents(1150); // Last highlight clears at 10000ms.
      const greenArrow=root.querySelector('.ro-general-connector');
      const purpleArrow=root.querySelector('.ro-entrance-connector');
      for(const arrow of [greenArrow,purpleArrow])arrow.setAttribute('pathLength','1');
      const arrowFrames=[{opacity:0,strokeDasharray:'1',strokeDashoffset:1},{opacity:1,strokeDasharray:'1',strokeDashoffset:0}];
      animate(greenArrow,arrowFrames,650,10000,undefined,FADE_EASE);
      animate(general,[{opacity:0,transform:`translateX(${greenX}px)`},{opacity:1,transform:'none'}],1100,10800);
      animate(purpleArrow,arrowFrames,650,12080,undefined,FADE_EASE);
      animate(entrance,[{opacity:0,transform:`translateX(${purpleX}px)`},{opacity:1,transform:'none'}],1100,12880);
      animate(footer,[{opacity:0},{opacity:1}],500,13980,()=>{transition=null;},FADE_EASE);
    } else {
      animate(heading,[{opacity:0},{opacity:1}],860,0,undefined,FADE_EASE);
      animate(components,[{opacity:0,transform:`translateX(${stripX}px)`},{opacity:1,transform:'none'}],960,70);
      animate(general,[{opacity:0,transform:`translateX(${greenX}px)`},{opacity:1,transform:'none'}],1020,150);
      animate(entrance,[{opacity:0,transform:`translateX(${purpleX}px)`},{opacity:1,transform:'none'}],1020,220,()=>{transition=null;});
      animate(connectors,[{opacity:0},{opacity:1}],440,360);
      animate(footer,[{opacity:0},{opacity:1}],400,550);
    }
  }

  function onResize() {
    // Layout measurements must never survive a viewport change mid-zoom.
    if (disposed || (!animations.size && !outgoing)) return;
    cancel();
    show(OVERVIEWS.has(scene));
    if (OVERVIEWS.has(scene)) paint(scene);
  }
  function onVisibility() {
    for (const animation of animations) {
      if (document.hidden) animation.pause();
      else if (animation.playState === 'paused') animation.play();
    }
  }
  window.addEventListener('resize',onResize,{passive:true});
  document.addEventListener('visibilitychange',onVisibility);
  return {
    beforeScene, setScene,
    revealed(id) { if (!disposed && scene === id) root.dataset.revealed = id; },
    setReduced(value) {reduced=Boolean(value);if(reduced){cancel();show(OVERVIEWS.has(scene));if(OVERVIEWS.has(scene))paint(scene);}},
    isSettled:()=>animations.size===0,
    getState:()=>({scene,visible:!root.hidden,reduced,settled:animations.size===0,animations:animations.size,transition:transition?{...transition}:null}),
    dispose() {if(disposed)return;cancel();disposed=true;window.removeEventListener('resize',onResize);document.removeEventListener('visibilitychange',onVisibility);root.remove();host.setAttribute('aria-hidden','true');},
  };
}
