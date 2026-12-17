export const LIVE = 'https://tggm803sc.github.io/tggm/world/world.html';
export const LOCAL = 'http://127.0.0.1:8088/world.html';
const targets = new Set([LIVE, LOCAL, 'http://localhost:8088/world.html', 'http://127.0.0.1:4173/world.html']);
export function gameTarget(value = LOCAL) {
  if (!targets.has(value)) throw new Error('Choose the official TGG World URL or a supported loopback preview.');
  return value;
}
export function modelName(value) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_.-]*(?::[a-z0-9_.-]+)?$/i.test(value)) throw new Error('Invalid local model name.');
  return value;
}
export function playerAction(value, width, height) {
  if (typeof value !== 'string') return null;
  let action;
  try { action = JSON.parse(value); } catch { return null; }
  if (!action || Array.isArray(action) || typeof action !== 'object') return null;
  if (action.type === 'stop' || action.type === 'wait') return { type: action.type };
  if (action.type === 'key' && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d','e','Tab','Enter','Escape','Space'].includes(action.key)) return { type: 'key', key: action.key };
  if (action.type === 'click' && Number.isInteger(action.x) && Number.isInteger(action.y) &&
      action.x >= 0 && action.y >= 0 && action.x < width && action.y < height) return { type: 'click', x: action.x, y: action.y };
  return null;
}
export async function localGenerate({ model, prompt, image, format, timeout = 90000 }) {
  const response = await fetch('http://127.0.0.1:11434/api/generate', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: modelName(model), prompt, stream: false, ...(format && { format }),
      ...(image && { images: [image] }), options: { temperature: 0, num_predict: 700 } }),
  });
  if (!response.ok) throw new Error('Local Ollama returned HTTP ' + response.status + '. Check that the selected model is installed and Ollama is running.');
  const data = await response.json();
  if (typeof data.response !== 'string' || !data.response.trim()) throw new Error('Local Ollama returned no usable answer.');
  return data.response;
}
