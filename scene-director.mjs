// Pure, serializable planning layer. Commands are requests to an external executor.
export function initialDirectorState() {
  return { phase: 'idle', queue: [], active: null, pending: null, nextCommand: 1, seen: [] };
}

const compare = (a, b) => String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
const matches = (actual, required = {}) =>
  Object.entries(required).every(([key, value]) => actual?.[key] === value);

function routeTo(from, to, routes = []) {
  if (!from || !to || from === to) return null;
  const edges = routes.filter(r => r && r.safe === true && r.id && r.from && r.to)
    .slice().sort((a, b) => compare(a.id, b.id));
  const visited = new Set([from]);
  const queue = [{ zone: from, first: null }];
  for (let i = 0; i < queue.length; i++) {
    const { zone, first } = queue[i];
    for (const edge of edges) {
      if (edge.from !== zone || visited.has(edge.to)) continue;
      const step = first || edge;
      if (edge.to === to) return step;
      visited.add(edge.to);
      queue.push({ zone: edge.to, first: step });
    }
  }
  return null;
}

/**
 * One event per call. Observation is authoritative; never moved or modified here.
 * Events: tick | enqueue {intents:[{id, objectId, action}]} | interrupt
 * {clear?:boolean} | resume | completed {commandId, ok, safe?:boolean}.
 * Optional observation.needs: [{id, priority, objectId, action}] where id
 * identifies a single need occurrence. FIFO user requests precede needs.
 * Observation: {position, routes:[{id,from,to,safe}], motionSafe?:boolean,
 * objects:{[id]:{approach, state:{...}, actions:{[name]:{requires?,ensures?}}}}}.
 * Only scalar object-state fields are compared. Executor must acknowledge each
 * command, update observation first, and explicitly confirm safe-stop with safe:true.
 */
export function decideSceneAction(previous, observation = {}, event = { type: 'tick' }) {
  const s = structuredClone(previous || initialDirectorState());
  const notices = [];
  let command = null;
  const issue = (type, payload = {}) => {
    command = { id: 'cmd-' + s.nextCommand++, type, ...payload };
    s.pending = command;
  };
  const stop = reason => {
    notices.push({ type: reason, intentId: s.active?.id ?? null });
    s.active = null;
    s.phase = 'stopping';
    issue('safe-stop', { cancelCommandId: s.pending?.id ?? null });
  };

  if (event.type === 'enqueue') {
    for (const intent of Array.isArray(event.intents) ? event.intents : []) {
      if (!intent || typeof intent.id !== 'string' || !intent.id ||
          typeof intent.objectId !== 'string' || !intent.objectId ||
          typeof intent.action !== 'string' || !intent.action) {
        notices.push({ type: 'invalid-intent' }); continue;
      }
      if (s.seen.includes(intent.id)) continue;
      s.seen.push(intent.id);
      s.queue.push({ id: intent.id, objectId: intent.objectId, action: intent.action });
    }
  } else if (event.type === 'interrupt') {
    if (event.clear !== false) s.queue = [];
    if (s.phase === 'stopping' || s.phase === 'fault') return { state: s, command, notices };
    if (s.pending) stop('interrupted');
    else { s.active = null; s.phase = 'paused'; notices.push({ type: 'paused' }); }
    return { state: s, command, notices };
  } else if (event.type === 'resume') {
    // A fault needs an explicit successful safe-stop, not merely a resume.
    if (s.phase === 'fault') {
      s.phase = 'stopping'; issue('safe-stop', { cancelCommandId: s.pending?.id ?? null });
      return { state: s, command, notices };
    }
    if (s.phase === 'paused') s.phase = 'idle';
  } else if (event.type === 'completed') {
    if (!s.pending || event.commandId !== s.pending.id) {
      notices.push({ type: 'stale-completion' });
      return { state: s, command, notices };
    }
    const done = s.pending;
    if (done.type === 'safe-stop') {
      if (event.ok === true && event.safe === true) {
        s.pending = null; s.phase = 'paused'; notices.push({ type: 'safely-paused' });
      } else {
        s.phase = 'fault'; notices.push({ type: 'safe-stop-unconfirmed' });
      }
      return { state: s, command, notices };
    }
    if (event.ok !== true) {
      stop('execution-failed'); return { state: s, command, notices };
    }
    if (done.type === 'move' && observation.position !== done.to) {
      stop('arrival-unconfirmed'); return { state: s, command, notices };
    }
    if (done.type === 'interact' &&
        !matches(observation.objects?.[done.objectId]?.state, done.ensures)) {
      stop('effect-unconfirmed'); return { state: s, command, notices };
    }
    s.pending = null;
    if (done.type === 'interact') {
      notices.push({ type: 'completed', intentId: s.active?.id });
      s.active = null;
    }
    s.phase = 'idle';
  }

  if (s.pending?.type === 'move' && s.phase === 'moving' &&
      !(observation.routes || []).some(r => r.id === s.pending.routeId &&
        r.from === s.pending.from && r.to === s.pending.to && r.safe === true)) {
    stop('route-unsafe'); return { state: s, command, notices };
  }
  if (s.pending && s.phase !== 'stopping' && s.phase !== 'fault' &&
      observation.motionSafe === false) {
    stop('unsafe-motion'); return { state: s, command, notices };
  }
  if (s.pending || ['paused', 'stopping', 'fault'].includes(s.phase)) {
    return { state: s, command, notices };
  }

  // Do not discard work while the environment is unsafe.
  if (observation.motionSafe === false) return { state: s, command, notices };
  if (!s.active && !s.queue.length) {
    const needs = (Array.isArray(observation.needs) ? observation.needs : [])
      .filter(n => n && typeof n.id === 'string' && n.id &&
        typeof n.objectId === 'string' && n.objectId &&
        typeof n.action === 'string' && n.action && !s.seen.includes('need:' + n.id))
      .slice().sort((a, b) => (Number.isFinite(b.priority) ? b.priority : 0) -
        (Number.isFinite(a.priority) ? a.priority : 0) || compare(a.id, b.id));
    for (const n of needs) {
      const id = 'need:' + n.id;
      if (s.seen.includes(id)) continue;
      s.seen.push(id); s.queue.push({ id, objectId: n.objectId, action: n.action });
    }
  }
  // Reject unreachable or invalid jobs rather than teleporting or retrying forever.
  while (s.active || s.queue.length) {
    s.active ||= s.queue.shift();
    const intent = s.active;
    const object = observation.objects?.[intent.objectId];
    const action = object?.actions?.[intent.action];
    let problem = !object || !action || !object.approach ? 'unknown-target' :
      !matches(object.state, action.requires) ? 'precondition-failed' :
      observation.motionSafe === false ? 'unsafe-motion' : null;
    if (!problem && observation.position !== object.approach) {
      const edge = routeTo(observation.position, object.approach, observation.routes);
      if (!edge) problem = 'unreachable';
      else {
        s.phase = 'moving';
        issue('move', { routeId: edge.id, from: edge.from, to: edge.to });
        break;
      }
    }
    if (problem) {
      notices.push({ type: problem, intentId: intent.id });
      s.active = null; s.phase = 'idle'; continue;
    }
    s.phase = 'acting';
    issue('interact', { objectId: intent.objectId, action: intent.action,
      ensures: structuredClone(action.ensures || {}) });
    break;
  }
  return { state: s, command, notices };
}
