/** A session-shaped stub: the editor must only ever talk to `playCinematic`. */
export function previewStub({ pose = { pos: [1, 2, 3], target: [1, 2, 4], fov: 52 }, result = { ok: true } } = {}) {
  const calls = [];
  return {
    calls,
    session: {
      cameraPose: () => pose,
      playCinematic(input, opts = {}) {
        calls.push({ input, opts });
        return result;
      },
    },
  };
}
