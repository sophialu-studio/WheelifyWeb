import * as THREE from 'three';

const LENGTH = .95, WIDTH = .65, OPEN = .86;
const PERIMETER = 2 * (LENGTH + WIDTH), GAP = PERIMETER * (1 - OPEN);
const RADIUS = .20, ENTRY_MS = 700, SEGMENTS = 96, CAPACITY = SEGMENTS + 12;
const MINT = new THREE.Color('#52cdb0'), ORANGE = new THREE.Color('#93b79f');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// This is a pose annotation, never a trajectory. The open end preserves the
// visual thread's identity without connecting independently sampled starts.
export function createRoomGuide(spec) {
  const group = new THREE.Group();
  group.name = 'room-visual-guide';
  group.visible = false;
  group.userData.role = 'pose annotation; not a measured path or clearance';
  group.userData.roomSize = {width: spec.width, depth: spec.depth};

  const positions = new Float32Array(CAPACITY * 6 * 3);
  const colors = new Float32Array(positions.length);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: .92,
    side: THREE.DoubleSide, depthWrite: false, depthTest: true, toneMapped: false
  });
  const ribbon = new THREE.Mesh(geometry, material);
  ribbon.name = 'open-mint-outline';
  ribbon.frustumCulled = false; // The reused dynamic buffer has no static bounds.
  ribbon.renderOrder = 5;
  group.add(ribbon);

  let mode = '', ready = false, disposed = false, alpha = 1;
  let entryStarted = null, entryPending = false, entryPlayed = false, progress = 1;
  let knots = [], pathLength = 0;

  // Clockwise rectangle, starting halfway down its forward (+x) edge.
  // Centerline dimensions are exactly the simulation's .95 × .65 metres.
  function rectanglePoint(distance) {
    let d = ((distance % PERIMETER) + PERIMETER) % PERIMETER;
    const hx = LENGTH / 2, hz = WIDTH / 2;
    if (d <= hz) return new THREE.Vector3(hx, 0, d);
    d -= hz;
    if (d <= LENGTH) return new THREE.Vector3(hx - d, 0, hz);
    d -= LENGTH;
    if (d <= WIDTH) return new THREE.Vector3(-hx, 0, hz - d);
    d -= WIDTH;
    if (d <= LENGTH) return new THREE.Vector3(-hx + d, 0, -hz);
    return new THREE.Vector3(hx, 0, -hz + d - LENGTH);
  }

  function pointAt(u) {
    if (mode === 'explore') return rectanglePoint(GAP / 2 + u * pathLength);
    const angle = Math.PI * (1 - OPEN) + u * Math.PI * 2 * OPEN;
    return new THREE.Vector3(Math.cos(angle) * RADIUS, 0, Math.sin(angle) * RADIUS);
  }

  function corners() {
    return [WIDTH / 2, WIDTH / 2 + LENGTH, WIDTH / 2 + LENGTH + WIDTH,
      WIDTH / 2 + LENGTH * 2 + WIDTH].map(d => (d - GAP / 2) / pathLength);
  }

  function configureContour() {
    pathLength = mode === 'explore' ? PERIMETER * OPEN : Math.PI * 2 * RADIUS * OPEN;
    knots = Array.from({length: SEGMENTS + 1}, (_, i) => i / SEGMENTS);
    // Retain every exact corner instead of cutting diagonally across a corner
    // when a regular sample happens to miss it.
    if (mode === 'explore') knots.push(...corners());
    knots = [...new Set(knots)].sort((a, b) => a - b);
  }

  function draw(amount) {
    if (!pathLength) { geometry.setDrawRange(0, 0); return; }
    const head = clamp(amount, 0, 1);
    const tipStart = Math.max(0, head - .045 / pathLength);
    const cuts = [...knots.filter(u => u < head), tipStart, head]
      .sort((a, b) => a - b).filter((u, i, all) => !i || u - all[i - 1] > 1e-8);
    let vertex = 0;
    for (let i = 1; i < cuts.length; i++) {
      const a = pointAt(cuts[i - 1]), b = pointAt(cuts[i]);
      const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
      if (length < 1e-8) continue;
      const tip = cuts[i - 1] >= tipStart - 1e-8;
      const halfWidth = tip ? .009 : .007;
      const nx = -dz / length * halfWidth, nz = dx / length * halfWidth;
      // Put the rectangular stroke inside the exact footprint boundary; its
      // thickness must not suggest a larger clearance requirement.
      const outer = mode === 'explore' ? 0 : -1, inner = mode === 'explore' ? 2 : 1;
      const points = [[a.x + nx * inner, a.z + nz * inner], [a.x + nx * outer, a.z + nz * outer], [b.x + nx * inner, b.z + nz * inner],
        [a.x + nx * outer, a.z + nz * outer], [b.x + nx * outer, b.z + nz * outer], [b.x + nx * inner, b.z + nz * inner]];
      const color = tip ? ORANGE : MINT;
      for (const [x, z] of points) {
        const offset = vertex++ * 3;
        positions[offset] = x; positions[offset + 1] = 0; positions[offset + 2] = z;
        colors[offset] = color.r; colors[offset + 1] = color.g; colors[offset + 2] = color.b;
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
    geometry.setDrawRange(0, vertex);
  }

  function updateVisibility() { group.visible = !disposed && ready && alpha > 0; }

  function place(pose, headingRequired) {
    const valid = pose && Number.isFinite(pose.x) && Number.isFinite(pose.z)
      && (!headingRequired || Number.isFinite(pose.heading));
    if (!valid) { ready = false; updateVisibility(); return; }
    group.position.set(pose.x, .060, pose.z);
    group.rotation.y = -(Number.isFinite(pose.heading) ? pose.heading : 0) * Math.PI / 180;
    ready = true;
    if (!entryPlayed && !entryPending && entryStarted === null) {
      entryPending = true; progress = .015; draw(progress);
    }
    updateVisibility();
  }

  return {
    group,
    setMode(value) {
      if (disposed || value === mode) return;
      mode = value; ready = false; entryStarted = null; entryPending = false; entryPlayed = false;
      progress = 1;
      if (mode === 'explore' || mode === 'entrance') { configureContour(); draw(progress); }
      else { pathLength = 0; knots = []; geometry.setDrawRange(0, 0); }
      updateVisibility();
    },
    syncChair(pose, available) {
      if (disposed || mode !== 'explore') return;
      // No interpolation here: match the renderer's actual animated pose.
      place(available ? pose : null, true);
    },
    setEntrance(pose) {
      if (disposed || mode !== 'entrance') return;
      // Caller passes the real trial-start event.to, never the nominal doorway.
      place(pose, false);
    },
    setOpacity(value) {
      if (disposed) return;
      alpha = Number.isFinite(value) ? clamp(value, 0, 1) : 0;
      material.opacity = .92 * alpha;
      updateVisibility();
    },
    tick(now, reduced) {
      if (disposed || !ready) return false;
      if (reduced) {
        entryPending = false; entryStarted = null; entryPlayed = true;
        if (progress !== 1) { progress = 1; draw(1); }
        return false;
      }
      if (!Number.isFinite(now)) return false;
      if (entryPending) { entryPending = false; entryStarted = now; }
      if (entryStarted === null) return false;
      const t = clamp((now - entryStarted) / ENTRY_MS, 0, 1);
      progress = .015 + .985 * (1 - (1 - t) ** 3);
      draw(progress);
      if (t >= 1) { entryStarted = null; entryPlayed = true; return false; }
      return true;
    },
    worldPoints(count = 48) {
      if (disposed || !ready || !pathLength) return null;
      count = Number.isFinite(count) ? clamp(Math.round(count), 2, 512) : 48;
      const samples = Array.from({length: count}, (_, i) => i / (count - 1));
      if (mode === 'explore' && count >= 6) {
        const used = new Set([0, count - 1]);
        for (const corner of corners()) {
          let best = -1, distance = Infinity;
          for (let i = 1; i < count - 1; i++) if (!used.has(i) && Math.abs(samples[i] - corner) < distance) {
            best = i; distance = Math.abs(samples[i] - corner);
          }
          samples[best] = corner; used.add(best);
        }
        samples.sort((a, b) => a - b);
      }
      // Opacity and the temporary entry draw never affect handoff geometry.
      group.updateWorldMatrix(true, false);
      return samples.map(u => group.localToWorld(pointAt(u)));
    },
    dispose() {
      if (disposed) return;
      disposed = true; ready = false; entryPending = false; entryStarted = null;
      group.visible = false; group.removeFromParent();
      geometry.dispose(); material.dispose(); group.clear();
    }
  };
}
