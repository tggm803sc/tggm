// Fixed property names, aggregate-only and off until a local capture starts.
const TAGS = new Set(['chester-to-i77', 'load-scene', 'dispose-previous-scene',
  'attach-corridor-scene', 'build-corridor', 'first-scene-render',
  'attach-real-place', 'attach-real-place:i77', 'attach-real-place:rock-hill', 'attach-real-place:fort-mill']);
let active = null;

export function beginHandoffPhases(clock = () => performance.now()) {
  const capture = { clock, records: new Map() };
  active = capture;
  return () => {
    if (active !== capture) return {};
    active = null;
    const ms = number => Math.round(number * 10) / 10;
    return Object.fromEntries([...capture.records].map(([tag, value]) => [tag, {
      count: value.count, totalMs: ms(value.total), maxMs: ms(value.max),
    }]));
  };
}

export function startHandoffPhase(tag) {
  const capture = active;
  if (!capture || !TAGS.has(tag)) return null;
  const start = capture.clock();
  let finished = false;
  return () => {
    if (finished || active !== capture) return;
    finished = true;
    const elapsed = Math.max(0, capture.clock() - start);
    const record = capture.records.get(tag) || { count: 0, total: 0, max: 0 };
    record.count++;
    record.total += elapsed;
    record.max = Math.max(record.max, elapsed);
    capture.records.set(tag, record);
  };
}

// Three's main Scene callback runs after that Scene has submitted its draw
// calls, not when GPU work finishes or pixels have been presented.
export function observeFirstSceneRender(scene) {
  const done = startHandoffPhase('first-scene-render');
  if (!done) return;
  const prior = scene.onAfterRender;
  scene.onAfterRender = function afterHandoffRender(...args) {
    if (scene.onAfterRender === afterHandoffRender) scene.onAfterRender = prior;
    done();
    return prior?.apply(this, args);
  };
}
