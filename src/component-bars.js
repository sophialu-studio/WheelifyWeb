// Original finite choreography informed by Anna Kurilets' alternating title/art
// rows. Source locators, license and scope: docs/website/agents/R14-BARS.md.
// Legacy simulation keys remain stable; displayed symbols follow CARED.
const SYMBOLS = {o:'C',c:'A',t:'R',d:'E',e:'D'};
const COMPONENTS = [
  ['o', 'Collision Avoidance', 'collision', '#f4d7c9'],
  ['c', 'Area Coverage', 'exploration', '#daebb9'],
  ['t', 'Rotation Success', 'turning', '#dedcf0'],
  ['d', 'Entrance Reachability', 'entrance-v2', '#ddd8f1'],
  ['e', 'Distance Completion', 'efficiency', '#dbe8f0']
];
const ALL = new Set(['components', 'components-total']);
const metricKey = id => /^metric-[dceot]$/.test(id || '') ? id.slice(-1) : null;
const owns = id => ALL.has(id) || !!metricKey(id);
const direction = i => i === 0 || i % 2 ? -1 : 1;
// Entire rows begin beyond the viewport, including the 4vw layout inset.
const offscreen = () => innerWidth * 1.12;
// Detail rows travel right → left as one sequence; the left-hand title leads.
const detailEntrance = () => offscreen();
const detailExit = () => -offscreen();
// Less front-loaded than the reference reveal: labels arrive gradually enough
// to stay legible, while variable-speed exits remain decisive and continuous.
const easeIn = 'cubic-bezier(.22,.61,.36,1)';
const easeOut = 'cubic-bezier(.55,0,.8,.45)';

