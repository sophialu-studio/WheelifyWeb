import { CONSTANTS, collides, createSimulation, step } from './simulation.js';

const copy = p => ({ x: p.x, z: p.z, heading: p.heading });
/**
 * Authored placement, selected deterministic engine step. This is an explanatory
 * contact example, not native footage or a representative random-run score.
 * No global state, rendering loop, score override, or fabricated collision.
 */
export function buildCollisionDemo(spec) {
  const seed = 3;
  const start = { x: 1.30, z: 3.18, heading: 180 };
  const state = createSimulation({ ...spec, seed });
  if (collides(state.config, start)) throw new RangeError('Collision demonstration start no longer fits this room.');
  state.chair = copy(start);
  state.segments = [[copy(start)]];
  state.visited.clear();
  const raw = step(state);
  const contact = { x: raw?.to.x, z: raw?.to.z, heading: start.heading };
  const proposed = { x: start.x - CONSTANTS.step, z: start.z, heading: start.heading };
  if (!raw?.collision || raw.kind === 'restart' || raw.to.heading !== start.heading ||
      !(raw.distance > 0 && raw.distance < CONSTANTS.step) ||
      collides(state.config, contact) || !collides(state.config, proposed) ||
      state.counters.collisions !== 1 || state.counters.restarts !== 0) {
    throw new RangeError('Room geometry no longer supports the selected contact example.');
  }
  const common = { illustrative: true, source: 'simulation.step', proposedDistance: CONSTANTS.step };
  const event = (from, to, duration, caption, extra = {}) => ({
    kind: 'move', from: copy(from), to: copy(to), duration, caption,
    distance: Math.hypot(to.x-from.x, to.z-from.z), ...common, ...extra,
  });
  const events = [
    event(start, start, 420, 'A 0.4 m forward proposal approaches the storage.', { hold: true, collisionCount: 0 }),
    event(start, contact, 1350, 'Advance only as far as the wheelchair footprint fits.', { collisionCount: 0, contactAtEnd: true }),
    event(contact, contact, 2000, 'Collision +1', { hold: true, collision: true, collisionCount: 1, annotation: 'Collision +1' }),
  ];
  return {
    events, start: copy(start), contact: copy(contact), proposed, seed,
    duration: events.reduce((n,e)=>n+e.duration,0),
    collisionDelta: 1, acceptedDistance: raw.distance, proposedDistance: CONSTANTS.step,
    obstacleId: 'front-storage', rawEvent: raw, counters: { ...state.counters },
    illustrative: true, annotation: 'Collision +1',
    explanation: 'One blocked movement proposal adds one collision event. It does not add one point to the score.',
  };
}