export function createComponentBars({ host, reduced = false }) {
  if (!host) throw new Error('Component bands need a host element.');
  let scene = '', disposed = false, revealedScene = '', exitTarget = null;
  let resizeFrame = null, deadline = 0;
  const jobs = new Set();
  host.classList.add('component-bands');
  host.setAttribute('role', 'list');
  host.setAttribute('aria-label', 'CARED: Collision Avoidance, Area Coverage, Rotation Success, Entrance Reachability, Distance Completion');
  host.setAttribute('aria-hidden', 'true');
  host.dataset.visible = 'false';
  const rows = COMPONENTS.map(([key, title, art, color], index) => {
    const row = document.createElement('div');
    row.className = 'component-band';
    row.dataset.component = key;
    row.dataset.reverse = String(index % 2 === 1);
    row.setAttribute('role', 'listitem');
    row.setAttribute('aria-label', `${SYMBOLS[key]}: ${title}`);
    row.style.setProperty('--band-color', color);
    const heading = document.createElement('div');
    heading.className = 'component-band__title';
    heading.setAttribute('aria-hidden', 'true');
    const symbol = document.createElement('span');
    symbol.className = 'component-band__symbol';
    symbol.textContent = SYMBOLS[key];
    const label = document.createElement('span');
    label.className = 'component-band__label';
    label.textContent = title;
    heading.append(symbol, label);
    const strip = document.createElement('div');
    strip.className = 'component-band__art';
    strip.setAttribute('aria-hidden', 'true');
    const img = document.createElement('img');
    img.src = `public/illustrations/r14/${art}.png`;
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    strip.append(img);
    row.append(heading, strip);
    host.append(row);
    return row;
  });
  const top = () => innerHeight * .145;
  const rowY = (index, id = scene) => top() + (ALL.has(id) ? index * innerHeight * .132 : 0);
  const target = (index, id = scene) => ({
    transform: `translate3d(0,${rowY(index, id)}px,0)`,
    opacity: ALL.has(id) || metricKey(id) === COMPONENTS[index][0] ? '1' : '0'
  });
  function write(row, styles) { Object.assign(row.style, styles); }
  function cancelAll(freeze = false) {
    if (freeze) for (const row of rows) {
      const style = getComputedStyle(row);
      write(row, { transform: style.transform, opacity: style.opacity });
    }
    for (const job of jobs) { clearTimeout(job.timer); job.animation.cancel(); }
    jobs.clear();
    deadline = 0;
  }
  function animate(row, to, duration, delay = 0, easing = easeIn) {
    const style = getComputedStyle(row);
    const from = { transform: style.transform, opacity: style.opacity };
    write(row, to);
    if (reduced || document.hidden || disposed || !row.animate || duration === 0) return;
    const animation = row.animate([from, to], { duration, delay, easing, fill: 'both' });
    const job = { animation, timer: null };
    jobs.add(job);
    deadline = Math.max(deadline, performance.now() + duration + delay + 120);
    const finish = () => {
      if (!jobs.delete(job)) return;
      clearTimeout(job.timer);
      animation.cancel(); // underlying inline styles already hold the final state
      if (!jobs.size) deadline = 0;
    };
    animation.finished.then(finish, finish);
    // A browser interruption must never permanently lock the story reveal gate.
    job.timer = setTimeout(finish, duration + delay + 180);
  }
  function semantics(id) {
    const visible = owns(id);
    host.dataset.visible = String(visible);
    host.dataset.mode = ALL.has(id) ? 'all' : metricKey(id) ? 'detail' : 'off';
    host.dataset.activeComponent = metricKey(id) || '';
    host.setAttribute('aria-hidden', String(!visible));
    for (let i = 0; i < rows.length; i++) {
      const active = visible && (ALL.has(id) || metricKey(id) === COMPONENTS[i][0]);
      rows[i].setAttribute('aria-hidden', String(!active));
      rows[i].dataset.active = String(active);
    }
  }
  function settle(id = scene) {
    cancelAll();
    semantics(id);
    rows.forEach((row, index) => write(row, target(index, id)));
  }
  function beforeScene(from, to) {
    if (disposed || from === to) return null;
    cancelAll(true);
    exitTarget = to;
    if (!owns(from)) return null;
    if (reduced || document.hidden) return 0;
    const nextKey = metricKey(to), currentKey = metricKey(from);
    if (ALL.has(from) && nextKey) {
      let longest = 0;
      rows.forEach((row, i) => {
        if (COMPONENTS[i][0] === nextKey) return;
        const duration = [370, 340, 430, 390, 470][i], delay = i * 14;
        const y = row.getBoundingClientRect().top;
        animate(row, { transform: `translate3d(${direction(i) * offscreen()}px,${y}px,0)`, opacity: '0' }, duration, delay, easeOut);
        longest = Math.max(longest, duration + delay);
      });
      return longest;
    }
    if (currentKey && nextKey) {
      const i = COMPONENTS.findIndex(c => c[0] === currentKey);
      animate(rows[i], { transform: `translate3d(${detailExit()}px,${top()}px,0)`, opacity: '0' }, 370, 0, easeOut);
      return 370;
    }
    // Reassembly is handled by setScene without first removing the held row.
    if (currentKey && ALL.has(to)) return 0;
    if (ALL.has(from) && ALL.has(to)) return 0;
    rows.forEach((row, i) => {
      if (Number(getComputedStyle(row).opacity) > .01) animate(row, {
        transform: `translate3d(${direction(i) * innerWidth * .08}px,${row.getBoundingClientRect().top}px,0)`, opacity: '0'
      }, 300, i * 12, easeOut);
    });
    return 350;
  }
  function setScene(id, previous = scene) {
    if (disposed) return;
    cancelAll(true);
    const wasVisible = host.dataset.visible === 'true';
    scene = id;
    revealedScene = '';
    exitTarget = null;
    semantics(id);
    if (!owns(id)) { settle(id); return; }
    if (reduced || document.hidden) { settle(id); return; }
    if (ALL.has(id)) {
      rows.forEach((row, i) => {
        const visible = wasVisible && Number(getComputedStyle(row).opacity) > .01;
        if (!visible) write(row, { transform: `translate3d(${direction(i) * offscreen()}px,${rowY(i, id)}px,0)`, opacity: '0' });
        animate(row, target(i, id), 820, visible ? 0 : i * 55, easeIn);
      });
    } else {
      const key = metricKey(id);
      rows.forEach((row, i) => {
        if (COMPONENTS[i][0] !== key) {
          write(row, { transform: `translate3d(${direction(i) * offscreen()}px,${rowY(i, previous)}px,0)`, opacity: '0' });
          return;
        }
        const visible = wasVisible && Number(getComputedStyle(row).opacity) > .01;
        if (!visible) write(row, { transform: `translate3d(${detailEntrance()}px,${top()}px,0)`, opacity: '0' });
        // Collision Avoidance stays at the top anchor when the other four leave.
        const destination = target(i, id);
        if (visible && ALL.has(previous) && i === 0) write(row, destination);
        else animate(row, destination, visible ? 620 : 780, 0, easeIn);
      });
    }
  }
  function resize() {
    if (resizeFrame !== null || disposed) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = null; settle(); });
  }
  function visibility() { if (document.hidden) settle(); }
  addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', visibility);
  settle();
  return {
    beforeScene,
    setScene,
    revealed(id) { if (id === scene) { revealedScene = id; host.dataset.revealed = id; } },
    setReduced(value) { reduced = !!value; settle(); },
    isSettled() {
      if (disposed || document.hidden || reduced) return true;
      if (jobs.size && deadline && performance.now() > deadline + 80) cancelAll();
      return jobs.size === 0;
    },
    getState() {
      return { scene, mode: host.dataset.mode, active: metricKey(scene), visible: host.dataset.visible === 'true',
        animating: jobs.size, settled: jobs.size === 0, reduced, revealed: revealedScene, exitTarget,
        rows: rows.map((row, i) => ({ key: COMPONENTS[i][0], visible: row.getAttribute('aria-hidden') !== 'true',
          opacity: getComputedStyle(row).opacity, top: row.getBoundingClientRect().top })) };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAll();
      if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);
      removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', visibility);
      rows.forEach(row => row.remove());
      host.dataset.visible = 'false';
      host.setAttribute('aria-hidden', 'true');
    }
  };
}
